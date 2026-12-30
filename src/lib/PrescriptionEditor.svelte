<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import MedicineAutocomplete from './MedicineAutocomplete.svelte';
	import StrengthAutocomplete from './StrengthAutocomplete.svelte';

	export let extractedData: Record<string, unknown>;
	export let isEditing = false;

	const dispatch = createEventDispatcher<{
		save: { data: Record<string, unknown> };
		cancel: void;
	}>();

	// Deep clone the data for editing
	let editData: Record<string, unknown> = {};
	$: if (extractedData) {
		editData = JSON.parse(JSON.stringify(extractedData));
	}

	// Type definitions for the prescription data
	type Patient = {
		name: string | null;
		age: string | null;
		sex: string | null;
		identifier: string | null;
	};

	type Medication = {
		name: string | null;
		strength: string | null;
		dosage: string | null;
		frequency: string | null;
		duration: string | null;
		route: string | null;
		quantity: string | null;
		instructions: string | null;
		confidence: number | null;
	};

	// Track selected brand names for strength autocomplete
	let selectedBrands: (string | null)[] = [];

	// Reactive getters for typed access
	$: patient = (editData.patient as Patient | null) ?? { name: null, age: null, sex: null, identifier: null };
	$: medications = (editData.medications as Medication[]) ?? [];
	$: instructions = (editData.instructions as string[]) ?? [];
	$: otherFindings = (editData.otherFindings as string[]) ?? [];
	$: uncertainFields = (editData.uncertainFields as string[]) ?? [];

	// Initialize selectedBrands array to match medications length
	$: {
		while (selectedBrands.length < medications.length) {
			selectedBrands.push(medications[selectedBrands.length]?.name ?? null);
		}
		if (selectedBrands.length > medications.length) {
			selectedBrands = selectedBrands.slice(0, medications.length);
		}
	}

	function updatePatient(field: keyof Patient, value: string) {
		const p = editData.patient as Patient | null;
		if (!p) {
			editData.patient = { name: null, age: null, sex: null, identifier: null, [field]: value || null };
		} else {
			(editData.patient as Patient)[field] = value || null;
		}
		editData = editData; // trigger reactivity
	}

	function updateMedication(index: number, field: keyof Medication, value: string | number) {
		const meds = editData.medications as Medication[];
		if (field === 'confidence') {
			meds[index][field] = value === '' ? null : Number(value);
		} else {
			(meds[index] as any)[field] = value === '' ? null : value;
		}
		editData = editData;
	}

	function addMedication() {
		const meds = editData.medications as Medication[];
		meds.push({
			name: null,
			strength: null,
			dosage: null,
			frequency: null,
			duration: null,
			route: null,
			quantity: null,
			instructions: null,
			confidence: 1.0
		});
		editData = editData;
	}

	function removeMedication(index: number) {
		const meds = editData.medications as Medication[];
		meds.splice(index, 1);
		editData = editData;
	}

	function updateArrayField(field: 'instructions' | 'otherFindings' | 'uncertainFields', index: number, value: string) {
		const arr = editData[field] as string[];
		arr[index] = value;
		editData = editData;
	}

	function addArrayItem(field: 'instructions' | 'otherFindings' | 'uncertainFields') {
		const arr = editData[field] as string[];
		arr.push('');
		editData = editData;
	}

	function removeArrayItem(field: 'instructions' | 'otherFindings' | 'uncertainFields', index: number) {
		const arr = editData[field] as string[];
		arr.splice(index, 1);
		editData = editData;
	}

	function handleSave() {
		// Clean up empty array items before saving
		if (Array.isArray(editData.instructions)) {
			editData.instructions = (editData.instructions as string[]).filter(s => s.trim() !== '');
		}
		if (Array.isArray(editData.otherFindings)) {
			editData.otherFindings = (editData.otherFindings as string[]).filter(s => s.trim() !== '');
		}
		if (Array.isArray(editData.uncertainFields)) {
			editData.uncertainFields = (editData.uncertainFields as string[]).filter(s => s.trim() !== '');
		}
		dispatch('save', { data: editData });
	}

	function handleCancel() {
		// Reset to original data
		editData = JSON.parse(JSON.stringify(extractedData));
		dispatch('cancel');
	}

	const label = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (v) => v.toUpperCase());
	const displayValue = (item: unknown) =>
		item === null || item === undefined || item === ''
			? 'Not available'
			: typeof item === 'object'
				? JSON.stringify(item, null, 2)
				: String(item);
