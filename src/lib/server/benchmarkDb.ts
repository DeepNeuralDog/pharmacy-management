/**
 * Database operations for the benchmarking system.
 */

import { sql, getDb } from './d1';
import { storeImage, loadImage, deleteImageIfUnused } from './image-storage';
import { MAX_COMPRESSED_IMAGE_BYTES } from '../upload-limits';
import { calculateBenchmarkLoss, type BenchmarkWeights, type BenchmarkLossResult } from './loss';
import type { ModelResult } from './benchmark';


// ============================================================================
// BENCHMARK CRUD
// ============================================================================

export interface Benchmark {
	id: number;
	imageUrl: string | null;
	thumbnailUrl: string | null;
	mimeType: string;
	originalResolution: string;
	storedResolution: string;
	groundTruth: Record<string, unknown> | null;
	drivingModelResponse: Record<string, unknown> | null;
	status: 'pending' | 'processing' | 'completed' | 'graded';
	createdAt: Date;
	updatedAt: Date;
}

export interface BenchmarkResult {
	id: number;
	benchmarkId: number;
	model: string;
	response: Record<string, unknown> | null;
	errorMessage: string | null;
	inputTokens: number | null;
	outputTokens: number | null;
	latencyMs: number;
	lossTotal: number | null;
	lossPatient: number | null;
	lossPrescriber: number | null;
	lossPrescriptionDate: number | null;
	lossDiagnosis: number | null;
	lossMedications: number | null;
	lossPatientName: number | null;
	lossPatientAge: number | null;
	lossPatientSex: number | null;
	lossPatientIdentifier: number | null;
	lossMedName: number | null;
	lossMedStrength: number | null;
	lossMedDosage: number | null;
	lossMedFrequency: number | null;
	lossMedDuration: number | null;
	createdAt: Date;
}

/**
 * Create a new benchmark record with images stored in D1
 */
export async function createBenchmark(
	data: {
		imageData: Uint8Array;
		thumbnailData: Uint8Array;
		mimeType: string;
		originalResolution: string;
		storedResolution: string;
	},
	platform?: App.Platform
): Promise<number> {
	if (data.imageData.length > MAX_COMPRESSED_IMAGE_BYTES || data.thumbnailData.length > MAX_COMPRESSED_IMAGE_BYTES) {
		throw new Error('Benchmark image exceeds the D1 image size limit.');
	}
	const imageKey = await storeImage(getDb(), data.imageData, 'benchmarks');
	const thumbnailKey = await storeImage(getDb(), data.thumbnailData, 'thumbnails');

	const result = await sql`
		INSERT INTO benchmarks (
			image_url, thumbnail_url, mime_type, 
			original_resolution, stored_resolution, status
		)
		VALUES (
			${imageKey}, ${thumbnailKey}, ${data.mimeType},
			${data.originalResolution}, ${data.storedResolution}, 'pending'
		)
		RETURNING id
	`;
	return result[0].id;
}

/**
 * Update benchmark status
 */
export async function updateBenchmarkStatus(
	id: number,
	status: 'pending' | 'processing' | 'completed' | 'graded'
): Promise<void> {
	await sql`
		UPDATE benchmarks 
		SET status = ${status}, updated_at = NOW()
		WHERE id = ${id}
	`;
}

/**
 * Save driving model response
 */
export async function saveDrivingModelResponse(
	benchmarkId: number,
	response: Record<string, unknown> | null
): Promise<void> {
	await sql`
		UPDATE benchmarks 
		SET driving_model_response = ${JSON.stringify(response)}, updated_at = NOW()
		WHERE id = ${benchmarkId}
	`;
}

/**
 * Save benchmark results for all models
 */
