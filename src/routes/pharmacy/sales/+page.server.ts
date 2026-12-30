import { neon } from '@neondatabase/serverless';
import { DATABASE_URL } from '$lib/server/config';
import { getSales } from '$lib/server/pharmacy';
import { getAppSettings } from '$lib/server/db';
import type { PageServerLoad } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ url }) => {
	const status = url.searchParams.get('status') || undefined;
	const page = parseInt(url.searchParams.get('page') || '1', 10);
	const limit = 20;
	const offset = (page - 1) * limit;

	const [{ sales, total }, settings] = await Promise.all([
		getSales(sql, { status, limit, offset }),
		getAppSettings()
	]);

	return {
		sales,
		total,
		page,
		totalPages: Math.ceil(total / limit),
		currentStatus: status,
		settings
	};
};
