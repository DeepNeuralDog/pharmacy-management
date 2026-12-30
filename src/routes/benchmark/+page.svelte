<script>
	import Header from '$lib/Header.svelte';
	import { processImageForBenchmark, isValidImageType } from '$lib/imageProcessing';
	import { goto } from '$app/navigation';

	/** @type {import('./$types').PageData} */
	export let data;

	/** @type {import('./$types').ActionData} */
	export let form;

	let isUploading = false;
	let uploadProgress = '';
	let dragOver = false;
	let errorMessage = '';

	// Progress tracking
	let totalModels = 0;
	let completedModels = 0;
	/** @type {Array<{model: string, status: 'pending' | 'running' | 'success' | 'error', latencyMs?: number}>} */
	let modelProgress = [];

	/** @type {HTMLInputElement} */
	let fileInput;

	/**
	 * Handle file selection
	 * @param {File} file
	 */
	async function handleFile(file) {
		if (!isValidImageType(file)) {
			alert('Please upload a valid image file (JPEG, PNG, WebP, or GIF)');
			return;
		}

		isUploading = true;
		errorMessage = '';
		uploadProgress = 'Processing image...';
		completedModels = 0;
		modelProgress = [];

		try {
			// Process image client-side
			const processed = await processImageForBenchmark(file, data.imageSettings);
			uploadProgress = 'Uploading image...';

			// First, upload the image and create benchmark
			const createResponse = await fetch('/benchmark/api/create', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					imageBase64: processed.imageBase64,
					thumbnailBase64: processed.thumbnailBase64,
					mimeType: processed.mimeType,
					originalResolution: processed.originalResolution,
					storedResolution: processed.storedResolution
				})
			});

			if (!createResponse.ok) {
				const errorData = await createResponse.json();
				throw new Error(errorData.error || 'Failed to create benchmark');
			}

			const { benchmarkId, models } = await createResponse.json();
			totalModels = models.length;
			modelProgress = models.map((/** @type {string} */ model) => ({ model, status: 'pending' }));
			uploadProgress = `Running ${totalModels} models...`;

			// Now stream the model results
			const eventSource = new EventSource(`/benchmark/api/run/${benchmarkId}`);

			eventSource.onmessage = (event) => {
				const data = JSON.parse(event.data);

				if (data.type === 'model_start') {
					// Mark model as running
					const idx = modelProgress.findIndex(m => m.model === data.model);
					if (idx !== -1) {
						modelProgress[idx] = { ...modelProgress[idx], status: 'running' };
						modelProgress = [...modelProgress];
					}
				} else if (data.type === 'model_complete') {
					// Mark model as complete
					completedModels++;
					const idx = modelProgress.findIndex(m => m.model === data.model);
					if (idx !== -1) {
						modelProgress[idx] = {
							...modelProgress[idx],
							status: data.error ? 'error' : 'success',
							latencyMs: data.latencyMs
						};
						modelProgress = [...modelProgress];
					}
					uploadProgress = `Completed ${completedModels}/${totalModels} models...`;
				} else if (data.type === 'complete') {
					// All done, redirect to benchmark page
					eventSource.close();
					goto(`/benchmark/${benchmarkId}`);
				} else if (data.type === 'error') {
					eventSource.close();
					throw new Error(data.error);
				}
			};

			eventSource.onerror = () => {
				eventSource.close();
				// Check if we completed - if so, redirect anyway
				if (completedModels > 0) {
					goto(`/benchmark/${benchmarkId}`);
				} else {
					errorMessage = 'Connection lost while running models';
					isUploading = false;
					uploadProgress = '';
				}
			};
		} catch (error) {
			console.error('Error processing benchmark:', error);
			errorMessage = error instanceof Error ? error.message : 'Unknown error';
			isUploading = false;
			uploadProgress = '';
		}
	}

	/**
	 * Handle file input change
	 * @param {Event} e
	 */
	function handleFileInput(e) {
		const input = /** @type {HTMLInputElement} */ (e.target);
		const file = input.files?.[0];
		if (file) {
			handleFile(file);
		}
	}

	/**
	 * Handle drag and drop
	 * @param {DragEvent} e
	 */
	function handleDrop(e) {
		e.preventDefault();
		dragOver = false;
		const file = e.dataTransfer?.files?.[0];
		if (file) {
			handleFile(file);
		}
	}

	/**
	 * Format date
	 * @param {Date | string} date
	 */
	function formatDate(date) {
		return new Date(date).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	/**
	 * Get status badge class
	 * @param {string} status
	 */
	function getStatusClass(status) {
		switch (status) {
			case 'graded':
				return 'status-graded';
			case 'completed':
				return 'status-completed';
			case 'processing':
				return 'status-processing';
			default:
				return 'status-pending';
		}
	}
</script>

<svelte:head>
	<title>Benchmark - Prescription Reader</title>
</svelte:head>

<Header />

<main>
	<div class="container">
		<h1>Model Benchmarking</h1>
		<p class="subtitle">
			Upload a prescription image to benchmark all Gemini models. 
			The driving model (<code>{data.drivingModel}</code>) output will be displayed for correction.
		</p>

		<!-- Upload Section -->
		<section class="upload-section">
			<div
				class="dropzone"
				class:dragover={dragOver}
				class:uploading={isUploading}
				on:dragover|preventDefault={() => (dragOver = true)}
				on:dragleave={() => (dragOver = false)}
				on:drop={handleDrop}
				role="button"
				tabindex="0"
				on:click={() => !isUploading && fileInput.click()}
				on:keydown={(e) => e.key === 'Enter' && !isUploading && fileInput.click()}
			>
				{#if isUploading}
					<div class="spinner"></div>
					<p>{uploadProgress}</p>
					
					<!-- Progress bar -->
					{#if totalModels > 0}
						<div class="progress-container">
							<div class="progress-bar">
								<div 
									class="progress-fill" 
									style="width: {(completedModels / totalModels) * 100}%"
								></div>
							</div>
							<span class="progress-text">{completedModels} / {totalModels}</span>
						</div>
						
						<!-- Model status list -->
						<div class="model-progress-list">
							{#each modelProgress as { model, status, latencyMs }}
								<div class="model-progress-item" class:running={status === 'running'} class:success={status === 'success'} class:error={status === 'error'}>
									<span class="model-status-icon">
										{#if status === 'pending'}⏳{:else if status === 'running'}🔄{:else if status === 'success'}✅{:else}❌{/if}
									</span>
									<span class="model-name">{model.split('/').pop()}</span>
									{#if latencyMs}
										<span class="model-latency">{(latencyMs / 1000).toFixed(1)}s</span>
									{/if}
								</div>
							{/each}
						</div>
					{/if}
				{:else}
					<div class="dropzone-icon">📷</div>
					<p>Drop an image here or click to select</p>
					<p class="hint">Supports JPEG, PNG, WebP</p>
				{/if}
			</div>

			<input
				type="file"
				accept="image/jpeg,image/png,image/webp,image/gif"
				bind:this={fileInput}
				on:change={handleFileInput}
				hidden
			/>
		</section>

		{#if errorMessage}
			<div class="error-message">{errorMessage}</div>
		{/if}

		{#if form?.error}
			<div class="error-message">{form.error}</div>
		{/if}

		<!-- Recent Benchmarks -->
		<section class="benchmarks-section">
			<div class="section-header">
				<h2>Recent Benchmarks</h2>
				<a href="/benchmark/analysis" class="btn btn-secondary">View Analysis</a>
			</div>

			{#if data.benchmarks.length === 0}
				<p class="empty-message">No benchmarks yet. Upload an image to get started.</p>
			{:else}
				<div class="benchmarks-grid">
					{#each data.benchmarks as benchmark}
						<a href="/benchmark/{benchmark.id}" class="benchmark-card">
							<div class="thumbnail">
								<img
									src="/benchmark/{benchmark.id}/image?thumb=1"
									alt="Benchmark thumbnail"
								/>
							</div>
							<div class="benchmark-info">
								<span class="status {getStatusClass(benchmark.status)}">{benchmark.status}</span>
								<span class="date">{formatDate(benchmark.createdAt)}</span>
								{#if benchmark.groundTruthSummary}
									<div class="summary">
										{#if benchmark.groundTruthSummary.patientName}
											<span class="patient">{benchmark.groundTruthSummary.patientName}</span>
										{/if}
										<span class="meds">{benchmark.groundTruthSummary.medCount} meds</span>
									</div>
								{/if}
								{#if benchmark.avgLatencyMs}
									<div class="metrics">
										<span>Avg: {Math.round(benchmark.avgLatencyMs)}ms</span>
										{#if benchmark.throughput}
											<span>{benchmark.throughput.toFixed(2)} req/s</span>
										{/if}
									</div>
								{/if}
							</div>
						</a>
					{/each}
				</div>
			{/if}
		</section>
	</div>
</main>

<style>
	main {
		padding: 2rem;
		max-width: 1200px;
		margin: 0 auto;
		position: relative;
		z-index: 1;
	}

	.container {
		width: 100%;
	}

	h1 {
		margin: 0 0 0.5rem;
		font-size: 1.75rem;
		color: var(--text-primary);
	}

	.subtitle {
		color: var(--text-secondary);
		margin-bottom: 2rem;
	}

	.subtitle code {
		background: var(--bg-input);
		color: var(--primary-glow);
		padding: 0.2em 0.4em;
		border-radius: 4px;
		font-size: 0.9em;
	}

	.upload-section {
		margin-bottom: 2rem;
	}

	.dropzone {
		border: 2px dashed var(--border-glass);
		border-radius: var(--radius-lg);
		padding: 3rem;
		text-align: center;
		cursor: pointer;
		transition: all 0.3s ease;
		background: var(--bg-panel);
		animation: border-glow 3s infinite ease-in-out;
	}

	.dropzone:hover,
	.dropzone.dragover {
		border-color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.05);
		box-shadow: inset 0 0 30px rgba(74, 222, 128, 0.05);
	}

	.dropzone.uploading {
		cursor: wait;
		background: var(--bg-panel);
	}

	.dropzone-icon {
		font-size: 3rem;
		margin-bottom: 1rem;
	}

	.dropzone p {
		margin: 0.5rem 0;
		color: var(--text-secondary);
	}

	.dropzone .hint {
		font-size: 0.85rem;
		color: var(--text-muted);
	}

	.spinner {
		width: 40px;
		height: 40px;
		border: 4px solid rgba(74, 222, 128, 0.2);
		border-top-color: var(--primary-glow);
		border-radius: 50%;
		animation: spin 1s linear infinite;
		margin: 0 auto 1rem;
	}

	.error-message {
		background: var(--error-bg);
		color: var(--error-text);
		padding: 1rem;
		border-radius: var(--radius-md);
		border: 1px solid var(--error-border);
		margin-bottom: 2rem;
	}

	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}

	.section-header h2 {
		margin: 0;
		font-size: 1.25rem;
		color: var(--text-primary);
	}

	.btn {
		padding: 0.5rem 1rem;
		border-radius: var(--radius-md);
		text-decoration: none;
		font-weight: 600;
		font-size: 0.9rem;
		transition: all 0.3s ease;
	}

	.btn-secondary {
		background: var(--bg-panel);
		color: var(--primary-glow);
		border: 1px solid var(--border-glass);
	}

	.btn-secondary:hover {
		background: var(--bg-panel-hover);
		border-color: var(--border-hover);
	}

	.empty-message {
		text-align: center;
		color: var(--text-muted);
		padding: 3rem;
		background: var(--bg-panel);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-lg);
	}

	.benchmarks-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
		gap: 1rem;
	}

	.benchmark-card {
		display: flex;
		background: var(--bg-panel);
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-lg);
		overflow: hidden;
		text-decoration: none;
		color: inherit;
		transition: all 0.3s ease;
		backdrop-filter: blur(12px);
	}

	.benchmark-card:hover {
		border-color: var(--border-hover);
		box-shadow: 0 8px 25px rgba(74, 222, 128, 0.1);
		transform: translateY(-2px);
	}

	.thumbnail {
		width: 100px;
		height: 100px;
		flex-shrink: 0;
		background: rgba(255, 255, 255, 0.05);
	}

	.thumbnail img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.benchmark-info {
		padding: 0.75rem;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		flex: 1;
		min-width: 0;
	}

	.status {
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		padding: 0.25em 0.6em;
		border-radius: var(--radius-pill);
		width: fit-content;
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

	.date {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.summary {
		display: flex;
		gap: 0.5rem;
		font-size: 0.85rem;
	}

	.patient {
		font-weight: 500;
		color: var(--text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.meds {
		color: var(--text-secondary);
		white-space: nowrap;
	}

	.metrics {
		display: flex;
		gap: 0.5rem;
		font-size: 0.75rem;
		color: var(--text-muted);
	}

	/* Progress bar styles */
	.progress-container {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-top: 1rem;
		width: 100%;
		max-width: 300px;
		margin-left: auto;
		margin-right: auto;
	}

	.progress-bar {
		flex: 1;
		height: 8px;
		background: rgba(255, 255, 255, 0.1);
		border-radius: 4px;
		overflow: hidden;
	}

	.progress-fill {
		height: 100%;
		background: linear-gradient(90deg, var(--primary-glow), #22d3ee);
		border-radius: 4px;
		transition: width 0.3s ease;
	}

	.progress-text {
		font-size: 0.85rem;
		color: var(--text-secondary);
		white-space: nowrap;
	}

	/* Model progress list */
	.model-progress-list {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 1rem;
		justify-content: center;
		max-width: 500px;
		margin-left: auto;
		margin-right: auto;
	}

	.model-progress-item {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.25rem 0.5rem;
		background: rgba(255, 255, 255, 0.05);
		border-radius: var(--radius-md);
		font-size: 0.75rem;
		color: var(--text-muted);
		border: 1px solid transparent;
		transition: all 0.2s ease;
	}

	.model-progress-item.running {
		border-color: var(--warning-border);
		background: var(--warning-bg);
		color: var(--warning-text);
	}

	.model-progress-item.success {
		border-color: var(--success-border);
		background: var(--success-bg);
		color: var(--success-text);
	}

	.model-progress-item.error {
		border-color: var(--error-border);
		background: var(--error-bg);
		color: var(--error-text);
	}

	.model-status-icon {
		font-size: 0.8rem;
	}

	.model-name {
		font-weight: 500;
	}

	.model-latency {
		opacity: 0.7;
		font-size: 0.7rem;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
