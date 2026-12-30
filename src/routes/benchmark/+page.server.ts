import { fail, redirect, isRedirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	createBenchmark,
	updateBenchmarkStatus,
	saveDrivingModelResponse,
	saveBenchmarkResults,
	listBenchmarks,
	getActiveWeightPreset
} from '$lib/server/benchmarkDb';
import { executeBenchmark } from '$lib/server/benchmark';
import { DRIVING_MODEL, BENCHMARK_IMAGE_MAX_WIDTH, BENCHMARK_IMAGE_MAX_HEIGHT, BENCHMARK_THUMBNAIL_WIDTH, BENCHMARK_THUMBNAIL_HEIGHT } from '$lib/server/config';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.authenticated) {
		redirect(302, '/');
	}

	const benchmarks = await listBenchmarks(50);
	const activePreset = await getActiveWeightPreset();

	return {
		benchmarks,
		activePreset,
		drivingModel: DRIVING_MODEL,
		imageSettings: {
			maxWidth: BENCHMARK_IMAGE_MAX_WIDTH,
			maxHeight: BENCHMARK_IMAGE_MAX_HEIGHT,
			thumbnailWidth: BENCHMARK_THUMBNAIL_WIDTH,
			thumbnailHeight: BENCHMARK_THUMBNAIL_HEIGHT
		}
	};
};

/**
 * Convert base64 string to Uint8Array
 */
function base64ToUint8Array(base64: string): Uint8Array {
	// Handle data URL prefix if present
	const cleanBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
	const binary = atob(cleanBase64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

export const actions: Actions = {
	upload: async ({ request, locals, platform }) => {
		if (!locals.authenticated) {
			return fail(401, { error: 'Not authenticated' });
		}

		const formData = await request.formData();
		const imageBase64 = formData.get('imageBase64') as string;
		const thumbnailBase64 = formData.get('thumbnailBase64') as string;
		const mimeType = formData.get('mimeType') as string;
		const originalResolution = formData.get('originalResolution') as string;
		const storedResolution = formData.get('storedResolution') as string;

		if (!imageBase64 || !thumbnailBase64 || !mimeType) {
			return fail(400, { error: 'Missing required image data' });
		}

		let benchmarkId: number;

		try {
			// Convert base64 to Uint8Array for R2 storage
			const imageData = base64ToUint8Array(imageBase64);
			const thumbnailData = base64ToUint8Array(thumbnailBase64);

			// Create benchmark record with R2 storage
			benchmarkId = await createBenchmark({
				imageData,
				thumbnailData,
				mimeType,
				originalResolution: originalResolution || 'unknown',
				storedResolution: storedResolution || 'unknown'
			}, platform);

			// Update status to processing
			await updateBenchmarkStatus(benchmarkId, 'processing');

			// Execute all models
			const { drivingResult, benchmarkResults } = await executeBenchmark(
				String(benchmarkId),
				imageBase64,
				mimeType,
				false // Don't use queue for single upload
			);

			// Save driving model response
			await saveDrivingModelResponse(benchmarkId, drivingResult.response);

			// Save all benchmark results (including driving model)
			await saveBenchmarkResults(benchmarkId, [drivingResult, ...benchmarkResults]);

			// Update status to completed
			await updateBenchmarkStatus(benchmarkId, 'completed');
		} catch (error) {
			// Re-throw redirects (SvelteKit uses throw for redirects)
			if (isRedirect(error)) {
				throw error;
			}
			console.error('[Benchmark] Upload error:', error);
			return fail(500, {
				error: error instanceof Error ? error.message : 'Failed to process benchmark'
			});
		}

		// Redirect to the benchmark detail page (outside try-catch)
		redirect(302, `/benchmark/${benchmarkId}`);
	}
};
