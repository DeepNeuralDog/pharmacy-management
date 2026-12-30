import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { searchMedicines } from '$lib/server/medicines';

export const GET: RequestHandler = async ({ url, locals }) => {
	// Require authentication
	if (!locals.authenticated) {
		return new Response('Unauthorized', { status: 401 });
	}

	const query = url.searchParams.get('q') ?? '';
	const limit = Math.min(Number(url.searchParams.get('limit') ?? 10), 20);

	if (query.length < 2) {
		return json([]);
	}

	const results = searchMedicines(query, limit);
	return json(results);
};
