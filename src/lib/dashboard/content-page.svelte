<script lang="ts">
	import PageHeader from '$lib/components/PageHeader.svelte';
	import DataTable from '$lib/components/Table/data-table.svelte';
	import CrudDialog, { type CrudField } from '$lib/components/Table/crud-dialog.svelte';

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
</script>

<div class="flex flex-col gap-4 p-2">
	<PageHeader {title} {description}>
		{#snippet actions()}
			<CrudDialog title={addTitle} data={addForm} action="?/add" {fields} />
		{/snippet}
	</PageHeader>

	{#key rows}
		<DataTable
			{columns}
			data={rows}
			search={true}
			fileName={title}
			{caseScoped}
			{rowHref}
			emptyMessage={emptyMessage ||
				`Nothing has been added yet. Use “${addTitle}” above to create the first one.`}
		/>
	{/key}
</div>