export async function saveBenchmarkResults(
	benchmarkId: number,
	results: ModelResult[]
): Promise<void> {
	for (const result of results) {
		await sql`
			INSERT INTO benchmark_results (
				benchmark_id, model, response, error_message,
				input_tokens, output_tokens, latency_ms
			)
			VALUES (
				${benchmarkId}, ${result.model}, 
				${result.response ? JSON.stringify(result.response) : null},
				${result.error}, ${result.inputTokens}, ${result.outputTokens},
				${result.latencyMs}
			)
			ON CONFLICT (benchmark_id, model) DO UPDATE SET
				response = EXCLUDED.response,
				error_message = EXCLUDED.error_message,
				input_tokens = EXCLUDED.input_tokens,
				output_tokens = EXCLUDED.output_tokens,
				latency_ms = EXCLUDED.latency_ms
		`;
	}
}

/**
 * Save ground truth and calculate losses for all results
 */
export async function saveGroundTruthAndCalculateLosses(
	benchmarkId: number,
	groundTruth: Record<string, unknown>,
	weights: BenchmarkWeights
): Promise<void> {
	// Save ground truth
	await sql`
		UPDATE benchmarks 
		SET ground_truth = ${JSON.stringify(groundTruth)}, 
			status = 'graded',
			updated_at = NOW()
		WHERE id = ${benchmarkId}
	`;

	// Get all results for this benchmark
	const results = await sql`
		SELECT id, model, response FROM benchmark_results
		WHERE benchmark_id = ${benchmarkId} AND response IS NOT NULL
	`;

	// Calculate and save losses for each result
	for (const result of results) {
		const response = result.response as Record<string, unknown>;
		const loss = calculateBenchmarkLoss(response, groundTruth, weights);

		await sql`
			UPDATE benchmark_results SET
				loss_total = ${loss.total},
				loss_patient = ${loss.patient},
				loss_prescriber = ${loss.prescriber},
				loss_prescription_date = ${loss.prescriptionDate},
				loss_diagnosis = ${loss.diagnosis},
				loss_medications = ${loss.medications},
				loss_patient_name = ${loss.patientName},
				loss_patient_age = ${loss.patientAge},
				loss_patient_sex = ${loss.patientSex},
				loss_patient_identifier = ${loss.patientIdentifier},
				loss_med_name = ${loss.medName},
				loss_med_strength = ${loss.medStrength},
				loss_med_dosage = ${loss.medDosage},
				loss_med_frequency = ${loss.medFrequency},
				loss_med_duration = ${loss.medDuration}
			WHERE id = ${result.id}
		`;
	}
}

/**
 * Get a benchmark by ID with all results
 */
export async function getBenchmarkById(id: number): Promise<{
	benchmark: Benchmark;
	results: BenchmarkResult[];
} | null> {
	const benchmarks = await sql`
		SELECT 
			id, image_url as "imageUrl", thumbnail_url as "thumbnailUrl",
			mime_type as "mimeType", original_resolution as "originalResolution",
			stored_resolution as "storedResolution", ground_truth as "groundTruth",
			driving_model_response as "drivingModelResponse", status,
			created_at as "createdAt", updated_at as "updatedAt"
		FROM benchmarks WHERE id = ${id}
	`;

	if (benchmarks.length === 0) return null;

	const results = await sql`
		SELECT 
			id, benchmark_id as "benchmarkId", model, response, 
			error_message as "errorMessage", input_tokens as "inputTokens",
			output_tokens as "outputTokens", latency_ms as "latencyMs",
			loss_total as "lossTotal", loss_patient as "lossPatient",
			loss_prescriber as "lossPrescriber", 
			loss_prescription_date as "lossPrescriptionDate",
			loss_diagnosis as "lossDiagnosis", loss_medications as "lossMedications",
			loss_patient_name as "lossPatientName", loss_patient_age as "lossPatientAge",
			loss_patient_sex as "lossPatientSex", 
			loss_patient_identifier as "lossPatientIdentifier",
			loss_med_name as "lossMedName", loss_med_strength as "lossMedStrength",
			loss_med_dosage as "lossMedDosage", loss_med_frequency as "lossMedFrequency",
			loss_med_duration as "lossMedDuration", created_at as "createdAt"
		FROM benchmark_results 
		WHERE benchmark_id = ${id}
		ORDER BY model
	`;

	return {
		benchmark: benchmarks[0] as Benchmark,
		results: results as BenchmarkResult[]
	};
}

