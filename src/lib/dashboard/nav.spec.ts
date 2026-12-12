import { describe, expect, it } from 'vitest';
import { currentApp, dashboardApps, visibleSections } from './nav';
import type { Permission } from '$lib/permissions';

describe('dashboard apps', () => {
	const everything = visibleSections({ newApplications: 2, newMessages: 3, pendingDonations: 4 }, [
		'submissions.read',
		'volunteers.read',
		'donations.read',
		'settings.manage',
		'content.manage'
	] as Permission[]);

	it('is one app per named section, with what is waiting in it added up', () => {
		const apps = dashboardApps(everything);
		expect(apps.map((app) => app.title)).toContain('Case work');
		expect(apps.find((app) => app.title === 'Case work')?.badge).toBe(5);
		expect(apps.find((app) => app.title === 'Money')?.badge).toBe(4);
		// Overview is no app: it is where the launcher lives.
		expect(apps.some((app) => app.entry === '/dashboard')).toBe(false);
	});

	it('offers only what this person may open', () => {
		const apps = dashboardApps(visibleSections({}, ['donations.read'] as Permission[]));
		expect(apps.map((app) => app.title)).toEqual(['Money']);
	});

	it('knows which app a page is in, including a record under a list', () => {
		const apps = dashboardApps(everything);
		expect(currentApp(apps, '/dashboard/applications/12')?.title).toBe('Case work');
		expect(currentApp(apps, '/dashboard/donation-links')?.title).toBe('Money');
		expect(currentApp(apps, '/dashboard')).toBeNull();
	});
});
