<script lang="ts" module>
	import type { Item } from '$lib/global.svelte';

	/** An option chosen by picture: a payment method by its logo, a programme by its photograph. */
	export type ImageItem = Item & {
		/** A stored filename (served from `/files`) or an absolute URL. */
		image?: string | null;
		/** Beside the name, in the accent colour: a currency, a price. */
		meta?: string | null;
		description?: string | null;
	};
</script>

<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { assetUrl } from '$lib/assets';

	/**
	 * A choice made by picture, where a dropdown would hide exactly what the choice is about.
	 *
	 * `multiple` off, it is a radio group and `value` is one item's value; on, a set of
	 * checkboxes and `value` is an array. Values keep the type the items gave them — a numeric id
	 * stays a number — so the schema reads them as it would from a select.
	 *
	 * The cards are real radios and checkboxes, named `name`, so the form posts the choice
	 * without a hidden input, and the arrow keys, Space and a screen reader work as on any radio
	 * group. `layout="photo"` gives each option a picture above its name; `layout="logo"` a row
	 * with a small logo at the start, which suits a mark better than a crop does.
	 */
	let {
		items = [],
		value = $bindable(),
		name,
		multiple = false,
		layout = 'photo',
		id = undefined,
		labelledBy = undefined,
		describedBy = undefined,
		invalid = false,
		required = false,
		disabled = false
	}: {
		items: ImageItem[];
		value?: ImageItem['value'] | ImageItem['value'][] | null;
		name: string;
		multiple?: boolean;
		layout?: 'photo' | 'logo';
		/** Prefixes the inputs' ids, so two pickers on one page do not share them. */
		id?: string;
		/** The id of the field's visible label: a group is named by it, not by `<label for>`. */
		labelledBy?: string;
		describedBy?: string;
		invalid?: boolean;
		/** Single only: a radio group can say it needs an answer; a checklist cannot. */
		required?: boolean;
		disabled?: boolean;
	} = $props();

	const prefix = $derived(id ?? name);

	/* Compared as strings, as the select does: a form that loaded `"3"` still finds item `3`. */
	const chosen = $derived(
		new Set(
			(multiple ? (Array.isArray(value) ? value : []) : value == null ? [] : [value]).map(String)
		)
	);

	function pick(item: ImageItem, on: boolean) {
		if (!multiple) {
			if (on) value = item.value;
			return;
		}
		const key = String(item.value);
		// Rebuilt from the items, so every value keeps its own type and the list's order.
		value = items
			.filter((other) => (String(other.value) === key ? on : chosen.has(String(other.value))))
			.map((other) => other.value);
	}

	/** With no picture among the options, the cards are text only: no empty picture area. */
	const pictured = $derived(items.some((item) => item.image));
</script>

{#snippet tick()}
	<span
		class={[
			'flex size-5 shrink-0 items-center justify-center border-2 border-border text-transparent transition-colors',
			'group-has-[:checked]:border-primary group-has-[:checked]:bg-primary group-has-[:checked]:text-primary-foreground',
			multiple ? 'rounded-md' : 'rounded-full'
		]}
		aria-hidden="true"
	>
		<Check class="size-3.5" />
	</span>
{/snippet}

<div
	id={prefix}
	role={multiple ? 'group' : 'radiogroup'}
	aria-labelledby={labelledBy}
	aria-describedby={describedBy}
	aria-invalid={invalid ? 'true' : undefined}
	aria-required={!multiple && required ? 'true' : undefined}
	class={layout === 'logo'
		? 'grid gap-2'
		: 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-3'}
>
	{#each items as item (item.value)}
		{@const off = disabled || item.disabled}
		<label
			for="{prefix}-{item.value}"
			class={[
				'group relative flex overflow-hidden rounded-2xl border bg-card text-card-foreground transition-all',
				layout === 'logo' ? 'items-center gap-3 p-3' : 'flex-col',
				'has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50',
				'has-[:checked]:border-primary has-[:checked]:bg-primary/5',
				invalid && 'border-destructive',
				off ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:border-primary/50'
			]}
		>
			<input
				id="{prefix}-{item.value}"
				type={multiple ? 'checkbox' : 'radio'}
				{name}
				value={String(item.value)}
				checked={chosen.has(String(item.value))}
				disabled={off}
				required={!multiple && required}
				onchange={(event) => pick(item, event.currentTarget.checked)}
				class="sr-only"
			/>

			{#if layout === 'logo'}
				{#if pictured}
					<span
						class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white"
					>
						{#if item.image}
							<img src={assetUrl(item.image)} alt="" class="size-full object-contain p-1" />
						{:else}
							<span class="font-semibold text-muted-foreground uppercase" aria-hidden="true"
								>{item.name.charAt(0)}</span
							>
						{/if}
					</span>
				{/if}
				<span class="flex min-w-0 flex-1 flex-col">
					<span class="text-sm font-medium">{item.name}</span>
					{#if item.description}
						<span class="text-xs text-muted-foreground">{item.description}</span>
					{/if}
				</span>
				{#if item.meta}
					<span class="shrink-0 text-xs font-semibold text-primary">{item.meta}</span>
				{/if}
				{@render tick()}
			{:else}
				{#if pictured}
					<span class="relative block aspect-[4/3] w-full overflow-hidden bg-muted">
						{#if item.image}
							<img
								src={assetUrl(item.image)}
								alt=""
								loading="lazy"
								class="h-full w-full object-cover transition-transform group-hover:scale-105"
							/>
						{:else}
							<span
								class="flex h-full w-full items-center justify-center text-3xl font-semibold text-muted-foreground uppercase"
								aria-hidden="true">{item.name.charAt(0)}</span
							>
						{/if}
					</span>
				{/if}
				<span class="flex flex-1 flex-col gap-1 p-3">
					<span class="flex items-start justify-between gap-2">
						<span class="text-sm font-medium">{item.name}</span>
						{#if item.meta}
							<span class="shrink-0 text-sm font-semibold text-primary">{item.meta}</span>
						{/if}
						{@render tick()}
					</span>
					{#if item.description}
						<span class="text-xs text-muted-foreground">{item.description}</span>
					{/if}
				</span>
			{/if}
		</label>
	{/each}
</div>
