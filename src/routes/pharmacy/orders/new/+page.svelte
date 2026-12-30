<script lang="ts">
	import { enhance } from '$app/forms';
	import { formatCurrency } from '$lib/currency';
	import MedicineAutocomplete from '$lib/MedicineAutocomplete.svelte';

	let { data, form } = $props<{
		data: {
			products: any[];
			suppliers: any[];
			settings: { currencyCode: string; usdToCurrencyRate: number };
			preselectedProduct?: any;
		};
		form: { products?: any[]; error?: string } | null;
	}>();

	type OrderUnit = 'unit' | 'strip' | 'box';

	type OrderItem = {
		id: string; // unique identifier for the item
		brandName: string;
		genericName: string | null;
		strength: string | null;
		dosageForm: string | null;
		company: string | null;
		quantity: number;
		orderUnit: OrderUnit;
		unitPrice: number;
		notes: string;
	};

	let supplierId = $state('');
	let notes = $state('');
	let expectedDate = $state('');
	let searchValue = $state<string | null>(null);
	let items = $state<OrderItem[]>([]);
	let isSubmitting = $state(false);

	// Pre-populate with preselected product
	$effect(() => {
		if (data.preselectedProduct && items.length === 0) {
			items = [{
				id: crypto.randomUUID(),
				brandName: data.preselectedProduct.brandName,
				genericName: data.preselectedProduct.genericName || null,
				strength: data.preselectedProduct.strength || null,
				dosageForm: data.preselectedProduct.dosageForm || null,
				company: data.preselectedProduct.manufacturer || null,
				quantity: 1,
				orderUnit: 'box',
				unitPrice: data.preselectedProduct.purchasePrice || 0,
				notes: ''
			}];
		}
	});

	// Computed values
	let subtotal = $derived(items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));

	function handleMedicineSelect(event: CustomEvent<{
		brand_name: string;
		dosage_form: string | null;
		strength: string | null;
		generic_name: string | null;
		company: string | null;
	}>) {
		const med = event.detail;
		
		// Check if already added (by brand name + strength)
		const existingIndex = items.findIndex(
			item => item.brandName.toLowerCase() === med.brand_name.toLowerCase() &&
			        item.strength === med.strength
		);
		
		if (existingIndex >= 0) {
			// Increment quantity
			items[existingIndex].quantity += 1;
			items = [...items];
		} else {
			// Determine default order unit based on dosage form
			let defaultUnit: OrderUnit = 'box';
			const form = med.dosage_form?.toLowerCase() || '';
			if (form.includes('tablet') || form.includes('capsule')) {
				defaultUnit = 'box';
			} else if (form.includes('syrup') || form.includes('suspension') || form.includes('drops') || form.includes('cream') || form.includes('ointment') || form.includes('gel')) {
				defaultUnit = 'unit';
			}

			items = [...items, {
				id: crypto.randomUUID(),
				brandName: med.brand_name,
				genericName: med.generic_name,
				strength: med.strength,
				dosageForm: med.dosage_form,
				company: med.company,
				quantity: 1,
				orderUnit: defaultUnit,
				unitPrice: 0, // User will enter price
				notes: ''
			}];
		}
		
		// Clear search
		searchValue = null;
	}

	function updateItemQuantity(itemId: string, delta: number) {
		const item = items.find(i => i.id === itemId);
		if (item) {
			const newQty = item.quantity + delta;
			if (newQty <= 0) {
				items = items.filter(i => i.id !== itemId);
			} else {
				item.quantity = newQty;
				items = [...items];
			}
		}
	}

	function removeItem(itemId: string) {
		items = items.filter(i => i.id !== itemId);
	}

	function getUnitLabel(unit: OrderUnit): string {
		switch (unit) {
			case 'unit': return 'Pcs/Bottle';
			case 'strip': return 'Strip';
			case 'box': return 'Box';
		}
	}
</script>

<svelte:head>
	<title>New Purchase Order - Pharmacy</title>
</svelte:head>

