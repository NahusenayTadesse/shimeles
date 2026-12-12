import { and, count, eq, isNull, lte } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { recurringPledges, volunteerApplications } from '$lib/server/db/schema';
import type { Access } from '$lib/server/permissions';
import type { AppTasks } from '$lib/dashboard/app-tasks';

/**
 * What is waiting in each app. One place, so a tile's count and the page it opens cannot
 * disagree.
 *
 * Built on the counts the layout already takes for the sidebar (`counts`, which respect pillar
 * scope), plus the two only an app page used to ask about. Each task is offered only to someone
 * who may open the screen it links to, and only while there is something to do — an app with
 * nothing waiting says so rather than listing zeroes.
 */
export async function appTasks(
	access: Access,
	counts: {
		newApplications: number;
		newVolunteers: number;
		newMessages: number;
		pendingDonations: number;
		newInKind: number;
	}
): Promise<AppTasks> {
	const can = (permission: string) => access.permissions.has(permission as never);

	const [blockedVolunteers, pledgesDue] = await Promise.all([
		can('volunteers.read')
			? db
					.select({ total: count() })
					.from(volunteerApplications)
					.where(
						and(
							isNull(volunteerApplications.deletedAt),
							eq(volunteerApplications.safeguardingChecklistComplete, false)
						)
					)
					.then((rows) => rows[0]?.total ?? 0)
			: 0,
		// Active pledges whose reminder date has come — the same test as the pledges list's "due".
		can('donations.read')
			? db
					.select({ total: count() })
					.from(recurringPledges)
					.where(
						and(
							eq(recurringPledges.status, 'active'),
							lte(recurringPledges.nextReminderDate, new Date().toISOString().slice(0, 10))
						)
					)
					.then((rows) => rows[0]?.total ?? 0)
			: 0
	]);

	const tasks: AppTasks = {
		'case-work': [
			can('submissions.read') && {
				title: 'New applications nobody has opened',
				count: counts.newApplications,
				href: '/dashboard/applications'
			},
			can('volunteers.read') && {
				title: 'New volunteers nobody has opened',
				count: counts.newVolunteers,
				href: '/dashboard/volunteers'
			},
			can('volunteers.read') && {
				title: 'Volunteers who cannot be approved until their checklist is done',
				count: blockedVolunteers,
				href: '/dashboard/volunteers?blocked=1',
				tone: 'warning' as const
			},
			can('submissions.read') && {
				title: 'Unread messages',
				count: counts.newMessages,
				href: '/dashboard/messages?unread=1'
			}
		].filter(Boolean) as AppTasks[string],
		money: [
			can('donations.read') && {
				title: 'Transfers waiting to be matched to a donor',
				count: counts.pendingDonations,
				href: '/dashboard/donations'
			},
			can('donations.read') && {
				title: 'Monthly pledges due a reminder',
				count: pledgesDue,
				href: '/dashboard/pledges',
				tone: 'warning' as const
			},
			// An offer of goods goes stale: the donor is holding on to the boxes waiting for a call.
			can('inkind.read') && {
				title: 'Offers of goods nobody has answered',
				count: counts.newInKind,
				href: '/dashboard/in-kind',
				tone: 'warning' as const
			}
		].filter(Boolean) as AppTasks[string],
		website: [],
		system: []
	};

	for (const app of Object.keys(tasks)) tasks[app] = tasks[app].filter((task) => task.count > 0);
	return tasks;
}
