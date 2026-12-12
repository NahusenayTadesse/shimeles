/**
 * Keeps a form from posting while an upload field is still getting its files ready.
 *
 * `FileUpload` and `GalleryUpload` compress images in the browser before they land in the form,
 * which takes a second or two per phone photo. A save pressed in that window posted the form as
 * it was — without the photos — and said it had saved: the images were lost without a word.
 *
 * While held, every submit button of the form (including one outside it, tied by `form="…"`) is
 * disabled, and a submit that gets through anyway (Enter in a field, `requestSubmit()`) is
 * stopped before superforms sees it. Holds are counted, so two fields compressing at once keep the
 * form held until both are done. Only the buttons this disabled are enabled again.
 *
 *     $effect(() => {
 *         if (processing) return holdSubmit(root?.closest('form'));
 *     });
 *
 * Returns the release; calling it more than once is harmless.
 */
type Hold = { count: number; disabled: HTMLButtonElement[]; block: (event: Event) => void };

const holds = new WeakMap<HTMLFormElement, Hold>();

export function holdSubmit(form: HTMLFormElement | null | undefined): () => void {
	if (!form) return () => {};

	let hold = holds.get(form);
	if (!hold) {
		const block = (event: Event) => {
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		// `form.elements` includes buttons tied to the form from outside it.
		const disabled = Array.from(form.elements).filter(
			(el): el is HTMLButtonElement =>
				el instanceof HTMLButtonElement && el.type === 'submit' && !el.disabled
		);
		for (const button of disabled) button.disabled = true;
		form.addEventListener('submit', block, { capture: true });
		form.setAttribute('aria-busy', 'true');
		hold = { count: 0, disabled, block };
		holds.set(form, hold);
	}
	hold.count++;

	let released = false;
	return () => {
		if (released) return;
		released = true;
		const current = holds.get(form);
		if (!current || --current.count > 0) return;
		for (const button of current.disabled) button.disabled = false;
		form.removeEventListener('submit', current.block, { capture: true });
		form.removeAttribute('aria-busy');
		holds.delete(form);
	};
}
