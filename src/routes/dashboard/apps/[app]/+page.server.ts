import { error } from '@sveltejs/kit';
import { requireUser } from '$lib/server/permissions';
import { dashboardApps, visibleSections } from '$lib/dashboard/nav';
import type { PageServerLoad } from './$types';

/**
 * An app's front page: what is waiting in it, its main buttons, and its screens. Only for a
 * viewer who may open something in it — the same test that puts its tile on Overview — so an
 * app they could not use 404s rather than showing an empty page.
 *
 * Nothing is read here beyond who is asking: the tasks come from the layout (`appTasks`), and
 * the screens are the navigation tree itself.
 */
export const load: PageServerLoad = async (event) => {
	const access = await requireUser(event);
	const app = dashboardApps(visibleSections({}, [...access.permissions])).find(
		(entry) => entry.id === event.params.app
	);
	if (!app) error(404, 'Not found');
	return { appId: app.id };
};
