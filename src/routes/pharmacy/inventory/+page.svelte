<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';

	let { data } = $props<{
		data: {
			tab: string;
			lowStockItems: Array<{
				productId: number;
				brandName: string;
				genericName: string | null;
				strength: string | null;
				baseUnit: string;
				primaryPackName: string | null;
				unitsPerPrimaryPack: number;
				primaryPacksPerBox: number;
				reorderLevel: number;
				currentStock: number;
			}>;
			expiringSoonItems: Array<{
				productId: number;
				batchId: number;
				brandName: string;
				genericName: string | null;
				strength: string | null;
				batchNumber: string;
				quantity: number;
				expiryDate: Date;
				daysToExpiry: number;
			}>;
			expiredItems: Array<{
				productId: number;
				batchId: number;
				brandName: string;
				genericName: string | null;
				strength: string | null;
				batchNumber: string;
				quantity: number;
				expiryDate: Date;
				daysExpired: number;
			}>;
			summary: {
				lowStockCount: number;
				expiringCount: number;
				expiredCount: number;
			};
		};
	}>();

	function handleTabChange(newTab: string) {
		const params = new URLSearchParams($page.url.searchParams);
		params.set('tab', newTab);
		goto(`?${params.toString()}`);
	}

	function formatDate(date: Date | string): string {
		return new Date(date).toLocaleDateString('en-GB', {
			day: '2-digit',
			month: 'short',
			year: 'numeric'
		});
	}

	function getExpiryClass(days: number): string {
		if (days <= 7) return 'critical';
		if (days <= 30) return 'warning';
		return 'caution';
	}

	function getStockClass(current: number, reorder: number): string {
		if (current === 0) return 'out-of-stock';
		if (current <= reorder * 0.5) return 'critical';
		return 'low';
	}
	
	// Get stock display with unit context
	function getStockDisplay(item: { currentStock: number; baseUnit: string; primaryPackName: string | null; unitsPerPrimaryPack: number; primaryPacksPerBox: number }): { base: string; context: string } {
		const unitsPerBox = item.unitsPerPrimaryPack * item.primaryPacksPerBox;
		const baseLabel = capitalizeFirst(item.baseUnit) + 's';
		
		if (item.primaryPackName && item.unitsPerPrimaryPack > 1) {
			// Has strips/packs
			const strips = Math.floor(item.currentStock / item.unitsPerPrimaryPack);
			const boxes = Math.floor(item.currentStock / unitsPerBox);
			if (boxes >= 1) {
				return { 
					base: `${item.currentStock} ${baseLabel}`, 
					context: `(${boxes.toFixed(1)} boxes)` 
				};
			} else if (strips >= 1) {
				return { 
					base: `${item.currentStock} ${baseLabel}`, 
					context: `(${strips} ${item.primaryPackName}s)` 
				};
			}
		}
		return { base: `${item.currentStock} ${baseLabel}`, context: '' };
	}
	
	function capitalizeFirst(str: string): string {
		return str.charAt(0).toUpperCase() + str.slice(1);
	}
</script>

<svelte:head>
	<title>Inventory - Pharmacy</title>
</svelte:head>

