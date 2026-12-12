import { afterEach, describe, expect, it, vi } from 'vitest';
import { holdSubmit } from './holdSubmit';

/** A form with its own Save, a Save tied to it from outside, and one already disabled. */
function setup() {
	document.body.innerHTML = `
		<form id="f"><input name="a" /><button type="submit">Save</button>
			<button type="submit" disabled>Off</button><button type="button">Other</button></form>
		<button type="submit" form="f">Outside</button>`;
	const form = document.querySelector('form')!;
	const button = (text: string) =>
		Array.from(document.querySelectorAll('button')).find((b) => b.textContent === text)!;
	return { form, button };
}

afterEach(() => {
	document.body.innerHTML = '';
});

describe('holdSubmit', () => {
	it('disables the submit buttons and stops a submit until released', () => {
		const { form, button } = setup();
		const posted = vi.fn((event: Event) => event.preventDefault());
		form.addEventListener('submit', posted);

		const release = holdSubmit(form);
		expect(button('Save').disabled).toBe(true);
		expect(button('Outside').disabled).toBe(true);
		expect(button('Other').disabled).toBe(false);
		form.requestSubmit();
		expect(posted).not.toHaveBeenCalled();

		release();
		expect(button('Save').disabled).toBe(false);
		expect(button('Outside').disabled).toBe(false);
		// It was disabled before the hold, so it stays that way.
		expect(button('Off').disabled).toBe(true);
		form.requestSubmit();
		expect(posted).toHaveBeenCalledTimes(1);
	});

	it('stays held until every hold is released', () => {
		const { form, button } = setup();
		const first = holdSubmit(form);
		const second = holdSubmit(form);

		first();
		first();
		expect(button('Save').disabled).toBe(true);

		second();
		expect(button('Save').disabled).toBe(false);
	});

	it('does nothing without a form', () => {
		expect(() => holdSubmit(null)()).not.toThrow();
	});
});
