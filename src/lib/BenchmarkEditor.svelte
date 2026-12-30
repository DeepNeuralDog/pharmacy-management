<script>
	import MedicineAutocomplete from './MedicineAutocomplete.svelte';
	import StrengthAutocomplete from './StrengthAutocomplete.svelte';

	/** @type {Record<string, unknown>} */
	export let data;

	/** @type {(data: Record<string, unknown>) => void} */
	export let onSave;

	/** @type {boolean} */
	export let saving = false;

	// Create a deep copy for editing
	/** @type {Record<string, any>} */
	let editData = JSON.parse(JSON.stringify(data ?? {}));

	// Initialize empty patient if null
	if (!editData.patient) {
		editData.patient = { name: '', age: '', sex: '', identifier: '' };
	}

	// Initialize empty medications array if null
	if (!editData.medications) {
		editData.medications = [];
	}

	/**
	 * Add a new medication
	 */
	function addMedication() {
		editData.medications = [
			...editData.medications,
			{
				name: '',
				strength: '',
				dosage: '',
				frequency: 'daily',
				duration: '',
				route: '',
				quantity: '',
				instructions: '',
				confidence: 1.0
			}
		];
	}

	/**
	 * Remove a medication
	 * @param {number} index
	 */
	function removeMedication(index) {
		editData.medications = editData.medications.filter((/** @type {any} */ _, /** @type {number} */ i) => i !== index);
	}

	/**
	 * Handle medicine name selection from autocomplete
	 * @param {number} index
	 * @param {CustomEvent<{brand_name: string; dosage_form: string | null; strength: string | null}>} event
	 */
	function handleMedicineSelect(index, event) {
		editData.medications[index].name = event.detail.brand_name;
		// Also set strength if available from the selection
		if (event.detail.strength) {
			editData.medications[index].strength = event.detail.strength;
		}
	}

	/**
	 * Handle strength selection from autocomplete
	 * @param {number} index
	 * @param {CustomEvent<{strength: string}>} event
	 */
	function handleStrengthSelect(index, event) {
		editData.medications[index].strength = event.detail.strength;
	}

	/**
	 * Save the edited data
	 */
	function handleSave() {
		// Clean up empty values to null for consistency
		const cleanedData = JSON.parse(JSON.stringify(editData));

		// Clean patient
		if (cleanedData.patient) {
			for (const key of Object.keys(cleanedData.patient)) {
				if (cleanedData.patient[key] === '') {
					cleanedData.patient[key] = null;
				}
			}
		}

		// Clean simple fields
		const simpleFields = ['prescriptionDate', 'prescriber', 'diagnosis'];
		for (const field of simpleFields) {
			if (cleanedData[field] === '') {
				cleanedData[field] = null;
			}
		}

		// Clean medications
		if (cleanedData.medications) {
			for (const med of cleanedData.medications) {
				for (const key of Object.keys(med)) {
					if (med[key] === '' && key !== 'confidence') {
						med[key] = null;
					}
				}
			}
		}

		// Ensure required fields
		cleanedData.schemaVersion = '0.1';
		cleanedData.reviewRequired = true;
		cleanedData.instructions = cleanedData.instructions ?? [];
		cleanedData.otherFindings = cleanedData.otherFindings ?? [];
		cleanedData.uncertainFields = cleanedData.uncertainFields ?? [];

		onSave(cleanedData);
	}
</script>

