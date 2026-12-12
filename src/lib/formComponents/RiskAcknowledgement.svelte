<script lang="ts">
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import { TriangleAlert } from '@lucide/svelte';

	/**
	 * A warning somebody has to accept before an entry goes through — money paid against a case
	 * nobody approved, say — where the system cannot know the entry is wrong, only that it is
	 * unusual. It asks rather than refuses.
	 *
	 * The warning comes from the server (`contentCrud`'s `risk`), and the server checks the tick:
	 * a box in a dialog is a courtesy, not a control.
	 */
	let {
		show = false,
		title = 'Check this first',
		message = '',
		name = 'acknowledgeRisk',
		confirmLabel = 'I have checked, and want to go ahead',
		checked = $bindable(false)
	}: {
		/** Only rendered when the entry is actually unusual. */
		show?: boolean;
		title?: string;
		message?: string;
		/** Form field posted alongside the rest of the form. */
		name?: string;
		confirmLabel?: string;
		checked?: boolean;
	} = $props();
</script>

{#if show}
	<div
		class="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3"
		role="alert"
	>
		<p class="flex items-center gap-2 text-sm font-semibold text-destructive">
			<TriangleAlert class="size-4 shrink-0" />
			{title}
		</p>
		{#if message}
			<p class="text-sm text-muted-foreground">{message}</p>
		{/if}
		<label class="mt-1 flex items-center gap-2 text-sm font-medium">
			<Checkbox bind:checked aria-label={title} />
			{confirmLabel}
		</label>
		<!--
			Rendered only when ticked, never as value="false". A string "false" is truthy, so a
			field that is always present is one coercion away from reading as acknowledged;
			absent-means-no cannot go wrong that way.
		-->
		{#if checked}
			<input type="hidden" {name} value="true" />
		{/if}
	</div>
{/if}
