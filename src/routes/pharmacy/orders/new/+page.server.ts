import { neon } from '@neondatabase/serverless';
import { fail, redirect } from '@sveltejs/kit';
import { DATABASE_URL } from '$lib/server/config';
import { 
	getProducts, 
	getSuppliers, 
	createPurchaseOrder, 
	addPurchaseOrderItem, 
	updatePurchaseOrderStatus,
	createProduct,
	getDefaultPricingUnit,
	getSuggestedBaseUnit
} from '$lib/server/pharmacy';
import { getAppSettings } from '$lib/server/db';
import type { PageServerLoad, Actions } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ url }) => {
	const productId = url.searchParams.get('product') ? parseInt(url.searchParams.get('product')!, 10) : undefined;

	const [{ products }, suppliers, settings] = await Promise.all([
		getProducts(sql, { status: 'active', limit: 100 }),
		getSuppliers(sql, 'active'),
		getAppSettings()
	]);

	// Pre-select product if provided
	const preselectedProduct = productId ? products.find(p => p.id === productId) : undefined;

	return {
		products,
		suppliers,
		settings,
		preselectedProduct
	};
};

type OrderItem = {
	brandName: string;
	genericName: string | null;
	strength: string | null;
	dosageForm: string | null;
	company: string | null;
	quantity: number;
	orderUnit: 'unit' | 'strip' | 'box';
	unitPrice: number;
	notes?: string;
};

export const actions: Actions = {
	create: async ({ request }) => {
		const formData = await request.formData();
		const supplierId = parseInt(formData.get('supplierId') as string, 10);
		const notes = formData.get('notes') as string;
		const expectedDate = formData.get('expectedDate') as string;
		const itemsJson = formData.get('items') as string;
		const submitOrder = formData.get('submitOrder') === 'true';

		if (!supplierId) {
			return fail(400, { error: 'Please select a supplier' });
		}

		let items: OrderItem[];
		try {
			items = JSON.parse(itemsJson);
		} catch {
			return fail(400, { error: 'Invalid items data' });
		}

		if (items.length === 0) {
			return fail(400, { error: 'Please add at least one item to the order' });
		}

		try {
			// Create order
			const order = await createPurchaseOrder(sql, {
				supplierId,
				notes: notes || undefined,
				expectedDate: expectedDate ? new Date(expectedDate) : undefined
			});

			// Process each item
			for (const item of items) {
				// Find or create the product
				let productId: number;
				
				// Search for existing product by brand name and strength
				const { products: existingProducts } = await getProducts(sql, {
					search: item.brandName,
					status: 'active',
					limit: 50
				});
				
				// Try to find an exact match
				const exactMatch = existingProducts.find(p => 
					p.brandName.toLowerCase() === item.brandName.toLowerCase() &&
					(p.strength || null) === (item.strength || null)
				);

				if (exactMatch) {
					productId = exactMatch.id;
				} else {
					// Create new product
					const baseUnit = getSuggestedBaseUnit(item.dosageForm || '') || 'piece';
					const pricingUnit = getDefaultPricingUnit(baseUnit);
					
					const newProduct = await createProduct(sql, {
						barcode: null,
						sku: null,
						brandName: item.brandName,
						genericName: item.genericName || null,
						dosageForm: item.dosageForm || null,
						strength: item.strength || null,
						baseUnit,
						primaryPackName: baseUnit === 'tablet' || baseUnit === 'capsule' ? 'strip' : null,
						unitsPerPrimaryPack: 10, // Default
						primaryPacksPerBox: 10, // Default
						manufacturer: item.company || null,
						category: null,
						pricingUnit,
						purchasePrice: item.unitPrice, // Use order price as initial purchase price
						sellingPrice: item.unitPrice * 1.2, // 20% markup as default
						reorderLevel: 10,
						storageLocation: null,
						requiresPrescription: false,
						status: 'active',
						imageUrl: null,
						notes: 'Created from purchase order',
						createdBy: null
					});
					productId = newProduct.id;
				}

				// Add item to order with unit tracking
				// Map 'strip' to 'primary_pack' for database consistency
				const orderUnit = item.orderUnit === 'strip' ? 'primary_pack' : (item.orderUnit || 'box');
				await addPurchaseOrderItem(sql, order.id, {
					productId,
					quantityOrdered: item.quantity,
					unitPrice: item.unitPrice,
					orderUnit: orderUnit as 'unit' | 'primary_pack' | 'box',
					priceUnit: orderUnit as 'unit' | 'primary_pack' | 'box',
					notes: item.notes || undefined
				});
			}

			// Submit order if requested
			if (submitOrder) {
				await updatePurchaseOrderStatus(sql, order.id, 'ordered');
			}

			redirect(303, `/pharmacy/orders/${order.id}`);
		} catch (error) {
			if (error && typeof error === 'object' && 'status' in error) {
				throw error; // Re-throw redirect
			}
			console.error('Error creating order:', error);
			return fail(500, { error: 'Failed to create order' });
		}
	}
};
