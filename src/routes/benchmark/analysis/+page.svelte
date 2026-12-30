<script>
	import Header from '$lib/Header.svelte';
	import WeightSlider from '$lib/WeightSlider.svelte';
	import ModelBarChart from '$lib/ModelBarChart.svelte';
	import LossHeatmap from '$lib/LossHeatmap.svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';

	/** @type {import('./$types').PageData} */
	export let data;

	/** @type {import('./$types').ActionData} */
	export let form;

	// Selected fields for analysis
	let selectedFields = ['patient', 'prescriber', 'prescriptionDate', 'diagnosis', 'medications'];
	
	// Current weights (editable)
	let weights = data.activePreset?.weights ?? {
		patient: 0.25,
		prescriber: 0.2,
		prescriptionDate: 0.2,
		diagnosis: 0.1,
		medications: 0.25,
		patientName: 0.5,
		patientAge: 0.2,
		patientSex: 0.15,
		patientIdentifier: 0.15,
		medName: 0.4,
		medStrength: 0.2,
		medDosage: 0.15,
		medFrequency: 0.15,
		medDuration: 0.1
	};

	// Preset management
	let selectedPresetId = data.activePreset?.id ?? null;
	let newPresetName = '';
	let showPresetForm = false;
	let editingPreset = false;

	// Show sub-field weights
	let showPatientSubFields = false;
	let showMedicationSubFields = false;

	// Track which weight is being adjusted to prevent infinite loops
	let adjustingWeights = false;

	// Main field keys for normalization
	const mainFieldKeys = /** @type {const} */ (['patient', 'prescriber', 'prescriptionDate', 'diagnosis', 'medications']);

	// Calculate total of main weights
	$: mainWeightTotal = weights.patient + weights.prescriber + weights.prescriptionDate + 
		weights.diagnosis + weights.medications;

	// Patient sub-field keys
	const patientSubFieldKeys = /** @type {const} */ (['patientName', 'patientAge', 'patientSex', 'patientIdentifier']);
	
	// Medication sub-field keys
	const medSubFieldKeys = /** @type {const} */ (['medName', 'medStrength', 'medDosage', 'medFrequency', 'medDuration']);

	// Calculate totals for sub-fields
	$: patientSubTotal = weights.patientName + weights.patientAge + weights.patientSex + weights.patientIdentifier;
	$: medSubTotal = weights.medName + weights.medStrength + weights.medDosage + weights.medFrequency + weights.medDuration;

	/**
	 * Handle weight change - auto-adjust other weights to keep sum at 100%
	 * @param {'patient' | 'prescriber' | 'prescriptionDate' | 'diagnosis' | 'medications'} changedField
	 * @param {number} newValue
	 */
	function handleMainWeightChange(changedField, newValue) {
		if (adjustingWeights) return;
		adjustingWeights = true;

		const oldValue = weights[changedField];
		const delta = newValue - oldValue;
		
		// Get other enabled fields
		const otherFields = mainFieldKeys.filter(f => f !== changedField && selectedFields.includes(f));
		
		if (otherFields.length === 0 || delta === 0) {
			weights[changedField] = newValue;
			weights = weights;
			adjustingWeights = false;
			return;
		}

		// Calculate total of other fields
		const otherTotal = otherFields.reduce((sum, f) => sum + weights[f], 0);

		if (otherTotal > 0) {
			// Distribute the delta proportionally among other fields
			for (const field of otherFields) {
				const proportion = weights[field] / otherTotal;
				const adjustment = delta * proportion;
				weights[field] = Math.max(0, Math.min(1, weights[field] - adjustment));
			}
		}

		weights[changedField] = newValue;
		weights = weights; // Trigger reactivity
		adjustingWeights = false;
	}

	/**
	 * Handle patient sub-field weight change
	 * @param {'patientName' | 'patientAge' | 'patientSex' | 'patientIdentifier'} changedField
	 * @param {number} newValue
	 */
	function handlePatientSubWeightChange(changedField, newValue) {
		if (adjustingWeights) return;
		adjustingWeights = true;

		const oldValue = weights[changedField];
		const delta = newValue - oldValue;
		const otherFields = patientSubFieldKeys.filter(f => f !== changedField);
		const otherTotal = otherFields.reduce((sum, f) => sum + weights[f], 0);

		if (otherTotal > 0 && delta !== 0) {
			for (const field of otherFields) {
				const proportion = weights[field] / otherTotal;
				const adjustment = delta * proportion;
				weights[field] = Math.max(0, Math.min(1, weights[field] - adjustment));
			}
		}

		weights[changedField] = newValue;
		weights = weights;
		adjustingWeights = false;
	}

	/**
	 * Handle medication sub-field weight change
	 * @param {'medName' | 'medStrength' | 'medDosage' | 'medFrequency' | 'medDuration'} changedField
	 * @param {number} newValue
	 */
	function handleMedSubWeightChange(changedField, newValue) {
		if (adjustingWeights) return;
		adjustingWeights = true;

		const oldValue = weights[changedField];
		const delta = newValue - oldValue;
		const otherFields = medSubFieldKeys.filter(f => f !== changedField);
		const otherTotal = otherFields.reduce((sum, f) => sum + weights[f], 0);

		if (otherTotal > 0 && delta !== 0) {
			for (const field of otherFields) {
				const proportion = weights[field] / otherTotal;
				const adjustment = delta * proportion;
				weights[field] = Math.max(0, Math.min(1, weights[field] - adjustment));
			}
		}

		weights[changedField] = newValue;
		weights = weights;
		adjustingWeights = false;
	}

	// Calculate weighted loss for a result using current weights
	/**
	 * @param {typeof data.allResults[0]} result
	 */
	function calculateWeightedLoss(result) {
		let total = 0;
		let weightSum = 0;

		for (const field of selectedFields) {
			const fieldKey = field === 'prescriptionDate' ? 'prescriptionDate' : field;
			// @ts-ignore
			const loss = result.losses[fieldKey] ?? 0;
			// @ts-ignore
			const weight = weights[field] ?? 0;
			total += loss * weight;
			weightSum += weight;
		}

		return weightSum > 0 ? total / weightSum : 0;
	}

	// Aggregate data for charts - explicitly depend on weights and selectedFields for reactivity
	$: chartData = (() => {
		// Explicitly reference weights to ensure Svelte tracks this dependency
		const currentWeights = weights;
		const currentFields = selectedFields;
		
		const modelLosses = new Map();
		
		for (const result of data.allResults) {
			// Inline the weighted loss calculation to ensure reactivity
			let total = 0;
			let weightSum = 0;
			for (const field of currentFields) {
				// @ts-ignore
				const loss = result.losses[field] ?? 0;
				// @ts-ignore
				const weight = currentWeights[field] ?? 0;
				total += loss * weight;
				weightSum += weight;
			}
			const loss = weightSum > 0 ? total / weightSum : 0;
			
			const existing = modelLosses.get(result.model);
			if (existing) {
				existing.total += loss;
				existing.count += 1;
			} else {
				modelLosses.set(result.model, { total: loss, count: 1 });
			}
		}

		return Array.from(modelLosses.entries()).map(([model, d]) => ({
			model,
			loss: d.total / d.count
		}));
	})();

	// Prepare heatmap data - explicitly depend on selectedFields for reactivity
	$: heatmapData = (() => {
		// Explicitly reference selectedFields to ensure Svelte tracks this dependency
		const currentFields = selectedFields;
		
		const modelData = new Map();

		for (const result of data.allResults) {
			const existing = modelData.get(result.model);
			if (existing) {
				for (const field of currentFields) {
					// @ts-ignore
					const loss = result.losses[field] ?? 0;
					existing.fieldTotals[field] = (existing.fieldTotals[field] ?? 0) + loss;
				}
				existing.count += 1;
			} else {
				/** @type {Record<string, number>} */
				const fieldTotals = {};
				for (const field of currentFields) {
					// @ts-ignore
					fieldTotals[field] = result.losses[field] ?? 0;
				}
				modelData.set(result.model, { fieldTotals, count: 1 });
			}
		}

		return Array.from(modelData.entries()).map(([model, d]) => ({
			model,
			fieldLosses: Object.fromEntries(
				Object.entries(d.fieldTotals).map(([field, total]) => [
					field,
					// @ts-ignore
					total / d.count
				])
			)
		}));
	})();

	/**
	 * Toggle field selection
	 * @param {string} field
	 */
	function toggleField(field) {
		if (selectedFields.includes(field)) {
			selectedFields = selectedFields.filter(f => f !== field);
		} else {
			selectedFields = [...selectedFields, field];
		}
	}

	/**
	 * Normalize weights to sum to 1
	 */
	function normalizeWeights() {
		const total = weights.patient + weights.prescriber + weights.prescriptionDate + 
			weights.diagnosis + weights.medications;
		if (total > 0) {
			weights.patient = weights.patient / total;
			weights.prescriber = weights.prescriber / total;
			weights.prescriptionDate = weights.prescriptionDate / total;
			weights.diagnosis = weights.diagnosis / total;
			weights.medications = weights.medications / total;
		}
		weights = weights; // Trigger reactivity
	}

	/**
	 * Reset to default weights
	 */
	function resetWeights() {
		weights = {
			patient: 0.25,
			prescriber: 0.2,
			prescriptionDate: 0.2,
			diagnosis: 0.1,
			medications: 0.25,
			patientName: 0.5,
			patientAge: 0.2,
			patientSex: 0.15,
			patientIdentifier: 0.15,
			medName: 0.4,
			medStrength: 0.2,
			medDosage: 0.15,
			medFrequency: 0.15,
			medDuration: 0.1
		};
	}

	/**
	 * Format latency
	 * @param {number} ms
	 */
	function formatLatency(ms) {
		if (ms < 1000) return `${Math.round(ms)}ms`;
		return `${(ms / 1000).toFixed(1)}s`;
	}

	/**
	 * Format loss as percentage
	 * @param {number} loss
	 */
	function formatLoss(loss) {
		return (loss * 100).toFixed(1) + '%';
	}
