<script lang="ts">
	import type { Component } from 'svelte';
	import type { IconProps } from '@lucide/svelte';
	import type { ActionResult } from '@sveltejs/kit';
	import { applyAction, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import * as AlertDialog from '$lib/components/ui/alert-dialog/index.js';
	import {
		buttonVariants,
		type ButtonSize,
		type ButtonVariant
	} from '$lib/components/ui/button/index.js';
	import LoadingBtn from '$lib/formComponents/LoadingBtn.svelte';
	import HiddenField from '$lib/formComponents/HiddenField.svelte';
	import { cn } from '$lib/utils.js';

	/**
	 * A button that asks first, then posts to a form action: withdraw a link, close a case, send a
	 * reminder. The question, the "not yet" and the busy state are the same everywhere.
	 *
	 *     <ConfirmAction action="?/withdraw" label="Withdraw link" title="Withdraw this link?"
	 *       description="The volunteer can no longer open it." icon={Link2Off} />
	 *
	 * It asks; it does not decide. Whatever the action enforces — `setVolunteerStatus`'s gate,
	 * `assertPillarAccess` — is still enforced by the action, and a refusal comes back as the
	 * action's own `{ error }` and keeps the question open beside it.
	 *
	 * Results follow the dashboard's convention: `fail(…, { error })` is a refusal, `{ message }`
	 * on success is said in a toast, and `{ message, skipped: [...] }` is said as a warning.
	 */
	let {
		action,
		label,
		title,
		description = undefined,
		confirmLabel = undefined,
		busyLabel = undefined,
		cancelLabel = 'Cancel',
		icon: Icon = undefined,
		variant = 'default',
		size = 'default',
		iconOnly = false,
		triggerClass = '',
		disabled = false,
		fields = {},
		ondone = undefined
	}: {
		/** The form action it posts to, e.g. `?/withdraw`. */
		action: string;
		/** On the button that opens the question. */
		label: string;
		/** The question. */
		title: string;
		/** What will happen, under the question. */
		description?: string;
		/** On the button that does it. Defaults to `label`. */
		confirmLabel?: string;
		/** While it runs. Defaults to the confirm label. */
		busyLabel?: string;
		/** On the button that backs out ("Not yet"). */
		cancelLabel?: string;
		icon?: Component<IconProps>;
		variant?: ButtonVariant;
		size?: ButtonSize;
		/** Only the icon on the button; `label` becomes its tooltip and what a screen reader says. */
		iconOnly?: boolean;
		triggerClass?: string;
		disabled?: boolean;
		/** Hidden fields posted with it. */
		fields?: Record<string, string | number>;
		/** Once it went through: a bulk action clears the rows it was asked about, say. */
		ondone?: () => void;
	} = $props();

	let open = $state(false);
	let busy = $state(false);

	type Answer = { error?: unknown; message?: unknown; skipped?: unknown[] } | undefined;

	/** Says the answer, and whether the action refused. */
	function report(result: ActionResult): boolean {
		if (result.type === 'error') {
			toast.error(result.error?.message ?? 'That did not work.');
			return true;
		}
		if (result.type === 'failure') {
			const data = result.data as Answer;
			toast.error(typeof data?.error === 'string' ? data.error : 'That did not work.');
			return true;
		}
		if (result.type === 'success') {
			const data = result.data as Answer;
			if (typeof data?.error === 'string') {
				toast.error(data.error);
				return true;
			}
			if (typeof data?.message === 'string') {
				if (data.skipped?.length) toast.warning(data.message);
				else toast.success(data.message);
			}
		}
		return false;
	}
</script>

<AlertDialog.Root bind:open>
	<AlertDialog.Trigger
		class={cn(buttonVariants({ variant, size }), triggerClass)}
		{disabled}
		title={iconOnly ? label : undefined}
	>
		{#if Icon}<Icon />{/if}
		{#if iconOnly}<span class="sr-only">{label}</span>{:else}{label}{/if}
	</AlertDialog.Trigger>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{title}</AlertDialog.Title>
			{#if description}<AlertDialog.Description>{description}</AlertDialog.Description>{/if}
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{cancelLabel}</AlertDialog.Cancel>
			<form
				method="POST"
				{action}
				use:enhance={() => {
					busy = true;
					return async ({ result }) => {
						const refused = report(result);
						/*
						 * The page's data is refreshed, but the answer is not handed to its `form`:
						 * this has already said it, and a page that toasts `form.error` too would say
						 * it twice.
						 */
						if (result.type === 'redirect') await applyAction(result);
						else await invalidateAll();
						busy = false;
						// Closed only when it worked: a refusal that closed the question too would
						// look like the step was done.
						if (!refused) {
							open = false;
							ondone?.();
						}
					};
				}}
			>
				{#each Object.entries(fields) as [name, value] (name)}
					<HiddenField {name} {value} />
				{/each}
				<AlertDialog.Action
					type="submit"
					disabled={busy}
					class={variant === 'destructive' ? buttonVariants({ variant: 'destructive' }) : undefined}
				>
					{#if busy}<LoadingBtn name={busyLabel ?? confirmLabel ?? label} />{:else}{confirmLabel ??
							label}{/if}
				</AlertDialog.Action>
			</form>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
