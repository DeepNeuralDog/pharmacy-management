<script lang="ts">
	import { enhance } from '$app/forms';

	interface ProductItem {
		id: number;
		brandName: string;
		genericName: string | null;
		strength: string | null;
		dosageForm: string | null;
		baseUnit: string;
		primaryPackName: string | null;
		unitsPerPrimaryPack: number;
		primaryPacksPerBox: number;
		unitsPerBox: number;
		purchasePrice: number;
		currentStock: number | undefined;
	}

	let { data, form } = $props<{
		data: {
			products: ProductItem[];
			suppliers: Array<{
				id: number;
				name: string;
			}>;
			preSelectedProduct: ProductItem | null;
		};
		form: { error?: string } | null;
	}>();

	// Form state
	let selectedProductId = $state(data.preSelectedProduct?.id || 0);
	let productSearch = $state('');
	let showProductDropdown = $state(false);
	let importType = $state<'box' | 'primary_pack' | 'unit'>('box');
	let quantity = $state(1);
	let batchNumber = $state('');
	let expiryDate = $state('');
	let manufactureDate = $state('');
	let purchasePrice = $state(data.preSelectedProduct?.purchasePrice || 0);
	let supplierId = $state(0);

	// Computed values
	let selectedProduct = $derived(
		data.products.find((p: ProductItem) => p.id === selectedProductId)
	);

	let filteredProducts = $derived(
		productSearch.trim() === ''
			? data.products.slice(0, 20)
			: data.products.filter((p: ProductItem) =>
					p.brandName.toLowerCase().includes(productSearch.toLowerCase()) ||
					(p.genericName && p.genericName.toLowerCase().includes(productSearch.toLowerCase()))
				).slice(0, 20)
	);

	// Packaging info from selected product
	let baseUnit = $derived(selectedProduct?.baseUnit || 'unit');
	let primaryPackName = $derived(selectedProduct?.primaryPackName || null);
	let unitsPerPrimaryPack = $derived(selectedProduct?.unitsPerPrimaryPack || 1);
	let primaryPacksPerBox = $derived(selectedProduct?.primaryPacksPerBox || 1);
	let unitsPerBox = $derived(selectedProduct?.unitsPerBox || 1);

	// Calculate total base units based on import type
	let totalUnits = $derived(() => {
		switch (importType) {
			case 'box':
				return quantity * unitsPerBox;
			case 'primary_pack':
				return quantity * unitsPerPrimaryPack;
			case 'unit':
			default:
				return quantity;
		}
	});

	// Get display label for import type
	function getImportTypeLabel(type: typeof importType): string {
		switch (type) {
			case 'box': return 'Boxes';
			case 'primary_pack': return primaryPackName ? `${primaryPackName}s` : 'Primary Packs';
			case 'unit': return `${baseUnit}s`;
		}
	}

	function selectProduct(product: typeof data.products[0]) {
		selectedProductId = product.id;
		productSearch = '';
		showProductDropdown = false;
		purchasePrice = product.purchasePrice;
		// Default to most common import type
		importType = 'box';
	}

	function clearProduct() {
		selectedProductId = 0;
		productSearch = '';
	}

	function handleProductInputFocus() {
		showProductDropdown = true;
	}

	function handleProductInputBlur() {
		// Delay to allow click on dropdown
		setTimeout(() => {
			showProductDropdown = false;
		}, 200);
	}

	// Generate batch number suggestion
	function generateBatchNumber() {
		const date = new Date();
		const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
		const random = Math.random().toString(36).substring(2, 6).toUpperCase();
		batchNumber = `B${dateStr}-${random}`;
	}
</script>

<svelte:head>
	<title>Import Stock - Pharmacy</title>
</svelte:head>

