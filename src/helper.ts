import { App, Editor, EditorPosition, MarkdownView, TFile, WorkspaceLeaf } from 'obsidian';
import { EditorView } from '@codemirror/view';
import { LineBlock } from './cursor-position';

const getEditorView = (editor: Editor): EditorView => (editor as Editor & { cm: EditorView }).cm;

const setCursor = (editor: Editor, pos: EditorPosition): void => {
	editor.setCursor(pos);
	// Focus the editor of the note itself. editor.focus() focuses the editor of a table cell instead while it is open (in Live Preview),
	// which keeps showing the cursor in the table after jumping elsewhere.
	getEditorView(editor).focus();
};

// The kind of block the line (0-based) is in, according to the metadata cache.
// The cache can lag behind the latest edits for a moment, which only affects where the cursor is placed.
const findLineBlock = (app: App, file: TFile | null, line: number): LineBlock => {
	const sections = file ? app.metadataCache.getFileCache(file)?.sections : undefined;
	const section = sections?.find(({ position }) => position.start.line <= line && line <= position.end.line);
	switch (section?.type) {
		case 'code':
		case 'math':
			return 'code';
		case 'table':
			return 'table';
		default:
			return 'other';
	}
};

// The window of the tab: the main window or a pop-out window.
const windowOf = (leaf: WorkspaceLeaf): Window => leaf.getContainer().win;

// The tab where the file is already open, in the same window as the tab the user is working in. Tabs in the same tab group come first.
// Tabs in other windows (pop-out windows) are not used, so that jumping does not move the focus to another window.
const getExistingLeaf = (app: App, path: string): WorkspaceLeaf | undefined => {
	// When opening from the sidebar, no editor is active, so use the most recently active tab instead.
	const baseLeaf = app.workspace.getActiveViewOfType(MarkdownView)?.leaf ?? app.workspace.getMostRecentLeaf();
	if (!baseLeaf) {
		return undefined;
	}
	const win = windowOf(baseLeaf);
	// The view state also has the file of a tab not loaded yet (deferred), whose view is not a MarkdownView.
	const leaves = app.workspace.getLeavesOfType('markdown')
		.filter(leaf => windowOf(leaf) === win && leaf.getViewState().state?.file === path);
	return leaves.find(leaf => leaf.parent === baseLeaf.parent) ?? leaves[0];
};

export const helpers = {
	getEditorView,
	setCursor,
	findLineBlock,
	getExistingLeaf,
};
