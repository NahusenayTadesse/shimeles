/**
 * One thing waiting in an app: "3 transfers waiting to be matched", linking to where it is dealt
 * with. Computed once per request by `appTasks` (`$lib/server/appTasks`) in the dashboard layout,
 * and read by the launcher tiles, the sidebar, each app's page and Overview's queue — so no two
 * of them can count the same thing differently.
 */
export type AppTask = {
	title: string;
	count: number;
	href: string;
	/** `warning` for what goes stale or blocks somebody; plain for ordinary new work. */
	tone?: 'default' | 'warning' | 'danger';
};

export type AppTasks = Record<string, AppTask[]>;

/** What a tile or the sidebar shows for each app: everything waiting in it, added up. */
export function appBadges(tasks: AppTasks): Record<string, number> {
	return Object.fromEntries(
		Object.entries(tasks).map(([app, list]) => [app, list.reduce((sum, t) => sum + t.count, 0)])
	);
}
