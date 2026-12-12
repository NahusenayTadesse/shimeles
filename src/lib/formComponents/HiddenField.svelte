<script lang="ts">
	/**
	 * A value a plain form posts but nobody edits: the id a status button acts on. For a superform,
	 * use `InputComp type="hidden"`, which reads `$form`; this one is for the small `use:enhance`
	 * forms that have no store.
	 */
	let {
		name,
		value
	}: {
		name: string;
		/** Posted as text: nothing for null or undefined, `String(value)` otherwise. */
		value: unknown;
	} = $props();
</script>

<input type="hidden" {name} value={value === null || value === undefined ? '' : String(value)} />
