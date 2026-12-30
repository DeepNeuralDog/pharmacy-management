import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getBenchmarkImageSource } from '$lib/server/benchmarkDb';

/**
 * Serve benchmark image from R2 storage
 * GET /benchmark/[id]/image - full image
 * GET /benchmark/[id]/image?thumb=1 - thumbnail
 */
export const GET: RequestHandler = async ({ locals, params, platform, url }) => {
	if (!locals.authenticated) return new Response('Unauthorized', { status: 401 });

	const id = Number(params.id);
	if (!Number.isSafeInteger(id) || id <= 0) error(404, 'Benchmark not found');

	const isThumb = url.searchParams.get('thumb') === '1';

	const source = await getBenchmarkImageSource(id, isThumb, platform);
	if (!source) error(404, 'Benchmark image not found');

	return new Response(source.data as any, {
		headers: {
			'Content-Type': source.mimeType,
			'Cache-Control': 'private, max-age=3600'
		}
	});
};
