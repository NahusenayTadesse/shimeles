<script lang="ts">
	import { LayoutGrid } from '@lucide/svelte';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { page } from '$app/state';
	import { currentApp, type DashboardApp } from './nav';

	/**
	 * Which part of the dashboard this is, and a grid of the others to jump to — from a donation
	 * straight to the case board without scrolling the sidebar past Website and System.
	 */
	let { apps, onnavigate }: { apps: DashboardApp[]; onnavigate?: () => void } = $props();

	let open = $state(false);
	const here = $derived(currentApp(apps, page.url.pathname));

	function go() {
		open = false;
		onnavigate?.();
	}
</script>

{#if apps.length > 1}
	<div class="flex items-center gap-2">
		<Popover.Root bind:open>
			<Popover.Trigger>
				{#snippet child({ props })}
					<Button
						{...props}
						variant="outline"
						size="icon"
						class="size-8 shrink-0"
						title="All parts of the dashboard"
						aria-label="All parts of the dashboard"
					>
						<LayoutGrid class="size-4" />
					</Button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content align="start" class="w-72 p-2">
				<div class="grid grid-cols-2 gap-1">
					{#each apps as app (app.id)}
						<a
							href={app.entry}
							onclick={go}
							aria-current={here?.id === app.id ? 'page' : undefined}
							class="relative flex flex-col items-center gap-1.5 rounded-md p-3 text-center text-xs font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-none aria-[current=page]:bg-primary/10"
						>
							{#if app.icon}<app.icon class="size-5 text-primary" />{/if}
							{app.title}
							{#if app.badge > 0}
								<span
									class="absolute top-1 right-1 min-w-5 rounded-full bg-destructive px-1 text-[10px] text-white tabular-nums"
									>{app.badge > 99 ? '99+' : app.badge}</span
								>
							{/if}
						</a>
					{/each}
				</div>
				<Button href="/dashboard" variant="ghost" size="sm" class="mt-1 w-full" onclick={go}>
					Overview
				</Button>
			</Popover.Content>
		</Popover.Root>
		<span class="truncate text-xs font-medium text-sidebar-foreground/80">
			{here?.title ?? 'Overview'}
		</span>
	</div>
{/if}
