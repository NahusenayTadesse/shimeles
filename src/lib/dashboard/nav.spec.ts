import { describe, expect, it } from 'vitest';
import { appScreens, currentApp, dashboardApps, sidebarSections, visibleSections } from './nav';
import { appBadges } from './app-tasks';
import type { Permission } from '$lib/permissions';

const everything = visibleSections({}, [
	'submissions.read',
	'volunteers.read',
	'volunteers.write',
	'donations.read',
	'settings.manage',
	'content.manage'
] as Permission[]);

describe('dashboard apps', () => {
	it('is one app per named section, each with a page of its own', () => {
		const apps = dashboardApps(everything);
		expect(apps.map((app) => app.id)).toEqual(['case-work', 'money', 'website', 'system']);
		expect(apps[0].entry).toBe('/dashboard/apps/case-work');
	});

	it('offers only what this person may open', () => {
		const apps = dashboardApps(visibleSections({}, ['donations.read'] as Permission[]));
		expect(apps.map((app) => app.title)).toEqual(['Money']);
		// Payment methods need settings.manage, so they are not among this person's screens.
		expect(appScreens(apps[0]).map((screen) => screen.url)).not.toContain(
			'/dashboard/payment-methods'
		);
	});

	it('knows which app a page is in: its own page, a screen, a record under a screen', () => {
		const apps = dashboardApps(everything);
		expect(currentApp(apps, '/dashboard/apps/money')?.id).toBe('money');
		expect(currentApp(apps, '/dashboard/applications/12')?.id).toBe('case-work');
		expect(currentApp(apps, '/dashboard/donation-links')?.id).toBe('money');
		expect(currentApp(apps, '/dashboard')).toBeNull();
	});

	it('lists every screen once, each with a line saying what it is for', () => {
		const screens = appScreens(dashboardApps(everything)[0]);
		const urls = screens.map((screen) => screen.url);
		expect(new Set(urls).size).toBe(urls.length);
		expect(screens.every((screen) => screen.description && screen.icon)).toBe(true);
		expect(screens[0]).toMatchObject({ title: 'Applications', url: '/dashboard/applications' });
	});
});

describe('the sidebar', () => {
	it('shows only the current app’s screens inside an app', () => {
		const shown = sidebarSections(everything, '/dashboard/donors');
		expect(shown.map((section) => section.section)).toEqual(['Money']);
	});

	it('shows the apps, with what is waiting in each, everywhere else', () => {
		const badges = appBadges({
			'case-work': [
				{ title: 'x', count: 2, href: '/a' },
				{ title: 'y', count: 3, href: '/b' }
			],
			money: []
		});
		const shown = sidebarSections(everything, '/dashboard', badges);
		const apps = shown.find((section) => section.section === 'Apps')!;
		expect(apps.items.map((item) => item.url)).toContain('/dashboard/apps/money');
		expect(apps.items.find((item) => item.title === 'Case work')?.counter).toBe(5);
		expect(apps.items.find((item) => item.title === 'Money')?.counter).toBe(0);
	});
});
