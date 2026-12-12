import { describe, expect, it } from 'vitest';
import { z } from 'zod/v4';
import { bad, ok, parse } from './actionResults';

const post = (fields: Record<string, string>) => {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.set(key, value);
	return new Request('http://localhost/', { method: 'POST', body });
};

describe('action results', () => {
	const schema = z.object({ id: z.coerce.number().int().positive('Pick one') });

	it('parses a good post into typed data', async () => {
		expect(await parse(post({ id: '7' }), schema)).toEqual({ data: { id: 7 } });
	});

	it('turns a bad post into a 400 carrying the first problem as `error`', async () => {
		const result = await parse(post({ id: '0' }), schema);
		expect('refused' in result && result.refused).toMatchObject({
			status: 400,
			data: { error: 'Pick one' }
		});
	});

	it('speaks the dashboard convention', () => {
		expect(ok('Saved')).toEqual({ message: 'Saved' });
		expect(ok('Moved', { skipped: ['Abebe'] })).toEqual({ message: 'Moved', skipped: ['Abebe'] });
		expect(bad('Not yours', 403)).toMatchObject({ status: 403, data: { error: 'Not yours' } });
	});
});