</script>

<div class="editor-container">
	{#if isEditing}
		<div class="editor-actions top">
			<button type="button" class="save-btn" on:click={handleSave}>Save Changes</button>
			<button type="button" class="cancel-btn" on:click={handleCancel}>Cancel</button>
		</div>

		<div class="fields editing">
			<!-- Patient Info -->
			<div class="field-group">
				<div class="group-title">Patient Information</div>
				<div class="field-row">
					<label>
						<span>Name</span>
						<input type="text" value={patient.name ?? ''} on:input={(e) => updatePatient('name', e.currentTarget.value)} />
					</label>
					<label>
						<span>Age</span>
						<input type="text" value={patient.age ?? ''} on:input={(e) => updatePatient('age', e.currentTarget.value)} />
					</label>
					<label>
						<span>Sex</span>
						<input type="text" value={patient.sex ?? ''} on:input={(e) => updatePatient('sex', e.currentTarget.value)} />
					</label>
					<label>
						<span>Identifier</span>
						<input type="text" value={patient.identifier ?? ''} on:input={(e) => updatePatient('identifier', e.currentTarget.value)} />
					</label>
				</div>
			</div>

			<!-- Basic Fields -->
			<div class="field">
				<label>
					<span class="field-label">Prescription Date</span>
					<input type="text" value={editData.prescriptionDate ?? ''} on:input={(e) => { editData.prescriptionDate = e.currentTarget.value || null; editData = editData; }} />
				</label>
			</div>

			<div class="field">
				<label>
					<span class="field-label">Prescriber</span>
					<input type="text" value={editData.prescriber ?? ''} on:input={(e) => { editData.prescriber = e.currentTarget.value || null; editData = editData; }} />
				</label>
			</div>

			<div class="field">
				<label>
					<span class="field-label">Diagnosis</span>
					<textarea rows="2" on:input={(e) => { editData.diagnosis = e.currentTarget.value || null; editData = editData; }}>{editData.diagnosis ?? ''}</textarea>
				</label>
			</div>

			<!-- Medications -->
			<div class="field-group medications">
				<div class="group-header">
					<div class="group-title">Medications ({medications.length})</div>
					<button type="button" class="add-btn" on:click={addMedication}>+ Add Medication</button>
				</div>

				{#each medications as med, i}
					<div class="medication-card">
						<div class="medication-header">
							<span class="med-number">#{i + 1}</span>
							<button type="button" class="remove-btn" on:click={() => removeMedication(i)}>Remove</button>
						</div>
						<div class="medication-grid">
							<label>
								<span>Name</span>
								<MedicineAutocomplete
									value={med.name}
									placeholder="Medicine name"
									on:input={(e) => updateMedication(i, 'name', e.detail.value)}
									on:select={(e) => {
										updateMedication(i, 'name', e.detail.brand_name);
										selectedBrands[i] = e.detail.brand_name;
										selectedBrands = selectedBrands;
									}}
								/>
							</label>
							<label>
								<span>Strength</span>
								<StrengthAutocomplete
									value={med.strength}
									brandName={selectedBrands[i] ?? med.name}
									placeholder="Strength"
									on:input={(e) => updateMedication(i, 'strength', e.detail.value)}
									on:select={(e) => updateMedication(i, 'strength', e.detail.strength)}
								/>
							</label>
							<label>
								<span>Dosage</span>
								<input type="text" value={med.dosage ?? ''} on:input={(e) => updateMedication(i, 'dosage', e.currentTarget.value)} />
							</label>
							<label>
								<span>Frequency</span>
								<input type="text" value={med.frequency ?? ''} on:input={(e) => updateMedication(i, 'frequency', e.currentTarget.value)} />
							</label>
							<label>
								<span>Duration</span>
								<input type="text" value={med.duration ?? ''} on:input={(e) => updateMedication(i, 'duration', e.currentTarget.value)} />
							</label>
							<label>
								<span>Route</span>
								<input type="text" value={med.route ?? ''} on:input={(e) => updateMedication(i, 'route', e.currentTarget.value)} />
							</label>
							<label>
								<span>Quantity</span>
								<input type="text" value={med.quantity ?? ''} on:input={(e) => updateMedication(i, 'quantity', e.currentTarget.value)} />
							</label>
							<label>
								<span>Confidence</span>
								<input type="number" min="0" max="1" step="0.1" value={med.confidence ?? 1} on:input={(e) => updateMedication(i, 'confidence', e.currentTarget.value)} />
							</label>
							<label class="full-width">
								<span>Instructions</span>
								<input type="text" value={med.instructions ?? ''} on:input={(e) => updateMedication(i, 'instructions', e.currentTarget.value)} />
							</label>
						</div>
					</div>
				{/each}

				{#if medications.length === 0}
					<p class="empty-note">No medications. Click "Add Medication" to add one.</p>
				{/if}
			</div>

			<!-- Instructions Array -->
			<div class="field-group">
				<div class="group-header">
					<div class="group-title">General Instructions ({instructions.length})</div>
					<button type="button" class="add-btn" on:click={() => addArrayItem('instructions')}>+ Add</button>
				</div>
				{#each instructions as item, i}
					<div class="array-item">
						<input type="text" value={item} on:input={(e) => updateArrayField('instructions', i, e.currentTarget.value)} />
						<button type="button" class="remove-btn small" on:click={() => removeArrayItem('instructions', i)}>x</button>
					</div>
				{/each}
			</div>

			<!-- Other Findings Array -->
			<div class="field-group">
				<div class="group-header">
					<div class="group-title">Other Findings ({otherFindings.length})</div>
					<button type="button" class="add-btn" on:click={() => addArrayItem('otherFindings')}>+ Add</button>
				</div>
				{#each otherFindings as item, i}
					<div class="array-item">
						<input type="text" value={item} on:input={(e) => updateArrayField('otherFindings', i, e.currentTarget.value)} />
						<button type="button" class="remove-btn small" on:click={() => removeArrayItem('otherFindings', i)}>x</button>
					</div>
				{/each}
			</div>

			<!-- Uncertain Fields Array -->
			<div class="field-group">
				<div class="group-header">
					<div class="group-title">Uncertain Fields ({uncertainFields.length})</div>
					<button type="button" class="add-btn" on:click={() => addArrayItem('uncertainFields')}>+ Add</button>
				</div>
				{#each uncertainFields as item, i}
					<div class="array-item">
						<input type="text" value={item} on:input={(e) => updateArrayField('uncertainFields', i, e.currentTarget.value)} />
						<button type="button" class="remove-btn small" on:click={() => removeArrayItem('uncertainFields', i)}>x</button>
					</div>
				{/each}
			</div>
		</div>

		<div class="editor-actions bottom">
			<button type="button" class="save-btn" on:click={handleSave}>Save Changes</button>
			<button type="button" class="cancel-btn" on:click={handleCancel}>Cancel</button>
		</div>
	{:else}
		<!-- Read-only display -->
		<div class="fields">
			{#each Object.entries(extractedData).filter(([key]) => key !== 'schemaVersion') as [key, item]}
				<div class="field">
					<div class="field-label">{label(key)}</div>
					{#if typeof item === 'object' && item !== null}<pre>{displayValue(item)}</pre>{:else}<div>{displayValue(item)}</div>{/if}
				</div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.editor-container {
		width: 100%;
	}

	.editor-actions {
		display: flex;
		gap: 10px;
		justify-content: flex-end;
		padding: 12px 0;
	}

	.editor-actions.top {
		border-bottom: 1px solid rgba(255, 255, 255, 0.08);
		margin-bottom: 16px;
	}

	.editor-actions.bottom {
		border-top: 1px solid rgba(255, 255, 255, 0.08);
		margin-top: 16px;
	}

	.save-btn {
		min-height: 36px;
		padding: 0 16px;
		border: 0;
		border-radius: 8px;
		background: linear-gradient(135deg, #4ade80 0%, #22c55e 100%);
		color: #0a0f0d;
		font-weight: 700;
		font-size: 0.85rem;
		cursor: pointer;
		box-shadow: 0 4px 15px rgba(34, 197, 94, 0.3);
		transition: all 0.3s ease;
	}

	.save-btn:hover {
		transform: translateY(-1px);
		box-shadow: 0 6px 20px rgba(34, 197, 94, 0.4);
	}

	.cancel-btn {
		min-height: 36px;
		padding: 0 16px;
		border: 1px solid rgba(255, 255, 255, 0.15);
		border-radius: 8px;
		background: rgba(255, 255, 255, 0.05);
		color: var(--text-secondary, #a1a1aa);
		font-weight: 600;
		font-size: 0.85rem;
		cursor: pointer;
		transition: all 0.3s ease;
	}

	.cancel-btn:hover {
		background: rgba(255, 255, 255, 0.1);
		border-color: rgba(255, 255, 255, 0.25);
	}

	.fields {
		display: grid;
		gap: 10px;
	}

	.fields.editing {
		gap: 16px;
	}

	.field {
		padding: 14px;
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 10px;
		background: rgba(255, 255, 255, 0.02);
	}

	.field-label {
		margin-bottom: 7px;
		color: var(--text-muted, #71717a);
		font-size: 0.72rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.field-group {
		padding: 16px;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 12px;
		background: rgba(255, 255, 255, 0.03);
	}

	.group-title {
		color: #4ade80;
		font-size: 0.85rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.group-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 12px;
	}

	.field-row {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: 12px;
		margin-top: 12px;
	}

	label {
		display: block;
	}

	label span {
		display: block;
		margin-bottom: 4px;
		color: var(--text-muted, #71717a);
		font-size: 0.75rem;
		font-weight: 600;
	}

	input, textarea {
		width: 100%;
		min-height: 36px;
		padding: 8px 10px;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 8px;
		background: rgba(255, 255, 255, 0.05);
		color: var(--text-primary, #f8faf9);
		font-size: 0.88rem;
		font-family: inherit;
		transition: all 0.3s ease;
	}

	input:focus, textarea:focus {
		outline: none;
		border-color: #4ade80;
		box-shadow: 0 0 15px rgba(74, 222, 128, 0.2);
		background: rgba(255, 255, 255, 0.08);
	}

	textarea {
		resize: vertical;
		min-height: 60px;
	}

	.medications {
		background: rgba(74, 222, 128, 0.03);
		border-color: rgba(74, 222, 128, 0.15);
	}

	.medication-card {
		margin-top: 12px;
		padding: 14px;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 10px;
		background: rgba(255, 255, 255, 0.03);
	}

	.medication-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 12px;
		padding-bottom: 8px;
		border-bottom: 1px solid rgba(255, 255, 255, 0.08);
	}

	.med-number {
		color: #4ade80;
		font-weight: 700;
		font-size: 0.9rem;
	}

	.medication-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
		gap: 10px;
	}

	.medication-grid .full-width {
		grid-column: 1 / -1;
	}

	.add-btn {
		min-height: 30px;
		padding: 0 12px;
		border: 1px solid rgba(74, 222, 128, 0.4);
		border-radius: 6px;
		background: rgba(74, 222, 128, 0.1);
		color: #4ade80;
		font-size: 0.75rem;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.3s ease;
	}

	.add-btn:hover {
		background: rgba(74, 222, 128, 0.2);
		border-color: rgba(74, 222, 128, 0.6);
	}

	.remove-btn {
		min-height: 28px;
		padding: 0 10px;
		border: 1px solid rgba(239, 68, 68, 0.3);
		border-radius: 6px;
		background: rgba(239, 68, 68, 0.1);
		color: #f87171;
		font-size: 0.72rem;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.3s ease;
	}

	.remove-btn:hover {
		background: rgba(239, 68, 68, 0.2);
		border-color: rgba(239, 68, 68, 0.5);
	}

	.remove-btn.small {
		min-height: 36px;
		padding: 0 10px;
		flex-shrink: 0;
	}

	.array-item {
		display: flex;
		gap: 8px;
		margin-top: 8px;
	}

	.array-item input {
		flex: 1;
	}

	.empty-note {
		color: var(--text-muted, #71717a);
		font-size: 0.85rem;
		font-style: italic;
		margin: 12px 0 0;
	}

	pre {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font: 0.8rem/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
		color: var(--text-secondary, #a1a1aa);
	}

	@media (max-width: 600px) {
		.field-row, .medication-grid {
			grid-template-columns: 1fr 1fr;
		}
	}
</style>
