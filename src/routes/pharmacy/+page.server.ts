import { sql } from '$lib/server/d1';
import { getDashboardMetrics } from '$lib/server/pharmacy';
import { getAppSettings } from '$lib/server/db';
import type { PageServerLoad } from './$types';


export const load: PageServerLoad = async () => {
	const [metrics, settings] = await Promise.all([
		getDashboardMetrics(sql),
		getAppSettings()
	]);

	return {
		metrics,
		settings
	};
};
