<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import { Badge } from '$lib/components/ui/badge/index.js';

	/**
	 * A board: columns of cards, side by side — volunteers by the stage they are at, cases by
	 * status. Each column scrolls on its own when it runs long; the board scrolls sideways on a
	 * narrow screen rather than squeezing its columns.
	 *
	 *     <Board columns={stages}>
	 *       {#snippet card(volunteer)}<Card.Root>…</Card.Root>{/snippet}
	 *     </Board>
	 *
	 * Display only. A board never moves a record by itself: a stage change is still a post to the
	 * action that owns it (`setVolunteerStatus`, `setSubmissionStatus`), so a card dragged into
	 * "Approved" could not skip the safeguarding gate even if dragging were added.
	 */
	type Column = {
		key: string;
		title: string;
		/** Under the title: what the stage means. */
		hint?: string;
		items: T[];
		/** Tints the column: a stage needing attention, a stage that is done. */
		tone?: 'default' | 'muted' | 'warning' | 'primary';
	};

	let {
		columns,
		card,
		heading = undefined,
		empty = 'Nothing here',
		minColumnWidth = '16rem',
		class: className = ''
	}: {
		columns: Column[];
		card: Snippet<[T]>;
		/** Instead of the plain title: a coloured status badge, say. The count stays beside it. */
		heading?: Snippet<[Column]>;
		/** What an empty column says. */
		empty?: string;
		minColumnWidth?: string;
		class?: string;
	} = $props();

	const TONE = {
		default: 'bg-muted/40',
		muted: 'bg-muted/20',
		warning: 'bg-warning/10',
		primary: 'bg-primary/5'
	} as const;
</script>

<div class="flex gap-3 overflow-x-auto pb-2 {className}" role="list">
	{#each columns as column (column.key)}
		<section
			role="listitem"
			aria-label={column.title}
			class="flex shrink-0 flex-col gap-2 border p-2 {TONE[column.tone ?? 'default']}"
			style="width: {minColumnWidth}; min-width: {minColumnWidth}"
		>
			<header class="flex items-start justify-between gap-2 px-1 pt-1">
				<div class="min-w-0">
					{#if heading}
						{@render heading(column)}
					{:else}
						<p class="truncate text-sm font-semibold">{column.title}</p>
					{/if}
					{#if column.hint}<p class="truncate text-xs text-muted-foreground">{column.hint}</p>{/if}
				</div>
				<Badge variant="secondary" class="tabular-nums">{column.items.length}</Badge>
			</header>
			<div class="flex max-h-[70vh] flex-col gap-2 overflow-y-auto">
				{#each column.items as item, i (i)}
					{@render card(item)}
				{:else}
					<p class="px-1 py-6 text-center text-xs text-muted-foreground">{empty}</p>
				{/each}
			</div>
		</section>
	{/each}
</div>