/**
 * List recent benchmarks (for the main list view)
 */
export async function listBenchmarks(limit: number = 50): Promise<
	Array<{
		id: number;
		thumbnailUrl: string | null;
		mimeType: string;
		status: string;
		groundTruthSummary: {
			patientName: string | null;
			medCount: number;
			prescriptionDate: string | null;
		} | null;
		avgLatencyMs: number | null;
		throughput: number | null;
		createdAt: Date;
	}>
> {
	const results = await sql`
		SELECT 
			b.id,
			b.thumbnail_url as "thumbnailUrl",
			b.mime_type as "mimeType",
			b.status,
			json_extract(b.ground_truth, '$.patient.name') as "patientName",
			COALESCE(json_array_length(b.ground_truth, '$.medications'), 0) as "medCount",
			json_extract(b.ground_truth, '$.prescriptionDate') as "prescriptionDate",
			AVG(r.latency_ms) as "avgLatencyMs",
			b.created_at as "createdAt"
		FROM benchmarks b
		LEFT JOIN benchmark_results r ON r.benchmark_id = b.id
		GROUP BY b.id
		ORDER BY b.created_at DESC
		LIMIT ${limit}
	`;

	return results.map((row: any) => ({
		id: row.id,
		thumbnailUrl: row.thumbnailUrl,
		mimeType: row.mimeType,
		status: row.status,
		groundTruthSummary:
			row.status === 'graded'
				? {
						patientName: row.patientName,
						medCount: row.medCount ?? 0,
						prescriptionDate: row.prescriptionDate
					}
				: null,
		avgLatencyMs: row.avgLatencyMs ? parseFloat(row.avgLatencyMs) : null,
		throughput: row.avgLatencyMs ? 1000 / parseFloat(row.avgLatencyMs) : null,
		createdAt: row.createdAt
	}));
}

// ============================================================================
// WEIGHT PRESETS
// ============================================================================

export interface WeightPreset {
	id: number;
	name: string;
	isActive: boolean;
	weights: BenchmarkWeights;
	createdAt: Date;
	updatedAt: Date;
}

/**
 * Get all weight presets
 */
export async function getAllWeightPresets(): Promise<WeightPreset[]> {
	const results = await sql`
		SELECT 
			id, name, is_active as "isActive",
			weight_patient as "weightPatient",
			weight_prescriber as "weightPrescriber",
			weight_prescription_date as "weightPrescriptionDate",
			weight_diagnosis as "weightDiagnosis",
			weight_medications as "weightMedications",
			weight_patient_name as "weightPatientName",
			weight_patient_age as "weightPatientAge",
			weight_patient_sex as "weightPatientSex",
			weight_patient_identifier as "weightPatientIdentifier",
			weight_med_name as "weightMedName",
			weight_med_strength as "weightMedStrength",
			weight_med_dosage as "weightMedDosage",
			weight_med_frequency as "weightMedFrequency",
			weight_med_duration as "weightMedDuration",
			created_at as "createdAt", updated_at as "updatedAt"
		FROM benchmark_weight_presets
		ORDER BY name
	`;

	return results.map((row: any) => ({
		id: row.id,
		name: row.name,
		isActive: row.isActive,
		weights: {
			patient: row.weightPatient,
			prescriber: row.weightPrescriber,
			prescriptionDate: row.weightPrescriptionDate,
			diagnosis: row.weightDiagnosis,
			medications: row.weightMedications,
			patientName: row.weightPatientName,
			patientAge: row.weightPatientAge,
			patientSex: row.weightPatientSex,
			patientIdentifier: row.weightPatientIdentifier,
			medName: row.weightMedName,
			medStrength: row.weightMedStrength,
			medDosage: row.weightMedDosage,
			medFrequency: row.weightMedFrequency,
			medDuration: row.weightMedDuration
		},
		createdAt: row.createdAt,
		updatedAt: row.updatedAt
	}));
}

