import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getStrengthsForBrand } from '$lib/server/medicines';

export const GET: RequestHandler = async ({ url, locals }) => {
	// Require authentication
	if (!locals.authenticated) {
		return new Response('Unauthorized', { status: 401 });
	}

	const brandName = url.searchParams.get('brand') ?? '';

	if (brandName.length < 1) {
		return json([]);
	}

	const strengths = getStrengthsForBrand(brandName);
	return json(strengths);
};
