import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findNextPath, MarkStore } from '../src/mark-store.ts';
import { groupMarkListItems } from '../src/mark-list.ts';
import type { SavedFile } from '../src/type.ts';

const file = (...lines: number[]): SavedFile => ({ ctime: 1, marks: lines.map(line => ({ line, text: `line ${line}`, createdAt: line })) });

// Returns the store, the paths notified to the editors, and the number of changes notified to the mark lists.
const createStore = (files: Record<string, SavedFile>) => {
	const store = new MarkStore(files, () => {});
	const notified: string[] = [];
	const changes = { count: 0 };
	store.subscribe(path => notified.push(path));
	store.onChange(() => changes.count++);
	return { store, notified, changes };
};

describe('MarkStore.replaceAll', () => {
	test('replaces the marks of all files', () => {
		const { store } = createStore({ 'a.md': file(1), 'b.md': file(2) });
		store.replaceAll({ 'a.md': file(3), 'c.md': file(4) });
		assert.deepEqual(store.paths(), ['a.md', 'c.md']);
		assert.deepEqual(store.get('a.md').map(({ line }) => line), [3]);
		assert.deepEqual(store.get('b.md'), []);
	});

	test('notifies the changed, added, and removed files', () => {
		const { store, notified, changes } = createStore({ 'a.md': file(1), 'b.md': file(2), 'c.md': file(3) });
		store.replaceAll({ 'a.md': file(1), 'b.md': file(5), 'd.md': file(4) });
		assert.deepEqual(notified.sort(), ['b.md', 'c.md', 'd.md']);
		assert.equal(changes.count, 1);
	});

	test('notifies nothing when nothing has changed', () => {
		const { store, notified, changes } = createStore({ 'a.md': file(1) });
		store.replaceAll({ 'a.md': file(1) });
		assert.deepEqual(notified, []);
		assert.equal(changes.count, 0);
	});

	test('notifies the file whose ctime has changed', () => {
		const { store, notified } = createStore({ 'a.md': file(1) });
		store.replaceAll({ 'a.md': { ...file(1), ctime: 2 } });
		assert.deepEqual(notified, ['a.md']);
	});

	test('later changes are made to the new data', () => {
		const files = { 'a.md': file(1) };
		const { store } = createStore({});
		store.replaceAll(files);
		store.set('a.md', file(2).marks);
		assert.deepEqual(files['a.md'].marks.map(({ line }) => line), [2]);
	});
});

describe('MarkStore.paths', () => {
	test('in the same order as the files in the mark lists', () => {
		const paths = ['b.md', 'B.md', 'a.md', 'A/z.md', 'Z.md', '10.md', '9.md', 'メモ.md', 'あ.md'];
		const { store } = createStore(Object.fromEntries(paths.map(path => [path, file(1)])));
		const items = paths.map(path => ({ path, line: 1, text: '', createdAt: 1, isMissing: false }));
		assert.deepEqual(store.paths(), groupMarkListItems(items).map(({ path }) => path));
	});
});

describe('findNextPath', () => {
	const paths = ['a.md', 'c.md', 'e.md'];

	test('moves to the file after (or before) the current file', () => {
		assert.equal(findNextPath(paths, 'a.md', true), 'c.md');
		assert.equal(findNextPath(paths, 'c.md', false), 'a.md');
	});

	test('wraps around to the first (or last) file', () => {
		assert.equal(findNextPath(paths, 'e.md', true), 'a.md');
		assert.equal(findNextPath(paths, 'a.md', false), 'e.md');
	});

	test('when the current file is the only file, it is the current file', () => {
		assert.equal(findNextPath(['c.md'], 'c.md', true), 'c.md');
		assert.equal(findNextPath(['c.md'], 'c.md', false), 'c.md');
	});

	test('when the current file is not among the files, moves to the files around where it would be', () => {
		assert.equal(findNextPath(paths, 'b.md', true), 'c.md');
		assert.equal(findNextPath(paths, 'b.md', false), 'a.md');
		assert.equal(findNextPath(paths, 'd.md', true), 'e.md');
		assert.equal(findNextPath(paths, 'd.md', false), 'c.md');
	});

	test('when the current file would be before the first or after the last file, wraps around', () => {
		assert.equal(findNextPath(paths, '0.md', true), 'a.md');
		assert.equal(findNextPath(paths, '0.md', false), 'e.md');
		assert.equal(findNextPath(paths, 'f.md', true), 'a.md');
		assert.equal(findNextPath(paths, 'f.md', false), 'e.md');
	});

	test('uses the same order as MarkStore.paths', () => {
		const sorted = createStore(Object.fromEntries(['B.md', 'a.md', 'folder/x.md', 'c.md'].map(path => [path, file(1)]))).store.paths();
		const others = sorted.filter(path => path !== 'B.md');
		assert.equal(findNextPath(others, 'B.md', true), sorted[sorted.indexOf('B.md') + 1]);
		assert.equal(findNextPath(others, 'B.md', false), sorted[sorted.indexOf('B.md') - 1]);
	});

	test('when no file is open, it is the first (or last) file', () => {
		assert.equal(findNextPath(paths, null, true), 'a.md');
		assert.equal(findNextPath(paths, null, false), 'e.md');
	});

	test('returns undefined when there are no files', () => {
		assert.equal(findNextPath([], 'a.md', true), undefined);
		assert.equal(findNextPath([], null, false), undefined);
	});
});
