<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/stores';
	import ProductMedicineAutocomplete from '$lib/ProductMedicineAutocomplete.svelte';

	let { data, form } = $props<{ 
		data: {
			products: any[];
			total: number;
			page: number;
			totalPages: number;
			filters: { search?: string; category?: string; status?: string; stockStatus?: string };
			categories: readonly string[];
			dosageForms: readonly string[];
			baseUnits: readonly { value: string; label: string; forForms: string[] }[];
			primaryPackNames: readonly { value: string | null; label: string; forUnits: string[] }[];
		};
		form: { success?: boolean; product?: any; deleted?: number; error?: string } | null;
	}>();

	let showAddModal = $state(false);
	let searchInput = $state(data.filters.search || '');
	let deleteConfirmId: number | null = $state(null);

	// Form fields for add product modal (to enable auto-fill from autocomplete)
	let newProduct = $state({
		brandName: '',
		genericName: '',
		manufacturer: '',
		dosageForm: '',
		strength: '',
		baseUnit: 'tablet',
		primaryPackName: 'strip',
		unitsPerPrimaryPack: 10,
		primaryPacksPerBox: 3
	});

	// Get suggested base unit from dosage form
	function getSuggestedBaseUnit(form: string): string {
		const mapping: Record<string, string> = {
			'Tablet': 'tablet', 'Capsule': 'capsule', 'Syrup': 'bottle',
			'Suspension': 'bottle', 'Injection': 'vial', 'Cream': 'tube',
			'Ointment': 'tube', 'Drops': 'bottle', 'Inhaler': 'inhaler',
			'Suppository': 'suppository', 'Patch': 'patch', 'Gel': 'tube',
			'Powder': 'sachet', 'Solution': 'bottle'
		};
		return mapping[form] || 'piece';
	}

	// Get suggested primary pack from base unit
	function getSuggestedPrimaryPack(unit: string): string | null {
		const mapping: Record<string, string | null> = {
			'tablet': 'strip', 'capsule': 'strip', 'bottle': null,
			'vial': null, 'ampoule': null, 'tube': null, 'inhaler': null,
			'suppository': 'pack', 'patch': 'pack', 'sachet': 'pack', 'piece': 'pack'
		};
		return mapping[unit] ?? 'pack';
	}

	// Get default units per primary pack
	function getDefaultUnits(unit: string): number {
		const mapping: Record<string, number> = {
			'tablet': 10, 'capsule': 10, 'bottle': 1, 'vial': 1, 'ampoule': 1,
			'tube': 1, 'inhaler': 1, 'suppository': 5, 'patch': 7, 'sachet': 10, 'piece': 1
		};
		return mapping[unit] || 1;
	}

	function handleMedicineSelect(selection: { brandName: string; dosageForm: string | null; strength: string | null; genericName: string | null; manufacturer: string | null }) {
		newProduct.brandName = selection.brandName;
		newProduct.genericName = selection.genericName || '';
		newProduct.manufacturer = selection.manufacturer || '';
		newProduct.dosageForm = selection.dosageForm || '';
		newProduct.strength = selection.strength || '';
		
		// Auto-set packaging based on dosage form
		if (selection.dosageForm) {
			newProduct.baseUnit = getSuggestedBaseUnit(selection.dosageForm);
			newProduct.primaryPackName = getSuggestedPrimaryPack(newProduct.baseUnit) || '';
			newProduct.unitsPerPrimaryPack = getDefaultUnits(newProduct.baseUnit);
		}
	}

	function handleDosageFormChange() {
		if (newProduct.dosageForm) {
			newProduct.baseUnit = getSuggestedBaseUnit(newProduct.dosageForm);
			newProduct.primaryPackName = getSuggestedPrimaryPack(newProduct.baseUnit) || '';
			newProduct.unitsPerPrimaryPack = getDefaultUnits(newProduct.baseUnit);
		}
	}

	function resetNewProduct() {
		newProduct = {
			brandName: '',
			genericName: '',
			manufacturer: '',
			dosageForm: '',
			strength: '',
			baseUnit: 'tablet',
			primaryPackName: 'strip',
			unitsPerPrimaryPack: 10,
			primaryPacksPerBox: 3
		};
	}

	// Computed: calculate total units per box
	let unitsPerBox = $derived(newProduct.unitsPerPrimaryPack * newProduct.primaryPacksPerBox);

	// Computed: packaging type based on base unit
	// "countable" = tablets/capsules (has strips/blisters with multiple units)
	// "individual" = bottles/vials/inhalers (each unit is sold as-is, packed in boxes)
	const COUNTABLE_UNITS = ['tablet', 'capsule', 'suppository', 'sachet', 'patch'];
	let isCountableUnit = $derived(COUNTABLE_UNITS.includes(newProduct.baseUnit));

	// Auto-adjust packaging when base unit changes
	$effect(() => {
		if (!isCountableUnit) {
			// For bottles/vials/inhalers: 1 unit per "pack", N packs per box
			newProduct.primaryPackName = '';
			newProduct.unitsPerPrimaryPack = 1;
		}
	});

	function getStockClass(current: number | undefined, reorder: number): string {
		if (!current || current === 0) return 'out-of-stock';
		if (current <= reorder) return 'low-stock';
		return 'in-stock';
	}

	function handleSearch() {
		const params = new URLSearchParams($page.url.searchParams);
		if (searchInput) {
			params.set('search', searchInput);
		} else {
			params.delete('search');
		}
		params.delete('page');
		goto(`?${params.toString()}`);
	}

	function handleFilterChange(key: string, value: string) {
		const params = new URLSearchParams($page.url.searchParams);
		if (value && value !== 'all') {
			params.set(key, value);
		} else {
			params.delete(key);
		}
		params.delete('page');
		goto(`?${params.toString()}`);
	}

	function handlePageChange(newPage: number) {
		const params = new URLSearchParams($page.url.searchParams);
		params.set('page', newPage.toString());
		goto(`?${params.toString()}`);
	}

	$effect(() => {
		if (form?.success && form?.product) {
			showAddModal = false;
			resetNewProduct();
			invalidateAll();
		}
		if (form?.success && form?.deleted) {
			deleteConfirmId = null;
			invalidateAll();
		}
	});