/**
 * Get active weight preset
 */
export async function getActiveWeightPreset(): Promise<WeightPreset | null> {
	const presets = await getAllWeightPresets();
	return presets.find((p) => p.isActive) ?? presets[0] ?? null;
}

/**
 * Create a new weight preset
 */
export async function createWeightPreset(
	name: string,
	weights: BenchmarkWeights,
	isActive: boolean = false
): Promise<number> {
	const result = await sql`
		INSERT INTO benchmark_weight_presets (
			name, is_active,
			weight_patient, weight_prescriber, weight_prescription_date,
			weight_diagnosis, weight_medications,
			weight_patient_name, weight_patient_age, weight_patient_sex, weight_patient_identifier,
			weight_med_name, weight_med_strength, weight_med_dosage, weight_med_frequency, weight_med_duration
		)
		VALUES (
			${name}, ${isActive},
			${weights.patient}, ${weights.prescriber}, ${weights.prescriptionDate},
			${weights.diagnosis}, ${weights.medications},
			${weights.patientName}, ${weights.patientAge}, ${weights.patientSex}, ${weights.patientIdentifier},
			${weights.medName}, ${weights.medStrength}, ${weights.medDosage}, ${weights.medFrequency}, ${weights.medDuration}
		)
		RETURNING id
	`;
	return result[0].id;
}

/**
 * Update a weight preset
 */
export async function updateWeightPreset(
	id: number,
	name: string,
	weights: BenchmarkWeights,
	isActive: boolean
): Promise<void> {
	await sql`
		UPDATE benchmark_weight_presets SET
			name = ${name}, is_active = ${isActive},
			weight_patient = ${weights.patient},
			weight_prescriber = ${weights.prescriber},
			weight_prescription_date = ${weights.prescriptionDate},
			weight_diagnosis = ${weights.diagnosis},
			weight_medications = ${weights.medications},
			weight_patient_name = ${weights.patientName},
			weight_patient_age = ${weights.patientAge},
			weight_patient_sex = ${weights.patientSex},
			weight_patient_identifier = ${weights.patientIdentifier},
			weight_med_name = ${weights.medName},
			weight_med_strength = ${weights.medStrength},
			weight_med_dosage = ${weights.medDosage},
			weight_med_frequency = ${weights.medFrequency},
			weight_med_duration = ${weights.medDuration},
			updated_at = NOW()
		WHERE id = ${id}
	`;
}

/**
 * Delete a weight preset
 */
export async function deleteWeightPreset(id: number): Promise<void> {
	await sql`DELETE FROM benchmark_weight_presets WHERE id = ${id}`;
}

/**
 * Set active weight preset
 */
export async function setActiveWeightPreset(id: number): Promise<void> {
	await sql`UPDATE benchmark_weight_presets SET is_active = TRUE WHERE id = ${id}`;
}

// ============================================================================
// ANALYTICS QUERIES
// ============================================================================

export interface ModelAnalytics {
	model: string;
	sampleCount: number;
	avgTotalLoss: number;
	avgPatientLoss: number;
	avgPrescriberLoss: number;
	avgDateLoss: number;
	avgDiagnosisLoss: number;
	avgMedicationsLoss: number;
	avgLatencyMs: number;
	medianLatencyMs: number;
	varianceTotal: number;
}

/**
 * Get aggregated model analytics
 */
