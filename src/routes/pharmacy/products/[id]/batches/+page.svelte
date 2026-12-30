<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { formatCurrency } from '$lib/currency';

	let { data, form } = $props<{
		data: {
			product: {
				id: number;
				brandName: string;
				genericName: string | null;
				strength: string | null;
				dosageForm: string | null;
				baseUnit: string;
				currentStock: number;
			};
			batches: Array<{
				id: number;
				batchNumber: string;
				quantity: number;
				initialQuantity: number;
				expiryDate: Date;
				manufactureDate: Date | null;
				purchasePrice: number | null;
				receivedAt: Date;
				supplierName: string | null;
			}>;
		};
		form: { error?: string; success?: boolean } | null;
	}>();

	// Delete confirmation state
	let deleteConfirmBatch = $state<{ id: number; batchNumber: string; quantity: number } | null>(null);
	let isDeleting = $state(false);

	function formatDate(date: Date | string): string {
		return new Date(date).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
	}

	function getExpiryStatus(expiryDate: Date | string): 'expired' | 'expiring' | 'ok' {
		const expiry = new Date(expiryDate);
		const now = new Date();
		const daysToExpiry = Math.floor((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
		
		if (daysToExpiry < 0) return 'expired';
		if (daysToExpiry <= 90) return 'expiring';
		return 'ok';
	}

	function getDaysToExpiry(expiryDate: Date | string): number {
		const expiry = new Date(expiryDate);
		const now = new Date();
		return Math.floor((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
	}

	type Batch = typeof data.batches[0];

	// Summary stats
	let totalStock = $derived(data.batches.reduce((sum: number, b: Batch) => sum + b.quantity, 0));
	let activeBatches = $derived(data.batches.filter((b: Batch) => b.quantity > 0).length);
	let expiredBatches = $derived(data.batches.filter((b: Batch) => getExpiryStatus(b.expiryDate) === 'expired' && b.quantity > 0).length);
	let expiringBatches = $derived(data.batches.filter((b: Batch) => getExpiryStatus(b.expiryDate) === 'expiring' && b.quantity > 0).length);
</script>

<svelte:head>
	<title>Stock Batches - {data.product.brandName} - Pharmacy</title>
</svelte:head>

<div class="batches-page">
	<header class="page-header">
		<a href="/pharmacy/products/{data.product.id}" class="back-link">
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<path d="M19 12H5"></path>
				<polyline points="12 19 5 12 12 5"></polyline>
			</svg>
			Back to Product
		</a>
		<div class="header-content">
			<h1>Stock Batches</h1>
			<div class="product-badge">
				<span class="product-name">{data.product.brandName}</span>
				{#if data.product.strength}
					<span class="product-strength">{data.product.strength}</span>
				{/if}
			</div>
		</div>
	</header>

	<!-- Summary Cards -->
	<div class="summary-cards">
		<div class="summary-card">
			<span class="card-value">{totalStock}</span>
			<span class="card-label">Total {data.product.baseUnit}s</span>
		</div>
		<div class="summary-card">
			<span class="card-value">{activeBatches}</span>
			<span class="card-label">Active Batches</span>
		</div>
		<div class="summary-card warning">
			<span class="card-value">{expiringBatches}</span>
			<span class="card-label">Expiring Soon</span>
		</div>
		<div class="summary-card danger">
			<span class="card-value">{expiredBatches}</span>
			<span class="card-label">Expired</span>
		</div>
	</div>

	<!-- Actions -->
	<div class="page-actions">
		<a href="/pharmacy/inventory/import?product={data.product.id}" class="primary-btn">
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
				<line x1="12" y1="5" x2="12" y2="19"></line>
				<line x1="5" y1="12" x2="19" y2="12"></line>
			</svg>
			Add Stock
		</a>
	</div>

	<!-- Batches Table -->
	{#if data.batches.length === 0}
		<div class="empty-state glass-panel">
			<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
				<rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect>
				<path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path>
			</svg>
			<h3>No stock batches</h3>
			<p>This product has no stock batches yet. Add stock to get started.</p>
			<a href="/pharmacy/inventory/import?product={data.product.id}" class="primary-btn">Add Stock</a>
		</div>
	{:else}
		<div class="batches-table glass-panel">
			<table>
				<thead>
					<tr>
						<th>Batch Number</th>
						<th>Quantity</th>
						<th>Expiry Date</th>
						<th>Manufacture Date</th>
						<th>Purchase Price</th>
						<th>Supplier</th>
						<th>Received</th>
						<th>Actions</th>
					</tr>
				</thead>
				<tbody>
					{#each data.batches as batch}
						{@const expiryStatus = getExpiryStatus(batch.expiryDate)}
						{@const daysToExpiry = getDaysToExpiry(batch.expiryDate)}
						<tr class:depleted={batch.quantity === 0} class:expired={expiryStatus === 'expired'} class:expiring={expiryStatus === 'expiring'}>
							<td>
								<span class="batch-number">{batch.batchNumber}</span>
							</td>
							<td>
								<div class="quantity-cell">
									<span class="quantity">{batch.quantity}</span>
									<span class="initial">/ {batch.initialQuantity}</span>
								</div>
								{#if batch.quantity === 0}
									<span class="depleted-badge">Depleted</span>
								{/if}
							</td>
							<td>
								<div class="expiry-cell">
									<span class="date">{formatDate(batch.expiryDate)}</span>
									{#if expiryStatus === 'expired'}
										<span class="expiry-badge expired">Expired {Math.abs(daysToExpiry)} days ago</span>
									{:else if expiryStatus === 'expiring'}
										<span class="expiry-badge expiring">{daysToExpiry} days left</span>
									{:else}
										<span class="expiry-badge ok">{daysToExpiry} days</span>
									{/if}
								</div>
							</td>
							<td>
								{batch.manufactureDate ? formatDate(batch.manufactureDate) : '-'}
							</td>
							<td>
								{batch.purchasePrice ? formatCurrency(batch.purchasePrice, { currencyCode: 'BDT', usdToCurrencyRate: 110 }) : '-'}
							</td>
							<td>
								{batch.supplierName || '-'}
							</td>
							<td>
								{formatDate(batch.receivedAt)}
							</td>
							<td>
								<button 
									type="button" 
									class="delete-btn" 
									title="Delete batch"
									onclick={() => deleteConfirmBatch = { id: batch.id, batchNumber: batch.batchNumber, quantity: batch.quantity }}
								>
									<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<polyline points="3 6 5 6 21 6"></polyline>
										<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
									</svg>
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

<!-- Delete Confirmation Modal -->
{#if deleteConfirmBatch}
	<div class="modal-overlay" onclick={() => deleteConfirmBatch = null} role="dialog" aria-modal="true">
		<div class="modal glass-panel" onclick={(e) => e.stopPropagation()}>
			<div class="modal-header">
				<h3>Delete Stock Batch</h3>
				<button type="button" class="close-btn" onclick={() => deleteConfirmBatch = null} aria-label="Close">
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<line x1="18" y1="6" x2="6" y2="18"></line>
						<line x1="6" y1="6" x2="18" y2="18"></line>
					</svg>
				</button>
			</div>
			<div class="modal-body">
				<p>Are you sure you want to delete this batch?</p>
				<div class="batch-details">
					<div class="detail-row">
						<span class="detail-label">Batch Number:</span>
						<span class="detail-value">{deleteConfirmBatch.batchNumber}</span>
					</div>
					<div class="detail-row">
						<span class="detail-label">Quantity:</span>
						<span class="detail-value">{deleteConfirmBatch.quantity} {data.product.baseUnit}s</span>
					</div>
				</div>
				{#if deleteConfirmBatch.quantity > 0}
					<div class="warning-message">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
							<line x1="12" y1="9" x2="12" y2="13"></line>
							<line x1="12" y1="17" x2="12.01" y2="17"></line>
						</svg>
						<span>This batch still has stock. Deleting it will remove {deleteConfirmBatch.quantity} units from inventory.</span>
					</div>
				{/if}
			</div>
			<div class="modal-footer">
				<button type="button" class="secondary-btn" onclick={() => deleteConfirmBatch = null}>
					Cancel
				</button>
				<form method="POST" action="?/delete" use:enhance={() => {
					isDeleting = true;
					return async ({ result }) => {
						isDeleting = false;
						if (result.type === 'success') {
							deleteConfirmBatch = null;
							await invalidateAll();
						}
					};
				}}>
					<input type="hidden" name="batchId" value={deleteConfirmBatch.id} />
					<button type="submit" class="danger-btn" disabled={isDeleting}>
						{isDeleting ? 'Deleting...' : 'Delete Batch'}
					</button>
				</form>
			</div>
		</div>
	</div>
{/if}

<style>
	.batches-page {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}

	.page-header {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.back-link {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		color: var(--text-muted);
		text-decoration: none;
		font-size: 0.85rem;
		font-weight: 500;
		transition: color 0.2s;
	}

	.back-link:hover {
		color: var(--primary-glow);
	}

	.header-content {
		display: flex;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
	}

	h1 {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0;
	}

	.product-badge {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.4rem 0.75rem;
		background: rgba(74, 222, 128, 0.1);
		border: 1px solid rgba(74, 222, 128, 0.2);
		border-radius: var(--radius-pill);
	}

	.product-name {
		font-weight: 600;
		color: var(--primary-glow);
	}

	.product-strength {
		font-size: 0.85rem;
		color: var(--text-secondary);
	}

	/* Summary Cards */
	.summary-cards {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 1rem;
	}

	.summary-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		padding: 1rem;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
	}

	.summary-card.warning {
		border-color: rgba(251, 191, 36, 0.3);
		background: rgba(251, 191, 36, 0.05);
	}

	.summary-card.danger {
		border-color: rgba(248, 113, 113, 0.3);
		background: rgba(248, 113, 113, 0.05);
	}

	.card-value {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.summary-card.warning .card-value {
		color: var(--warning-text);
	}

	.summary-card.danger .card-value {
		color: var(--error-text);
	}

	.card-label {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	/* Page Actions */
	.page-actions {
		display: flex;
		gap: 0.75rem;
	}

	/* Empty State */
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		padding: 3rem;
		text-align: center;
		color: var(--text-muted);
	}

	.empty-state h3 {
		font-size: 1.1rem;
		font-weight: 600;
		color: var(--text-primary);
		margin: 0;
	}

	.empty-state p {
		margin: 0;
		max-width: 300px;
	}

	/* Table */
	.batches-table {
		padding: 0;
		overflow: hidden;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th, td {
		padding: 0.875rem 1rem;
		text-align: left;
		border-bottom: 1px solid var(--border-subtle);
	}

	th {
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--text-muted);
		background: rgba(255, 255, 255, 0.02);
	}

	td {
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	tr:last-child td {
		border-bottom: none;
	}

	tr.depleted {
		opacity: 0.5;
	}

	tr.expired {
		background: rgba(248, 113, 113, 0.05);
	}

	tr.expiring {
		background: rgba(251, 191, 36, 0.05);
	}

	.batch-number {
		font-family: monospace;
		font-weight: 600;
	}

	.quantity-cell {
		display: flex;
		align-items: baseline;
		gap: 0.25rem;
	}

	.quantity {
		font-weight: 700;
		color: var(--primary-glow);
	}

	.initial {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.depleted-badge {
		display: inline-block;
		margin-top: 0.25rem;
		padding: 2px 6px;
		background: var(--error-bg);
		border-radius: var(--radius-sm);
		font-size: 0.7rem;
		font-weight: 600;
		color: var(--error-text);
	}

	.expiry-cell {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.expiry-badge {
		display: inline-block;
		padding: 2px 6px;
		border-radius: var(--radius-sm);
		font-size: 0.7rem;
		font-weight: 600;
	}

	.expiry-badge.expired {
		background: var(--error-bg);
		color: var(--error-text);
	}

	.expiry-badge.expiring {
		background: rgba(251, 191, 36, 0.15);
		color: var(--warning-text);
	}

	.expiry-badge.ok {
		background: rgba(74, 222, 128, 0.1);
		color: var(--primary-glow);
	}

	/* Delete Button */
	.delete-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		background: transparent;
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		color: var(--text-muted);
		cursor: pointer;
		transition: all 0.2s;
	}

	.delete-btn:hover {
		background: var(--error-bg);
		border-color: var(--error-border);
		color: var(--error-text);
	}

	/* Modal */
	.modal-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.7);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
		padding: 1rem;
	}

	.modal {
		width: 100%;
		max-width: 420px;
		padding: 0;
		overflow: hidden;
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
		border-bottom: 1px solid var(--border-subtle);
	}

	.modal-header h3 {
		font-size: 1rem;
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
		background: rgba(255, 255, 255, 0.05);
		color: var(--text-primary);
	}

	.modal-body {
		padding: 1.25rem;
	}

	.modal-body p {
		margin: 0 0 1rem;
		color: var(--text-secondary);
	}

	.batch-details {
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-sm);
		padding: 0.75rem 1rem;
		margin-bottom: 1rem;
	}

	.detail-row {
		display: flex;
		justify-content: space-between;
		padding: 0.25rem 0;
	}

	.detail-label {
		color: var(--text-muted);
		font-size: 0.85rem;
	}

	.detail-value {
		font-weight: 600;
		color: var(--text-primary);
	}

	.warning-message {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 0.75rem;
		background: rgba(251, 191, 36, 0.1);
		border: 1px solid rgba(251, 191, 36, 0.3);
		border-radius: var(--radius-sm);
		color: var(--warning-text);
		font-size: 0.85rem;
	}

	.warning-message svg {
		flex-shrink: 0;
		margin-top: 2px;
	}

	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		padding: 1rem 1.25rem;
		border-top: 1px solid var(--border-subtle);
		background: rgba(255, 255, 255, 0.02);
	}

	.danger-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.625rem 1.25rem;
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		border-radius: var(--radius-md);
		color: var(--error-text);
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s;
	}

	.danger-btn:hover:not(:disabled) {
		background: rgba(248, 113, 113, 0.3);
	}

	.danger-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	@media (max-width: 900px) {
		.summary-cards {
			grid-template-columns: repeat(2, 1fr);
		}

		.batches-table {
			overflow-x: auto;
		}

		table {
			min-width: 900px;
		}
	}
</style>
