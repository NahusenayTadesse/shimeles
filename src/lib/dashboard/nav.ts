import {
	BarChart3,
	BookOpen,
	CircleHelp,
	ClipboardList,
	FileText,
	HandHeart,
	HeartHandshake,
	Image as ImageIcon,
	LayoutDashboard,
	LayoutTemplate,
	Languages,
	Mail,
	ListChecks,
	MapPin,
	MessageSquareQuote,
	Newspaper,
	Package,
	ScrollText,
	Settings,
	Sparkles,
	UserRoundCog,
	Users,
	Wallet
} from '@lucide/svelte';
import type { Permission } from '$lib/permissions';

export type NavEntry = {
	title: string;
	url: string;
	/** One line on the screen's card on its app's page: what the screen is for. */
	description?: string;
	icon?: any;
	counter?: number;
	permission?: Permission;
	items?: { title: string; url: string; description?: string; permission?: Permission }[];
};

export type NavSection = {
	section: string | null;
	items: NavEntry[];
	/** For a named section, which is also an app: its page is `/dashboard/apps/<id>`. */
	id?: string;
	icon?: any;
	/** The app's colour: the square behind its icon, the same on every screen. */
	color?: string;
	/** One line on the launcher tile: what this part of the dashboard is for. */
	description?: string;
};

/**
 * The dashboard's full navigation tree — one definition shared by the
 * sidebar (`app-sidebar.svelte`) and the command palette (`Search.svelte`),
 * so a new route only needs adding here.
 *
 * Organised by *thing*, not by kind of screen: everything about volunteers —
 * the applications, the safeguarding checklist, and the vocabulary the public
 * form is built from — sits under Volunteers, and the same holds for
 * applications, messages, donations and gifts. A coordinator setting up their
 * corner of the site never has to know that "setup" used to live somewhere
 * else. Only config that belongs to no single entity (statuses, regions,
 * users, the audit log) sits apart, under System.
 */
