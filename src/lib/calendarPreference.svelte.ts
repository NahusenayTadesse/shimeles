import type { CalendarKind } from './calendars';

/**
 * Which calendar the date pickers show. Gregorian until somebody switches one of them; then
 * every picker on the page follows, and this browser remembers the choice.
 *
 * Module state, deliberately: it is written only in the browser (a click, or `restore()` from an
 * effect), so on the server it stays empty and every request renders the default. It holds a
 * way of reading dates, never a date — what a picker posts is Gregorian either way.
 */
const STORAGE_KEY = 'shimeles.calendar';

const shared = $state<{ chosen: CalendarKind | null; restored: boolean }>({
	chosen: null,
	restored: false
});

export const calendarPreference = {
	get kind(): CalendarKind {
		return shared.chosen ?? 'gregorian';
	},
	set(kind: CalendarKind) {
		shared.chosen = kind;
		try {
			localStorage.setItem(STORAGE_KEY, kind);
		} catch {
			// Private browsing or storage off: it still switches, for this page.
		}
	},
	/** The choice this browser remembered. From an `$effect`, so the server render is untouched. */
	restore() {
		if (shared.restored || typeof window === 'undefined') return;
		shared.restored = true;
		try {
			const stored = localStorage.getItem(STORAGE_KEY);
			if (stored === 'ethiopian' || stored === 'gregorian') shared.chosen = stored;
		} catch {
			// Nothing remembered.
		}
	}
};
