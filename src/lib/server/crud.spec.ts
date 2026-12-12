import { beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { asc } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * `contentCrud`'s `reorder` action, against a real (in-memory) SQLite table.
 *
 * Permissions, audit and the cache are stubbed: what is under test is that a saved order is
 * the whole list, in the order posted, and that anything else is refused untouched.
 */
const things = sqliteTable('things', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	name: text('name').notNull(),
	sortOrder: integer('sort_order').default(0).notNull(),
	deletedAt: integer('deleted_at', { mode: 'timestamp_ms' })
});

const sqlite = new Database(':memory:');
const testDb = drizzle(sqlite);
const audited: unknown[] = [];

vi.mock('$lib/server/db', () => ({ db: testDb }));
vi.mock('$lib/server/audit', () => ({ audit: (entry: unknown) => audited.push(entry) }));
vi.mock('$lib/server/cache', () => ({ invalidate: () => {} }));
vi.mock('$lib/server/upload', () => ({ savePublicImage: async () => 'file' }));
vi.mock('$lib/server/permissions', () => ({
	requirePermission: async () => ({ userId: 'u1', pillarIds: null }),
	pillarScopeOrNull: () => undefined,
	assertPillarAccess: () => {}
}));

const { contentCrud } = await import('./crud');
const { z } = await import('zod/v4');

const crud = contentCrud({
	table: things as never,
	label: 'Thing',
	addSchema: z.object({ name: z.string() }),
	editSchema: z.object({ id: z.number(), name: z.string() }),
	permission: 'settings.manage' as never,
	entity: 'pillar'
});

function post(ids: string) {
	const body = new FormData();
	body.set('ids', ids);
	return crud.actions.reorder({
		request: new Request('http://localhost/?/reorder', { method: 'POST', body })
	} as unknown as RequestEvent);
}

const order = () =>
	testDb
		.select({ id: things.id, sortOrder: things.sortOrder })
		.from(things)
		.orderBy(asc(things.sortOrder))
		.all();

beforeEach(() => {
	sqlite.exec('DROP TABLE IF EXISTS things');
	sqlite.exec(
		'CREATE TABLE things (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, deleted_at INTEGER)'
	);
	sqlite.exec(
		"INSERT INTO things (name, sort_order, deleted_at) VALUES ('a', 1, NULL), ('b', 2, NULL), ('c', 3, NULL), ('gone', 4, 1)"
	);
	audited.length = 0;
});

describe('contentCrud reorder', () => {
	it('saves the posted order with gaps, and audits it', async () => {
		const result = await post('3,1,2');
		expect(result).toEqual({ message: 'New order saved' });
		expect(order().filter((row) => row.id !== 4)).toEqual([
			{ id: 3, sortOrder: 10 },
			{ id: 1, sortOrder: 20 },
			{ id: 2, sortOrder: 30 }
		]);
		expect(audited).toMatchObject([{ action: 'reordered', metadata: { ids: [3, 1, 2] } }]);
	});

	it('refuses a list that is not exactly the live rows, and changes nothing', async () => {
		for (const ids of ['1,2', '1,2,3,4', '1,1,2', '1,2,99']) {
			const result = (await post(ids)) as { status?: number };
			expect(result.status).toBe(409);
		}
		expect(order().map((row) => row.sortOrder)).toEqual([1, 2, 3, 4]);
		expect(audited).toEqual([]);
	});

	it('refuses ids that are not ids', async () => {
		for (const ids of ['', 'a,b,c', '1,2,-3', '1.5,2,3']) {
			const result = (await post(ids)) as { status?: number };
			expect(result.status).toBe(400);
		}
	});

	it('says the table can be reordered', async () => {
		const loaded = await crud.load({} as RequestEvent);
		expect(loaded.reorderable).toBe(true);
	});
});

describe('contentCrud risk', async () => {
	const { optionalFlagField } = await import('$lib/forms/fields');
	const risky = contentCrud({
		table: things as never,
		label: 'Thing',
		addSchema: z.object({ name: z.string(), acknowledgeRisk: optionalFlagField() }),
		editSchema: z.object({ id: z.number(), name: z.string() }),
		permission: 'settings.manage' as never,
		entity: 'pillar',
		risk: (values) => (values.name === 'risky' ? 'This one is unusual.' : null)
	});

	function add(fields: Record<string, string>) {
		const body = new FormData();
		for (const [key, value] of Object.entries(fields)) body.set(key, value);
		return risky.actions.add({
			request: new Request('http://localhost/?/add', { method: 'POST', body })
		} as unknown as RequestEvent) as Promise<{ status?: number; data?: { form?: unknown } }>;
	}

	const names = () =>
		testDb
			.select({ name: things.name })
			.from(things)
			.all()
			.map((row) => row.name);

	it('lets an ordinary entry through without asking', async () => {
		await add({ name: 'plain' });
		expect(names()).toContain('plain');
	});

	it('refuses an unusual entry until it is acknowledged, then audits the warning', async () => {
		const refused = await add({ name: 'risky' });
		expect(refused.status).toBe(400);
		expect(names()).not.toContain('risky');

		// A posted "false" is not a tick.
		expect((await add({ name: 'risky', acknowledgeRisk: 'false' })).status).toBe(400);
		expect(names()).not.toContain('risky');

		await add({ name: 'risky', acknowledgeRisk: 'true' });
		expect(names()).toContain('risky');
		expect(audited.at(-1)).toMatchObject({
			action: 'created',
			metadata: { acknowledgedRisk: 'This one is unusual.' }
		});
	});
});
