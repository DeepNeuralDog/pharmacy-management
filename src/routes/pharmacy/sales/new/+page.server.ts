import { neon } from '@neondatabase/serverless';
import { fail, redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { DATABASE_URL, MODELS, type Model } from '$lib/server/config';
import { 
	getProducts, createProduct, createSale, addSaleItem, completeSale, calculateBaseUnits,
	getSuggestedBaseUnit, getSuggestedPrimaryPack, getDefaultUnitsPerPrimaryPack, getDefaultPricingUnit
} from '$lib/server/pharmacy';
import { getAppSettings } from '$lib/server/db';
import { extractPrescription } from '$lib/server/ai';
import { matchAllMedications, type ExtractedMedication } from '$lib/server/strengthMatcher';
import type { PageServerLoad, Actions } from './$types';
import type { R2Bucket } from '@cloudflare/workers-types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ url }) => {
	const search = url.searchParams.get('search') || undefined;

	const [{ products }, settings] = await Promise.all([
		getProducts(sql, { search, status: 'active', limit: search ? 20 : 0 }),
		getAppSettings()
	]);

	return {
		products: search ? products.map(p => ({
			...p,
			// Include packaging info for POS unit selection
			baseUnit: p.baseUnit,
			primaryPackName: p.primaryPackName,
			unitsPerPrimaryPack: p.unitsPerPrimaryPack,
			primaryPacksPerBox: p.primaryPacksPerBox,
			unitsPerBox: p.unitsPerBox,
			pricingUnit: p.pricingUnit
		})) : [],
		settings,
		// Available AI models for prescription extraction
		models: MODELS as unknown as string[],
		defaultModel: settings.defaultModel || MODELS[0]
	};
};

