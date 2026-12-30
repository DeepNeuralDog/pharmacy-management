import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	getBenchmarkById,
	saveGroundTruthAndCalculateLosses,
	getActiveWeightPreset,
	saveFinetuningCorrectionFromBenchmark,
	deleteBenchmark
} from '$lib/server/benchmarkDb';
import { DRIVING_MODEL, BENCHMARK_MODELS } from '$lib/server/config';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!locals.authenticated) {
		redirect(302, '/');
	}

	const id = parseInt(params.id);
	if (isNaN(id)) {
		error(400, 'Invalid benchmark ID');
	}

	const result = await getBenchmarkById(id);
	if (!result) {
		error(404, 'Benchmark not found');
	}

	const activePreset = await getActiveWeightPreset();

	return {
		benchmark: result.benchmark,
		results: result.results,
		activePreset,
		drivingModel: DRIVING_MODEL,
		benchmarkModels: BENCHMARK_MODELS
	};
};

export const actions: Actions = {
	saveGroundTruth: async ({ params, request, locals }) => {
		if (!locals.authenticated) {
			return fail(401, { error: 'Not authenticated' });
		}

		const id = parseInt(params.id);
		if (isNaN(id)) {
			return fail(400, { error: 'Invalid benchmark ID' });
		}

		const formData = await request.formData();
		const groundTruthJson = formData.get('groundTruth') as string;

		if (!groundTruthJson) {
			return fail(400, { error: 'Missing ground truth data' });
		}

		let groundTruth: Record<string, unknown>;
		try {
			groundTruth = JSON.parse(groundTruthJson);
		} catch {
			return fail(400, { error: 'Invalid ground truth JSON' });
		}

		// Get active weights
		const activePreset = await getActiveWeightPreset();
		if (!activePreset) {
			return fail(500, { error: 'No active weight preset found' });
		}

		try {
			// Save ground truth and calculate losses
			await saveGroundTruthAndCalculateLosses(id, groundTruth, activePreset.weights);

			// Also save to finetuning_corrections for future training
			await saveFinetuningCorrectionFromBenchmark(id, groundTruth);

			return { success: true };
		} catch (err) {
			console.error('[Benchmark] Save ground truth error:', err);
			return fail(500, {
				error: err instanceof Error ? err.message : 'Failed to save ground truth'
			});
		}
	},

	delete: async ({ params, locals, platform }) => {
		if (!locals.authenticated) {
			return fail(401, { error: 'Not authenticated' });
		}

		const id = parseInt(params.id);
		if (isNaN(id)) {
			return fail(400, { error: 'Invalid benchmark ID' });
		}

		const bucket = platform?.env?.PRESCRIPTION_BUCKET;
		
		try {
			await deleteBenchmark(id, bucket);
		} catch (err) {
			console.error('[Benchmark] Delete error:', err);
			return fail(500, {
				error: err instanceof Error ? err.message : 'Failed to delete benchmark'
			});
		}

		// Redirect must be outside try/catch (it throws an exception)
		redirect(302, '/benchmark');
	}
};
