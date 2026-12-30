<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/stores';
	import { formatCurrency } from '$lib/currency';

	let { data } = $props<{
		data: {
			sales: any[];
			total: number;
			page: number;
			totalPages: number;
			currentStatus?: string;
			settings: { currencyCode: string; usdToCurrencyRate: number };
		};
	}>();

	function handleStatusFilter(status: string) {
		const params = new URLSearchParams($page.url.searchParams);
		if (status && status !== 'all') {
			params.set('status', status);
		} else {
			params.delete('status');
		}
		params.delete('page');
		goto(`?${params.toString()}`);
	}

	function formatDate(date: Date | string): string {
		return new Date(date).toLocaleDateString('en-GB', {
			day: '2-digit',
			month: 'short',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function getStatusClass(status: string): string {
		switch (status) {
			case 'completed': return 'success';
			case 'pending_fulfillment': return 'warning';
			case 'pending': return 'info';
			case 'refunded':
			case 'cancelled': return 'error';
			default: return '';
		}
	}

	function getStatusLabel(status: string): string {
		switch (status) {
			case 'pending_fulfillment': return 'Pending Fulfillment';
			case 'completed': return 'Completed';
			case 'pending': return 'Pending';
			case 'refunded': return 'Refunded';
			case 'cancelled': return 'Cancelled';
			default: return status;
		}
	}
</script>

<svelte:head>
	<title>Sales - Pharmacy</title>
</svelte:head>

<div class="sales-page">
	<header class="page-header">
		<div class="header-content">
			<p class="eyebrow">Pharmacy</p>
			<h1>Sales</h1>
			<p class="lede">View and manage sales transactions</p>
		</div>
		<a href="/pharmacy/sales/new" class="primary-btn">
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
				<line x1="12" y1="5" x2="12" y2="19"></line>
				<line x1="5" y1="12" x2="19" y2="12"></line>
			</svg>
			New Sale
		</a>
	</header>

	<!-- Status Filters -->
	<div class="filters-bar glass-panel">
		<div class="filter-pills">
			<button 
				class="filter-pill"
				class:active={!data.currentStatus}
				onclick={() => handleStatusFilter('all')}
			>All</button>
			<button 
				class="filter-pill"
				class:active={data.currentStatus === 'pending_fulfillment'}
				onclick={() => handleStatusFilter('pending_fulfillment')}
			>Pending Fulfillment</button>
			<button 
				class="filter-pill"
				class:active={data.currentStatus === 'completed'}
				onclick={() => handleStatusFilter('completed')}
			>Completed</button>
			<button 
				class="filter-pill"
				class:active={data.currentStatus === 'refunded'}
				onclick={() => handleStatusFilter('refunded')}
			>Refunded</button>
		</div>
	</div>

	<!-- Sales List -->
	{#if data.sales.length === 0}
		<div class="empty-state glass-panel">
			<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
				<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"></path>
				<rect x="9" y="3" width="6" height="4" rx="2"></rect>
				<path d="M9 12h6"></path>
				<path d="M9 16h6"></path>
			</svg>
			<h3>No sales found</h3>
			<p>Create a new sale to get started</p>
			<a href="/pharmacy/sales/new" class="primary-btn">New Sale</a>
		</div>
	{:else}
		<div class="sales-table glass-panel">
			<table>
				<thead>
					<tr>
						<th>Invoice</th>
						<th>Customer</th>
						<th>Date</th>
						<th>Total</th>
						<th>Payment</th>
						<th>Status</th>
						<th></th>
					</tr>
				</thead>
				<tbody>
					{#each data.sales as sale}
						<tr>
							<td class="invoice">{sale.invoiceNumber}</td>
							<td class="customer">
								{sale.customerName || 'Walk-in'}
								{#if sale.customerPhone}
									<span class="phone">{sale.customerPhone}</span>
								{/if}
							</td>
							<td class="date">{formatDate(sale.createdAt)}</td>
							<td class="total">{formatCurrency(sale.total, data.settings)}</td>
							<td class="payment">{sale.paymentMethod || '-'}</td>
							<td>
								<span class="status-pill {getStatusClass(sale.status)}">
									{getStatusLabel(sale.status)}
								</span>
							</td>
							<td class="actions">
								<a href="/pharmacy/sales/{sale.id}" class="action-btn">View</a>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<!-- Pagination -->
		{#if data.totalPages > 1}
			<div class="pagination">
				<button 
					class="page-btn" 
					disabled={data.page === 1}
					onclick={() => {
						const params = new URLSearchParams($page.url.searchParams);
						params.set('page', String(data.page - 1));
						goto(`?${params.toString()}`);
					}}
				>Previous</button>
				
				<span class="page-info">Page {data.page} of {data.totalPages}</span>
				
				<button 
					class="page-btn" 
					disabled={data.page === data.totalPages}
					onclick={() => {
						const params = new URLSearchParams($page.url.searchParams);
						params.set('page', String(data.page + 1));
						goto(`?${params.toString()}`);
					}}
				>Next</button>
			</div>
		{/if}
	{/if}
</div>

<style>
	.sales-page {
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

	/* Filters */
	.filters-bar {
		padding: 1rem;
	}

	.filter-pills {
		display: flex;
		gap: 0.25rem;
		flex-wrap: wrap;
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

	/* Sales Table */
	.sales-table {
		overflow-x: auto;
		padding: 0;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th, td {
		text-align: left;
		padding: 1rem;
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

	tr:hover {
		background: rgba(255, 255, 255, 0.02);
	}

	.invoice {
		font-weight: 600;
		font-family: ui-monospace, monospace;
	}

	.customer {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.customer .phone {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.total {
		font-weight: 700;
		color: var(--primary-glow);
	}

	.payment {
		text-transform: capitalize;
	}

	.status-pill {
		display: inline-flex;
		padding: 4px 10px;
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		font-weight: 700;
	}

	.status-pill.success {
		background: var(--success-bg);
		color: var(--success-text);
	}

	.status-pill.warning {
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	.status-pill.error {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.status-pill.info {
		background: rgba(59, 130, 246, 0.1);
		color: #60a5fa;
	}

	.actions {
		text-align: right;
	}

	.action-btn {
		padding: 0.4rem 0.75rem;
		background: transparent;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-size: 0.8rem;
		font-weight: 600;
		text-decoration: none;
		transition: all 0.2s;
	}

	.action-btn:hover {
		color: var(--primary-glow);
		border-color: var(--border-hover);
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
		min-height: 36px;
		padding: 0 16px;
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

	.page-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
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

		th, td {
			padding: 0.75rem;
		}

		.customer .phone {
			display: none;
		}
	}
</style>
