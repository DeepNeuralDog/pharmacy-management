import { neon } from '@neondatabase/serverless';
import { fail } from '@sveltejs/kit';
import { DATABASE_URL } from '$lib/server/config';
import { 
	getProducts, createProduct, deleteProduct, 
	PRODUCT_CATEGORIES, DOSAGE_FORMS, BASE_UNITS, PRIMARY_PACK_NAMES,
	getSuggestedBaseUnit, getSuggestedPrimaryPack, getDefaultUnitsPerPrimaryPack,
	getDefaultPricingUnit
} from '$lib/server/pharmacy';
import type { PageServerLoad, Actions } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ url }) => {
	const search = url.searchParams.get('search') || undefined;
	const category = url.searchParams.get('category') || undefined;
	const status = (url.searchParams.get('status') as 'active' | 'discontinued' | 'all') || 'active';
	const stockStatus = (url.searchParams.get('stockStatus') as 'in_stock' | 'low_stock' | 'out_of_stock' | 'all') || 'all';
	const page = parseInt(url.searchParams.get('page') || '1', 10);
	const limit = 20;
	const offset = (page - 1) * limit;

	const { products, total } = await getProducts(sql, {
		search,
		category,
		status,
		stockStatus,
		limit,
		offset
	});

	return {
		products,
		total,
		page,
		totalPages: Math.ceil(total / limit),
		filters: { search, category, status, stockStatus },
		categories: PRODUCT_CATEGORIES,
		dosageForms: DOSAGE_FORMS,
		baseUnits: BASE_UNITS,
		primaryPackNames: PRIMARY_PACK_NAMES
	};
};

export const actions: Actions = {
	create: async ({ request }) => {
		const formData = await request.formData();

		const brandName = formData.get('brandName') as string;
		if (!brandName) {
			return fail(400, { error: 'Brand name is required' });
		}

		// Get dosage form to suggest packaging defaults
		const dosageForm = (formData.get('dosageForm') as string) || null;
		const baseUnit = (formData.get('baseUnit') as string) || (dosageForm ? getSuggestedBaseUnit(dosageForm) : 'piece');
		const primaryPackName = (formData.get('primaryPackName') as string) || getSuggestedPrimaryPack(baseUnit);

		// Determine pricing unit based on base unit
		// Tablets/capsules use per-strip pricing, others use per-unit
		const pricingUnit = (formData.get('pricingUnit') as 'base' | 'primary_pack') || getDefaultPricingUnit(baseUnit);

		try {
			const product = await createProduct(sql, {
				barcode: (formData.get('barcode') as string) || null,
				sku: (formData.get('sku') as string) || null,
				brandName,
				genericName: (formData.get('genericName') as string) || null,
				dosageForm,
				strength: (formData.get('strength') as string) || null,
				
				// Packaging
				baseUnit,
				primaryPackName,
				unitsPerPrimaryPack: parseInt(formData.get('unitsPerPrimaryPack') as string, 10) || getDefaultUnitsPerPrimaryPack(baseUnit),
				primaryPacksPerBox: parseInt(formData.get('primaryPacksPerBox') as string, 10) || 1,
				
				manufacturer: (formData.get('manufacturer') as string) || null,
				category: (formData.get('category') as string) || null,
				
				// Pricing
				pricingUnit,
				purchasePrice: parseFloat(formData.get('purchasePrice') as string) || 0,
				sellingPrice: parseFloat(formData.get('sellingPrice') as string) || 0,
				
				reorderLevel: parseInt(formData.get('reorderLevel') as string, 10) || 10,
				storageLocation: (formData.get('storageLocation') as string) || null,
				requiresPrescription: formData.get('requiresPrescription') === 'true',
				status: 'active',
				imageUrl: null,
				notes: (formData.get('notes') as string) || null,
				createdBy: null // TODO: Get from session
			});

			return { success: true, product };
		} catch (error) {
			console.error('Error creating product:', error);
			return fail(500, { error: 'Failed to create product' });
		}
	},

	delete: async ({ request }) => {
		const formData = await request.formData();
		const id = parseInt(formData.get('id') as string, 10);

		if (!id) {
			return fail(400, { error: 'Product ID is required' });
		}

		try {
			await deleteProduct(sql, id);
			return { success: true, deleted: id };
		} catch (error) {
			console.error('Error deleting product:', error);
			return fail(500, { error: 'Failed to delete product' });
		}
	}
};