</script>

<svelte:head>
	<title>Products - Pharmacy</title>
</svelte:head>

<div class="products-page">
	<header class="page-header">
		<div class="header-content">
			<p class="eyebrow">Pharmacy</p>
			<h1>Products</h1>
			<p class="lede">Manage your medicine inventory</p>
		</div>
		<button class="primary-btn" onclick={() => showAddModal = true}>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
				<line x1="12" y1="5" x2="12" y2="19"></line>
				<line x1="5" y1="12" x2="19" y2="12"></line>
			</svg>
			Add Product
		</button>
	</header>

	{#if form?.error}
		<div class="error-banner">{form.error}</div>
	{/if}

	<!-- Filters -->
	<div class="filters-bar glass-panel">
		<form class="search-form" onsubmit={(e) => { e.preventDefault(); handleSearch(); }}>
			<svg class="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="11" cy="11" r="8"></circle>
				<line x1="21" y1="21" x2="16.65" y2="16.65"></line>
			</svg>
			<input 
				type="text" 
				placeholder="Search products..." 
				bind:value={searchInput}
				class="glass-input"
			/>
			<button type="submit" class="search-btn">Search</button>
		</form>

		<div class="filter-group">
			<select 
				class="glass-input" 
				value={data.filters.category || ''}
				onchange={(e) => handleFilterChange('category', e.currentTarget.value)}
			>
				<option value="">All Categories</option>
				{#each data.categories as category}
					<option value={category}>{category}</option>
				{/each}
			</select>
		</div>

		<div class="filter-pills">
			<button 
				class="filter-pill" 
				class:active={data.filters.stockStatus === 'all' || !data.filters.stockStatus}
				onclick={() => handleFilterChange('stockStatus', 'all')}
			>All</button>
			<button 
				class="filter-pill"
				class:active={data.filters.stockStatus === 'in_stock'}
				onclick={() => handleFilterChange('stockStatus', 'in_stock')}
			>In Stock</button>
			<button 
				class="filter-pill"
				class:active={data.filters.stockStatus === 'low_stock'}
				onclick={() => handleFilterChange('stockStatus', 'low_stock')}
			>Low Stock</button>
			<button 
				class="filter-pill"
				class:active={data.filters.stockStatus === 'out_of_stock'}
				onclick={() => handleFilterChange('stockStatus', 'out_of_stock')}
			>Out of Stock</button>
		</div>
	</div>

	<!-- Products List -->
	<div class="products-list">
		{#if data.products.length === 0}
			<div class="empty-state glass-panel">
				<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
					<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
				</svg>
				<h3>No products found</h3>
				<p>Add your first product to get started</p>
				<button class="primary-btn" onclick={() => showAddModal = true}>Add Product</button>
			</div>
		{:else}
			<div class="products-grid">
				{#each data.products as product}
					<div class="product-card glass-panel">
						<div class="product-header">
							<div class="product-info">
								<h3>{product.brandName}</h3>
								{#if product.genericName}
									<span class="generic-name">{product.genericName}</span>
								{/if}
							</div>
							{#if product.strength}
								<span class="strength-badge">{product.strength}</span>
							{/if}
						</div>

						<div class="product-details">
							<div class="detail-row">
								<span class="label">Category</span>
								<span class="value">{product.category || 'Uncategorized'}</span>
							</div>
							<div class="detail-row">
								<span class="label">Form</span>
								<span class="value">{product.dosageForm || '-'}</span>
							</div>
							<div class="detail-row">
								<span class="label">Stock</span>
								<span class="value stock {getStockClass(product.currentStock, product.reorderLevel)}">
									{product.currentStock ?? 0}
									<span class="stock-indicator"></span>
								</span>
							</div>
							<div class="detail-row">
								<span class="label">Price</span>
								<span class="value price-display">
									{#if product.pricingUnit === 'primary_pack' && product.primaryPackName}
										<span class="price">৳{product.sellingPrice.toFixed(2)}/{product.primaryPackName}</span>
										{#if product.unitsPerPrimaryPack > 1}
											<span class="unit-price">(৳{(product.sellingPrice / product.unitsPerPrimaryPack).toFixed(2)}/{product.baseUnit})</span>
										{/if}
									{:else}
										<span class="price">৳{product.sellingPrice.toFixed(2)}/{product.baseUnit || 'unit'}</span>
									{/if}
								</span>
							</div>
						</div>

						<div class="product-actions">
							<a href="/pharmacy/products/{product.id}" class="action-btn">
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
									<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
								</svg>
								Edit
							</a>
							<a href="/pharmacy/products/{product.id}/batches" class="action-btn">
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect>
									<path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path>
								</svg>
								Batches
							</a>
							<button class="action-btn danger" onclick={() => deleteConfirmId = product.id}>
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<polyline points="3 6 5 6 21 6"></polyline>
									<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
								</svg>
							</button>
						</div>
					</div>
				{/each}
			</div>

			<!-- Pagination -->
			{#if data.totalPages > 1}
				<div class="pagination">
					<button 
						class="page-btn" 
						disabled={data.page === 1}
						onclick={() => handlePageChange(data.page - 1)}
					>Previous</button>
					
					{#each Array(data.totalPages) as _, i}
						{#if i + 1 === 1 || i + 1 === data.totalPages || (i + 1 >= data.page - 1 && i + 1 <= data.page + 1)}
							<button 
								class="page-btn" 
								class:active={data.page === i + 1}
								onclick={() => handlePageChange(i + 1)}
							>{i + 1}</button>
						{:else if i + 1 === data.page - 2 || i + 1 === data.page + 2}
							<span class="page-dots">...</span>
						{/if}
					{/each}
					
					<button 
						class="page-btn" 
						disabled={data.page === data.totalPages}
						onclick={() => handlePageChange(data.page + 1)}
					>Next</button>
				</div>
			{/if}
		{/if}
	</div>
</div>

<!-- Add Product Modal -->
{#if showAddModal}
	<div class="modal-overlay" onclick={() => showAddModal = false}>
		<div class="modal glass-panel" onclick={(e) => e.stopPropagation()}>
			<div class="modal-header">
				<h2>Add New Product</h2>
				<button class="close-btn" onclick={() => { showAddModal = false; resetNewProduct(); }}>
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<line x1="18" y1="6" x2="6" y2="18"></line>
						<line x1="6" y1="6" x2="18" y2="18"></line>
					</svg>
				</button>
			</div>
			
			<form method="POST" action="?/create" use:enhance class="product-form">
				<div class="form-grid">
					<div class="form-group full">
						<label for="brandName">Brand Name *</label>
						<ProductMedicineAutocomplete 
							value={newProduct.brandName}
							placeholder="Search medicine name..."
							onselect={handleMedicineSelect}
							oninput={(v) => newProduct.brandName = v}
						/>
						<input type="hidden" name="brandName" value={newProduct.brandName} />
						<span class="field-hint">Type to search from medicine database</span>
					</div>

					<div class="form-group">
						<label for="genericName">Generic Name</label>
						<input type="text" id="genericName" name="genericName" bind:value={newProduct.genericName} class="glass-input" />
						<span class="field-hint">Auto-filled from selection</span>
					</div>

					<div class="form-group">
						<label for="barcode">Barcode</label>
						<input type="text" id="barcode" name="barcode" class="glass-input" />
					</div>

					<div class="form-group">
						<label for="dosageForm">Dosage Form</label>
						<select id="dosageForm" name="dosageForm" bind:value={newProduct.dosageForm} onchange={handleDosageFormChange} class="glass-input">
							<option value="">Select form</option>
							{#each data.dosageForms as dosageForm}
								<option value={dosageForm}>{dosageForm}</option>
							{/each}
						</select>
						<span class="field-hint">Auto-filled from selection</span>
					</div>

					<div class="form-group">
						<label for="strength">Strength</label>
						<input type="text" id="strength" name="strength" bind:value={newProduct.strength} placeholder="e.g., 500mg" class="glass-input" />
						<span class="field-hint">Auto-filled from selection</span>
					</div>

					<div class="form-group">
						<label for="category">Category</label>
						<select id="category" name="category" class="glass-input">
							<option value="">Select category</option>
							{#each data.categories as category}
								<option value={category}>{category}</option>
							{/each}
						</select>
					</div>

					<div class="form-group">
						<label for="manufacturer">Manufacturer</label>
						<input type="text" id="manufacturer" name="manufacturer" bind:value={newProduct.manufacturer} class="glass-input" />
						<span class="field-hint">Auto-filled from selection</span>
					</div>

					<!-- Packaging Section -->
					<div class="form-group full section-header">
						<h3>Packaging Structure</h3>
						<p class="section-desc">
							{#if isCountableUnit}
								Define how this medicine is packaged (e.g., 10 tablets/strip, 3 strips/box)
							{:else}
								Define box quantities (each {newProduct.baseUnit} is sold individually)
							{/if}
						</p>
					</div>

					<div class="form-group">
						<label for="baseUnit">Base Unit</label>
						<select id="baseUnit" name="baseUnit" bind:value={newProduct.baseUnit} class="glass-input">
							{#each data.baseUnits as unit}
								<option value={unit.value}>{unit.label}</option>
							{/each}
						</select>
						<span class="field-hint">Smallest sellable unit</span>
					</div>

					{#if isCountableUnit}
						<!-- Countable units (tablets, capsules) - show strip/blister packaging -->
						<div class="form-group">
							<label for="primaryPackName">Primary Pack</label>
							<select id="primaryPackName" name="primaryPackName" bind:value={newProduct.primaryPackName} class="glass-input">
								<option value="">None (sold individually)</option>
								{#each data.primaryPackNames as pack}
									{#if pack.value}
										<option value={pack.value}>{pack.label}</option>
									{/if}
								{/each}
							</select>
							<span class="field-hint">Strip, blister, etc.</span>
						</div>

						{#if newProduct.primaryPackName}
							<div class="form-group">
								<label for="unitsPerPrimaryPack">{newProduct.baseUnit}s per {newProduct.primaryPackName}</label>
								<input type="number" id="unitsPerPrimaryPack" name="unitsPerPrimaryPack" min="1" bind:value={newProduct.unitsPerPrimaryPack} class="glass-input" />
								<span class="field-hint">e.g., 10 tablets per strip</span>
							</div>

							<div class="form-group">
								<label for="primaryPacksPerBox">{newProduct.primaryPackName}s per Box</label>
								<input type="number" id="primaryPacksPerBox" name="primaryPacksPerBox" min="1" bind:value={newProduct.primaryPacksPerBox} class="glass-input" />
								<span class="field-hint">e.g., 3 strips per box</span>
							</div>
						{:else}
							<!-- No primary pack - tablets sold loose -->
							<input type="hidden" name="unitsPerPrimaryPack" value="1" />
							<div class="form-group">
								<label for="primaryPacksPerBox">{newProduct.baseUnit}s per Box</label>
								<input type="number" id="primaryPacksPerBox" name="primaryPacksPerBox" min="1" bind:value={newProduct.primaryPacksPerBox} class="glass-input" />
								<span class="field-hint">e.g., 30 tablets per box</span>
							</div>
						{/if}
					{:else}
						<!-- Individual units (bottles, vials, inhalers) - simpler packaging -->
						<input type="hidden" name="primaryPackName" value="" />
						<input type="hidden" name="unitsPerPrimaryPack" value="1" />
						
						<div class="form-group">
							<label for="primaryPacksPerBox">{newProduct.baseUnit}s per Box</label>
							<input type="number" id="primaryPacksPerBox" name="primaryPacksPerBox" min="1" bind:value={newProduct.primaryPacksPerBox} class="glass-input" />
							<span class="field-hint">e.g., 1 bottle per box, or 12 vials per box</span>
						</div>
					{/if}

					<!-- Packaging Summary -->
					<div class="form-group full packaging-summary">
						{#if isCountableUnit && newProduct.primaryPackName}
							<div class="summary-item">
								<span class="label">Per Box:</span>
								<span class="value">{unitsPerBox} {newProduct.baseUnit}s ({newProduct.primaryPacksPerBox} {newProduct.primaryPackName}s)</span>
							</div>
						{:else}
							<div class="summary-item">
								<span class="label">Per Box:</span>
								<span class="value">{newProduct.primaryPacksPerBox} {newProduct.baseUnit}{newProduct.primaryPacksPerBox > 1 ? 's' : ''}</span>
							</div>
						{/if}
					</div>

					<!-- Pricing Section -->
					<div class="form-group full section-header">
						<h3>Pricing</h3>
						<p class="section-desc">
							{#if isCountableUnit && newProduct.primaryPackName}
								Prices are per <strong>{newProduct.primaryPackName}</strong> ({newProduct.unitsPerPrimaryPack} {newProduct.baseUnit}s)
							{:else}
								Prices are per <strong>{newProduct.baseUnit}</strong>
							{/if}
						</p>
					</div>

					<!-- Hidden field for pricing unit -->
					<input type="hidden" name="pricingUnit" value={isCountableUnit && newProduct.primaryPackName ? 'primary_pack' : 'base'} />

					<div class="form-group">
						<label for="purchasePrice">
							Purchase Price (৳/{isCountableUnit && newProduct.primaryPackName ? newProduct.primaryPackName : newProduct.baseUnit})
						</label>
						<input type="number" id="purchasePrice" name="purchasePrice" step="0.01" min="0" class="glass-input" />
						<span class="field-hint">
							Your cost per {isCountableUnit && newProduct.primaryPackName ? newProduct.primaryPackName : newProduct.baseUnit}
						</span>
					</div>

					<div class="form-group">
						<label for="sellingPrice">
							Selling Price (৳/{isCountableUnit && newProduct.primaryPackName ? newProduct.primaryPackName : newProduct.baseUnit})
						</label>
						<input type="number" id="sellingPrice" name="sellingPrice" step="0.01" min="0" class="glass-input" />
						<span class="field-hint">
							Customer price per {isCountableUnit && newProduct.primaryPackName ? newProduct.primaryPackName : newProduct.baseUnit}
						</span>
					</div>

					<div class="form-group">
						<label for="reorderLevel">Reorder Level ({newProduct.baseUnit}s)</label>
						<input type="number" id="reorderLevel" name="reorderLevel" min="0" value="10" class="glass-input" />
						<span class="field-hint">Alert when stock falls below this</span>
					</div>

					<div class="form-group full">
						<label for="notes">Notes</label>
						<textarea id="notes" name="notes" rows="2" class="glass-input"></textarea>
					</div>

					<div class="form-group checkbox">
						<label>
							<input type="checkbox" name="requiresPrescription" value="true" />
							Requires Prescription
						</label>
					</div>
				</div>

				<div class="modal-actions">
					<button type="button" class="secondary-btn" onclick={() => showAddModal = false}>Cancel</button>
					<button type="submit" class="primary-btn">Add Product</button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Delete Confirmation Modal -->
{#if deleteConfirmId}
	<div class="modal-overlay" onclick={() => deleteConfirmId = null}>
		<div class="modal glass-panel small" onclick={(e) => e.stopPropagation()}>
			<h2>Delete Product?</h2>
			<p>This action cannot be undone. All stock batches for this product will also be deleted.</p>
			<form method="POST" action="?/delete" use:enhance>
				<input type="hidden" name="id" value={deleteConfirmId} />
				<div class="modal-actions">
					<button type="button" class="secondary-btn" onclick={() => deleteConfirmId = null}>Cancel</button>
					<button type="submit" class="primary-btn danger">Delete</button>
				</div>
			</form>
		</div>
	</div>
{/if}

<style>
	.products-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
	}

	.header-content {
		flex: 1;
	}

	.eyebrow {
		margin-bottom: 0.5rem;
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

	.primary-btn {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.error-banner {
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		color: var(--error-text);
		padding: 1rem;
		border-radius: var(--radius-md);
	}

	/* Filters */
	.filters-bar {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1rem;
		flex-wrap: wrap;
	}

	.search-form {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		flex: 1;
		min-width: 250px;
		position: relative;
	}

	.search-icon {
		position: absolute;
		left: 12px;
		color: var(--text-muted);
	}

	.search-form input {
		flex: 1;
		padding-left: 40px;
		min-height: 42px;
	}

	.search-btn {
		min-height: 42px;
		padding: 0 1rem;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		color: var(--text-primary);
		font-weight: 600;
		cursor: pointer;
	}

	.filter-group select {
		min-height: 42px;
		min-width: 160px;
	}

	.filter-pills {
		display: flex;
		gap: 0.25rem;
		background: rgba(255, 255, 255, 0.03);
		padding: 4px;
		border-radius: var(--radius-md);
	}

	.filter-pill {
		padding: 8px 14px;
		background: transparent;
		border: none;
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s;
	}

	.filter-pill:hover {
		color: var(--text-primary);
		background: rgba(255, 255, 255, 0.05);
	}

	.filter-pill.active {
		color: var(--bg-page);
		background: var(--primary-glow);
	}

	/* Empty State */
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		padding: 4rem 2rem;
		text-align: center;
		color: var(--text-muted);
	}

	.empty-state h3 {
		color: var(--text-primary);
		margin: 0;
	}

	.empty-state p {
		margin: 0;
	}

	/* Products Grid */
	.products-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
		gap: 1rem;
	}

	.product-card {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.product-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 0.75rem;
	}

	.product-info h3 {
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0;
	}

	.generic-name {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.strength-badge {
		padding: 4px 10px;
		background: rgba(74, 222, 128, 0.15);
		color: var(--primary-glow);
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		font-weight: 700;
		white-space: nowrap;
	}

	.product-details {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.5rem;
	}

	.detail-row {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.detail-row .label {
		font-size: 0.7rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.detail-row .value {
		font-size: 0.9rem;
		font-weight: 500;
		color: var(--text-primary);
	}

	.detail-row .value.price {
		color: var(--primary-glow);
		font-weight: 700;
	}

	.detail-row .value.price-display {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 2px;
	}

	.price-display .price {
		color: var(--primary-glow);
		font-weight: 700;
	}

	.price-display .unit-price {
		font-size: 0.7rem;
		color: var(--text-muted);
		font-weight: 500;
	}

	.detail-row .value.stock {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.stock-indicator {
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}

	.in-stock .stock-indicator {
		background: var(--success-text);
		box-shadow: 0 0 6px var(--success-text);
	}

	.low-stock {
		color: var(--warning-text);
	}

	.low-stock .stock-indicator {
		background: var(--warning-text);
		box-shadow: 0 0 6px var(--warning-text);
	}

	.out-of-stock {
		color: var(--error-text);
	}

	.out-of-stock .stock-indicator {
		background: var(--error-text);
		box-shadow: 0 0 6px var(--error-text);
	}

	.product-actions {
		display: flex;
		gap: 0.5rem;
		margin-top: auto;
		padding-top: 0.75rem;
		border-top: 1px solid var(--border-subtle);
	}

	.action-btn {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.5rem 0.75rem;
		background: transparent;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-size: 0.8rem;
		font-weight: 600;
		text-decoration: none;
		cursor: pointer;
		transition: all 0.2s;
	}

	.action-btn:hover {
		color: var(--primary-glow);
		border-color: var(--border-hover);
		background: rgba(74, 222, 128, 0.05);
	}

	.action-btn.danger:hover {
		color: var(--error-text);
		border-color: var(--error-border);
		background: var(--error-bg);
	}

	/* Pagination */
	.pagination {
		display: flex;
		justify-content: center;
		gap: 0.5rem;
		padding: 1rem 0;
	}

	.page-btn {
		min-width: 36px;
		min-height: 36px;
		padding: 0 12px;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s;
	}

	.page-btn:hover:not(:disabled) {
		color: var(--text-primary);
		border-color: var(--border-hover);
	}

	.page-btn.active {
		background: var(--primary-glow);
		border-color: var(--primary-glow);
		color: var(--bg-page);
	}

	.page-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.page-dots {
		display: flex;
		align-items: center;
		color: var(--text-muted);
	}

	/* Modal */
	.modal-overlay {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.7);
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
		padding: 1rem;
	}

	.modal {
		width: 100%;
		max-width: 640px;
		max-height: 90vh;
		overflow-y: auto;
		padding: 1.5rem;
	}

	.modal.small {
		max-width: 400px;
	}

	.modal-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1.5rem;
	}

	.modal-header h2 {
		font-size: 1.25rem;
		font-weight: 700;
		color: var(--text-primary);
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
		color: var(--text-primary);
		background: rgba(255, 255, 255, 0.05);
	}

	/* Form */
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

	.form-group.full {
		grid-column: 1 / -1;
	}

	.form-group.checkbox {
		flex-direction: row;
		align-items: center;
	}

	.form-group.checkbox label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		cursor: pointer;
	}

	.form-group label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	.form-group input,
	.form-group select,
	.form-group textarea {
		min-height: 42px;
		padding: 0 12px;
	}

	.form-group textarea {
		padding: 10px 12px;
		resize: vertical;
	}

	.field-hint {
		font-size: 0.7rem;
		color: var(--text-muted);
		margin-top: 2px;
	}

	.section-header {
		margin-top: 1rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border-subtle);
	}

	.section-header h3 {
		font-size: 0.95rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0 0 0.25rem;
	}

	.section-desc {
		font-size: 0.8rem;
		color: var(--text-muted);
		margin: 0;
	}

	.packaging-summary {
		display: flex;
		gap: 2rem;
		padding: 1rem;
		background: rgba(74, 222, 128, 0.05);
		border: 1px solid rgba(74, 222, 128, 0.2);
		border-radius: var(--radius-md);
	}

	.packaging-summary .summary-item {
		display: flex;
		gap: 0.5rem;
	}

	.packaging-summary .label {
		font-size: 0.85rem;
		color: var(--text-secondary);
	}

	.packaging-summary .value {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--primary-glow);
	}

	.modal-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		margin-top: 1.5rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border-subtle);
	}

	.primary-btn.danger {
		background: linear-gradient(135deg, #f87171, #ef4444);
	}

	.modal.small h2 {
		margin-bottom: 0.75rem;
	}

	.modal.small p {
		color: var(--text-secondary);
		margin: 0 0 1rem;
	}

	@media (max-width: 768px) {
		.page-header {
			flex-direction: column;
			align-items: flex-start;
		}

		.filters-bar {
			flex-direction: column;
			align-items: stretch;
		}

		.search-form {
			min-width: 100%;
		}

		.filter-pills {
			overflow-x: auto;
		}

		.form-grid {
			grid-template-columns: 1fr;
		}

		.products-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
