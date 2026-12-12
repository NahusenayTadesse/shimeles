<script lang="ts">
	import { ArrowRight, CircleCheck } from '@lucide/svelte';
	import { Button } from '$lib/components/ui/button/index.js';
	import AppIcon from '$lib/dashboard/app-icon.svelte';
	import { appScreens, dashboardApps, visibleSections } from '$lib/dashboard/nav';
	import type { Permission } from '$lib/permissions';
	import { cn } from '$lib/utils';

	let { data } = $props();

	/**
	 * An app's page, as the stock-management dashboard has them: the app's mark and what it is
	 * for, its main buttons, what is waiting in it, and a card for every screen with a line on
	 * what that screen does. The tile on Overview opens this, so somebody new to a part of the
	 * dashboard sees what it holds in words rather than a bare menu, and a regular sees first
	 * what needs them.
	 */
	const app = $derived(
		dashboardApps(visibleSections(data.counts ?? {}, data.access.permissions as Permission[])).find(
			(entry) => entry.id === data.appId
		)
	);
	const screens = $derived(app ? appScreens(app) : []);
	const tasks = $derived(data.tasks?.[data.appId] ?? []);

	/**
	 * Each app's main buttons: the screens most visits to it are for. Any this person cannot
	 * open are left out, because only their own screens are in `screens`.
	 */
	const MAIN: Record<string, string[]> = {
		'case-work': ['/dashboard/applications', '/dashboard/volunteers', '/dashboard/messages'],
		money: ['/dashboard/donations', '/dashboard/disbursements'],
		website: ['/dashboard/pages', '/dashboard/blog'],
		system: ['/dashboard/settings', '/dashboard/users']
	};
	const main = $derived(
		(MAIN[data.appId] ?? [])
			.map((url) => screens.find((screen) => screen.url === url))
			.filter((screen) => screen !== undefined)
	);

	const toneClass = {
		default: '',
		warning: 'border-warning/50 bg-warning/5',
		danger: 'border-destructive/50 bg-destructive/5'
	};
</script>

<svelte:head><title>{app?.title ?? 'App'} · Dashboard</title></svelte:head>

{#if app}
	<div class="flex flex-col gap-8">
		<header class="flex flex-wrap items-center gap-4">
			<AppIcon {app} size="lg" />
			<div class="min-w-0 flex-1">
				<h1 class="font-heading text-2xl font-bold">{app.title}</h1>
				{#if app.description}
					<p class="text-sm text-muted-foreground">{app.description}</p>
				{/if}
			</div>
			{#if main.length}
				<div class="flex flex-wrap gap-2">
					{#each main as action, i (action.url)}
						<Button href={action.url} size="lg" variant={i === 0 ? 'default' : 'outline'}>
							{#if action.icon}<action.icon />{/if}
							{action.title}
						</Button>
					{/each}
				</div>
			{/if}
		</header>

		<section aria-labelledby="app-attention" class="flex flex-col gap-3">
			<h2 id="app-attention" class="font-heading text-lg font-semibold">Needs your attention</h2>
			{#if tasks.length}
				<ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
					{#each tasks as task (task.href + task.title)}
						<li>
							<a
								href={task.href}
								class={cn(
									'group flex h-full items-center justify-between gap-3 rounded-lg border bg-card p-4 no-underline transition hover:bg-accent',
									toneClass[task.tone ?? 'default']
								)}
							>
								<span class="text-sm text-foreground">{task.title}</span>
								<strong class="font-heading text-2xl text-foreground tabular-nums">
									{task.count}
								</strong>
							</a>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="flex items-center gap-2 text-sm text-muted-foreground">
					<CircleCheck class="size-5 text-success" />
					Nothing waiting here.
				</p>
			{/if}
		</section>

		<section aria-labelledby="app-screens" class="flex flex-col gap-3">
			<h2 id="app-screens" class="font-heading text-lg font-semibold">Screens</h2>
			<ul class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
				{#each screens as screen (screen.url)}
					<li>
						<a
							href={screen.url}
							class="group flex h-full items-start gap-3 rounded-lg border bg-card p-4 no-underline transition hover:border-primary/40 hover:bg-accent"
						>
							{#if screen.icon}
								<screen.icon class="mt-0.5 size-5 shrink-0 text-muted-foreground" />
							{/if}
							<span class="flex min-w-0 flex-1 flex-col gap-1">
								<span class="font-medium text-foreground">{screen.title}</span>
								{#if screen.description}
									<span class="text-sm text-muted-foreground">{screen.description}</span>
								{/if}
							</span>
							<ArrowRight
								class="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
							/>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	</div>
{/if}
