import { fail } from '@sveltejs/kit';
import type { z } from 'zod/v4';

/**
 * Results for plain form actions — the one-click row actions behind `ConfirmAction` and the
 * small `<form use:enhance>` buttons. They answer in the dashboard's one convention:
 * `fail(code, { error })` for a refusal, `{ message }` (and `skipped`, when some of a batch did
 * not go through) for success, which `ConfirmAction` turns into the right toast.
 *
 *     const posted = await parse(event.request, schema);
 *     if ('refused' in posted) return posted.refused;
 *     …
 *     return ok('Saved');
 */

/** Parses POSTed form data against a zod schema: the typed data, or a ready `fail(400)`. */
export async function parse<S extends z.ZodType>(request: Request, schema: S) {
	const raw = Object.fromEntries((await request.formData()).entries());
	const result = schema.safeParse(raw);
	if (!result.success) {
		return { refused: bad(result.error.issues[0]?.message ?? 'Invalid request') };
	}
	return { data: result.data as z.infer<S> };
}

/** Success, said in a toast. */
export const ok = (message: string, extra: { skipped?: string[] } = {}) => ({ message, ...extra });

/** A refusal with a reason the person can act on. */
export const bad = (error: string, status = 400) => fail(status, { error });
