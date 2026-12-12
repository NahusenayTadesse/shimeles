<script lang="ts">
	import ConfirmAction from '$lib/components/ConfirmAction.svelte';
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components/ui/button/index.js';
	import { BellRing, Pause, Play, X } from '@lucide/svelte';

	let { id, status }: { id: number; status: string } = $props();
</script>

<div class="flex items-center justify-end gap-1">
	{#if status === 'active'}
		<ConfirmAction
			action="?/sendReminder"
			fields={{ id }}
			label="Remind"
			title="Send a reminder?"
			description="This emails the donor now and opens a donation with its own reference, for their transfer to be matched against."
			confirmLabel="Send reminder"
			icon={BellRing}
			variant="outline"
			size="sm"
		/>
		<form method="post" action="?/setStatus" use:enhance>
			<input type="hidden" name="id" value={id} />
			<input type="hidden" name="status" value="paused" />
			<Button type="submit" size="icon" variant="ghost" title="Pause">
				<Pause class="size-4" />
			</Button>
		</form>
	{:else if status === 'paused'}
		<form method="post" action="?/setStatus" use:enhance>
			<input type="hidden" name="id" value={id} />
			<input type="hidden" name="status" value="active" />
			<Button type="submit" size="sm" variant="outline">
				<Play class="size-4" /> Resume
			</Button>
		</form>
	{/if}

	{#if status !== 'cancelled'}
		<ConfirmAction
			action="?/setStatus"
			fields={{ id, status: 'cancelled' }}
			label="Cancel this pledge"
			title="Cancel this pledge?"
			description="No more reminders go to this donor. Gifts they already made are not touched."
			confirmLabel="Cancel pledge"
			cancelLabel="Keep it"
			icon={X}
			iconOnly
			variant="ghost"
			size="icon"
		/>
	{/if}
</div>
