import type { VisibilityState } from '@tanstack/table-core';

/**
 * The columns a reader showed or hid on a table, remembered by this browser — like dark mode
 * and the column widths, a choice about the device, not the account: a phone and a desk
 * computer want different columns, and nothing about it belongs in the database.
 *
 * Both directions are kept, not only the hidden ids. A column that declares `meta.hidden`
 * starts hidden, and somebody who switched it on wants it on next time too.
 *
 * Every storage call is wrapped: a private window or a browser blocking site data must give a
 * normal table, not a broken one.
 */
const PREFIX = 'table-columns:';

/**
 * Which table this is: the route (`/dashboard/applications/[id]`, so every case shares one
 * choice) and the ids of its columns, which tell two tables on one page apart. A table whose
 * columns change is a new table and starts from its defaults.
 */
export function columnMemoryKey(route: string, columns: readonly unknown[]): string {
	const ids = columns
		.map((c) => {
			const def = c as { id?: unknown; accessorKey?: unknown };
			return String(def.id ?? def.accessorKey ?? '');
		})
		.filter(Boolean);
	return `${route}|${ids.join(',')}`;
}

/** What this browser chose for the table under `key`, laid over the table's own defaults. */
export function readColumnVisibility(key: string, defaults: VisibilityState): VisibilityState {
	try {
		const stored = JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null');
		if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return defaults;
		const chosen = Object.fromEntries(
			Object.entries(stored).filter(([, visible]) => typeof visible === 'boolean')
		) as VisibilityState;
		return { ...defaults, ...chosen };
	} catch {
		// Storage off or a damaged entry: the table's defaults.
		return defaults;
	}
}

/** Remembers what differs from the defaults; nothing is kept once they match again. */
export function saveColumnVisibility(
	key: string,
	visibility: VisibilityState,
	defaults: VisibilityState
) {
	const changed = Object.fromEntries(
		Object.entries(visibility).filter(([id, visible]) => (defaults[id] ?? true) !== visible)
	);
	try {
		if (Object.keys(changed).length) localStorage.setItem(PREFIX + key, JSON.stringify(changed));
		else localStorage.removeItem(PREFIX + key);
	} catch {
		// Storage off: the choice still holds for this page.
	}
}
