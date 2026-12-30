<script>
	import Header from '$lib/Header.svelte';
	import BenchmarkEditor from '$lib/BenchmarkEditor.svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll, goto } from '$app/navigation';

	/** @type {import('./$types').PageData} */
	export let data;

	/** @type {import('./$types').ActionData} */
	export let form;

	let saving = false;
	let deleting = false;
	let showAllResults = false;
	let showDeleteConfirm = false;
	let saveError = '';

	/** @type {string | null} */
	let expandedModel = null;

	// Use driving model response or ground truth for editing
	$: editableData = data.benchmark.groundTruth ?? data.benchmark.drivingModelResponse ?? {};

	// Get driving model result
	$: drivingResult = data.results.find((/** @type {any} */ r) => r.model === data.drivingModel);

	// Get other model results (sorted: successful first, then failed)
	$: otherResults = data.results
		.filter((/** @type {any} */ r) => r.model !== data.drivingModel)
		.sort((/** @type {any} */ a, /** @type {any} */ b) => {
			// Failed models go to the end
			if (a.errorMessage && !b.errorMessage) return 1;
			if (!a.errorMessage && b.errorMessage) return -1;
			return 0;
		});

	/**
	 * Toggle expanded model response view
	 * @param {string} model
	 */
	function toggleModelExpand(model) {
		expandedModel = expandedModel === model ? null : model;
	}

	/**
	 * Parse error message to get a short summary
	 * @param {string | null} errorMessage
	 */
	function getErrorSummary(errorMessage) {
		if (!errorMessage) return '';
		
		try {
			// Try to parse JSON error
			const jsonMatch = errorMessage.match(/\{[\s\S]*\}/);
			if (jsonMatch) {
				const parsed = JSON.parse(jsonMatch[0]);
				const code = parsed.error?.code;
				const status = parsed.error?.status;
				const message = parsed.error?.message;
				
				if (code === 429 || status === 'RESOURCE_EXHAUSTED') {
					return 'Rate limit exceeded';
				}
				if (code === 503 || status === 'UNAVAILABLE') {
					return 'Service unavailable (high demand)';
				}
				if (code === 404 || status === 'NOT_FOUND') {
					return 'Model not available';
				}
				if (message) {
					return message.substring(0, 100) + (message.length > 100 ? '...' : '');
				}
			}
		} catch {
			// Ignore parse errors
		}
		
		return errorMessage.substring(0, 100) + (errorMessage.length > 100 ? '...' : '');
	}

	/**
	 * Handle save from editor - use fetch API to avoid race condition
	 * @param {Record<string, unknown>} groundTruth
	 */
	async function handleSave(groundTruth) {
		saving = true;
		saveError = '';
		
		try {
			const response = await fetch(`/benchmark/${data.benchmark.id}?/saveGroundTruth`, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/x-www-form-urlencoded'
				},
				body: new URLSearchParams({
					groundTruth: JSON.stringify(groundTruth)
				})
			});

			if (!response.ok) {
				throw new Error('Failed to save ground truth');
			}

			// Refresh the page data
			await invalidateAll();
		} catch (error) {
			console.error('Error saving ground truth:', error);
			saveError = error instanceof Error ? error.message : 'Failed to save';
		} finally {
			saving = false;
		}
	}

	/**
	 * Format loss value as percentage
	 * @param {number | null} loss
	 */
	function formatLoss(loss) {
		if (loss === null || loss === undefined) return '-';
		return (loss * 100).toFixed(1) + '%';
	}

	/**
	 * Get loss color class
	 * @param {number | null} loss
	 */
	function getLossClass(loss) {
		if (loss === null || loss === undefined) return '';
		if (loss < 0.1) return 'loss-excellent';
		if (loss < 0.3) return 'loss-good';
		if (loss < 0.5) return 'loss-fair';
		return 'loss-poor';
	}

	/**
	 * Format latency
	 * @param {number} ms
	 */
	function formatLatency(ms) {
		if (ms < 1000) return `${ms}ms`;
		return `${(ms / 1000).toFixed(1)}s`;
	}
</script>

<svelte:head>
	<title>Benchmark #{data.benchmark.id} - Prescription Reader</title>
</svelte:head>

<Header />

