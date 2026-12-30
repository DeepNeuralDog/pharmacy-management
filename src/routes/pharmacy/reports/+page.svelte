<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { formatCurrency } from '$lib/currency';
	import { onMount } from 'svelte';
	import Chart from 'chart.js/auto';

	let { data } = $props<{
		data: {
			period: string;
			salesSummary: {
				totalSales: number;
				totalRevenue: number;
				avgSale: number;
				refunds: number;
			};
			dailySales: { date: string; count: number; total: number }[];
			topProducts: { id: number; brandName: string; strength: string | null; quantitySold: number; revenue: number }[];
			paymentMethods: { method: string; count: number; total: number }[];
			inventoryValue: { costValue: number; retailValue: number };
			lowStockCount: number;
			expiringCount: number;
			settings: { currencyCode: string; usdToCurrencyRate: number };
		};
	}>();

	let salesChartCanvas: HTMLCanvasElement;
	let salesChart: Chart | null = null;

	function handlePeriodChange(period: string) {
		const params = new URLSearchParams($page.url.searchParams);
		params.set('period', period);
		goto(`?${params.toString()}`);
	}

	function formatDate(dateStr: string): string {
		const date = new Date(dateStr);
		return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
	}

	onMount(() => {
		if (salesChartCanvas && data.dailySales.length > 0) {
			salesChart = new Chart(salesChartCanvas, {
				type: 'line',
				data: {
labels: data.dailySales.map((d: any) => formatDate(d.date)),
				datasets: [{
					label: 'Revenue',
					data: data.dailySales.map((d: any) => d.total * data.settings.usdToCurrencyRate),
						borderColor: '#4ade80',
						backgroundColor: 'rgba(74, 222, 128, 0.1)',
						fill: true,
						tension: 0.4,
						pointRadius: 4,
						pointHoverRadius: 6
					}]
				},
				options: {
					responsive: true,
					maintainAspectRatio: false,
					plugins: {
						legend: {
							display: false
						},
						tooltip: {
							backgroundColor: 'rgba(10, 15, 13, 0.9)',
							titleColor: '#fff',
							bodyColor: '#9ca3af',
							borderColor: 'rgba(255, 255, 255, 0.1)',
							borderWidth: 1,
							cornerRadius: 8,
							padding: 12
						}
					},
					scales: {
						x: {
							grid: {
								color: 'rgba(255, 255, 255, 0.05)'
							},
							ticks: {
								color: '#6b7280'
							}
						},
						y: {
							grid: {
								color: 'rgba(255, 255, 255, 0.05)'
							},
							ticks: {
								color: '#6b7280'
							}
						}
					}
				}
			});
		}

		return () => {
			if (salesChart) {
				salesChart.destroy();
			}
		};
	});

	$effect(() => {
		if (salesChart && data.dailySales) {
			salesChart.data.labels = data.dailySales.map((d: any) => formatDate(d.date));
			salesChart.data.datasets[0].data = data.dailySales.map((d: any) => d.total * data.settings.usdToCurrencyRate);
			salesChart.update();
		}
	});
</script>

<svelte:head>
	<title>Reports - Pharmacy</title>
</svelte:head>

