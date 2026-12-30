import { neon } from '@neondatabase/serverless';
import { DATABASE_URL } from '$lib/server/config';
import { getPurchaseOrders, getSuppliers } from '$lib/server/pharmacy';
import type { PageServerLoad } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ url }) => {
	const status = url.searchParams.get('status') || undefined;
	const supplierId = url.searchParams.get('supplier') ? parseInt(url.searchParams.get('supplier')!, 10) : undefined;
	const page = parseInt(url.searchParams.get('page') || '1', 10);
	const limit = 20;
	const offset = (page - 1) * limit;

	const [{ orders, total }, suppliers] = await Promise.all([
		getPurchaseOrders(sql, { status, supplierId, limit, offset }),
		getSuppliers(sql, 'active')
	]);

	return {
		orders,
		total,
		page,
		totalPages: Math.ceil(total / limit),
		filters: { status, supplierId },
		suppliers
	};
};