export async function getModelAnalytics(): Promise<ModelAnalytics[]> {
	const results = await sql`
		WITH ranked AS (
			SELECT model, latency_ms,
				ROW_NUMBER() OVER (PARTITION BY model ORDER BY latency_ms) AS rn,
				COUNT(*) OVER (PARTITION BY model) AS n
			FROM benchmark_results
			WHERE benchmark_id IN (SELECT id FROM benchmarks WHERE status = 'graded') AND loss_total IS NOT NULL
		), medians AS (
			SELECT model, AVG(latency_ms) AS median FROM ranked
			WHERE rn IN ((n + 1) / 2, (n + 2) / 2) GROUP BY model
		)
		SELECT 
			model,
			COUNT(*)::int as "sampleCount",
			AVG(loss_total) as "avgTotalLoss",
			AVG(loss_patient) as "avgPatientLoss",
			AVG(loss_prescriber) as "avgPrescriberLoss",
			AVG(loss_prescription_date) as "avgDateLoss",
			AVG(loss_diagnosis) as "avgDiagnosisLoss",
			AVG(loss_medications) as "avgMedicationsLoss",
			AVG(latency_ms) as "avgLatencyMs",
			(SELECT median FROM medians WHERE medians.model = benchmark_results.model) as "medianLatencyMs",
			CASE WHEN COUNT(loss_total) > 1 THEN
				MAX(0, SUM(loss_total * loss_total) - SUM(loss_total) * SUM(loss_total) / COUNT(loss_total)) / (COUNT(loss_total) - 1)
				ELSE 0 END as "varianceTotal"
		FROM benchmark_results
		WHERE benchmark_id IN (SELECT id FROM benchmarks WHERE status = 'graded')
		  AND loss_total IS NOT NULL
		GROUP BY model
		ORDER BY "avgTotalLoss" ASC
	`;

	return results.map((row: any) => ({
		model: row.model,
		sampleCount: row.sampleCount,
		avgTotalLoss: parseFloat(row.avgTotalLoss) || 0,
		avgPatientLoss: parseFloat(row.avgPatientLoss) || 0,
		avgPrescriberLoss: parseFloat(row.avgPrescriberLoss) || 0,
		avgDateLoss: parseFloat(row.avgDateLoss) || 0,
		avgDiagnosisLoss: parseFloat(row.avgDiagnosisLoss) || 0,
		avgMedicationsLoss: parseFloat(row.avgMedicationsLoss) || 0,
		avgLatencyMs: parseFloat(row.avgLatencyMs) || 0,
		medianLatencyMs: parseFloat(row.medianLatencyMs) || 0,
		varianceTotal: parseFloat(row.varianceTotal) || 0
	}));
}

export interface FieldVariance {
	field: string;
	variance: number;
}

/**
 * Get field variance analysis
 */
export async function getFieldVarianceAnalysis(): Promise<FieldVariance[]> {
	const results = await sql`
		SELECT 'patient' as field, CASE WHEN COUNT(loss_patient) > 1 THEN MAX(0, SUM(loss_patient * loss_patient) - SUM(loss_patient) * SUM(loss_patient) / COUNT(loss_patient)) / (COUNT(loss_patient) - 1) ELSE 0 END as variance
		FROM benchmark_results WHERE loss_patient IS NOT NULL
		UNION ALL 
		SELECT 'prescriber', CASE WHEN COUNT(loss_prescriber) > 1 THEN MAX(0, SUM(loss_prescriber * loss_prescriber) - SUM(loss_prescriber) * SUM(loss_prescriber) / COUNT(loss_prescriber)) / (COUNT(loss_prescriber) - 1) ELSE 0 END
		FROM benchmark_results WHERE loss_prescriber IS NOT NULL
		UNION ALL 
		SELECT 'prescriptionDate', CASE WHEN COUNT(loss_prescription_date) > 1 THEN MAX(0, SUM(loss_prescription_date * loss_prescription_date) - SUM(loss_prescription_date) * SUM(loss_prescription_date) / COUNT(loss_prescription_date)) / (COUNT(loss_prescription_date) - 1) ELSE 0 END
		FROM benchmark_results WHERE loss_prescription_date IS NOT NULL
		UNION ALL 
		SELECT 'diagnosis', CASE WHEN COUNT(loss_diagnosis) > 1 THEN MAX(0, SUM(loss_diagnosis * loss_diagnosis) - SUM(loss_diagnosis) * SUM(loss_diagnosis) / COUNT(loss_diagnosis)) / (COUNT(loss_diagnosis) - 1) ELSE 0 END
		FROM benchmark_results WHERE loss_diagnosis IS NOT NULL
		UNION ALL 
		SELECT 'medications', CASE WHEN COUNT(loss_medications) > 1 THEN MAX(0, SUM(loss_medications * loss_medications) - SUM(loss_medications) * SUM(loss_medications) / COUNT(loss_medications)) / (COUNT(loss_medications) - 1) ELSE 0 END
		FROM benchmark_results WHERE loss_medications IS NOT NULL
		ORDER BY variance DESC
	`;

	return results.map((row: any) => ({
		field: row.field,
		variance: parseFloat(row.variance) || 0
	}));
}

