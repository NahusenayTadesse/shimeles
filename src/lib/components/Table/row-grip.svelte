<script lang="ts">
	import { GripVertical } from '@lucide/svelte';

	/**
	 * The handle a row is dragged by in a `DataTable` with `reorder`. Pointer events rather than
	 * the browser's drag and drop, which phones do not fire; the arrow keys move the row one place.
	 * Disabled while the table is sorted, searched or filtered, when the rows on screen are not the
	 * list's own order.
	 */
	let {
		label,
		disabled = false,
		dragging = false,
		onpointerdown,
		onkeydown
	}: {
		/** What a screen reader hears, and the tooltip: how to use it, or why it is off. */
		label: string;
		disabled?: boolean;
		/** This row is the one being dragged. */
		dragging?: boolean;
		onpointerdown: (event: PointerEvent) => void;
		onkeydown: (event: KeyboardEvent) => void;
	} = $props();
</script>

<button
	type="button"
	aria-label={label}
	title={label}
	{disabled}
	{onpointerdown}
	{onkeydown}
	class={[
		'flex h-7 w-6 touch-none items-center justify-center rounded text-muted-foreground',
		disabled
			? 'cursor-not-allowed opacity-30'
			: 'cursor-grab hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
		dragging && 'cursor-grabbing bg-muted text-foreground'
	]}
>
	<GripVertical class="size-4" aria-hidden="true" />
</button>