export const actions: Actions = {
	search: async ({ request }) => {
		const formData = await request.formData();
		const search = formData.get('search') as string;

		if (!search || search.length < 2) {
			return { products: [] };
		}

		const { products } = await getProducts(sql, { search, status: 'active', limit: 20 });
		return { 
			products: products.map(p => ({
				...p,
				baseUnit: p.baseUnit,
				primaryPackName: p.primaryPackName,
				unitsPerPrimaryPack: p.unitsPerPrimaryPack,
				primaryPacksPerBox: p.primaryPacksPerBox,
				unitsPerBox: p.unitsPerBox,
				pricingUnit: p.pricingUnit
			}))
		};
	},

	extractPrescription: async ({ request }) => {
		const formData = await request.formData();
		const file = formData.get('prescription') as File;
		const requestedModel = formData.get('model') as string;

		// Validate and select model
		const model: Model = MODELS.includes(requestedModel as Model) 
			? (requestedModel as Model) 
			: MODELS[0];

		if (!file || file.size === 0) {
			return fail(400, { error: 'No file uploaded' });
		}

		// Validate file type
		const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
		if (!validTypes.includes(file.type)) {
			return fail(400, { error: 'Invalid file type. Please upload an image or PDF.' });
		}

		// Validate file size (max 10MB)
		if (file.size > 10 * 1024 * 1024) {
			return fail(400, { error: 'File too large. Maximum size is 10MB.' });
		}

		try {
			// 1. Extract prescription using AI
			const fileData = new Uint8Array(await file.arrayBuffer());
			const result = await extractPrescription({
				fileData,
				mimeType: file.type,
				model,
				providerEnv: {
					GEMINI_API_KEY: env.GEMINI_API_KEY,
					AI_TIMEOUT_MS: env.AI_TIMEOUT_MS
				}
			});

			if (result.status !== 'completed') {
				return fail(500, { error: 'Extraction failed. Please try again.' });
			}

			// 2. Get all active products from pharmacy inventory for matching
			const { products } = await getProducts(sql, {
				status: 'active',
				limit: 5000 // Get all products for matching
			});
			console.log(`[Extraction] Found ${products.length} products for matching`);

			// 3. Match extracted medications against products
			const medications = (result.data.medications as ExtractedMedication[]) || [];
			const matchedMedications = matchAllMedications(medications, products);
			console.log(`[Extraction] Matched ${matchedMedications.length} medications`);

			return {
				success: true,
				prescription: result.data,
				matchedMedications,
				products: products.map(p => ({
					id: p.id,
					brandName: p.brandName,
					genericName: p.genericName,
					strength: p.strength,
					dosageForm: p.dosageForm,
					sellingPrice: p.sellingPrice,
					currentStock: p.currentStock,
					reorderLevel: p.reorderLevel,
					baseUnit: p.baseUnit,
					primaryPackName: p.primaryPackName,
					unitsPerPrimaryPack: p.unitsPerPrimaryPack,
					primaryPacksPerBox: p.primaryPacksPerBox,
					unitsPerBox: p.unitsPerBox,
					pricingUnit: p.pricingUnit
				}))
			};
		} catch (error) {
			console.error('Prescription extraction error:', error);
			return fail(500, { error: 'Failed to process prescription. Please try again.' });
		}
	},

	complete: async ({ request }) => {
		const formData = await request.formData();
		const cartJson = formData.get('cart') as string;
		const customerName = formData.get('customerName') as string;
		const customerPhone = formData.get('customerPhone') as string;
		const paymentMethod = formData.get('paymentMethod') as 'cash' | 'card' | 'mobile' | 'credit';
		const amountPaid = parseFloat(formData.get('amountPaid') as string) || 0;
		const discount = parseFloat(formData.get('discount') as string) || 0;

		// Cart items now include sellUnit and packaging info for base unit conversion
		type CartItem = {
			productId: number;
			quantity: number;
			unitPrice: number;
			sellUnit: 'box' | 'primary_pack' | 'unit';
			unitsPerPrimaryPack: number;
			primaryPacksPerBox: number;
		};

		let cart: CartItem[];
		try {
			cart = JSON.parse(cartJson);
		} catch {
			return fail(400, { error: 'Invalid cart data' });
		}

		if (cart.length === 0) {
			return fail(400, { error: 'Cart is empty' });
		}

		try {
			// Create sale
			const sale = await createSale(sql, {
				customerName: customerName || undefined,
				customerPhone: customerPhone || undefined,
				status: 'pending'
			});

			// Add items - track both sold quantity and base units
			for (const item of cart) {
				const baseUnits = calculateBaseUnits(item.quantity, item.sellUnit, {
					unitsPerPrimaryPack: item.unitsPerPrimaryPack,
					primaryPacksPerBox: item.primaryPacksPerBox
				});
				
				// Map sellUnit to database sale_unit
				const saleUnit = item.sellUnit === 'unit' ? 'unit' : 
				                 item.sellUnit === 'primary_pack' ? 'primary_pack' : 'box';
				
				await addSaleItem(sql, sale.id, {
					productId: item.productId,
					quantity: item.quantity,         // Quantity in sold unit (e.g., 2 strips)
					saleUnit: saleUnit,              // What unit was sold
					quantityBaseUnits: baseUnits,    // For inventory deduction (e.g., 20 tablets)
					unitPrice: item.unitPrice,       // Price per sold unit
					discount: 0
				});
			}

			// Complete sale
			await completeSale(sql, sale.id, paymentMethod, amountPaid, null);

			redirect(303, `/pharmacy/sales/${sale.id}`);
		} catch (error) {
			if (error && typeof error === 'object' && 'status' in error) {
				throw error;
			}
			console.error('Error completing sale:', error);
			return fail(500, { error: 'Failed to complete sale' });
		}
	},

	// Load all products for autocomplete
	loadProducts: async () => {
		try {
			const { products } = await getProducts(sql, {
				status: 'active',
				limit: 5000
			});
			return {
				products: products.map(p => ({
					id: p.id,
					brandName: p.brandName,
					genericName: p.genericName,
					strength: p.strength,
					dosageForm: p.dosageForm,
					sellingPrice: p.sellingPrice,
					currentStock: p.currentStock,
					baseUnit: p.baseUnit,
					primaryPackName: p.primaryPackName,
					unitsPerPrimaryPack: p.unitsPerPrimaryPack,
					primaryPacksPerBox: p.primaryPacksPerBox,
					unitsPerBox: p.unitsPerBox
				}))
			};
		} catch (error) {
			console.error('Error loading products:', error);
			return fail(500, { error: 'Failed to load products' });
		}
	},

	// Quick add product from prescription
	quickAddProduct: async ({ request }) => {
		const formData = await request.formData();
		const brandName = formData.get('brandName') as string;
		const genericName = formData.get('genericName') as string;
		const strength = formData.get('strength') as string;
		const dosageForm = formData.get('dosageForm') as string;
		const baseUnit = formData.get('baseUnit') as string;
		const primaryPackName = formData.get('primaryPackName') as string;
		const unitsPerPrimaryPack = parseInt(formData.get('unitsPerPrimaryPack') as string) || 1;
		const primaryPacksPerBox = parseInt(formData.get('primaryPacksPerBox') as string) || 1;
		const purchasePrice = parseFloat(formData.get('purchasePrice') as string) || 0;
		const sellingPrice = parseFloat(formData.get('sellingPrice') as string) || 0;
		const manufacturer = formData.get('manufacturer') as string;
		const category = formData.get('category') as string;

		if (!brandName?.trim()) {
			return fail(400, { error: 'Medicine name is required' });
		}

		try {
			const finalBaseUnit = baseUnit || getSuggestedBaseUnit(dosageForm) || 'piece';
			const pricingUnit = getDefaultPricingUnit(finalBaseUnit);

			const product = await createProduct(sql, {
				barcode: null,
				sku: null,
				brandName: brandName.trim(),
				genericName: genericName?.trim() || null,
				dosageForm: dosageForm || null,
				strength: strength || null,
				baseUnit: finalBaseUnit,
				primaryPackName: primaryPackName || null,
				unitsPerPrimaryPack,
				primaryPacksPerBox,
				manufacturer: manufacturer?.trim() || null,
				category: category?.trim() || null,
				pricingUnit,
				purchasePrice,
				sellingPrice,
				reorderLevel: 10,
				storageLocation: null,
				requiresPrescription: false,
				status: 'active',
				imageUrl: null,
				notes: 'Added from prescription',
				createdBy: null
			});

			return {
				success: true,
				product: {
					id: product.id,
					brandName: product.brandName,
					genericName: product.genericName,
					strength: product.strength,
					dosageForm: product.dosageForm,
					sellingPrice: product.sellingPrice,
					currentStock: product.currentStock || 0,
					reorderLevel: product.reorderLevel,
					baseUnit: product.baseUnit,
					primaryPackName: product.primaryPackName,
					unitsPerPrimaryPack: product.unitsPerPrimaryPack,
					primaryPacksPerBox: product.primaryPacksPerBox,
					unitsPerBox: product.unitsPerBox,
					pricingUnit: product.pricingUnit
				}
			};
		} catch (error) {
			console.error('Error creating product:', error);
			return fail(500, { error: 'Failed to create product' });
		}
	},

	// Save corrections to finetuning table
	saveCorrection: async ({ request, platform }) => {
		const formData = await request.formData();
		const correctedDataJson = formData.get('correctedData') as string;
		const imageBase64 = formData.get('imageBase64') as string;
		const imageMimeType = formData.get('imageMimeType') as string || 'image/jpeg';

		if (!correctedDataJson) {
			return fail(400, { error: 'Corrected data is required' });
		}

		let correctedData: Record<string, unknown>;
		try {
			correctedData = JSON.parse(correctedDataJson);
		} catch {
			return fail(400, { error: 'Invalid JSON data' });
		}

		try {
			let imageUrl: string | null = null;

			// Upload image to R2 if available
			if (imageBase64 && platform?.env?.PRESCRIPTION_BUCKET) {
				const bucket = platform.env.PRESCRIPTION_BUCKET as R2Bucket;
				const timestamp = Date.now();
				const key = `corrections/${timestamp}-${Math.random().toString(36).slice(2, 8)}.${imageMimeType.split('/')[1] || 'jpg'}`;
				
				// Convert base64 to binary
				const base64Data = imageBase64.replace(/^data:[^;]+;base64,/, '');
				const binaryData = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
				
				await bucket.put(key, binaryData, {
					httpMetadata: { contentType: imageMimeType }
				});
				
				imageUrl = key;
			}

			// Save to finetuning_corrections table
			const [row] = await sql`
				INSERT INTO finetuning_corrections (
					prescription_id, version_id, corrected_data, image_url, image_mime_type, editor_key
				)
				VALUES (
					${null}, ${null}, ${JSON.stringify(correctedData)},
					${imageUrl}, ${imageMimeType}, ${'pharmacy-sales'}
				)
				RETURNING id, created_at
			` as Record<string, unknown>[];

			return {
				success: true,
				correctionId: row?.id,
				message: 'Correction saved for fine-tuning'
			};
		} catch (error) {
			console.error('Error saving correction:', error);
			return fail(500, { error: 'Failed to save correction' });
		}
	}
};
