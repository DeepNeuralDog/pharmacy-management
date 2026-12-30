import { neon } from '@neondatabase/serverless';
import { error, fail } from '@sveltejs/kit';
import { DATABASE_URL } from '$lib/server/config';
import { getProductById } from '$lib/server/pharmacy';
import type { PageServerLoad, Actions } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ params }) => {
	const productId = parseInt(params.id, 10);
	
	if (isNaN(productId)) {
		throw error(400, 'Invalid product ID');
	}

	const product = await getProductById(sql, productId);
	
	if (!product) {
		throw error(404, 'Product not found');
	}

	// Get all batches for this product
	const batches = await sql`
		SELECT 
			sb.id,
			sb.batch_number,
			sb.quantity,
			sb.initial_quantity,
			sb.expiry_date,
			sb.manufacture_date,
			sb.purchase_price,
			sb.received_at,
			s.name as supplier_name
		FROM stock_batches sb
		LEFT JOIN suppliers s ON sb.supplier_id = s.id
		WHERE sb.product_id = ${productId}
		ORDER BY sb.expiry_date ASC, sb.received_at DESC
	` as Record<string, unknown>[];

	return {
		product: {
			id: product.id,
			brandName: product.brandName,
			genericName: product.genericName,
			strength: product.strength,
			dosageForm: product.dosageForm,
			baseUnit: product.baseUnit,
			currentStock: product.currentStock
		},
		batches: batches.map(b => ({
			id: b.id as number,
			batchNumber: b.batch_number as string,
			quantity: b.quantity as number,
			initialQuantity: b.initial_quantity as number,
			expiryDate: b.expiry_date as Date,
			manufactureDate: b.manufacture_date as Date | null,
			purchasePrice: b.purchase_price as number | null,
			receivedAt: b.received_at as Date,
			supplierName: b.supplier_name as string | null
		}))
	};
};

export const actions: Actions = {
	delete: async ({ request, params }) => {
		const formData = await request.formData();
		const batchId = parseInt(formData.get('batchId') as string, 10);
		const productId = parseInt(params.id, 10);

		if (isNaN(batchId)) {
			return fail(400, { error: 'Invalid batch ID' });
		}

		try {
			// Delete the batch
			await sql`
				DELETE FROM stock_batches 
				WHERE id = ${batchId} AND product_id = ${productId}
			`;

			return { success: true };
		} catch (err) {
			console.error('Error deleting batch:', err);
			return fail(500, { error: 'Failed to delete batch' });
		}
	}
};
