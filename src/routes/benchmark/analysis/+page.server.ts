import { redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import {
	getAllWeightPresets,
	getActiveWeightPreset,
	getModelAnalytics,
	getFieldVarianceAnalysis,
	getBestModelPerField,
	getAllBenchmarkResultsForAnalysis,
	listBenchmarks,
	createWeightPreset,
	updateWeightPreset,
	deleteWeightPreset,
	setActiveWeightPreset
} from '$lib/server/benchmarkDb';
import { fail } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.authenticated) {
		redirect(302, '/');
	}

	const [
		presets,
		activePreset,
		modelAnalytics,
		fieldVariance,
		bestModelPerField,
		allResults,
		recentBenchmarks
	] = await Promise.all([
		getAllWeightPresets(),
		getActiveWeightPreset(),
		getModelAnalytics(),
		getFieldVarianceAnalysis(),
		getBestModelPerField(),
		getAllBenchmarkResultsForAnalysis(),
		listBenchmarks(20)
	]);

	return {
		presets,
		activePreset,
		modelAnalytics,
		fieldVariance,
		bestModelPerField,
		allResults,
		recentBenchmarks
	};
};

export const actions: Actions = {
	createPreset: async ({ request, locals }) => {
		if (!locals.authenticated) {
			return fail(401, { error: 'Not authenticated' });
		}

		const formData = await request.formData();
		const name = formData.get('name') as string;
		const weightsJson = formData.get('weights') as string;
		const isActive = formData.get('isActive') === 'true';

		if (!name || !weightsJson) {
			return fail(400, { error: 'Missing required fields' });
		}

		try {
			const weights = JSON.parse(weightsJson);
			await createWeightPreset(name, weights, isActive);
			return { success: true, action: 'created' };
		} catch (err) {
			return fail(500, { error: err instanceof Error ? err.message : 'Failed to create preset' });
		}
	},

	updatePreset: async ({ request, locals }) => {
		if (!locals.authenticated) {
			return fail(401, { error: 'Not authenticated' });
		}

		const formData = await request.formData();
		const id = parseInt(formData.get('id') as string);
		const name = formData.get('name') as string;
		const weightsJson = formData.get('weights') as string;
		const isActive = formData.get('isActive') === 'true';

		if (isNaN(id) || !name || !weightsJson) {
			return fail(400, { error: 'Missing required fields' });
		}

		try {
			const weights = JSON.parse(weightsJson);
			await updateWeightPreset(id, name, weights, isActive);
			return { success: true, action: 'updated' };
		} catch (err) {
			return fail(500, { error: err instanceof Error ? err.message : 'Failed to update preset' });
		}
	},

	deletePreset: async ({ request, locals }) => {
		if (!locals.authenticated) {
			return fail(401, { error: 'Not authenticated' });
		}

		const formData = await request.formData();
		const id = parseInt(formData.get('id') as string);

		if (isNaN(id)) {
			return fail(400, { error: 'Invalid preset ID' });
		}

		try {
			await deleteWeightPreset(id);
			return { success: true, action: 'deleted' };
		} catch (err) {
			return fail(500, { error: err instanceof Error ? err.message : 'Failed to delete preset' });
		}
	},

	setActive: async ({ request, locals }) => {
		if (!locals.authenticated) {
			return fail(401, { error: 'Not authenticated' });
		}

		const formData = await request.formData();
		const id = parseInt(formData.get('id') as string);

		if (isNaN(id)) {
			return fail(400, { error: 'Invalid preset ID' });
		}

		try {
			await setActiveWeightPreset(id);
			return { success: true, action: 'activated' };
		} catch (err) {
			return fail(500, { error: err instanceof Error ? err.message : 'Failed to set active preset' });
		}
	}
};
