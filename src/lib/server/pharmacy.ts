// Use any type for the sql function to avoid strict neon type issues
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SqlFunction = any;

// ============================================================================
// TYPES
// ============================================================================

export interface Product {
	id: number;
	barcode: string | null;
	sku: string | null;
	brandName: string;
	genericName: string | null;
	dosageForm: string | null;
	strength: string | null;
	
	// Packaging structure (Box is the largest unit - no carton)
	baseUnit: string;                    // 'tablet', 'capsule', 'bottle', 'vial', 'tube', 'piece'
	primaryPackName: string | null;      // 'strip', 'blister', 'bottle', etc.
	unitsPerPrimaryPack: number;         // tablets per strip, 1 for bottles
	primaryPacksPerBox: number;          // strips per box
	// boxesPerCarton removed - Box is now the largest unit
	
	manufacturer: string | null;
	category: string | null;
	
	// Pricing
	// pricingUnit determines what the price refers to:
	// - 'base': price per tablet/capsule/bottle (smallest unit)
	// - 'primary_pack': price per strip/blister (for tablets/capsules)
	pricingUnit: 'base' | 'primary_pack';
	purchasePrice: number;
	sellingPrice: number;
	
	// Reorder level in BASE UNITS
	reorderLevel: number;
	storageLocation: string | null;
	requiresPrescription: boolean;
	status: 'active' | 'discontinued';
	imageUrl: string | null;
	notes: string | null;
	createdBy: number | null;
	createdAt: Date;
	updatedAt: Date;
	
	// Computed fields
	currentStock?: number;  // Always in base units
	
	// Computed packaging info (for display convenience)
	unitsPerBox?: number;   // unitsPerPrimaryPack * primaryPacksPerBox
}

export interface StockBatch {
	id: number;
	productId: number;
	batchNumber: string;
	quantity: number;              // Always in BASE UNITS
	initialQuantity: number;
	expiryDate: Date;
	manufactureDate: Date | null;
	purchasePrice: number | null;  // Legacy - deprecated
	
	// Original receive context (for traceability)
	receivedQuantity: number | null;             // Original qty received (e.g., 2.5)
	receivedUnit: 'unit' | 'primary_pack' | 'box' | null;  // Unit received in
	purchasePricePerReceivedUnit: number | null; // Price per received unit
	
	// Calculated purchase prices (cost at each level)
	purchasePricePerBase: number | null;         // Cost per tablet/bottle
	purchasePricePerPrimary: number | null;      // Cost per strip
	purchasePricePerBox: number | null;          // Cost per box
	
	// User-set selling prices (batch-level pricing)
	sellingPricePerBase: number | null;          // Sell price per tablet/bottle
	sellingPricePerPrimary: number | null;       // Sell price per strip
	sellingPricePerBox: number | null;           // Sell price per box
	
	supplierId: number | null;
	purchaseOrderId: number | null;
	receivedAt: Date;
	createdAt: Date;
}

export interface Supplier {
	id: number;
	name: string;
	contactPerson: string | null;
	phone: string | null;
	email: string | null;
	address: string | null;
	paymentTerms: string | null;
	notes: string | null;
	status: 'active' | 'inactive';
	createdAt: Date;
	updatedAt: Date;
}

