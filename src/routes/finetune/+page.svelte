<script>
	import Header from '$lib/Header.svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';

	/** @type {import('./$types').PageData} */
	export let data;

	/** @type {import('./$types').ActionData} */
	export let form;

	/** @type {number | null} */
	let expandedId = null;

	/** @type {number | null} */
	let deleteConfirmId = null;

	/** @type {Set<number>} */
	let deletingIds = new Set();

	/**
	 * Toggle expanded view for a correction
	 * @param {number} id
	 */
	function toggleExpand(id) {
		expandedId = expandedId === id ? null : id;
	}

	/**
	 * Show delete confirmation for a correction
	 * @param {number} id
	 */
	function showDeleteConfirm(id) {
		deleteConfirmId = id;
	}

	/**
	 * Cancel delete confirmation
	 */
	function cancelDelete() {
		deleteConfirmId = null;
	}

	/**
	 * Format date string
	 * @param {string} dateStr
	 */
	function formatDate(dateStr) {
		return new Date(dateStr).toLocaleString();
	}

	/**
	 * Get medication count from corrected data
	 * @param {Record<string, unknown>} data
	 */
	function getMedCount(data) {
		const meds = data?.medications;
		if (Array.isArray(meds)) return meds.length;
		return 0;
	}

	/**
	 * Get patient name from corrected data
	 * @param {Record<string, unknown>} data
	 */
	function getPatientName(data) {
		const patient = data?.patient;
		if (patient && typeof patient === 'object' && 'name' in patient) {
			return patient.name || 'Unknown';
		}
		return 'Unknown';
	}
</script>

<svelte:head>
	<title>Finetune Corrections - Prescription Reader</title>
</svelte:head>

<Header />

