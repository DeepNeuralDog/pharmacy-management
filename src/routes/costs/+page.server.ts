import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getAppSettings, listCostRecords, listModelPricing, updateModelPricing } from '$lib/server/db';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.authenticated) redirect(303, '/');

	return { 
		pricing: await listModelPricing(), 
		records: await listCostRecords(), 
		settings: await getAppSettings()
	};
};

const optionalNumber = (value: FormDataEntryValue | null) => {
	const text = String(value ?? '').trim();
	if (!text) return null;
	const number = Number(text);
	return Number.isFinite(number) && number >= 0 ? number : undefined;
};

export const actions: Actions = {
	updatePricing: async ({ locals, request }) => {
		if (!locals.authenticated) return fail(401, { type: 'error', message: 'Your access session has expired.' });

		const formData = await request.formData();
		const inputUsdPerMillion = optionalNumber(formData.get('inputUsdPerMillion'));
		const cachedInputUsdPerMillion = optionalNumber(formData.get('cachedInputUsdPerMillion'));
		const outputUsdPerMillion = optionalNumber(formData.get('outputUsdPerMillion'));

		if (inputUsdPerMillion === undefined || cachedInputUsdPerMillion === undefined || outputUsdPerMillion === undefined) {
			return fail(400, { type: 'error', message: 'Prices must be empty or non-negative numbers.' });
		}

		const pricing = await updateModelPricing({
			model: String(formData.get('model') ?? ''),
			inputUsdPerMillion,
			cachedInputUsdPerMillion,
			outputUsdPerMillion,
			notes: String(formData.get('notes') ?? '').trim() || null
		});

		if (!pricing) return fail(404, { type: 'error', message: 'Pricing row not found.' });
		return { type: 'updated' as const, model: pricing.model };
	}
};
