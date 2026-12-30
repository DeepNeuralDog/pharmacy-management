<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';

	let { data, form } = $props<{
		data: {
			product: any;
			batches: any[];
			categories: readonly string[];
			dosageForms: readonly string[];
			baseUnits: readonly { value: string; label: string; forForms: string[] }[];
			primaryPackNames: readonly { value: string | null; label: string; forUnits: string[] }[];
		};
		form: { success?: boolean; error?: string } | null;
	}>();

	let isEditing = $state(false);

	// ============================================================================
	// EDITABLE PRODUCT STATE (initialized when edit mode starts)
	// ============================================================================
	
	let editProduct = $state({
		brandName: '',
		genericName: '',
		barcode: '',
		dosageForm: '',
		strength: '',
		category: '',
		manufacturer: '',
		baseUnit: 'tablet',
		primaryPackName: 'strip',
		unitsPerPrimaryPack: 10,
		primaryPacksPerBox: 3,
		purchasePrice: 0,
		sellingPrice: 0,
		reorderLevel: 10,
		storageLocation: '',
		notes: '',
		requiresPrescription: false
	});

	// Initialize editProduct when entering edit mode
	function startEditing() {
		editProduct = {
			brandName: data.product.brandName || '',
			genericName: data.product.genericName || '',
			barcode: data.product.barcode || '',
			dosageForm: data.product.dosageForm || '',
			strength: data.product.strength || '',
			category: data.product.category || '',
			manufacturer: data.product.manufacturer || '',
			baseUnit: data.product.baseUnit || 'tablet',
			primaryPackName: data.product.primaryPackName || '',
			unitsPerPrimaryPack: data.product.unitsPerPrimaryPack || 1,
			primaryPacksPerBox: data.product.primaryPacksPerBox || 1,
			purchasePrice: data.product.purchasePrice || 0,
			sellingPrice: data.product.sellingPrice || 0,
			reorderLevel: data.product.reorderLevel || 10,
			storageLocation: data.product.storageLocation || '',
			notes: data.product.notes || '',
			requiresPrescription: data.product.requiresPrescription || false
		};
		isEditing = true;
	}

	// ============================================================================
	// DERIVED VALUES FOR PACKAGING
	// ============================================================================
	
	// Is base unit countable (tablets, capsules)?
	let isCountableUnit = $derived(['tablet', 'capsule'].includes(editProduct.baseUnit));
	
	// Calculated packaging
	let unitsPerBox = $derived(
		editProduct.primaryPackName 
			? editProduct.unitsPerPrimaryPack * editProduct.primaryPacksPerBox 
			: editProduct.primaryPacksPerBox
	);
	
	// Pricing unit (auto-determined)
	let pricingUnit = $derived(
		isCountableUnit && editProduct.primaryPackName ? 'primary_pack' : 'base'
	);
	
	// Price per base unit (calculated for display)
	let pricePerUnit = $derived(
		pricingUnit === 'primary_pack' && editProduct.unitsPerPrimaryPack > 1
			? editProduct.sellingPrice / editProduct.unitsPerPrimaryPack
			: editProduct.sellingPrice
	);
	
	let purchasePricePerUnit = $derived(
		pricingUnit === 'primary_pack' && editProduct.unitsPerPrimaryPack > 1
			? editProduct.purchasePrice / editProduct.unitsPerPrimaryPack
			: editProduct.purchasePrice
	);
	
	// Profit margin
	let profitMargin = $derived(
		editProduct.purchasePrice > 0 
			? ((editProduct.sellingPrice - editProduct.purchasePrice) / editProduct.purchasePrice * 100)
			: 0
	);

	// ============================================================================
	// VIEW MODE - Display calculations
	// ============================================================================
	
	// View mode pricing unit
	let viewPricingUnit = $derived(
		data.product.pricingUnit || 
		(['tablet', 'capsule'].includes(data.product.baseUnit) && data.product.primaryPackName ? 'primary_pack' : 'base')
	);
	
	// View mode price per unit
	let viewPricePerUnit = $derived(
		viewPricingUnit === 'primary_pack' && data.product.unitsPerPrimaryPack > 1
			? data.product.sellingPrice / data.product.unitsPerPrimaryPack
			: data.product.sellingPrice
	);
	
	let viewPurchasePricePerUnit = $derived(
		viewPricingUnit === 'primary_pack' && data.product.unitsPerPrimaryPack > 1
			? data.product.purchasePrice / data.product.unitsPerPrimaryPack
			: data.product.purchasePrice
	);

	// ============================================================================
	// HELPER FUNCTIONS
	// ============================================================================
	
	// Get suggested base unit from dosage form
	function getSuggestedBaseUnit(dosageForm: string): string {
		const mapping: Record<string, string> = {
			'Tablet': 'tablet', 'Capsule': 'capsule', 'Syrup': 'bottle',
			'Suspension': 'bottle', 'Injection': 'vial', 'Cream': 'tube',
			'Ointment': 'tube', 'Drops': 'bottle', 'Inhaler': 'inhaler',
			'Suppository': 'suppository', 'Patch': 'patch', 'Gel': 'tube',
			'Powder': 'sachet', 'Solution': 'bottle'
		};
		return mapping[dosageForm] || 'piece';
	}

	// Get suggested primary pack from base unit
	function getSuggestedPrimaryPack(unit: string): string {
		const mapping: Record<string, string> = {
			'tablet': 'strip', 'capsule': 'strip', 'bottle': '',
			'vial': '', 'ampoule': '', 'tube': '', 'inhaler': '',
			'suppository': 'pack', 'patch': 'pack', 'sachet': 'pack', 'piece': 'pack'
		};
		return mapping[unit] ?? '';
	}

	// Get default units per primary pack
	function getDefaultUnits(unit: string): number {
		const mapping: Record<string, number> = {
			'tablet': 10, 'capsule': 10, 'bottle': 1, 'vial': 1, 'ampoule': 1,
			'tube': 1, 'inhaler': 1, 'suppository': 5, 'patch': 7, 'sachet': 10, 'piece': 1
		};
		return mapping[unit] || 1;
	}

	// Handle dosage form change - auto-update packaging
	function handleDosageFormChange() {
		if (editProduct.dosageForm) {
			editProduct.baseUnit = getSuggestedBaseUnit(editProduct.dosageForm);
			editProduct.primaryPackName = getSuggestedPrimaryPack(editProduct.baseUnit);
			editProduct.unitsPerPrimaryPack = getDefaultUnits(editProduct.baseUnit);
		}
	}

	// Handle base unit change - auto-update packaging
	function handleBaseUnitChange() {
		editProduct.primaryPackName = getSuggestedPrimaryPack(editProduct.baseUnit);
		editProduct.unitsPerPrimaryPack = getDefaultUnits(editProduct.baseUnit);
	}

	function getStockClass(current: number | undefined, reorder: number): string {
		if (!current || current === 0) return 'out-of-stock';
		if (current <= reorder) return 'low-stock';
		return 'in-stock';
	}

	function formatDate(date: Date | string): string {
		return new Date(date).toLocaleDateString('en-GB', {
			day: '2-digit',
			month: 'short',
			year: 'numeric'
		});
	}

	function getDaysUntilExpiry(date: Date | string): number {
		const expiry = new Date(date);
		const today = new Date();
		const diff = expiry.getTime() - today.getTime();
		return Math.ceil(diff / (1000 * 60 * 60 * 24));
	}

	function getExpiryClass(days: number): string {
		if (days < 0) return 'expired';
		if (days <= 30) return 'expiring-soon';
		if (days <= 90) return 'expiring-warning';
		return '';
	}

	// Get pricing label based on unit type
	function getPricingLabel(baseUnit: string, primaryPackName: string | null): string {
		if (['tablet', 'capsule'].includes(baseUnit) && primaryPackName) {
			return primaryPackName;
		}
		return baseUnit;
	}

	$effect(() => {
		if (form?.success) {
			isEditing = false;
			invalidateAll();
		}
	});