<div class="inventory-page">
	<header class="page-header">
		<div class="header-content">
			<p class="eyebrow">Pharmacy</p>
			<h1>Inventory</h1>
			<p class="lede">Monitor stock levels and expiry dates</p>
		</div>
		<a href="/pharmacy/inventory/import" class="primary-btn">
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
				<line x1="12" y1="5" x2="12" y2="19"></line>
				<line x1="5" y1="12" x2="19" y2="12"></line>
			</svg>
			Import Stock
		</a>
	</header>

	<!-- Summary Cards -->
	<div class="summary-cards">
		<div class="summary-card glass-panel warning" class:active={data.tab === 'low-stock'}>
			<div class="summary-icon">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
					<line x1="12" y1="9" x2="12" y2="13"></line>
					<line x1="12" y1="17" x2="12.01" y2="17"></line>
				</svg>
			</div>
			<div class="summary-content">
				<span class="summary-label">Low Stock</span>
				<span class="summary-value">{data.summary.lowStockCount}</span>
			</div>
		</div>

		<div class="summary-card glass-panel caution" class:active={data.tab === 'expiring'}>
			<div class="summary-icon">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<circle cx="12" cy="12" r="10"></circle>
					<polyline points="12 6 12 12 16 14"></polyline>
				</svg>
			</div>
			<div class="summary-content">
				<span class="summary-label">Expiring Soon</span>
				<span class="summary-value">{data.summary.expiringCount}</span>
			</div>
		</div>

		<div class="summary-card glass-panel error" class:active={data.tab === 'expired'}>
			<div class="summary-icon">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<circle cx="12" cy="12" r="10"></circle>
					<line x1="15" y1="9" x2="9" y2="15"></line>
					<line x1="9" y1="9" x2="15" y2="15"></line>
				</svg>
			</div>
			<div class="summary-content">
				<span class="summary-label">Expired</span>
				<span class="summary-value">{data.summary.expiredCount}</span>
			</div>
		</div>
	</div>

	<!-- Tabs -->
	<div class="tabs-bar">
		<button 
			class="tab-btn" 
			class:active={data.tab === 'low-stock'}
			onclick={() => handleTabChange('low-stock')}
		>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
			</svg>
			Low Stock
			{#if data.summary.lowStockCount > 0}
				<span class="badge warning">{data.summary.lowStockCount}</span>
			{/if}
		</button>
		<button 
			class="tab-btn"
			class:active={data.tab === 'expiring'}
			onclick={() => handleTabChange('expiring')}
		>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="12" cy="12" r="10"></circle>
				<polyline points="12 6 12 12 16 14"></polyline>
			</svg>
			Expiring Soon
			{#if data.summary.expiringCount > 0}
				<span class="badge caution">{data.summary.expiringCount}</span>
			{/if}
		</button>
		<button 
			class="tab-btn"
			class:active={data.tab === 'expired'}
			onclick={() => handleTabChange('expired')}
		>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<circle cx="12" cy="12" r="10"></circle>
				<line x1="15" y1="9" x2="9" y2="15"></line>
				<line x1="9" y1="9" x2="15" y2="15"></line>
			</svg>
			Expired
			{#if data.summary.expiredCount > 0}
				<span class="badge error">{data.summary.expiredCount}</span>
			{/if}
		</button>
	</div>

	<!-- Tab Content -->
	<div class="tab-content">
		{#if data.tab === 'low-stock'}
			<div class="panel glass-panel">
				<div class="panel-header">
					<h2>Low Stock Products</h2>
					<p class="panel-desc">Products at or below reorder level</p>
				</div>

				{#if data.lowStockItems.length === 0}
					<div class="empty-state">
						<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
							<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
							<polyline points="22 4 12 14.01 9 11.01"></polyline>
						</svg>
						<h3>All stocked up!</h3>
						<p>No products are below their reorder level</p>
					</div>
				{:else}
					<div class="inventory-table">
						<table>
							<thead>
								<tr>
									<th>Product</th>
									<th>Current Stock</th>
									<th>Reorder Level</th>
									<th>Status</th>
									<th>Actions</th>
								</tr>
							</thead>
							<tbody>
								{#each data.lowStockItems as item}
									<tr>
										<td>
											<div class="product-cell">
												<span class="product-name">{item.brandName}</span>
												{#if item.genericName}
													<span class="product-generic">{item.genericName}</span>
												{/if}
												{#if item.strength}
													<span class="product-strength">{item.strength}</span>
												{/if}
											</div>
										</td>
										<td>
											<span class="stock-value {getStockClass(item.currentStock, item.reorderLevel)}">
												{getStockDisplay(item).base}
											</span>
											{#if getStockDisplay(item).context}
												<span class="stock-context">{getStockDisplay(item).context}</span>
											{/if}
										</td>
										<td>{item.reorderLevel} {capitalizeFirst(item.baseUnit)}s</td>
										<td>
											<span class="status-badge {getStockClass(item.currentStock, item.reorderLevel)}">
												{#if item.currentStock === 0}
													Out of Stock
												{:else if item.currentStock <= item.reorderLevel * 0.5}
													Critical
												{:else}
													Low Stock
												{/if}
											</span>
										</td>
										<td>
											<div class="row-actions">
												<a href="/pharmacy/orders/new?product={item.productId}" class="action-btn">
													<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
														<rect x="1" y="3" width="15" height="13"></rect>
														<polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
														<circle cx="5.5" cy="18.5" r="2.5"></circle>
														<circle cx="18.5" cy="18.5" r="2.5"></circle>
													</svg>
													Order
												</a>
												<a href="/pharmacy/inventory/import?product={item.productId}" class="action-btn">
													<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
														<line x1="12" y1="5" x2="12" y2="19"></line>
														<line x1="5" y1="12" x2="19" y2="12"></line>
													</svg>
													Add Stock
												</a>
											</div>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>
		{:else if data.tab === 'expiring'}
			<div class="panel glass-panel">
				<div class="panel-header">
					<h2>Expiring Soon</h2>
					<p class="panel-desc">Batches expiring within 90 days</p>
				</div>

				{#if data.expiringSoonItems.length === 0}
					<div class="empty-state">
						<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
							<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
							<polyline points="22 4 12 14.01 9 11.01"></polyline>
						</svg>
						<h3>No expiring products</h3>
						<p>No batches are expiring within the next 90 days</p>
					</div>
				{:else}
					<div class="inventory-table">
						<table>
							<thead>
								<tr>
									<th>Product</th>
									<th>Batch</th>
									<th>Quantity</th>
									<th>Expiry Date</th>
									<th>Days Left</th>
									<th>Actions</th>
								</tr>
							</thead>
							<tbody>
								{#each data.expiringSoonItems as item}
									<tr>
										<td>
											<div class="product-cell">
												<span class="product-name">{item.brandName}</span>
												{#if item.genericName}
													<span class="product-generic">{item.genericName}</span>
												{/if}
												{#if item.strength}
													<span class="product-strength">{item.strength}</span>
												{/if}
											</div>
										</td>
										<td><span class="batch-number">{item.batchNumber}</span></td>
										<td>{item.quantity}</td>
										<td>{formatDate(item.expiryDate)}</td>
										<td>
											<span class="days-badge {getExpiryClass(item.daysToExpiry)}">
												{item.daysToExpiry} days
											</span>
										</td>
										<td>
											<div class="row-actions">
												<a href="/pharmacy/products/{item.productId}" class="action-btn">
													<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
														<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
														<circle cx="12" cy="12" r="3"></circle>
													</svg>
													View
												</a>
											</div>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>
		{:else if data.tab === 'expired'}
			<div class="panel glass-panel">
				<div class="panel-header">
					<h2>Expired Products</h2>
					<p class="panel-desc">Batches past their expiry date</p>
				</div>

				{#if data.expiredItems.length === 0}
					<div class="empty-state">
						<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
							<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
							<polyline points="22 4 12 14.01 9 11.01"></polyline>
						</svg>
						<h3>No expired products</h3>
						<p>All batches are within their validity period</p>
					</div>
				{:else}
					<div class="inventory-table">
						<table>
							<thead>
								<tr>
									<th>Product</th>
									<th>Batch</th>
									<th>Quantity</th>
									<th>Expiry Date</th>
									<th>Days Expired</th>
									<th>Actions</th>
								</tr>
							</thead>
							<tbody>
								{#each data.expiredItems as item}
									<tr class="expired-row">
										<td>
											<div class="product-cell">
												<span class="product-name">{item.brandName}</span>
												{#if item.genericName}
													<span class="product-generic">{item.genericName}</span>
												{/if}
												{#if item.strength}
													<span class="product-strength">{item.strength}</span>
												{/if}
											</div>
										</td>
										<td><span class="batch-number">{item.batchNumber}</span></td>
										<td>{item.quantity}</td>
										<td>{formatDate(item.expiryDate)}</td>
										<td>
											<span class="days-badge error">
												{item.daysExpired} days ago
											</span>
										</td>
										<td>
											<div class="row-actions">
												<button class="action-btn danger">
													<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
														<polyline points="3 6 5 6 21 6"></polyline>
														<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
													</svg>
													Dispose
												</button>
											</div>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.inventory-page {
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

	h2 {
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0;
	}

	.primary-btn {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	/* Summary Cards */
	.summary-cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 1rem;
	}

	.summary-card {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1.25rem;
		cursor: pointer;
		transition: all 0.2s;
	}

	.summary-card:hover {
		border-color: var(--border-hover);
	}

	.summary-card.active {
		border-color: var(--primary-glow);
		box-shadow: 0 0 20px rgba(74, 222, 128, 0.15);
	}

	.summary-card.warning .summary-icon {
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	.summary-card.caution .summary-icon {
		background: rgba(251, 191, 36, 0.15);
		color: #fbbf24;
	}

	.summary-card.error .summary-icon {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.summary-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 48px;
		height: 48px;
		border-radius: var(--radius-md);
		flex-shrink: 0;
	}

	.summary-content {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.summary-label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	.summary-value {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	/* Tabs */
	.tabs-bar {
		display: flex;
		gap: 0.25rem;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		padding: 4px;
		width: fit-content;
	}

	.tab-btn {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem 1.25rem;
		background: transparent;
		border: none;
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-size: 0.9rem;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s;
	}

	.tab-btn:hover {
		color: var(--text-primary);
		background: rgba(255, 255, 255, 0.05);
	}

	.tab-btn.active {
		color: var(--bg-page);
		background: var(--primary-glow);
	}

	.tab-btn.active .badge {
		background: rgba(0, 0, 0, 0.3);
		color: white;
	}

	.badge {
		padding: 2px 8px;
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		font-weight: 700;
	}

	.badge.warning {
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	.badge.caution {
		background: rgba(251, 191, 36, 0.15);
		color: #fbbf24;
	}

	.badge.error {
		background: var(--error-bg);
		color: var(--error-text);
	}

	/* Panel */
	.panel {
		padding: 1.5rem;
	}

	.panel-header {
		margin-bottom: 1.5rem;
	}

	.panel-desc {
		color: var(--text-muted);
		font-size: 0.85rem;
		margin: 0.25rem 0 0;
	}

	/* Empty State */
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.75rem;
		padding: 3rem 2rem;
		text-align: center;
		color: var(--text-muted);
	}

	.empty-state svg {
		color: var(--success-text);
	}

	.empty-state h3 {
		color: var(--text-primary);
		font-size: 1rem;
		margin: 0;
	}

	.empty-state p {
		margin: 0;
		font-size: 0.9rem;
	}

	/* Table */
	.inventory-table {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th {
		text-align: left;
		padding: 0.75rem 1rem;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		border-bottom: 1px solid var(--border-subtle);
	}

	td {
		padding: 1rem;
		border-bottom: 1px solid var(--border-subtle);
		vertical-align: middle;
	}

	tr:last-child td {
		border-bottom: none;
	}

	tr:hover {
		background: rgba(255, 255, 255, 0.02);
	}

	.expired-row {
		background: rgba(239, 68, 68, 0.05);
	}

	.expired-row:hover {
		background: rgba(239, 68, 68, 0.08);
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

	.product-generic {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.product-strength {
		font-size: 0.75rem;
		color: var(--primary-glow);
		font-weight: 600;
	}

	.batch-number {
		font-family: monospace;
		font-size: 0.85rem;
		color: var(--text-secondary);
	}

	.stock-value {
		font-weight: 700;
		font-size: 1.1rem;
	}

	.stock-value.out-of-stock {
		color: var(--error-text);
	}

	.stock-value.critical {
		color: var(--error-text);
	}

	.stock-value.low {
		color: var(--warning-text);
	}

	.stock-context {
		display: block;
		font-size: 0.75rem;
		font-weight: 400;
		color: var(--text-muted);
		margin-top: 2px;
	}

	.status-badge {
		display: inline-block;
		padding: 4px 10px;
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		font-weight: 700;
	}

	.status-badge.out-of-stock {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.status-badge.critical {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.status-badge.low {
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	.days-badge {
		display: inline-block;
		padding: 4px 10px;
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		font-weight: 700;
	}

	.days-badge.critical {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.days-badge.warning {
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	.days-badge.caution {
		background: rgba(251, 191, 36, 0.15);
		color: #fbbf24;
	}

	.days-badge.error {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.row-actions {
		display: flex;
		gap: 0.5rem;
	}

	.action-btn {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.4rem 0.75rem;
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

	@media (max-width: 768px) {
		.page-header {
			flex-direction: column;
			align-items: flex-start;
		}

		.summary-cards {
			grid-template-columns: 1fr;
		}

		.tabs-bar {
			width: 100%;
			overflow-x: auto;
		}

		.tab-btn {
			flex: 1;
			justify-content: center;
			white-space: nowrap;
		}

		table {
			font-size: 0.85rem;
		}

		th, td {
			padding: 0.75rem 0.5rem;
		}
	}
</style>
