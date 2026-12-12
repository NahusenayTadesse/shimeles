<script lang="ts">
	import Chart from '$lib/components/chart.svelte';
	import * as Select from '$lib/components/ui/select/index.js';
	import { KIND_LABELS, kindsFor, resolveKind, type ChartKind } from '$lib/charts/types';

	/**
	 * The chart pane above a table.
	 *
	 * **It draws the same tallies the column filters use, and that is the design.** A chart and
	 * a filter menu that count separately will eventually disagree, and the wrong one is
	 * whichever the reader believed. Both read the table's `facets`, so a bar's height and the
	 * number beside that value in its filter cannot drift apart. Like the filters, it counts every
	 * row the table holds, before filtering — the chart describes the list, not the page.
	 *
	 * Clicking a bar or a slice filters by it: a chart that shows you something interesting and
	 * cannot take you to it is a picture rather than a control.
	 */
	type Facet = {
		id: string;
		label: string;
		values: { value: string; count: number; label: string }[];
		selected: string[];
	};

	let {
		facets,
		onToggle,
		subject = 'rows'
	}: {
		facets: Facet[];
		onToggle: (id: string, value: string) => void;
		/** What one counted thing is, for the tooltip: "applications". */
		subject?: string;
	} = $props();

	let chosen = $state('');
	let requestedKind = $state<ChartKind | ''>('');

	const facet = $derived(facets.find((entry) => entry.id === chosen) ?? facets[0]);

	const series = $derived(
		facet
			? (() => {
					const points = facet.values.map((entry) => ({ label: entry.label, value: entry.count }));
					return {
						id: `table-${facet.id}`,
						title: `${subject} by ${facet.label.toLowerCase()}`,
						unit: subject,
						kinds: kindsFor(points),
						points
					};
				})()
			: null
	);

	const kind = $derived(series ? resolveKind(series, requestedKind) : 'bar');

	const picked = $derived(
		facet ? facet.values.filter((entry) => facet.selected.includes(entry.value)) : []
	);
</script>

{#if facet && series}
	<div class="flex flex-col gap-3 rounded-md border p-3">
		<div class="flex flex-wrap items-center gap-2">
			<span class="text-xs tracking-wide text-muted-foreground uppercase">Chart</span>
			<Select.Root type="single" bind:value={chosen}>
				<Select.Trigger class="h-8 w-44 text-xs" aria-label="Column to chart">
					{facet.label}
				</Select.Trigger>
				<Select.Content>
					{#each facets as entry (entry.id)}
						<Select.Item value={entry.id}>{entry.label}</Select.Item>
					{/each}
				</Select.Content>
			</Select.Root>

			{#if series.kinds.length > 1}
				<Select.Root
					type="single"
					value={kind}
					onValueChange={(value) => (requestedKind = value as ChartKind)}
				>
					<Select.Trigger class="h-8 w-32 text-xs" aria-label="Chart type">
						{KIND_LABELS[kind]}
					</Select.Trigger>
					<Select.Content>
						{#each series.kinds as option (option)}
							<Select.Item value={option}>{KIND_LABELS[option]}</Select.Item>
						{/each}
					</Select.Content>
				</Select.Root>
			{/if}

			<span class="ml-auto text-xs text-muted-foreground">Click a bar or slice to filter by it</span
			>
		</div>

		<Chart
			{series}
			{kind}
			height={220}
			onpick={(index) => {
				const entry = facet.values[index];
				if (entry) onToggle(facet.id, entry.value);
			}}
		/>

		{#if picked.length}
			<p class="text-xs text-muted-foreground">
				Filtered by {picked.map((entry) => entry.label).join(', ')}
			</p>
		{/if}
	</div>
{/if}