export interface BestModelPerField {
	field: string;
	model: string;
	avgLoss: number;
}

/**
 * Get best model for each field
 */
export async function getBestModelPerField(): Promise<BestModelPerField[]> {
	const results = await sql`
		WITH field_avgs AS (
			SELECT model, 'patient' as field, AVG(loss_patient) as avg_loss 
			FROM benchmark_results WHERE loss_patient IS NOT NULL GROUP BY model
			UNION ALL 
			SELECT model, 'prescriber', AVG(loss_prescriber) 
			FROM benchmark_results WHERE loss_prescriber IS NOT NULL GROUP BY model
			UNION ALL 
			SELECT model, 'prescriptionDate', AVG(loss_prescription_date) 
			FROM benchmark_results WHERE loss_prescription_date IS NOT NULL GROUP BY model
			UNION ALL 
			SELECT model, 'diagnosis', AVG(loss_diagnosis) 
			FROM benchmark_results WHERE loss_diagnosis IS NOT NULL GROUP BY model
			UNION ALL 
			SELECT model, 'medications', AVG(loss_medications) 
			FROM benchmark_results WHERE loss_medications IS NOT NULL GROUP BY model
		)
		SELECT field, model, avg_loss as "avgLoss"
		FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY field ORDER BY avg_loss, model) AS rank
			FROM field_avgs)
		WHERE rank = 1
		ORDER BY field
	`;

	return results.map((row: any) => ({
		field: row.field,
		model: row.model,
		avgLoss: parseFloat(row.avgLoss) || 0
	}));
}

/**
 * Get all benchmark results for analysis (with sub-field losses)
 */
export async function getAllBenchmarkResultsForAnalysis(): Promise<
	Array<{
		benchmarkId: number;
		model: string;
		losses: {
			total: number;
			patient: number;
			prescriber: number;
			prescriptionDate: number;
			diagnosis: number;
			medications: number;
			patientName: number;
			patientAge: number;
			patientSex: number;
			patientIdentifier: number;
			medName: number;
			medStrength: number;
			medDosage: number;
			medFrequency: number;
			medDuration: number;
		};
		latencyMs: number;
	}>
