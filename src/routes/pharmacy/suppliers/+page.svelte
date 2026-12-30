<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/stores';

	let { data, form } = $props<{
		data: {
			suppliers: any[];
			filters: { status?: string };
		};
		form: { success?: boolean; supplier?: any; deleted?: number; error?: string } | null;
	}>();

	let showAddModal = $state(false);
	let deleteConfirmId: number | null = $state(null);

	function getStatusClass(status: string): string {
		return status === 'active' ? 'status-active' : 'status-inactive';
	}

	function handleFilterChange(key: string, value: string) {
		const params = new URLSearchParams($page.url.searchParams);
		if (value && value !== 'all') {
			params.set(key, value);
		} else {
			params.delete(key);
		}
		goto(`?${params.toString()}`);
	}

	$effect(() => {
		if (form?.success && form?.supplier) {
			showAddModal = false;
			invalidateAll();
		}
		if (form?.success && form?.deleted) {
			deleteConfirmId = null;
			invalidateAll();
		}
	});
</script>

<svelte:head>
	<title>Suppliers - Pharmacy</title>
</svelte:head>

<div class="suppliers-page">
	<header class="page-header">
		<div class="header-content">
			<p class="eyebrow">Pharmacy</p>
			<h1>Suppliers</h1>
			<p class="lede">Manage your medicine suppliers</p>
		</div>
		<button class="primary-btn" onclick={() => showAddModal = true}>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
				<line x1="12" y1="5" x2="12" y2="19"></line>
				<line x1="5" y1="12" x2="19" y2="12"></line>
			</svg>
			Add Supplier
		</button>
	</header>

	{#if form?.error}
		<div class="error-banner">{form.error}</div>
	{/if}

	<!-- Filters -->
	<div class="filters-bar glass-panel">
		<div class="filter-pills">
			<button 
				class="filter-pill" 
				class:active={data.filters.status === 'all' || !data.filters.status}
				onclick={() => handleFilterChange('status', 'all')}
			>All</button>
			<button 
				class="filter-pill"
				class:active={data.filters.status === 'active'}
				onclick={() => handleFilterChange('status', 'active')}
			>Active</button>
			<button 
				class="filter-pill"
				class:active={data.filters.status === 'inactive'}
				onclick={() => handleFilterChange('status', 'inactive')}
			>Inactive</button>
		</div>
		<div class="results-count">
			{data.suppliers.length} supplier{data.suppliers.length !== 1 ? 's' : ''}
		</div>
	</div>

	<!-- Suppliers List -->
	<div class="suppliers-list">
		{#if data.suppliers.length === 0}
			<div class="empty-state glass-panel">
				<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
					<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
					<circle cx="9" cy="7" r="4"></circle>
					<path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
					<path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
				</svg>
				<h3>No suppliers found</h3>
				<p>Add your first supplier to get started</p>
				<button class="primary-btn" onclick={() => showAddModal = true}>Add Supplier</button>
			</div>
		{:else}
			<div class="suppliers-grid">
				{#each data.suppliers as supplier}
					<div class="supplier-card glass-panel">
						<div class="supplier-header">
							<div class="supplier-info">
								<h3>{supplier.name}</h3>
								{#if supplier.contactPerson}
									<span class="contact-person">{supplier.contactPerson}</span>
								{/if}
							</div>
							<span class="status-badge {getStatusClass(supplier.status)}">{supplier.status}</span>
						</div>

						<div class="supplier-details">
							{#if supplier.phone}
								<div class="detail-row">
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path>
									</svg>
									<span>{supplier.phone}</span>
								</div>
							{/if}
							{#if supplier.email}
								<div class="detail-row">
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path>
										<polyline points="22,6 12,13 2,6"></polyline>
									</svg>
									<span>{supplier.email}</span>
								</div>
							{/if}
							{#if supplier.address}
								<div class="detail-row">
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
										<circle cx="12" cy="10" r="3"></circle>
									</svg>
									<span class="address">{supplier.address}</span>
								</div>
							{/if}
							{#if supplier.paymentTerms}
								<div class="detail-row">
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
										<rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect>
										<line x1="1" y1="10" x2="23" y2="10"></line>
									</svg>
									<span>{supplier.paymentTerms}</span>
								</div>
							{/if}
						</div>

						<div class="supplier-actions">
							<a href="/pharmacy/suppliers/{supplier.id}" class="action-btn">
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
									<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
								</svg>
								Edit
							</a>
							<button class="action-btn danger" onclick={() => deleteConfirmId = supplier.id}>
								<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<polyline points="3 6 5 6 21 6"></polyline>
									<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
								</svg>
							</button>
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</div>
</div>

<!-- Add Supplier Modal -->
{#if showAddModal}
	<div class="modal-overlay" onclick={() => showAddModal = false}>
		<div class="modal glass-panel" onclick={(e) => e.stopPropagation()}>
			<div class="modal-header">
				<h2>Add New Supplier</h2>
				<button class="close-btn" onclick={() => showAddModal = false}>
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<line x1="18" y1="6" x2="6" y2="18"></line>
						<line x1="6" y1="6" x2="18" y2="18"></line>
					</svg>
				</button>
			</div>
			
			<form method="POST" action="?/create" use:enhance class="supplier-form">
				<div class="form-grid">
					<div class="form-group full">
						<label for="name">Supplier Name *</label>
						<input type="text" id="name" name="name" required class="glass-input" />
					</div>

					<div class="form-group">
						<label for="contactPerson">Contact Person</label>
						<input type="text" id="contactPerson" name="contactPerson" class="glass-input" />
					</div>

					<div class="form-group">
						<label for="phone">Phone</label>
						<input type="tel" id="phone" name="phone" class="glass-input" />
					</div>

					<div class="form-group">
						<label for="email">Email</label>
						<input type="email" id="email" name="email" class="glass-input" />
					</div>

					<div class="form-group">
						<label for="paymentTerms">Payment Terms</label>
						<input type="text" id="paymentTerms" name="paymentTerms" placeholder="e.g., Net 30" class="glass-input" />
					</div>

					<div class="form-group full">
						<label for="address">Address</label>
						<textarea id="address" name="address" rows="2" class="glass-input"></textarea>
					</div>

					<div class="form-group full">
						<label for="notes">Notes</label>
						<textarea id="notes" name="notes" rows="2" class="glass-input"></textarea>
					</div>

					<div class="form-group">
						<label for="status">Status</label>
						<select id="status" name="status" class="glass-input">
							<option value="active">Active</option>
							<option value="inactive">Inactive</option>
						</select>
					</div>
				</div>

				<div class="modal-actions">
					<button type="button" class="secondary-btn" onclick={() => showAddModal = false}>Cancel</button>
					<button type="submit" class="primary-btn">Add Supplier</button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Delete Confirmation Modal -->
{#if deleteConfirmId}
	<div class="modal-overlay" onclick={() => deleteConfirmId = null}>
		<div class="modal glass-panel small" onclick={(e) => e.stopPropagation()}>
			<h2>Delete Supplier?</h2>
			<p>This action cannot be undone. Any associated purchase orders may be affected.</p>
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
	.suppliers-page {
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
		justify-content: space-between;
		gap: 1rem;
		padding: 1rem;
		flex-wrap: wrap;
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

	.results-count {
		font-size: 0.85rem;
		color: var(--text-muted);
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

	/* Suppliers Grid */
	.suppliers-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
		gap: 1rem;
	}

	.supplier-card {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.supplier-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 0.75rem;
	}

	.supplier-info h3 {
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0;
	}

	.contact-person {
		font-size: 0.85rem;
		color: var(--text-muted);
	}

	.status-badge {
		padding: 4px 10px;
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		font-weight: 700;
		text-transform: capitalize;
		white-space: nowrap;
	}

	.status-badge.status-active {
		background: rgba(74, 222, 128, 0.15);
		color: var(--primary-glow);
	}

	.status-badge.status-inactive {
		background: rgba(156, 163, 175, 0.15);
		color: var(--text-muted);
	}

	.supplier-details {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.detail-row {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		font-size: 0.85rem;
		color: var(--text-secondary);
	}

	.detail-row svg {
		flex-shrink: 0;
		margin-top: 2px;
		color: var(--text-muted);
	}

	.detail-row .address {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.supplier-actions {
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
		max-width: 540px;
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

		.filter-pills {
			overflow-x: auto;
		}

		.form-grid {
			grid-template-columns: 1fr;
		}

		.suppliers-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
