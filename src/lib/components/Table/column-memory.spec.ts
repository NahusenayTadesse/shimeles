import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { columnMemoryKey, readColumnVisibility, saveColumnVisibility } from './column-memory';

/** The node test environment has no `localStorage`; a map stands in for it. */
let store: Map<string, string>;
beforeEach(() => {
	store = new Map();
	globalThis.localStorage = {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => void store.set(key, value),
		removeItem: (key: string) => void store.delete(key)
	} as Storage;
});
afterEach(() => {
	delete (globalThis as { localStorage?: Storage }).localStorage;
});

describe('column memory', () => {
	const key = columnMemoryKey('/dashboard/applications', [
		{ accessorKey: 'name' },
		{ id: 'priority' },
		{ accessorKey: 'status' }
	]);
	// `priority` declares `meta.hidden`, so it starts hidden.
	const defaults = { priority: false };

	it('keys a table by its route and its column ids', () => {
		expect(key).toBe('/dashboard/applications|name,priority,status');
	});

	it('gives the defaults when nothing is remembered', () => {
		expect(readColumnVisibility(key, defaults)).toEqual({ priority: false });
	});

	it('remembers a column switched off and one switched on', () => {
		saveColumnVisibility(key, { priority: true, status: false }, defaults);
		expect(readColumnVisibility(key, defaults)).toEqual({ priority: true, status: false });
	});

	it('forgets the table once it is back to its defaults', () => {
		saveColumnVisibility(key, { status: false }, defaults);
		saveColumnVisibility(key, { priority: false, status: true }, defaults);
		expect(store.size).toBe(0);
	});

	it('falls back to the defaults on a damaged entry or no storage', () => {
		store.set('table-columns:' + key, '{not json');
		expect(readColumnVisibility(key, defaults)).toEqual(defaults);
		delete (globalThis as { localStorage?: Storage }).localStorage;
		expect(readColumnVisibility(key, defaults)).toEqual(defaults);
		expect(() => saveColumnVisibility(key, { status: false }, defaults)).not.toThrow();
	});
});