export interface Sale {
	id: number;
	invoiceNumber: string;
	prescriptionId: number | null;
	customerName: string | null;
	customerPhone: string | null;
	customerAddress: string | null;
	subtotal: number;
	discount: number;
	tax: number;
	total: number;
	paymentMethod: 'cash' | 'card' | 'mobile' | 'credit' | null;
	amountPaid: number;
	changeGiven: number;
	status: 'pending' | 'pending_fulfillment' | 'completed' | 'refunded' | 'cancelled';
	notes: string | null;
	soldBy: number | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface SaleItem {
	id: number;
	saleId: number;
	productId: number;
	batchId: number | null;
	quantity: number;                                    // Quantity in sale_unit
	saleUnit: 'unit' | 'primary_pack' | 'box';           // What unit was sold
	quantityBaseUnits: number;                           // For inventory tracking
	unitPrice: number;                                   // Price per sale_unit
	discount: number;
	total: number;
	notes: string | null;
	createdAt: Date;
}

export interface PurchaseOrder {
	id: number;
	orderNumber: string;
	supplierId: number;
	status: 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';
	subtotal: number;
	discount: number;
	tax: number;
	total: number;
	notes: string | null;
	orderDate: Date | null;
	expectedDate: Date | null;
	receivedDate: Date | null;
	createdBy: number | null;
	receivedBy: number | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface DashboardMetrics {
	totalProducts: number;
	totalStockValue: number;
	lowStockCount: number;
	expiring30dCount: number;
	expiring60dCount: number;
	expiring90dCount: number;
	expiredCount: number;
	todaySalesCount: number;
	todaySalesTotal: number;
	weekSalesTotal: number;
	monthSalesTotal: number;
	pendingOrdersCount: number;
	pendingFulfillmentCount: number;
	hotSellingProducts: { productId: number; brandName: string; quantity: number }[];
	reorderSuggestions: { productId: number; brandName: string; currentStock: number; reorderLevel: number }[];
}

// ============================================================================
// PRODUCTS
// ============================================================================

export async function getProducts(
	sql: SqlFunction,
	options?: {
		search?: string;
		category?: string;
		status?: 'active' | 'discontinued' | 'all';
		stockStatus?: 'in_stock' | 'low_stock' | 'out_of_stock' | 'all';
		limit?: number;
		offset?: number;
	}
): Promise<{ products: Product[]; total: number }> {
	const { search, category, status = 'active', stockStatus = 'all', limit = 50, offset = 0 } = options || {};

	// Build search pattern for ILIKE
	const searchPattern = search ? `%${search}%` : null;

	// Get products with current stock calculation
	// Using parameterized queries for security
	let products: Record<string, unknown>[];
	let countResult: Record<string, unknown>[];

	if (search) {
		// Search query - includes brand_name, generic_name, and barcode matching
		products = await sql`
			SELECT 
				p.*,
				COALESCE(SUM(sb.quantity), 0)::INTEGER as current_stock
			FROM products p
			LEFT JOIN stock_batches sb ON sb.product_id = p.id AND sb.quantity > 0
			WHERE (${status === 'all'} OR p.status = ${status})
			AND (
				p.brand_name ILIKE ${searchPattern}
				OR p.generic_name ILIKE ${searchPattern}
				OR p.barcode = ${search}
			)
			GROUP BY p.id
			ORDER BY 
				CASE WHEN p.brand_name ILIKE ${search + '%'} THEN 0 ELSE 1 END,
				p.brand_name ASC
			LIMIT ${limit} OFFSET ${offset}
		` as Record<string, unknown>[];

		countResult = await sql`
			SELECT COUNT(DISTINCT p.id)::INTEGER as count
			FROM products p
			WHERE (${status === 'all'} OR p.status = ${status})
			AND (
				p.brand_name ILIKE ${searchPattern}
				OR p.generic_name ILIKE ${searchPattern}
				OR p.barcode = ${search}
			)
		` as Record<string, unknown>[];
	} else {
		// No search - return all products
		products = await sql`
			SELECT 
				p.*,
				COALESCE(SUM(sb.quantity), 0)::INTEGER as current_stock
			FROM products p
			LEFT JOIN stock_batches sb ON sb.product_id = p.id AND sb.quantity > 0
			WHERE (${status === 'all'} OR p.status = ${status})
			GROUP BY p.id
			ORDER BY p.brand_name ASC
			LIMIT ${limit} OFFSET ${offset}
		` as Record<string, unknown>[];

		countResult = await sql`
			SELECT COUNT(DISTINCT p.id)::INTEGER as count
			FROM products p
			WHERE (${status === 'all'} OR p.status = ${status})
		` as Record<string, unknown>[];
	}

	// Apply stock status filter in memory (simpler than complex HAVING clauses)
	let filteredProducts = products.map(rowToProduct);
	
	if (stockStatus === 'out_of_stock') {
		filteredProducts = filteredProducts.filter(p => (p.currentStock ?? 0) === 0);
	} else if (stockStatus === 'low_stock') {
		filteredProducts = filteredProducts.filter(p => {
			const stock = p.currentStock ?? 0;
			return stock > 0 && stock <= p.reorderLevel;
		});
	} else if (stockStatus === 'in_stock') {
		filteredProducts = filteredProducts.filter(p => (p.currentStock ?? 0) > p.reorderLevel);
	}

	return {
		products: filteredProducts,
		total: (countResult[0]?.count as number) || 0
	};
}

export async function getProductById(
	sql: SqlFunction,
	id: number
): Promise<Product | null> {
	const results = await sql`
		SELECT 
			p.*,
			COALESCE(SUM(sb.quantity), 0)::INTEGER as current_stock
		FROM products p
		LEFT JOIN stock_batches sb ON sb.product_id = p.id AND sb.quantity > 0
		WHERE p.id = ${id}
		GROUP BY p.id
	` as Record<string, unknown>[];

	if (results.length === 0) return null;
	return rowToProduct(results[0]);
}

export async function getProductByBarcode(
	sql: SqlFunction,
	barcode: string
): Promise<Product | null> {
	const results = await sql`
		SELECT 
			p.*,
			COALESCE(SUM(sb.quantity), 0)::INTEGER as current_stock
		FROM products p
		LEFT JOIN stock_batches sb ON sb.product_id = p.id AND sb.quantity > 0
		WHERE p.barcode = ${barcode}
		GROUP BY p.id
	` as Record<string, unknown>[];

	if (results.length === 0) return null;
	return rowToProduct(results[0]);
}

export async function createProduct(
	sql: SqlFunction,
	data: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'currentStock' | 'unitsPerBox'>
): Promise<Product> {
	const results = await sql`
		INSERT INTO products (
			barcode, sku, brand_name, generic_name, dosage_form, strength,
			base_unit, primary_pack_name, units_per_primary_pack, primary_packs_per_box,
			manufacturer, category, pricing_unit, purchase_price, selling_price, reorder_level, storage_location,
			requires_prescription, status, image_url, notes, created_by
		) VALUES (
			${data.barcode}, ${data.sku}, ${data.brandName}, ${data.genericName},
			${data.dosageForm}, ${data.strength}, ${data.baseUnit}, ${data.primaryPackName},
			${data.unitsPerPrimaryPack}, ${data.primaryPacksPerBox},
			${data.manufacturer}, ${data.category}, ${data.pricingUnit}, ${data.purchasePrice}, ${data.sellingPrice},
			${data.reorderLevel}, ${data.storageLocation}, ${data.requiresPrescription}, ${data.status},
			${data.imageUrl}, ${data.notes}, ${data.createdBy}
		)
		RETURNING *
	` as Record<string, unknown>[];

	return { ...rowToProduct(results[0]), currentStock: 0 };
}

export async function updateProduct(
	sql: SqlFunction,
	id: number,
	data: Partial<Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'currentStock' | 'unitsPerBox'>>
): Promise<Product | null> {
	// Build update dynamically - for simplicity, update all provided fields
	const results = await sql`
		UPDATE products SET
			barcode = COALESCE(${data.barcode ?? null}, barcode),
			sku = COALESCE(${data.sku ?? null}, sku),
			brand_name = COALESCE(${data.brandName ?? null}, brand_name),
			generic_name = COALESCE(${data.genericName ?? null}, generic_name),
			dosage_form = COALESCE(${data.dosageForm ?? null}, dosage_form),
			strength = COALESCE(${data.strength ?? null}, strength),
			base_unit = COALESCE(${data.baseUnit ?? null}, base_unit),
			primary_pack_name = COALESCE(${data.primaryPackName ?? null}, primary_pack_name),
			units_per_primary_pack = COALESCE(${data.unitsPerPrimaryPack ?? null}, units_per_primary_pack),
			primary_packs_per_box = COALESCE(${data.primaryPacksPerBox ?? null}, primary_packs_per_box),
			manufacturer = COALESCE(${data.manufacturer ?? null}, manufacturer),
			category = COALESCE(${data.category ?? null}, category),
			pricing_unit = COALESCE(${data.pricingUnit ?? null}, pricing_unit),
			purchase_price = COALESCE(${data.purchasePrice ?? null}, purchase_price),
			selling_price = COALESCE(${data.sellingPrice ?? null}, selling_price),
			reorder_level = COALESCE(${data.reorderLevel ?? null}, reorder_level),
			storage_location = COALESCE(${data.storageLocation ?? null}, storage_location),
			requires_prescription = COALESCE(${data.requiresPrescription ?? null}, requires_prescription),
			status = COALESCE(${data.status ?? null}, status),
			image_url = COALESCE(${data.imageUrl ?? null}, image_url),
			notes = COALESCE(${data.notes ?? null}, notes),
			updated_at = NOW()
		WHERE id = ${id}
		RETURNING *
	` as Record<string, unknown>[];

	if (results.length === 0) return null;
	return rowToProduct(results[0]);
}

export async function deleteProduct(
	sql: SqlFunction,
	id: number
): Promise<boolean> {
	const results = await sql`
		DELETE FROM products WHERE id = ${id} RETURNING id
	` as Record<string, unknown>[];
	return results.length > 0;
}

// ============================================================================
// STOCK BATCHES
// ============================================================================

export async function getStockBatches(
	sql: SqlFunction,
	productId: number
): Promise<StockBatch[]> {
	const results = await sql`
		SELECT * FROM stock_batches
		WHERE product_id = ${productId}
		ORDER BY expiry_date ASC
	` as Record<string, unknown>[];

	return results.map(rowToStockBatch);
}

export async function createStockBatch(
	sql: SqlFunction,
	data: Omit<StockBatch, 'id' | 'createdAt'>
): Promise<StockBatch> {
	const results = await sql`
		INSERT INTO stock_batches (
			product_id, batch_number, quantity, initial_quantity, expiry_date,
			manufacture_date, purchase_price, supplier_id, purchase_order_id, received_at
		) VALUES (
			${data.productId}, ${data.batchNumber}, ${data.quantity}, ${data.initialQuantity},
			${data.expiryDate}, ${data.manufactureDate}, ${data.purchasePrice},
			${data.supplierId}, ${data.purchaseOrderId}, ${data.receivedAt}
		)
		RETURNING *
	` as Record<string, unknown>[];

	return rowToStockBatch(results[0]);
}

export async function updateStockBatchQuantity(
	sql: SqlFunction,
	batchId: number,
	quantityChange: number,
	transactionType: string,
	userId: number | null,
	notes?: string
): Promise<void> {
	// Get current batch
	const batches = await sql`SELECT * FROM stock_batches WHERE id = ${batchId}` as Record<string, unknown>[];
	if (batches.length === 0) throw new Error('Batch not found');

	const batch = batches[0];
	const newQuantity = (batch.quantity as number) + quantityChange;

	if (newQuantity < 0) throw new Error('Insufficient stock');

	// Update batch quantity
	await sql`UPDATE stock_batches SET quantity = ${newQuantity} WHERE id = ${batchId}`;

	// Record transaction
	await sql`
		INSERT INTO stock_transactions (
			product_id, batch_id, transaction_type, quantity, balance_after, notes, created_by
		) VALUES (
			${batch.product_id}, ${batchId}, ${transactionType}, ${quantityChange}, ${newQuantity}, ${notes ?? null}, ${userId}
		)
	`;
}

// ============================================================================
// SUPPLIERS
// ============================================================================

export async function getSuppliers(
	sql: SqlFunction,
	status?: 'active' | 'inactive' | 'all'
): Promise<Supplier[]> {
	const results = await sql`
		SELECT * FROM suppliers
		WHERE (${!status || status === 'all' ? 1 : 0} = 1 OR status = ${status ?? null})
		ORDER BY name ASC
	` as Record<string, unknown>[];

	return results.map(rowToSupplier);
}

export async function getSupplierById(
	sql: SqlFunction,
	id: number
): Promise<Supplier | null> {
	const results = await sql`SELECT * FROM suppliers WHERE id = ${id}` as Record<string, unknown>[];
	if (results.length === 0) return null;
	return rowToSupplier(results[0]);
}

export async function createSupplier(
	sql: SqlFunction,
	data: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>
): Promise<Supplier> {
	const results = await sql`
		INSERT INTO suppliers (name, contact_person, phone, email, address, payment_terms, notes, status)
		VALUES (${data.name}, ${data.contactPerson}, ${data.phone}, ${data.email}, ${data.address}, ${data.paymentTerms}, ${data.notes}, ${data.status})
		RETURNING *
	` as Record<string, unknown>[];

	return rowToSupplier(results[0]);
}

export async function updateSupplier(
	sql: SqlFunction,
	id: number,
	data: Partial<Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<Supplier | null> {
	const results = await sql`
		UPDATE suppliers SET
			name = COALESCE(${data.name ?? null}, name),
			contact_person = COALESCE(${data.contactPerson ?? null}, contact_person),
			phone = COALESCE(${data.phone ?? null}, phone),
			email = COALESCE(${data.email ?? null}, email),
			address = COALESCE(${data.address ?? null}, address),
			payment_terms = COALESCE(${data.paymentTerms ?? null}, payment_terms),
			notes = COALESCE(${data.notes ?? null}, notes),
			status = COALESCE(${data.status ?? null}, status),
			updated_at = NOW()
		WHERE id = ${id}
		RETURNING *
	` as Record<string, unknown>[];

	if (results.length === 0) return null;
	return rowToSupplier(results[0]);
}

export async function deleteSupplier(
	sql: SqlFunction,
	id: number
): Promise<boolean> {
	const results = await sql`
		DELETE FROM suppliers WHERE id = ${id} RETURNING id
	` as Record<string, unknown>[];
	return results.length > 0;
}

// ============================================================================
// SALES
// ============================================================================

export async function createSale(
	sql: SqlFunction,
	data: {
		prescriptionId?: number;
		customerName?: string;
		customerPhone?: string;
		customerAddress?: string;
		status?: 'pending' | 'pending_fulfillment' | 'completed';
		soldBy?: number;
		notes?: string;
	}
): Promise<Sale> {
	// Generate invoice number
	const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
	const countResult = await sql`
		SELECT COUNT(*)::INTEGER as count FROM sales WHERE DATE(created_at) = CURRENT_DATE
	` as Record<string, unknown>[];
	const count = ((countResult[0]?.count as number) || 0) + 1;
	const invoiceNumber = `INV-${dateStr}-${String(count).padStart(4, '0')}`;

	const results = await sql`
		INSERT INTO sales (
			invoice_number, prescription_id, customer_name, customer_phone, customer_address,
			status, sold_by, notes
		) VALUES (
			${invoiceNumber}, ${data.prescriptionId ?? null}, ${data.customerName ?? null},
			${data.customerPhone ?? null}, ${data.customerAddress ?? null},
			${data.status ?? 'pending'}, ${data.soldBy ?? null}, ${data.notes ?? null}
		)
		RETURNING *
	` as Record<string, unknown>[];

	return rowToSale(results[0]);
}

export async function addSaleItem(
	sql: SqlFunction,
	saleId: number,
	data: {
		productId: number;
		batchId?: number;
		quantity: number;                                    // Quantity in sale_unit
		unitPrice: number;                                   // Price per sale_unit
		saleUnit?: 'unit' | 'primary_pack' | 'box';          // What unit is being sold
		quantityBaseUnits?: number;                          // Pre-calculated base units
		discount?: number;
	}
): Promise<SaleItem> {
	const saleUnit = data.saleUnit || 'unit';
	const quantityBaseUnits = data.quantityBaseUnits || data.quantity;
	const total = data.quantity * data.unitPrice - (data.discount || 0);

	const results = await sql`
		INSERT INTO sale_items (sale_id, product_id, batch_id, quantity, sale_unit, quantity_base_units, unit_price, discount, total)
		VALUES (${saleId}, ${data.productId}, ${data.batchId ?? null}, ${data.quantity}, ${saleUnit}, ${quantityBaseUnits}, ${data.unitPrice}, ${data.discount ?? 0}, ${total})
		RETURNING *
	` as Record<string, unknown>[];

	// Update sale totals
	await updateSaleTotals(sql, saleId);

	return rowToSaleItem(results[0]);
}

async function updateSaleTotals(sql: SqlFunction, saleId: number): Promise<void> {
	await sql`
		UPDATE sales SET
			subtotal = (SELECT COALESCE(SUM(quantity * unit_price), 0) FROM sale_items WHERE sale_id = ${saleId}),
			discount = (SELECT COALESCE(SUM(discount), 0) FROM sale_items WHERE sale_id = ${saleId}),
			total = (SELECT COALESCE(SUM(total), 0) FROM sale_items WHERE sale_id = ${saleId}),
			updated_at = NOW()
		WHERE id = ${saleId}
	`;
}

export async function completeSale(
	sql: SqlFunction,
	saleId: number,
	paymentMethod: 'cash' | 'card' | 'mobile' | 'credit',
	amountPaid: number,
	userId: number | null
): Promise<Sale | null> {
	// Get sale with items
	const sales = await sql`SELECT * FROM sales WHERE id = ${saleId}` as Record<string, unknown>[];
	if (sales.length === 0) return null;

	const sale = sales[0];
	const total = sale.total as number;
	const changeGiven = amountPaid - total;

	// Deduct stock for each item (always in base units)
	const items = await sql`SELECT * FROM sale_items WHERE sale_id = ${saleId}` as Record<string, unknown>[];
	
	for (const item of items) {
		// Use quantity_base_units for deduction (falls back to quantity if not set)
		const quantityToDeduct = (item.quantity_base_units as number) || (item.quantity as number);
		
		if (item.batch_id) {
			// Deduct from specific batch
			await updateStockBatchQuantity(
				sql,
				item.batch_id as number,
				-quantityToDeduct,
				'sale',
				userId,
				`Sale ${sale.invoice_number}`
			);
		} else {
			// FEFO: Deduct from earliest expiring batches
			let remaining = quantityToDeduct;
			const batches = await sql`
				SELECT * FROM stock_batches 
				WHERE product_id = ${item.product_id} AND quantity > 0
				ORDER BY expiry_date ASC
			` as Record<string, unknown>[];

			for (const batch of batches) {
				if (remaining <= 0) break;
				const deductQty = Math.min(remaining, batch.quantity as number);
				await updateStockBatchQuantity(
					sql,
					batch.id as number,
					-deductQty,
					'sale',
					userId,
					`Sale ${sale.invoice_number}`
				);
				remaining -= deductQty;
			}
		}
	}

	// Update sale status
	const results = await sql`
		UPDATE sales SET
			status = 'completed',
			payment_method = ${paymentMethod},
			amount_paid = ${amountPaid},
			change_given = ${changeGiven},
			updated_at = NOW()
		WHERE id = ${saleId}
		RETURNING *
	` as Record<string, unknown>[];

	return rowToSale(results[0]);
}

export async function getSales(
	sql: SqlFunction,
	options?: {
		status?: string;
		startDate?: Date;
		endDate?: Date;
		limit?: number;
		offset?: number;
	}
): Promise<{ sales: Sale[]; total: number }> {
	const { status, startDate, endDate, limit = 50, offset = 0 } = options || {};

	const results = await sql`
		SELECT * FROM sales
		WHERE (${status ?? null}::TEXT IS NULL OR status = ${status ?? null})
		AND (${startDate ?? null}::DATE IS NULL OR DATE(created_at) >= ${startDate ?? null})
		AND (${endDate ?? null}::DATE IS NULL OR DATE(created_at) <= ${endDate ?? null})
		ORDER BY created_at DESC
		LIMIT ${limit} OFFSET ${offset}
	` as Record<string, unknown>[];

	const countResult = await sql`
		SELECT COUNT(*)::INTEGER as count FROM sales
		WHERE (${status ?? null}::TEXT IS NULL OR status = ${status ?? null})
	` as Record<string, unknown>[];

	return {
		sales: results.map(rowToSale),
		total: (countResult[0]?.count as number) || 0
	};
}

export async function getSaleById(sql: SqlFunction, id: number): Promise<Sale | null> {
	const results = await sql`
		SELECT * FROM sales WHERE id = ${id}
	` as Record<string, unknown>[];

	if (results.length === 0) return null;
	return rowToSale(results[0]);
}

export interface SaleItemWithProduct extends SaleItem {
	brandName: string;
	genericName: string | null;
	strength: string | null;
	dosageForm: string | null;
	baseUnit: string;
}

export async function getSaleItems(sql: SqlFunction, saleId: number): Promise<SaleItemWithProduct[]> {
	const results = await sql`
		SELECT 
			si.*,
			p.brand_name,
			p.generic_name,
			p.strength,
			p.dosage_form,
			p.base_unit
		FROM sale_items si
		JOIN products p ON si.product_id = p.id
		WHERE si.sale_id = ${saleId}
		ORDER BY si.id
	` as Record<string, unknown>[];

	return results.map(row => ({
		...rowToSaleItem(row),
		brandName: row.brand_name as string,
		genericName: row.generic_name as string | null,
		strength: row.strength as string | null,
		dosageForm: row.dosage_form as string | null,
		baseUnit: row.base_unit as string
	}));
}

// ============================================================================
// DASHBOARD METRICS
// ============================================================================

export async function getDashboardMetrics(sql: SqlFunction): Promise<DashboardMetrics> {
	// Total products
	const productsResult = await sql`
		SELECT COUNT(*)::INTEGER as count FROM products WHERE status = 'active'
	` as Record<string, unknown>[];

	// Stock value
	const stockValueResult = await sql`
		SELECT COALESCE(SUM(sb.quantity * p.purchase_price), 0)::NUMERIC as value
		FROM stock_batches sb
		JOIN products p ON sb.product_id = p.id
		WHERE sb.quantity > 0
	` as Record<string, unknown>[];

	// Low stock count
	const lowStockResult = await sql`
		SELECT COUNT(DISTINCT p.id)::INTEGER as count
		FROM products p
		LEFT JOIN stock_batches sb ON sb.product_id = p.id AND sb.quantity > 0
		WHERE p.status = 'active'
		GROUP BY p.id
		HAVING COALESCE(SUM(sb.quantity), 0) <= p.reorder_level AND COALESCE(SUM(sb.quantity), 0) > 0
	` as Record<string, unknown>[];

	// Expiring counts
	const expiring30d = await sql`
		SELECT COUNT(DISTINCT product_id)::INTEGER as count FROM stock_batches
		WHERE quantity > 0 AND expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + 30
	` as Record<string, unknown>[];

	const expiring60d = await sql`
		SELECT COUNT(DISTINCT product_id)::INTEGER as count FROM stock_batches
		WHERE quantity > 0 AND expiry_date BETWEEN CURRENT_DATE + 31 AND CURRENT_DATE + 60
	` as Record<string, unknown>[];

	const expiring90d = await sql`
		SELECT COUNT(DISTINCT product_id)::INTEGER as count FROM stock_batches
		WHERE quantity > 0 AND expiry_date BETWEEN CURRENT_DATE + 61 AND CURRENT_DATE + 90
	` as Record<string, unknown>[];

	const expired = await sql`
		SELECT COUNT(DISTINCT product_id)::INTEGER as count FROM stock_batches
		WHERE quantity > 0 AND expiry_date < CURRENT_DATE
	` as Record<string, unknown>[];

	// Sales metrics
	const todaySales = await sql`
		SELECT COUNT(*)::INTEGER as count, COALESCE(SUM(total), 0)::NUMERIC as total
		FROM sales WHERE status = 'completed' AND DATE(created_at) = CURRENT_DATE
	` as Record<string, unknown>[];

	const weekSales = await sql`
		SELECT COALESCE(SUM(total), 0)::NUMERIC as total
		FROM sales WHERE status = 'completed' AND created_at >= CURRENT_DATE - 7
	` as Record<string, unknown>[];

	const monthSales = await sql`
		SELECT COALESCE(SUM(total), 0)::NUMERIC as total
		FROM sales WHERE status = 'completed' AND created_at >= CURRENT_DATE - 30
	` as Record<string, unknown>[];

	// Pending counts
	const pendingOrders = await sql`
		SELECT COUNT(*)::INTEGER as count FROM purchase_orders WHERE status IN ('draft', 'ordered', 'partial')
	` as Record<string, unknown>[];

	const pendingFulfillment = await sql`
		SELECT COUNT(*)::INTEGER as count FROM sales WHERE status = 'pending_fulfillment'
	` as Record<string, unknown>[];

	// Hot selling products (last 7 days)
	const hotSelling = await sql`
		SELECT p.id as product_id, p.brand_name, SUM(si.quantity)::INTEGER as quantity
		FROM sale_items si
		JOIN sales s ON si.sale_id = s.id
		JOIN products p ON si.product_id = p.id
		WHERE s.status = 'completed' AND s.created_at >= CURRENT_DATE - 7
		GROUP BY p.id, p.brand_name
		ORDER BY quantity DESC
		LIMIT 10
	` as Record<string, unknown>[];

	// Reorder suggestions
	const reorderSuggestions = await sql`
		SELECT p.id as product_id, p.brand_name, p.reorder_level,
			COALESCE(SUM(sb.quantity), 0)::INTEGER as current_stock
		FROM products p
		LEFT JOIN stock_batches sb ON sb.product_id = p.id AND sb.quantity > 0
		WHERE p.status = 'active'
		GROUP BY p.id, p.brand_name, p.reorder_level
		HAVING COALESCE(SUM(sb.quantity), 0) <= p.reorder_level
		ORDER BY COALESCE(SUM(sb.quantity), 0) ASC
		LIMIT 20
	` as Record<string, unknown>[];

	return {
		totalProducts: (productsResult[0]?.count as number) || 0,
		totalStockValue: Number(stockValueResult[0]?.value) || 0,
		lowStockCount: lowStockResult.length || 0,
		expiring30dCount: (expiring30d[0]?.count as number) || 0,
		expiring60dCount: (expiring60d[0]?.count as number) || 0,
		expiring90dCount: (expiring90d[0]?.count as number) || 0,
		expiredCount: (expired[0]?.count as number) || 0,
		todaySalesCount: (todaySales[0]?.count as number) || 0,
		todaySalesTotal: Number(todaySales[0]?.total) || 0,
		weekSalesTotal: Number(weekSales[0]?.total) || 0,
		monthSalesTotal: Number(monthSales[0]?.total) || 0,
		pendingOrdersCount: (pendingOrders[0]?.count as number) || 0,
		pendingFulfillmentCount: (pendingFulfillment[0]?.count as number) || 0,
		hotSellingProducts: hotSelling.map(r => ({
			productId: r.product_id as number,
			brandName: r.brand_name as string,
			quantity: r.quantity as number
		})),
		reorderSuggestions: reorderSuggestions.map(r => ({
			productId: r.product_id as number,
			brandName: r.brand_name as string,
			currentStock: r.current_stock as number,
			reorderLevel: r.reorder_level as number
		}))
	};
}

// ============================================================================
// HELPERS
// ============================================================================

function rowToProduct(row: Record<string, unknown>): Product {
	const unitsPerPrimaryPack = (row.units_per_primary_pack as number) || 1;
	const primaryPacksPerBox = (row.primary_packs_per_box as number) || 1;
	const unitsPerBox = unitsPerPrimaryPack * primaryPacksPerBox;
	
	return {
		id: row.id as number,
		barcode: row.barcode as string | null,
		sku: row.sku as string | null,
		brandName: row.brand_name as string,
		genericName: row.generic_name as string | null,
		dosageForm: row.dosage_form as string | null,
		strength: row.strength as string | null,
		
		// Packaging (Box is largest unit - no carton)
		baseUnit: (row.base_unit as string) || 'piece',
		primaryPackName: row.primary_pack_name as string | null,
		unitsPerPrimaryPack,
		primaryPacksPerBox,
		
		manufacturer: row.manufacturer as string | null,
		category: row.category as string | null,
		
		// Pricing
		pricingUnit: (row.pricing_unit as 'base' | 'primary_pack') || 'base',
		purchasePrice: Number(row.purchase_price),
		sellingPrice: Number(row.selling_price),
		
		reorderLevel: row.reorder_level as number,
		storageLocation: row.storage_location as string | null,
		requiresPrescription: row.requires_prescription as boolean,
		status: row.status as 'active' | 'discontinued',
		imageUrl: row.image_url as string | null,
		notes: row.notes as string | null,
		createdBy: row.created_by as number | null,
		createdAt: row.created_at as Date,
		updatedAt: row.updated_at as Date,
		currentStock: row.current_stock as number | undefined,
		
		// Computed
		unitsPerBox
	};
}

function rowToStockBatch(row: Record<string, unknown>): StockBatch {
	return {
		id: row.id as number,
		productId: row.product_id as number,
		batchNumber: row.batch_number as string,
		quantity: row.quantity as number,
		initialQuantity: row.initial_quantity as number,
		expiryDate: row.expiry_date as Date,
		manufactureDate: row.manufacture_date as Date | null,
		purchasePrice: row.purchase_price ? Number(row.purchase_price) : null,
		
		// Original receive context
		receivedQuantity: row.received_quantity ? Number(row.received_quantity) : null,
		receivedUnit: (row.received_unit as 'unit' | 'primary_pack' | 'box') || null,
		purchasePricePerReceivedUnit: row.purchase_price_per_received_unit ? Number(row.purchase_price_per_received_unit) : null,
		
		// Calculated purchase prices
		purchasePricePerBase: row.purchase_price_per_base ? Number(row.purchase_price_per_base) : null,
		purchasePricePerPrimary: row.purchase_price_per_primary ? Number(row.purchase_price_per_primary) : null,
		purchasePricePerBox: row.purchase_price_per_box ? Number(row.purchase_price_per_box) : null,
		
		// User-set selling prices
		sellingPricePerBase: row.selling_price_per_base ? Number(row.selling_price_per_base) : null,
		sellingPricePerPrimary: row.selling_price_per_primary ? Number(row.selling_price_per_primary) : null,
		sellingPricePerBox: row.selling_price_per_box ? Number(row.selling_price_per_box) : null,
		
		supplierId: row.supplier_id as number | null,
		purchaseOrderId: row.purchase_order_id as number | null,
		receivedAt: row.received_at as Date,
		createdAt: row.created_at as Date
	};
}

function rowToSupplier(row: Record<string, unknown>): Supplier {
	return {
		id: row.id as number,
		name: row.name as string,
		contactPerson: row.contact_person as string | null,
		phone: row.phone as string | null,
		email: row.email as string | null,
		address: row.address as string | null,
		paymentTerms: row.payment_terms as string | null,
		notes: row.notes as string | null,
		status: row.status as 'active' | 'inactive',
		createdAt: row.created_at as Date,
		updatedAt: row.updated_at as Date
	};
}

function rowToSale(row: Record<string, unknown>): Sale {
	return {
		id: row.id as number,
		invoiceNumber: row.invoice_number as string,
		prescriptionId: row.prescription_id as number | null,
		customerName: row.customer_name as string | null,
		customerPhone: row.customer_phone as string | null,
		customerAddress: row.customer_address as string | null,
		subtotal: Number(row.subtotal),
		discount: Number(row.discount),
		tax: Number(row.tax),
		total: Number(row.total),
		paymentMethod: row.payment_method as 'cash' | 'card' | 'mobile' | 'credit' | null,
		amountPaid: Number(row.amount_paid),
		changeGiven: Number(row.change_given),
		status: row.status as Sale['status'],
		notes: row.notes as string | null,
		soldBy: row.sold_by as number | null,
		createdAt: row.created_at as Date,
		updatedAt: row.updated_at as Date
	};
}

function rowToSaleItem(row: Record<string, unknown>): SaleItem {
	return {
		id: row.id as number,
		saleId: row.sale_id as number,
		productId: row.product_id as number,
		batchId: row.batch_id as number | null,
		quantity: Number(row.quantity),
		saleUnit: (row.sale_unit as 'unit' | 'primary_pack' | 'box') || 'unit',
		quantityBaseUnits: (row.quantity_base_units as number) || Number(row.quantity),
		unitPrice: Number(row.unit_price),
		discount: Number(row.discount),
		total: Number(row.total),
		notes: row.notes as string | null,
		createdAt: row.created_at as Date
	};
}

// ============================================================================
// PURCHASE ORDERS
// ============================================================================

export interface PurchaseOrderItem {
	id: number;
	orderId: number;
	productId: number;
	quantityOrdered: number;
	quantityReceived: number;
	orderUnit: 'unit' | 'primary_pack' | 'box';  // What unit the quantity is in
	priceUnit: 'unit' | 'primary_pack' | 'box';  // What unit the price is per
	unitPrice: number;
	total: number;
	batchNumber: string | null;
	expiryDate: Date | null;
	notes: string | null;
	createdAt: Date;
	// Joined fields
	productName?: string;
	productStrength?: string;
}

export interface PurchaseOrderWithDetails extends PurchaseOrder {
	supplierName?: string;
	items?: PurchaseOrderItem[];
}

export async function getPurchaseOrders(
	sql: SqlFunction,
	options?: { status?: string; supplierId?: number; limit?: number; offset?: number }
): Promise<{ orders: PurchaseOrderWithDetails[]; total: number }> {
	const { status, supplierId, limit = 50, offset = 0 } = options || {};

	const results = await sql`
		SELECT 
			po.*,
			s.name as supplier_name
		FROM purchase_orders po
		JOIN suppliers s ON po.supplier_id = s.id
		WHERE (${status ?? null}::TEXT IS NULL OR po.status = ${status ?? null})
		AND (${supplierId ?? null}::BIGINT IS NULL OR po.supplier_id = ${supplierId ?? null})
		ORDER BY po.created_at DESC
		LIMIT ${limit} OFFSET ${offset}
	` as Record<string, unknown>[];

	const countResult = await sql`
		SELECT COUNT(*)::INTEGER as count 
		FROM purchase_orders po
		WHERE (${status ?? null}::TEXT IS NULL OR po.status = ${status ?? null})
		AND (${supplierId ?? null}::BIGINT IS NULL OR po.supplier_id = ${supplierId ?? null})
	` as Record<string, unknown>[];

	return {
		orders: results.map(row => ({
			...rowToPurchaseOrder(row),
			supplierName: row.supplier_name as string
		})),
		total: (countResult[0]?.count as number) || 0
	};
}

export async function getPurchaseOrderById(
	sql: SqlFunction,
	id: number
): Promise<PurchaseOrderWithDetails | null> {
	const results = await sql`
		SELECT 
			po.*,
			s.name as supplier_name
		FROM purchase_orders po
		JOIN suppliers s ON po.supplier_id = s.id
		WHERE po.id = ${id}
	` as Record<string, unknown>[];

	if (results.length === 0) return null;

	const order: PurchaseOrderWithDetails = {
		...rowToPurchaseOrder(results[0]),
		supplierName: results[0].supplier_name as string
	};

	// Get order items
	const items = await sql`
		SELECT 
			poi.*,
			p.brand_name as product_name,
			p.strength as product_strength
		FROM purchase_order_items poi
		JOIN products p ON poi.product_id = p.id
		WHERE poi.order_id = ${id}
		ORDER BY poi.id ASC
	` as Record<string, unknown>[];

	order.items = items.map(rowToPurchaseOrderItem);

	return order;
}

export async function createPurchaseOrder(
	sql: SqlFunction,
	data: { supplierId: number; notes?: string; expectedDate?: Date; createdBy?: number }
): Promise<PurchaseOrder> {
	// Generate order number
	const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
	const countResult = await sql`
		SELECT COUNT(*)::INTEGER as count FROM purchase_orders WHERE DATE(created_at) = CURRENT_DATE
	` as Record<string, unknown>[];
	const count = ((countResult[0]?.count as number) || 0) + 1;
	const orderNumber = `PO-${dateStr}-${String(count).padStart(4, '0')}`;

	const results = await sql`
		INSERT INTO purchase_orders (
			order_number, supplier_id, status, notes, expected_date, created_by
		) VALUES (
			${orderNumber}, ${data.supplierId}, 'draft', ${data.notes ?? null}, 
			${data.expectedDate ?? null}, ${data.createdBy ?? null}
		)
		RETURNING *
	` as Record<string, unknown>[];

	return rowToPurchaseOrder(results[0]);
}

export async function addPurchaseOrderItem(
	sql: SqlFunction,
	orderId: number,
	data: { 
		productId: number; 
		quantityOrdered: number; 
		unitPrice: number; 
		orderUnit?: 'unit' | 'primary_pack' | 'box';  // What unit the quantity is in
		priceUnit?: 'unit' | 'primary_pack' | 'box';  // What unit the price is per
		batchNumber?: string; 
		expiryDate?: Date; 
		notes?: string 
	}
): Promise<void> {
	const total = data.quantityOrdered * data.unitPrice;
	const orderUnit = data.orderUnit || 'box';
	const priceUnit = data.priceUnit || orderUnit;

	await sql`
		INSERT INTO purchase_order_items (
			order_id, product_id, quantity_ordered, unit_price, total, 
			order_unit, price_unit, batch_number, expiry_date, notes
		) VALUES (
			${orderId}, ${data.productId}, ${data.quantityOrdered}, ${data.unitPrice}, ${total},
			${orderUnit}, ${priceUnit}, ${data.batchNumber ?? null}, ${data.expiryDate ?? null}, ${data.notes ?? null}
		)
	`;

	// Update order totals
	await updatePurchaseOrderTotals(sql, orderId);
}

async function updatePurchaseOrderTotals(sql: SqlFunction, orderId: number): Promise<void> {
	await sql`
		UPDATE purchase_orders SET
			subtotal = (SELECT COALESCE(SUM(total), 0) FROM purchase_order_items WHERE order_id = ${orderId}),
			total = (SELECT COALESCE(SUM(total), 0) FROM purchase_order_items WHERE order_id = ${orderId}),
			updated_at = NOW()
		WHERE id = ${orderId}
	`;
}

export async function updatePurchaseOrderStatus(
	sql: SqlFunction,
	id: number,
	status: string
): Promise<void> {
	const orderDate = status === 'ordered' ? new Date() : null;

	await sql`
		UPDATE purchase_orders SET
			status = ${status},
			order_date = COALESCE(${orderDate}, order_date),
			updated_at = NOW()
		WHERE id = ${id}
	`;
}

export type ReceiveItemData = {
	itemId: number;
	productId: number;
	
	// Receiving details
	quantityReceived: number;                      // Quantity in received unit (e.g., 2.5 boxes)
	receivedUnit: 'unit' | 'primary_pack' | 'box'; // Unit being received in
	batchNumber: string;
	expiryDate: string;                            // ISO date string
	
	// Purchase price (per received unit)
	purchasePricePerReceivedUnit: number;          // e.g., 150 BDT per box
	
	// Selling prices (user-set, per level)
	sellingPricePerBase: number;                   // e.g., 2 BDT per tablet
	sellingPricePerPrimary: number;                // e.g., 20 BDT per strip
	sellingPricePerBox: number;                    // e.g., 200 BDT per box
	
	// Packaging info (required for unit conversion)
	baseUnit: string;                              // tablet, capsule, bottle, etc.
	primaryPackName: string | null;                // strip, blister, or null
	unitsPerPrimaryPack: number;                   // tablets per strip
	primaryPacksPerBox: number;                    // strips per box
};

export async function receivePurchaseOrder(
	sql: SqlFunction,
	orderId: number,
	items: ReceiveItemData[],
	receivedBy: number
): Promise<void> {
	// Get the order
	const order = await getPurchaseOrderById(sql, orderId);
	if (!order) throw new Error('Order not found');

	// Process each item
	for (const item of items) {
		// Generate batch number if not provided
		const batchNumber = item.batchNumber || `BATCH-${orderId}-${item.productId}-${Date.now()}`;
		
		// Convert expiry date string to proper format
		const expiryDateStr = item.expiryDate || null;

		// Calculate base units from received quantity
		const unitsPerBox = item.unitsPerPrimaryPack * item.primaryPacksPerBox;
		let baseUnitsReceived: number;
		
		switch (item.receivedUnit) {
			case 'box':
				baseUnitsReceived = Math.round(item.quantityReceived * unitsPerBox);
				break;
			case 'primary_pack':
				baseUnitsReceived = Math.round(item.quantityReceived * item.unitsPerPrimaryPack);
				break;
			case 'unit':
			default:
				baseUnitsReceived = Math.round(item.quantityReceived);
				break;
		}

		// Calculate purchase prices at all levels
		let purchasePricePerBase: number;
		let purchasePricePerPrimary: number;
		let purchasePricePerBox: number;
		
		switch (item.receivedUnit) {
			case 'box':
				purchasePricePerBox = item.purchasePricePerReceivedUnit;
				purchasePricePerPrimary = purchasePricePerBox / item.primaryPacksPerBox;
				purchasePricePerBase = purchasePricePerBox / unitsPerBox;
				break;
			case 'primary_pack':
				purchasePricePerPrimary = item.purchasePricePerReceivedUnit;
				purchasePricePerBase = purchasePricePerPrimary / item.unitsPerPrimaryPack;
				purchasePricePerBox = purchasePricePerPrimary * item.primaryPacksPerBox;
				break;
			case 'unit':
			default:
				purchasePricePerBase = item.purchasePricePerReceivedUnit;
				purchasePricePerPrimary = purchasePricePerBase * item.unitsPerPrimaryPack;
				purchasePricePerBox = purchasePricePerBase * unitsPerBox;
				break;
		}

		// Update product packaging structure
		await sql`
			UPDATE products SET
				base_unit = ${item.baseUnit},
				primary_pack_name = ${item.primaryPackName ?? null},
				units_per_primary_pack = ${item.unitsPerPrimaryPack},
				primary_packs_per_box = ${item.primaryPacksPerBox},
				updated_at = NOW()
			WHERE id = ${item.productId}
		`;

		// Create stock batch with comprehensive pricing
		await sql`
			INSERT INTO stock_batches (
				product_id, batch_number, quantity, initial_quantity, expiry_date,
				received_quantity, received_unit, purchase_price_per_received_unit,
				purchase_price_per_base, purchase_price_per_primary, purchase_price_per_box,
				selling_price_per_base, selling_price_per_primary, selling_price_per_box,
				purchase_price, supplier_id, purchase_order_id, received_at
			) VALUES (
				${item.productId}, 
				${batchNumber}, 
				${baseUnitsReceived}, 
				${baseUnitsReceived},
				${expiryDateStr}::DATE,
				${item.quantityReceived},
				${item.receivedUnit},
				${item.purchasePricePerReceivedUnit},
				${purchasePricePerBase},
				${purchasePricePerPrimary},
				${purchasePricePerBox},
				${item.sellingPricePerBase},
				${item.sellingPricePerPrimary},
				${item.sellingPricePerBox},
				${purchasePricePerBase},
				${order.supplierId}, 
				${orderId}, 
				NOW()
			)
		`;

		// Update purchase order item as received
		await sql`
			UPDATE purchase_order_items SET
				quantity_received = ${item.quantityReceived}
			WHERE id = ${item.itemId}
		`;

		// Record stock transaction (in base units)
		const notes = `Received from PO ${order.orderNumber}: ${item.quantityReceived} ${item.receivedUnit}(s) = ${baseUnitsReceived} ${item.baseUnit}(s)`;
		await sql`
			INSERT INTO stock_transactions (
				product_id, batch_id, transaction_type, quantity, balance_after, notes, created_by
			) VALUES (
				${item.productId}, 
				(SELECT id FROM stock_batches WHERE product_id = ${item.productId} AND batch_number = ${batchNumber} ORDER BY id DESC LIMIT 1),
				'purchase',
				${baseUnitsReceived},
				${baseUnitsReceived},
				${notes},
				${receivedBy}
			)
		`;
	}

	// Check if all items are received
	const unreceived = await sql`
		SELECT COUNT(*)::INTEGER as count 
		FROM purchase_order_items 
		WHERE order_id = ${orderId} AND quantity_received < quantity_ordered
	` as Record<string, unknown>[];

	const status = (unreceived[0]?.count as number) > 0 ? 'partial' : 'received';

	// Update order status
	await sql`
		UPDATE purchase_orders SET
			status = ${status},
			received_date = CASE WHEN ${status} = 'received' THEN CURRENT_DATE ELSE received_date END,
			received_by = ${receivedBy},
			updated_at = NOW()
		WHERE id = ${orderId}
	`;
}

export async function deletePurchaseOrderItem(
	sql: SqlFunction,
	itemId: number
): Promise<number> {
	const result = await sql`
		DELETE FROM purchase_order_items WHERE id = ${itemId}
		RETURNING order_id
	` as Record<string, unknown>[];

	if (result.length > 0) {
		const orderId = result[0].order_id as number;
		await updatePurchaseOrderTotals(sql, orderId);
		return orderId;
	}
	return 0;
}

function rowToPurchaseOrder(row: Record<string, unknown>): PurchaseOrder {
	return {
		id: row.id as number,
		orderNumber: row.order_number as string,
		supplierId: row.supplier_id as number,
		status: row.status as PurchaseOrder['status'],
		subtotal: Number(row.subtotal),
		discount: Number(row.discount),
		tax: Number(row.tax),
		total: Number(row.total),
		notes: row.notes as string | null,
		orderDate: row.order_date as Date | null,
		expectedDate: row.expected_date as Date | null,
		receivedDate: row.received_date as Date | null,
		createdBy: row.created_by as number | null,
		receivedBy: row.received_by as number | null,
		createdAt: row.created_at as Date,
		updatedAt: row.updated_at as Date
	};
}

function rowToPurchaseOrderItem(row: Record<string, unknown>): PurchaseOrderItem {
	return {
		id: row.id as number,
		orderId: row.order_id as number,
		productId: row.product_id as number,
		quantityOrdered: Number(row.quantity_ordered),
		quantityReceived: Number(row.quantity_received),
		orderUnit: (row.order_unit as 'unit' | 'primary_pack' | 'box') || 'box',
		priceUnit: (row.price_unit as 'unit' | 'primary_pack' | 'box') || 'box',
		unitPrice: Number(row.unit_price),
		total: Number(row.total),
		batchNumber: row.batch_number as string | null,
		expiryDate: row.expiry_date as Date | null,
		notes: row.notes as string | null,
		createdAt: row.created_at as Date,
		productName: row.product_name as string | undefined,
		productStrength: row.product_strength as string | undefined
	};
}

// Categories for products
export const PRODUCT_CATEGORIES = [
	'Analgesics',
	'Antibiotics',
	'Antidiabetics',
	'Antihypertensives',
	'Antihistamines',
	'Cardiovascular',
	'Dermatological',
	'Gastrointestinal',
	'Hormones',
	'Respiratory',
	'Vitamins & Supplements',
	'Other'
] as const;

export const DOSAGE_FORMS = [
	'Tablet',
	'Capsule',
	'Syrup',
	'Suspension',
	'Injection',
	'Cream',
	'Ointment',
	'Drops',
	'Inhaler',
	'Suppository',
	'Patch',
	'Gel',
	'Powder',
	'Solution',
	'Other'
] as const;

// Base units - the smallest sellable/countable unit
export const BASE_UNITS = [
	{ value: 'tablet', label: 'Tablet', forForms: ['Tablet'] },
	{ value: 'capsule', label: 'Capsule', forForms: ['Capsule'] },
	{ value: 'bottle', label: 'Bottle', forForms: ['Syrup', 'Suspension', 'Drops', 'Solution'] },
	{ value: 'vial', label: 'Vial', forForms: ['Injection'] },
	{ value: 'ampoule', label: 'Ampoule', forForms: ['Injection'] },
	{ value: 'tube', label: 'Tube', forForms: ['Cream', 'Ointment', 'Gel'] },
	{ value: 'inhaler', label: 'Inhaler', forForms: ['Inhaler'] },
	{ value: 'suppository', label: 'Suppository', forForms: ['Suppository'] },
	{ value: 'patch', label: 'Patch', forForms: ['Patch'] },
	{ value: 'sachet', label: 'Sachet', forForms: ['Powder'] },
	{ value: 'piece', label: 'Piece', forForms: ['Other'] }
] as const;

// Primary pack names - the intermediate packaging between base unit and box
export const PRIMARY_PACK_NAMES = [
	{ value: 'strip', label: 'Strip', forUnits: ['tablet', 'capsule'] },
	{ value: 'blister', label: 'Blister', forUnits: ['tablet', 'capsule'] },
	{ value: 'bottle', label: 'Bottle', forUnits: ['bottle'] },  // bottle is its own primary pack
	{ value: 'vial', label: 'Vial', forUnits: ['vial', 'ampoule'] },
	{ value: 'tube', label: 'Tube', forUnits: ['tube'] },
	{ value: 'pack', label: 'Pack', forUnits: ['patch', 'suppository', 'sachet', 'piece'] },
	{ value: null, label: 'None (sold individually)', forUnits: ['inhaler'] }
] as const;

// Helper to get suggested base unit for a dosage form
export function getSuggestedBaseUnit(dosageForm: string): string {
	const mapping: Record<string, string> = {
		'Tablet': 'tablet',
		'Capsule': 'capsule',
		'Syrup': 'bottle',
		'Suspension': 'bottle',
		'Injection': 'vial',
		'Cream': 'tube',
		'Ointment': 'tube',
		'Drops': 'bottle',
		'Inhaler': 'inhaler',
		'Suppository': 'suppository',
		'Patch': 'patch',
		'Gel': 'tube',
		'Powder': 'sachet',
		'Solution': 'bottle'
	};
	return mapping[dosageForm] || 'piece';
}

// Helper to get suggested primary pack for a base unit
export function getSuggestedPrimaryPack(baseUnit: string): string | null {
	const mapping: Record<string, string | null> = {
		'tablet': 'strip',
		'capsule': 'strip',
		'bottle': null,  // bottle IS the sellable unit
		'vial': null,
		'ampoule': null,
		'tube': null,
		'inhaler': null,
		'suppository': 'pack',
		'patch': 'pack',
		'sachet': 'pack',
		'piece': 'pack'
	};
	return mapping[baseUnit] ?? null;
}

// Helper to get default units per primary pack
export function getDefaultUnitsPerPrimaryPack(baseUnit: string): number {
	const mapping: Record<string, number> = {
		'tablet': 10,    // 10 tablets per strip
		'capsule': 10,   // 10 capsules per strip
		'bottle': 1,     // bottle is individual
		'vial': 1,
		'ampoule': 1,
		'tube': 1,
		'inhaler': 1,
		'suppository': 5,
		'patch': 7,      // weekly pack
		'sachet': 10,
		'piece': 1
	};
	return mapping[baseUnit] || 1;
}

// Helper to calculate total base units from purchase (Box is largest unit - no carton)
export function calculateBaseUnits(
	quantity: number,
	purchaseUnit: 'box' | 'primary_pack' | 'unit',
	product: Pick<Product, 'unitsPerPrimaryPack' | 'primaryPacksPerBox'>
): number {
	const unitsPerBox = product.unitsPerPrimaryPack * product.primaryPacksPerBox;
	
	switch (purchaseUnit) {
		case 'box': return quantity * unitsPerBox;
		case 'primary_pack': return quantity * product.unitsPerPrimaryPack;
		case 'unit': return quantity;
		default: return quantity;
	}
}

// ============================================================================
// PRICING HELPERS
// ============================================================================

/**
 * Get the price per base unit, accounting for pricingUnit setting.
 * Use this when you need the actual per-tablet/per-bottle price.
 */
export function getPricePerBaseUnit(product: Product): { purchase: number; selling: number } {
	if (product.pricingUnit === 'primary_pack' && product.unitsPerPrimaryPack > 1) {
		return {
			purchase: product.purchasePrice / product.unitsPerPrimaryPack,
			selling: product.sellingPrice / product.unitsPerPrimaryPack
		};
	}
	return {
		purchase: product.purchasePrice,
		selling: product.sellingPrice
	};
}

/**
 * Get the label for the pricing unit (what the price is "per").
 */
export function getPricingUnitLabel(product: Product): string {
	if (product.pricingUnit === 'primary_pack' && product.primaryPackName) {
		return product.primaryPackName;
	}
	return product.baseUnit;
}

/**
 * Determine the appropriate pricing unit for a new product based on its base unit.
 * Tablets and capsules should use per-strip pricing; everything else uses per-unit.
 */
export function getDefaultPricingUnit(baseUnit: string): 'base' | 'primary_pack' {
	if (baseUnit === 'tablet' || baseUnit === 'capsule') {
		return 'primary_pack';
	}
	return 'base';
}
