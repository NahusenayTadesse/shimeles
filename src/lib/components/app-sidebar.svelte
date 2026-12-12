<script lang="ts">
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import { useSidebar } from '$lib/components/ui/sidebar/index.js';
	import type { ComponentProps } from 'svelte';
	import NavMain from './NavMain.svelte';
	import { page } from '$app/state';
	import { dashboardApps, sidebarSections, visibleSections } from '$lib/dashboard/nav';
	import { appBadges, type AppTasks } from '$lib/dashboard/app-tasks';
	import AppSwitcher from '$lib/dashboard/app-switcher.svelte';
	import type { Permission } from '$lib/permissions';

	/**
	 * The dashboard sidebar.
	 *
	 * Every entry declares the permission it needs, and `visibleSections`
	 * filters the tree before it renders — a volunteer coordinator never sees a
	 * Finance link they would only get a 403 from, and a group left with
	 * nothing they may open collapses away entirely. This is presentation only:
	 * the routes themselves each call `requirePermission`, which is the actual
	 * control.
	 */
	let {
		permissions = [],
		counts = {},
		tasks = {},
		...restProps
	}: ComponentProps<typeof Sidebar.Root> & {
		permissions?: Permission[];
		counts?: Record<string, number>;
		tasks?: AppTasks;
	} = $props();

	const visible = $derived(visibleSections(counts, permissions));
	const apps = $derived(dashboardApps(visible));
	const badges = $derived(appBadges(tasks));
	/*
	 * Inside an app, its screens alone — the switcher above reaches the others, as in the
	 * stock-management dashboard. Elsewhere, Overview and Impact and then the apps.
	 */
	const shown = $derived(sidebarSections(visible, page.url.pathname, badges));

	const sidebar = useSidebar();
	const closeSidebar = () => {
		if (sidebar.isMobile) sidebar.setOpenMobile(false);
	};
</script>

<Sidebar.Root collapsible="offcanvas" {...restProps}>
	<Sidebar.Content
		class="z-[9999] flex h-full [scrollbar-width:thin] [scrollbar-color:hsl(var(--border))_transparent] flex-col overflow-y-auto pt-0 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent"
	>
		<div class="sticky top-0 z-10 border-b border-sidebar-border bg-sidebar px-4 py-4">
			<a href="/" target="_blank" title="Open the public site" class="flex flex-col gap-0.5">
				<span class="font-heading text-sm font-semibold text-sidebar-foreground"
					>Shimeles Abera</span
				>
				<span class="text-[10px] tracking-widest text-sidebar-foreground/60 uppercase"
					>Foundation</span
				>
			</a>
			<div class="mt-3"><AppSwitcher {apps} {badges} onnavigate={closeSidebar} /></div>
		</div>

		<div class="flex-1 py-2">
			<NavMain {closeSidebar} sections={shown} />
		</div>
	</Sidebar.Content>
</Sidebar.Root>
