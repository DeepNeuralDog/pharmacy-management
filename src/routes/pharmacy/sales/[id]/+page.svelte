<script lang="ts">
	import { formatCurrency } from '$lib/currency';

	let { data } = $props();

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

	function getPaymentLabel(method: string | null): string {
		switch (method) {
			case 'cash': return 'Cash';
			case 'card': return 'Card';
			case 'mobile': return 'Mobile Payment';
			case 'credit': return 'Credit';
			default: return '-';
		}
	}
</script>

<svelte:head>
	<title>Invoice {data.sale.invoiceNumber} - Pharmacy</title>
</svelte:head>

<div class="sale-detail-page">
	<header class="page-header">
		<div class="header-content">
			<a href="/pharmacy/sales" class="back-link">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<polyline points="15 18 9 12 15 6"></polyline>
				</svg>
				Back to Sales
			</a>
			<div class="title-row">
				<h1>Invoice {data.sale.invoiceNumber}</h1>
				<span class="status-pill {getStatusClass(data.sale.status)}">
					{getStatusLabel(data.sale.status)}
				</span>
			</div>
			<p class="date">{formatDate(data.sale.createdAt)}</p>
		</div>
	</header>

	<div class="sale-grid">
		<!-- Customer Info -->
		<div class="info-card glass-panel">
			<h3>Customer</h3>
			<div class="info-content">
				<div class="info-row">
					<span class="label">Name</span>
					<span class="value">{data.sale.customerName || 'Walk-in Customer'}</span>
				</div>
				{#if data.sale.customerPhone}
					<div class="info-row">
						<span class="label">Phone</span>
						<span class="value">{data.sale.customerPhone}</span>
					</div>
				{/if}
				{#if data.sale.customerAddress}
					<div class="info-row">
						<span class="label">Address</span>
						<span class="value">{data.sale.customerAddress}</span>
					</div>
				{/if}
			</div>
		</div>

		<!-- Payment Info -->
		<div class="info-card glass-panel">
			<h3>Payment</h3>
			<div class="info-content">
				<div class="info-row">
					<span class="label">Method</span>
					<span class="value">{getPaymentLabel(data.sale.paymentMethod)}</span>
				</div>
				<div class="info-row">
					<span class="label">Amount Paid</span>
					<span class="value">{formatCurrency(data.sale.amountPaid, data.settings)}</span>
				</div>
				{#if data.sale.changeGiven > 0}
					<div class="info-row">
						<span class="label">Change Given</span>
						<span class="value">{formatCurrency(data.sale.changeGiven, data.settings)}</span>
					</div>
				{/if}
			</div>
		</div>
	</div>

	<!-- Items -->
	<div class="items-card glass-panel">
		<h3>Items</h3>
		<table>
			<thead>
				<tr>
					<th>Product</th>
					<th class="right">Qty</th>
					<th class="right">Unit Price</th>
					<th class="right">Discount</th>
					<th class="right">Total</th>
				</tr>
			</thead>
			<tbody>
				{#each data.items as item}
					<tr>
						<td class="product">
							<span class="name">{item.brandName}</span>
							{#if item.strength}
								<span class="strength">{item.strength}</span>
							{/if}
							{#if item.dosageForm}
								<span class="form">{item.dosageForm}</span>
							{/if}
						</td>
						<td class="right qty">{item.quantity} {item.baseUnit}{item.quantity > 1 ? 's' : ''}</td>
						<td class="right">{formatCurrency(item.unitPrice, data.settings)}</td>
						<td class="right">{item.discount > 0 ? formatCurrency(item.discount, data.settings) : '-'}</td>
						<td class="right total">{formatCurrency(item.total, data.settings)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>

	<!-- Summary -->
	<div class="summary-card glass-panel">
		<div class="summary-row">
			<span>Subtotal</span>
			<span>{formatCurrency(data.sale.subtotal, data.settings)}</span>
		</div>
		{#if data.sale.discount > 0}
			<div class="summary-row discount">
				<span>Discount</span>
				<span>-{formatCurrency(data.sale.discount, data.settings)}</span>
			</div>
		{/if}
		{#if data.sale.tax > 0}
			<div class="summary-row">
				<span>Tax</span>
				<span>{formatCurrency(data.sale.tax, data.settings)}</span>
			</div>
		{/if}
		<div class="summary-row total">
			<span>Total</span>
			<span>{formatCurrency(data.sale.total, data.settings)}</span>
		</div>
	</div>

	{#if data.sale.notes}
		<div class="notes-card glass-panel">
			<h3>Notes</h3>
			<p>{data.sale.notes}</p>
		</div>
	{/if}

	<div class="actions">
		<a href="/pharmacy/sales/new" class="primary-btn">
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
				<line x1="12" y1="5" x2="12" y2="19"></line>
				<line x1="5" y1="12" x2="19" y2="12"></line>
			</svg>
			New Sale
		</a>
	</div>
</div>

<style>
	.sale-detail-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		max-width: 900px;
		margin: 0 auto;
	}

	.page-header {
		margin-bottom: 0.5rem;
	}

	.back-link {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		color: var(--text-muted);
		text-decoration: none;
		font-size: 0.85rem;
		margin-bottom: 0.75rem;
	}

	.back-link:hover {
		color: var(--text-secondary);
	}

	.title-row {
		display: flex;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
	}

	h1 {
		font-size: 1.75rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0;
	}

	.date {
		color: var(--text-muted);
		font-size: 0.9rem;
		margin: 0.5rem 0 0;
	}

	.status-pill {
		display: inline-flex;
		padding: 4px 12px;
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

	/* Grid */
	.sale-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
		gap: 1rem;
	}

	/* Info Cards */
	.info-card, .items-card, .summary-card, .notes-card {
		padding: 1.25rem;
	}

	h3 {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		margin: 0 0 1rem;
	}

	.info-content {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.info-row {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
	}

	.info-row .label {
		color: var(--text-muted);
		font-size: 0.9rem;
	}

	.info-row .value {
		color: var(--text-primary);
		font-weight: 500;
		text-align: right;
	}

	/* Items Table */
	.items-card {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th, td {
		text-align: left;
		padding: 0.75rem;
		border-bottom: 1px solid var(--border-subtle);
	}

	th {
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	td {
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	th.right, td.right {
		text-align: right;
	}

	.product {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.product .name {
		font-weight: 600;
	}

	.product .strength,
	.product .form {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.qty {
		white-space: nowrap;
	}

	td.total {
		font-weight: 600;
		color: var(--primary-glow);
	}

	/* Summary */
	.summary-card {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		max-width: 300px;
		margin-left: auto;
	}

	.summary-row {
		display: flex;
		justify-content: space-between;
		font-size: 0.95rem;
	}

	.summary-row.discount {
		color: var(--success-text);
	}

	.summary-row.total {
		font-weight: 700;
		font-size: 1.1rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--border-subtle);
		color: var(--primary-glow);
	}

	/* Notes */
	.notes-card p {
		margin: 0;
		color: var(--text-secondary);
		line-height: 1.6;
	}

	/* Actions */
	.actions {
		display: flex;
		justify-content: center;
		padding: 1rem 0;
	}

	.primary-btn {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	@media (max-width: 600px) {
		.sale-grid {
			grid-template-columns: 1fr;
		}

		.summary-card {
			max-width: none;
		}

		th, td {
			padding: 0.5rem;
		}
	}
</style>
