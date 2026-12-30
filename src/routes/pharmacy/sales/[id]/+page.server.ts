import { error } from '@sveltejs/kit';
import { neon } from '@neondatabase/serverless';
import { DATABASE_URL } from '$lib/server/config';
import { getSaleById, getSaleItems } from '$lib/server/pharmacy';
import { getAppSettings } from '$lib/server/db';
import type { PageServerLoad } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ params }) => {
	const saleId = parseInt(params.id);
	
	if (isNaN(saleId)) {
		throw error(400, 'Invalid sale ID');
	}

	const [sale, items, settings] = await Promise.all([
		getSaleById(sql, saleId),
		getSaleItems(sql, saleId),
		getAppSettings()
	]);

	if (!sale) {
		throw error(404, 'Sale not found');
	}

	return {
		sale,
		items,
		settings
	};
};