> {
	const results = await sql`
		SELECT 
			benchmark_id as "benchmarkId", model, latency_ms as "latencyMs",
			loss_total, loss_patient, loss_prescriber, loss_prescription_date,
			loss_diagnosis, loss_medications, loss_patient_name, loss_patient_age,
			loss_patient_sex, loss_patient_identifier, loss_med_name, loss_med_strength,
			loss_med_dosage, loss_med_frequency, loss_med_duration
		FROM benchmark_results
		WHERE benchmark_id IN (SELECT id FROM benchmarks WHERE status = 'graded')
		  AND loss_total IS NOT NULL
		ORDER BY benchmark_id, model
	`;

	return results.map((row: any) => ({
		benchmarkId: row.benchmarkId,
		model: row.model,
		losses: {
			total: parseFloat(row.loss_total) || 0,
			patient: parseFloat(row.loss_patient) || 0,
			prescriber: parseFloat(row.loss_prescriber) || 0,
			prescriptionDate: parseFloat(row.loss_prescription_date) || 0,
			diagnosis: parseFloat(row.loss_diagnosis) || 0,
			medications: parseFloat(row.loss_medications) || 0,
			patientName: parseFloat(row.loss_patient_name) || 0,
			patientAge: parseFloat(row.loss_patient_age) || 0,
			patientSex: parseFloat(row.loss_patient_sex) || 0,
			patientIdentifier: parseFloat(row.loss_patient_identifier) || 0,
			medName: parseFloat(row.loss_med_name) || 0,
			medStrength: parseFloat(row.loss_med_strength) || 0,
			medDosage: parseFloat(row.loss_med_dosage) || 0,
			medFrequency: parseFloat(row.loss_med_frequency) || 0,
			medDuration: parseFloat(row.loss_med_duration) || 0
		},
		latencyMs: row.latencyMs
	}));
}

/**
 * Get benchmark image data from D1 storage
 */
export async function getBenchmarkImageSource(
	id: number,
	isThumbnail: boolean,
	platform?: App.Platform
): Promise<{ data: Uint8Array; mimeType: string } | null> {
	const rows = await sql`
		SELECT image_url, thumbnail_url, mime_type
		FROM benchmarks
		WHERE id = ${id}
	`;

	if (rows.length === 0) return null;

	const row = rows[0];
	const storageKey = isThumbnail ? row.thumbnail_url : row.image_url;

	if (!storageKey) throw new Error('Benchmark image is missing.');
	const data = await loadImage(getDb(), String(storageKey));
	return { data, mimeType: String(row.mime_type) };
}

/**
 * Delete a benchmark and its associated data.
 * - Deletes finetuning_corrections (cascaded by FK on benchmark_id)
 * - Deletes benchmark_results (cascaded by FK)
 * - Deletes stored images (image and thumbnail)
 * - Deletes the benchmark record itself
 */
export async function deleteBenchmark(benchmarkId: number): Promise<void> {
	// First get the benchmark to find image URLs for image cleanup
	const benchmark = await sql`
		SELECT image_url, thumbnail_url FROM benchmarks WHERE id = ${benchmarkId}
	`;

	if (benchmark.length === 0) {
		throw new Error('Benchmark not found');
	}

	const { image_url, thumbnail_url } = benchmark[0];


	// Delete benchmark - cascade will delete:
	// - benchmark_results (via FK)
	// - finetuning_corrections with benchmark_id (via FK)
	await sql`DELETE FROM benchmarks WHERE id = ${benchmarkId}`;
	for (const key of [image_url, thumbnail_url]) {
		if (key) await deleteImageIfUnused(getDb(), String(key));
	}
}

/**
 * Save finetuning correction from benchmark ground truth.
 * Uses benchmark_id (not prescription_id) since benchmarks are separate from prescriptions.
 * Now stores image_url reference instead of copying image data.
 */
export async function saveFinetuningCorrectionFromBenchmark(
	benchmarkId: number,
	groundTruth: Record<string, unknown>,
	editorKey?: string
): Promise<void> {
	// Get the benchmark image URL
	const benchmark = await sql`
		SELECT image_url, mime_type FROM benchmarks WHERE id = ${benchmarkId}
	`;

	if (benchmark.length === 0) return;

	// Store reference to the stored image instead of copying data
	// Uses benchmark_id column (not prescription_id) for benchmark-sourced corrections
	await sql`
		INSERT INTO finetuning_corrections (
			benchmark_id, corrected_data, image_url, image_mime_type, editor_key
		)
		VALUES (
			${benchmarkId}, 
			${JSON.stringify(groundTruth)}, 
			${benchmark[0].image_url},
			${benchmark[0].mime_type},
			${editorKey ?? null}
		)
	`;
}