<div class="new-order-page">
	<header class="page-header">
		<div class="header-content">
			<a href="/pharmacy/orders" class="back-link">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<polyline points="15 18 9 12 15 6"></polyline>
				</svg>
				Back to Orders
			</a>
			<h1>New Purchase Order</h1>
		</div>
	</header>

	{#if form?.error}
		<div class="error-banner">{form.error}</div>
	{/if}

	<div class="order-layout">
		<!-- Left: Medicine Search & Add Items -->
		<section class="products-section glass-panel">
			<h2>Add Medicines</h2>
			
			<div class="search-wrapper">
				<MedicineAutocomplete 
					value={searchValue}
					placeholder="Search medicines..."
					on:select={handleMedicineSelect}
				/>
			</div>

			<div class="search-hint">
				<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
					<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path>
				</svg>
				<p>Search medicines by name to add to order</p>
				<p class="hint-sub">Medicines are loaded from the static database</p>
			</div>

			{#if items.length > 0}
				<div class="added-summary">
					<span class="count">{items.length} item{items.length > 1 ? 's' : ''} added</span>
				</div>
			{/if}
		</section>

		<!-- Right: Order Details & Items -->
		<section class="order-section glass-panel">
			<h2>Order Details</h2>

			<!-- Supplier & Notes -->
			<div class="order-info-form">
				<div class="form-group">
					<label for="supplier">Supplier *</label>
					<select id="supplier" bind:value={supplierId} class="glass-input" required>
						<option value="">Select Supplier</option>
						{#each data.suppliers as supplier}
							<option value={supplier.id}>{supplier.name}</option>
						{/each}
					</select>
				</div>

				<div class="form-row">
					<div class="form-group">
						<label for="expectedDate">Expected Delivery</label>
						<input 
							type="date" 
							id="expectedDate" 
							bind:value={expectedDate}
							class="glass-input"
						/>
					</div>
				</div>

				<div class="form-group">
					<label for="notes">Notes</label>
					<textarea 
						id="notes" 
						bind:value={notes}
						placeholder="Order notes..."
						rows="2"
						class="glass-input"
					></textarea>
				</div>
			</div>

			<!-- Order Items -->
			<div class="items-section">
				<h3>Order Items ({items.length})</h3>
				
				{#if items.length === 0}
					<div class="empty-items">
						<p>No items added yet. Search and add medicines to create an order.</p>
					</div>
				{:else}
					<div class="items-list">
						{#each items as item (item.id)}
							<div class="order-item">
								<div class="item-header">
									<div class="item-info">
										<span class="item-name">{item.brandName}</span>
										{#if item.strength}
											<span class="item-strength">{item.strength}</span>
										{/if}
										{#if item.dosageForm}
											<span class="item-form">{item.dosageForm}</span>
										{/if}
									</div>
									<button type="button" class="remove-btn" onclick={() => removeItem(item.id)}>
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
											<line x1="18" y1="6" x2="6" y2="18"></line>
											<line x1="6" y1="6" x2="18" y2="18"></line>
										</svg>
									</button>
								</div>
								{#if item.genericName}
									<div class="item-generic">{item.genericName}</div>
								{/if}
								{#if item.company}
									<div class="item-company">{item.company}</div>
								{/if}

								<div class="item-fields">
									<div class="field">
										<label>Qty</label>
										<div class="qty-controls">
											<button 
												type="button"
												class="qty-btn" 
												onclick={() => updateItemQuantity(item.id, -1)}
											>-</button>
											<input 
												type="number" 
												min="1" 
												bind:value={item.quantity}
												class="glass-input qty-input"
											/>
											<button 
												type="button"
												class="qty-btn" 
												onclick={() => updateItemQuantity(item.id, 1)}
											>+</button>
										</div>
									</div>

									<div class="field">
										<label>Unit</label>
										<select bind:value={item.orderUnit} class="glass-input unit-select">
											<option value="unit">Pcs/Bottle</option>
											<option value="strip">Strip</option>
											<option value="box">Box</option>
										</select>
									</div>

									<div class="field">
										<label>Price/{getUnitLabel(item.orderUnit)}</label>
										<input 
											type="number" 
											min="0" 
											step="0.01"
											bind:value={item.unitPrice}
											placeholder="0.00"
											class="glass-input price-input"
										/>
									</div>

									<div class="field item-total-field">
										<label>Total</label>
										<div class="item-total">
											{formatCurrency(item.unitPrice * item.quantity, data.settings)}
										</div>
									</div>
								</div>

								<div class="field notes-field">
									<input 
										type="text" 
										placeholder="Item notes (optional)"
										bind:value={item.notes}
										class="glass-input"
									/>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<!-- Order Total -->
			<div class="order-total">
				<span>Order Total</span>
				<span class="total-amount">{formatCurrency(subtotal, data.settings)}</span>
			</div>

			<!-- Actions -->
			<form method="POST" action="?/create" use:enhance={() => {
				isSubmitting = true;
				return async ({ update }) => {
					await update();
					isSubmitting = false;
				};
			}}>
				<input type="hidden" name="supplierId" value={supplierId} />
				<input type="hidden" name="notes" value={notes} />
				<input type="hidden" name="expectedDate" value={expectedDate} />
				<input type="hidden" name="items" value={JSON.stringify(items.map(i => ({
					brandName: i.brandName,
					genericName: i.genericName,
					strength: i.strength,
					dosageForm: i.dosageForm,
					company: i.company,
					quantity: i.quantity,
					orderUnit: i.orderUnit,
					unitPrice: i.unitPrice,
					notes: i.notes || undefined
				})))} />

				<div class="order-actions">
					<button 
						type="submit" 
						name="submitOrder"
						value="false"
						class="secondary-btn"
						disabled={items.length === 0 || !supplierId || isSubmitting}
					>
						Save as Draft
					</button>
					<button 
						type="submit" 
						name="submitOrder"
						value="true"
						class="primary-btn"
						disabled={items.length === 0 || !supplierId || isSubmitting}
					>
						{isSubmitting ? 'Creating...' : 'Submit Order'}
					</button>
				</div>
			</form>
		</section>
	</div>
</div>

<style>
	.new-order-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		min-height: calc(100vh - 200px);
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

	h3 {
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0 0 0.75rem;
	}

	.error-banner {
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		color: var(--error-text);
		padding: 1rem;
		border-radius: var(--radius-md);
		flex-shrink: 0;
	}

	.order-layout {
		display: grid;
		grid-template-columns: 1fr 1.5fr;
		gap: 1.5rem;
		flex: 1;
		min-height: 0;
	}

	.products-section, .order-section {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	/* Search Wrapper */
	.search-wrapper {
		margin-bottom: 1rem;
		flex-shrink: 0;
	}

	.search-wrapper :global(input) {
		min-height: 44px;
		font-size: 0.95rem;
	}

	.search-hint {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		flex: 1;
		gap: 0.75rem;
		color: var(--text-muted);
		text-align: center;
		padding: 2rem;
	}

	.search-hint p {
		margin: 0;
	}

	.hint-sub {
		font-size: 0.8rem;
		color: var(--text-dimmed);
	}

	.added-summary {
		margin-top: auto;
		padding-top: 1rem;
		border-top: 1px solid var(--border-subtle);
	}

	.added-summary .count {
		font-weight: 600;
		color: var(--primary-glow);
	}

	/* Order Form */
	.order-info-form {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		margin-bottom: 1.5rem;
		padding-bottom: 1.5rem;
		border-bottom: 1px solid var(--border-subtle);
		flex-shrink: 0;
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}

	.form-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 1rem;
	}

	.form-group label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	.form-group select,
	.form-group input,
	.form-group textarea {
		min-height: 40px;
		padding: 0.5rem 0.75rem;
	}

	.form-group textarea {
		resize: vertical;
	}

	/* Items Section */
	.items-section {
		flex: 1;
		overflow: hidden;
		display: flex;
		flex-direction: column;
	}

	.empty-items {
		display: flex;
		align-items: center;
		justify-content: center;
		flex: 1;
		color: var(--text-muted);
		text-align: center;
		padding: 2rem;
	}

	.items-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		overflow-y: auto;
		flex: 1;
	}

	.order-item {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 1rem;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
	}

	.item-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
	}

	.item-info {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}

	.item-name {
		font-weight: 600;
		color: var(--text-primary);
	}

	.item-strength {
		font-size: 0.8rem;
		color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.1);
		padding: 2px 8px;
		border-radius: var(--radius-sm);
	}

	.item-form {
		font-size: 0.75rem;
		color: var(--text-muted);
		background: rgba(255, 255, 255, 0.05);
		padding: 2px 8px;
		border-radius: var(--radius-sm);
	}

	.item-generic {
		font-size: 0.8rem;
		color: var(--text-muted);
		font-style: italic;
	}

	.item-company {
		font-size: 0.75rem;
		color: var(--text-dimmed);
	}

	.item-fields {
		display: flex;
		gap: 1rem;
		flex-wrap: wrap;
		align-items: flex-end;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.field label {
		font-size: 0.7rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
	}

	.qty-controls {
		display: flex;
		align-items: center;
		gap: 0.25rem;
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

	.qty-btn:hover {
		border-color: var(--border-hover);
		color: var(--primary-glow);
	}

	.qty-input {
		width: 50px;
		min-height: 32px;
		padding: 0.25rem 0.5rem;
		text-align: center;
	}

	.unit-select {
		min-height: 32px;
		padding: 0.25rem 0.5rem;
		min-width: 100px;
	}

	.price-input {
		width: 90px;
		min-height: 32px;
		padding: 0.25rem 0.5rem;
	}

	.item-total-field .item-total {
		min-height: 32px;
		display: flex;
		align-items: center;
		font-weight: 700;
		color: var(--primary-glow);
		min-width: 80px;
	}

	.notes-field {
		width: 100%;
	}

	.notes-field input {
		width: 100%;
		min-height: 32px;
		padding: 0.25rem 0.5rem;
		font-size: 0.85rem;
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
		flex-shrink: 0;
	}

	.remove-btn:hover {
		color: var(--error-text);
		background: var(--error-bg);
	}

	/* Order Total */
	.order-total {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 1rem 0;
		margin: 1rem 0;
		border-top: 1px solid var(--border-subtle);
		border-bottom: 1px solid var(--border-subtle);
		font-size: 1.1rem;
		font-weight: 700;
		flex-shrink: 0;
	}

	.total-amount {
		color: var(--primary-glow);
		font-size: 1.25rem;
	}

	/* Actions */
	.order-actions {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.75rem;
		flex-shrink: 0;
	}

	.order-actions .primary-btn {
		min-height: 48px;
		font-size: 1rem;
	}

	@media (max-width: 1000px) {
		.order-layout {
			grid-template-columns: 1fr;
		}

		.products-section {
			max-height: 300px;
		}

		.item-fields {
			width: 100%;
		}
	}
</style>
