<script lang="ts" module>
	import type { CrudField } from '$lib/components/Table/crud-dialog.svelte';

	/**
	 * A record that can be made from inside another form — a need's group, a skill's category —
	 * through the add action of the screen that lists them, without leaving for that screen.
	 */
	export type QuickCreateConfig = {
		/** The dialog's heading, and the button under the select: "New group". */
		title: string;
		/** The add action the list screen posts to: `/dashboard/assistance-needs/categories?/add`. */
		action: string;
		/** That screen's add form, from `superValidate(zod4(addSchema))` in this page's load. */
		form: unknown;
		/** What to ask for — usually the name and the slug. The schema's defaults fill the rest. */
		fields: CrudField[];
		/** The field the new option's name is read from. */
		nameField?: string;
	};
</script>

<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import InputComp from './InputComp.svelte';
	import Errors from './Errors.svelte';
	import LoadingBtn from './LoadingBtn.svelte';
	import { superForm } from 'sveltekit-superforms';
	import { toast } from 'svelte-sonner';
	import type { Item } from '$lib/global.svelte';

	/**
	 * Opened by `open()`, which resolves with the new option once it is saved, or with nothing if
	 * the dialog is closed first. `crud-dialog` does that for any field with `create`.
	 *
	 * The action is the list screen's own `add`, so the validation, the permission check and the
	 * audit row are that screen's — this is a shortcut to it, not a second way in.
	 *
	 * **No reload of the page's data.** That would re-seed the form that asked and wipe what was
	 * typed in it; the caller adds the new option to its select itself.
	 */
	let { config }: { config: QuickCreateConfig } = $props();

	let shown = $state(false);
	/** The caller waiting on this opening, answered once: with the option, or with nothing. */
	let settle: ((made: Item | undefined) => void) | undefined;

	function finish(made: Item | undefined) {
		settle?.(made);
		settle = undefined;
	}

	const formId = `quick-${Math.random().toString(36).slice(2, 9)}`;

	// svelte-ignore state_referenced_locally
	const { form, errors, enhance, delayed, allErrors, reset } = superForm(config.form as never, {
		id: formId,
		/*
		 * The whole form as JSON, not only the fields shown: the dialog asks for a name and leaves
		 * the rest at the schema's defaults, and a flag missing from a posted form reads as false —
		 * a new group would have been saved hidden.
		 */
		dataType: 'json',
		resetForm: true,
		invalidateAll: false,
		onUpdate({ form: result }) {
			const outcome = result.message as
				{ type?: string; text?: string; created?: number } | undefined;
			if (!outcome?.text) return;
			if (outcome.type === 'error' || outcome.created === undefined) {
				toast.error(outcome.text);
				return;
			}
			toast.success(outcome.text);
			const name = String((result.data as Record<string, unknown>)[config.nameField ?? 'name']);
			finish({ value: String(outcome.created), name });
			shown = false;
		}
	});

	/** Opens the dialog with `name` typed in, and resolves with the new option once it is saved. */
	export function open(name = ''): Promise<Item | undefined> {
		finish(undefined);
		reset();
		if (name) ($form as Record<string, unknown>)[config.nameField ?? 'name'] = name;
		shown = true;
		return new Promise((resolve) => (settle = resolve));
	}
</script>

<Dialog.Root
	bind:open={shown}
	onOpenChange={(next) => {
		if (!next) finish(undefined);
	}}
>
	<Dialog.Content class="w-lg!">
		<Dialog.Header>
			<Dialog.Title>{config.title}</Dialog.Title>
			<Dialog.Description
				>Once it is saved it is chosen in the form you came from.</Dialog.Description
			>
		</Dialog.Header>
		<form
			method="post"
			action={config.action}
			id={formId}
			use:enhance
			class="flex flex-col gap-2 p-1"
		>
			<Errors allErrors={$allErrors} />
			{#each config.fields as field (field.name)}
				<InputComp
					{form}
					{errors}
					bind:value={($form as Record<string, any>)[field.name]}
					label={field.label}
					name={field.name}
					type={field.type ?? 'text'}
					required={field.required ?? false}
					placeholder={field.placeholder ?? ''}
					rows={field.rows ?? 3}
					items={field.items ?? []}
				/>
			{/each}
			<Button type="submit" class="mt-2" disabled={$delayed}>
				{#if $delayed}<LoadingBtn name="Saving" />{:else}Add{/if}
			</Button>
		</form>
	</Dialog.Content>
</Dialog.Root>