<div class="editor">
	<section class="section">
		<h3>Patient Information</h3>
		<div class="fields-grid">
			<div class="field">
				<label for="patient-name">Name</label>
				<input
					id="patient-name"
					type="text"
					bind:value={editData.patient.name}
					placeholder="Patient name"
				/>
			</div>
			<div class="field">
				<label for="patient-age">Age</label>
				<input
					id="patient-age"
					type="text"
					bind:value={editData.patient.age}
					placeholder="e.g., 25, 2.5 years"
				/>
			</div>
			<div class="field">
				<label for="patient-sex">Sex</label>
				<select id="patient-sex" bind:value={editData.patient.sex}>
					<option value="">Unknown</option>
					<option value="M">Male</option>
					<option value="F">Female</option>
				</select>
			</div>
			<div class="field">
				<label for="patient-id">Identifier</label>
				<input
					id="patient-id"
					type="text"
					bind:value={editData.patient.identifier}
					placeholder="Patient ID"
				/>
			</div>
		</div>
	</section>

	<section class="section">
		<h3>Prescription Details</h3>
		<div class="fields-grid">
			<div class="field">
				<label for="prescriber">Prescriber</label>
				<input
					id="prescriber"
					type="text"
					bind:value={editData.prescriber}
					placeholder="Dr. Name, Degrees"
				/>
			</div>
			<div class="field">
				<label for="prescription-date">Date</label>
				<input
					id="prescription-date"
					type="text"
					bind:value={editData.prescriptionDate}
					placeholder="DD/MM/YYYY"
				/>
			</div>
			<div class="field full-width">
				<label for="diagnosis">Diagnosis</label>
				<input
					id="diagnosis"
					type="text"
					bind:value={editData.diagnosis}
					placeholder="Diagnosis or condition"
				/>
			</div>
		</div>
	</section>

	<section class="section">
		<div class="section-header">
			<h3>Medications</h3>
			<button type="button" class="btn btn-add" on:click={addMedication}>+ Add Medication</button>
		</div>

		{#if editData.medications.length === 0}
			<p class="empty-message">No medications. Click "Add Medication" to add one.</p>
		{:else}
			<div class="medications-list">
				{#each editData.medications as med, i}
					<div class="medication-card">
						<div class="medication-header">
							<span class="medication-number">#{i + 1}</span>
							<button type="button" class="btn-remove" on:click={() => removeMedication(i)}>
								Remove
							</button>
						</div>
					<div class="medication-fields">
						<!-- Row 1: Name, Strength -->
						<div class="medication-row row-2">
							<div class="field">
								<label for="med-name-{i}">Name</label>
								<MedicineAutocomplete
									value={med.name || ''}
									on:select={(e) => handleMedicineSelect(i, e)}
									placeholder="Medicine name"
								/>
							</div>
							<div class="field">
								<label for="med-strength-{i}">Strength</label>
								<StrengthAutocomplete
									brandName={med.name || ''}
									value={med.strength || ''}
									on:select={(e) => handleStrengthSelect(i, e)}
									placeholder="e.g., 500mg"
								/>
							</div>
						</div>
						<!-- Row 2: Dosage, Frequency, Duration -->
						<div class="medication-row row-3">
							<div class="field">
								<label for="med-dosage-{i}">Dosage</label>
								<input
									id="med-dosage-{i}"
									type="text"
									bind:value={med.dosage}
									placeholder="e.g., 1+0+1"
								/>
							</div>
							<div class="field">
								<label for="med-frequency-{i}">Frequency</label>
								<input
									id="med-frequency-{i}"
									type="text"
									bind:value={med.frequency}
									placeholder="e.g., daily"
								/>
							</div>
							<div class="field">
								<label for="med-duration-{i}">Duration</label>
								<input
									id="med-duration-{i}"
									type="text"
									bind:value={med.duration}
									placeholder="e.g., 5 days"
								/>
							</div>
						</div>
						<!-- Row 3: Route, Quantity -->
						<div class="medication-row row-2">
							<div class="field">
								<label for="med-route-{i}">Route</label>
								<input
									id="med-route-{i}"
									type="text"
									bind:value={med.route}
									placeholder="e.g., PO, IV"
								/>
							</div>
							<div class="field">
								<label for="med-quantity-{i}">Quantity</label>
								<input
									id="med-quantity-{i}"
									type="text"
									bind:value={med.quantity}
									placeholder="Total qty"
								/>
							</div>
						</div>
						<!-- Row 4: Instructions (full width) -->
						<div class="field">
							<label for="med-instructions-{i}">Instructions</label>
							<input
								id="med-instructions-{i}"
								type="text"
								bind:value={med.instructions}
								placeholder="Special instructions"
							/>
						</div>
					</div>
					</div>
				{/each}
			</div>
		{/if}
	</section>

	<div class="actions">
		<button type="button" class="btn btn-primary" on:click={handleSave} disabled={saving}>
			{#if saving}
				Saving...
			{:else}
				Save as Ground Truth
			{/if}
		</button>
	</div>
</div>

<style>
	.editor {
		background: var(--bg-panel);
		border-radius: var(--radius-xl);
		border: 1px solid var(--border-glass);
		overflow: hidden;
		backdrop-filter: blur(24px);
	}

	.section {
		padding: 1.5rem;
		border-bottom: 1px solid var(--border-subtle);
	}

	.section:last-of-type {
		border-bottom: none;
	}

	.section h3 {
		margin: 0 0 1rem;
		font-size: 1rem;
		color: var(--text-primary);
	}

	.section-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}

	.section-header h3 {
		margin: 0;
	}

	.fields-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
		gap: 1rem;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.field.full-width {
		grid-column: 1 / -1;
	}

	.field label {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-muted);
	}

	.field input,
	.field select {
		padding: 0.5rem 0.75rem;
		background: var(--bg-input);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-sm);
		font-size: 0.95rem;
		color: var(--text-primary);
		transition: all 0.3s ease;
	}

	.field input::placeholder {
		color: var(--text-dimmed);
	}

	.field input:focus,
	.field select:focus {
		outline: none;
		border-color: var(--primary-glow);
		box-shadow: 0 0 10px rgba(74, 222, 128, 0.2);
		background: var(--bg-input-focus);
	}

	.field select option {
		background: var(--bg-page);
		color: var(--text-primary);
	}

	.empty-message {
		text-align: center;
		color: var(--text-muted);
		padding: 2rem;
		background: rgba(0, 0, 0, 0.2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
	}

	.medications-list {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.medication-card {
		background: rgba(0, 0, 0, 0.2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
		padding: 1rem;
		transition: all 0.3s ease;
	}

	.medication-card:hover {
		border-color: var(--border-hover);
	}

	.medication-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}

	.medication-number {
		font-weight: 700;
		color: var(--primary-glow);
	}

	.medication-fields {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.medication-row {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.75rem;
	}

	@media (min-width: 768px) {
		.medication-row {
			grid-template-columns: repeat(3, 1fr);
		}
	}

	@media (min-width: 1024px) {
		.medication-row.row-3 {
			grid-template-columns: repeat(3, 1fr);
		}
		.medication-row.row-2 {
			grid-template-columns: repeat(2, 1fr);
		}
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

	.btn-add {
		background: rgba(74, 222, 128, 0.1);
		color: var(--primary-glow);
		border: 1px solid rgba(74, 222, 128, 0.2);
	}

	.btn-add:hover {
		background: rgba(74, 222, 128, 0.2);
		border-color: var(--primary-glow);
	}

	.btn-remove {
		background: none;
		border: none;
		color: var(--error-text);
		cursor: pointer;
		font-size: 0.85rem;
		padding: 0.25rem 0.5rem;
		font-weight: 600;
		transition: all 0.3s ease;
	}

	.btn-remove:hover {
		text-decoration: underline;
		color: #f87171;
	}

	.btn-primary {
		background: linear-gradient(135deg, var(--primary-glow) 0%, var(--primary-vibrant) 100%);
		color: #0a0f0d;
		box-shadow: var(--shadow-glow);
	}

	.btn-primary:hover:not(:disabled) {
		transform: translateY(-2px);
		box-shadow: var(--shadow-glow-hover);
	}

	.btn-primary:disabled {
		opacity: 0.6;
		cursor: not-allowed;
		transform: none;
	}

	.actions {
		padding: 1.5rem;
		background: rgba(0, 0, 0, 0.2);
		border-top: 1px solid var(--border-subtle);
		display: flex;
		justify-content: flex-end;
	}
</style>
