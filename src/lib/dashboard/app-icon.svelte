<script lang="ts">
	import { cn } from '$lib/utils.js';
	import type { DashboardApp } from './nav';

	/**
	 * An app's icon on its coloured square — the same mark on the Overview tile, in the sidebar
	 * and on the app's own page, so the reader learns one picture per app.
	 */
	let {
		app,
		size = 'md',
		class: className = ''
	}: {
		app: Pick<DashboardApp, 'icon' | 'color'>;
		size?: 'sm' | 'md' | 'lg';
		class?: string;
	} = $props();

	const box = { sm: 'size-7 rounded-md', md: 'size-10 rounded-lg', lg: 'size-16 rounded-2xl' };
	const glyph = { sm: 'size-4', md: 'size-5', lg: 'size-8' };
</script>

<span
	class={cn(
		'inline-flex shrink-0 items-center justify-center text-white shadow-sm',
		box[size],
		className
	)}
	style:background-color={app.color ?? 'var(--primary)'}
	aria-hidden="true"
>
	{#if app.icon}<app.icon class={glyph[size]} />{/if}
</span>
