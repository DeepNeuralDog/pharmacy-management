import { neon } from '@neondatabase/serverless';
import { DATABASE_URL } from '$lib/server/config';
import { getDashboardMetrics } from '$lib/server/pharmacy';
import { getAppSettings } from '$lib/server/db';
import type { PageServerLoad } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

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
