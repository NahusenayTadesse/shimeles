<script lang="ts">
	import AppIcon from './app-icon.svelte';
	import type { DashboardApp } from './nav';

	/**
	 * The launcher: one large tile per app this person may use, with a count where something is
	 * waiting in it. Each opens the app's own page — what is waiting, and every screen with a line
	 * on what it is for — so the reader picks where they are going before a menu is put in front
	 * of them.
	 */
	let { apps, badges = {} }: { apps: DashboardApp[]; badges?: Record<string, number> } = $props();
</script>

{#if apps.length}
	<ul class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
		{#each apps as app (app.id)}
			{@const waiting = badges[app.id] ?? 0}
			<li>
				<a
					href={app.entry}
					class="group relative flex h-full flex-col items-center gap-3 rounded-xl border bg-card p-5 text-center no-underline shadow-xs transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
				>
					<AppIcon {app} size="lg" class="transition group-hover:scale-105" />
					<span class="font-heading font-semibold text-foreground">{app.title}</span>
					{#if app.description}
						<span class="line-clamp-2 text-xs text-muted-foreground">{app.description}</span>
					{/if}
					{#if waiting > 0}
						<span
							class="absolute top-2 right-2 min-w-6 rounded-full bg-destructive px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums"
							aria-label="{waiting} waiting in {app.title}"
						>
							{waiting > 99 ? '99+' : waiting}
						</span>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
{/if}
