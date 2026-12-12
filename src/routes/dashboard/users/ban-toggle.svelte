<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components/ui/button/index.js';
	import ConfirmAction from '$lib/components/ConfirmAction.svelte';
	import { ShieldOff } from '@lucide/svelte';

	let { userId, banned }: { userId: string; banned: boolean } = $props();
</script>

<!-- Suspending asks first: it signs the person out everywhere, immediately.
     Restoring does not need the question. -->
{#if banned}
	<form method="post" action="?/setBanned" use:enhance>
		<input type="hidden" name="userId" value={userId} />
		<input type="hidden" name="banned" value="false" />
		<Button type="submit" size="sm" variant="ghost" title="Restore">
			<ShieldOff class="size-4" />
		</Button>
	</form>
{:else}
	<ConfirmAction
		action="?/setBanned"
		fields={{ userId, banned: 'true' }}
		label="Suspend"
		title="Suspend this account?"
		description="They are signed out everywhere at once and cannot sign in again until the account is restored."
		icon={ShieldOff}
		iconOnly
		variant="ghost"
		size="sm"
	/>
{/if}
