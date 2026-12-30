import { neon } from '@neondatabase/serverless';
import { fail, redirect } from '@sveltejs/kit';
import { DATABASE_URL } from '$lib/server/config';
import { getProducts, getProductById, createStockBatch, getSuppliers, calculateBaseUnits } from '$lib/server/pharmacy';
import type { PageServerLoad, Actions } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ url }) => {
	const preSelectedProductId = url.searchParams.get('product');
	
	// Get all active products for selection
	const { products } = await getProducts(sql, { status: 'active', limit: 1000 });
	
	// Get suppliers
	const suppliers = await getSuppliers(sql, 'active');

	// If a product is pre-selected, get its details
	let preSelectedProduct = null;
	if (preSelectedProductId) {
		preSelectedProduct = await getProductById(sql, parseInt(preSelectedProductId, 10));
	}

	return {
		products: products.map(p => ({
			id: p.id,
			brandName: p.brandName,
			genericName: p.genericName,
			strength: p.strength,
			dosageForm: p.dosageForm,
			baseUnit: p.baseUnit,
			primaryPackName: p.primaryPackName,
			unitsPerPrimaryPack: p.unitsPerPrimaryPack,
			primaryPacksPerBox: p.primaryPacksPerBox,
			unitsPerBox: p.unitsPerBox,
			purchasePrice: p.purchasePrice,
			currentStock: p.currentStock
		})),
		suppliers: suppliers.map(s => ({
			id: s.id,
			name: s.name
		})),
		preSelectedProduct
	};
};

export const actions: Actions = {
	import: async ({ request }) => {
		const formData = await request.formData();

		const productId = parseInt(formData.get('productId') as string, 10);
		const batchNumber = formData.get('batchNumber') as string;
		const importType = formData.get('importType') as 'box' | 'primary_pack' | 'unit';
		const quantityInput = parseInt(formData.get('quantity') as string, 10);
		
		// Packaging info from product
		const unitsPerPrimaryPack = parseInt(formData.get('unitsPerPrimaryPack') as string, 10) || 1;
		const primaryPacksPerBox = parseInt(formData.get('primaryPacksPerBox') as string, 10) || 1;
		
		const expiryDate = formData.get('expiryDate') as string;
		const manufactureDate = formData.get('manufactureDate') as string || null;
		const purchasePrice = parseFloat(formData.get('purchasePrice') as string) || null;
		const supplierIdRaw = parseInt(formData.get('supplierId') as string, 10);
		const supplierId = supplierIdRaw && supplierIdRaw > 0 ? supplierIdRaw : null;

		// Validation
		if (!productId) {
			return fail(400, { error: 'Please select a product' });
		}
		if (!batchNumber || batchNumber.trim() === '') {
			return fail(400, { error: 'Batch number is required' });
		}
		if (!quantityInput || quantityInput <= 0) {
			return fail(400, { error: 'Quantity must be greater than 0' });
		}
		if (!expiryDate) {
			return fail(400, { error: 'Expiry date is required' });
		}

		// Calculate total base units using the helper function
		const totalUnits = calculateBaseUnits(quantityInput, importType, {
			unitsPerPrimaryPack,
			primaryPacksPerBox
		});

		try {
			// Calculate price per base unit if purchase price is provided
			const purchasePricePerBase = purchasePrice != null ? purchasePrice / totalUnits * quantityInput : null;
			const unitsPerBox = unitsPerPrimaryPack * primaryPacksPerBox;
			
			const batch = await createStockBatch(sql, {
				productId,
				batchNumber: batchNumber.trim(),
				quantity: totalUnits,
				initialQuantity: totalUnits,
				expiryDate: new Date(expiryDate),
				manufactureDate: manufactureDate ? new Date(manufactureDate) : null,
				purchasePrice,
				supplierId,
				purchaseOrderId: null,
				receivedAt: new Date(),
				// New StockBatch fields
				receivedQuantity: quantityInput,
				receivedUnit: importType,
				purchasePricePerReceivedUnit: purchasePrice,
				purchasePricePerBase: purchasePricePerBase,
				purchasePricePerPrimary: purchasePricePerBase != null ? purchasePricePerBase * unitsPerPrimaryPack : null,
				purchasePricePerBox: purchasePricePerBase != null ? purchasePricePerBase * unitsPerBox : null,
				sellingPricePerBase: null,
				sellingPricePerPrimary: null,
				sellingPricePerBox: null
			});

			// Redirect to inventory page with success
			redirect(303, `/pharmacy/inventory?imported=${batch.id}`);
		} catch (error) {
			if (error && typeof error === 'object' && 'status' in error) {
				// This is the redirect, re-throw it
				throw error;
			}
			console.error('Error creating stock batch:', error);
			return fail(500, { error: 'Failed to import stock. Please try again.' });
		}
	}
};
