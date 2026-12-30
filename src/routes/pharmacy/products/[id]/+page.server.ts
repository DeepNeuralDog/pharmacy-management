import { neon } from '@neondatabase/serverless';
import { error, fail, redirect } from '@sveltejs/kit';
import { DATABASE_URL } from '$lib/server/config';
import { 
	getProductById, updateProduct, getStockBatches, 
	PRODUCT_CATEGORIES, DOSAGE_FORMS, BASE_UNITS, PRIMARY_PACK_NAMES,
	getDefaultPricingUnit
} from '$lib/server/pharmacy';
import type { PageServerLoad, Actions } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ params }) => {
	const id = parseInt(params.id, 10);
	if (isNaN(id)) {
		error(400, 'Invalid product ID');
	}

	const product = await getProductById(sql, id);
	if (!product) {
		error(404, 'Product not found');
	}

	const batches = await getStockBatches(sql, id);

	return {
		product,
		batches,
		categories: PRODUCT_CATEGORIES,
		dosageForms: DOSAGE_FORMS,
		baseUnits: BASE_UNITS,
		primaryPackNames: PRIMARY_PACK_NAMES
	};
};

export const actions: Actions = {
	update: async ({ params, request }) => {
		const id = parseInt(params.id, 10);
		const formData = await request.formData();

		const brandName = formData.get('brandName') as string;
		if (!brandName) {
			return fail(400, { error: 'Brand name is required' });
		}

		try {
			const baseUnit = (formData.get('baseUnit') as string) || 'piece';
			const primaryPackName = (formData.get('primaryPackName') as string) || null;
			
			// Determine pricing unit based on base unit
			// Tablets/capsules with primary pack use per-strip pricing, others use per-unit
			const pricingUnit = (formData.get('pricingUnit') as 'base' | 'primary_pack') || getDefaultPricingUnit(baseUnit);

			await updateProduct(sql, id, {
				barcode: (formData.get('barcode') as string) || null,
				sku: (formData.get('sku') as string) || null,
				brandName,
				genericName: (formData.get('genericName') as string) || null,
				dosageForm: (formData.get('dosageForm') as string) || null,
				strength: (formData.get('strength') as string) || null,
				baseUnit,
				primaryPackName,
				unitsPerPrimaryPack: parseInt(formData.get('unitsPerPrimaryPack') as string, 10) || 1,
				primaryPacksPerBox: parseInt(formData.get('primaryPacksPerBox') as string, 10) || 1,
				manufacturer: (formData.get('manufacturer') as string) || null,
				category: (formData.get('category') as string) || null,
				pricingUnit,
				purchasePrice: parseFloat(formData.get('purchasePrice') as string) || 0,
				sellingPrice: parseFloat(formData.get('sellingPrice') as string) || 0,
				reorderLevel: parseInt(formData.get('reorderLevel') as string, 10) || 10,
				storageLocation: (formData.get('storageLocation') as string) || null,
				requiresPrescription: formData.get('requiresPrescription') === 'true',
				notes: (formData.get('notes') as string) || null
			});

			return { success: true };
		} catch (err) {
			console.error('Error updating product:', err);
			return fail(500, { error: 'Failed to update product' });
		}
	}
};
