<script lang="ts">
	import { CALENDAR_KINDS, type CalendarKind } from '$lib/calendars';
	import { cn } from '$lib/utils.js';

	/**
	 * Ethiopian ⇄ Gregorian, as two small buttons. Only changes what the date pickers *show*: the
	 * date itself, and what is posted, stay the same.
	 */
	let {
		value,
		onchange,
		class: className
	}: { value: CalendarKind; onchange: (kind: CalendarKind) => void; class?: string } = $props();

	const NAMES: Record<CalendarKind, { short: string; long: string }> = {
		ethiopian: { short: 'Ethiopian', long: 'Ethiopian calendar' },
		gregorian: { short: 'Gregorian', long: 'Gregorian calendar' }
	};
</script>

<div
	role="group"
	aria-label="Calendar"
	class={cn('inline-flex rounded-md border bg-muted/40 p-0.5 text-xs', className)}
>
	{#each CALENDAR_KINDS as kind (kind)}
		<button
			type="button"
			class={cn(
				'rounded px-2 py-1 font-medium transition-colors',
				value === kind
					? 'bg-background text-foreground shadow-sm'
					: 'text-muted-foreground hover:text-foreground'
			)}
			aria-pressed={value === kind}
			title={NAMES[kind].long}
			onclick={() => onchange(kind)}
		>
			{NAMES[kind].short}
		</button>
	{/each}
</div>