</script>

<svelte:head>
	<title>{data.product.brandName} - Products</title>
</svelte:head>

<div class="product-detail">
	<header class="page-header">
		<div class="header-content">
			<a href="/pharmacy/products" class="back-link">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<polyline points="15 18 9 12 15 6"></polyline>
				</svg>
				Back to Products
			</a>
			<h1>{data.product.brandName}</h1>
			{#if data.product.genericName}
				<p class="generic-name">{data.product.genericName}</p>
			{/if}
		</div>
		<div class="header-actions">
			{#if !isEditing}
				<button class="secondary-btn" onclick={startEditing}>
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
						<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
					</svg>
					Edit Product
				</button>
			{/if}
			<a href="/pharmacy/inventory/import?product={data.product.id}" class="primary-btn">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<line x1="12" y1="5" x2="12" y2="19"></line>
					<line x1="5" y1="12" x2="19" y2="12"></line>
				</svg>
				Add Stock
			</a>
		</div>
	</header>

	{#if form?.error}
		<div class="error-banner">{form.error}</div>
	{/if}

	{#if form?.success}
		<div class="success-banner">Product updated successfully</div>
	{/if}

	<div class="content-grid">
		<!-- Product Info -->
		<section class="panel glass-panel">
			<h2>Product Information</h2>

			{#if isEditing}
				<form method="POST" action="?/update" use:enhance class="edit-form">
					<!-- Basic Information -->
					<div class="form-section">
						<h3>Basic Information</h3>
						<div class="form-grid">
							<div class="form-group full">
								<label for="brandName">Brand Name *</label>
								<input type="text" id="brandName" name="brandName" bind:value={editProduct.brandName} required class="glass-input" />
							</div>

							<div class="form-group">
								<label for="genericName">Generic Name</label>
								<input type="text" id="genericName" name="genericName" bind:value={editProduct.genericName} class="glass-input" />
							</div>

							<div class="form-group">
								<label for="barcode">Barcode</label>
								<input type="text" id="barcode" name="barcode" bind:value={editProduct.barcode} class="glass-input" />
							</div>

							<div class="form-group">
								<label for="dosageForm">Dosage Form</label>
								<select id="dosageForm" name="dosageForm" bind:value={editProduct.dosageForm} onchange={handleDosageFormChange} class="glass-input">
									<option value="">Select form</option>
									{#each data.dosageForms as dosageForm}
										<option value={dosageForm}>{dosageForm}</option>
									{/each}
								</select>
							</div>

							<div class="form-group">
								<label for="strength">Strength</label>
								<input type="text" id="strength" name="strength" bind:value={editProduct.strength} placeholder="e.g., 500mg" class="glass-input" />
							</div>

							<div class="form-group">
								<label for="category">Category</label>
								<select id="category" name="category" bind:value={editProduct.category} class="glass-input">
									<option value="">Select category</option>
									{#each data.categories as category}
										<option value={category}>{category}</option>
									{/each}
								</select>
							</div>

							<div class="form-group">
								<label for="manufacturer">Manufacturer</label>
								<input type="text" id="manufacturer" name="manufacturer" bind:value={editProduct.manufacturer} class="glass-input" />
							</div>
						</div>
					</div>

					<!-- Packaging Section -->
					<div class="form-section">
						<h3>Packaging Structure</h3>
						<p class="section-desc">
							{#if isCountableUnit}
								Define how this medicine is packaged (e.g., 10 tablets/strip, 3 strips/box)
							{:else}
								Define box quantities (each {editProduct.baseUnit} is sold individually)
							{/if}
						</p>
						<div class="form-grid">
							<div class="form-group">
								<label for="baseUnit">Base Unit</label>
								<select id="baseUnit" name="baseUnit" bind:value={editProduct.baseUnit} onchange={handleBaseUnitChange} class="glass-input">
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
									<select id="primaryPackName" name="primaryPackName" bind:value={editProduct.primaryPackName} class="glass-input">
										<option value="">None (sold individually)</option>
										{#each data.primaryPackNames as pack}
											{#if pack.value}
												<option value={pack.value}>{pack.label}</option>
											{/if}
										{/each}
									</select>
									<span class="field-hint">Strip, blister, etc.</span>
								</div>

								{#if editProduct.primaryPackName}
									<div class="form-group">
										<label for="unitsPerPrimaryPack">{editProduct.baseUnit}s per {editProduct.primaryPackName}</label>
										<input type="number" id="unitsPerPrimaryPack" name="unitsPerPrimaryPack" min="1" bind:value={editProduct.unitsPerPrimaryPack} class="glass-input" />
										<span class="field-hint">e.g., 10 tablets per strip</span>
									</div>

									<div class="form-group">
										<label for="primaryPacksPerBox">{editProduct.primaryPackName}s per Box</label>
										<input type="number" id="primaryPacksPerBox" name="primaryPacksPerBox" min="1" bind:value={editProduct.primaryPacksPerBox} class="glass-input" />
										<span class="field-hint">e.g., 3 strips per box</span>
									</div>
								{:else}
									<!-- No primary pack - tablets sold loose -->
									<input type="hidden" name="unitsPerPrimaryPack" value="1" />
									<div class="form-group">
										<label for="primaryPacksPerBox">{editProduct.baseUnit}s per Box</label>
										<input type="number" id="primaryPacksPerBox" name="primaryPacksPerBox" min="1" bind:value={editProduct.primaryPacksPerBox} class="glass-input" />
										<span class="field-hint">e.g., 30 tablets per box</span>
									</div>
								{/if}
							{:else}
								<!-- Individual units (bottles, vials, inhalers) - simpler packaging -->
								<input type="hidden" name="primaryPackName" value="" />
								<input type="hidden" name="unitsPerPrimaryPack" value="1" />
								
								<div class="form-group">
									<label for="primaryPacksPerBox">{editProduct.baseUnit}s per Box</label>
									<input type="number" id="primaryPacksPerBox" name="primaryPacksPerBox" min="1" bind:value={editProduct.primaryPacksPerBox} class="glass-input" />
									<span class="field-hint">e.g., 1 bottle per box, or 12 vials per box</span>
								</div>
							{/if}

						</div>

						<!-- Packaging Summary -->
						<div class="packaging-summary">
							{#if isCountableUnit && editProduct.primaryPackName}
								<div class="summary-item">
									<span class="label">Per Box:</span>
									<span class="value">{unitsPerBox} {editProduct.baseUnit}s ({editProduct.primaryPacksPerBox} {editProduct.primaryPackName}s)</span>
								</div>
							{:else}
								<div class="summary-item">
									<span class="label">Per Box:</span>
									<span class="value">{editProduct.primaryPacksPerBox} {editProduct.baseUnit}{editProduct.primaryPacksPerBox > 1 ? 's' : ''}</span>
								</div>
							{/if}
						</div>
					</div>

					<!-- Pricing Section -->
					<div class="form-section">
						<h3>Pricing</h3>
						<p class="section-desc">
							{#if isCountableUnit && editProduct.primaryPackName}
								Prices are per <strong>{editProduct.primaryPackName}</strong> ({editProduct.unitsPerPrimaryPack} {editProduct.baseUnit}s)
							{:else}
								Prices are per <strong>{editProduct.baseUnit}</strong>
							{/if}
						</p>

						<!-- Hidden field for pricing unit -->
						<input type="hidden" name="pricingUnit" value={pricingUnit} />

						<div class="form-grid">
							<div class="form-group">
								<label for="purchasePrice">
									Purchase Price (৳/{isCountableUnit && editProduct.primaryPackName ? editProduct.primaryPackName : editProduct.baseUnit})
								</label>
								<input type="number" id="purchasePrice" name="purchasePrice" step="0.01" min="0" bind:value={editProduct.purchasePrice} class="glass-input" />
								{#if isCountableUnit && editProduct.primaryPackName && editProduct.unitsPerPrimaryPack > 1}
									<span class="field-hint calculated">= ৳{purchasePricePerUnit.toFixed(2)}/{editProduct.baseUnit}</span>
								{/if}
							</div>

							<div class="form-group">
								<label for="sellingPrice">
									Selling Price (৳/{isCountableUnit && editProduct.primaryPackName ? editProduct.primaryPackName : editProduct.baseUnit})
								</label>
								<input type="number" id="sellingPrice" name="sellingPrice" step="0.01" min="0" bind:value={editProduct.sellingPrice} class="glass-input" />
								{#if isCountableUnit && editProduct.primaryPackName && editProduct.unitsPerPrimaryPack > 1}
									<span class="field-hint calculated">= ৳{pricePerUnit.toFixed(2)}/{editProduct.baseUnit}</span>
								{/if}
							</div>

							<div class="form-group">
								<label>Profit Margin</label>
								<div class="calculated-field">
									<span class="profit-margin {profitMargin >= 20 ? 'good' : profitMargin >= 10 ? 'ok' : 'low'}">
										{profitMargin.toFixed(1)}%
									</span>
								</div>
							</div>

							<div class="form-group">
								<label for="reorderLevel">Reorder Level ({editProduct.baseUnit}s)</label>
								<input type="number" id="reorderLevel" name="reorderLevel" min="0" bind:value={editProduct.reorderLevel} class="glass-input" />
								<span class="field-hint">Alert when stock falls below this</span>
							</div>
						</div>
					</div>

					<!-- Additional Info -->
					<div class="form-section">
						<h3>Additional Information</h3>
						<div class="form-grid">
							<div class="form-group full">
								<label for="storageLocation">Storage Location</label>
								<input type="text" id="storageLocation" name="storageLocation" bind:value={editProduct.storageLocation} class="glass-input" />
							</div>

							<div class="form-group full">
								<label for="notes">Notes</label>
								<textarea id="notes" name="notes" rows="2" bind:value={editProduct.notes} class="glass-input"></textarea>
							</div>

							<div class="form-group checkbox">
								<label>
									<input type="checkbox" name="requiresPrescription" value="true" checked={editProduct.requiresPrescription} />
									Requires Prescription
								</label>
							</div>
						</div>
					</div>

					<div class="form-actions">
						<button type="button" class="secondary-btn" onclick={() => isEditing = false}>Cancel</button>
						<button type="submit" class="primary-btn">Save Changes</button>
					</div>
				</form>
			{:else}
				<!-- Basic Info -->
				<div class="info-section">
					<h3>Basic Information</h3>
					<div class="info-grid">
						<div class="info-item">
							<span class="label">Barcode</span>
							<span class="value">{data.product.barcode || '-'}</span>
						</div>
						<div class="info-item">
							<span class="label">SKU</span>
							<span class="value">{data.product.sku || '-'}</span>
						</div>
						<div class="info-item">
							<span class="label">Dosage Form</span>
							<span class="value">{data.product.dosageForm || '-'}</span>
						</div>
						<div class="info-item">
							<span class="label">Strength</span>
							<span class="value">{data.product.strength || '-'}</span>
						</div>
						<div class="info-item">
							<span class="label">Category</span>
							<span class="value">{data.product.category || '-'}</span>
						</div>
						<div class="info-item">
							<span class="label">Manufacturer</span>
							<span class="value">{data.product.manufacturer || '-'}</span>
						</div>
					</div>
				</div>

				<!-- Packaging Info -->
				<div class="info-section">
					<h3>Packaging</h3>
					<div class="info-grid">
						<div class="info-item">
							<span class="label">Base Unit</span>
							<span class="value">{data.product.baseUnit || 'piece'}</span>
						</div>
						{#if data.product.primaryPackName}
							<div class="info-item">
								<span class="label">Primary Pack</span>
								<span class="value">{data.product.primaryPackName}</span>
							</div>
							<div class="info-item">
								<span class="label">{data.product.baseUnit}s per {data.product.primaryPackName}</span>
								<span class="value">{data.product.unitsPerPrimaryPack}</span>
							</div>
							<div class="info-item">
								<span class="label">{data.product.primaryPackName}s per Box</span>
								<span class="value">{data.product.primaryPacksPerBox}</span>
							</div>
						{:else}
							<div class="info-item">
								<span class="label">{data.product.baseUnit}s per Box</span>
								<span class="value">{data.product.primaryPacksPerBox || data.product.unitsPerBox || 1}</span>
							</div>
						{/if}
						<div class="info-item highlight">
							<span class="label">Units per Box</span>
							<span class="value">{data.product.unitsPerBox}</span>
						</div>
					</div>
				</div>

				<!-- Pricing Info -->
				<div class="info-section">
					<h3>Pricing</h3>
					<div class="pricing-context">
						{#if viewPricingUnit === 'primary_pack' && data.product.primaryPackName}
							Prices are per <strong>{data.product.primaryPackName}</strong> ({data.product.unitsPerPrimaryPack} {data.product.baseUnit}s)
						{:else}
							Prices are per <strong>{data.product.baseUnit}</strong>
						{/if}
					</div>
					<div class="info-grid">
						<div class="info-item">
							<span class="label">
								Purchase Price 
								{#if viewPricingUnit === 'primary_pack' && data.product.primaryPackName}
									(/{data.product.primaryPackName})
								{:else}
									(/{data.product.baseUnit})
								{/if}
							</span>
							<span class="value">৳{data.product.purchasePrice.toFixed(2)}</span>
						</div>
						<div class="info-item">
							<span class="label">
								Selling Price 
								{#if viewPricingUnit === 'primary_pack' && data.product.primaryPackName}
									(/{data.product.primaryPackName})
								{:else}
									(/{data.product.baseUnit})
								{/if}
							</span>
							<span class="value price">৳{data.product.sellingPrice.toFixed(2)}</span>
						</div>
						{#if viewPricingUnit === 'primary_pack' && data.product.unitsPerPrimaryPack > 1}
							<div class="info-item">
								<span class="label">Purchase Price (/{data.product.baseUnit})</span>
								<span class="value calculated-price">৳{viewPurchasePricePerUnit.toFixed(2)}</span>
							</div>
							<div class="info-item">
								<span class="label">Selling Price (/{data.product.baseUnit})</span>
								<span class="value calculated-price price">৳{viewPricePerUnit.toFixed(2)}</span>
							</div>
						{/if}
						<div class="info-item">
							<span class="label">Profit Margin</span>
							<span class="value">{data.product.purchasePrice > 0 ? ((data.product.sellingPrice - data.product.purchasePrice) / data.product.purchasePrice * 100).toFixed(1) : '0'}%</span>
						</div>
						<div class="info-item">
							<span class="label">Reorder Level</span>
							<span class="value">{data.product.reorderLevel} {data.product.baseUnit}s</span>
						</div>
					</div>
				</div>

				<!-- Additional Info -->
				<div class="info-section">
					<h3>Additional</h3>
					<div class="info-grid">
						<div class="info-item">
							<span class="label">Storage Location</span>
							<span class="value">{data.product.storageLocation || '-'}</span>
						</div>
						<div class="info-item">
							<span class="label">Requires Prescription</span>
							<span class="value">{data.product.requiresPrescription ? 'Yes' : 'No'}</span>
						</div>
						{#if data.product.notes}
							<div class="info-item full">
								<span class="label">Notes</span>
								<span class="value">{data.product.notes}</span>
							</div>
						{/if}
					</div>
				</div>
			{/if}
		</section>

		<!-- Stock Summary -->
		<section class="panel glass-panel stock-summary">
			<h2>Stock Summary</h2>
			<div class="stock-stats">
				<div class="stat">
					<span class="stat-value {getStockClass(data.product.currentStock, data.product.reorderLevel)}">
						{data.product.currentStock ?? 0}
					</span>
					<span class="stat-label">Current Stock</span>
				</div>
				<div class="stat">
					<span class="stat-value">{data.batches.length}</span>
					<span class="stat-label">Batches</span>
				</div>
				<div class="stat">
					<span class="stat-value">
						{data.batches.filter((b: any) => getDaysUntilExpiry(b.expiryDate) <= 30 && b.quantity > 0).length}
					</span>
					<span class="stat-label">Expiring Soon</span>
				</div>
			</div>
		</section>
	</div>

	<!-- Stock Batches -->
	<section class="panel glass-panel batches-section">
		<div class="panel-header">
			<h2>Stock Batches</h2>
			<a href="/pharmacy/inventory/import?product={data.product.id}" class="add-btn">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<line x1="12" y1="5" x2="12" y2="19"></line>
					<line x1="5" y1="12" x2="19" y2="12"></line>
				</svg>
				Add Batch
			</a>
		</div>

		{#if data.batches.length === 0}
			<div class="empty-state">
				<p>No stock batches found</p>
				<a href="/pharmacy/inventory/import?product={data.product.id}" class="primary-btn">Add Stock</a>
			</div>
		{:else}
			<div class="batches-table">
				<table>
					<thead>
						<tr>
							<th>Batch Number</th>
							<th>Quantity</th>
							<th>Expiry Date</th>
							<th>Purchase Price</th>
							<th>Received</th>
						</tr>
					</thead>
					<tbody>
						{#each data.batches as batch}
							{@const daysToExpiry = getDaysUntilExpiry(batch.expiryDate)}
							<tr class={getExpiryClass(daysToExpiry)}>
								<td class="batch-number">{batch.batchNumber}</td>
								<td class="quantity {batch.quantity === 0 ? 'empty' : ''}">{batch.quantity}</td>
								<td class="expiry">
									{formatDate(batch.expiryDate)}
									{#if daysToExpiry < 0}
										<span class="expiry-badge expired">Expired</span>
									{:else if daysToExpiry <= 30}
										<span class="expiry-badge soon">{daysToExpiry}d</span>
									{:else if daysToExpiry <= 90}
										<span class="expiry-badge warning">{daysToExpiry}d</span>
									{/if}
								</td>
								<td>৳{batch.purchasePrice?.toFixed(2) || '-'}</td>
								<td>{formatDate(batch.receivedAt)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</section>
</div>

<style>
	.product-detail {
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
		font-size: 1.75rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0 0 0.25rem;
	}

	.generic-name {
		color: var(--text-secondary);
		margin: 0;
	}

	h2 {
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0 0 1rem;
	}

	.header-actions {
		display: flex;
		gap: 0.75rem;
	}

	.secondary-btn, .primary-btn {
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

	.success-banner {
		background: var(--success-bg);
		border: 1px solid var(--success-border);
		color: var(--success-text);
		padding: 1rem;
		border-radius: var(--radius-md);
	}

	.content-grid {
		display: grid;
		grid-template-columns: 1fr 300px;
		gap: 1.5rem;
	}

	.panel {
		padding: 1.25rem;
	}

	/* Info Grid */
	.info-grid {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 1rem;
	}

	.info-item {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.info-item.full {
		grid-column: 1 / -1;
	}

	.info-item .label {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.info-item .value {
		font-size: 0.95rem;
		color: var(--text-primary);
	}

	.info-item .value.price {
		color: var(--primary-glow);
		font-weight: 700;
	}

	/* Stock Summary */
	.stock-summary {
		height: fit-content;
	}

	.stock-stats {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.stat {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		padding: 1rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-md);
	}

	.stat-value {
		font-size: 2rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.stat-value.in-stock {
		color: var(--success-text);
	}

	.stat-value.low-stock {
		color: var(--warning-text);
	}

	.stat-value.out-of-stock {
		color: var(--error-text);
	}

	.stat-label {
		font-size: 0.8rem;
		color: var(--text-muted);
		margin-top: 0.25rem;
	}

	/* Form */
	.edit-form {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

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
	}

	.field-hint.calculated {
		color: var(--primary-glow);
		font-weight: 600;
	}

	/* Form sections */
	.form-section {
		padding-bottom: 1.5rem;
		border-bottom: 1px solid var(--border-subtle);
		margin-bottom: 1.5rem;
	}

	.form-section:last-of-type {
		border-bottom: none;
		padding-bottom: 0;
		margin-bottom: 0;
	}

	.form-section h3 {
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0 0 0.5rem;
	}

	.section-desc {
		font-size: 0.8rem;
		color: var(--text-muted);
		margin: 0 0 1rem;
	}

	.section-desc strong {
		color: var(--primary-glow);
	}

	/* Packaging summary */
	.packaging-summary {
		display: flex;
		gap: 2rem;
		padding: 0.75rem 1rem;
		background: rgba(74, 222, 128, 0.05);
		border: 1px solid rgba(74, 222, 128, 0.2);
		border-radius: var(--radius-md);
		margin-top: 1rem;
	}

	.packaging-summary .summary-item {
		display: flex;
		gap: 0.5rem;
	}

	.packaging-summary .label {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.packaging-summary .value {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--primary-glow);
	}

	/* Calculated field */
	.calculated-field {
		display: flex;
		align-items: center;
		min-height: 42px;
		padding: 0 12px;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
	}

	.profit-margin {
		font-size: 1.1rem;
		font-weight: 700;
	}

	.profit-margin.good {
		color: var(--success-text);
	}

	.profit-margin.ok {
		color: var(--warning-text);
	}

	.profit-margin.low {
		color: var(--error-text);
	}

	/* View mode sections */
	.info-section {
		padding-bottom: 1.25rem;
		border-bottom: 1px solid var(--border-subtle);
		margin-bottom: 1.25rem;
	}

	.info-section:last-child {
		border-bottom: none;
		padding-bottom: 0;
		margin-bottom: 0;
	}

	.info-section h3 {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		margin: 0 0 0.75rem;
	}

	.pricing-context {
		font-size: 0.8rem;
		color: var(--text-muted);
		margin-bottom: 0.75rem;
	}

	.pricing-context strong {
		color: var(--primary-glow);
	}

	.info-item.highlight {
		background: rgba(74, 222, 128, 0.05);
		padding: 0.5rem;
		border-radius: var(--radius-sm);
	}

	.calculated-price {
		font-style: italic;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border-subtle);
	}

	/* Batches Section */
	.batches-section {
		grid-column: 1 / -1;
	}

	.panel-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}

	.panel-header h2 {
		margin: 0;
	}

	.add-btn {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.5rem 0.75rem;
		background: transparent;
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-sm);
		color: var(--primary-glow);
		font-size: 0.8rem;
		font-weight: 600;
		text-decoration: none;
		transition: all 0.2s;
	}

	.add-btn:hover {
		background: rgba(74, 222, 128, 0.1);
		border-color: var(--border-hover);
	}

	.empty-state {
		text-align: center;
		padding: 2rem;
		color: var(--text-muted);
	}

	.empty-state p {
		margin: 0 0 1rem;
	}

	.batches-table {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th, td {
		text-align: left;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid var(--border-subtle);
	}

	th {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		background: rgba(255, 255, 255, 0.02);
	}

	td {
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.batch-number {
		font-weight: 600;
	}

	.quantity.empty {
		color: var(--text-muted);
	}

	.expiry {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.expiry-badge {
		padding: 2px 8px;
		border-radius: var(--radius-pill);
		font-size: 0.7rem;
		font-weight: 700;
	}

	.expiry-badge.expired {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.expiry-badge.soon {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.expiry-badge.warning {
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	tr.expired {
		background: rgba(239, 68, 68, 0.05);
	}

	tr.expiring-soon {
		background: rgba(239, 68, 68, 0.03);
	}

	tr.expiring-warning {
		background: rgba(251, 191, 36, 0.03);
	}

	@media (max-width: 900px) {
		.content-grid {
			grid-template-columns: 1fr;
		}

		.page-header {
			flex-direction: column;
			align-items: flex-start;
		}

		.form-grid, .info-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
