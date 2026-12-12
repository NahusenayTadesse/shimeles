import { superValidate, message, setError } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { and, asc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod/v4';
import type { RequestEvent } from '@sveltejs/kit';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { db } from '$lib/server/db';
import { audit, type AuditEntity } from '$lib/server/audit';
import { savePublicImage } from '$lib/server/upload';
import { invalidate } from '$lib/server/cache';
import { requirePermission, type Permission } from '$lib/server/permissions';

/**
 * Rows owned by one parent record — a page's content blocks, a form's questions — from
 * admin-kit's `childCrud`, ported to SQLite and to this app's audit and permissions.
 *
 * `contentCrud` manages a table that stands alone; this manages one that belongs to something,
 * and the difference is the whole reason it exists separately:
 *
 *   - every read is scoped to the owner, so one form's questions never appear under another
 *   - the owner id is stamped **server-side** on insert, never taken from the form
 *   - edit, delete and reorder match the owner column as well as the row id, so a guessed id from
 *     another parent finds nothing
 *
 * The owner-scoped pieces (`softDeleteOwned`, `reorderOwned`, `nextSortOrder`) are exported on
 * their own, for a page whose add and edit build their rows specially but whose delete and
 * reorder are exactly these. The owner itself is the caller's to resolve and authorise first —
 * a POST naming a record that does not exist must be refused before a row is filed under it.
 */

// Drizzle does not expose columns by index; this is generic over arbitrary tables by design.
type ChildTable = SQLiteTable & Record<string, any>;
type AnySchema = z.ZodType<any, any>;
type Row = Record<string, any>;

/** The column on `table` called `ownerColumn`, or a loud failure at startup. */
function ownerOf(table: ChildTable, ownerColumn: string) {
	const owner = table[ownerColumn];
	if (!owner) throw new Error(`childCrud: ${ownerColumn} is not a column on this table`);
	return owner;
}

const live = (table: ChildTable): SQL | undefined =>
	'deletedAt' in table ? isNull(table.deletedAt) : undefined;

/** The live rows under one owner: in their hand-set order where the table has one. */
export function ownedRows(table: ChildTable, ownerColumn: string, ownerId: number) {
	return db
		.select()
		.from(table)
		.where(and(eq(ownerOf(table, ownerColumn), ownerId), live(table)))
		.orderBy(...(table.sortOrder ? [asc(table.sortOrder), asc(table.id)] : [asc(table.id)]));
}

/** The `sort_order` a row appended under this owner should take: one past the last. */
export function nextSortOrder(table: ChildTable, ownerColumn: string, ownerId: number): number {
	const [{ next }] = db
		.select({ next: sql<number>`coalesce(max(${table.sortOrder}), -1) + 1` })
		.from(table)
		.where(eq(ownerOf(table, ownerColumn), ownerId))
		.all();
	return Number(next);
}

/**
 * Soft-deletes one row, only if it is this owner's and still live. Returns whether it did: a row
 * id from another parent, or one already deleted, matches nothing and says so.
 */
export function softDeleteOwned(
	table: ChildTable,
	ownerColumn: string,
	id: number,
	ownerId: number,
	userId?: string | null
): boolean {
	const result = db
		.update(table)
		.set({
			deletedAt: new Date(),
			...('deletedBy' in table ? { deletedBy: userId ?? null } : {}),
			...('isActive' in table ? { isActive: false } : {})
		})
		.where(and(eq(table.id, id), eq(ownerOf(table, ownerColumn), ownerId), live(table)))
		.run();
	return result.changes > 0;
}

/**
 * Saves a hand-set order: `ids` must be exactly this owner's live rows, and each gets
 * `sort_order` 0, 1, 2… in one transaction. Anything else is `'stale'` and nothing is written —
 * a list that changed since it was loaded would otherwise be saved with two rows on one place.
 */
export function reorderOwned(
	table: ChildTable,
	ownerColumn: string,
	ownerId: number,
	ids: number[]
): 'saved' | 'stale' {
	const owner = ownerOf(table, ownerColumn);
	const current = new Set(
		db
			.select({ id: table.id })
			.from(table)
			.where(and(eq(owner, ownerId), live(table)))
			.all()
			.map((row) => Number(row.id))
	);
	if (
		ids.length !== current.size ||
		new Set(ids).size !== ids.length ||
		ids.some((id) => !current.has(id))
	) {
		return 'stale';
	}
	db.transaction((tx) => {
		ids.forEach((id, index) => {
			tx.update(table)
				.set({ sortOrder: index })
				.where(and(eq(table.id, id), eq(owner, ownerId)))
				.run();
		});
	});
	return 'saved';
}

/**
 * Thrown by a `transform` to refuse a write with a reason the person can act on. Without it the
 * only way out of a transform is an ordinary throw, reported as "Could not add" with a 500 — a
 * rule the person broke read as a fault in the system. `field` puts the message under that input.
 */
export class WriteRefused extends Error {
	constructor(
		readonly field: string | null,
		message: string
	) {
		super(message);
		this.name = 'WriteRefused';
	}
}

export interface ChildCrudOptions {
	table: ChildTable;
	/** The property on `table` holding the owner's id — `pageId`, `formDefinitionId`. */
	ownerColumn: string;
	/** Singular, human readable, for toasts: "Question". */
	label: string;
	addSchema: AnySchema;
	editSchema: AnySchema;
	/** The permission a write needs. Checked here: the action is reachable by any POST. */
	permission: Permission;
	/** What to call a row in the audit log. */
	entity: AuditEntity;
	/** Fields holding an uploaded File; saved to disk and stored as a filename. */
	fileFields?: string[];
	/**
	 * Last say over the values before they are written, with the owner already stamped. On an
	 * edit, `before` is the row as it stands. Throw `WriteRefused` to turn the write down.
	 */
	transform?: (values: Row, event: RequestEvent, before?: Row) => Row | Promise<Row>;
	/** Cache keys to drop after a write, so the public site picks the edit up. */
	invalidates?: string[];
}

const idSchema = z.object({ id: z.coerce.number().int().positive() });

export function childCrud({
	table,
	ownerColumn,
	label,
	addSchema,
	editSchema,
	permission,
	entity,
	fileFields = [],
	transform,
	invalidates = []
}: ChildCrudOptions) {
	const owner = ownerOf(table, ownerColumn);
	const dropCaches = () => invalidates.forEach((key) => invalidate(key));

	const refused = (form: Parameters<typeof message>[0], err: WriteRefused) => {
		if (err.field) setError(form, err.field as never, err.message);
		return message(form, { type: 'error', text: err.message }, { status: 400 });
	};

	const toRow = async (data: Row, userId: string) => {
		// `id` names the row, never a column to write.
		const values = { ...data };
		delete values.id;
		for (const field of fileFields) {
			const file = values[field];
			// No new upload means "keep whatever is already stored".
			if (file instanceof File && file.size > 0)
				values[field] = await savePublicImage(file, userId);
			else delete values[field];
		}
		return values;
	};

	return {
		/** This owner's rows, plus the three forms a section needs. The owner is already resolved. */
		load: async (ownerId: number) => {
			const [addForm, editForm, deleteForm, rows] = await Promise.all([
				superValidate(zod4(addSchema)),
				superValidate(zod4(editSchema)),
				superValidate(zod4(idSchema)),
				ownedRows(table, ownerColumn, ownerId)
			]);
			return { addForm, editForm, deleteForm, rows };
		},

		actions: {
			add: async (event: RequestEvent, ownerId: number) => {
				const access = await requirePermission(event, permission);
				const form = await superValidate(event.request, zod4(addSchema));
				if (!form.valid) {
					return message(
						form,
						{ type: 'error', text: 'Please check the form for errors' },
						{ status: 400 }
					);
				}
				try {
					let values = await toRow(form.data as Row, access.userId);
					// Stamped here, never read off the form: a client posting its own owner id would
					// otherwise file the row under somebody else's parent.
					values[ownerColumn] = ownerId;
					if (table.sortOrder && values.sortOrder === undefined) {
						values.sortOrder = nextSortOrder(table, ownerColumn, ownerId);
					}
					if ('createdBy' in table) values.createdBy = access.userId;
					if (transform) values = await transform(values, event);

					const [row] = await db.insert(table).values(values).returning({ id: table.id });
					dropCaches();
					audit({ event, action: 'created', entityType: entity, entityId: row?.id });
					return message(form, { type: 'success', text: `${label} added`, created: row?.id });
				} catch (err) {
					if (err instanceof WriteRefused) return refused(form, err);
					console.error(`Failed to add ${label}:`, err);
					return message(form, { type: 'error', text: `Could not add ${label}` }, { status: 500 });
				}
			},

			edit: async (event: RequestEvent, ownerId: number) => {
				const access = await requirePermission(event, permission);
				const form = await superValidate(event.request, zod4(editSchema));
				if (!form.valid) {
					return message(
						form,
						{ type: 'error', text: 'Please check the form for errors' },
						{ status: 400 }
					);
				}
				const rowId = Number((form.data as Row).id);
				// The owner is in the `where`, not the `set`: an edit never moves a row to another
				// parent, and a row id from another parent matches nothing.
				const scope = and(eq(table.id, rowId), eq(owner, ownerId), live(table));
				try {
					const [before] = await db.select().from(table).where(scope).limit(1);
					if (!before) {
						return message(
							form,
							{ type: 'error', text: `That ${label.toLowerCase()} no longer exists` },
							{ status: 404 }
						);
					}
					let values = await toRow(form.data as Row, access.userId);
					delete values[ownerColumn];
					if ('updatedBy' in table) values.updatedBy = access.userId;
					if ('updatedAt' in table) values.updatedAt = new Date();
					if (transform) values = await transform(values, event, before);

					await db.update(table).set(values).where(scope);
					dropCaches();
					audit({
						event,
						action: 'updated',
						entityType: entity,
						entityId: rowId,
						metadata: { fields: Object.keys(values) }
					});
					return message(form, { type: 'success', text: `${label} updated` });
				} catch (err) {
					if (err instanceof WriteRefused) return refused(form, err);
					console.error(`Failed to update ${label}:`, err);
					return message(
						form,
						{ type: 'error', text: `Could not update ${label}` },
						{ status: 500 }
					);
				}
			},

			delete: async (event: RequestEvent, ownerId: number) => {
				const access = await requirePermission(event, permission);
				const form = await superValidate(event.request, zod4(idSchema));
				if (!form.valid) {
					return message(form, { type: 'error', text: 'Invalid request' }, { status: 400 });
				}
				const removed = softDeleteOwned(table, ownerColumn, form.data.id, ownerId, access.userId);
				if (!removed) {
					return message(
						form,
						{ type: 'error', text: `That ${label.toLowerCase()} no longer exists` },
						{ status: 404 }
					);
				}
				dropCaches();
				audit({ event, action: 'deleted', entityType: entity, entityId: form.data.id });
				return message(form, { type: 'success', text: `${label} deleted` });
			}
		}
	};
}

/**
 * A page's child sections as form actions, generated rather than written out:
 *
 *     export const actions = {
 *       ...childActions({ Field: fields }, resolveForm),
 *       …
 *     };
 *
 * gives `addField`, `editField` and `deleteField`. `owner` resolves and authorises the parent
 * from the request, and is called on every post: a POST to a record that does not exist must be
 * refused before a child row is filed under it.
 */
export function childActions<K extends string>(
	sections: Record<K, ReturnType<typeof childCrud>>,
	owner: (event: RequestEvent) => Promise<number>
) {
	const actions: Record<string, (event: RequestEvent) => Promise<unknown>> = {};
	for (const [key, section] of Object.entries(sections) as [K, ReturnType<typeof childCrud>][]) {
		actions[`add${key}`] = async (event) => section.actions.add(event, await owner(event));
		actions[`edit${key}`] = async (event) => section.actions.edit(event, await owner(event));
		actions[`delete${key}`] = async (event) => section.actions.delete(event, await owner(event));
	}
	return actions;
}
