<script lang="ts">
	import { enhance, deserialize } from '$app/forms';
	import { formatCurrency } from '$lib/currency';
	import MedicineAutocomplete from '$lib/MedicineAutocomplete.svelte';

	interface Product {
		id: number;
		brandName: string;
		genericName: string | null;
		strength: string | null;
		dosageForm: string | null;
		sellingPrice: number;
		currentStock: number;
		reorderLevel: number;
		baseUnit: string;
		primaryPackName: string | null;
		unitsPerPrimaryPack: number;
		primaryPacksPerBox: number;
		unitsPerBox: number;
		pricingUnit: 'base' | 'primary_pack'; // What the sellingPrice refers to
	}

	// Match status for medication
	// 'in_stock' = In products with stock available
	// 'out_of_stock' = In products but no stock
	// 'json_only' = Found in medicines JSON but not in inventory products
	// 'not_found' = Not found in medicines JSON (needs manual correction)
	type MatchStatus = 'in_stock' | 'out_of_stock' | 'json_only' | 'not_found';

	// Data from static medicines JSON
	interface JsonMatchData {
		brand_name: string;
		dosage_form: string | null;
		strength: string | null;
		generic_name: string | null;
		company: string | null;
	}

	interface MedicationMatch {
		doseType: string | null;
		name: string | null;
		strength: number | null;
		strengthUnit: string | null;
		dosage: string | null;
		frequency: string | null;
		duration: number | null;
		route: string | null;
		quantity: number | null;
		instructions: string | null;
		confidence: number | null;
		// New match tracking
		matchStatus: MatchStatus;
		jsonMatchData: JsonMatchData | null; // Data from static medicines JSON
		matchedProduct: Product | null; // Product from inventory (if exists)
		computedQuantity: number;
		// Legacy field for backward compatibility
		matchType: 'exact' | 'name_only' | 'none';
	}

	interface ExtractedPrescription {
		patient: { name: string | null; age: string | null; sex: string | null; identifier: string | null } | null;
		prescriptionDate: string | null;
		prescriber: string | null;
		diagnosis: string | null;
		medications: any[];
		instructions: string[];
		otherFindings: string[];
		uncertainFields: string[];
	}

	let { data, form } = $props<{
		data: {
			products: Product[];
			settings: { currencyCode: string; usdToCurrencyRate: number };
			models: string[];
			defaultModel: string;
		};
		form: { products?: Product[]; error?: string; success?: boolean; prescription?: ExtractedPrescription; matchedMedications?: MedicationMatch[] } | null;
	}>();

	type SellUnit = 'box' | 'primary_pack' | 'unit';

	type CartItem = {
		productId: number;
		brandName: string;
		strength?: string;
		quantity: number;
		sellUnit: SellUnit;
		unitPrice: number;
		maxStock: number;
		baseUnit: string;
		primaryPackName: string | null;
		unitsPerPrimaryPack: number;
		primaryPacksPerBox: number;
		unitsPerBox: number;
	};

	let searchQuery = $state('');
	let searchResults = $state<Product[]>(data.products || []);
	let cart = $state<CartItem[]>([]);
	let customerName = $state('');
	let customerPhone = $state('');
	let paymentMethod = $state<'cash' | 'card' | 'mobile' | 'credit'>('cash');
	let amountPaid = $state(0);
	let discount = $state(0);
	let isSearching = $state(false);
	let isCompleting = $state(false);

	// Prescription extraction state
	let isExtracting = $state(false);
	let extractedData = $state<ExtractedPrescription | null>(null);
	let matchedMedications = $state<MedicationMatch[]>([]);
	let medicationSelected = $state<boolean[]>([]);
	let extractionError = $state<string | null>(null);
	let selectedModel = $state(data.defaultModel || data.models[0] || 'gemini-2.5-flash');
	let prescriptionImageUrl = $state<string | null>(null); // Base64 data URL of uploaded image
	let showLightbox = $state(false);
	let isSavingCorrection = $state(false);
	let correctionSaved = $state(false);

	// Has selected medications that are in stock (can be added to cart)
	let hasSelectedMeds = $derived(medicationSelected.some((s, i) => 
		s && matchedMedications[i]?.matchStatus === 'in_stock'
	));

	// Calculate base units for a cart item
	function getBaseUnits(item: CartItem): number {
		switch (item.sellUnit) {
			case 'box':
				return item.quantity * item.unitsPerBox;
			case 'primary_pack':
				return item.quantity * item.unitsPerPrimaryPack;
			case 'unit':
			default:
				return item.quantity;
		}
	}

	// Calculate max quantity for a sell unit based on current stock
	function getMaxQuantity(item: CartItem): number {
		const stock = item.maxStock;
		switch (item.sellUnit) {
			case 'box':
				return Math.floor(stock / item.unitsPerBox);
			case 'primary_pack':
				return Math.floor(stock / item.unitsPerPrimaryPack);
			case 'unit':
			default:
				return stock;
		}
	}

	// Get price for a sell unit
	function getUnitPrice(product: Product, sellUnit: SellUnit): number {
		// First, get the price per base unit (accounting for pricingUnit)
		let pricePerBaseUnit: number;
		if (product.pricingUnit === 'primary_pack' && product.unitsPerPrimaryPack > 1) {
			// sellingPrice is per strip/pack, divide to get per tablet
			pricePerBaseUnit = product.sellingPrice / product.unitsPerPrimaryPack;
		} else {
			// sellingPrice is already per base unit
			pricePerBaseUnit = product.sellingPrice;
		}
		
		// Now calculate for the requested sell unit
		switch (sellUnit) {
			case 'box':
				return pricePerBaseUnit * product.unitsPerBox;
			case 'primary_pack':
				return pricePerBaseUnit * product.unitsPerPrimaryPack;
			case 'unit':
			default:
				return pricePerBaseUnit;
		}
	}

	// Get sell unit label
	function getSellUnitLabel(item: CartItem): string {
		switch (item.sellUnit) {
			case 'box': return 'box';
			case 'primary_pack': return item.primaryPackName || 'pack';
			case 'unit': return item.baseUnit;
		}
	}

	// Computed values
	let subtotal = $derived(cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
	let total = $derived(subtotal - discount);
	let change = $derived(amountPaid - total);

	$effect(() => {
		if (form?.products) {
			searchResults = form.products;
		}
	});

	async function searchProducts() {
		if (searchQuery.length < 2) {
			searchResults = [];
			return;
		}

		isSearching = true;
		const formData = new FormData();
		formData.append('search', searchQuery);

		try {
			const response = await fetch('?/search', {
				method: 'POST',
				body: formData
			});
			const result = await response.json();
			if (result.data?.products) {
				searchResults = result.data.products;
			}
		} catch (error) {
			console.error('Search error:', error);
		} finally {
			isSearching = false;
		}
	}

	function addToCart(product: Product, sellUnit: SellUnit = 'unit') {
		const existing = cart.find(item => item.productId === product.id && item.sellUnit === sellUnit);
		if (existing) {
			const maxQty = getMaxQuantity(existing);
			if (existing.quantity < maxQty) {
				existing.quantity++;
				cart = [...cart];
			}
		} else {
			const unitPrice = getUnitPrice(product, sellUnit);
			const newItem: CartItem = {
				productId: product.id,
				brandName: product.brandName,
				strength: product.strength || undefined,
				quantity: 1,
				sellUnit,
				unitPrice,
				maxStock: product.currentStock || 0,
				baseUnit: product.baseUnit,
				primaryPackName: product.primaryPackName,
				unitsPerPrimaryPack: product.unitsPerPrimaryPack,
				primaryPacksPerBox: product.primaryPacksPerBox,
				unitsPerBox: product.unitsPerBox
			};
			cart = [...cart, newItem];
		}
		searchQuery = '';
		searchResults = [];
	}

	function updateQuantity(productId: number, sellUnit: SellUnit, delta: number) {
		const item = cart.find(i => i.productId === productId && i.sellUnit === sellUnit);
		if (item) {
			const newQty = item.quantity + delta;
			const maxQty = getMaxQuantity(item);
			if (newQty <= 0) {
				cart = cart.filter(i => !(i.productId === productId && i.sellUnit === sellUnit));
			} else if (newQty <= maxQty) {
				item.quantity = newQty;
				cart = [...cart];
			}
		}
	}

	function changeSellUnit(productId: number, currentSellUnit: SellUnit, newSellUnit: SellUnit) {
		const item = cart.find(i => i.productId === productId && i.sellUnit === currentSellUnit);
		if (item && currentSellUnit !== newSellUnit) {
			// Find the product to get correct pricing
			const product: Product = {
				id: item.productId,
				brandName: item.brandName,
				genericName: null,
				strength: item.strength || null,
				dosageForm: null,
				sellingPrice: 0, // Will be recalculated
				currentStock: item.maxStock,
				reorderLevel: 0,
				baseUnit: item.baseUnit,
				primaryPackName: item.primaryPackName,
				unitsPerPrimaryPack: item.unitsPerPrimaryPack,
				primaryPacksPerBox: item.primaryPacksPerBox,
				unitsPerBox: item.unitsPerBox,
				pricingUnit: 'base' // Already working with base unit prices in cart
			};
			
			// Get base price from current unit price
			let basePrice: number;
			switch (currentSellUnit) {
				case 'box':
					basePrice = item.unitPrice / item.unitsPerBox;
					break;
				case 'primary_pack':
					basePrice = item.unitPrice / item.unitsPerPrimaryPack;
					break;
				default:
					basePrice = item.unitPrice;
			}
			product.sellingPrice = basePrice;
			
			// Update the item
			item.sellUnit = newSellUnit;
			item.unitPrice = getUnitPrice(product, newSellUnit);
			item.quantity = 1; // Reset quantity when changing unit
			cart = [...cart];
		}
	}

	function removeFromCart(productId: number, sellUnit: SellUnit) {
		cart = cart.filter(i => !(i.productId === productId && i.sellUnit === sellUnit));
	}

	function clearCart() {
		cart = [];
		customerName = '';
		customerPhone = '';
		discount = 0;
		amountPaid = 0;
	}

	let searchTimeout: ReturnType<typeof setTimeout>;
	function handleSearchInput() {
		clearTimeout(searchTimeout);
		searchTimeout = setTimeout(searchProducts, 300);
	}

	// Prepare cart data for submission
	let cartJson = $derived(JSON.stringify(cart.map(i => ({
		productId: i.productId,
		quantity: i.quantity,
		unitPrice: i.unitPrice,
		sellUnit: i.sellUnit,
		unitsPerPrimaryPack: i.unitsPerPrimaryPack,
		primaryPacksPerBox: i.primaryPacksPerBox
	}))));

	// ============================================================================
	// PRESCRIPTION UPLOAD HANDLERS
	// ============================================================================

	/**
	 * Check a medicine name against static JSON database via API.
	 * Returns the matched data ONLY for EXACT matches.
	 * Fuzzy matches (like "nopa" -> "napa") should NOT auto-match.
	 * User must manually select from autocomplete for corrections.
	 */
	async function checkMedicineInJson(name: string): Promise<JsonMatchData | null> {
		if (!name || name.length < 2) return null;
		
		try {
			const res = await fetch(`/api/medicines/search?q=${encodeURIComponent(name)}&limit=5`);
			if (!res.ok) return null;
			
			const results = await res.json();
			if (results.length === 0) return null;
			
			// Only accept EXACT case-insensitive match
			// Fuzzy matches like "nopa" -> "napa" should NOT auto-match
			const nameLower = name.toLowerCase().trim();
			const exactMatch = results.find((r: any) => 
				r.brand_name.toLowerCase() === nameLower
			);
			
			if (exactMatch) {
				return {
					brand_name: exactMatch.brand_name,
					dosage_form: exactMatch.dosage_form,
					strength: exactMatch.strength,
					generic_name: exactMatch.generic_name,
					company: exactMatch.company
				};
			}
			
			// NO fuzzy auto-match - user must correct via autocomplete
			return null;
		} catch (error) {
			console.error('[checkMedicineInJson] Error:', error);
			return null;
		}
	}

	/**
	 * Determine match status based on JSON match and product match.
	 */
	function determineMatchStatus(
		jsonMatch: JsonMatchData | null,
		productMatch: Product | null
	): MatchStatus {
		if (productMatch) {
			// Found in inventory
			return productMatch.currentStock > 0 ? 'in_stock' : 'out_of_stock';
		}
		if (jsonMatch) {
			// Found in JSON but not in inventory
			return 'json_only';
		}
		// Not found anywhere
		return 'not_found';
	}

	/**
	 * Process medications from server and check each against medicines JSON.
	 * This determines the full matchStatus for each medication.
	 */
	async function processMedicationsWithJsonCheck(
		rawMedications: MedicationMatch[]
	): Promise<MedicationMatch[]> {
		const processed: MedicationMatch[] = [];
		
		for (const med of rawMedications) {
			// Check against medicines JSON
			const jsonMatch = await checkMedicineInJson(med.name || '');
			
			// Find product match in inventory
			let productMatch: Product | null = med.matchedProduct;
			
			// If we got a better name from JSON and didn't have a product match, try again
			if (jsonMatch && !productMatch) {
				const query = jsonMatch.brand_name.toLowerCase();
				productMatch = allProducts.find(p => 
					p.brandName.toLowerCase() === query
				) || null;
			}
			
			// Determine status
			const matchStatus = determineMatchStatus(jsonMatch, productMatch);
			
			// Map to legacy matchType for backward compatibility
			let matchType: 'exact' | 'name_only' | 'none';
			if (matchStatus === 'in_stock' || matchStatus === 'out_of_stock') {
				matchType = 'exact';
			} else if (matchStatus === 'json_only') {
				matchType = 'name_only'; // Shows as yellow/partial
			} else {
				matchType = 'none';
			}
			
			processed.push({
				...med,
				matchStatus,
				jsonMatchData: jsonMatch,
				matchedProduct: productMatch,
				matchType
			});
		}
		
		return processed;
	}

	async function handlePrescriptionUpload(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;

		isExtracting = true;
		extractionError = null;

		// Create preview URL for the uploaded image
		const reader = new FileReader();
		reader.onload = (e) => {
			prescriptionImageUrl = e.target?.result as string;
		};
		reader.readAsDataURL(file);

		const formData = new FormData();
		formData.append('prescription', file);
		formData.append('model', selectedModel);

		try {
			const response = await fetch('?/extractPrescription', {
				method: 'POST',
				body: formData
			});
			
			// Use SvelteKit's deserialize to properly parse form action response
			const text = await response.text();
			const result = deserialize(text);
			console.log('[Prescription] Deserialized result:', result);

			if (result.type === 'failure') {
				// Explicit failure from fail()
				const errorData = result.data as { error?: string } | undefined;
				extractionError = errorData?.error || 'Extraction failed. Please try again.';
			} else if (result.type === 'success') {
				// Success response - data contains our returned object
				const respData = result.data as { 
					success?: boolean; 
					prescription?: ExtractedPrescription;
					matchedMedications?: MedicationMatch[];
					products?: Product[];
					error?: string;
				} | undefined;

				if (respData?.success) {
					extractedData = respData.prescription || null;
					
					// Store products for inventory matching
					if (respData.products && respData.products.length > 0) {
						allProducts = respData.products;
						console.log('[Prescription] Loaded', allProducts.length, 'products for matching');
					} else {
						console.warn('[Prescription] No products returned from extraction');
					}

					// Process medications and check against medicines JSON
					const rawMedications = respData.matchedMedications || [];
					matchedMedications = await processMedicationsWithJsonCheck(rawMedications);
					
					// Auto-select medications that are either in stock or in JSON
					medicationSelected = matchedMedications.map((m: MedicationMatch) => 
						m.matchStatus === 'in_stock' || m.matchStatus === 'out_of_stock' || m.matchStatus === 'json_only'
					);

					// Auto-fill customer name
					if (extractedData?.patient?.name) {
						customerName = extractedData.patient.name;
					}
				} else if (respData?.error) {
					extractionError = respData.error;
				} else {
					extractionError = 'Extraction completed but no data returned.';
				}
			} else if (result.type === 'error') {
				extractionError = result.error?.message || 'Server error. Please try again.';
			} else {
				console.error('[Prescription] Unexpected result type:', result);
				extractionError = 'Unexpected response. Please try again.';
			}
		} catch (error) {
			console.error('Extraction error:', error);
			extractionError = 'Network error. Please try again.';
		} finally {
			isExtracting = false;
			input.value = ''; // Reset file input
		}
	}

	function clearExtraction() {
		extractedData = null;
		matchedMedications = [];
		medicationSelected = [];
		extractionError = null;
		prescriptionImageUrl = null;
	}

	function addToCartWithQuantity(product: Product, sellUnit: SellUnit, qty: number) {
		const existing = cart.find(item => item.productId === product.id && item.sellUnit === sellUnit);
		if (existing) {
			const maxQty = getMaxQuantity(existing);
			existing.quantity = Math.min(existing.quantity + qty, maxQty);
			cart = [...cart];
		} else {
			const unitPrice = getUnitPrice(product, sellUnit);
			const newItem: CartItem = {
				productId: product.id,
				brandName: product.brandName,
				strength: product.strength || undefined,
				quantity: qty,
				sellUnit,
				unitPrice,
				maxStock: product.currentStock || 0,
				baseUnit: product.baseUnit,
				primaryPackName: product.primaryPackName,
				unitsPerPrimaryPack: product.unitsPerPrimaryPack,
				primaryPacksPerBox: product.primaryPacksPerBox,
				unitsPerBox: product.unitsPerBox
			};
			cart = [...cart, newItem];
		}
	}

	function addSelectedToCart() {
		let addedCount = 0;
		for (let i = 0; i < matchedMedications.length; i++) {
			if (!medicationSelected[i]) continue;

			const med = matchedMedications[i];
			// Only add items that are in stock
			if (med.matchStatus !== 'in_stock' || !med.matchedProduct) continue;

			const qty = med.computedQuantity || 1;
			const product = med.matchedProduct as Product;

			// Add to cart as individual units
			addToCartWithQuantity(product, 'unit', qty);
			addedCount++;
			
			// Uncheck after adding to cart (but keep visible)
			medicationSelected[i] = false;
		}
		
		// Update the selection array
		medicationSelected = [...medicationSelected];
		
		// Don't clear extraction - keep medications visible
		// User can manually clear with the X button if needed
	}

	function updateMedicationQuantity(index: number, newQty: number) {
		if (matchedMedications[index]) {
			matchedMedications[index].computedQuantity = Math.max(1, newQty);
			matchedMedications = [...matchedMedications];
		}
	}

	// Update item price in cart (for price adjustments during sale)
	function updateItemPrice(productId: number, sellUnit: SellUnit, newPrice: number) {
		const item = cart.find(i => i.productId === productId && i.sellUnit === sellUnit);
		if (item) {
			item.unitPrice = Math.max(0, newPrice);
			cart = [...cart];
		}
	}

	// ============================================================================
	// MEDICINE NAME AUTOCORRECT & QUICK ADD
	// ============================================================================

	// Note: Medicine name autocomplete now uses MedicineAutocomplete component
	// which calls /api/medicines/search (same as home page)
	// Full product form state
	interface ProductForm {
		show: boolean;
		medIndex: number | null;
		brandName: string;
		genericName: string;
		strength: string;
		dosageForm: string;
		baseUnit: string;
		primaryPackName: string;
		unitsPerPrimaryPack: number;
		primaryPacksPerBox: number;
		purchasePrice: number;
		sellingPrice: number;
		manufacturer: string;
		category: string;
	}

	const COUNTABLE_UNITS = ['tablet', 'capsule', 'suppository', 'sachet', 'patch'];
	const DOSE_TYPE_TO_BASE_UNIT: Record<string, string> = {
		tablet: 'tablet',
		capsule: 'capsule',
		syrup: 'bottle',
		injection: 'vial',
		cream: 'tube',
		ointment: 'tube',
		drops: 'bottle',
		inhaler: 'inhaler',
		suppository: 'suppository',
		powder: 'sachet'
	};

	let quickAddModal = $state<ProductForm>({
		show: false,
		medIndex: null,
		brandName: '',
		genericName: '',
		strength: '',
		dosageForm: 'tablet',
		baseUnit: 'tablet',
		primaryPackName: 'strip',
		unitsPerPrimaryPack: 10,
		primaryPacksPerBox: 1,
		purchasePrice: 0,
		sellingPrice: 0,
		manufacturer: '',
		category: ''
	});
	let isAddingProduct = $state(false);

	// Derived: is the current base unit countable?
	let isModalCountable = $derived(COUNTABLE_UNITS.includes(quickAddModal.baseUnit));

	// Products from inventory (for matching medicines to inventory after autocomplete selection)
	let allProducts = $state<Product[]>(data.products || []);

	// ============================================================================
	// INLINE EDITING STATE
	// ============================================================================
	
	// Dosage enum options (from AI schema)
	const DOSAGE_OPTIONS = [
		'1+0+0', '0+1+0', '0+0+1', '1+1+0', '1+0+1', '0+1+1', '1+1+1',
		'2+0+0', '0+2+0', '0+0+2', '2+2+0', '2+0+2', '0+2+2', '2+2+2',
		'1+1+1+1', '2+2+2+2', '0.5+0+0', '0+0.5+0', '0+0+0.5', '0.5+0.5+0', '0.5+0+0.5', '0+0.5+0.5', '0.5+0.5+0.5',
		'1.5+0+0', '0+0+1.5', '1.5+0+1.5', '3+0+0', '0+0+3', '3+0+3', 'as_needed', 'stat', 'other'
	];

	// Update any medication field
	function updateMedicationField(index: number, field: keyof MedicationMatch, value: any) {
		if (!matchedMedications[index]) return;
		(matchedMedications[index] as any)[field] = value;
		
		// Recalculate quantity if dosage or duration changed
		if (field === 'dosage' || field === 'duration') {
			const med = matchedMedications[index];
			const doseType = med.doseType || 'tablet';
			// Only calculate for countable forms
			if (['tablet', 'capsule'].includes(doseType)) {
				const dosage = med.dosage || '1+0+0';
				const duration = med.duration || 1;
				// Parse dosage like "1+0+1" -> sum = 2
				const dosageParts = dosage.split('+').map(p => parseFloat(p) || 0);
				const dailyDose = dosageParts.reduce((a, b) => a + b, 0);
				matchedMedications[index].computedQuantity = Math.ceil(dailyDose * duration);
			}
		}
		
		matchedMedications = [...matchedMedications];
	}

	// ============================================================================
	// MEDICINE AUTOCOMPLETE HANDLERS (using MedicineAutocomplete component)
	// Uses the same API as home page: /api/medicines/search with static JSON + fuse.js
	// ============================================================================

	// Handle medicine name input change (manual typing without selection)
	function handleMedicineNameInput(index: number, value: string) {
		if (!matchedMedications[index]) return;
		
		matchedMedications[index].name = value;
		
		// When manually typing, try to match against inventory products
		if (value.length >= 2) {
			const query = value.toLowerCase();
			const matchedProduct = allProducts.find(p => 
				p.brandName.toLowerCase() === query ||
				(p.genericName && p.genericName.toLowerCase() === query)
			);
			
			if (matchedProduct) {
				matchedMedications[index].matchedProduct = matchedProduct;
				matchedMedications[index].matchType = 'exact';
				medicationSelected[index] = true;
			} else {
				// Check for partial match
				const partialMatch = allProducts.find(p => 
					p.brandName.toLowerCase().includes(query) ||
					(p.genericName && p.genericName.toLowerCase().includes(query))
				);
				if (partialMatch) {
					matchedMedications[index].matchedProduct = partialMatch;
					matchedMedications[index].matchType = 'name_only';
					medicationSelected[index] = true;
				} else {
					matchedMedications[index].matchedProduct = null;
					matchedMedications[index].matchType = 'none';
					medicationSelected[index] = false;
				}
			}
		}
		
		matchedMedications = [...matchedMedications];
		medicationSelected = [...medicationSelected];
	}

	// Handle medicine selection from autocomplete dropdown
	function handleMedicineSelect(index: number, selection: { 
		brand_name: string; 
		dosage_form: string | null; 
		strength: string | null;
		generic_name: string | null;
		company: string | null;
	}) {
		if (!matchedMedications[index]) return;
		
		// Update the medication name from the selection
		matchedMedications[index].name = selection.brand_name;
		
		// Store JSON match data (from static medicines database)
		const jsonMatchData: JsonMatchData = {
			brand_name: selection.brand_name,
			dosage_form: selection.dosage_form,
			strength: selection.strength,
			generic_name: selection.generic_name,
			company: selection.company
		};
		matchedMedications[index].jsonMatchData = jsonMatchData;
		
		// Try to find this medicine in our inventory products
		const query = selection.brand_name.toLowerCase();
		const strengthStr = selection.strength?.toLowerCase() || '';
		
		// First try exact match (name + strength)
		let matchedProduct = allProducts.find(p => {
			const nameMatch = p.brandName.toLowerCase() === query;
			const strengthMatch = !strengthStr || (p.strength && p.strength.toLowerCase() === strengthStr);
			return nameMatch && strengthMatch;
		});
		
		// If no exact match, try name-only match
		if (!matchedProduct) {
			matchedProduct = allProducts.find(p => p.brandName.toLowerCase() === query);
		}
		
		// If still no match, try partial name match
		if (!matchedProduct) {
			matchedProduct = allProducts.find(p => p.brandName.toLowerCase().includes(query));
		}
		
		// Determine match status
		const matchStatus = determineMatchStatus(jsonMatchData, matchedProduct || null);
		matchedMedications[index].matchStatus = matchStatus;
		matchedMedications[index].matchedProduct = matchedProduct || null;
		
		// Set legacy matchType for backward compatibility
		if (matchStatus === 'in_stock' || matchStatus === 'out_of_stock') {
			matchedMedications[index].matchType = 'exact';
		} else if (matchStatus === 'json_only') {
			matchedMedications[index].matchType = 'name_only';
		} else {
			matchedMedications[index].matchType = 'none';
		}
		
		// Auto-select if we have a match (either in stock, out of stock, or JSON only)
		medicationSelected[index] = matchStatus !== 'not_found';
		
		matchedMedications = [...matchedMedications];
		medicationSelected = [...medicationSelected];
	}

	// Navigate to order/import page for a product
	function navigateToOrder(productId: number | undefined) {
		if (!productId) return;
		// Navigate to inventory import page with product pre-selected
		window.location.href = `/pharmacy/inventory?import=true&productId=${productId}`;
	}

	// Open quick add product modal
	function openQuickAddModal(medIndex: number) {
		const med = matchedMedications[medIndex];
		const doseType = med.doseType || med.jsonMatchData?.dosage_form?.toLowerCase() || 'tablet';
		const baseUnit = DOSE_TYPE_TO_BASE_UNIT[doseType] || 'piece';
		const isCountable = COUNTABLE_UNITS.includes(baseUnit);
		
		// Use JSON match data for auto-fill if available
		const jsonData = med.jsonMatchData;
		
		quickAddModal = {
			show: true,
			medIndex,
			brandName: med.name || jsonData?.brand_name || '',
			genericName: jsonData?.generic_name || '',
			strength: jsonData?.strength || (med.strength && med.strengthUnit ? `${med.strength}${med.strengthUnit}` : ''),
			dosageForm: doseType,
			baseUnit,
			primaryPackName: isCountable ? 'strip' : '',
			unitsPerPrimaryPack: isCountable ? 10 : 1,
			primaryPacksPerBox: 1,
			purchasePrice: 0,
			sellingPrice: 0,
			manufacturer: jsonData?.company || '',
			category: ''
		};
	}

	// Close quick add modal
	function closeQuickAddModal() {
		quickAddModal = {
			show: false,
			medIndex: null,
			brandName: '',
			genericName: '',
			strength: '',
			dosageForm: 'tablet',
			baseUnit: 'tablet',
			primaryPackName: 'strip',
			unitsPerPrimaryPack: 10,
			primaryPacksPerBox: 1,
			purchasePrice: 0,
			sellingPrice: 0,
			manufacturer: '',
			category: ''
		};
	}

	// Update base unit when dosage form changes
	function handleDosageFormChange() {
		const baseUnit = DOSE_TYPE_TO_BASE_UNIT[quickAddModal.dosageForm] || 'piece';
		const isCountable = COUNTABLE_UNITS.includes(baseUnit);
		
		quickAddModal.baseUnit = baseUnit;
		quickAddModal.primaryPackName = isCountable ? 'strip' : '';
		quickAddModal.unitsPerPrimaryPack = isCountable ? 10 : 1;
	}

	// Handle medicine selection in quick add modal - auto-fills generic name and manufacturer
	function handleQuickAddMedicineSelect(e: CustomEvent<{
		brand_name: string;
		dosage_form: string | null;
		strength: string | null;
		generic_name: string | null;
		company: string | null;
	}>) {
		const { brand_name, dosage_form, strength, generic_name, company } = e.detail;
		
		// Update brand name
		quickAddModal.brandName = brand_name;
		
		// Auto-fill generic name if available
		if (generic_name) {
			quickAddModal.genericName = generic_name;
		}
		
		// Auto-fill manufacturer (company) if available
		if (company) {
			quickAddModal.manufacturer = company;
		}
		
		// Auto-fill strength if available
		if (strength) {
			quickAddModal.strength = strength;
		}
		
		// Auto-fill dosage form if available
		if (dosage_form) {
			const formLower = dosage_form.toLowerCase();
			// Map common dosage form variations to our select options
			const formMapping: Record<string, string> = {
				'tablet': 'tablet',
				'tab': 'tablet',
				'tablets': 'tablet',
				'capsule': 'capsule',
				'cap': 'capsule',
				'capsules': 'capsule',
				'syrup': 'syrup',
				'suspension': 'syrup',
				'injection': 'injection',
				'inj': 'injection',
				'cream': 'cream',
				'ointment': 'ointment',
				'drops': 'drops',
				'drop': 'drops',
				'inhaler': 'inhaler',
				'suppository': 'suppository',
				'powder': 'powder',
				'sachet': 'powder'
			};
			const mappedForm = formMapping[formLower] || formMapping[formLower.split(' ')[0]];
			if (mappedForm) {
				quickAddModal.dosageForm = mappedForm;
				handleDosageFormChange(); // Update base unit accordingly
			}
		}
	}

	// Create product via API
	async function createQuickProduct() {
		if (!quickAddModal.brandName.trim()) return;

		isAddingProduct = true;

		const formData = new FormData();
		formData.append('brandName', quickAddModal.brandName.trim());
		formData.append('genericName', quickAddModal.genericName.trim());
		formData.append('strength', quickAddModal.strength);
		formData.append('dosageForm', quickAddModal.dosageForm);
		formData.append('baseUnit', quickAddModal.baseUnit);
		formData.append('primaryPackName', quickAddModal.primaryPackName);
		formData.append('unitsPerPrimaryPack', quickAddModal.unitsPerPrimaryPack.toString());
		formData.append('primaryPacksPerBox', quickAddModal.primaryPacksPerBox.toString());
		formData.append('purchasePrice', quickAddModal.purchasePrice.toString());
		formData.append('sellingPrice', quickAddModal.sellingPrice.toString());
		formData.append('manufacturer', quickAddModal.manufacturer);
		formData.append('category', quickAddModal.category);

		try {
			const response = await fetch('?/quickAddProduct', {
				method: 'POST',
				body: formData
			});
			const text = await response.text();
			const result = deserialize(text);

			if (result.type === 'success' && result.data) {
				const data = result.data as Record<string, unknown>;
				const newProduct = data.product as Product | undefined;
				if (newProduct && quickAddModal.medIndex !== null) {
					// Add to allProducts
					allProducts = [...allProducts, newProduct];

					// Update the medication to use this new product
					matchedMedications[quickAddModal.medIndex].matchedProduct = newProduct;
					matchedMedications[quickAddModal.medIndex].matchType = 'exact';
					matchedMedications[quickAddModal.medIndex].name = newProduct.brandName;
					medicationSelected[quickAddModal.medIndex] = true;

					matchedMedications = [...matchedMedications];
					medicationSelected = [...medicationSelected];
				}
				closeQuickAddModal();
			} else if (result.type === 'failure' && result.data) {
				const errorData = result.data as Record<string, unknown>;
				alert((errorData.error as string) || 'Failed to create product');
			} else {
				alert('Failed to create product');
			}
		} catch (error) {
			console.error('Error creating product:', error);
			alert('Failed to create product');
		} finally {
			isAddingProduct = false;
		}
	}

	// Save corrections to finetuning table
	async function saveCorrection() {
		if (!extractedData || !prescriptionImageUrl) return;

		isSavingCorrection = true;

		// Build corrected data from the matched medications
		const correctedData = {
			...extractedData,
			medications: matchedMedications.map(med => ({
				doseType: med.doseType,
				name: med.name,
				strength: med.strength,
				strengthUnit: med.strengthUnit,
				dosage: med.dosage,
				frequency: med.frequency,
				duration: med.duration,
				route: med.route,
				quantity: med.computedQuantity,
				instructions: med.instructions,
				confidence: med.confidence,
				// Include matched product info for reference
				matchedProductId: med.matchedProduct?.id || null,
				matchedProductName: med.matchedProduct?.brandName || null
			})),
			correctedAt: new Date().toISOString(),
			correctedFrom: 'pharmacy-sales'
		};

		const formData = new FormData();
		formData.append('correctedData', JSON.stringify(correctedData));
		formData.append('imageBase64', prescriptionImageUrl);
		formData.append('imageMimeType', prescriptionImageUrl.startsWith('data:image/png') ? 'image/png' : 'image/jpeg');

		try {
			const response = await fetch('?/saveCorrection', {
				method: 'POST',
				body: formData
			});
			const text = await response.text();
			const result = deserialize(text);

			if (result.type === 'success') {
				correctionSaved = true;
				// Show a brief success message
				setTimeout(() => { correctionSaved = false; }, 3000);
			} else if (result.type === 'failure' && result.data) {
				const errorData = result.data as Record<string, unknown>;
				alert((errorData.error as string) || 'Failed to save correction');
			}
		} catch (error) {
			console.error('Error saving correction:', error);
			alert('Failed to save correction');
		} finally {
			isSavingCorrection = false;
		}
	}

</script>

<svelte:head>
	<title>New Sale - Pharmacy</title>
</svelte:head>

<div class="pos-page">
	<header class="page-header">
		<div class="header-content">
			<a href="/pharmacy/sales" class="back-link">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<polyline points="15 18 9 12 15 6"></polyline>
				</svg>
				Back to Sales
			</a>
			<h1>New Sale</h1>
		</div>
	</header>

	{#if form?.error}
		<div class="error-banner">{form.error}</div>
	{/if}

	<div class="pos-layout">
		<!-- Left: Product Search & Results -->
		<section class="products-section glass-panel">
			<!-- Prescription Upload Section -->
			<div class="prescription-section">
				<div class="section-header-row">
					<div class="section-icon">
						<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
							<polyline points="14 2 14 8 20 8"></polyline>
							<line x1="16" y1="13" x2="8" y2="13"></line>
							<line x1="16" y1="17" x2="8" y2="17"></line>
						</svg>
					</div>
					<div class="section-text">
						<span class="section-title">Quick Fill from Prescription</span>
						<span class="section-desc">Upload prescription to auto-fill</span>
					</div>
				</div>

				{#if extractionError}
					<div class="extraction-error">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<circle cx="12" cy="12" r="10"></circle>
							<line x1="15" y1="9" x2="9" y2="15"></line>
							<line x1="9" y1="9" x2="15" y2="15"></line>
						</svg>
						{extractionError}
						<button class="dismiss-btn" onclick={() => extractionError = null}>Dismiss</button>
					</div>
				{/if}

				{#if !extractedData}
					<!-- Model Selector -->
					<div class="model-selector">
						<label for="ai-model">
							<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M12 2a4 4 0 0 1 4 4v1h1a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3h1V6a4 4 0 0 1 4-4z"></path>
								<circle cx="12" cy="14" r="2"></circle>
							</svg>
							AI Model
						</label>
						<select id="ai-model" bind:value={selectedModel} class="glass-input" disabled={isExtracting}>
							{#each data.models as model}
								<option value={model}>{model}</option>
							{/each}
						</select>
					</div>

					<label class="upload-dropzone" for="prescription-file">
						<input 
							type="file" 
							id="prescription-file" 
							accept="image/*,.pdf" 
							capture="environment"
							onchange={handlePrescriptionUpload}
							disabled={isExtracting}
						/>
						{#if isExtracting}
							<span class="spinner small"></span>
							<span>Extracting with {selectedModel}...</span>
						{:else}
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
								<polyline points="17 8 12 3 7 8"></polyline>
								<line x1="12" y1="3" x2="12" y2="15"></line>
							</svg>
							<span>Upload prescription image</span>
						{/if}
					</label>
				{:else}
					<!-- Prescription Image Preview - Click to enlarge -->
					{#if prescriptionImageUrl}
						<div class="prescription-preview">
							<button class="preview-container" onclick={() => showLightbox = true} title="Click to enlarge">
								<img src={prescriptionImageUrl} alt="Prescription" class="preview-image" />
								<div class="preview-overlay">
									<span class="preview-expand-btn">
										<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<path d="M15 3h6v6"></path>
											<path d="M9 21H3v-6"></path>
											<path d="M21 3l-7 7"></path>
											<path d="M3 21l7-7"></path>
										</svg>
										Click to enlarge
									</span>
								</div>
							</button>
						</div>
					{/if}

					<div class="extraction-results">
						<div class="extraction-header">
							<span class="patient-name">
								<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
									<circle cx="12" cy="7" r="4"></circle>
								</svg>
								{extractedData.patient?.name || 'Unknown Patient'}
							</span>
							<button class="clear-btn" onclick={clearExtraction} title="Clear">
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<line x1="18" y1="6" x2="6" y2="18"></line>
									<line x1="6" y1="6" x2="18" y2="18"></line>
								</svg>
							</button>
						</div>

						{#if matchedMedications.length > 0}
							<div class="medications-list">
								{#each matchedMedications as med, i}
									<div class="med-card" 
										class:in-stock={med.matchStatus === 'in_stock'}
										class:out-of-stock={med.matchStatus === 'out_of_stock'}
										class:json-only={med.matchStatus === 'json_only'}
										class:not-found={med.matchStatus === 'not_found'}
									>
										<!-- Header row: checkbox, name, status -->
										<div class="med-header">
											<label class="med-checkbox">
												<input 
													type="checkbox" 
													bind:checked={medicationSelected[i]} 
													disabled={med.matchStatus === 'not_found'} 
												/>
											</label>
											
											<!-- Medicine name with autocomplete from static JSON (same as home page) -->
											<div class="med-name-autocomplete">
												<MedicineAutocomplete
													value={med.name}
													placeholder="Medicine name"
													on:input={(e) => handleMedicineNameInput(i, e.detail.value)}
													on:select={(e) => handleMedicineSelect(i, e.detail)}
												/>
											</div>

											<div class="med-status">
												{#if med.matchStatus === 'in_stock'}
													<!-- In products with stock: Green tick -->
													<span class="status-badge success" title="In stock">
														<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
															<polyline points="20 6 9 17 4 12"></polyline>
														</svg>
													</span>
												{:else if med.matchStatus === 'out_of_stock'}
													<!-- In products but out of stock: Tick + out of stock badge + order button -->
													<span class="status-badge success" title="In inventory">
														<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
															<polyline points="20 6 9 17 4 12"></polyline>
														</svg>
													</span>
													<span class="out-of-stock-badge">Out of stock</span>
													<button 
														class="order-btn" 
														onclick={() => navigateToOrder(med.matchedProduct?.id)}
														title="Order/Import stock"
													>
														<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
															<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
															<line x1="3" y1="6" x2="21" y2="6"></line>
															<path d="M16 10a4 4 0 0 1-8 0"></path>
														</svg>
													</button>
												{:else if med.matchStatus === 'json_only'}
													<!-- In medicines JSON but not in products: Add to product button -->
													<span class="status-badge json-match" title="Found in medicines database">
														<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
															<circle cx="12" cy="12" r="10"></circle>
															<line x1="12" y1="8" x2="12" y2="12"></line>
															<line x1="12" y1="16" x2="12.01" y2="16"></line>
														</svg>
													</span>
													<button class="add-product-btn" onclick={() => openQuickAddModal(i)} title="Add to inventory">
														<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
															<line x1="12" y1="5" x2="12" y2="19"></line>
															<line x1="5" y1="12" x2="19" y2="12"></line>
														</svg>
														Add
													</button>
												{:else}
													<!-- Not found: Red indicator, user needs to correct -->
													<span class="status-badge error" title="Not found - please correct">
														<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
															<circle cx="12" cy="12" r="10"></circle>
															<line x1="15" y1="9" x2="9" y2="15"></line>
															<line x1="9" y1="9" x2="15" y2="15"></line>
														</svg>
													</span>
												{/if}
											</div>
										</div>

										<!-- Editable fields row -->
										<div class="med-fields">
											<div class="med-field">
												<label>Strength</label>
												<div class="strength-inputs">
													<input 
														type="number" 
														class="glass-input small"
														value={med.strength ?? ''}
														onchange={(e) => updateMedicationField(i, 'strength', parseFloat(e.currentTarget.value) || null)}
														placeholder="500"
														step="any"
													/>
													<select 
														class="glass-input small"
														value={med.strengthUnit || 'mg'}
														onchange={(e) => updateMedicationField(i, 'strengthUnit', e.currentTarget.value)}
													>
														<option value="mg">mg</option>
														<option value="g">g</option>
														<option value="mcg">mcg</option>
														<option value="ml">ml</option>
														<option value="IU">IU</option>
														<option value="%">%</option>
													</select>
												</div>
											</div>
											<div class="med-field">
												<label>Dosage</label>
												<select 
													class="glass-input"
													value={med.dosage || '1+0+1'}
													onchange={(e) => updateMedicationField(i, 'dosage', e.currentTarget.value)}
												>
													{#each DOSAGE_OPTIONS as opt}
														<option value={opt}>{opt}</option>
													{/each}
												</select>
											</div>
											<div class="med-field">
												<label>Duration</label>
												<div class="duration-input">
													<input 
														type="number" 
														class="glass-input small"
														value={med.duration ?? ''}
														onchange={(e) => updateMedicationField(i, 'duration', parseInt(e.currentTarget.value) || null)}
														placeholder="7"
														min="1"
													/>
													<span class="unit-label">days</span>
												</div>
											</div>
											<div class="med-field">
												<label>Qty</label>
												<input 
													type="number" 
													class="glass-input"
													value={med.computedQuantity}
													onchange={(e) => updateMedicationQuantity(i, parseInt(e.currentTarget.value) || 1)}
													min="1"
													disabled={med.matchStatus === 'not_found'}
												/>
											</div>
											<div class="med-field price-field">
												<label>Price</label>
												{#if med.matchedProduct}
													{@const unitPrice = getUnitPrice(med.matchedProduct, 'unit')}
													{@const totalPrice = unitPrice * med.computedQuantity}
													<div class="price-display">
														<span class="unit-price-small">{formatCurrency(unitPrice, data.settings)}/{med.matchedProduct.baseUnit}</span>
														<span class="total-price">{formatCurrency(totalPrice, data.settings)}</span>
													</div>
												{:else}
													<span class="no-price">—</span>
												{/if}
											</div>
										</div>
									</div>
								{/each}
							</div>

							<div class="extraction-actions">
								<button class="secondary-btn small" onclick={clearExtraction}>Cancel</button>
								<button 
									class="secondary-btn small save-correction-btn" 
									class:saved={correctionSaved}
									onclick={saveCorrection}
									disabled={isSavingCorrection || correctionSaved}
									title="Save corrections for AI fine-tuning"
								>
									{#if isSavingCorrection}
										Saving...
									{:else if correctionSaved}
										<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<polyline points="20 6 9 17 4 12"></polyline>
										</svg>
										Saved!
									{:else}
										<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
											<polyline points="17 21 17 13 7 13 7 21"></polyline>
											<polyline points="7 3 7 8 15 8"></polyline>
										</svg>
										Save for Training
									{/if}
								</button>
								<button class="primary-btn small" onclick={addSelectedToCart} disabled={!hasSelectedMeds}>
									Add to Cart
								</button>
							</div>
						{:else}
							<div class="no-meds">No medications found in prescription</div>
						{/if}
					</div>
				{/if}
			</div>

			<div class="section-divider"></div>

			<!-- Product Search -->
			<div class="search-box">
				<svg class="search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<circle cx="11" cy="11" r="8"></circle>
					<line x1="21" y1="21" x2="16.65" y2="16.65"></line>
				</svg>
				<input 
					type="text" 
					placeholder="Search medicine or scan barcode..." 
					bind:value={searchQuery}
					oninput={handleSearchInput}
					class="glass-input"
				/>
				<button type="button" class="scan-btn" title="Scan barcode">
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
						<line x1="7" y1="8" x2="7" y2="16"></line>
						<line x1="11" y1="8" x2="11" y2="16"></line>
						<line x1="15" y1="8" x2="15" y2="16"></line>
					</svg>
				</button>
			</div>

			{#if isSearching}
				<div class="loading">Searching...</div>
			{:else if searchResults.length > 0}
				<div class="search-results">
					{#each searchResults as product}
						<div class="product-result">
							<div class="product-main">
								<div class="product-info">
									<span class="name">{product.brandName}</span>
									{#if product.strength}
										<span class="strength">{product.strength}</span>
									{/if}
									<span class="packaging-hint">
										{product.unitsPerPrimaryPack} {product.baseUnit}s/{product.primaryPackName || 'pack'} &bull; 
										{product.primaryPacksPerBox} {product.primaryPackName || 'pack'}s/box
									</span>
								</div>
								<div class="product-meta">
									<span class="price">{formatCurrency(getUnitPrice(product, 'unit'), data.settings)}/{product.baseUnit}</span>
									<span class="stock" class:low={product.currentStock <= product.reorderLevel}>
										{product.currentStock ?? 0} {product.baseUnit}s
									</span>
								</div>
							</div>
							<div class="sell-unit-buttons">
								{#if product.currentStock >= product.unitsPerBox}
									<button 
										class="unit-btn" 
										onclick={() => addToCart(product, 'box')}
										title="Add box"
									>
										<span class="unit-icon">
											<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
												<rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
											</svg>
										</span>
										<span class="unit-label">Box</span>
										<span class="unit-price">{formatCurrency(getUnitPrice(product, 'box'), data.settings)}</span>
									</button>
								{/if}
								{#if product.primaryPackName && product.currentStock >= product.unitsPerPrimaryPack}
									<button 
										class="unit-btn" 
										onclick={() => addToCart(product, 'primary_pack')}
										title="Add {product.primaryPackName}"
									>
										<span class="unit-icon">
											<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
												<rect x="2" y="7" width="20" height="10" rx="2" ry="2"></rect>
											</svg>
										</span>
										<span class="unit-label">{product.primaryPackName}</span>
										<span class="unit-price">{formatCurrency(getUnitPrice(product, 'primary_pack'), data.settings)}</span>
									</button>
								{/if}
								<button 
									class="unit-btn" 
									onclick={() => addToCart(product, 'unit')}
									title="Add {product.baseUnit}"
								>
									<span class="unit-icon">
										<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<circle cx="12" cy="12" r="4"></circle>
										</svg>
									</span>
									<span class="unit-label">{product.baseUnit}</span>
									<span class="unit-price">{formatCurrency(getUnitPrice(product, 'unit'), data.settings)}</span>
								</button>
							</div>
						</div>
					{/each}
				</div>
			{:else if searchQuery.length >= 2}
				<div class="no-results">No products found</div>
			{:else}
				<div class="search-hint">
					<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
						<circle cx="11" cy="11" r="8"></circle>
						<line x1="21" y1="21" x2="16.65" y2="16.65"></line>
					</svg>
					<p>Search for products to add to cart</p>
				</div>
			{/if}
		</section>

		<!-- Right: Cart -->
		<section class="cart-section glass-panel">
			<h2>Current Sale</h2>

			<!-- Customer Info -->
			<div class="customer-info">
				<input 
					type="text" 
					placeholder="Customer Name (optional)" 
					bind:value={customerName}
					class="glass-input"
				/>
				<input 
					type="tel" 
					placeholder="Phone (optional)" 
					bind:value={customerPhone}
					class="glass-input"
				/>
			</div>

			<!-- Cart Items -->
			{#if cart.length === 0}
				<div class="empty-cart">
					<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
						<circle cx="9" cy="21" r="1"></circle>
						<circle cx="20" cy="21" r="1"></circle>
						<path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
					</svg>
					<p>Add products to start a sale</p>
				</div>
			{:else}
				<div class="cart-items">
					{#each cart as item}
						<div class="cart-item">
							<div class="item-info">
								<span class="item-name">{item.brandName}</span>
								{#if item.strength}
									<span class="item-strength">{item.strength}</span>
								{/if}
								<div class="item-unit-row">
									<select 
										class="unit-select glass-input"
										value={item.sellUnit}
										onchange={(e) => changeSellUnit(item.productId, item.sellUnit, e.currentTarget.value as SellUnit)}
									>
										<option value="unit">{item.baseUnit}</option>
										{#if item.primaryPackName}
											<option value="primary_pack">{item.primaryPackName}</option>
										{/if}
										<option value="box">Box</option>
									</select>
									<span class="item-price-label">@</span>
									<input 
										type="number"
										class="price-input glass-input"
										value={item.unitPrice}
										step="0.01"
										min="0"
										onchange={(e) => updateItemPrice(item.productId, item.sellUnit, parseFloat(e.currentTarget.value) || 0)}
										title="Adjust price"
									/>
								</div>
							</div>
							<div class="item-controls">
								<button 
									class="qty-btn" 
									onclick={() => updateQuantity(item.productId, item.sellUnit, -1)}
								>-</button>
								<span class="qty">{item.quantity}</span>
								<button 
									class="qty-btn" 
									onclick={() => updateQuantity(item.productId, item.sellUnit, 1)}
									disabled={item.quantity >= getMaxQuantity(item)}
								>+</button>
							</div>
							<div class="item-total">
								{formatCurrency(item.unitPrice * item.quantity, data.settings)}
							</div>
							<button class="remove-btn" onclick={() => removeFromCart(item.productId, item.sellUnit)}>
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<line x1="18" y1="6" x2="6" y2="18"></line>
									<line x1="6" y1="6" x2="18" y2="18"></line>
								</svg>
							</button>
						</div>
					{/each}
				</div>
			{/if}

			<!-- Totals -->
			<div class="cart-totals">
				<div class="total-row">
					<span>Subtotal</span>
					<span>{formatCurrency(subtotal, data.settings)}</span>
				</div>
				<div class="total-row discount-row">
					<span>Discount</span>
					<input 
						type="number" 
						min="0" 
						step="0.01" 
						bind:value={discount}
						class="glass-input discount-input"
					/>
				</div>
				<div class="total-row grand-total">
					<span>Total</span>
					<span>{formatCurrency(total, data.settings)}</span>
				</div>
			</div>

			<!-- Payment -->
			<div class="payment-section">
				<div class="payment-methods">
					{#each ['cash', 'card', 'mobile', 'credit'] as method}
						<button 
							class="payment-btn"
							class:active={paymentMethod === method}
							onclick={() => { paymentMethod = method as typeof paymentMethod; }}
						>
							{method.charAt(0).toUpperCase() + method.slice(1)}
						</button>
					{/each}
				</div>

				{#if paymentMethod === 'cash'}
					<div class="cash-payment">
						<label>
							Amount Received
							<input 
								type="number" 
								min="0" 
								step="0.01" 
								bind:value={amountPaid}
								class="glass-input"
							/>
						</label>
						{#if amountPaid > 0 && change >= 0}
							<div class="change">
								Change: <strong>{formatCurrency(change, data.settings)}</strong>
							</div>
						{/if}
					</div>
				{/if}
			</div>

			<!-- Actions -->
			<form method="POST" action="?/complete" use:enhance={() => {
				isCompleting = true;
				return async ({ update }) => {
					await update();
					isCompleting = false;
				};
			}}>
				<input type="hidden" name="cart" value={cartJson} />
				<input type="hidden" name="customerName" value={customerName} />
				<input type="hidden" name="customerPhone" value={customerPhone} />
				<input type="hidden" name="paymentMethod" value={paymentMethod} />
				<input type="hidden" name="amountPaid" value={paymentMethod === 'cash' ? amountPaid : total} />
				<input type="hidden" name="discount" value={discount} />

				<div class="cart-actions">
					<button type="button" class="secondary-btn" onclick={clearCart} disabled={cart.length === 0}>
						Clear
					</button>
					<button 
						type="submit" 
						class="primary-btn complete-btn"
						disabled={cart.length === 0 || isCompleting || (paymentMethod === 'cash' && amountPaid < total)}
					>
						{isCompleting ? 'Processing...' : 'Complete Sale'}
					</button>
				</div>
			</form>
		</section>
	</div>
</div>

<!-- Image Lightbox -->
{#if showLightbox && prescriptionImageUrl}
	<div class="lightbox" onclick={() => showLightbox = false}>
		<button class="lightbox-close" onclick={() => showLightbox = false}>
			<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<line x1="18" y1="6" x2="6" y2="18"></line>
				<line x1="6" y1="6" x2="18" y2="18"></line>
			</svg>
		</button>
		<img src={prescriptionImageUrl} alt="Prescription" />
	</div>
{/if}

<!-- Quick Add Product Modal -->
{#if quickAddModal.show}
	<div class="modal-overlay" onclick={closeQuickAddModal}>
		<div class="modal glass-panel product-modal" onclick={(e) => e.stopPropagation()}>
			<div class="modal-header">
				<h2>Add New Product</h2>
				<button class="close-btn" onclick={closeQuickAddModal}>
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<line x1="18" y1="6" x2="6" y2="18"></line>
						<line x1="6" y1="6" x2="18" y2="18"></line>
					</svg>
				</button>
			</div>
			<div class="modal-body product-form">
				<!-- Basic Info Section -->
				<div class="form-section">
					<h3>Basic Information</h3>
					<div class="form-grid">
						<div class="form-group full">
							<label for="quick-brand">Brand Name *</label>
							<MedicineAutocomplete
								value={quickAddModal.brandName}
								placeholder="e.g., Napa, Seclo"
								on:select={handleQuickAddMedicineSelect}
								on:input={(e) => quickAddModal.brandName = e.detail.value}
							/>
						</div>
						<div class="form-group">
							<label for="quick-generic">Generic Name</label>
							<input 
								type="text" 
								id="quick-generic" 
								bind:value={quickAddModal.genericName}
								class="glass-input"
								placeholder="e.g., Paracetamol"
							/>
						</div>
						<div class="form-group">
							<label for="quick-strength">Strength</label>
							<input 
								type="text" 
								id="quick-strength" 
								bind:value={quickAddModal.strength}
								class="glass-input"
								placeholder="e.g., 500mg"
							/>
						</div>
						<div class="form-group">
							<label for="quick-form">Dosage Form</label>
							<select 
								id="quick-form" 
								bind:value={quickAddModal.dosageForm} 
								class="glass-input"
								onchange={handleDosageFormChange}
							>
								<option value="tablet">Tablet</option>
								<option value="capsule">Capsule</option>
								<option value="syrup">Syrup</option>
								<option value="injection">Injection</option>
								<option value="cream">Cream</option>
								<option value="ointment">Ointment</option>
								<option value="drops">Drops</option>
								<option value="inhaler">Inhaler</option>
								<option value="suppository">Suppository</option>
								<option value="powder">Powder/Sachet</option>
							</select>
						</div>
						<div class="form-group">
							<label for="quick-manufacturer">Manufacturer</label>
							<input 
								type="text" 
								id="quick-manufacturer" 
								bind:value={quickAddModal.manufacturer}
								class="glass-input"
								placeholder="e.g., Square"
							/>
						</div>
					</div>
				</div>

				<!-- Packaging Section -->
				<div class="form-section">
					<h3>Packaging</h3>
					<p class="section-hint">
						{#if isModalCountable}
							How is this medicine packaged? (e.g., 10 tablets per strip)
						{:else}
							Each {quickAddModal.baseUnit} is sold individually
						{/if}
					</p>
					<div class="form-grid">
						{#if isModalCountable}
							<div class="form-group">
								<label for="quick-pack">Primary Pack</label>
								<select id="quick-pack" bind:value={quickAddModal.primaryPackName} class="glass-input">
									<option value="strip">Strip</option>
									<option value="blister">Blister</option>
									<option value="">None (loose)</option>
								</select>
							</div>
							{#if quickAddModal.primaryPackName}
								<div class="form-group">
									<label>{quickAddModal.baseUnit}s per {quickAddModal.primaryPackName}</label>
									<input 
										type="number" 
										bind:value={quickAddModal.unitsPerPrimaryPack}
										class="glass-input"
										min="1"
									/>
								</div>
								<div class="form-group">
									<label>{quickAddModal.primaryPackName}s per Box</label>
									<input 
										type="number" 
										bind:value={quickAddModal.primaryPacksPerBox}
										class="glass-input"
										min="1"
									/>
								</div>
							{:else}
								<div class="form-group">
									<label>{quickAddModal.baseUnit}s per Box</label>
									<input 
										type="number" 
										bind:value={quickAddModal.primaryPacksPerBox}
										class="glass-input"
										min="1"
									/>
								</div>
							{/if}
						{:else}
							<div class="form-group">
								<label>{quickAddModal.baseUnit}s per Box</label>
								<input 
									type="number" 
									bind:value={quickAddModal.primaryPacksPerBox}
									class="glass-input"
									min="1"
								/>
							</div>
						{/if}
					</div>
				</div>

				<!-- Pricing Section -->
				<div class="form-section">
					<h3>Pricing</h3>
					<p class="section-hint">
						{#if isModalCountable && quickAddModal.primaryPackName}
							Price per {quickAddModal.primaryPackName} ({quickAddModal.unitsPerPrimaryPack} {quickAddModal.baseUnit}s)
						{:else}
							Price per {quickAddModal.baseUnit}
						{/if}
					</p>
					<div class="form-grid">
						<div class="form-group">
							<label>Purchase Price (৳)</label>
							<input 
								type="number" 
								bind:value={quickAddModal.purchasePrice}
								class="glass-input"
								min="0"
								step="0.01"
								placeholder="Your cost"
							/>
						</div>
						<div class="form-group">
							<label>Selling Price (৳)</label>
							<input 
								type="number" 
								bind:value={quickAddModal.sellingPrice}
								class="glass-input"
								min="0"
								step="0.01"
								placeholder="Customer price"
							/>
						</div>
					</div>
				</div>
			</div>
			<div class="modal-actions">
				<button class="secondary-btn" onclick={closeQuickAddModal}>Cancel</button>
				<button class="primary-btn" onclick={createQuickProduct} disabled={isAddingProduct || !quickAddModal.brandName.trim()}>
					{isAddingProduct ? 'Adding...' : 'Add Product'}
				</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.pos-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		min-height: calc(100vh - 200px);
		padding-bottom: 2rem;
	}

	.page-header {
		flex-shrink: 0;
	}

	.back-link {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		color: var(--text-muted);
		font-size: 0.85rem;
		text-decoration: none;
		margin-bottom: 0.5rem;
	}

	.back-link:hover {
		color: var(--primary-glow);
	}

	h1 {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0;
	}

	h2 {
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0 0 1rem;
	}

	.error-banner {
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		color: var(--error-text);
		padding: 1rem;
		border-radius: var(--radius-md);
		flex-shrink: 0;
	}

	.pos-layout {
		display: grid;
		grid-template-columns: 1fr 400px;
		gap: 1.5rem;
	}

	.products-section, .cart-section {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
	}

	/* Search */
	.search-box {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		position: relative;
		margin-bottom: 1rem;
		flex-shrink: 0;
	}

	.search-icon {
		position: absolute;
		left: 14px;
		color: var(--text-muted);
		pointer-events: none;
	}

	.search-box input {
		flex: 1;
		padding-left: 44px;
		min-height: 48px;
	}

	.scan-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 48px;
		height: 48px;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		color: var(--text-muted);
		cursor: pointer;
		transition: all 0.2s;
	}

	.scan-btn:hover {
		color: var(--primary-glow);
		border-color: var(--border-hover);
	}

	.loading, .no-results, .search-hint {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		flex: 1;
		gap: 0.75rem;
		color: var(--text-muted);
		text-align: center;
	}

	.search-results {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		overflow-y: auto;
		flex: 1;
	}

	.product-result {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 1rem;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
	}

	.product-main {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
	}

	.product-info {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.product-info .name {
		font-weight: 600;
		color: var(--text-primary);
	}

	.product-info .strength {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.packaging-hint {
		font-size: 0.7rem;
		color: var(--text-muted);
		margin-top: 0.25rem;
	}

	.product-meta {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.2rem;
	}

	.product-meta .price {
		font-weight: 700;
		color: var(--primary-glow);
	}

	.product-meta .stock {
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	.product-meta .stock.low {
		color: var(--warning-text);
	}

	/* Sell Unit Buttons */
	.sell-unit-buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.unit-btn {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
		padding: 0.5rem 0.75rem;
		background: rgba(74, 222, 128, 0.05);
		border: 1px solid rgba(74, 222, 128, 0.2);
		border-radius: var(--radius-sm);
		cursor: pointer;
		transition: all 0.2s;
		min-width: 70px;
	}

	.unit-btn:hover {
		background: rgba(74, 222, 128, 0.15);
		border-color: var(--primary-glow);
	}

	.unit-icon {
		color: var(--primary-glow);
	}

	.unit-label {
		font-size: 0.7rem;
		font-weight: 600;
		color: var(--text-secondary);
		text-transform: capitalize;
	}

	.unit-price {
		font-size: 0.7rem;
		font-weight: 700;
		color: var(--primary-glow);
	}

	/* Cart */
	.cart-section {
		display: flex;
		flex-direction: column;
	}

	.customer-info {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
		margin-bottom: 1rem;
		flex-shrink: 0;
	}

	.customer-info input {
		min-height: 40px;
	}

	.empty-cart {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.75rem;
		padding: 2rem;
		color: var(--text-muted);
		flex: 1;
	}

	.cart-items {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		overflow-y: auto;
		flex: 1;
		margin-bottom: 1rem;
	}

	.cart-item {
		display: grid;
		grid-template-columns: 1fr auto auto auto;
		align-items: center;
		gap: 0.75rem;
		padding: 0.75rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-sm);
	}

	.item-info {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.item-name {
		font-weight: 600;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.item-strength {
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	.item-unit-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.25rem;
	}

	.unit-select {
		min-height: 28px;
		padding: 0 0.5rem;
		font-size: 0.75rem;
		width: auto;
	}

	.item-price {
		font-size: 0.75rem;
		color: var(--text-secondary);
	}

	.item-controls {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.qty-btn {
		width: 28px;
		height: 28px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-primary);
		font-weight: 700;
		cursor: pointer;
	}

	.qty-btn:hover:not(:disabled) {
		border-color: var(--border-hover);
		color: var(--primary-glow);
	}

	.qty-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.qty {
		min-width: 24px;
		text-align: center;
		font-weight: 600;
	}

	.item-total {
		font-weight: 700;
		color: var(--primary-glow);
		min-width: 80px;
		text-align: right;
	}

	.item-price-label {
		color: var(--text-muted);
		font-size: 0.75rem;
	}

	.price-input {
		width: 70px;
		min-height: 24px;
		padding: 2px 6px;
		font-size: 0.75rem;
		text-align: right;
		border: 1px dashed var(--border-subtle);
		background: transparent;
	}

	.price-input:hover,
	.price-input:focus {
		border-style: solid;
		border-color: var(--primary-glow);
		background: rgba(255, 255, 255, 0.02);
	}

	.remove-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		background: transparent;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		border-radius: var(--radius-sm);
	}

	.remove-btn:hover {
		color: var(--error-text);
		background: var(--error-bg);
	}

	/* Totals */
	.cart-totals {
		padding-top: 1rem;
		border-top: 1px solid var(--border-subtle);
		margin-bottom: 1rem;
		flex-shrink: 0;
	}

	.total-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.5rem 0;
		font-size: 0.9rem;
		color: var(--text-secondary);
	}

	.discount-row {
		gap: 0.5rem;
	}

	.discount-input {
		width: 100px;
		min-height: 32px;
		padding: 0 8px;
		text-align: right;
	}

	.grand-total {
		font-size: 1.25rem;
		font-weight: 700;
		color: var(--text-primary);
		padding-top: 0.75rem;
		border-top: 1px solid var(--border-subtle);
	}

	.grand-total span:last-child {
		color: var(--primary-glow);
	}

	/* Payment */
	.payment-section {
		margin-bottom: 1rem;
		flex-shrink: 0;
	}

	.payment-methods {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 0.5rem;
		margin-bottom: 1rem;
	}

	.payment-btn {
		padding: 0.75rem;
		background: transparent;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s;
	}

	.payment-btn:hover {
		color: var(--text-primary);
		border-color: var(--border-hover);
	}

	.payment-btn.active {
		background: var(--primary-glow);
		border-color: var(--primary-glow);
		color: var(--bg-page);
	}

	.cash-payment {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.cash-payment label {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		font-size: 0.85rem;
		color: var(--text-secondary);
	}

	.cash-payment input {
		min-height: 42px;
	}

	.change {
		font-size: 1rem;
		color: var(--text-secondary);
	}

	.change strong {
		color: var(--primary-glow);
	}

	/* Actions */
	.cart-actions {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.75rem;
		flex-shrink: 0;
	}

	.complete-btn {
		min-height: 48px;
		font-size: 1rem;
	}

	@media (max-width: 900px) {
		.pos-layout {
			grid-template-columns: 1fr;
			grid-template-rows: 1fr 1fr;
		}

		.pos-page {
			height: auto;
		}

		.customer-info {
			grid-template-columns: 1fr;
		}

		.payment-methods {
			grid-template-columns: repeat(2, 1fr);
		}

		.sell-unit-buttons {
			justify-content: flex-start;
		}
	}

	/* ============================================================================
	   PRESCRIPTION UPLOAD STYLES
	   ============================================================================ */

	.prescription-section {
		margin-bottom: 0.75rem;
	}

	.section-header-row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.75rem;
	}

	.section-icon {
		width: 36px;
		height: 36px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(74, 222, 128, 0.1);
		border-radius: var(--radius-md);
		color: var(--primary-glow);
		flex-shrink: 0;
	}

	.section-text {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.section-title {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.section-desc {
		font-size: 0.7rem;
		color: var(--text-muted);
	}

	.section-divider {
		height: 1px;
		background: var(--border-subtle);
		margin: 1rem 0;
	}

	.model-selector {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.75rem;
		padding: 0.5rem 0.75rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-md);
		border: 1px solid var(--border-subtle);
	}

	.model-selector label {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		font-size: 0.75rem;
		color: var(--text-muted);
		white-space: nowrap;
	}

	.model-selector select {
		flex: 1;
		min-height: 28px;
		padding: 0 8px;
		font-size: 0.8rem;
		background: transparent;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-primary);
	}

	.model-selector select:focus {
		border-color: var(--primary-glow);
		outline: none;
	}

	.upload-dropzone {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
		border: 1px dashed rgba(74, 222, 128, 0.3);
		border-radius: var(--radius-md);
		background: rgba(255, 255, 255, 0.02);
		cursor: pointer;
		transition: all 0.2s;
		color: var(--text-secondary);
		font-size: 0.85rem;
	}

	.upload-dropzone:hover:not(:has(input:disabled)) {
		border-color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.05);
		color: var(--primary-glow);
	}

	.upload-dropzone input {
		display: none;
	}

	.spinner.small {
		width: 16px;
		height: 16px;
		border: 2px solid rgba(74, 222, 128, 0.3);
		border-top-color: var(--primary-glow);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to { transform: rotate(360deg); }
	}

	.extraction-error {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem;
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		border-radius: var(--radius-md);
		color: var(--error-text);
		font-size: 0.8rem;
		margin-bottom: 0.75rem;
	}

	.extraction-error .dismiss-btn {
		margin-left: auto;
		padding: 0.25rem 0.5rem;
		background: transparent;
		border: 1px solid var(--error-border);
		border-radius: var(--radius-sm);
		color: var(--error-text);
		font-size: 0.7rem;
		cursor: pointer;
	}

	.extraction-results {
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		overflow: hidden;
	}

	.extraction-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.75rem;
		background: rgba(255, 255, 255, 0.03);
		border-bottom: 1px solid var(--border-subtle);
	}

	.patient-name {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-weight: 700;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.clear-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		background: transparent;
		border: none;
		border-radius: var(--radius-sm);
		color: var(--text-muted);
		cursor: pointer;
	}

	.clear-btn:hover {
		background: rgba(255, 255, 255, 0.05);
		color: var(--error-text);
	}

	.medications-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding-right: 0.25rem;
	}

	/* Medication Card - new layout */
	.med-card {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.75rem;
		border-radius: var(--radius-md);
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid var(--border-subtle);
		border-left: 3px solid var(--border-subtle);
	}

	/* In stock - green tick */
	.med-card.in-stock {
		border-left-color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.05);
	}

	/* Out of stock - green tick but with warning */
	.med-card.out-of-stock {
		border-left-color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.03);
	}

	/* In JSON but not in inventory - green highlight */
	.med-card.json-only {
		border-left-color: #60a5fa; /* blue */
		background: rgba(96, 165, 250, 0.08);
	}

	/* Not found - red highlight */
	.med-card.not-found {
		border-left-color: var(--error-text);
		background: rgba(239, 68, 68, 0.05);
	}

	/* Legacy classes for backward compatibility */
	.med-card.matched {
		border-left-color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.05);
	}

	.med-card.partial {
		border-left-color: var(--warning-text);
		background: rgba(251, 191, 36, 0.05);
	}

	.med-card.unmatched {
		border-left-color: var(--error-text);
		background: rgba(239, 68, 68, 0.05);
	}

	.med-header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.med-checkbox input {
		width: 16px;
		height: 16px;
		cursor: pointer;
	}

	.med-checkbox input:disabled {
		opacity: 0.3;
		cursor: not-allowed;
	}

	.med-name {
		flex: 1;
		font-weight: 600;
		color: var(--text-primary);
		font-size: 0.9rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* Editable fields grid */
	.med-fields {
		display: grid;
		grid-template-columns: 1.2fr 1fr 1fr 0.5fr 1fr;
		gap: 0.5rem;
		padding-left: 1.5rem;
	}

	.med-field {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.med-field label {
		font-size: 0.6rem;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.med-field input,
	.med-field select {
		min-height: 28px;
		padding: 0 0.4rem;
		font-size: 0.8rem;
	}

	.strength-inputs {
		display: flex;
		gap: 0.25rem;
	}

	.strength-inputs input {
		width: 50px;
		flex: 1;
	}

	.strength-inputs select {
		width: 52px;
		flex-shrink: 0;
	}

	.duration-input {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}

	.duration-input input {
		width: 45px;
	}

	.duration-input .unit-label {
		font-size: 0.7rem;
		color: var(--text-muted);
	}

	/* Price field in medication row */
	.med-field.price-field {
		text-align: right;
	}

	.price-display {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 2px;
	}

	.unit-price-small {
		font-size: 0.65rem;
		color: var(--text-muted);
	}

	.total-price {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--primary-glow);
	}

	.no-price {
		font-size: 0.8rem;
		color: var(--text-dimmed);
	}

	.med-status .status-badge {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		padding: 3px 8px;
		border-radius: var(--radius-pill);
		font-size: 0.65rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.status-badge.success {
		background: rgba(74, 222, 128, 0.2);
		color: var(--primary-glow);
	}

	.status-badge.warning {
		background: rgba(251, 191, 36, 0.2);
		color: var(--warning-text);
	}

	.status-badge.error {
		background: rgba(239, 68, 68, 0.2);
		color: var(--error-text);
	}

	.status-badge.json-match {
		background: rgba(96, 165, 250, 0.2);
		color: #60a5fa;
	}

	/* Out of stock badge */
	.out-of-stock-badge {
		font-size: 0.6rem;
		padding: 2px 6px;
		border-radius: var(--radius-pill);
		background: rgba(251, 191, 36, 0.2);
		color: var(--warning-text);
		font-weight: 600;
		white-space: nowrap;
	}

	/* Order button for out of stock items */
	.order-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 4px 8px;
		background: rgba(251, 191, 36, 0.15);
		border: 1px solid rgba(251, 191, 36, 0.3);
		border-radius: var(--radius-sm);
		color: var(--warning-text);
		cursor: pointer;
		transition: all 0.2s ease;
	}

	.order-btn:hover {
		background: rgba(251, 191, 36, 0.25);
		border-color: var(--warning-text);
	}

	/* Add product button with text */
	.add-product-btn {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 4px 10px;
		background: rgba(96, 165, 250, 0.15);
		border: 1px solid rgba(96, 165, 250, 0.3);
		border-radius: var(--radius-sm);
		color: #60a5fa;
		font-size: 0.7rem;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s ease;
	}

	.add-product-btn:hover {
		background: rgba(96, 165, 250, 0.25);
		border-color: #60a5fa;
	}

	/* Med status container */
	.med-status {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
	}

	.extraction-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		padding: 0.75rem;
		background: rgba(255, 255, 255, 0.02);
		border-top: 1px solid var(--border-subtle);
	}

	.save-correction-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
	}

	.save-correction-btn svg {
		flex-shrink: 0;
	}

	.save-correction-btn.saved {
		background: rgba(74, 222, 128, 0.2);
		color: var(--primary-glow);
		border-color: var(--primary-glow);
	}

	.primary-btn.small,
	.secondary-btn.small {
		min-height: 32px;
		padding: 0 12px;
		font-size: 0.8rem;
	}

	.no-meds {
		padding: 1.5rem;
		text-align: center;
		color: var(--text-muted);
		font-size: 0.85rem;
	}

	/* Medicine name autocomplete wrapper */
	.med-name-autocomplete {
		flex: 1;
		min-width: 0;
	}

	.med-name-autocomplete :global(input) {
		min-height: 32px;
		font-size: 0.9rem;
		font-weight: 600;
	}

	.med-name-autocomplete :global(.suggestions) {
		max-height: 300px;
	}
	/* Add product button */
	.add-product-btn {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		padding: 4px 8px;
		background: rgba(59, 130, 246, 0.2);
		border: none;
		border-radius: var(--radius-pill);
		font-size: 0.65rem;
		font-weight: 700;
		color: #60a5fa;
		cursor: pointer;
		white-space: nowrap;
	}

	.add-product-btn:hover {
		background: rgba(59, 130, 246, 0.3);
	}

	/* Quick Add Modal */
	.modal-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.7);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
		padding: 1rem;
	}

	.modal {
		width: 100%;
		max-width: 400px;
		max-height: 90vh;
		overflow-y: auto;
	}

	.modal.small {
		max-width: 360px;
	}

	.modal-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid var(--border-subtle);
	}

	.modal-header h2 {
		font-size: 1.1rem;
		margin: 0;
	}

	.close-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		background: transparent;
		border: none;
		border-radius: var(--radius-sm);
		color: var(--text-muted);
		cursor: pointer;
	}

	.close-btn:hover {
		background: rgba(255, 255, 255, 0.05);
		color: var(--text-primary);
	}

	.modal-body {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.modal-body .form-group {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}

	.modal-body .form-group label {
		font-size: 0.8rem;
		color: var(--text-secondary);
	}

	.modal-body .form-row {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.75rem;
	}

	.modal-body .form-group.small {
		width: 70px;
	}

	.modal-note {
		font-size: 0.75rem;
		color: var(--text-muted);
		padding: 0.75rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-sm);
		margin: 0;
	}

	.modal-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		padding: 1rem 1.25rem;
		border-top: 1px solid var(--border-subtle);
	}

	/* Product Modal Specific Styles */
	.modal.product-modal {
		max-width: 500px;
	}

	.product-form {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.form-section {
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		padding: 1rem;
	}

	.form-section h3 {
		font-size: 0.9rem;
		margin: 0 0 0.5rem 0;
		color: var(--text-primary);
	}

	.section-hint {
		font-size: 0.75rem;
		color: var(--text-muted);
		margin: 0 0 0.75rem 0;
	}

	.form-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}

	.form-grid .form-group.full {
		grid-column: 1 / -1;
	}

	.form-grid .form-group label {
		font-size: 0.75rem;
		color: var(--text-secondary);
		margin-bottom: 0.25rem;
		display: block;
	}

	.form-grid .form-group input,
	.form-grid .form-group select {
		min-height: 36px;
	}

	/* Prescription Image Preview - Large for readability */
	.prescription-preview {
		margin-bottom: 1rem;
	}

	.preview-container {
		position: relative;
		width: 100%;
		border-radius: var(--radius-md);
		overflow: hidden;
		border: 2px solid var(--border-subtle);
		background: rgba(0, 0, 0, 0.4);
		cursor: pointer;
		transition: all 0.2s ease;
		padding: 0;
	}

	.preview-container:hover {
		border-color: var(--primary-glow);
		box-shadow: 0 0 30px rgba(74, 222, 128, 0.2);
	}

	.preview-image {
		width: 100%;
		min-height: 400px;
		max-height: 600px;
		object-fit: contain;
		background: rgba(0, 0, 0, 0.2);
		display: block;
	}
	
	.preview-container:hover .preview-image {
		opacity: 0.95;
	}

	.preview-overlay {
		position: absolute;
		bottom: 0;
		left: 0;
		right: 0;
		padding: 0.75rem;
		background: linear-gradient(transparent, rgba(0, 0, 0, 0.8));
		display: flex;
		justify-content: center;
		opacity: 0;
		transition: opacity 0.2s ease;
	}

	.preview-container:hover .preview-overlay {
		opacity: 1;
	}

	.preview-expand-btn {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.35rem 0.75rem;
		background: rgba(74, 222, 128, 0.3);
		border: 1px solid rgba(74, 222, 128, 0.5);
		border-radius: var(--radius-sm);
		color: white;
		font-size: 0.75rem;
		font-weight: 600;
	}

	/* Image Lightbox */
	.lightbox {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.9);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 2000;
		padding: 2rem;
	}

	.lightbox img {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
	}

	.lightbox-close {
		position: absolute;
		top: 1rem;
		right: 1rem;
		width: 40px;
		height: 40px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(255, 255, 255, 0.1);
		border: none;
		border-radius: 50%;
		color: white;
		cursor: pointer;
	}

	.lightbox-close:hover {
		background: rgba(255, 255, 255, 0.2);
	}
</style>