<div class="import-page">
	<header class="page-header">
		<div class="header-content">
			<a href="/pharmacy/inventory" class="back-link">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M19 12H5"></path>
					<polyline points="12 19 5 12 12 5"></polyline>
				</svg>
				Back to Inventory
			</a>
			<h1>Import Stock</h1>
			<p class="lede">Add new stock batches to your inventory</p>
		</div>
	</header>

	{#if form?.error}
		<div class="error-banner">
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="12" cy="12" r="10"></circle>
				<line x1="15" y1="9" x2="9" y2="15"></line>
				<line x1="9" y1="9" x2="15" y2="15"></line>
			</svg>
			{form.error}
		</div>
	{/if}

	<form method="POST" action="?/import" use:enhance class="import-form">
		<!-- Step 1: Select Product -->
		<section class="form-section glass-panel">
			<div class="section-header">
				<span class="step-number">1</span>
				<div class="section-title">
					<h2>Select Product</h2>
					<p>Choose the product to add stock for</p>
				</div>
			</div>

			<div class="section-content">
				{#if selectedProduct}
					<div class="selected-product">
						<div class="product-info">
							<span class="product-name">{selectedProduct.brandName}</span>
							{#if selectedProduct.genericName}
								<span class="product-generic">{selectedProduct.genericName}</span>
							{/if}
							<div class="product-meta">
								{#if selectedProduct.strength}
									<span class="meta-badge">{selectedProduct.strength}</span>
								{/if}
								{#if selectedProduct.dosageForm}
									<span class="meta-badge">{selectedProduct.dosageForm}</span>
								{/if}
								<span class="meta-badge">Current: {selectedProduct.currentStock ?? 0} {baseUnit}s</span>
							</div>
							<div class="packaging-info">
								<span class="pkg-item">{unitsPerPrimaryPack} {baseUnit}s/{primaryPackName || 'pack'}</span>
								<span class="pkg-sep">&bull;</span>
								<span class="pkg-item">{primaryPacksPerBox} {primaryPackName || 'pack'}s/box</span>
							</div>
						</div>
						<button type="button" class="change-btn" onclick={clearProduct}>Change</button>
					</div>
					<input type="hidden" name="productId" value={selectedProductId} />
				{:else}
					<div class="product-search">
						<div class="search-wrapper">
							<svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<circle cx="11" cy="11" r="8"></circle>
								<line x1="21" y1="21" x2="16.65" y2="16.65"></line>
							</svg>
							<input
								type="text"
								placeholder="Search products by name..."
								bind:value={productSearch}
								onfocus={handleProductInputFocus}
								onblur={handleProductInputBlur}
								class="glass-input"
							/>
						</div>

						{#if showProductDropdown && filteredProducts.length > 0}
							<div class="product-dropdown">
								{#each filteredProducts as product}
									<button
										type="button"
										class="product-option"
										onclick={() => selectProduct(product)}
									>
										<div class="option-info">
											<span class="option-name">{product.brandName}</span>
											{#if product.genericName}
												<span class="option-generic">{product.genericName}</span>
											{/if}
										</div>
										<div class="option-meta">
											{#if product.strength}
												<span class="option-badge">{product.strength}</span>
											{/if}
											<span class="option-stock">Stock: {product.currentStock ?? 0}</span>
										</div>
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{/if}
			</div>
		</section>

		<!-- Step 2: Batch Details -->
		<section class="form-section glass-panel" class:disabled={!selectedProduct}>
			<div class="section-header">
				<span class="step-number">2</span>
				<div class="section-title">
					<h2>Batch Details</h2>
					<p>Enter batch information and dates</p>
				</div>
			</div>

			<div class="section-content">
				<div class="form-grid">
					<div class="form-group">
						<label for="batchNumber">Batch Number *</label>
						<div class="input-with-action">
							<input
								type="text"
								id="batchNumber"
								name="batchNumber"
								bind:value={batchNumber}
								placeholder="e.g., B20260815-ABC1"
								required
								class="glass-input"
							/>
							<button type="button" class="generate-btn" onclick={generateBatchNumber}>
								Generate
							</button>
						</div>
					</div>

					<div class="form-group">
						<label for="supplierId">Supplier (Optional)</label>
						<select id="supplierId" name="supplierId" bind:value={supplierId} class="glass-input">
							<option value={0}>Select supplier</option>
							{#each data.suppliers as supplier}
								<option value={supplier.id}>{supplier.name}</option>
							{/each}
						</select>
					</div>

					<div class="form-group">
						<label for="expiryDate">Expiry Date *</label>
						<input
							type="date"
							id="expiryDate"
							name="expiryDate"
							bind:value={expiryDate}
							required
							class="glass-input"
						/>
					</div>

					<div class="form-group">
						<label for="manufactureDate">Manufacture Date (Optional)</label>
						<input
							type="date"
							id="manufactureDate"
							name="manufactureDate"
							bind:value={manufactureDate}
							class="glass-input"
						/>
					</div>

					<div class="form-group">
						<label for="purchasePrice">Purchase Price per {baseUnit} (Optional)</label>
						<input
							type="number"
							id="purchasePrice"
							name="purchasePrice"
							bind:value={purchasePrice}
							step="0.01"
							min="0"
							placeholder="0.00"
							class="glass-input"
						/>
					</div>
				</div>
			</div>
		</section>

		<!-- Step 3: Quantity -->
		<section class="form-section glass-panel" class:disabled={!selectedProduct}>
			<div class="section-header">
				<span class="step-number">3</span>
				<div class="section-title">
					<h2>Quantity</h2>
					<p>Specify the quantity being imported</p>
				</div>
			</div>

			<div class="section-content">
				<div class="import-type-selector">
					<button
						type="button"
						class="type-btn"
						class:active={importType === 'box'}
						onclick={() => importType = 'box'}
					>
						<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
							<line x1="3" y1="9" x2="21" y2="9"></line>
						</svg>
						<span>Boxes</span>
						<span class="type-hint">{primaryPacksPerBox} {primaryPackName || 'pack'}s &times; {unitsPerPrimaryPack} = {unitsPerBox} {baseUnit}s</span>
					</button>
					{#if primaryPackName}
						<button
							type="button"
							class="type-btn"
							class:active={importType === 'primary_pack'}
							onclick={() => importType = 'primary_pack'}
						>
							<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<rect x="2" y="7" width="20" height="10" rx="2" ry="2"></rect>
								<line x1="6" y1="7" x2="6" y2="17"></line>
								<line x1="10" y1="7" x2="10" y2="17"></line>
								<line x1="14" y1="7" x2="14" y2="17"></line>
								<line x1="18" y1="7" x2="18" y2="17"></line>
							</svg>
							<span>{primaryPackName}s</span>
							<span class="type-hint">{unitsPerPrimaryPack} {baseUnit}s/{primaryPackName}</span>
						</button>
					{/if}
					<button
						type="button"
						class="type-btn"
						class:active={importType === 'unit'}
						onclick={() => importType = 'unit'}
					>
						<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<circle cx="12" cy="12" r="4"></circle>
						</svg>
						<span>Individual {baseUnit}s</span>
						<span class="type-hint">1 {baseUnit} each</span>
					</button>
				</div>

				<input type="hidden" name="importType" value={importType} />
				<input type="hidden" name="unitsPerPrimaryPack" value={unitsPerPrimaryPack} />
				<input type="hidden" name="primaryPacksPerBox" value={primaryPacksPerBox} />

				<div class="quantity-input-section">
					<div class="form-group quantity-group">
						<label for="quantity">
							Number of {getImportTypeLabel(importType)} *
						</label>
						<input
							type="number"
							id="quantity"
							name="quantity"
							bind:value={quantity}
							min="1"
							required
							class="glass-input quantity-input"
						/>
					</div>

					<div class="calculation-display">
						<div class="calc-row">
							{#if importType === 'box'}
								<span class="calc-item">
									<span class="calc-label">Boxes:</span>
									<span class="calc-value">{quantity}</span>
								</span>
								<span class="calc-operator">&times;</span>
								<span class="calc-item">
									<span class="calc-label">{baseUnit}s/Box:</span>
									<span class="calc-value">{unitsPerBox}</span>
								</span>
								<span class="calc-operator">=</span>
							{:else if importType === 'primary_pack'}
								<span class="calc-item">
									<span class="calc-label">{primaryPackName}s:</span>
									<span class="calc-value">{quantity}</span>
								</span>
								<span class="calc-operator">&times;</span>
								<span class="calc-item">
									<span class="calc-label">{baseUnit}s/{primaryPackName}:</span>
									<span class="calc-value">{unitsPerPrimaryPack}</span>
								</span>
								<span class="calc-operator">=</span>
							{/if}
							<span class="calc-total">
								<span class="calc-label">Total {baseUnit}s:</span>
								<span class="calc-value highlight">{totalUnits()}</span>
							</span>
						</div>
					</div>
				</div>
			</div>
		</section>

		<!-- Submit -->
		<div class="form-actions">
			<a href="/pharmacy/inventory" class="secondary-btn">Cancel</a>
			<button
				type="submit"
				class="primary-btn"
				disabled={!selectedProduct || !batchNumber || !expiryDate || quantity <= 0}
			>
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
					<polyline points="20 6 9 17 4 12"></polyline>
				</svg>
				Import {totalUnits()} {baseUnit}s
			</button>
		</div>
	</form>
</div>

<style>
	.import-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		max-width: 800px;
	}

	.page-header {
		margin-bottom: 0.5rem;
	}

	.back-link {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		color: var(--text-muted);
		text-decoration: none;
		font-size: 0.85rem;
		font-weight: 500;
		margin-bottom: 0.75rem;
		transition: color 0.2s;
	}

	.back-link:hover {
		color: var(--primary-glow);
	}

	h1 {
		font-size: 1.75rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0 0 0.5rem;
	}

	.lede {
		color: var(--text-secondary);
		margin: 0;
	}

	.error-banner {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		color: var(--error-text);
		padding: 1rem;
		border-radius: var(--radius-md);
	}

	/* Form Sections */
	.form-section {
		padding: 1.5rem;
	}

	.form-section.disabled {
		opacity: 0.5;
		pointer-events: none;
	}

	.section-header {
		display: flex;
		align-items: flex-start;
		gap: 1rem;
		margin-bottom: 1.5rem;
	}

	.step-number {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		background: var(--primary-glow);
		color: var(--bg-page);
		border-radius: 50%;
		font-size: 0.9rem;
		font-weight: 700;
		flex-shrink: 0;
	}

	.section-title h2 {
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0;
	}

	.section-title p {
		color: var(--text-muted);
		font-size: 0.85rem;
		margin: 0.2rem 0 0;
	}

	/* Product Selection */
	.selected-product {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
		padding: 1rem;
		background: rgba(74, 222, 128, 0.08);
		border: 1px solid rgba(74, 222, 128, 0.2);
		border-radius: var(--radius-md);
	}

	.product-info {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.product-name {
		font-weight: 700;
		color: var(--text-primary);
		font-size: 1.1rem;
	}

	.product-generic {
		font-size: 0.85rem;
		color: var(--text-muted);
	}

	.product-meta {
		display: flex;
		gap: 0.5rem;
		margin-top: 0.25rem;
		flex-wrap: wrap;
	}

	.meta-badge {
		padding: 2px 8px;
		background: rgba(255, 255, 255, 0.05);
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		color: var(--text-secondary);
	}

	.packaging-info {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.5rem;
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	.pkg-sep {
		color: var(--border-subtle);
	}

	.change-btn {
		padding: 0.5rem 1rem;
		background: transparent;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s;
		flex-shrink: 0;
	}

	.change-btn:hover {
		border-color: var(--border-hover);
		color: var(--text-primary);
	}

	.product-search {
		position: relative;
	}

	.search-wrapper {
		position: relative;
	}

	.search-icon {
		position: absolute;
		left: 12px;
		top: 50%;
		transform: translateY(-50%);
		color: var(--text-muted);
	}

	.search-wrapper input {
		width: 100%;
		padding-left: 40px;
		min-height: 48px;
	}

	.product-dropdown {
		position: absolute;
		top: 100%;
		left: 0;
		right: 0;
		max-height: 300px;
		overflow-y: auto;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		margin-top: 4px;
		z-index: 100;
		box-shadow: 0 10px 40px rgba(0, 0, 0, 0.4);
	}

	.product-option {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
		padding: 0.75rem 1rem;
		background: transparent;
		border: none;
		border-bottom: 1px solid var(--border-subtle);
		text-align: left;
		cursor: pointer;
		transition: background 0.2s;
	}

	.product-option:last-child {
		border-bottom: none;
	}

	.product-option:hover {
		background: rgba(74, 222, 128, 0.08);
	}

	.option-info {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.option-name {
		font-weight: 600;
		color: var(--text-primary);
	}

	.option-generic {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.option-meta {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.option-badge {
		padding: 2px 8px;
		background: rgba(74, 222, 128, 0.15);
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		color: var(--primary-glow);
		font-weight: 600;
	}

	.option-stock {
		font-size: 0.8rem;
		color: var(--text-secondary);
	}

	/* Form Grid */
	.form-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 1rem;
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}

	.form-group label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	.form-group input,
	.form-group select {
		min-height: 44px;
	}

	.input-with-action {
		display: flex;
		gap: 0.5rem;
	}

	.input-with-action input {
		flex: 1;
	}

	.generate-btn {
		padding: 0 1rem;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		color: var(--text-secondary);
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		white-space: nowrap;
		transition: all 0.2s;
	}

	.generate-btn:hover {
		border-color: var(--primary-glow);
		color: var(--primary-glow);
	}

	/* Import Type Selector */
	.import-type-selector {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.75rem;
		margin-bottom: 1.5rem;
	}

	.type-btn {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		padding: 1rem;
		background: rgba(255, 255, 255, 0.02);
		border: 2px solid var(--border-subtle);
		border-radius: var(--radius-md);
		color: var(--text-secondary);
		cursor: pointer;
		transition: all 0.2s;
	}

	.type-btn:hover {
		border-color: var(--border-hover);
		color: var(--text-primary);
	}

	.type-btn.active {
		border-color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.08);
		color: var(--primary-glow);
	}

	.type-btn span {
		font-weight: 600;
	}

	.type-hint {
		font-size: 0.7rem;
		font-weight: 400 !important;
		color: var(--text-muted);
		text-align: center;
	}

	.type-btn.active .type-hint {
		color: var(--primary-glow);
		opacity: 0.8;
	}

	/* Quantity Section */
	.quantity-input-section {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.quantity-group {
		max-width: 200px;
	}

	.quantity-input {
		font-size: 1.5rem;
		font-weight: 700;
		text-align: center;
	}

	.calculation-display {
		padding: 1rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-md);
	}

	.calc-row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		flex-wrap: wrap;
	}

	.calc-item {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
	}

	.calc-label {
		font-size: 0.7rem;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.calc-value {
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.calc-value.highlight {
		color: var(--primary-glow);
		font-size: 1.5rem;
	}

	.calc-operator {
		font-size: 1.1rem;
		color: var(--text-muted);
		font-weight: 300;
	}

	.calc-total {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
		padding: 0.5rem 1rem;
		background: rgba(74, 222, 128, 0.1);
		border-radius: var(--radius-md);
	}

	/* Form Actions */
	.form-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		padding-top: 1rem;
	}

	.primary-btn {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.primary-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	@media (max-width: 768px) {
		.form-grid {
			grid-template-columns: 1fr;
		}

		.import-type-selector {
			grid-template-columns: 1fr;
		}

		.section-header {
			flex-direction: column;
			align-items: flex-start;
		}

		.calc-row {
			justify-content: center;
		}

		.form-actions {
			flex-direction: column;
		}

		.form-actions button,
		.form-actions a {
			width: 100%;
			justify-content: center;
		}
	}
</style>