export function dashboardSections(counts: Record<string, number> = {}): NavSection[] {
	return [
		{
			section: null,
			items: [
				{ title: 'Overview', url: '/dashboard', icon: LayoutDashboard },
				{ title: 'Impact', url: '/dashboard/impact', icon: BarChart3 }
			]
		},
		{
			section: 'Case work',
			id: 'case-work',
			color: 'var(--clay)',
			icon: ClipboardList,
			description: 'Applications, volunteers, beneficiaries and messages',
			items: [
				{
					title: 'Applications',
					url: '/dashboard/applications',
					description: 'Requests for support: read them, file them, decide, and tell the family.',
					icon: ClipboardList,
					counter: counts.newApplications,
					permission: 'submissions.read',
					items: [
						{
							title: 'All applications',
							url: '/dashboard/applications',
							description:
								'Requests for support: read them, file them, decide, and tell the family.'
						},
						{
							title: 'Kinds of help',
							url: '/dashboard/assistance-needs',
							description:
								'What someone can ask for on the apply form, and which programme it goes to.',
							permission: 'settings.manage'
						},
						{
							title: 'Need groups',
							url: '/dashboard/assistance-needs/categories',
							description: 'The headings the kinds of help are grouped under on the apply form.',
							permission: 'settings.manage'
						},
						{
							title: 'Languages',
							url: '/dashboard/languages',
							description: 'The languages an applicant can say they wrote in.',
							permission: 'settings.manage'
						}
					]
				},
				{
					title: 'Volunteers',
					url: '/dashboard/volunteers',
					description:
						'People offering to help: their stage, safeguarding checks, references and placements.',
					icon: HandHeart,
					counter: counts.newVolunteers,
					permission: 'volunteers.read',
					items: [
						{
							title: 'All volunteers',
							url: '/dashboard/volunteers',
							description:
								'People offering to help: their stage, safeguarding checks, references and placements.'
						},
						{
							title: 'Safeguarding checklist',
							url: '/dashboard/safeguarding',
							description: 'The checks every volunteer has to pass before they can be approved.',
							permission: 'volunteers.safeguarding'
						},
						{
							title: 'Skills',
							url: '/dashboard/volunteer-skills',
							description: 'The skills a volunteer can tick on the public form.',
							permission: 'volunteers.write'
						},
						{
							title: 'Skill groups',
							url: '/dashboard/volunteer-skills/categories',
							description: 'The groups those skills are listed under.',
							permission: 'volunteers.write'
						},
						{
							title: 'Time slots',
							url: '/dashboard/volunteer-availability',
							description: 'The days and times a volunteer can say they are free.',
							permission: 'volunteers.write'
						},
						{
							title: 'Professions',
							url: '/dashboard/volunteer-professions',
							description:
								'The professions a volunteer can name, and which need a licence checked.',
							permission: 'volunteers.write'
						}
					]
				},
				{
					title: 'Beneficiaries',
					url: '/dashboard/beneficiaries',
					description: 'The people the Foundation supports, and what has been given to each.',
					icon: Users,
					permission: 'beneficiaries.read',
					items: [
						{
							title: 'Beneficiaries',
							url: '/dashboard/beneficiaries',
							description: 'The people the Foundation supports, and what has been given to each.'
						},
						{
							title: 'Households',
							url: '/dashboard/households',
							description: 'Families supported together, so help to one is seen against the rest.'
						}
					]
				},
				{
					title: 'Messages',
					url: '/dashboard/messages',
					description: 'Enquiries from the contact page: who answers, replies and internal notes.',
					icon: ScrollText,
					counter: counts.newMessages,
					permission: 'submissions.read',
					items: [
						{
							title: 'All messages',
							url: '/dashboard/messages',
							description:
								'Enquiries from the contact page: who answers, replies and internal notes.'
						},
						{
							title: 'Enquiry topics',
							url: '/dashboard/contact-subjects',
							description: 'Enquiry topics, and who each one is sent to.',
							permission: 'settings.manage'
						},
						{
							title: 'Offices',
							url: '/dashboard/contact-offices',
							description: 'The addresses and opening hours shown on the contact page.',
							permission: 'settings.manage'
						}
					]
				},
				{
					title: 'Newsletter',
					url: '/dashboard/newsletter',
					description: 'Who has signed up for news, and who has left.',
					icon: Mail,
					permission: 'submissions.read'
				}
			]
		},
		{
			section: 'Money',
			id: 'money',
			color: 'var(--olive)',
			icon: HeartHandshake,
			description: 'Donations, pledges, gifts in kind and disbursements',
			items: [
				{
					title: 'Donations',
					url: '/dashboard/donations',
					description:
						'Transfers that arrived, matched to the donor and the pledge they came from.',
					icon: HeartHandshake,
					counter: counts.pendingDonations,
					permission: 'donations.read',
					items: [
						{
							title: 'Reconciliation',
							url: '/dashboard/donations',
							description:
								'Transfers that arrived, matched to the donor and the pledge they came from.'
						},
						{
							title: 'Donors',
							url: '/dashboard/donors',
							description: 'Everyone who has given, with their giving in each currency.'
						},
						{
							title: 'Recurring pledges',
							url: '/dashboard/pledges',
							description: 'Monthly donors: send a reminder, pause or cancel.'
						},
						{
							title: 'Payment methods',
							url: '/dashboard/payment-methods',
							description: 'The ways money can reach the Foundation: banks, wallets, cards.',
							permission: 'settings.manage'
						},
						{
							title: 'Payment accounts',
							url: '/dashboard/payment-accounts',
							description: 'The account numbers shown on the donate page, per method and currency.',
							permission: 'settings.manage'
						},
						{
							title: 'Donation links',
							url: '/dashboard/donation-links',
							description: 'Giving platforms outside the site, linked from the donate page.',
							permission: 'settings.manage'
						}
					]
				},
				{
					title: 'Gifts in kind',
					url: '/dashboard/in-kind',
					description:
						'Offers of goods: accept or decline, arrange the handover, record where it went.',
					icon: Package,
					counter: counts.newInKind,
					permission: 'inkind.read',
					items: [
						{
							title: 'Offers of goods',
							url: '/dashboard/in-kind',
							description:
								'Offers of goods: accept or decline, arrange the handover, record where it went.'
						},
						{
							title: 'Gift categories',
							url: '/dashboard/gift-categories',
							description: 'The kinds of goods the Foundation accepts, and which are paused.',
							permission: 'settings.manage'
						}
					]
				},
				{
					title: 'Disbursements',
					url: '/dashboard/disbursements',
					description:
						'Money paid out, to whom and for which case: the evidence of where gifts went.',
					icon: Wallet,
					permission: 'disbursements.read'
				}
			]
		},
		{
			section: 'Website',
			id: 'website',
			color: 'var(--sky)',
			icon: LayoutTemplate,
			description: 'Pages, the blog, programmes and the forms the public fills in',
			items: [
				{
					title: 'Homepage',
					url: '/dashboard/homepage',
					description: 'The hero, the photographs and the sections on the front page.',
					icon: ImageIcon,
					permission: 'content.manage'
				},
				{
					title: 'About page',
					url: '/dashboard/about',
					description: 'The Foundation’s story, its people and the in-memoriam gallery.',
					icon: BookOpen,
					permission: 'content.manage'
				},
				{
					title: 'Pages & content',
					url: '/dashboard/pages',
					description: 'Every other page on the site, built from blocks.',
					icon: LayoutTemplate,
					permission: 'content.manage',
					items: [
						{
							title: 'Pages',
							url: '/dashboard/pages',
							description: 'Every other page on the site, built from blocks.'
						},
						{
							title: 'Navigation',
							url: '/dashboard/navigation',
							description: 'The links in the site’s header and footer.'
						}
					]
				},
				{
					title: 'Testimonials',
					url: '/dashboard/testimonials',
					description: 'What people have said, and which of it is shown.',
					icon: MessageSquareQuote,
					permission: 'content.manage'
				},
				{
					title: 'Blog',
					url: '/dashboard/blog',
					description: 'News and stories: write, schedule and publish.',
					icon: Newspaper,
					permission: 'content.manage',
					items: [
						{
							title: 'Posts',
							url: '/dashboard/blog',
							description: 'News and stories: write, schedule and publish.'
						},
						{
							title: 'Categories',
							url: '/dashboard/blog-categories',
							description: 'The topics blog posts are filed under.'
						}
					]
				},
				{
					title: 'Programmes',
					url: '/dashboard/pillars',
					description: 'The four programmes, as the public site presents them.',
					icon: Sparkles,
					permission: 'pillars.manage',
					items: [
						{
							title: 'Pillars',
							url: '/dashboard/pillars',
							description: 'The four programmes, as the public site presents them.'
						},
						{
							title: 'Future initiatives',
							url: '/dashboard/initiatives',
							description: 'What the Foundation plans next, shown on the programmes page.'
						}
					]
				},
				{
					title: 'Form builder',
					url: '/dashboard/forms',
					description: 'The questions on each programme’s application form.',
					icon: FileText,
					permission: 'forms.manage'
				},
				{
					title: 'Translations',
					url: '/dashboard/translations',
					description: 'The fixed wording on the site, editable without a deploy.',
					icon: Languages,
					permission: 'content.manage'
				},
				{
					title: 'Help panel',
					url: '/dashboard/help-topics',
					description: 'The questions and answers in the help panel on public pages.',
					icon: CircleHelp,
					permission: 'content.manage'
				}
			]
		},
		{
			section: 'System',
			id: 'system',
			color: 'var(--plum)',
			icon: Settings,
			description: 'Settings, statuses, users, roles and the audit log',
			items: [
				{
					title: 'Site settings',
					url: '/dashboard/settings',
					description: 'The Foundation’s name, contact details, emails and workflow switches.',
					icon: Settings,
					permission: 'settings.manage'
				},
				{
					// Shared by applications, volunteers, donations and messages
					// alike, so it belongs to none of them.
					title: 'Workflow statuses',
					url: '/dashboard/statuses',
					description:
						'The stages a case or a volunteer moves through, and which email the applicant.',
					icon: ListChecks,
					permission: 'settings.manage'
				},
				{
					title: 'Regions',
					url: '/dashboard/regions',
					description: 'The regions and sub-cities addresses are recorded against.',
					icon: MapPin,
					permission: 'settings.manage'
				},
				{
					title: 'Users & roles',
					url: '/dashboard/users',
					description: 'Who can sign in, what they can see, and suspending an account.',
					icon: UserRoundCog,
					permission: 'users.manage',
					items: [
						{
							title: 'Users',
							url: '/dashboard/users',
							description: 'Who can sign in, what they can see, and suspending an account.'
						},
						{
							title: 'Roles',
							url: '/dashboard/roles',
							description: 'What each role is allowed to do.'
						}
					]
				},
				{
					title: 'Audit log',
					url: '/dashboard/audit',
					description: 'Who looked at or changed what, and when.',
					icon: ScrollText,
					permission: 'audit.read'
				}
			]
		}
	];
}

