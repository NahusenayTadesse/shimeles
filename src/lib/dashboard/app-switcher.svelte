<script lang="ts">
	import { LayoutGrid } from '@lucide/svelte';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { page } from '$app/state';
	import AppIcon from './app-icon.svelte';
	import { currentApp, type DashboardApp } from './nav';

	/**
	 * The top of the sidebar: which app this is, and a grid of the others to jump to — straight
	 * from one app to another, without a stop on Overview.
	 */
	let {
		apps,
		badges = {},
		onnavigate
	}: { apps: DashboardApp[]; badges?: Record<string, number>; onnavigate?: () => void } = $props();

	let open = $state(false);
	const here = $derived(currentApp(apps, page.url.pathname));

	function go() {
		open = false;
		onnavigate?.();
	}
</script>

{#if apps.length}
	<div class="flex items-center gap-2">
		<Popover.Root bind:open>
			<Popover.Trigger>
				{#snippet child({ props })}
					<Button
						{...props}
						variant="outline"
						size="icon"
						class="size-8 shrink-0"
						title="All apps"
						aria-label="All apps"
					>
						<LayoutGrid class="size-4" />
					</Button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content align="start" class="w-72 p-2">
				<div class="grid grid-cols-2 gap-1">
					{#each apps as app (app.id)}
						{@const waiting = badges[app.id] ?? 0}
						<a
							href={app.entry}
							onclick={go}
							aria-current={here?.id === app.id ? 'page' : undefined}
							class="relative flex flex-col items-center gap-1.5 rounded-md p-3 text-center text-xs font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-none aria-[current=page]:bg-accent"
						>
							<AppIcon {app} size="md" />
							{app.title}
							{#if waiting > 0}
								<span
									class="absolute top-1 right-1 min-w-5 rounded-full bg-destructive px-1 text-[10px] text-white tabular-nums"
									>{waiting > 99 ? '99+' : waiting}</span
								>
							{/if}
						</a>
					{/each}
				</div>
				<Button href="/dashboard" variant="ghost" size="sm" class="mt-1 w-full" onclick={go}>
					All apps
				</Button>
			</Popover.Content>
		</Popover.Root>
		{#if here}
			<a
				href={here.entry}
				onclick={onnavigate}
				class="flex min-w-0 items-center gap-2 rounded-md px-1 py-1 hover:bg-sidebar-accent"
			>
				<AppIcon app={here} size="sm" />
				<span class="truncate text-sm font-semibold text-sidebar-foreground">{here.title}</span>
			</a>
		{:else}
			<span class="truncate text-sm font-semibold text-sidebar-foreground">Apps</span>
		{/if}
	</div>
{/if}
