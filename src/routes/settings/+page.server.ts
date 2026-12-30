import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { MODELS, type Model } from '$lib/server/config';
import { addCurrencyRate, getAppSettings, listCurrencyRates, selectCurrency, updateAppSettings, updateCurrencyRate } from '$lib/server/db';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.authenticated) redirect(303, '/');
	return { settings: await getAppSettings(), models: MODELS, rates: await listCurrencyRates() };
};

export const actions: Actions = {
	save: async ({ locals, request }) => {
		if (!locals.authenticated) return fail(401, { type: 'error', message: 'Your access session has expired.' });
		const form = await request.formData();
		const currencyCode = String(form.get('currencyCode') ?? '').trim().toUpperCase();
		const defaultModel = String(form.get('defaultModel') ?? '') as Model;
		const selectedRate = (await listCurrencyRates()).find((rate) => rate.currencyCode === currencyCode);
		if (!/^[A-Z]{3}$/.test(currencyCode)) return fail(400, { type: 'error', message: 'Currency must be a 3-letter code, such as BDT or USD.' });
		if (!selectedRate) return fail(400, { type: 'error', message: 'Choose a currency from the rate list.' });
		if (!MODELS.includes(defaultModel)) return fail(400, { type: 'error', message: 'Choose a supported default model.' });
		await updateAppSettings({ currencyCode, usdToCurrencyRate: selectedRate.usdRate, defaultModel });
		return { type: 'saved' as const };
	},
	selectCurrency: async ({ locals, request }) => {
		if (!locals.authenticated) return fail(401, { type: 'error', message: 'Your access session has expired.' });
		const code = String((await request.formData()).get('currencyCode') ?? '').trim().toUpperCase();
		if (!await selectCurrency(code)) return fail(400, { type: 'error', message: 'That currency rate does not exist.' });
		return { type: 'currency-selected' as const };
	},
	saveRate: async ({ locals, request }) => {
		if (!locals.authenticated) return fail(401, { type: 'error', message: 'Your access session has expired.' });
		const form = await request.formData();
		const code = String(form.get('currencyCode') ?? '').trim().toUpperCase();
		const rate = Number(form.get('usdRate'));
		if (!/^[A-Z]{3}$/.test(code) || !Number.isFinite(rate) || rate <= 0) return fail(400, { type: 'error', message: 'Use a valid 3-letter currency and a rate greater than zero.' });
		await updateCurrencyRate(code, rate);
		return { type: 'rate-saved' as const };
	},
	addRate: async ({ locals, request }) => {
		if (!locals.authenticated) return fail(401, { type: 'error', message: 'Your access session has expired.' });
		const form = await request.formData();
		const code = String(form.get('currencyCode') ?? '').trim().toUpperCase();
		const rate = Number(form.get('usdRate'));
		if (!/^[A-Z]{3}$/.test(code) || !Number.isFinite(rate) || rate <= 0) return fail(400, { type: 'error', message: 'Use a valid 3-letter currency and a rate greater than zero.' });
		await addCurrencyRate(code, rate);
		return { type: 'rate-saved' as const };
	}
};
