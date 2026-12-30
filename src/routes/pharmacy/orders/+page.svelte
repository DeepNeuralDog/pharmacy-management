<script lang="ts">
	import { formatCurrency } from '$lib/currency';

	let { data } = $props<{
		data: {
			orders: any[];
			total: number;
			page: number;
			totalPages: number;
			filters: { status?: string; supplierId?: number };
			suppliers: any[];
			settings: { currencyCode: string; usdToCurrencyRate: number };
		};
	}>();

	let statusFilter = $state(data.filters.status || '');
	let supplierFilter = $state(data.filters.supplierId?.toString() || '');

	function formatDate(date: Date | string | null): string {
		if (!date) return '-';
		const d = new Date(date);
		return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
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
</script>

<svelte:head>
	<title>Purchase Orders - Pharmacy</title>
</svelte:head>

<div class="orders-page">
	<header class="page-header">
		<div class="header-content">
			<p class="eyebrow">Pharmacy</p>
			<h1>Purchase Orders</h1>
			<p class="lede">Manage stock replenishment orders</p>
		</div>
		<div class="header-actions">
			<a href="/pharmacy/orders/new" class="primary-btn">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<line x1="12" y1="5" x2="12" y2="19"></line>
					<line x1="5" y1="12" x2="19" y2="12"></line>
				</svg>
				New Order
			</a>
		</div>
	</header>

	<!-- Filters -->
	<div class="filters glass-panel">
		<form method="get" class="filter-form">
			<div class="filter-group">
				<label for="status">Status</label>
				<select 
					id="status" 
					name="status" 
					class="glass-input"
					bind:value={statusFilter}
					onchange={(e) => e.currentTarget.form?.submit()}
				>
					<option value="">All Statuses</option>
					<option value="draft">Draft</option>
					<option value="ordered">Ordered</option>
					<option value="partial">Partial</option>
					<option value="received">Received</option>
					<option value="cancelled">Cancelled</option>
				</select>
			</div>

			<div class="filter-group">
				<label for="supplier">Supplier</label>
				<select 
					id="supplier" 
					name="supplier" 
					class="glass-input"
					bind:value={supplierFilter}
					onchange={(e) => e.currentTarget.form?.submit()}
				>
					<option value="">All Suppliers</option>
					{#each data.suppliers as supplier}
						<option value={supplier.id}>{supplier.name}</option>
					{/each}
				</select>
			</div>

			{#if statusFilter || supplierFilter}
				<a href="/pharmacy/orders" class="clear-filters">Clear Filters</a>
			{/if}
		</form>
	</div>

	<!-- Orders List -->
	{#if data.orders.length === 0}
		<div class="empty-state glass-panel">
			<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
				<rect x="1" y="3" width="15" height="13"></rect>
				<polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
				<circle cx="5.5" cy="18.5" r="2.5"></circle>
				<circle cx="18.5" cy="18.5" r="2.5"></circle>
			</svg>
			<h3>No Orders Found</h3>
			<p>Create your first purchase order to start tracking inventory replenishment.</p>
			<a href="/pharmacy/orders/new" class="primary-btn">Create Order</a>
		</div>
	{:else}
		<div class="orders-list">
			{#each data.orders as order}
				<a href="/pharmacy/orders/{order.id}" class="order-card glass-panel">
					<div class="order-header">
						<div class="order-info">
							<span class="order-number">{order.orderNumber}</span>
							<span class="supplier-name">{order.supplierName}</span>
						</div>
						<span class="status-pill {getStatusClass(order.status)}">{order.status}</span>
					</div>

					<div class="order-details">
						<div class="detail-item">
							<span class="detail-label">Total</span>
							<span class="detail-value total">{formatCurrency(order.total, data.settings)}</span>
						</div>
						<div class="detail-item">
							<span class="detail-label">Created</span>
							<span class="detail-value">{formatDate(order.createdAt)}</span>
						</div>
						{#if order.expectedDate}
							<div class="detail-item">
								<span class="detail-label">Expected</span>
								<span class="detail-value">{formatDate(order.expectedDate)}</span>
							</div>
						{/if}
						{#if order.receivedDate}
							<div class="detail-item">
								<span class="detail-label">Received</span>
								<span class="detail-value">{formatDate(order.receivedDate)}</span>
							</div>
						{/if}
					</div>

					<div class="order-footer">
						<span class="view-details">
							View Details
							<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<polyline points="9 18 15 12 9 6"></polyline>
							</svg>
						</span>
					</div>
				</a>
			{/each}
		</div>

		<!-- Pagination -->
		{#if data.totalPages > 1}
			<div class="pagination">
				{#if data.page > 1}
					<a 
						href="?page={data.page - 1}{statusFilter ? `&status=${statusFilter}` : ''}{supplierFilter ? `&supplier=${supplierFilter}` : ''}" 
						class="page-btn"
					>Previous</a>
				{/if}
				<span class="page-info">Page {data.page} of {data.totalPages}</span>
				{#if data.page < data.totalPages}
					<a 
						href="?page={data.page + 1}{statusFilter ? `&status=${statusFilter}` : ''}{supplierFilter ? `&supplier=${supplierFilter}` : ''}" 
						class="page-btn"
					>Next</a>
				{/if}
			</div>
		{/if}
	{/if}
</div>

<style>
	.orders-page {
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

	.header-actions .primary-btn {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	/* Filters */
	.filters {
		padding: 1rem 1.25rem;
	}

	.filter-form {
		display: flex;
		align-items: flex-end;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.filter-group {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}

	.filter-group label {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.filter-group select {
		min-height: 40px;
		min-width: 160px;
		padding: 0 12px;
	}

	.clear-filters {
		font-size: 0.85rem;
		color: var(--primary-glow);
		padding: 0.5rem 0;
	}

	.clear-filters:hover {
		text-decoration: underline;
	}

	/* Empty State */
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		padding: 3rem;
		text-align: center;
		color: var(--text-muted);
	}

	.empty-state h3 {
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0;
	}

	.empty-state p {
		max-width: 300px;
		margin: 0;
	}

	/* Orders List */
	.orders-list {
		display: grid;
		gap: 1rem;
	}

	.order-card {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: 1.25rem;
		text-decoration: none;
		transition: all 0.3s ease;
	}

	.order-card:hover {
		transform: translateY(-2px);
	}

	.order-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
	}

	.order-info {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.order-number {
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.supplier-name {
		font-size: 0.85rem;
		color: var(--text-secondary);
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

	.order-details {
		display: flex;
		flex-wrap: wrap;
		gap: 1.5rem;
	}

	.detail-item {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.detail-label {
		font-size: 0.72rem;
		font-weight: 600;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.detail-value {
		font-size: 0.9rem;
		color: var(--text-secondary);
	}

	.detail-value.total {
		font-weight: 700;
		color: var(--primary-glow);
	}

	.order-footer {
		display: flex;
		justify-content: flex-end;
		padding-top: 0.75rem;
		border-top: 1px solid var(--border-subtle);
	}

	.view-details {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--primary-glow);
	}

	/* Pagination */
	.pagination {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 1rem;
		padding: 1rem 0;
	}

	.page-btn {
		padding: 0.5rem 1rem;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-size: 0.85rem;
		font-weight: 600;
		transition: all 0.2s;
	}

	.page-btn:hover {
		border-color: var(--border-hover);
		color: var(--primary-glow);
	}

	.page-info {
		font-size: 0.85rem;
		color: var(--text-muted);
	}

	@media (max-width: 768px) {
		.page-header {
			flex-direction: column;
			align-items: flex-start;
		}

		.filter-form {
			flex-direction: column;
			align-items: stretch;
		}

		.filter-group select {
			min-width: 100%;
		}
	}
</style>