<main>
	<div class="container">
		<div class="header-row">
			<a href="/benchmark" class="back-link">← Back to Benchmarks</a>
			<div class="header-actions">
				<span class="status status-{data.benchmark.status}">{data.benchmark.status}</span>
				<button type="button" class="btn-delete" on:click={() => showDeleteConfirm = true}>
					Delete
				</button>
			</div>
		</div>

		{#if showDeleteConfirm}
			<div class="delete-confirm">
				<p><strong>Delete Benchmark #{data.benchmark.id}?</strong></p>
				<p>This will permanently delete the benchmark, all model results, and any associated finetune corrections.</p>
				<div class="delete-actions">
					<form 
						method="POST" 
						action="?/delete"
						use:enhance={() => {
							deleting = true;
							return async ({ result }) => {
								deleting = false;
								if (result.type === 'redirect') {
									goto('/benchmark');
								}
							};
						}}
					>
						<button type="submit" class="btn-confirm-delete" disabled={deleting}>
							{deleting ? 'Deleting...' : 'Yes, Delete'}
						</button>
					</form>
					<button type="button" class="btn-cancel" on:click={() => showDeleteConfirm = false}>
						Cancel
					</button>
				</div>
			</div>
		{/if}

		<h1>Benchmark #{data.benchmark.id}</h1>

		{#if form?.error}
			<div class="error-message">{form.error}</div>
		{/if}

		{#if form?.success}
			<div class="success-message">Ground truth saved successfully! Losses have been calculated.</div>
		{/if}

		<div class="main-grid">
			<!-- Left: Image Preview -->
			<section class="image-section">
				<h2>Prescription Image</h2>
				<div class="image-container">
					<img
						src="/benchmark/{data.benchmark.id}/image"
						alt="Prescription"
					/>
				</div>
				<div class="image-meta">
					<span>Original: {data.benchmark.originalResolution}</span>
					<span>Stored: {data.benchmark.storedResolution}</span>
				</div>
			</section>

			<!-- Right: Editor -->
			<section class="editor-section">
				<h2>
					{#if data.benchmark.status === 'graded'}
						Ground Truth (Editable)
					{:else}
						{data.drivingModel} Output - Correct to Create Ground Truth
					{/if}
				</h2>

				<BenchmarkEditor
					data={editableData}
					onSave={handleSave}
					{saving}
				/>

				{#if saveError}
					<div class="error-message">{saveError}</div>
				{/if}
			</section>
		</div>

		<!-- Model Results Section -->
		{#if data.benchmark.status === 'graded' || data.benchmark.status === 'completed'}
			<section class="results-section">
				<div class="section-header">
					<h2>Model Results ({data.results.length} models)</h2>
				</div>

				<!-- Driving Model -->
				{#if drivingResult}
					<button 
						class="result-card driving clickable"
						class:has-error={!!drivingResult.errorMessage}
						class:expanded={expandedModel === drivingResult.model}
						on:click={() => toggleModelExpand(drivingResult.model)}
					>
						<div class="result-header">
							<span class="model-name">{drivingResult.model}</span>
							<span class="badge driving-badge">Driving Model</span>
							{#if drivingResult.errorMessage}
								<span class="badge error-badge">FAILED</span>
							{:else}
								<span class="badge success-badge">OK</span>
							{/if}
						</div>
						<div class="result-metrics">
							<div class="metric">
								<span class="metric-label">Latency</span>
								<span class="metric-value">{formatLatency(drivingResult.latencyMs)}</span>
							</div>
							{#if !drivingResult.errorMessage}
								<div class="metric">
									<span class="metric-label">Tokens</span>
									<span class="metric-value">
										{drivingResult.inputTokens ?? 0} / {drivingResult.outputTokens ?? 0}
									</span>
								</div>
							{/if}
							{#if drivingResult.lossTotal !== null}
								<div class="metric">
									<span class="metric-label">Total Loss</span>
									<span class="metric-value {getLossClass(drivingResult.lossTotal)}">
										{formatLoss(drivingResult.lossTotal)}
									</span>
								</div>
							{/if}
						</div>
						{#if drivingResult.errorMessage}
							<div class="error-banner">
								<span class="error-icon">⚠</span>
								<span class="error-summary">{getErrorSummary(drivingResult.errorMessage)}</span>
							</div>
						{/if}
						{#if drivingResult.lossTotal !== null}
							<div class="loss-breakdown">
								<div class="loss-item">
									<span>Patient</span>
									<span class={getLossClass(drivingResult.lossPatient)}>{formatLoss(drivingResult.lossPatient)}</span>
								</div>
								<div class="loss-item">
									<span>Prescriber</span>
									<span class={getLossClass(drivingResult.lossPrescriber)}>{formatLoss(drivingResult.lossPrescriber)}</span>
								</div>
								<div class="loss-item">
									<span>Date</span>
									<span class={getLossClass(drivingResult.lossPrescriptionDate)}>{formatLoss(drivingResult.lossPrescriptionDate)}</span>
								</div>
								<div class="loss-item">
									<span>Diagnosis</span>
									<span class={getLossClass(drivingResult.lossDiagnosis)}>{formatLoss(drivingResult.lossDiagnosis)}</span>
								</div>
								<div class="loss-item">
									<span>Medications</span>
									<span class={getLossClass(drivingResult.lossMedications)}>{formatLoss(drivingResult.lossMedications)}</span>
								</div>
							</div>
						{/if}
						<div class="expand-hint">
							{expandedModel === drivingResult.model ? '▼ Click to collapse' : '▶ Click to view response'}
						</div>
					</button>
					
					{#if expandedModel === drivingResult.model}
						<div class="expanded-response">
							{#if drivingResult.errorMessage}
								<h4>Error Details</h4>
								<pre class="error-details-pre">{drivingResult.errorMessage}</pre>
							{/if}
							{#if drivingResult.response}
								<h4>Model Response</h4>
								<pre>{JSON.stringify(drivingResult.response, null, 2)}</pre>
							{/if}
						</div>
					{/if}
				{/if}

				<!-- Other Models -->
				<h3 class="benchmark-models-header">Benchmark Models</h3>
				<div class="results-grid">
					{#each otherResults as result}
						<div class="result-card-wrapper">
							<button 
								class="result-card clickable"
								class:has-error={!!result.errorMessage}
								class:expanded={expandedModel === result.model}
								on:click={() => toggleModelExpand(result.model)}
							>
								<div class="result-header">
									<span class="model-name">{result.model.replace('gemini-', '')}</span>
									{#if result.errorMessage}
										<span class="badge error-badge">FAILED</span>
									{:else}
										<span class="badge success-badge">OK</span>
									{/if}
								</div>
								<div class="result-metrics">
									<div class="metric">
										<span class="metric-label">Latency</span>
										<span class="metric-value">{formatLatency(result.latencyMs)}</span>
									</div>
									{#if !result.errorMessage && result.inputTokens}
										<div class="metric">
											<span class="metric-label">Tokens</span>
											<span class="metric-value">{result.inputTokens}/{result.outputTokens}</span>
										</div>
									{/if}
									{#if result.lossTotal !== null}
										<div class="metric">
											<span class="metric-label">Loss</span>
											<span class="metric-value {getLossClass(result.lossTotal)}">
												{formatLoss(result.lossTotal)}
											</span>
										</div>
									{/if}
								</div>
								{#if result.errorMessage}
									<div class="error-banner">
										<span class="error-icon">⚠</span>
										<span class="error-summary">{getErrorSummary(result.errorMessage)}</span>
									</div>
								{/if}
								{#if result.lossTotal !== null}
									<div class="loss-breakdown compact">
										<span class={getLossClass(result.lossPatient)}>P: {formatLoss(result.lossPatient)}</span>
										<span class={getLossClass(result.lossPrescriber)}>Pr: {formatLoss(result.lossPrescriber)}</span>
										<span class={getLossClass(result.lossMedications)}>M: {formatLoss(result.lossMedications)}</span>
									</div>
								{/if}
								<div class="expand-hint small">
									{expandedModel === result.model ? '▼ Collapse' : '▶ View'}
								</div>
							</button>
							
							{#if expandedModel === result.model}
								<div class="expanded-response">
									{#if result.errorMessage}
										<h4>Error Details</h4>
										<pre class="error-details-pre">{result.errorMessage}</pre>
									{/if}
									{#if result.response}
										<h4>Model Response</h4>
										<pre>{JSON.stringify(result.response, null, 2)}</pre>
									{/if}
								</div>
							{/if}
						</div>
					{/each}
				</div>
			</section>
		{/if}
	</div>
</main>

<style>
	main {
		padding: 2rem;
		max-width: 1400px;
		margin: 0 auto;
		position: relative;
		z-index: 1;
	}

	.header-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}

	.header-actions {
		display: flex;
		align-items: center;
		gap: 1rem;
	}

	.btn-delete {
		padding: 0.4rem 0.8rem;
		background: var(--error-bg);
		color: var(--error-text);
		border: 1px solid var(--error-border);
		border-radius: var(--radius-sm);
		cursor: pointer;
		font-size: 0.85rem;
		font-weight: 600;
		transition: all 0.3s ease;
	}

	.btn-delete:hover {
		background: rgba(239, 68, 68, 0.2);
		border-color: var(--error-text);
	}

	.delete-confirm {
		background: var(--warning-bg);
		border: 1px solid var(--warning-border);
		border-radius: var(--radius-md);
		padding: 1rem 1.5rem;
		margin-bottom: 1.5rem;
	}

	.delete-confirm p {
		margin: 0 0 0.5rem;
		color: var(--text-primary);
	}

	.delete-confirm p:last-of-type {
		margin-bottom: 1rem;
		font-size: 0.9rem;
		color: var(--text-secondary);
	}

	.delete-actions {
		display: flex;
		gap: 0.75rem;
	}

	.btn-confirm-delete {
		padding: 0.5rem 1rem;
		background: #dc2626;
		color: white;
		border: none;
		border-radius: var(--radius-sm);
		cursor: pointer;
		font-weight: 600;
		transition: all 0.3s ease;
	}

	.btn-confirm-delete:hover:not(:disabled) {
		background: #b91c1c;
	}

	.btn-confirm-delete:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.btn-cancel {
		padding: 0.5rem 1rem;
		background: var(--bg-panel);
		color: var(--text-secondary);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		cursor: pointer;
		font-weight: 600;
		transition: all 0.3s ease;
	}

	.btn-cancel:hover {
		background: var(--bg-panel-hover);
		color: var(--text-primary);
	}

	.back-link {
		color: var(--text-muted);
		text-decoration: none;
		transition: color 0.3s ease;
	}

	.back-link:hover {
		color: var(--primary-glow);
	}

	h1 {
		margin: 0 0 1.5rem;
		font-size: 1.5rem;
		color: var(--text-primary);
	}

	h2 {
		margin: 0 0 1rem;
		font-size: 1.1rem;
		color: var(--text-primary);
	}

	h3 {
		margin: 1.5rem 0 1rem;
		font-size: 1rem;
		color: var(--text-secondary);
	}

	h4 {
		margin: 0 0 0.5rem;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.status {
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		padding: 0.3em 0.6em;
		border-radius: var(--radius-pill);
	}

	.status-graded {
		background: var(--success-bg);
		color: var(--success-text);
		border: 1px solid var(--success-border);
	}

	.status-completed {
		background: rgba(59, 130, 246, 0.1);
		color: #60a5fa;
		border: 1px solid rgba(59, 130, 246, 0.2);
	}

	.status-processing {
		background: var(--warning-bg);
		color: var(--warning-text);
		border: 1px solid var(--warning-border);
	}

	.status-pending {
		background: rgba(255, 255, 255, 0.05);
		color: var(--text-muted);
		border: 1px solid var(--border-subtle);
	}

	.error-message {
		background: var(--error-bg);
		color: var(--error-text);
		padding: 1rem;
		border-radius: var(--radius-md);
		border: 1px solid var(--error-border);
		margin-bottom: 1rem;
	}

	.success-message {
		background: var(--success-bg);
		color: var(--success-text);
		padding: 1rem;
		border-radius: var(--radius-md);
		border: 1px solid var(--success-border);
		margin-bottom: 1rem;
	}

	.main-grid {
		display: grid;
		grid-template-columns: 400px 1fr;
		gap: 2rem;
		margin-bottom: 2rem;
	}

	@media (max-width: 1000px) {
		.main-grid {
			grid-template-columns: 1fr;
		}
	}

	.image-section {
		position: sticky;
		top: 2rem;
		align-self: start;
	}

	.image-container {
		background: var(--bg-panel);
		border-radius: var(--radius-lg);
		overflow: hidden;
		border: 1px solid var(--border-glass);
	}

	.image-container img {
		width: 100%;
		height: auto;
		display: block;
	}

	.image-meta {
		display: flex;
		justify-content: space-between;
		margin-top: 0.5rem;
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}

	.benchmark-models-header {
		margin-top: 2rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border-subtle);
	}

	.results-section {
		margin-top: 2rem;
	}

	.result-card-wrapper {
		display: flex;
		flex-direction: column;
	}

	.result-card {
		background: var(--bg-panel);
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-lg);
		padding: 1rem;
		margin-bottom: 0;
		text-align: left;
		width: 100%;
		font-family: inherit;
		color: var(--text-primary);
		backdrop-filter: blur(12px);
	}

	.result-card.clickable {
		cursor: pointer;
		transition: all 0.3s ease;
	}

	.result-card.clickable:hover {
		border-color: var(--border-hover);
		box-shadow: 0 8px 25px rgba(74, 222, 128, 0.1);
	}

	.result-card.driving {
		border-color: var(--primary-glow);
		border-width: 2px;
		margin-bottom: 0;
		box-shadow: 0 0 20px rgba(74, 222, 128, 0.1);
	}

	.result-card.expanded {
		border-bottom-left-radius: 0;
		border-bottom-right-radius: 0;
	}

	.result-card.has-error {
		border-color: var(--error-text);
		background: linear-gradient(135deg, rgba(239, 68, 68, 0.05) 0%, rgba(239, 68, 68, 0.1) 100%);
	}

	.result-card.has-error:hover {
		border-color: var(--error-text);
		box-shadow: 0 4px 16px rgba(239, 68, 68, 0.2);
	}

	.expanded-response {
		background: rgba(0, 0, 0, 0.2);
		border: 1px solid var(--border-glass);
		border-top: none;
		border-bottom-left-radius: var(--radius-lg);
		border-bottom-right-radius: var(--radius-lg);
		padding: 1rem;
		margin-bottom: 1rem;
	}

	.expanded-response pre {
		margin: 0;
		padding: 0.75rem;
		background: rgba(0, 0, 0, 0.3);
		border-radius: var(--radius-sm);
		font-size: 0.75rem;
		overflow-x: auto;
		max-height: 400px;
		border: 1px solid var(--border-subtle);
		color: var(--primary-glow);
	}

	.expanded-response .error-details-pre {
		background: var(--error-bg);
		border-color: var(--error-border);
		color: var(--error-text);
		white-space: pre-wrap;
		word-break: break-word;
	}

	.result-header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
		flex-wrap: wrap;
	}

	.model-name {
		font-weight: 600;
		font-size: 0.95rem;
		color: var(--text-primary);
	}

	.badge {
		font-size: 0.65rem;
		padding: 0.2em 0.5em;
		border-radius: var(--radius-pill);
		font-weight: 700;
		text-transform: uppercase;
	}

	.driving-badge {
		background: rgba(59, 130, 246, 0.1);
		color: #60a5fa;
		border: 1px solid rgba(59, 130, 246, 0.2);
	}

	.success-badge {
		background: var(--success-bg);
		color: var(--success-text);
		border: 1px solid var(--success-border);
	}

	.error-badge {
		background: var(--error-bg);
		color: var(--error-text);
		border: 1px solid var(--error-border);
		animation: pulse-error 2s ease-in-out infinite;
	}

	@keyframes pulse-error {
		0%, 100% { opacity: 1; }
		50% { opacity: 0.7; }
	}

	.error-banner {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		margin-top: 0.75rem;
		padding: 0.75rem;
		background: var(--error-bg);
		border-radius: var(--radius-sm);
		border-left: 3px solid var(--error-text);
	}

	.error-icon {
		font-size: 1rem;
		flex-shrink: 0;
	}

	.error-summary {
		font-size: 0.8rem;
		color: var(--error-text);
		line-height: 1.4;
	}

	.expand-hint {
		margin-top: 0.75rem;
		font-size: 0.75rem;
		color: var(--text-muted);
		text-align: right;
	}

	.expand-hint.small {
		margin-top: 0.5rem;
		font-size: 0.7rem;
	}

	.result-metrics {
		display: flex;
		gap: 1.5rem;
		flex-wrap: wrap;
	}

	.metric {
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.metric-label {
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	.metric-value {
		font-weight: 600;
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.loss-breakdown {
		display: flex;
		gap: 1rem;
		margin-top: 0.75rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--border-subtle);
		flex-wrap: wrap;
	}

	.loss-breakdown.compact {
		gap: 0.5rem;
		font-size: 0.8rem;
		margin-top: 0.5rem;
		padding-top: 0.5rem;
	}

	.loss-item {
		display: flex;
		gap: 0.25rem;
		font-size: 0.85rem;
	}

	.loss-item span:first-child {
		color: var(--text-muted);
	}

	.loss-excellent {
		color: #4ade80;
	}

	.loss-good {
		color: #86efac;
	}

	.loss-fair {
		color: var(--warning-text);
	}

	.loss-poor {
		color: var(--error-text);
	}

	.results-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 1rem;
	}
</style>
