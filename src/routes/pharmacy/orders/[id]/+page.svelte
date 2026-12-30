<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { formatCurrency } from '$lib/currency';

	let { data, form } = $props<{
		data: {
			order: any;
			settings: { currencyCode: string; usdToCurrencyRate: number };
			itemsWithProducts: Array<{
				item: any;
				product: any | null;
			}>;
		};
		form: { success?: boolean; message?: string; error?: string } | null;
	}>();

	let isProcessing = $state(false);
	let showReceiveModal = $state(false);
	let showConfirmCancel = $state(false);

	// Receive form state for each item - comprehensive unit-based pricing
	type ReceiveFormItem = {
		itemId: number;
		productId: number;
		productName: string;
		strength: string | null;
		dosageForm: string | null;
		
		// Quantity & Unit
		quantityOrdered: number;
		quantityReceived: number;
		receivedUnit: 'unit' | 'primary_pack' | 'box';
		orderUnit: 'unit' | 'primary_pack' | 'box';  // From order
		
		// Packaging structure
		baseUnit: string;
		primaryPackName: string | null;
		unitsPerPrimaryPack: number;
		primaryPacksPerBox: number;
		
		// Purchase price (per received unit)
		purchasePricePerReceivedUnit: number;
		
		// Calculated purchase prices (read-only, computed)
		purchasePricePerBase: number;
		purchasePricePerPrimary: number;
		purchasePricePerBox: number;
		
		// Selling prices (user-editable)
		sellingPricePerBase: number;
		sellingPricePerPrimary: number;
		sellingPricePerBox: number;
		
		// Batch info
		batchNumber: string;
		expiryDate: string;
		
		// Flags
		isNewProduct: boolean;
	};

	let receiveItems = $state<ReceiveFormItem[]>([]);

	function initReceiveForm() {
		receiveItems = data.itemsWithProducts.map(({ item, product }: { item: any; product: any }) => {
			const isNewProduct = !product || product.purchasePrice === 0;
			const orderUnit = mapOrderUnit(item.orderUnit || 'box');
			const baseUnit = product?.baseUnit || getDefaultBaseUnit(product?.dosageForm || item.dosageForm);
			const primaryPackName = product?.primaryPackName || getDefaultPrimaryPack(baseUnit);
			const unitsPerPrimaryPack = product?.unitsPerPrimaryPack || 10;
			const primaryPacksPerBox = product?.primaryPacksPerBox || 10;
			const unitsPerBox = unitsPerPrimaryPack * primaryPacksPerBox;
			
			// Get the ordered unit price as the default purchase price
			const purchasePricePerOrderUnit = item.unitPrice || 0;
			
			// Calculate purchase prices at all levels based on order unit
			let purchasePricePerBase = 0;
			let purchasePricePerPrimary = 0;
			let purchasePricePerBox = 0;
			
			switch (orderUnit) {
				case 'box':
					purchasePricePerBox = purchasePricePerOrderUnit;
					purchasePricePerPrimary = purchasePricePerBox / primaryPacksPerBox;
					purchasePricePerBase = purchasePricePerBox / unitsPerBox;
					break;
				case 'primary_pack':
					purchasePricePerPrimary = purchasePricePerOrderUnit;
					purchasePricePerBase = purchasePricePerPrimary / unitsPerPrimaryPack;
					purchasePricePerBox = purchasePricePerPrimary * primaryPacksPerBox;
					break;
				case 'unit':
				default:
					purchasePricePerBase = purchasePricePerOrderUnit;
					purchasePricePerPrimary = purchasePricePerBase * unitsPerPrimaryPack;
					purchasePricePerBox = purchasePricePerBase * unitsPerBox;
					break;
			}
			
			return {
				itemId: item.id,
				productId: item.productId,
				productName: item.productName || product?.brandName || 'Unknown',
				strength: item.productStrength || product?.strength || null,
				dosageForm: product?.dosageForm || null,
				
				// Quantity - start with ordered amount
				quantityOrdered: item.quantityOrdered,
				quantityReceived: item.quantityOrdered - (item.quantityReceived || 0),
				receivedUnit: orderUnit,
				orderUnit: orderUnit,
				
				// Packaging
				baseUnit,
				primaryPackName,
				unitsPerPrimaryPack,
				primaryPacksPerBox,
				
				// Pricing
				purchasePricePerReceivedUnit: purchasePricePerOrderUnit,
				purchasePricePerBase,
				purchasePricePerPrimary,
				purchasePricePerBox,
				
				// Selling prices - user needs to set these (blank by default)
				sellingPricePerBase: 0,
				sellingPricePerPrimary: 0,
				sellingPricePerBox: 0,
				
				// Batch info
				batchNumber: item.batchNumber || '',
				expiryDate: item.expiryDate ? new Date(item.expiryDate).toISOString().split('T')[0] : getDefaultExpiry(),
				
				// Flags
				isNewProduct
			};
		});
		showReceiveModal = true;
	}
	
	function mapOrderUnit(unit: string): 'unit' | 'primary_pack' | 'box' {
		switch (unit) {
			case 'box': return 'box';
			case 'primary_pack':
			case 'strip': return 'primary_pack';
			case 'unit':
			default: return 'unit';
		}
	}

	function getDefaultExpiry(): string {
		const date = new Date();
		date.setFullYear(date.getFullYear() + 2);
		return date.toISOString().split('T')[0];
	}

	function getDefaultBaseUnit(dosageForm: string | null): string {
		if (!dosageForm) return 'piece';
		const form = dosageForm.toLowerCase();
		if (form.includes('tablet')) return 'tablet';
		if (form.includes('capsule')) return 'capsule';
		if (form.includes('syrup') || form.includes('suspension')) return 'bottle';
		if (form.includes('cream') || form.includes('ointment') || form.includes('gel')) return 'tube';
		if (form.includes('injection') || form.includes('vial')) return 'vial';
		if (form.includes('drop')) return 'bottle';
		if (form.includes('inhaler')) return 'inhaler';
		return 'piece';
	}

	function getDefaultPrimaryPack(dosageForm: string | null): string {
		if (!dosageForm) return '';
		const form = dosageForm.toLowerCase();
		if (form.includes('tablet') || form.includes('capsule')) return 'strip';
		return '';
	}

	function isCountableUnit(baseUnit: string): boolean {
		return ['tablet', 'capsule'].includes(baseUnit);
	}
	
	function hasPrimaryPack(baseUnit: string): boolean {
		return ['tablet', 'capsule', 'sachet', 'suppository', 'patch'].includes(baseUnit);
	}

	// Recalculate purchase prices when user changes packaging or purchase price
	function recalculatePurchasePrices(index: number) {
		const item = receiveItems[index];
		const unitsPerBox = item.unitsPerPrimaryPack * item.primaryPacksPerBox;
		
		// Calculate based on received unit's price
		switch (item.receivedUnit) {
			case 'box':
				item.purchasePricePerBox = item.purchasePricePerReceivedUnit;
				item.purchasePricePerPrimary = item.purchasePricePerBox / item.primaryPacksPerBox;
				item.purchasePricePerBase = item.purchasePricePerBox / unitsPerBox;
				break;
			case 'primary_pack':
				item.purchasePricePerPrimary = item.purchasePricePerReceivedUnit;
				item.purchasePricePerBase = item.purchasePricePerPrimary / item.unitsPerPrimaryPack;
				item.purchasePricePerBox = item.purchasePricePerPrimary * item.primaryPacksPerBox;
				break;
			case 'unit':
			default:
				item.purchasePricePerBase = item.purchasePricePerReceivedUnit;
				item.purchasePricePerPrimary = item.purchasePricePerBase * item.unitsPerPrimaryPack;
				item.purchasePricePerBox = item.purchasePricePerBase * unitsPerBox;
				break;
		}
		
		receiveItems = [...receiveItems];
	}
	
	// Calculate total base units for display
	function getTotalBaseUnits(item: ReceiveFormItem): number {
		const unitsPerBox = item.unitsPerPrimaryPack * item.primaryPacksPerBox;
		switch (item.receivedUnit) {
			case 'box': return item.quantityReceived * unitsPerBox;
			case 'primary_pack': return item.quantityReceived * item.unitsPerPrimaryPack;
			case 'unit': return item.quantityReceived;
			default: return item.quantityReceived;
		}
	}
	
	// Calculate margin percentage
	function getMargin(cost: number, sell: number): string {
		if (cost <= 0 || sell <= 0) return '-';
		const margin = ((sell - cost) / cost) * 100;
		return margin.toFixed(1) + '%';
	}
	
	// Get label for unit type
	function getUnitLabel(unit: 'unit' | 'primary_pack' | 'box', item: ReceiveFormItem): string {
		switch (unit) {
			case 'box': return 'Box';
			case 'primary_pack': return item.primaryPackName || 'Strip';
			case 'unit': return capitalizeFirst(item.baseUnit);
		}
	}
	
	function capitalizeFirst(str: string): string {
		return str.charAt(0).toUpperCase() + str.slice(1);
	}

	function formatDate(date: Date | string | null): string {
		if (!date) return '-';
		const d = new Date(date);
		return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
	}

	function formatDateTime(date: Date | string | null): string {
		if (!date) return '-';
		const d = new Date(date);
		return d.toLocaleString('en-US', { 
			year: 'numeric', 
			month: 'short', 
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function getStatusClass(status: string): string {
		switch (status) {
			case 'draft': return 'muted';
			case 'ordered': return 'info';
			case 'partial': return 'warning';
			case 'received': return 'success';
			case 'cancelled': return 'error';
			default: return '';
		}
	}

	function canEdit(status: string): boolean {
		return status === 'draft';
	}

	function canSubmit(status: string): boolean {
		return status === 'draft';
	}

	function canReceive(status: string): boolean {
		return status === 'ordered' || status === 'partial';
	}

	function canCancel(status: string): boolean {
		return status === 'draft' || status === 'ordered';
	}
	
	// Get display label for order unit from the item
	function getOrderUnitDisplay(item: any): string {
		const unit = item.orderUnit || 'box';
		switch (unit) {
			case 'box': return 'Box';
			case 'primary_pack': return 'Strip';
			case 'unit': return 'Unit';
			default: return capitalizeFirst(unit);
		}
	}

	function buildReceivePayload() {
		return receiveItems.map(item => ({
			itemId: item.itemId,
			productId: item.productId,
			
			// Receiving details
			quantityReceived: item.quantityReceived,
			receivedUnit: item.receivedUnit,
			batchNumber: item.batchNumber,
			expiryDate: item.expiryDate,
			
			// Purchase price per received unit
			purchasePricePerReceivedUnit: item.purchasePricePerReceivedUnit,
			
			// Selling prices at each level
			sellingPricePerBase: item.sellingPricePerBase,
			sellingPricePerPrimary: item.sellingPricePerPrimary,
			sellingPricePerBox: item.sellingPricePerBox,
			
			// Packaging structure
			baseUnit: item.baseUnit,
			primaryPackName: item.primaryPackName,
			unitsPerPrimaryPack: item.unitsPerPrimaryPack,
			primaryPacksPerBox: item.primaryPacksPerBox
		}));
	}
</script>

<svelte:head>
	<title>Order {data.order.orderNumber} - Pharmacy</title>
</svelte:head>

<div class="order-detail-page">
	<header class="page-header">
		<div class="header-content">
			<a href="/pharmacy/orders" class="back-link">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<polyline points="15 18 9 12 15 6"></polyline>
				</svg>
				Back to Orders
			</a>
			<div class="header-row">
				<h1>{data.order.orderNumber}</h1>
				<span class="status-pill {getStatusClass(data.order.status)}">{data.order.status}</span>
			</div>
		</div>
	</header>

	{#if form?.error}
		<div class="error-banner">{form.error}</div>
	{/if}

	{#if form?.success && form?.message}
		<div class="success-banner">{form.message}</div>
	{/if}

	<div class="order-layout">
		<!-- Order Info -->
		<section class="info-section glass-panel">
			<h2>Order Information</h2>
			
			<div class="info-grid">
				<div class="info-item">
					<span class="info-label">Supplier</span>
					<span class="info-value">{data.order.supplierName}</span>
				</div>
				<div class="info-item">
					<span class="info-label">Order Number</span>
					<span class="info-value">{data.order.orderNumber}</span>
				</div>
				<div class="info-item">
					<span class="info-label">Created</span>
					<span class="info-value">{formatDateTime(data.order.createdAt)}</span>
				</div>
				{#if data.order.orderDate}
					<div class="info-item">
						<span class="info-label">Ordered</span>
						<span class="info-value">{formatDate(data.order.orderDate)}</span>
					</div>
				{/if}
				{#if data.order.expectedDate}
					<div class="info-item">
						<span class="info-label">Expected Delivery</span>
						<span class="info-value">{formatDate(data.order.expectedDate)}</span>
					</div>
				{/if}
				{#if data.order.receivedDate}
					<div class="info-item">
						<span class="info-label">Received</span>
						<span class="info-value">{formatDate(data.order.receivedDate)}</span>
					</div>
				{/if}
				{#if data.order.notes}
					<div class="info-item full-width">
						<span class="info-label">Notes</span>
						<span class="info-value">{data.order.notes}</span>
					</div>
				{/if}
			</div>
		</section>

		<!-- Order Items -->
		<section class="items-section glass-panel">
			<div class="section-header">
				<h2>Order Items ({data.order.items?.length || 0})</h2>
			</div>

			{#if !data.order.items || data.order.items.length === 0}
				<div class="empty-items">
					<p>No items in this order.</p>
				</div>
			{:else}
				<div class="items-table-wrapper">
					<table class="items-table">
						<thead>
							<tr>
								<th>Product</th>
								<th>Qty Ordered</th>
								<th>Qty Received</th>
								<th>Unit Price</th>
								<th>Total</th>
								<th>Batch #</th>
								<th>Expiry</th>
								{#if canEdit(data.order.status)}
									<th></th>
								{/if}
							</tr>
						</thead>
						<tbody>
							{#each data.order.items as item}
								<tr>
									<td class="product-cell">
										<span class="product-name">{item.productName}</span>
										{#if item.productStrength}
											<span class="product-strength">{item.productStrength}</span>
										{/if}
									</td>
									<td>
										<span class="qty-value">{item.quantityOrdered}</span>
										<span class="qty-unit">{getOrderUnitDisplay(item)}{item.quantityOrdered !== 1 ? 's' : ''}</span>
									</td>
									<td class:received={item.quantityReceived > 0}>
										{item.quantityReceived}
										{#if item.quantityReceived > 0}
											<span class="qty-unit">{getOrderUnitDisplay(item)}{item.quantityReceived !== 1 ? 's' : ''}</span>
										{/if}
									</td>
									<td>
										{formatCurrency(item.unitPrice, data.settings)}
										<span class="price-unit">/{getOrderUnitDisplay(item)}</span>
									</td>
									<td class="total-cell">{formatCurrency(item.total, data.settings)}</td>
									<td>{item.batchNumber || '-'}</td>
									<td>{item.expiryDate ? formatDate(item.expiryDate) : '-'}</td>
									{#if canEdit(data.order.status)}
										<td>
											<form method="POST" action="?/deleteItem" use:enhance={() => {
												return async ({ update }) => {
													await update();
													await invalidateAll();
												};
											}}>
												<input type="hidden" name="itemId" value={item.id} />
												<button type="submit" class="delete-btn" title="Remove item">
													<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
														<polyline points="3 6 5 6 21 6"></polyline>
														<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
													</svg>
												</button>
											</form>
										</td>
									{/if}
								</tr>
							{/each}
						</tbody>
						<tfoot>
							<tr>
								<td colspan={canEdit(data.order.status) ? 4 : 4}></td>
								<td class="total-label">Total:</td>
								<td class="grand-total" colspan="3">
									{formatCurrency(data.order.total, data.settings)}
								</td>
							</tr>
						</tfoot>
					</table>
				</div>
			{/if}
		</section>

		<!-- Actions -->
		<section class="actions-section glass-panel">
			<h2>Actions</h2>

			<div class="actions-grid">
				{#if canSubmit(data.order.status)}
					<form method="POST" action="?/updateStatus" use:enhance={() => {
						isProcessing = true;
						return async ({ update }) => {
							await update();
							isProcessing = false;
							await invalidateAll();
						};
					}}>
						<input type="hidden" name="status" value="ordered" />
						<button type="submit" class="action-btn submit" disabled={isProcessing || !data.order.items?.length}>
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M22 2L11 13"></path>
								<path d="M22 2L15 22l-4-9l-9-4l22-7z"></path>
							</svg>
							Submit Order
						</button>
					</form>
				{/if}

				{#if canReceive(data.order.status)}
					<button class="action-btn receive" onclick={initReceiveForm}>
						<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<polyline points="20 6 9 17 4 12"></polyline>
						</svg>
						Receive Order
					</button>
				{/if}

				{#if canCancel(data.order.status)}
					{#if showConfirmCancel}
						<div class="confirm-box danger">
							<p>Are you sure you want to cancel this order?</p>
							<div class="confirm-actions">
								<button class="secondary-btn" onclick={() => showConfirmCancel = false}>No, Keep It</button>
								<form method="POST" action="?/cancel" use:enhance>
									<button type="submit" class="danger-btn">Yes, Cancel Order</button>
								</form>
							</div>
						</div>
					{:else}
						<button class="action-btn cancel" onclick={() => showConfirmCancel = true}>
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<circle cx="12" cy="12" r="10"></circle>
								<line x1="15" y1="9" x2="9" y2="15"></line>
								<line x1="9" y1="9" x2="15" y2="15"></line>
							</svg>
							Cancel Order
						</button>
					{/if}
				{/if}

				{#if data.order.status === 'received'}
					<div class="status-message success">
						<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
							<polyline points="22 4 12 14.01 9 11.01"></polyline>
						</svg>
						Order received and stock updated
					</div>
				{/if}

				{#if data.order.status === 'cancelled'}
					<div class="status-message error">
						<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<circle cx="12" cy="12" r="10"></circle>
							<line x1="15" y1="9" x2="9" y2="15"></line>
							<line x1="9" y1="9" x2="15" y2="15"></line>
						</svg>
						This order has been cancelled
					</div>
				{/if}
			</div>
		</section>
	</div>
</div>

<!-- Receive Modal - Unit-Based Pricing -->
{#if showReceiveModal}
	<div class="modal-overlay" role="dialog" aria-modal="true" onclick={() => showReceiveModal = false} onkeydown={(e) => e.key === 'Escape' && (showReceiveModal = false)}>
		<div class="modal receive-modal large" onclick={(e) => e.stopPropagation()}>
			<div class="modal-header">
				<h2>Receive Order Items</h2>
				<button class="close-btn" onclick={() => showReceiveModal = false}>
					<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<line x1="18" y1="6" x2="6" y2="18"></line>
						<line x1="6" y1="6" x2="18" y2="18"></line>
					</svg>
				</button>
			</div>

			<div class="modal-body">
				<p class="modal-intro">Review packaging structure and set selling prices for each item.</p>

				<div class="receive-items">
					{#each receiveItems as item, i (item.itemId)}
						<div class="receive-item" class:new-product={item.isNewProduct}>
							<div class="item-header">
								<div class="item-title">
									<span class="item-name">{item.productName}</span>
									{#if item.strength}
										<span class="item-strength">{item.strength}</span>
									{/if}
									{#if item.dosageForm}
										<span class="item-form">{item.dosageForm}</span>
									{/if}
									{#if item.isNewProduct}
										<span class="badge new">New Product</span>
									{/if}
								</div>
							</div>

							<div class="item-form">
								<!-- SECTION 1: Quantity & Batch -->
								<div class="section">
									<h4>Quantity & Batch</h4>
									<div class="form-row">
										<div class="form-group qty-group">
											<label>Quantity</label>
											<div class="qty-with-unit">
												<input 
													type="number" 
													min="0" 
													step="0.5"
													bind:value={item.quantityReceived}
													class="glass-input"
												/>
												<span class="unit-label">{getUnitLabel(item.receivedUnit, item)}s</span>
											</div>
											<span class="hint">Ordered: {item.quantityOrdered} {getUnitLabel(item.orderUnit, item)}s</span>
										</div>

										<div class="form-group">
											<label>Batch Number</label>
											<input 
												type="text" 
												bind:value={item.batchNumber}
												placeholder="Auto-generated if empty"
												class="glass-input"
											/>
										</div>

										<div class="form-group">
											<label>Expiry Date</label>
											<input 
												type="date" 
												bind:value={item.expiryDate}
												class="glass-input"
											/>
										</div>
									</div>
								</div>

								<!-- SECTION 2: Packaging Structure -->
								<div class="section packaging">
									<h4>Packaging Structure</h4>
									<div class="form-row">
										<div class="form-group">
											<label>Base Unit</label>
											<select 
												bind:value={item.baseUnit} 
												class="glass-input"
												onchange={() => {
													item.primaryPackName = hasPrimaryPack(item.baseUnit) 
														? (item.primaryPackName || 'strip') 
														: null;
													recalculatePurchasePrices(i);
												}}
											>
												<option value="tablet">Tablet</option>
												<option value="capsule">Capsule</option>
												<option value="bottle">Bottle</option>
												<option value="tube">Tube</option>
												<option value="vial">Vial</option>
												<option value="ampoule">Ampoule</option>
												<option value="sachet">Sachet</option>
												<option value="inhaler">Inhaler</option>
												<option value="piece">Piece</option>
											</select>
										</div>

										{#if hasPrimaryPack(item.baseUnit)}
											<div class="form-group">
												<label>Primary Pack</label>
												<select bind:value={item.primaryPackName} class="glass-input">
													<option value="strip">Strip</option>
													<option value="blister">Blister</option>
													<option value="pack">Pack</option>
												</select>
											</div>

											<div class="form-group">
												<label>{capitalizeFirst(item.baseUnit)}s per {item.primaryPackName || 'pack'}</label>
												<input 
													type="number" 
													min="1"
													bind:value={item.unitsPerPrimaryPack}
													onchange={() => recalculatePurchasePrices(i)}
													class="glass-input"
												/>
											</div>

											<div class="form-group">
												<label>{capitalizeFirst(item.primaryPackName || 'Pack')}s per Box</label>
												<input 
													type="number" 
													min="1"
													bind:value={item.primaryPacksPerBox}
													onchange={() => recalculatePurchasePrices(i)}
													class="glass-input"
												/>
											</div>
										{:else}
											<div class="form-group">
												<label>{capitalizeFirst(item.baseUnit)}s per Box</label>
												<input 
													type="number" 
													min="1"
													bind:value={item.primaryPacksPerBox}
													onchange={() => recalculatePurchasePrices(i)}
													class="glass-input"
												/>
											</div>
										{/if}
									</div>
									
									<!-- Conversion preview -->
									<div class="conversion-preview">
										<span class="label">Total receiving:</span>
										<span class="value">
											{item.quantityReceived} {getUnitLabel(item.receivedUnit, item)}{item.quantityReceived !== 1 ? 's' : ''}
											{#if hasPrimaryPack(item.baseUnit) && item.receivedUnit === 'box'}
												= {Math.round(item.quantityReceived * item.primaryPacksPerBox)} {item.primaryPackName || 'strip'}s
											{/if}
											= <strong>{getTotalBaseUnits(item)} {item.baseUnit}s</strong>
										</span>
									</div>
								</div>

								<!-- SECTION 3: Purchase Pricing -->
								<div class="section pricing">
									<h4>Purchase Price</h4>
									<div class="form-row">
										<div class="form-group">
											<label>Price per {getUnitLabel(item.receivedUnit, item)}</label>
											<input 
												type="number" 
												min="0" 
												step="0.01"
												bind:value={item.purchasePricePerReceivedUnit}
												onchange={() => recalculatePurchasePrices(i)}
												class="glass-input"
											/>
										</div>
									</div>
									
									<div class="calculated-costs">
										<span class="costs-label">Calculated cost:</span>
										<div class="cost-breakdown">
											<span class="cost-item">
												<span class="cost-label">Per {item.baseUnit}:</span>
												<span class="cost-value">{formatCurrency(item.purchasePricePerBase, data.settings)}</span>
											</span>
											{#if hasPrimaryPack(item.baseUnit)}
												<span class="cost-item">
													<span class="cost-label">Per {item.primaryPackName || 'strip'}:</span>
													<span class="cost-value">{formatCurrency(item.purchasePricePerPrimary, data.settings)}</span>
												</span>
											{/if}
											<span class="cost-item">
												<span class="cost-label">Per box:</span>
												<span class="cost-value">{formatCurrency(item.purchasePricePerBox, data.settings)}</span>
											</span>
										</div>
									</div>
								</div>

								<!-- SECTION 4: Selling Prices -->
								<div class="section selling">
									<h4>Selling Prices (per this batch)</h4>
									<div class="selling-prices-grid">
										<div class="form-group">
											<label>Per {item.baseUnit}</label>
											<input 
												type="number" 
												min="0" 
												step="0.01"
												bind:value={item.sellingPricePerBase}
												class="glass-input"
												placeholder="0.00"
											/>
											{#if item.purchasePricePerBase > 0 && item.sellingPricePerBase > 0}
												<span class="margin">{getMargin(item.purchasePricePerBase, item.sellingPricePerBase)}</span>
											{/if}
										</div>

										{#if hasPrimaryPack(item.baseUnit)}
											<div class="form-group">
												<label>Per {item.primaryPackName || 'strip'}</label>
												<input 
													type="number" 
													min="0" 
													step="0.01"
													bind:value={item.sellingPricePerPrimary}
													class="glass-input"
													placeholder="0.00"
												/>
												{#if item.purchasePricePerPrimary > 0 && item.sellingPricePerPrimary > 0}
													<span class="margin">{getMargin(item.purchasePricePerPrimary, item.sellingPricePerPrimary)}</span>
												{/if}
											</div>
										{/if}

										<div class="form-group">
											<label>Per box</label>
											<input 
												type="number" 
												min="0" 
												step="0.01"
												bind:value={item.sellingPricePerBox}
												class="glass-input"
												placeholder="0.00"
											/>
											{#if item.purchasePricePerBox > 0 && item.sellingPricePerBox > 0}
												<span class="margin">{getMargin(item.purchasePricePerBox, item.sellingPricePerBox)}</span>
											{/if}
										</div>
									</div>
								</div>
							</div>
						</div>
					{/each}
				</div>
			</div>

			<div class="modal-footer">
				<button class="secondary-btn" onclick={() => showReceiveModal = false}>Cancel</button>
				<form method="POST" action="?/receive" use:enhance={() => {
					isProcessing = true;
					return async ({ update }) => {
						await update();
						isProcessing = false;
						showReceiveModal = false;
						await invalidateAll();
					};
				}}>
					<input type="hidden" name="items" value={JSON.stringify(buildReceivePayload())} />
					<button type="submit" class="primary-btn" disabled={isProcessing}>
						{isProcessing ? 'Processing...' : 'Receive Items'}
					</button>
				</form>
			</div>
		</div>
	</div>
{/if}

<style>
	.order-detail-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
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

	.header-row {
		display: flex;
		align-items: center;
		gap: 1rem;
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
	}

	.success-banner {
		background: var(--success-bg);
		border: 1px solid var(--success-border);
		color: var(--success-text);
		padding: 1rem;
		border-radius: var(--radius-md);
	}

	.status-pill {
		display: inline-flex;
		align-items: center;
		padding: 0.35rem 0.75rem;
		border-radius: var(--radius-pill);
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: capitalize;
	}

	.status-pill.muted {
		background: rgba(255, 255, 255, 0.1);
		color: var(--text-muted);
	}

	.status-pill.info {
		background: rgba(59, 130, 246, 0.15);
		color: #60a5fa;
	}

	.status-pill.warning {
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	.status-pill.success {
		background: var(--success-bg);
		color: var(--success-text);
	}

	.status-pill.error {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.order-layout {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	/* Info Section */
	.info-section {
		padding: 1.25rem;
	}

	.info-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 1rem;
	}

	.info-item {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}

	.info-item.full-width {
		grid-column: 1 / -1;
	}

	.info-label {
		font-size: 0.72rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.info-value {
		font-size: 0.95rem;
		color: var(--text-primary);
	}

	/* Items Section */
	.items-section {
		padding: 1.25rem;
	}

	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.section-header h2 {
		margin: 0;
	}

	.empty-items {
		text-align: center;
		color: var(--text-muted);
		padding: 2rem;
	}

	.items-table-wrapper {
		overflow-x: auto;
	}

	.items-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}

	.items-table th {
		text-align: left;
		padding: 0.75rem;
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		border-bottom: 1px solid var(--border-subtle);
	}

	.items-table td {
		padding: 0.75rem;
		border-bottom: 1px solid var(--border-subtle);
		color: var(--text-secondary);
	}

	.items-table tbody tr:hover {
		background: rgba(255, 255, 255, 0.02);
	}

	.product-cell {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.product-name {
		font-weight: 600;
		color: var(--text-primary);
	}

	.product-strength {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.total-cell {
		font-weight: 600;
		color: var(--primary-glow);
	}

	td.received {
		color: var(--success-text);
		font-weight: 600;
	}

	.items-table tfoot td {
		border-bottom: none;
		padding-top: 1rem;
	}

	.total-label {
		text-align: right;
		font-weight: 700;
		color: var(--text-primary);
	}

	.grand-total {
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--primary-glow);
	}

	.delete-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		background: transparent;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-muted);
		cursor: pointer;
	}

	.delete-btn:hover {
		color: var(--error-text);
		border-color: var(--error-border);
		background: var(--error-bg);
	}

	/* Actions Section */
	.actions-section {
		padding: 1.25rem;
	}

	.actions-grid {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.action-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 1rem 1.5rem;
		border-radius: var(--radius-md);
		font-size: 1rem;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.2s;
		border: 1px solid var(--border-subtle);
		background: var(--bg-panel);
		color: var(--text-primary);
	}

	.action-btn:hover {
		border-color: var(--border-hover);
	}

	.action-btn.submit {
		background: linear-gradient(135deg, var(--primary-glow) 0%, var(--primary-vibrant) 100%);
		color: var(--bg-page);
		border: none;
		box-shadow: var(--shadow-glow);
	}

	.action-btn.submit:hover {
		transform: translateY(-2px);
		box-shadow: var(--shadow-glow-hover);
	}

	.action-btn.receive {
		background: rgba(74, 222, 128, 0.1);
		border-color: var(--success-border);
		color: var(--success-text);
	}

	.action-btn.receive:hover {
		background: rgba(74, 222, 128, 0.2);
	}

	.action-btn.cancel {
		color: var(--error-text);
	}

	.action-btn.cancel:hover {
		background: var(--error-bg);
		border-color: var(--error-border);
	}

	.action-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
		transform: none;
	}

	.confirm-box {
		padding: 1rem;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
	}

	.confirm-box.danger {
		border-color: var(--error-border);
		background: var(--error-bg);
	}

	.confirm-box p {
		margin: 0 0 1rem;
		color: var(--text-secondary);
	}

	.confirm-actions {
		display: flex;
		gap: 0.75rem;
		justify-content: flex-end;
	}

	.danger-btn {
		background: var(--error-text);
		color: #fff;
		border: none;
		padding: 0.5rem 1rem;
		border-radius: var(--radius-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.status-message {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 1rem;
		border-radius: var(--radius-md);
		font-weight: 600;
	}

	.status-message.success {
		background: var(--success-bg);
		border: 1px solid var(--success-border);
		color: var(--success-text);
	}

	.status-message.error {
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		color: var(--error-text);
	}

	@media (max-width: 768px) {
		.items-table th:nth-child(6),
		.items-table th:nth-child(7),
		.items-table td:nth-child(6),
		.items-table td:nth-child(7) {
			display: none;
		}
	}

	/* Modal Styles */
	.modal-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.7);
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
		padding: 1rem;
	}

	.modal {
		background: var(--bg-panel);
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-lg);
		width: 100%;
		max-width: 900px;
		max-height: 90vh;
		display: flex;
		flex-direction: column;
		box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
	}

	.modal-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 1.25rem;
		border-bottom: 1px solid var(--border-subtle);
	}

	.modal-header h2 {
		margin: 0;
		font-size: 1.25rem;
	}

	.close-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		background: transparent;
		border: none;
		color: var(--text-muted);
		cursor: pointer;
		border-radius: var(--radius-sm);
	}

	.close-btn:hover {
		color: var(--text-primary);
		background: rgba(255, 255, 255, 0.05);
	}

	.modal-body {
		flex: 1;
		overflow-y: auto;
		padding: 1.25rem;
	}

	.modal-intro {
		color: var(--text-secondary);
		margin: 0 0 1.5rem;
	}

	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		padding: 1.25rem;
		border-top: 1px solid var(--border-subtle);
	}

	/* Receive Items */
	.receive-items {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.receive-item {
		padding: 1.25rem;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
	}

	.receive-item.new-product {
		border-color: rgba(59, 130, 246, 0.3);
		background: rgba(59, 130, 246, 0.05);
	}

	.receive-item.price-changed {
		border-color: var(--warning-border);
		background: var(--warning-bg);
	}

	.item-header {
		margin-bottom: 1rem;
	}

	.item-title {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		flex-wrap: wrap;
	}

	.item-name {
		font-weight: 700;
		font-size: 1.1rem;
		color: var(--text-primary);
	}

	.item-strength {
		font-size: 0.9rem;
		color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.1);
		padding: 2px 8px;
		border-radius: var(--radius-sm);
	}

	.badge {
		font-size: 0.7rem;
		font-weight: 700;
		padding: 3px 8px;
		border-radius: var(--radius-sm);
		text-transform: uppercase;
	}

	.badge.new {
		background: rgba(59, 130, 246, 0.15);
		color: #60a5fa;
	}

	.badge.warning {
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	.item-form {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.form-row {
		display: flex;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.form-row.pricing {
		padding-top: 0.5rem;
		border-top: 1px solid var(--border-subtle);
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		flex: 1;
		min-width: 120px;
	}

	.form-group label {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
	}

	.form-group input,
	.form-group select {
		min-height: 36px;
		padding: 0.5rem;
	}

	.hint {
		font-size: 0.75rem;
		color: var(--text-dimmed);
	}

	.hint.warning {
		color: var(--warning-text);
	}

	/* Quantity & Price Display */
	.qty-value {
		font-weight: 600;
	}

	.qty-unit {
		font-size: 0.8rem;
		color: var(--text-muted);
		margin-left: 0.25rem;
	}

	.price-unit {
		font-size: 0.75rem;
		color: var(--text-dimmed);
	}

	/* Modal Large */
	.modal.large {
		max-width: 1000px;
	}

	/* Receive Form Sections */
	.receive-item .section {
		padding: 1rem;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		margin-bottom: 1rem;
	}

	.receive-item .section:last-child {
		margin-bottom: 0;
	}

	.receive-item .section h4 {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-muted);
		text-transform: uppercase;
		margin: 0 0 1rem;
		letter-spacing: 0.03em;
	}

	.receive-item .section.packaging {
		background: rgba(59, 130, 246, 0.03);
		border-color: rgba(59, 130, 246, 0.15);
	}

	.receive-item .section.pricing {
		background: rgba(251, 191, 36, 0.03);
		border-color: rgba(251, 191, 36, 0.15);
	}

	.receive-item .section.selling {
		background: rgba(74, 222, 128, 0.03);
		border-color: rgba(74, 222, 128, 0.15);
	}

	/* Quantity with Unit */
	.qty-with-unit {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.qty-with-unit input {
		width: 80px;
		flex-shrink: 0;
	}

	.qty-with-unit .unit-label {
		font-size: 0.9rem;
		color: var(--text-secondary);
		white-space: nowrap;
	}

	.qty-group {
		flex: 0 0 auto;
		min-width: 180px;
	}

	/* Conversion Preview */
	.conversion-preview {
		margin-top: 1rem;
		padding: 0.75rem 1rem;
		background: rgba(59, 130, 246, 0.08);
		border-radius: var(--radius-sm);
		font-size: 0.85rem;
	}

	.conversion-preview .label {
		color: var(--text-muted);
		margin-right: 0.5rem;
	}

	.conversion-preview .value {
		color: var(--text-primary);
	}

	.conversion-preview strong {
		color: var(--primary-glow);
	}

	/* Calculated Costs */
	.calculated-costs {
		margin-top: 1rem;
		padding: 0.75rem 1rem;
		background: rgba(251, 191, 36, 0.08);
		border-radius: var(--radius-sm);
	}

	.costs-label {
		display: block;
		font-size: 0.75rem;
		color: var(--text-muted);
		margin-bottom: 0.5rem;
		text-transform: uppercase;
	}

	.cost-breakdown {
		display: flex;
		flex-wrap: wrap;
		gap: 1.5rem;
	}

	.cost-item {
		display: flex;
		gap: 0.5rem;
		align-items: center;
	}

	.cost-label {
		font-size: 0.85rem;
		color: var(--text-secondary);
	}

	.cost-value {
		font-weight: 700;
		color: var(--text-primary);
	}

	/* Selling Prices Grid */
	.selling-prices-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 1rem;
	}

	.selling-prices-grid .form-group {
		min-width: 0;
	}

	.selling-prices-grid .margin {
		font-size: 0.75rem;
		color: var(--success-text);
		font-weight: 600;
	}

	/* Item Form Dosage */
	.item-form {
		font-size: 0.85rem;
		color: var(--text-muted);
	}

	@media (max-width: 600px) {
		.modal {
			max-height: 100vh;
			border-radius: 0;
		}

		.form-row {
			flex-direction: column;
		}

		.form-group {
			min-width: 100%;
		}

		.selling-prices-grid {
			grid-template-columns: 1fr;
		}

		.cost-breakdown {
			flex-direction: column;
			gap: 0.5rem;
		}
	}
</style>
