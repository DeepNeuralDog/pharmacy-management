<script>
	/**
	 * @typedef {Object} HeatmapData
	 * @property {string} model
	 * @property {Record<string, number>} fieldLosses
	 */

	/** @type {HeatmapData[]} */
	export let data = [];

	/** @type {string[]} */
	export let fields = ['patient', 'prescriber', 'prescriptionDate', 'diagnosis', 'medications'];

	/** @type {Record<string, string>} */
	const fieldLabels = {
		patient: 'Patient',
		prescriber: 'Prescriber',
		prescriptionDate: 'Date',
		diagnosis: 'Diagnosis',
		medications: 'Medications',
		patientName: 'Patient Name',
		patientAge: 'Patient Age',
		patientSex: 'Patient Sex',
		patientIdentifier: 'Patient ID',
		medName: 'Med Name',
		medStrength: 'Med Strength',
		medDosage: 'Med Dosage',
		medFrequency: 'Med Frequency',
		medDuration: 'Med Duration'
	};

	/**
	 * Get background color for loss value - using dark theme colors
	 * @param {number} loss
	 */
	function getColor(loss) {
		if (loss === null || loss === undefined) return 'rgba(255, 255, 255, 0.03)';
		
		// Interpolate from green (0) to red (1) with dark theme colors
		if (loss < 0.1) return 'rgba(74, 222, 128, 0.3)';   // Excellent - green
		if (loss < 0.3) return 'rgba(134, 239, 172, 0.25)'; // Good - light green
		if (loss < 0.5) return 'rgba(251, 191, 36, 0.3)';   // Fair - warning yellow
		return 'rgba(248, 113, 113, 0.35)';                  // Poor - error red
	}

	/**
	 * Format loss as percentage
	 * @param {number | null | undefined} loss
	 */
	function formatLoss(loss) {
		if (loss === null || loss === undefined) return '-';
		return (loss * 100).toFixed(1) + '%';
	}

	/**
	 * Get field label
	 * @param {string} field
	 */
	function getFieldLabel(field) {
		return fieldLabels[field] || field;
	}
</script>

<div class="heatmap-container">
	<table class="heatmap">
		<thead>
			<tr>
				<th class="model-header">Model</th>
				{#each fields as field}
					<th>{getFieldLabel(field)}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each data as row}
				<tr>
					<td class="model-cell">{row.model.replace('gemini-', '')}</td>
					{#each fields as field}
						{@const loss = row.fieldLosses[field]}
						<td 
							class="loss-cell"
							style="background-color: {getColor(loss)}"
							title="{getFieldLabel(field)}: {formatLoss(loss)}"
						>
							{formatLoss(loss)}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.heatmap-container {
		overflow-x: auto;
		background: rgba(0, 0, 0, 0.2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--radius-md);
	}

	.heatmap {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.85rem;
	}

	th, td {
		padding: 0.75rem 0.5rem;
		text-align: center;
		border: 1px solid var(--border-subtle);
	}

	th {
		background: rgba(0, 0, 0, 0.3);
		font-weight: 600;
		color: var(--text-secondary);
		white-space: nowrap;
	}

	.model-header {
		text-align: left;
	}

	.model-cell {
		text-align: left;
		font-weight: 500;
		background: rgba(0, 0, 0, 0.2);
		white-space: nowrap;
		color: var(--text-primary);
	}

	.loss-cell {
		font-weight: 500;
		color: var(--text-primary);
		transition: all 0.2s ease;
	}

	.loss-cell:hover {
		transform: scale(1.05);
		z-index: 1;
		position: relative;
		box-shadow: 0 0 15px rgba(74, 222, 128, 0.2);
	}
</style>