/* ==========================================================================
   Reading the tree
   ========================================================================== */

/**
 * A link owns a path when it is that path or a page beneath it — compared
 * segment by segment, so `/dashboard/donations` never claims
 * `/dashboard/donation-links`. Overview is exact: everything is beneath it.
 */
export function ownsPath(url: string, pathname: string): boolean {
	if (url === '/dashboard') return pathname === '/dashboard';
	return pathname === url || pathname.startsWith(url + '/');
}

/**
 * A group's children no longer live under its own URL — Volunteers holds the
 * skills and the safeguarding checklist too — so a group owns the page when
 * it, or any child it shows, does.
 */
export function groupOwnsPath(
	item: { url: string; items?: { url: string }[] },
	pathname: string
): boolean {
	return (
		ownsPath(item.url, pathname) || (item.items ?? []).some((sub) => ownsPath(sub.url, pathname))
	);
}

/**
 * The most specific child of a group, or null. On
 * `/dashboard/volunteer-skills/categories` that is "Skill groups", not
 * "Skills"; on a volunteer's own record it is "All volunteers".
 */
export function activeChild(items: { url: string }[] = [], pathname: string): string | null {
	return items
		.filter((sub) => ownsPath(sub.url, pathname))
		.reduce<string | null>(
			(best, sub) => (best && best.length >= sub.url.length ? best : sub.url),
			null
		);
}