</script>

<svelte:head>
	<title>Analysis - Benchmark</title>
</svelte:head>

<Header />

<main>
	<div class="container">
		<div class="header-row">
			<a href="/benchmark" class="back-link">← Back to Benchmarks</a>
		</div>

		<h1>Benchmark Analysis</h1>

		{#if form?.error}
			<div class="error-message">{form.error}</div>
		{/if}

		{#if form?.success}
			<div class="success-message">Preset {form.action} successfully!</div>
		{/if}

		{#if data.allResults.length === 0}
			<div class="empty-state">
				<p>No graded benchmarks yet.</p>
				<p>Upload images and create ground truth to see analysis.</p>
				<a href="/benchmark" class="btn btn-primary">Go to Benchmarks</a>
			</div>
		{:else}
			<div class="main-grid">
				<!-- Left Column: Weight Configuration -->
				<aside class="weights-panel">
					<h2>Weight Configuration</h2>

					<!-- Preset Selector -->
					<div class="preset-section">
						<label for="preset-select">Preset</label>
						<div class="preset-row">
							<select 
								id="preset-select" 
								bind:value={selectedPresetId}
								on:change={() => {
									const preset = data.presets.find(p => p.id === selectedPresetId);
									if (preset) {
										weights = { ...preset.weights };
									}
								}}
							>
								{#each data.presets as preset}
									<option value={preset.id}>
										{preset.name} {preset.isActive ? '(Active)' : ''}
									</option>
								{/each}
							</select>
							<button 
								type="button" 
								class="btn btn-small"
								on:click={() => showPresetForm = !showPresetForm}
							>
								{showPresetForm ? 'Cancel' : '+ New'}
							</button>
						</div>
					</div>

					{#if showPresetForm}
						<form
							method="POST"
							action="?/createPreset"
							use:enhance={() => {
								return async ({ result, update }) => {
									if (result.type === 'success') {
										showPresetForm = false;
										newPresetName = '';
										await invalidateAll();
									}
									await update();
								};
							}}
							class="preset-form"
						>
							<input
								type="text"
								name="name"
								bind:value={newPresetName}
								placeholder="Preset name"
								required
							/>
							<input type="hidden" name="weights" value={JSON.stringify(weights)} />
							<input type="hidden" name="isActive" value="false" />
							<button type="submit" class="btn btn-primary btn-small">Save</button>
						</form>
					{/if}

					<!-- Field Selection -->
					<div class="field-toggles">
						<h3>Fields to Include</h3>
						{#each ['patient', 'prescriber', 'prescriptionDate', 'diagnosis', 'medications'] as field}
							<label class="toggle-label">
								<input
									type="checkbox"
									checked={selectedFields.includes(field)}
									on:change={() => toggleField(field)}
								/>
								<span>{field === 'prescriptionDate' ? 'Date' : field}</span>
							</label>
						{/each}
					</div>

					<!-- Main Field Weights -->
					<div class="weights-section">
						<div class="weights-header">
							<h3>Field Weights</h3>
							<span class="weight-total" class:warning={Math.abs(mainWeightTotal - 1) > 0.01}>
								Total: {(mainWeightTotal * 100).toFixed(0)}%
							</span>
						</div>
						<WeightSlider 
							label="Patient" 
							value={weights.patient}
							disabled={!selectedFields.includes('patient')}
							on:change={(e) => handleMainWeightChange('patient', e.detail.value)}
						/>
						<WeightSlider 
							label="Prescriber" 
							value={weights.prescriber}
							disabled={!selectedFields.includes('prescriber')}
							on:change={(e) => handleMainWeightChange('prescriber', e.detail.value)}
						/>
						<WeightSlider 
							label="Date" 
							value={weights.prescriptionDate}
							disabled={!selectedFields.includes('prescriptionDate')}
							on:change={(e) => handleMainWeightChange('prescriptionDate', e.detail.value)}
						/>
						<WeightSlider 
							label="Diagnosis" 
							value={weights.diagnosis}
							disabled={!selectedFields.includes('diagnosis')}
							on:change={(e) => handleMainWeightChange('diagnosis', e.detail.value)}
						/>
						<WeightSlider 
							label="Medications" 
							value={weights.medications}
							disabled={!selectedFields.includes('medications')}
							on:change={(e) => handleMainWeightChange('medications', e.detail.value)}
						/>
					</div>

					<!-- Patient Sub-Fields -->
					<details class="subfields-section" bind:open={showPatientSubFields}>
						<summary>
							Patient Sub-fields 
							<span class="subfield-total" class:warning={Math.abs(patientSubTotal - 1) > 0.01}>
								({(patientSubTotal * 100).toFixed(0)}%)
							</span>
						</summary>
						<div class="subfields-content">
							<WeightSlider label="Name" value={weights.patientName} on:change={(e) => handlePatientSubWeightChange('patientName', e.detail.value)} />
							<WeightSlider label="Age" value={weights.patientAge} on:change={(e) => handlePatientSubWeightChange('patientAge', e.detail.value)} />
							<WeightSlider label="Sex" value={weights.patientSex} on:change={(e) => handlePatientSubWeightChange('patientSex', e.detail.value)} />
							<WeightSlider label="Identifier" value={weights.patientIdentifier} on:change={(e) => handlePatientSubWeightChange('patientIdentifier', e.detail.value)} />
						</div>
					</details>

					<!-- Medication Sub-Fields -->
					<details class="subfields-section" bind:open={showMedicationSubFields}>
						<summary>
							Medication Sub-fields
							<span class="subfield-total" class:warning={Math.abs(medSubTotal - 1) > 0.01}>
								({(medSubTotal * 100).toFixed(0)}%)
							</span>
						</summary>
						<div class="subfields-content">
							<WeightSlider label="Name" value={weights.medName} on:change={(e) => handleMedSubWeightChange('medName', e.detail.value)} />
							<WeightSlider label="Strength" value={weights.medStrength} on:change={(e) => handleMedSubWeightChange('medStrength', e.detail.value)} />
							<WeightSlider label="Dosage" value={weights.medDosage} on:change={(e) => handleMedSubWeightChange('medDosage', e.detail.value)} />
							<WeightSlider label="Frequency" value={weights.medFrequency} on:change={(e) => handleMedSubWeightChange('medFrequency', e.detail.value)} />
							<WeightSlider label="Duration" value={weights.medDuration} on:change={(e) => handleMedSubWeightChange('medDuration', e.detail.value)} />
						</div>
					</details>

					<div class="weight-actions">
						<button type="button" class="btn btn-secondary" on:click={normalizeWeights}>
							Normalize
						</button>
						<button type="button" class="btn btn-secondary" on:click={resetWeights}>
							Reset
						</button>
					</div>

					<!-- Save Current Weights to Preset -->
					{#if selectedPresetId}
						<form
							method="POST"
							action="?/updatePreset"
							use:enhance={() => {
								return async ({ result, update }) => {
									await invalidateAll();
									await update();
								};
							}}
							class="update-preset-form"
						>
							<input type="hidden" name="id" value={selectedPresetId} />
							<input type="hidden" name="name" value={data.presets.find(p => p.id === selectedPresetId)?.name ?? ''} />
							<input type="hidden" name="weights" value={JSON.stringify(weights)} />
							<input type="hidden" name="isActive" value={data.presets.find(p => p.id === selectedPresetId)?.isActive ? 'true' : 'false'} />
							<button type="submit" class="btn btn-primary">
								Update Preset
							</button>
						</form>
					{/if}
				</aside>

				<!-- Right Column: Charts and Analysis -->
				<div class="analysis-content">
					<!-- Model Bar Chart -->
					<section class="chart-section">
						<ModelBarChart 
							data={chartData}
							title="Average Weighted Loss by Model"
						/>
					</section>

					<!-- Loss Heatmap -->
					<section class="heatmap-section">
						<h2>Field-wise Loss Breakdown</h2>
						<LossHeatmap 
							data={heatmapData}
							fields={selectedFields}
						/>
					</section>

					<!-- Field Variance Analysis -->
					<section class="variance-section">
						<h2>Field Analysis</h2>
						<div class="analysis-cards">
							<div class="analysis-card">
								<h3>Highest Variance Fields</h3>
								<p class="hint">Fields where models disagree most</p>
								<ol class="variance-list">
									{#each data.fieldVariance.slice(0, 5) as item}
										<li>
											<span class="field-name">{item.field}</span>
											<span class="variance-value">{item.variance.toFixed(4)}</span>
										</li>
									{/each}
								</ol>
							</div>

							<div class="analysis-card">
								<h3>Best Model per Field</h3>
								<p class="hint">Lowest average loss</p>
								<ul class="best-model-list">
									{#each data.bestModelPerField as item}
										<li>
											<span class="field-name">{item.field}</span>
											<span class="model-name">{item.model.replace('gemini-', '')}</span>
											<span class="loss-value">{formatLoss(item.avgLoss)}</span>
										</li>
									{/each}
								</ul>
							</div>
						</div>
					</section>

					<!-- Model Performance Table -->
					<section class="performance-section">
						<h2>Model Performance Summary</h2>
						<div class="table-container">
							<table class="performance-table">
								<thead>
									<tr>
										<th>Model</th>
										<th>Samples</th>
										<th>Avg Loss</th>
										<th>Avg Latency</th>
										<th>Throughput</th>
									</tr>
								</thead>
								<tbody>
									{#each data.modelAnalytics as model}
										<tr>
											<td class="model-cell">{model.model.replace('gemini-', '')}</td>
											<td>{model.sampleCount}</td>
											<td class="loss-cell">{formatLoss(model.avgTotalLoss)}</td>
											<td>{formatLatency(model.avgLatencyMs)}</td>
											<td>{(1000 / model.avgLatencyMs).toFixed(2)} req/s</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</section>

					<!-- Recent Benchmarks -->
					<section class="benchmarks-section">
						<h2>Recent Graded Benchmarks</h2>
						<div class="benchmarks-list">
							{#each data.recentBenchmarks.filter(b => b.status === 'graded') as benchmark}
								<a href="/benchmark/{benchmark.id}" class="benchmark-item">
									<div class="thumbnail">
										<img
											src="/benchmark/{benchmark.id}/image?thumb=1"
											alt="Thumbnail"
										/>
									</div>
									<div class="benchmark-info">
										{#if benchmark.groundTruthSummary?.patientName}
											<span class="patient">{benchmark.groundTruthSummary.patientName}</span>
										{/if}
										<span class="meds">{benchmark.groundTruthSummary?.medCount ?? 0} meds</span>
										{#if benchmark.avgLatencyMs}
											<span class="latency">{formatLatency(benchmark.avgLatencyMs)} avg</span>
										{/if}
									</div>
								</a>
							{/each}
						</div>
					</section>
				</div>
			</div>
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
		margin-bottom: 1rem;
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
		margin: 0 0 0.5rem;
		font-size: 0.95rem;
		color: var(--text-primary);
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

	.empty-state {
		text-align: center;
		padding: 4rem 2rem;
		background: var(--bg-panel);
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-lg);
	}

	.empty-state p {
		margin: 0.5rem 0;
		color: var(--text-secondary);
	}

	.main-grid {
		display: grid;
		grid-template-columns: 300px 1fr;
		gap: 2rem;
	}

	@media (max-width: 900px) {
		.main-grid {
			grid-template-columns: 1fr;
		}
	}

	.weights-panel {
		background: var(--bg-panel);
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-xl);
		padding: 1.5rem;
		position: sticky;
		top: 2rem;
		align-self: start;
		max-height: calc(100vh - 4rem);
		overflow-y: auto;
		backdrop-filter: blur(24px);
	}

	.preset-section {
		margin-bottom: 1rem;
	}

	.preset-section label {
		display: block;
		font-size: 0.85rem;
		font-weight: 600;
		margin-bottom: 0.25rem;
		color: var(--text-secondary);
	}

	.preset-row {
		display: flex;
		gap: 0.5rem;
	}

	.preset-row select {
		flex: 1;
		padding: 0.5rem;
		background: var(--bg-input);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		font-size: 0.9rem;
		color: var(--text-primary);
		transition: all 0.3s ease;
	}

	.preset-row select:focus {
		border-color: var(--primary-glow);
		outline: none;
		box-shadow: 0 0 10px rgba(74, 222, 128, 0.2);
	}

	.preset-form {
		display: flex;
		gap: 0.5rem;
		margin-top: 0.5rem;
	}

	.preset-form input {
		flex: 1;
		padding: 0.5rem;
		background: var(--bg-input);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		font-size: 0.9rem;
		color: var(--text-primary);
		transition: all 0.3s ease;
	}

	.preset-form input:focus {
		border-color: var(--primary-glow);
		outline: none;
		box-shadow: 0 0 10px rgba(74, 222, 128, 0.2);
	}

	.preset-form input::placeholder {
		color: var(--text-muted);
	}

	.field-toggles {
		margin-bottom: 1.5rem;
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--border-subtle);
	}

	.toggle-label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.25rem 0;
		font-size: 0.9rem;
		cursor: pointer;
		color: var(--text-secondary);
		transition: color 0.3s ease;
	}

	.toggle-label:hover {
		color: var(--text-primary);
	}

	.toggle-label input[type="checkbox"] {
		accent-color: var(--primary-glow);
	}

	.weights-section {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-bottom: 1rem;
	}

	.weights-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.weights-header h3 {
		margin: 0;
	}

	.weight-total {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--primary-glow);
		padding: 0.25rem 0.5rem;
		background: rgba(74, 222, 128, 0.1);
		border-radius: var(--radius-sm);
	}

	.weight-total.warning {
		color: var(--warning-text);
		background: var(--warning-bg);
	}

	.subfield-total {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--primary-glow);
		margin-left: 0.5rem;
	}

	.subfield-total.warning {
		color: var(--warning-text);
	}

	.subfields-section {
		margin-bottom: 0.75rem;
	}

	.subfields-section summary {
		cursor: pointer;
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--text-muted);
		padding: 0.5rem 0;
		transition: color 0.3s ease;
	}

	.subfields-section summary:hover {
		color: var(--text-secondary);
	}

	.subfields-content {
		padding: 0.75rem;
		background: rgba(0, 0, 0, 0.2);
		border-radius: var(--radius-md);
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		border: 1px solid var(--border-subtle);
	}

	.weight-actions {
		display: flex;
		gap: 0.5rem;
		margin-top: 1rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border-subtle);
	}

	.update-preset-form {
		margin-top: 1rem;
	}

	.btn {
		padding: 0.5rem 1rem;
		border: none;
		border-radius: var(--radius-md);
		cursor: pointer;
		font-weight: 600;
		font-size: 0.9rem;
		transition: all 0.3s ease;
	}

	.btn-small {
		padding: 0.4rem 0.75rem;
		font-size: 0.85rem;
	}

	.btn-primary {
		background: linear-gradient(135deg, var(--primary-glow) 0%, var(--primary-vibrant) 100%);
		color: #0a0f0d;
		width: 100%;
		box-shadow: var(--shadow-glow);
	}

	.btn-primary:hover {
		transform: translateY(-2px);
		box-shadow: var(--shadow-glow-hover);
	}

	.btn-secondary {
		background: var(--bg-panel);
		color: var(--text-secondary);
		border: 1px solid var(--border-subtle);
		flex: 1;
	}

	.btn-secondary:hover {
		background: var(--bg-panel-hover);
		color: var(--text-primary);
		border-color: var(--border-hover);
	}

	.analysis-content {
		display: flex;
		flex-direction: column;
		gap: 2rem;
	}

	.chart-section,
	.heatmap-section,
	.variance-section,
	.performance-section,
	.benchmarks-section {
		background: var(--bg-panel);
		border: 1px solid var(--border-glass);
		border-radius: var(--radius-xl);
		padding: 1.5rem;
		backdrop-filter: blur(24px);
	}

	.analysis-cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
		gap: 1rem;
	}

	.analysis-card {
		background: rgba(0, 0, 0, 0.2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		padding: 1rem;
	}

	.analysis-card .hint {
		font-size: 0.8rem;
		color: var(--text-muted);
		margin-bottom: 0.75rem;
	}

	.variance-list,
	.best-model-list {
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.variance-list li,
	.best-model-list li {
		display: flex;
		justify-content: space-between;
		padding: 0.4rem 0;
		border-bottom: 1px solid var(--border-subtle);
		font-size: 0.85rem;
	}

	.variance-list li:last-child,
	.best-model-list li:last-child {
		border-bottom: none;
	}

	.field-name {
		font-weight: 500;
		color: var(--text-primary);
	}

	.variance-value {
		color: var(--text-muted);
	}

	.model-name {
		color: var(--primary-glow);
		flex: 1;
		text-align: center;
	}

	.loss-value {
		color: var(--text-muted);
	}

	.table-container {
		overflow-x: auto;
	}

	.performance-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}

	.performance-table th,
	.performance-table td {
		padding: 0.75rem;
		text-align: left;
		border-bottom: 1px solid var(--border-subtle);
	}

	.performance-table th {
		font-weight: 600;
		color: var(--text-muted);
		background: rgba(0, 0, 0, 0.2);
	}

	.performance-table td {
		color: var(--text-secondary);
	}

	.performance-table .model-cell {
		font-weight: 500;
		color: var(--text-primary);
	}

	.performance-table tbody tr:hover {
		background: rgba(74, 222, 128, 0.05);
	}

	.benchmarks-list {
		display: flex;
		gap: 1rem;
		overflow-x: auto;
		padding: 0.5rem 0;
	}

	.benchmark-item {
		display: flex;
		flex-direction: column;
		background: rgba(0, 0, 0, 0.2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		overflow: hidden;
		text-decoration: none;
		color: inherit;
		flex-shrink: 0;
		width: 120px;
		transition: all 0.3s ease;
	}

	.benchmark-item:hover {
		border-color: var(--border-hover);
		background: rgba(74, 222, 128, 0.05);
		transform: translateY(-2px);
	}

	.benchmark-item .thumbnail {
		width: 100%;
		height: 80px;
		background: rgba(255, 255, 255, 0.05);
	}

	.benchmark-item .thumbnail img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	.benchmark-item .benchmark-info {
		padding: 0.5rem;
		font-size: 0.75rem;
		display: flex;
		flex-direction: column;
		gap: 0.1rem;
	}

	.benchmark-item .patient {
		font-weight: 500;
		color: var(--text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.benchmark-item .meds,
	.benchmark-item .latency {
		color: var(--text-muted);
	}
</style>
