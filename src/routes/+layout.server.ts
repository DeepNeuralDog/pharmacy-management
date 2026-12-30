import type { LayoutServerLoad } from './$types';
import { MODELS } from '$lib/server/config';
import { getAppSettings, listCurrencyRates } from '$lib/server/db';

export const load: LayoutServerLoad = async ({ locals }) => {
	const settings = await getAppSettings();
	return { authenticated: locals.authenticated, models: MODELS, defaultModel: settings.defaultModel, settings, currencyRates: await listCurrencyRates() };
};
