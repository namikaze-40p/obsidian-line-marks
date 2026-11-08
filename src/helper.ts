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

const isInSidebar = (app: App, leaf: WorkspaceLeaf): boolean => {
	const root = leaf.getRoot();
	return root === app.workspace.leftSplit || root === app.workspace.rightSplit;
};

// The tab where the file is already open, in the tab area of the window the user is working in. Tabs in the same tab group come first.
// Tabs in other windows (pop-out windows) and in the sidebars are not used, so that jumping does not move the focus to another window,
// or to a note kept in the sidebar for reference (which may also be hidden while the sidebar is collapsed).
// The tab area of each window is a separate root: the root split of the main window, or a pop-out window.
const getExistingLeaf = (app: App, path: string): WorkspaceLeaf | undefined => {
	// When opening from the sidebar, or while a note in the sidebar is active, use the most recently active tab in the tab areas instead.
	const activeLeaf = app.workspace.getActiveViewOfType(MarkdownView)?.leaf;
	const baseLeaf = activeLeaf && !isInSidebar(app, activeLeaf) ? activeLeaf : app.workspace.getMostRecentLeaf();
	if (!baseLeaf) {
		return undefined;
	}
	const root = baseLeaf.getRoot();
	// The view state also has the file of a tab not loaded yet (deferred), whose view is not a MarkdownView.
	const leaves = app.workspace.getLeavesOfType('markdown')
		.filter(leaf => leaf.getRoot() === root && leaf.getViewState().state?.file === path);
	return leaves.find(leaf => leaf.parent === baseLeaf.parent) ?? leaves[0];
};

export const helpers = {
	getEditorView,
	setCursor,
	findLineBlock,
	getExistingLeaf,
};
