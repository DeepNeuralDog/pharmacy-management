<script lang="ts">
	import { formatCurrency } from '$lib/currency';

	/** @type {import('./$types').PageData} */
	export let data;

	const metrics = data.metrics;
	const settings = data.settings;

	function formatNumber(num: number): string {
		return new Intl.NumberFormat('en-IN').format(num);
	}

	function getStockStatusColor(current: number, reorder: number): string {
		if (current === 0) return 'var(--error-text)';
		if (current <= reorder) return 'var(--warning-text)';
		return 'var(--success-text)';
	}
</script>

<svelte:head>
	<title>Pharmacy Dashboard - Prescription Reader</title>
</svelte:head>

<div class="dashboard">
	<header class="page-header">
		<div class="header-content">
			<p class="eyebrow">Pharmacy</p>
			<h1>Dashboard</h1>
			<p class="lede">Overview of your pharmacy operations</p>
		</div>
		<div class="header-actions">
			<a href="/pharmacy/sales/new" class="primary-btn">New Sale</a>
		</div>
	</header>

	<!-- KPI Cards -->
	<div class="kpi-grid">
		<div class="kpi-card glass-panel">
			<div class="kpi-icon">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
					<polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
					<line x1="12" y1="22.08" x2="12" y2="12"></line>
				</svg>
			</div>
			<div class="kpi-content">
				<span class="kpi-label">Total Products</span>
				<span class="kpi-value">{formatNumber(metrics.totalProducts)}</span>
			</div>
		</div>

		<div class="kpi-card glass-panel">
			<div class="kpi-icon stock-value">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<line x1="12" y1="1" x2="12" y2="23"></line>
					<path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
				</svg>
			</div>
			<div class="kpi-content">
				<span class="kpi-label">Stock Value</span>
				<span class="kpi-value">{formatCurrency(metrics.totalStockValue, settings)}</span>
			</div>
		</div>

		<div class="kpi-card glass-panel warning">
			<div class="kpi-icon">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
					<line x1="12" y1="9" x2="12" y2="13"></line>
					<line x1="12" y1="17" x2="12.01" y2="17"></line>
				</svg>
			</div>
			<div class="kpi-content">
				<span class="kpi-label">Low Stock Items</span>
				<span class="kpi-value">{metrics.lowStockCount}</span>
			</div>
		</div>

		<div class="kpi-card glass-panel" class:warning={metrics.expiring30dCount > 0}>
			<div class="kpi-icon">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<circle cx="12" cy="12" r="10"></circle>
					<polyline points="12 6 12 12 16 14"></polyline>
				</svg>
			</div>
			<div class="kpi-content">
				<span class="kpi-label">Expiring (30d)</span>
				<span class="kpi-value">{metrics.expiring30dCount}</span>
			</div>
		</div>
	</div>

	<!-- Sales Summary -->
	<div class="sales-summary">
		<div class="summary-card glass-panel">
			<span class="summary-label">Today's Sales</span>
			<span class="summary-value">{formatCurrency(metrics.todaySalesTotal, settings)}</span>
			<span class="summary-count">{metrics.todaySalesCount} transactions</span>
		</div>
		<div class="summary-card glass-panel">
			<span class="summary-label">This Week</span>
			<span class="summary-value">{formatCurrency(metrics.weekSalesTotal, settings)}</span>
		</div>
		<div class="summary-card glass-panel">
			<span class="summary-label">This Month</span>
			<span class="summary-value">{formatCurrency(metrics.monthSalesTotal, settings)}</span>
		</div>
	</div>

	<!-- Main Content Grid -->
	<div class="content-grid">
		<!-- Hot Selling Products -->
		<section class="panel glass-panel hot-selling">
			<h2>Hot Selling (7 Days)</h2>
			{#if metrics.hotSellingProducts.length === 0}
				<p class="empty-state">No sales data available</p>
			{:else}
				<div class="hot-selling-list">
					{#each metrics.hotSellingProducts as product, index}
						<div class="hot-item">
							<span class="rank">#{index + 1}</span>
							<span class="name">{product.brandName}</span>
							<span class="qty">{product.quantity} sold</span>
							<div class="bar" style="width: {(product.quantity / metrics.hotSellingProducts[0].quantity) * 100}%"></div>
						</div>
					{/each}
				</div>
			{/if}
		</section>

		<!-- Reorder Suggestions -->
		<section class="panel glass-panel reorder">
			<div class="panel-header">
				<h2>Reorder Suggestions</h2>
				<a href="/pharmacy/inventory/low-stock" class="view-all">View All</a>
			</div>
			{#if metrics.reorderSuggestions.length === 0}
				<p class="empty-state">All products are well-stocked</p>
			{:else}
				<div class="reorder-list">
					{#each metrics.reorderSuggestions.slice(0, 8) as item}
						<div class="reorder-item">
							<div class="item-info">
								<span class="name">{item.brandName}</span>
								<span class="stock" style="color: {getStockStatusColor(item.currentStock, item.reorderLevel)}">
									{item.currentStock} / {item.reorderLevel} min
								</span>
							</div>
							<a href="/pharmacy/orders/new?product={item.productId}" class="order-btn">Order</a>
						</div>
					{/each}
				</div>
			{/if}
		</section>
	</div>

	<!-- Alerts Section -->
	{#if metrics.expiredCount > 0 || metrics.pendingFulfillmentCount > 0 || metrics.pendingOrdersCount > 0}
		<section class="alerts-section">
			<h2>Alerts</h2>
			<div class="alerts-grid">
				{#if metrics.expiredCount > 0}
					<div class="alert-card error">
						<div class="alert-icon">
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<circle cx="12" cy="12" r="10"></circle>
								<line x1="15" y1="9" x2="9" y2="15"></line>
								<line x1="9" y1="9" x2="15" y2="15"></line>
							</svg>
						</div>
						<div class="alert-content">
							<span class="alert-title">{metrics.expiredCount} Expired Items</span>
							<span class="alert-desc">Products past expiry date</span>
						</div>
						<a href="/pharmacy/inventory?tab=expired" class="alert-action">Review</a>
					</div>
				{/if}

				{#if metrics.pendingFulfillmentCount > 0}
					<div class="alert-card warning">
						<div class="alert-icon">
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
								<polyline points="14 2 14 8 20 8"></polyline>
								<line x1="16" y1="13" x2="8" y2="13"></line>
								<line x1="16" y1="17" x2="8" y2="17"></line>
								<polyline points="10 9 9 9 8 9"></polyline>
							</svg>
						</div>
						<div class="alert-content">
							<span class="alert-title">{metrics.pendingFulfillmentCount} Prescriptions Pending</span>
							<span class="alert-desc">Awaiting dispensing</span>
						</div>
						<a href="/pharmacy/sales?status=pending_fulfillment" class="alert-action">Fulfill</a>
					</div>
				{/if}

				{#if metrics.pendingOrdersCount > 0}
					<div class="alert-card info">
						<div class="alert-icon">
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<rect x="1" y="3" width="15" height="13"></rect>
								<polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
								<circle cx="5.5" cy="18.5" r="2.5"></circle>
								<circle cx="18.5" cy="18.5" r="2.5"></circle>
							</svg>
						</div>
						<div class="alert-content">
							<span class="alert-title">{metrics.pendingOrdersCount} Orders Pending</span>
							<span class="alert-desc">Awaiting delivery</span>
						</div>
						<a href="/pharmacy/orders?status=ordered" class="alert-action">Track</a>
					</div>
				{/if}
			</div>
		</section>
	{/if}
</div>

<style>
	.dashboard {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
		margin-bottom: 0.5rem;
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
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0 0 1rem;
	}

	/* KPI Cards */
	.kpi-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 1rem;
	}

	.kpi-card {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1.25rem;
	}

	.kpi-card.warning .kpi-icon {
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	.kpi-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 48px;
		height: 48px;
		border-radius: var(--radius-md);
		background: var(--success-bg);
		color: var(--success-text);
		flex-shrink: 0;
	}

	.kpi-icon.stock-value {
		background: rgba(74, 222, 128, 0.15);
		color: var(--primary-glow);
	}

	.kpi-content {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.kpi-label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	.kpi-value {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	/* Sales Summary */
	.sales-summary {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
		gap: 1rem;
	}

	.summary-card {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.summary-label {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	.summary-value {
		font-size: 1.25rem;
		font-weight: 700;
		color: var(--primary-glow);
	}

	.summary-count {
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	/* Content Grid */
	.content-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
		gap: 1.5rem;
	}

	.panel {
		padding: 1.25rem;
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

	.view-all {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--primary-glow);
		text-decoration: none;
	}

	.view-all:hover {
		text-decoration: underline;
	}

	.empty-state {
		color: var(--text-muted);
		font-size: 0.9rem;
		text-align: center;
		padding: 2rem 0;
	}

	/* Hot Selling */
	.hot-selling-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.hot-item {
		position: relative;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.75rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-sm);
		overflow: hidden;
	}

	.hot-item .bar {
		position: absolute;
		left: 0;
		top: 0;
		height: 100%;
		background: linear-gradient(90deg, rgba(74, 222, 128, 0.15), rgba(74, 222, 128, 0.05));
		z-index: 0;
	}

	.rank {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--primary-glow);
		min-width: 24px;
		z-index: 1;
	}

	.hot-item .name {
		flex: 1;
		font-size: 0.9rem;
		font-weight: 500;
		color: var(--text-primary);
		z-index: 1;
	}

	.hot-item .qty {
		font-size: 0.8rem;
		font-weight: 600;
		color: var(--text-secondary);
		z-index: 1;
	}

	/* Reorder List */
	.reorder-list {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.reorder-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.75rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-sm);
	}

	.item-info {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.item-info .name {
		font-size: 0.9rem;
		font-weight: 500;
		color: var(--text-primary);
	}

	.item-info .stock {
		font-size: 0.75rem;
		font-weight: 600;
	}

	.order-btn {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--primary-glow);
		padding: 0.4rem 0.75rem;
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-sm);
		text-decoration: none;
		transition: all 0.2s;
	}

	.order-btn:hover {
		background: var(--bg-panel);
		border-color: var(--border-hover);
	}

	/* Alerts */
	.alerts-section h2 {
		margin-bottom: 1rem;
	}

	.alerts-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
		gap: 1rem;
	}

	.alert-card {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1rem;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
	}

	.alert-card.error {
		border-color: var(--error-border);
		background: var(--error-bg);
	}

	.alert-card.warning {
		border-color: var(--warning-border);
		background: var(--warning-bg);
	}

	.alert-card.info {
		border-color: rgba(59, 130, 246, 0.2);
		background: rgba(59, 130, 246, 0.1);
	}

	.alert-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		border-radius: var(--radius-sm);
		flex-shrink: 0;
	}

	.alert-card.error .alert-icon {
		background: rgba(239, 68, 68, 0.2);
		color: var(--error-text);
	}

	.alert-card.warning .alert-icon {
		background: rgba(251, 191, 36, 0.2);
		color: var(--warning-text);
	}

	.alert-card.info .alert-icon {
		background: rgba(59, 130, 246, 0.2);
		color: #60a5fa;
	}

	.alert-content {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.alert-title {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--text-primary);
	}

	.alert-desc {
		font-size: 0.75rem;
		color: var(--text-secondary);
	}

	.alert-action {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--primary-glow);
		padding: 0.5rem 1rem;
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-sm);
		text-decoration: none;
		transition: all 0.2s;
	}

	.alert-action:hover {
		background: rgba(74, 222, 128, 0.1);
		border-color: var(--border-hover);
	}

	@media (max-width: 768px) {
		.page-header {
			flex-direction: column;
			align-items: flex-start;
		}

		.kpi-value {
			font-size: 1.25rem;
		}

		.content-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