<main>
	<div class="container">
		<div class="page-header">
			<h1>Finetune Corrections</h1>
			<p class="subtitle">Human-corrected prescriptions for VLM training</p>
		</div>

		{#if form?.error}
			<div class="error-message">{form.error}</div>
		{/if}

		<div class="stats">
			<div class="stat-card">
				<span class="stat-value">{data.corrections.length}</span>
				<span class="stat-label">Total Corrections</span>
			</div>
		</div>

		{#if data.corrections.length === 0}
			<div class="empty-state">
				<p>No finetune corrections yet.</p>
				<p class="hint">Corrections are created when you edit and save prescriptions or grade benchmarks.</p>
			</div>
		{:else}
			<div class="corrections-list">
				<table>
					<thead>
						<tr>
							<th>ID</th>
							<th>Source</th>
							<th>Patient</th>
							<th>Medications</th>
							<th>Editor</th>
							<th>Created</th>
							<th class="actions-col">Actions</th>
						</tr>
					</thead>
					<tbody>
						{#each data.corrections as correction}
							<tr class:expanded={expandedId === correction.id}>
								<td class="id-col">{correction.id}</td>
								<td class="source-col">
									{#if correction.prescriptionId}
										<a href="/prescriptions/{correction.prescriptionId}">
											Prescription #{correction.prescriptionId}
										</a>
									{:else if correction.benchmarkId}
										<a href="/benchmark/{correction.benchmarkId}" class="benchmark-link">
											Benchmark #{correction.benchmarkId}
										</a>
									{:else}
										<span class="unknown-source">Unknown</span>
									{/if}
								</td>
								<td>{getPatientName(correction.correctedData)}</td>
								<td class="med-count">{getMedCount(correction.correctedData)} meds</td>
								<td class="editor-col">{correction.editorKey || '-'}</td>
								<td class="date-col">{formatDate(correction.createdAt)}</td>
								<td class="actions-col">
									<button 
										type="button" 
										class="btn-expand"
										on:click={() => toggleExpand(correction.id)}
									>
										{expandedId === correction.id ? '▼' : '▶'}
									</button>
									{#if deleteConfirmId === correction.id}
										<form 
											method="POST" 
											action="?/delete"
											use:enhance={() => {
												deletingIds.add(correction.id);
												deletingIds = deletingIds;
												return async ({ result, update }) => {
													deletingIds.delete(correction.id);
													deletingIds = deletingIds;
													deleteConfirmId = null;
													if (result.type === 'success') {
														await invalidateAll();
													}
													await update();
												};
											}}
											class="delete-form"
										>
											<input type="hidden" name="id" value={correction.id} />
											<button 
												type="submit" 
												class="btn-confirm-delete"
												disabled={deletingIds.has(correction.id)}
											>
												{deletingIds.has(correction.id) ? '...' : '✓'}
											</button>
											<button 
												type="button" 
												class="btn-cancel-delete"
												on:click={cancelDelete}
											>
												✕
											</button>
										</form>
									{:else}
										<button 
											type="button" 
											class="btn-delete"
											on:click={() => showDeleteConfirm(correction.id)}
										>
											Delete
										</button>
									{/if}
								</td>
							</tr>
							{#if expandedId === correction.id}
								<tr class="expanded-row">
									<td colspan="7">
										<div class="expanded-content">
											<h4>Corrected Data</h4>
											<pre>{JSON.stringify(correction.correctedData, null, 2)}</pre>
										</div>
									</td>
								</tr>
							{/if}
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</div>
</main>

<style>
	main {
		padding: 2rem;
		max-width: 1200px;
		margin: 0 auto;
	}

	.page-header {
		margin-bottom: 2rem;
	}

	h1 {
		margin: 0 0 0.5rem;
		font-size: 1.5rem;
	}

	.subtitle {
		margin: 0;
		color: #666;
		font-size: 0.95rem;
	}

	.stats {
		display: flex;
		gap: 1rem;
		margin-bottom: 2rem;
	}

	.stat-card {
		background: white;
		border: 1px solid #e0e0e0;
		border-radius: 8px;
		padding: 1rem 1.5rem;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.stat-value {
		font-size: 1.5rem;
		font-weight: 600;
		color: #2196f3;
	}

	.stat-label {
		font-size: 0.85rem;
		color: #666;
	}

	.error-message {
		background: #ffebee;
		color: #c62828;
		padding: 1rem;
		border-radius: 8px;
		margin-bottom: 1rem;
	}

	.empty-state {
		background: #fafafa;
		border: 1px solid #e0e0e0;
		border-radius: 8px;
		padding: 3rem;
		text-align: center;
	}

	.empty-state p {
		margin: 0 0 0.5rem;
		color: #666;
	}

	.empty-state .hint {
		font-size: 0.9rem;
		color: #999;
	}

	.corrections-list {
		background: white;
		border: 1px solid #e0e0e0;
		border-radius: 8px;
		overflow: hidden;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th {
		text-align: left;
		padding: 0.75rem 1rem;
		background: #f5f5f5;
		font-weight: 600;
		font-size: 0.85rem;
		color: #666;
		border-bottom: 1px solid #e0e0e0;
	}

	td {
		padding: 0.75rem 1rem;
		border-bottom: 1px solid #f0f0f0;
		font-size: 0.9rem;
	}

	tr:last-child td {
		border-bottom: none;
	}

	tr.expanded td {
		border-bottom: none;
		background: #fafafa;
	}

	.expanded-row td {
		padding: 0;
		background: #fafafa;
	}

	.id-col {
		font-weight: 500;
		color: #666;
	}

	.source-col a {
		color: #2196f3;
		text-decoration: none;
	}

	.source-col a:hover {
		text-decoration: underline;
	}

	.benchmark-link {
		color: #7b1fa2;
		text-decoration: none;
	}

	.benchmark-link:hover {
		text-decoration: underline;
	}

	.unknown-source {
		color: #999;
		font-style: italic;
	}

	.med-count {
		color: #2e7d32;
		font-weight: 500;
	}

	.editor-col {
		color: #999;
		font-size: 0.85rem;
	}

	.date-col {
		color: #666;
		font-size: 0.85rem;
	}

	.btn-expand {
		background: none;
		border: none;
		cursor: pointer;
		padding: 0.25rem 0.5rem;
		color: #666;
		font-size: 0.9rem;
	}

	.btn-expand:hover {
		color: #2196f3;
	}

	.expanded-content {
		padding: 1rem;
		border-top: 1px solid #e0e0e0;
	}

	.expanded-content h4 {
		margin: 0 0 0.75rem;
		font-size: 0.9rem;
		color: #333;
	}

	.expanded-content pre {
		margin: 0;
		padding: 1rem;
		background: white;
		border: 1px solid #e0e0e0;
		border-radius: 6px;
		font-size: 0.8rem;
		overflow-x: auto;
		max-height: 400px;
	}

	.actions-col {
		white-space: nowrap;
	}

	.btn-delete {
		background: #ffebee;
		color: #c62828;
		border: 1px solid #ef9a9a;
		border-radius: 4px;
		padding: 0.25rem 0.5rem;
		font-size: 0.75rem;
		cursor: pointer;
		margin-left: 0.5rem;
	}

	.btn-delete:hover {
		background: #ffcdd2;
	}

	.delete-form {
		display: inline-flex;
		gap: 0.25rem;
		margin-left: 0.5rem;
	}

	.btn-confirm-delete {
		background: #c62828;
		color: white;
		border: none;
		border-radius: 4px;
		padding: 0.25rem 0.5rem;
		font-size: 0.75rem;
		cursor: pointer;
		min-width: 24px;
	}

	.btn-confirm-delete:hover:not(:disabled) {
		background: #b71c1c;
	}

	.btn-confirm-delete:disabled {
		opacity: 0.6;
	}

	.btn-cancel-delete {
		background: #f5f5f5;
		color: #666;
		border: 1px solid #ddd;
		border-radius: 4px;
		padding: 0.25rem 0.5rem;
		font-size: 0.75rem;
		cursor: pointer;
		min-width: 24px;
	}

	.btn-cancel-delete:hover {
		background: #e0e0e0;
	}

	@media (max-width: 768px) {
		.editor-col,
		.date-col {
			display: none;
		}
	}
</style>