<div class="reports-page">
	<header class="page-header">
		<div class="header-content">
			<p class="eyebrow">Pharmacy</p>
			<h1>Reports & Analytics</h1>
			<p class="lede">Business insights and performance metrics</p>
		</div>
		<div class="period-selector">
			{#each [['7d', '7 Days'], ['30d', '30 Days'], ['90d', '90 Days'], ['1y', '1 Year']] as [value, label]}
				<button 
					class="period-btn"
					class:active={data.period === value}
					onclick={() => handlePeriodChange(value)}
				>{label}</button>
			{/each}
		</div>
	</header>

	<!-- KPI Cards -->
	<div class="kpi-grid">
		<div class="kpi-card glass-panel">
			<div class="kpi-icon revenue">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<line x1="12" y1="1" x2="12" y2="23"></line>
					<path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
				</svg>
			</div>
			<div class="kpi-content">
				<span class="kpi-label">Total Revenue</span>
				<span class="kpi-value">{formatCurrency(data.salesSummary.totalRevenue, data.settings)}</span>
			</div>
		</div>

		<div class="kpi-card glass-panel">
			<div class="kpi-icon sales">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"></path>
					<rect x="9" y="3" width="6" height="4" rx="2"></rect>
				</svg>
			</div>
			<div class="kpi-content">
				<span class="kpi-label">Total Sales</span>
				<span class="kpi-value">{data.salesSummary.totalSales}</span>
			</div>
		</div>

		<div class="kpi-card glass-panel">
			<div class="kpi-icon avg">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<path d="M22 12h-4l-3 9L9 3l-3 9H2"></path>
				</svg>
			</div>
			<div class="kpi-content">
				<span class="kpi-label">Avg. Sale</span>
				<span class="kpi-value">{formatCurrency(data.salesSummary.avgSale, data.settings)}</span>
			</div>
		</div>

		<div class="kpi-card glass-panel">
			<div class="kpi-icon refunds">
				<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<polyline points="1 4 1 10 7 10"></polyline>
					<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>
				</svg>
			</div>
			<div class="kpi-content">
				<span class="kpi-label">Refunds</span>
				<span class="kpi-value">{formatCurrency(data.salesSummary.refunds, data.settings)}</span>
			</div>
		</div>
	</div>

	<!-- Charts Row -->
	<div class="charts-row">
		<section class="chart-panel glass-panel">
			<h2>Sales Trend</h2>
			<div class="chart-container">
				{#if data.dailySales.length > 0}
					<canvas bind:this={salesChartCanvas}></canvas>
				{:else}
					<div class="no-data">No sales data for this period</div>
				{/if}
			</div>
		</section>

		<section class="stats-panel glass-panel">
			<h2>Inventory Health</h2>
			<div class="inventory-stats">
				<div class="stat-item">
					<span class="stat-label">Stock Value (Cost)</span>
					<span class="stat-value">{formatCurrency(data.inventoryValue.costValue, data.settings)}</span>
				</div>
				<div class="stat-item">
					<span class="stat-label">Stock Value (Retail)</span>
					<span class="stat-value highlight">{formatCurrency(data.inventoryValue.retailValue, data.settings)}</span>
				</div>
				<div class="stat-item">
					<span class="stat-label">Potential Profit</span>
					<span class="stat-value profit">{formatCurrency(data.inventoryValue.retailValue - data.inventoryValue.costValue, data.settings)}</span>
				</div>
				<div class="stat-divider"></div>
				<div class="alert-stats">
					<a href="/pharmacy/inventory?tab=low_stock" class="alert-stat {data.lowStockCount > 0 ? 'warning' : ''}">
						<span class="alert-count">{data.lowStockCount}</span>
						<span class="alert-label">Low Stock Items</span>
					</a>
					<a href="/pharmacy/inventory?tab=expiring" class="alert-stat {data.expiringCount > 0 ? 'danger' : ''}">
						<span class="alert-count">{data.expiringCount}</span>
						<span class="alert-label">Expiring Soon</span>
					</a>
				</div>
			</div>
		</section>
	</div>

	<!-- Bottom Row -->
	<div class="bottom-row">
		<!-- Top Products -->
		<section class="panel glass-panel">
			<h2>Top Selling Products</h2>
			{#if data.topProducts.length === 0}
				<div class="no-data">No sales data for this period</div>
			{:else}
				<div class="products-list">
					{#each data.topProducts as product, index}
						<div class="product-row">
							<span class="rank">#{index + 1}</span>
							<div class="product-info">
								<span class="name">{product.brandName}</span>
								{#if product.strength}
									<span class="strength">{product.strength}</span>
								{/if}
							</div>
							<div class="product-stats">
								<span class="qty">{product.quantitySold} sold</span>
								<span class="revenue">{formatCurrency(product.revenue, data.settings)}</span>
							</div>
							<div class="bar-container">
								<div class="bar" style="width: {(product.quantitySold / data.topProducts[0].quantitySold) * 100}%"></div>
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</section>

		<!-- Payment Methods -->
		<section class="panel glass-panel">
			<h2>Payment Methods</h2>
			{#if data.paymentMethods.length === 0}
				<div class="no-data">No sales data for this period</div>
			{:else}
				<div class="payment-list">
					{#each data.paymentMethods as pm}
						<div class="payment-row">
							<div class="payment-info">
								<span class="method">{pm.method || 'Unknown'}</span>
								<span class="count">{pm.count} transactions</span>
							</div>
							<span class="total">{formatCurrency(pm.total, data.settings)}</span>
						</div>
					{/each}
				</div>
			{/if}
		</section>
	</div>
</div>

<style>
	.reports-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
		flex-wrap: wrap;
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

	/* Period Selector */
	.period-selector {
		display: flex;
		gap: 0.25rem;
		padding: 4px;
		background: var(--bg-panel);
		border-radius: var(--radius-md);
		border: 1px solid var(--border-subtle);
	}

	.period-btn {
		padding: 8px 16px;
		background: transparent;
		border: none;
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s;
	}

	.period-btn:hover {
		color: var(--text-primary);
	}

	.period-btn.active {
		background: var(--primary-glow);
		color: var(--bg-page);
	}

	/* KPI Grid */
	.kpi-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		gap: 1rem;
	}

	.kpi-card {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1.25rem;
	}

	.kpi-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 48px;
		height: 48px;
		border-radius: var(--radius-md);
		flex-shrink: 0;
	}

	.kpi-icon.revenue {
		background: rgba(74, 222, 128, 0.15);
		color: var(--primary-glow);
	}

	.kpi-icon.sales {
		background: rgba(59, 130, 246, 0.15);
		color: #60a5fa;
	}

	.kpi-icon.avg {
		background: rgba(168, 85, 247, 0.15);
		color: #c084fc;
	}

	.kpi-icon.refunds {
		background: rgba(251, 191, 36, 0.15);
		color: #fbbf24;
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

	/* Charts Row */
	.charts-row {
		display: grid;
		grid-template-columns: 2fr 1fr;
		gap: 1.5rem;
	}

	.chart-panel, .stats-panel, .panel {
		padding: 1.25rem;
	}

	.chart-container {
		height: 300px;
		position: relative;
	}

	.no-data {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		color: var(--text-muted);
	}

	/* Inventory Stats */
	.inventory-stats {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.stat-item {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.stat-label {
		font-size: 0.85rem;
		color: var(--text-secondary);
	}

	.stat-value {
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.stat-value.highlight {
		color: var(--primary-glow);
	}

	.stat-value.profit {
		color: #22c55e;
	}

	.stat-divider {
		height: 1px;
		background: var(--border-subtle);
		margin: 0.5rem 0;
	}

	.alert-stats {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}

	.alert-stat {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 1rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-md);
		text-decoration: none;
		transition: all 0.2s;
	}

	.alert-stat:hover {
		background: rgba(255, 255, 255, 0.05);
	}

	.alert-stat.warning {
		background: var(--warning-bg);
	}

	.alert-stat.danger {
		background: var(--error-bg);
	}

	.alert-count {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.alert-stat.warning .alert-count {
		color: var(--warning-text);
	}

	.alert-stat.danger .alert-count {
		color: var(--error-text);
	}

	.alert-label {
		font-size: 0.75rem;
		color: var(--text-muted);
		text-align: center;
	}

	/* Bottom Row */
	.bottom-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1.5rem;
	}

	/* Products List */
	.products-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.product-row {
		display: grid;
		grid-template-columns: 32px 1fr auto 100px;
		align-items: center;
		gap: 1rem;
		padding: 0.75rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-sm);
	}

	.rank {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--primary-glow);
	}

	.product-info {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.product-info .name {
		font-weight: 600;
		color: var(--text-primary);
	}

	.product-info .strength {
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	.product-stats {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.1rem;
	}

	.product-stats .qty {
		font-size: 0.8rem;
		color: var(--text-secondary);
	}

	.product-stats .revenue {
		font-weight: 700;
		color: var(--primary-glow);
	}

	.bar-container {
		height: 6px;
		background: rgba(255, 255, 255, 0.05);
		border-radius: 3px;
		overflow: hidden;
	}

	.bar {
		height: 100%;
		background: linear-gradient(90deg, var(--primary-glow), #22c55e);
		border-radius: 3px;
	}

	/* Payment List */
	.payment-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.payment-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 1rem;
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-sm);
	}

	.payment-info {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.payment-info .method {
		font-weight: 600;
		color: var(--text-primary);
		text-transform: capitalize;
	}

	.payment-info .count {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.payment-row .total {
		font-weight: 700;
		color: var(--primary-glow);
	}

	@media (max-width: 900px) {
		.charts-row, .bottom-row {
			grid-template-columns: 1fr;
		}

		.page-header {
			flex-direction: column;
		}
	}
</style>
