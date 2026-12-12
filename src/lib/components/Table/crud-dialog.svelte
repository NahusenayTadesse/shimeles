<script lang="ts" module>
	import type { Item } from '$lib/global.svelte';
	import type { QuickCreateConfig } from '$lib/formComponents/QuickCreate.svelte';

	/** Declarative description of one form control, rendered through InputComp. */
	export type CrudField = {
		name: string;
		label: string;
		/** Any type InputComp understands: text, textarea, number, file, select… */
		type?: string;
		required?: boolean;
		placeholder?: string;
		rows?: number;
		items?: Item[];
		/**
		 * A select whose options are another list's rows can add one without leaving: a "New …"
		 * button under it opens that list's add form, and the new row is chosen here.
		 */
		create?: QuickCreateConfig;
	};
</script>

<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { ScrollArea } from '$lib/components/ui/scroll-area/index.js';
	import { Button, type ButtonVariant } from '$lib/components/ui/button/index.js';
	import InputComp from '$lib/formComponents/InputComp.svelte';
	import Errors from '$lib/formComponents/Errors.svelte';
	import LoadingBtn from '$lib/formComponents/LoadingBtn.svelte';
	import QuickCreate from '$lib/formComponents/QuickCreate.svelte';
	import RiskAcknowledgement from '$lib/formComponents/RiskAcknowledgement.svelte';
	import { Save, Plus, SquarePen } from '@lucide/svelte';
	import { superForm } from 'sveltekit-superforms';
	import { toast } from 'svelte-sonner';

	let {
		title,
		data,
		action,
		fields,
		/** Existing row values to prefill; presence of `id` switches this to edit mode. */
		values = {},
		/** Currently stored asset for each file field, so the dialog can preview it. */
		existing = {},
		trigger,
		variant,
		iconOnly = false
	}: {
		title: string;
		data: any;
		action: string;
		fields: CrudField[];
		values?: Record<string, any>;
		existing?: Record<string, string>;
		trigger?: string;
		variant?: ButtonVariant;
		iconOnly?: boolean;
	} = $props();

	const editing = 'id' in values;
	const formId = `crud-${Math.random().toString(36).slice(2, 9)}`;

	/**
	 * The toast is raised from `onUpdate` for the same reason as in
	 * `crud-delete.svelte`: a successful write invalidates the page,
	 * `content-page.svelte` keys the table on its rows, and the remount takes
	 * this dialog with it before an effect on `$message` could run. Adding and
	 * editing worked and said nothing.
	 */
	const { form, errors, enhance, delayed, allErrors } = superForm(data, {
		resetForm: !editing,
		// Each row renders its own dialog, so they must not share form state.
		id: formId,
		onUpdate({ form: result }) {
			const outcome = result.message as
				{ type?: string; text?: string; risk?: boolean } | undefined;
			if (!outcome?.text) return;
			// Unusual rather than wrong: say why in the form and ask for the tick (`contentCrud`'s `risk`).
			if (outcome.risk) {
				riskWarning = outcome.text;
				riskAccepted = false;
				return;
			}
			riskWarning = '';
			riskAccepted = false;
			if (outcome.type === 'error') {
				toast.error(outcome.text);
			} else {
				toast.success(outcome.text);
				open = false;
			}
		}
	});

	// Prefill once at construction, the same way the testimonials dialog does.
	for (const [key, value] of Object.entries(values)) {
		$form[key] = value;
	}

	let open = $state(false);
	let riskWarning = $state('');
	let riskAccepted = $state(false);

	/* Options made through `create` while this dialog is open, until the page's data catches up. */
	let made = $state<Record<string, Item[]>>({});
	const quick: Record<string, QuickCreate> = {};

	const itemsOf = (field: CrudField) => {
		const items = field.items ?? [];
		const known = new Set(items.map((item) => String(item.value)));
		return [...items, ...(made[field.name] ?? []).filter((item) => !known.has(String(item.value)))];
	};

	async function createFor(field: CrudField) {
		const item = await quick[field.name]?.open();
		if (!item) return;
		made = { ...made, [field.name]: [...(made[field.name] ?? []), item] };
		$form[field.name] = item.value;
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				size="sm"
				variant={variant ?? (editing ? 'ghost' : 'default')}
				class="border-0"
			>
				{#if editing}
					<SquarePen class="size-4" />
				{:else}
					<Plus class="size-4" />
				{/if}
				{#if !iconOnly}
					{trigger ?? title}
				{/if}
			</Button>
		{/snippet}
	</Dialog.Trigger>

	<Dialog.Content class="w-lg!">
		<Dialog.Header>
			<Dialog.Title>{title}</Dialog.Title>
		</Dialog.Header>

		<ScrollArea class="h-auto w-full! min-w-0! px-2 pr-4" orientation="both">
			<div class="h-auto max-h-96 w-full lg:max-h-[calc(100vh-14rem)]">
				<form
					{action}
					method="post"
					id={formId}
					use:enhance
					enctype="multipart/form-data"
					class="flex w-full flex-col gap-2 p-1"
				>
					<Errors allErrors={$allErrors} />
					<RiskAcknowledgement
						show={Boolean(riskWarning)}
						message={riskWarning}
						bind:checked={riskAccepted}
					/>

					{#if editing}
						<input type="hidden" name="id" value={$form.id} />
					{/if}

					{#each fields as field (field.name)}
						<InputComp
							{form}
							{errors}
							bind:value={$form[field.name]}
							label={field.label}
							name={field.name}
							type={field.type ?? 'text'}
							required={field.required ?? false}
							placeholder={field.placeholder ?? ''}
							rows={field.rows ?? 5}
							items={itemsOf(field)}
							image={existing[field.name] ?? ''}
						/>
						{#if field.create}
							<Button
								type="button"
								variant="link"
								size="sm"
								class="-mt-1 h-auto self-start p-0 text-xs"
								onclick={() => createFor(field)}
							>
								<Plus class="size-3" />
								{field.create.title}
							</Button>
						{/if}
					{/each}

					<Button type="submit" form={formId} class="mt-4">
						{#if $delayed}
							<LoadingBtn name="Saving" />
						{:else}
							<Save class="size-4" /> {editing ? 'Save Changes' : 'Add'}
						{/if}
					</Button>
				</form>
			</div>
		</ScrollArea>

		<!-- Outside the form above: a form cannot hold another. -->
		{#each fields.filter((field) => field.create) as field (field.name)}
			<QuickCreate bind:this={quick[field.name]} config={field.create!} />
		{/each}
	</Dialog.Content>
</Dialog.Root>
