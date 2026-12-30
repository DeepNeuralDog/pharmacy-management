import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createBenchmark, updateBenchmarkStatus } from '$lib/server/benchmarkDb';
import { DRIVING_MODEL, BENCHMARK_MODELS } from '$lib/server/config';

/**
 * Convert base64 string to Uint8Array
 */
function base64ToUint8Array(base64: string): Uint8Array {
	const cleanBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
	const binary = atob(cleanBase64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

export const POST: RequestHandler = async ({ request, locals, platform }) => {
	if (!locals.authenticated) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	try {
		const body = await request.json();
		const { imageBase64, thumbnailBase64, mimeType, originalResolution, storedResolution } = body;

		if (!imageBase64 || !thumbnailBase64 || !mimeType) {
			return json({ error: 'Missing required image data' }, { status: 400 });
		}

		// Convert base64 to Uint8Array for R2 storage
		const imageData = base64ToUint8Array(imageBase64);
		const thumbnailData = base64ToUint8Array(thumbnailBase64);

		// Create benchmark record with R2 storage
		const benchmarkId = await createBenchmark({
			imageData,
			thumbnailData,
			mimeType,
			originalResolution: originalResolution || 'unknown',
			storedResolution: storedResolution || 'unknown'
		}, platform);

		// Update status to processing
		await updateBenchmarkStatus(benchmarkId, 'processing');

		// Return the benchmark ID and list of models to run
		const models = [DRIVING_MODEL, ...BENCHMARK_MODELS];

		return json({
			benchmarkId,
			models
		});
	} catch (error) {
		console.error('[Benchmark API] Create error:', error);
		return json(
			{ error: error instanceof Error ? error.message : 'Failed to create benchmark' },
			{ status: 500 }
		);
	}
};
