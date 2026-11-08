// Tests run directly on Node, so only types are imported from relative paths without an extension (value imports cannot be resolved at runtime).
import type { EditorView } from '@codemirror/view';
import type { SavedFile, SavedMark } from './type';

type Listener = (path: string, source: EditorView | null) => void;

type SetOptions = { ctime?: number, source?: EditorView | null, notify?: boolean };

// The order of jumping across files. The same order as the files in the mark lists (compareByFileName in mark-list.ts).
const comparePaths = (a: string, b: string): number => a.localeCompare(b);

// The file to jump to after (or before) the current file. `paths` are the files to jump to, sorted by comparePaths.
// If the current file is not among them (it has no marks to jump to), the files around where it would be are used.
// Wraps around to the first (or last) file. When no file is open (`current` is null), it is the first (or last) file.
export const findNextPath = (paths: readonly string[], current: string | null, isNext: boolean): string | undefined => {
	if (!paths.length) {
		return undefined;
	}
	const index = current === null ? -1 : paths.indexOf(current);
	if (index >= 0) {
		return paths[(index + (isNext ? 1 : -1) + paths.length) % paths.length];
	}
	const insertAt = current === null ? 0 : paths.findIndex(path => comparePaths(path, current) > 0);
	const after = insertAt < 0 ? paths.length : insertAt;
	return isNext ? paths[after % paths.length] : paths[(after - 1 + paths.length) % paths.length];
};

// File path -> marks. The StateField is the source of truth for positions in editors; this holds line numbers and text for saving.
export class MarkStore {
	private listeners = new Set<Listener>();
	// For the mark lists. Called whenever the contents change, including position changes by editing.
	private changeListeners = new Set<() => void>();

	private files: Record<string, SavedFile>;
	private requestSave: () => void;

	// Not written with parameter properties, which tests running directly on Node do not support.
	constructor(files: Record<string, SavedFile>, requestSave: () => void) {
		this.files = files;
		this.requestSave = requestSave;
	}

	get(path: string): SavedMark[] {
		return this.files[path]?.marks || [];
	}

	getFile(path: string): SavedFile | undefined {
		return this.files[path];
	}

	// Paths of files with marks, in the order of jumping across files (see comparePaths).
	paths(): string[] {
		return Object.keys(this.files).sort(comparePaths);
	}

	// If `ctime` is omitted, the saved value is kept. If neither exists, it is 0 (matches no file, so restoring uses only lines whose text matches).
	// `notify` is true only when other panes should be updated (marking / unmarking).
	// Position changes by editing are not notified, because each pane follows them with its own ChangeSet.
	set(path: string, marks: SavedMark[], { ctime = this.files[path]?.ctime, source = null, notify = false }: SetOptions = {}): void {
		const file: SavedFile = { ctime: ctime ?? 0, marks };
		if (JSON.stringify(this.files[path]) === JSON.stringify(file)) {
			return;
		}
		if (marks.length) {
			this.files[path] = file;
		} else {
			delete this.files[path];
		}
		this.requestSave();
		this.emitChange();
		if (notify) {
			this.notify(path, source);
		}
	}

	// Lets the editors of the file (other than `source`) load its marks again.
	private notify(path: string, source: EditorView | null): void {
		this.listeners.forEach(listener => listener(path, source));
	}

	rename(oldPath: string, newPath: string): void {
		if (!this.files[oldPath]) {
			return;
		}
		this.files[newPath] = this.files[oldPath];
		delete this.files[oldPath];
		this.requestSave();
		this.emitChange();
	}

	// Replaces all marks with those loaded again (e.g. data.json changed by a sync service).
	// Notifies only the files whose marks changed, so that open editors of other files are not reloaded.
	replaceAll(files: Record<string, SavedFile>): void {
		const oldFiles = this.files;
		this.files = files;
		const changedPaths = [...new Set([...Object.keys(oldFiles), ...Object.keys(files)])]
			.filter(path => JSON.stringify(oldFiles[path]) !== JSON.stringify(files[path]));
		if (!changedPaths.length) {
			return;
		}
		this.emitChange();
		changedPaths.forEach(path => this.notify(path, null));
	}

	delete(path: string): void {
		if (!this.files[path]) {
			return;
		}
		delete this.files[path];
		this.requestSave();
		this.emitChange();
	}

	subscribe(listener: Listener): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	onChange(listener: () => void): () => void {
		this.changeListeners.add(listener);
		return () => this.changeListeners.delete(listener);
	}

	private emitChange(): void {
		this.changeListeners.forEach(listener => listener());
	}
}
