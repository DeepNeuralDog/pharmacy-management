<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';

	let { data, form } = $props<{
		data: {
			supplier: any;
		};
		form: { success?: boolean; error?: string } | null;
	}>();

	let isEditing = $state(false);

	function formatDate(date: Date | string): string {
		return new Date(date).toLocaleDateString('en-GB', {
			day: '2-digit',
			month: 'short',
			year: 'numeric'
		});
	}

	$effect(() => {
		if (form?.success) {
			isEditing = false;
			invalidateAll();
		}
	});
</script>

<svelte:head>
	<title>{data.supplier.name} - Suppliers</title>
</svelte:head>

<div class="supplier-detail">
	<header class="page-header">
		<div class="header-content">
			<a href="/pharmacy/suppliers" class="back-link">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<polyline points="15 18 9 12 15 6"></polyline>
				</svg>
				Back to Suppliers
			</a>
			<h1>{data.supplier.name}</h1>
			{#if data.supplier.contactPerson}
				<p class="contact-person">{data.supplier.contactPerson}</p>
			{/if}
		</div>
		<div class="header-actions">
			{#if !isEditing}
				<button class="secondary-btn" onclick={() => isEditing = true}>
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
						<path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
					</svg>
					Edit Supplier
				</button>
			{/if}
		</div>
	</header>

	{#if form?.error}
		<div class="error-banner">{form.error}</div>
	{/if}

	{#if form?.success}
		<div class="success-banner">Supplier updated successfully</div>
	{/if}

	<div class="content-grid">
		<!-- Supplier Info -->
		<section class="panel glass-panel">
			<h2>Supplier Information</h2>

			{#if isEditing}
				<form method="POST" action="?/update" use:enhance class="edit-form">
					<div class="form-grid">
						<div class="form-group full">
							<label for="name">Supplier Name *</label>
							<input type="text" id="name" name="name" value={data.supplier.name} required class="glass-input" />
						</div>

						<div class="form-group">
							<label for="contactPerson">Contact Person</label>
							<input type="text" id="contactPerson" name="contactPerson" value={data.supplier.contactPerson || ''} class="glass-input" />
						</div>

						<div class="form-group">
							<label for="phone">Phone</label>
							<input type="tel" id="phone" name="phone" value={data.supplier.phone || ''} class="glass-input" />
						</div>

						<div class="form-group">
							<label for="email">Email</label>
							<input type="email" id="email" name="email" value={data.supplier.email || ''} class="glass-input" />
						</div>

						<div class="form-group">
							<label for="paymentTerms">Payment Terms</label>
							<input type="text" id="paymentTerms" name="paymentTerms" value={data.supplier.paymentTerms || ''} placeholder="e.g., Net 30" class="glass-input" />
						</div>

						<div class="form-group full">
							<label for="address">Address</label>
							<textarea id="address" name="address" rows="2" class="glass-input">{data.supplier.address || ''}</textarea>
						</div>

						<div class="form-group full">
							<label for="notes">Notes</label>
							<textarea id="notes" name="notes" rows="2" class="glass-input">{data.supplier.notes || ''}</textarea>
						</div>

						<div class="form-group">
							<label for="status">Status</label>
							<select id="status" name="status" class="glass-input">
								<option value="active" selected={data.supplier.status === 'active'}>Active</option>
								<option value="inactive" selected={data.supplier.status === 'inactive'}>Inactive</option>
							</select>
						</div>
					</div>

					<div class="form-actions">
						<button type="button" class="secondary-btn" onclick={() => isEditing = false}>Cancel</button>
						<button type="submit" class="primary-btn">Save Changes</button>
					</div>
				</form>
			{:else}
				<div class="info-grid">
					<div class="info-item">
						<span class="label">Contact Person</span>
						<span class="value">{data.supplier.contactPerson || '-'}</span>
					</div>
					<div class="info-item">
						<span class="label">Phone</span>
						<span class="value">{data.supplier.phone || '-'}</span>
					</div>
					<div class="info-item">
						<span class="label">Email</span>
						<span class="value">{data.supplier.email || '-'}</span>
					</div>
					<div class="info-item">
						<span class="label">Payment Terms</span>
						<span class="value">{data.supplier.paymentTerms || '-'}</span>
					</div>
					<div class="info-item full">
						<span class="label">Address</span>
						<span class="value">{data.supplier.address || '-'}</span>
					</div>
					<div class="info-item">
						<span class="label">Status</span>
						<span class="value status-badge {data.supplier.status === 'active' ? 'status-active' : 'status-inactive'}">
							{data.supplier.status}
						</span>
					</div>
					<div class="info-item">
						<span class="label">Created</span>
						<span class="value">{formatDate(data.supplier.createdAt)}</span>
					</div>
					<div class="info-item">
						<span class="label">Last Updated</span>
						<span class="value">{formatDate(data.supplier.updatedAt)}</span>
					</div>
					{#if data.supplier.notes}
						<div class="info-item full">
							<span class="label">Notes</span>
							<span class="value">{data.supplier.notes}</span>
						</div>
					{/if}
				</div>
			{/if}
		</section>

		<!-- Quick Stats -->
		<section class="panel glass-panel stats-panel">
			<h2>Quick Stats</h2>
			<div class="stats-placeholder">
				<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
					<line x1="18" y1="20" x2="18" y2="10"></line>
					<line x1="12" y1="20" x2="12" y2="4"></line>
					<line x1="6" y1="20" x2="6" y2="14"></line>
				</svg>
				<p>Purchase history coming soon</p>
			</div>
		</section>
	</div>
</div>

<style>
	.supplier-detail {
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

	.contact-person {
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

	.status-badge {
		display: inline-flex;
		padding: 4px 10px;
		border-radius: var(--radius-pill);
		font-size: 0.75rem;
		font-weight: 700;
		text-transform: capitalize;
		width: fit-content;
	}

	.status-badge.status-active {
		background: rgba(74, 222, 128, 0.15);
		color: var(--primary-glow);
	}

	.status-badge.status-inactive {
		background: rgba(156, 163, 175, 0.15);
		color: var(--text-muted);
	}

	/* Stats Panel */
	.stats-panel {
		height: fit-content;
	}

	.stats-placeholder {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.75rem;
		padding: 2rem 1rem;
		text-align: center;
		color: var(--text-muted);
		background: rgba(255, 255, 255, 0.02);
		border-radius: var(--radius-md);
	}

	.stats-placeholder p {
		margin: 0;
		font-size: 0.85rem;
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

	.form-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.75rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border-subtle);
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
