import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listPendingCompletionNotifications } from '$lib/server/db';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.authenticated) return new Response('Unauthorized', { status: 401 });

	return json(
		{ notifications: await listPendingCompletionNotifications() },
		{ headers: { 'Cache-Control': 'private, no-store' } }
	);
};