/**
 * The tree with everything the user may not open removed, and any group left
 * empty by that dropped whole.
 *
 * This is presentation only: the routes themselves each call
 * `requirePermission`, which is the actual control. Hiding a link a user would
 * get a 403 from is a courtesy, not a lock.
 */
export function visibleSections(
	counts: Record<string, number> = {},
	permissions: Permission[] = []
): NavSection[] {
	const granted = new Set(permissions);
	const has = (permission?: Permission) => !permission || granted.has(permission);

	return dashboardSections(counts)
		.map((section) => ({
			...section,
			items: section.items
				.filter((item) => has(item.permission))
				.map((item) => ({ ...item, items: item.items?.filter((sub) => has(sub.permission)) }))
		}))
		.filter((section) => section.items.length > 0);
}

/**
 * The entity the current page belongs to, if it belongs to one with siblings
 * worth showing. A group of a single visible child is no navigation at all, so
 * it returns null rather than a bar with one tab on it.
 */
export function currentEntity(sections: NavSection[], pathname: string): NavEntry | null {
	for (const section of sections) {
		for (const item of section.items) {
			if ((item.items?.length ?? 0) > 1 && groupOwnsPath(item, pathname)) return item;
		}
	}
	return null;
}

/**
 * The dashboard's apps: each named section of the sidebar, as one place to go — a tile on
 * Overview, a page of its own at `/dashboard/apps/<id>`, and the sidebar's whole content while
 * you are in it.
 *
 * Not a second tree. An app is its section, already filtered by `visibleSections`, so nothing
 * here can offer a screen the sidebar would hide or this user would be refused.
 */
export type DashboardApp = {
	id: string;
	title: string;
	icon?: any;
	color?: string;
	description?: string;
	/** The app's own page. */
	entry: string;
	items: NavEntry[];
};

export type AppScreen = { title: string; url: string; description?: string; icon?: any };

export const appUrl = (id: string) => `/dashboard/apps/${id}`;

export function dashboardApps(sections: NavSection[]): DashboardApp[] {
	return sections
		.filter((section) => section.section && section.id && section.items.length)
		.map((section) => ({
			id: section.id!,
			title: section.section!,
			icon: section.icon,
			color: section.color,
			description: section.description,
			entry: appUrl(section.id!),
			items: section.items
		}));
}

/** The app the current page is in — its own page or any of its screens — or null (Overview). */
export function currentApp(apps: DashboardApp[], pathname: string): DashboardApp | null {
	return (
		apps.find(
			(app) =>
				ownsPath(app.entry, pathname) || app.items.some((item) => groupOwnsPath(item, pathname))
		) ?? null
	);
}

/**
 * Every screen of an app, groups opened up, for the cards on its page. A group's own URL is its
 * first child's, so each screen is listed once, and a child without an icon takes its group's.
 */
export function appScreens(app: DashboardApp): AppScreen[] {
	const seen = new Set<string>();
	const out: AppScreen[] = [];
	for (const item of app.items) {
		for (const link of item.items?.length ? item.items : [item]) {
			if (seen.has(link.url)) continue;
			seen.add(link.url);
			out.push({
				title: link.url === item.url ? item.title : link.title,
				url: link.url,
				description: link.description ?? item.description,
				icon: ('icon' in link ? link.icon : undefined) ?? item.icon
			});
		}
	}
	return out;
}

/**
 * What the sidebar lists: inside an app, that app's screens alone (the switcher above it reaches
 * the others); anywhere else, the screens that belong to no app and then the apps themselves.
 */
export function sidebarSections(
	sections: NavSection[],
	pathname: string,
	/** What is waiting in each app (`appBadges`), shown beside it on Overview's sidebar. */
	badges: Record<string, number> = {}
): NavSection[] {
	const apps = dashboardApps(sections);
	const here = currentApp(apps, pathname);
	if (here) return sections.filter((section) => section.id === here.id);
	return [
		...sections.filter((section) => !section.section),
		{
			section: 'Apps',
			items: apps.map((app) => ({
				title: app.title,
				url: app.entry,
				icon: app.icon,
				counter: badges[app.id]
			}))
		}
	];
}
