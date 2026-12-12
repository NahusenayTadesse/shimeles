<script lang="ts">
	import type { DashboardApp } from './nav';

	/**
	 * One tile per part of the dashboard this person may use, with how much is waiting in it.
	 * The reader picks where they are going before any menu is put in front of them; the queue
	 * under it on Overview says exactly what is waiting.
	 */
	let { apps }: { apps: DashboardApp[] } = $props();
</script>

{#if apps.length > 1}
	<ul class="grid grid-cols-2 gap-3 lg:grid-cols-4">
		{#each apps as app (app.id)}
			<li>
				<a
					href={app.entry}
					class="group relative flex h-full flex-col gap-2 rounded-xl border bg-card p-4 no-underline shadow-xs transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
				>
					{#if app.icon}
						<span
							class="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary"
						>
							<app.icon class="size-5" />
						</span>
					{/if}
					<span class="font-heading font-semibold text-foreground">{app.title}</span>
					{#if app.description}
						<span class="text-xs text-muted-foreground">{app.description}</span>
					{/if}
					{#if app.badge > 0}
						<span
							class="absolute top-3 right-3 min-w-6 rounded-full bg-destructive px-1.5 py-0.5 text-center text-xs font-semibold text-white tabular-nums"
							aria-label="{app.badge} waiting in {app.title}"
						>
							{app.badge > 99 ? '99+' : app.badge}
						</span>
					{/if}
				</a>
			</li>
		{/each}
	</ul>
{/if}
