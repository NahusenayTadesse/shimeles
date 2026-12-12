import { beforeEach, describe, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { asc } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * `childCrud` against a real (in-memory) SQLite table of questions owned by forms. What is under
 * test is the owner: every read, write, delete and reorder stays inside the parent it was given.
 */
const questions = sqliteTable('questions', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	formId: integer('form_id').notNull(),
	label: text('label').notNull(),
	sortOrder: integer('sort_order').default(0).notNull(),
	deletedAt: integer('deleted_at', { mode: 'timestamp_ms' })
});

const sqlite = new Database(':memory:');
const testDb = drizzle(sqlite);
const audited: { action: string; entityId?: unknown }[] = [];

vi.mock('$lib/server/db', () => ({ db: testDb }));
vi.mock('$lib/server/audit', () => ({
	audit: (entry: { action: string }) => audited.push(entry)
}));
vi.mock('$lib/server/cache', () => ({ invalidate: () => {} }));
vi.mock('$lib/server/upload', () => ({ savePublicImage: async () => 'file' }));
vi.mock('$lib/server/permissions', () => ({
	requirePermission: async () => ({ userId: 'u1', pillarIds: null })
}));

const { childCrud, childActions, nextSortOrder, reorderOwned, softDeleteOwned, ownedRows } =
	await import('./childCrud');
const { z } = await import('zod/v4');

const table = questions as never;
const crud = childCrud({
	table,
	ownerColumn: 'formId',
	label: 'Question',
	addSchema: z.object({ label: z.string().min(1) }),
	editSchema: z.object({ id: z.coerce.number(), label: z.string().min(1) }),
	permission: 'forms.manage' as never,
	entity: 'form_field'
});

const post = (fields: Record<string, string>) => {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.set(key, value);
	return { request: new Request('http://localhost/', { method: 'POST', body }) } as RequestEvent;
};

const all = () => testDb.select().from(questions).orderBy(asc(questions.id)).all();

beforeEach(() => {
	sqlite.exec('DROP TABLE IF EXISTS questions');
	sqlite.exec(
		'CREATE TABLE questions (id INTEGER PRIMARY KEY AUTOINCREMENT, form_id INTEGER NOT NULL, label TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, deleted_at INTEGER)'
	);
	// Form 1 has questions 1–3; form 2 has question 4.
	sqlite.exec(
		"INSERT INTO questions (form_id, label, sort_order) VALUES (1, 'a', 0), (1, 'b', 1), (1, 'c', 2), (2, 'other', 0)"
	);
	audited.length = 0;
});

describe('owned primitives', () => {
	it('lists only the owner’s live rows, in their order', async () => {
		softDeleteOwned(table, 'formId', 2, 1);
		expect(
			(await ownedRows(table, 'formId', 1)).map((row: { label: string }) => row.label)
		).toEqual(['a', 'c']);
	});

	it('appends after the last row of that owner', () => {
		expect(nextSortOrder(table, 'formId', 1)).toBe(3);
		expect(nextSortOrder(table, 'formId', 9)).toBe(0);
	});

	it('deletes nothing for a row of another owner, or one already gone', () => {
		expect(softDeleteOwned(table, 'formId', 4, 1)).toBe(false);
		expect(softDeleteOwned(table, 'formId', 1, 1)).toBe(true);
		expect(softDeleteOwned(table, 'formId', 1, 1)).toBe(false);
		expect(all().find((row) => row.id === 4)?.deletedAt).toBeNull();
	});

	it('reorders the whole list or nothing', () => {
		expect(reorderOwned(table, 'formId', 1, [3, 1])).toBe('stale');
		expect(reorderOwned(table, 'formId', 1, [3, 1, 4])).toBe('stale');
		expect(reorderOwned(table, 'formId', 1, [3, 3, 1])).toBe('stale');
		expect(all().map((row) => row.sortOrder)).toEqual([0, 1, 2, 0]);

		expect(reorderOwned(table, 'formId', 1, [3, 1, 2])).toBe('saved');
		expect(all().map((row) => row.sortOrder)).toEqual([1, 2, 0, 0]);
	});
});

describe('childCrud actions', () => {
	it('stamps the owner it was given, not one the form posted', async () => {
		await crud.actions.add(post({ label: 'new', formId: '2' }), 1);
		const added = all().at(-1)!;
		expect(added).toMatchObject({ label: 'new', formId: 1, sortOrder: 3 });
		expect(audited).toMatchObject([{ action: 'created', entityId: added.id }]);
	});

	it('will not edit or delete another owner’s row', async () => {
		const edited = (await crud.actions.edit(post({ id: '4', label: 'hijacked' }), 1)) as {
			status?: number;
		};
		expect(edited.status).toBe(404);
		const removed = (await crud.actions.delete(post({ id: '4' }), 1)) as { status?: number };
		expect(removed.status).toBe(404);
		expect(all().find((row) => row.id === 4)).toMatchObject({ label: 'other', deletedAt: null });
		expect(audited).toEqual([]);
	});

	it('edits and deletes its own', async () => {
		await crud.actions.edit(post({ id: '2', label: 'renamed' }), 1);
		await crud.actions.delete(post({ id: '3' }), 1);
		expect(all().find((row) => row.id === 2)?.label).toBe('renamed');
		expect(all().find((row) => row.id === 3)?.deletedAt).not.toBeNull();
	});

	it('names the actions from the section keys and resolves the owner on every post', async () => {
		const owner = vi.fn(async () => 1);
		const actions = childActions({ Question: crud }, owner);
		expect(Object.keys(actions)).toEqual(['addQuestion', 'editQuestion', 'deleteQuestion']);
		await actions.addQuestion(post({ label: 'via actions' }));
		expect(owner).toHaveBeenCalledOnce();
		expect(all().at(-1)).toMatchObject({ label: 'via actions', formId: 1 });
	});
});
