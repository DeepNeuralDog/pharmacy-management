import type { RequestHandler } from './$types';
import { acknowledgeCompletionNotification } from '$lib/server/db';

export const POST: RequestHandler = async ({ locals, params }) => {
	if (!locals.authenticated) return new Response('Unauthorized', { status: 401 });

	const id = Number(params.id);
	if (!Number.isSafeInteger(id) || id <= 0) return new Response('Not found', { status: 404 });

	return new Response(null, { status: (await acknowledgeCompletionNotification(id)) ? 204 : 404 });
};
