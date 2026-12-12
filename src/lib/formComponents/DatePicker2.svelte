<script lang="ts">
	import { Button, buttonVariants } from '$lib/components/ui/button/index.js';
	import { Calendar } from '$lib/components/ui/calendar';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { cn } from '$lib/utils.js';
	import { getLocalTimeZone, today } from '@internationalized/date';
	import { CalendarIcon } from '@lucide/svelte';
	import { formatDate } from '$lib/dates';
	import { formatDateIn, isoDate, otherCalendar, parseIsoDate } from '$lib/calendars';
	import { calendarPreference } from '$lib/calendarPreference.svelte';
	import CalendarSwitch from './CalendarSwitch.svelte';
	import DateFields from './DateFields.svelte';

	/**
	 * One date, picked on the Gregorian or the Ethiopian calendar — switchable in the picker, and
	 * typed or clicked — with the same day on the other calendar shown under it.
	 *
	 * **`data` is always a Gregorian `YYYY-MM-DD`**, whichever calendar is on screen: that is what
	 * the form posts and what the database keeps. The calendar changes what is shown here and
	 * nothing else; every list and page still writes dates the one way `$lib/dates` does.
	 */
	let {
		data = $bindable(),
		oldDays = false,
		year = false,
		futureDays = false
	}: {
		data: string | null | undefined;
		/** Allow days before today. Off: the earliest day offered is today. */
		oldDays?: boolean;
		/** A year dropdown and typed fields, for dates years away. */
		year?: boolean;
		/** Refuse days after today (a birth date, a payment already made). */
		futureDays?: boolean;
	} = $props();

	// The calendar this browser chose last time; after the first render, so the server's matches.
	$effect(() => calendarPreference.restore());
	const kind = $derived(calendarPreference.kind);
	const other = $derived(otherCalendar(kind));

	const todayIso = today(getLocalTimeZone()).toString();
	const min = $derived(oldDays ? undefined : todayIso);
	const max = $derived(futureDays ? todayIso : undefined);

	/**
	 * Empty stays empty, and `data` is the only copy of the date.
	 *
	 * This once seeded today whenever `data` was blank and wrote it straight back — so simply
	 * *rendering* an optional date field answered it. A beneficiary with no date of birth on file
	 * got today's (and date of birth is half the key `acceptApplication` matches returning
	 * families on). `data` is only written when a date is actually chosen.
	 */
	const value = $derived(parseIsoDate(data));

	/** The trigger: in the app's one date format on Gregorian, so it matches the table below. */
	const shown = $derived(
		value
			? kind === 'gregorian'
				? formatDate(value.toDate(getLocalTimeZone()), '')
				: formatDateIn(value, kind)
			: ''
	);
	const alongside = $derived(value ? formatDateIn(value, other, 'en-GB', 'short') : '');
</script>

<Popover.Root>
	<Popover.Trigger
		class={cn(
			buttonVariants({ variant: 'outline', class: 'h-auto min-h-9 justify-between py-1.5' }),
			!value && 'text-muted-foreground'
		)}
	>
		<span class="flex items-center gap-2">
			<CalendarIcon />
			<span class="flex flex-col items-start leading-tight">
				<span>{shown}</span>
				{#if alongside}
					<span class="text-xs font-normal text-muted-foreground">{alongside}</span>
				{/if}
			</span>
		</span>
	</Popover.Trigger>

	<!-- Capped at the room the screen has, so on a short screen the switch is not pushed off. -->
	<Popover.Content
		collisionPadding={8}
		class="flex max-h-(--bits-popover-content-available-height) w-auto max-w-[20rem] flex-col gap-3 overflow-y-auto p-3"
	>
		<div class="flex items-center justify-between gap-2">
			<CalendarSwitch value={kind} onchange={(next) => calendarPreference.set(next)} />
			{#if data}
				<Button variant="ghost" size="sm" onclick={() => (data = '')}>Clear</Button>
			{/if}
		</div>

		{#if year}
			<!-- Typing is the fast path for a date decades in the past, on either calendar. -->
			<DateFields bind:value={() => data ?? '', (next) => (data = next)} {kind} {min} {max} />
		{/if}

		<Calendar
			calendar={kind}
			locale="en-GB"
			type="single"
			captionLayout={year ? 'dropdown-years' : 'label'}
			minValue={parseIsoDate(min) ?? undefined}
			maxValue={parseIsoDate(max) ?? undefined}
			bind:value={() => value ?? undefined, (next) => next && (data = isoDate(next))}
			class="rounded-md border"
		/>
	</Popover.Content>
</Popover.Root>
