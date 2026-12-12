<script lang="ts">
	import PageHeader from '$lib/components/PageHeader.svelte';
	import DataTable from '$lib/components/Table/data-table.svelte';
	import CrudDialog, { type CrudField } from '$lib/components/Table/crud-dialog.svelte';
	import { deserialize } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { toast } from 'svelte-sonner';

	let {
		title,
		description,
		addTitle,
		addForm,
		fields,
		columns,
		rows,
		emptyMessage = '',
		caseScoped = false,
		rowHref = undefined
	}: {
		title: string;
		/** One line telling the admin where this content shows up on the site. */
		description: string;
		addTitle: string;
		addForm: any;
		fields: CrudField[];
		columns: any[];
		rows: any[];
		/** Overrides the generic "nothing here yet" sentence under the table. */
		emptyMessage?: string;
		/** Case data, so an empty table may mean "no programme assigned". */
		caseScoped?: boolean;
		/** Where a row leads, for a list whose rows open a record of their own. */
		rowHref?: (row: any) => string | null | undefined;
	} = $props();

	/**
	 * Drag handles on every screen whose table keeps an order: `contentCrud` says so in its
	 * load (`reorderable`) and owns the `reorder` action that saves it, scope and audit included.
	 */
	const reorderable = $derived(page.data?.reorderable === true);

	async function reorder(ids: string[]): Promise<boolean> {
		const body = new FormData();
		body.set('ids', ids.join(','));
		try {
			const response = await fetch('?/reorder', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await response.text());
			if (result.type === 'success') {
				const text = (result.data as { message?: unknown } | undefined)?.message;
				if (typeof text === 'string') toast.success(text);
				await invalidateAll();
				return true;
			}
			const error =
				result.type === 'failure' ? (result.data as { error?: unknown } | undefined)?.error : null;
			toast.error(typeof error === 'string' ? error : 'Could not save the new order');
		} catch {
			toast.error('Could not save the new order');
		}
		return false;
	}

	/*
	 * The table is rebuilt when rows come or go (its page size is read once, from how many it
	 * was given), but not when they only change order or wording — a saved order would
	 * otherwise rebuild it under the handle somebody is still moving with the arrow keys.
	 */
	const rowSet = $derived(
		rows
			.map((row) => String(row.id))
			.sort()
			.join()
	);
</script>

<div class="flex flex-col gap-4 p-2">
	<PageHeader {title} {description}>
		{#snippet actions()}
			<CrudDialog title={addTitle} data={addForm} action="?/add" {fields} />
		{/snippet}
	</PageHeader>

	{#key rowSet}
		<DataTable
			{columns}
			data={rows}
			search={true}
			fileName={title}
			{caseScoped}
			{rowHref}
			getRowId={(row: any) => String(row.id)}
			reorder={reorderable ? reorder : undefined}
			emptyMessage={emptyMessage ||
				`Nothing has been added yet. Use “${addTitle}” above to create the first one.`}
		/>
	{/key}
</div>
