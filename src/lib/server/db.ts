import { sql, raw, getDb } from './d1';
import { storeImage, loadImage, deleteImageIfUnused } from './image-storage';
import { DEFAULT_MODEL, type Model } from './config';

export type PrescriptionVersion = {
	id: number;
	prescriptionId: number;
	version: number;
	model: string;
	status: string;
	extractedData: Record<string, unknown>;
	processingError: string | null;
	processingAttempts: number;
	completedAt: string | null;
	inputTokens: number | null;
	outputTokens: number | null;
	cachedInputTokens: number;
	providerCostUsd: number | null;
	generationId: string | null;
	calculatedCostUsd: number | null;
	costSource: 'provider' | 'manual' | 'unavailable';
	createdAt: string;
	updatedAt: string;
};

export type PrescriptionUpload = {
	id: number;
	filename: string;
	mimeType: string;
	fileSize: number;
	model: string;
	status: string;
	extractedData: Record<string, unknown>;
	processingError: string | null;
	processingAttempts: number;
	completedAt: string | null;
	currentVersion: number;
	currentVersionId: number;
	createdAt: string;
	updatedAt: string;
};

export const emptyExtractedData = () => ({
	schemaVersion: '0.1',
 patient: null,
 prescriptionDate: null,
	prescriber: null,
	diagnosis: null,
 medications: [],
 instructions: [],
	otherFindings: [],
 uncertainFields: [],
 reviewRequired: true
});

export type CurrencyRate = { currencyCode: string; usdRate: number; updatedAt: string };
export type AppSettings = { currencyCode: string; usdToCurrencyRate: number; defaultModel: Model };
export type CompletionNotification = {
	id: number;
	prescriptionId: number;
	versionId: number;
	filename: string;
	createdAt: string;
};

const toCurrencyRate = (row: Record<string, any>): CurrencyRate => ({
	currencyCode: String(row.currency_code).toUpperCase(),
	usdRate: Number(row.usd_rate),
	updatedAt: String(row.updated_at)
});

export async function listCurrencyRates(): Promise<CurrencyRate[]> {
	const rows = await sql`SELECT currency_code, usd_rate, updated_at FROM currency_rates ORDER BY currency_code`;
	return rows.map(toCurrencyRate);
}

export async function getAppSettings(): Promise<AppSettings> {
	const [row] = await sql`SELECT currency_code, usd_to_currency_rate, default_model FROM app_settings WHERE id = TRUE`;
	return {
		currencyCode: String(row?.currency_code ?? 'BDT').toUpperCase(),
		usdToCurrencyRate: Number(row?.usd_to_currency_rate ?? 121.5),
		defaultModel: (row?.default_model ?? DEFAULT_MODEL) as Model
	};
}

export async function updateAppSettings(input: { currencyCode: string; usdToCurrencyRate: number; defaultModel: Model }) {
	await sql`
		INSERT INTO app_settings (id, currency_code, usd_to_currency_rate, default_model, updated_at)
		VALUES (TRUE, ${input.currencyCode}, ${input.usdToCurrencyRate}, ${input.defaultModel}, NOW())
		ON CONFLICT (id) DO UPDATE SET currency_code = EXCLUDED.currency_code,
			usd_to_currency_rate = EXCLUDED.usd_to_currency_rate, default_model = EXCLUDED.default_model, updated_at = NOW()
	`;
}

export async function updateCurrencyRate(currencyCode: string, usdRate: number) {
	const [row] = await sql`
		INSERT INTO currency_rates (currency_code, usd_rate, updated_at)
		VALUES (${currencyCode}, ${usdRate}, NOW())
		ON CONFLICT (currency_code) DO UPDATE SET usd_rate = EXCLUDED.usd_rate, updated_at = NOW()
		RETURNING currency_code, usd_rate, updated_at
	`;
	await sql`
		UPDATE app_settings SET usd_to_currency_rate = ${usdRate}, updated_at = NOW()
		WHERE id = TRUE AND currency_code = ${currencyCode}
	`;
	return row ? toCurrencyRate(row) : null;
}

export async function addCurrencyRate(currencyCode: string, usdRate: number) {
	return updateCurrencyRate(currencyCode, usdRate);
}

export async function selectCurrency(currencyCode: string) {
	const [row] = await sql`SELECT usd_rate FROM currency_rates WHERE currency_code = ${currencyCode}`;
	if (!row) return false;
	await sql`
		UPDATE app_settings SET currency_code = ${currencyCode}, usd_to_currency_rate = ${row.usd_rate}, updated_at = NOW()
		WHERE id = TRUE
	`;
	return true;
}

const toUpload = (row: Record<string, any>): PrescriptionUpload => ({
	id: Number(row.id),
	filename: row.filename,
	mimeType: row.mime_type,
	fileSize: Number(row.file_size),
	model: row.model,
	status: row.status,
	extractedData: row.extracted_data,
	processingError: row.processing_error ?? null,
	processingAttempts: Number(row.processing_attempts ?? 0),
	completedAt: row.completed_at ? String(row.completed_at) : null,
	currentVersion: Number(row.current_version ?? 1),
	currentVersionId: Number(row.current_version_id),
	createdAt: String(row.created_at),
	updatedAt: String(row.updated_at)
});

const toVersion = (row: Record<string, any>): PrescriptionVersion => ({
	id: Number(row.id),
	prescriptionId: Number(row.prescription_id),
	version: Number(row.version),
	model: row.model,
	status: row.status,
	extractedData: row.extracted_data,
	processingError: row.processing_error ?? null,
	processingAttempts: Number(row.processing_attempts ?? 0),
	completedAt: row.completed_at ? String(row.completed_at) : null,
	inputTokens: row.input_tokens === null || row.input_tokens === undefined ? null : Number(row.input_tokens),
	outputTokens: row.output_tokens === null || row.output_tokens === undefined ? null : Number(row.output_tokens),
	cachedInputTokens: Number(row.cached_input_tokens ?? 0),
	providerCostUsd: row.provider_cost_usd === null || row.provider_cost_usd === undefined ? null : Number(row.provider_cost_usd),
	generationId: row.generation_id ?? null,
	calculatedCostUsd: row.calculated_cost_usd === null || row.calculated_cost_usd === undefined ? null : Number(row.calculated_cost_usd),
	costSource: row.cost_source ?? 'unavailable',
	createdAt: String(row.created_at),
	updatedAt: String(row.updated_at)
});

const uploadSelect = raw(`
	id, filename, mime_type, file_size, model, status, extracted_data,
	processing_error, processing_attempts, completed_at, current_version, created_at, updated_at,
	(SELECT id FROM prescription_versions v WHERE v.prescription_id = prescription_uploads.id
		AND v.version = prescription_uploads.current_version) AS current_version_id
`);

export async function savePrescriptionUpload(input: {
	filename: string;
	mimeType: string;
	fileSize: number;
	fileData: Uint8Array;
	model: Model;
	platform?: App.Platform;
}): Promise<PrescriptionUpload> {
	const storageKey = await storeImage(getDb(), input.fileData, 'prescriptions');

	const [row] = await sql`
		INSERT INTO prescription_uploads (
			filename, mime_type, file_size, storage_key, model, status, extracted_data,
			current_version
		)
		VALUES (
			${input.filename}, ${input.mimeType}, ${input.fileSize}, ${storageKey},
			${input.model}, 'queued', ${JSON.stringify(emptyExtractedData())}, 1
		)
		RETURNING id
	`;

	await createPrescriptionVersion(Number(row.id), input.model);
	return (await getPrescriptionUpload(Number(row.id)))!;
}

export async function getPrescriptionUpload(id: number) {
	const [row] = await sql`
		SELECT ${uploadSelect}
		FROM prescription_uploads
		WHERE id = ${id}
	`;

	return row ? toUpload(row) : null;
}

/** Delete the prescription and any images no longer referenced by corrections. */
export async function deletePrescription(id: number): Promise<void> {
	const [row] = await sql`SELECT storage_key FROM prescription_uploads WHERE id = ${id}`;
	if (!row) throw new Error('Prescription not found');
	const corrections = await sql`SELECT image_url FROM finetuning_corrections WHERE prescription_id = ${id}`;
	await sql`DELETE FROM prescription_uploads WHERE id = ${id}`;
	for (const key of new Set([row.storage_key, ...corrections.map((item) => item.image_url)])) {
		if (key) await deleteImageIfUnused(getDb(), String(key));
	}
}

export async function listPrescriptionUploads() {
	const rows = await sql`
		SELECT ${uploadSelect}
		FROM prescription_uploads
		ORDER BY created_at DESC
	`;

	return rows.map(toUpload);
}

export async function listPendingCompletionNotifications(): Promise<CompletionNotification[]> {
	const rows = await sql`
		SELECT notification.id, notification.prescription_id, notification.version_id,
			upload.filename, notification.created_at
		FROM processing_notifications notification
		JOIN prescription_uploads upload ON upload.id = notification.prescription_id
		WHERE notification.event_type = 'completed' AND notification.notified_at IS NULL
		ORDER BY notification.created_at ASC
		LIMIT 10
	`;
	return rows.map((row) => ({
		id: Number(row.id),
		prescriptionId: Number(row.prescription_id),
		versionId: Number(row.version_id),
		filename: String(row.filename),
		createdAt: String(row.created_at)
	}));
}

export async function acknowledgeCompletionNotification(id: number) {
	const [row] = await sql`
		UPDATE processing_notifications
		SET notified_at = NOW()
		WHERE id = ${id} AND event_type = 'completed' AND notified_at IS NULL
		RETURNING id
	`;
	return Boolean(row);
}

export async function getPrescriptionSource(id: number, platform?: App.Platform) {
	const [row] = await sql`
		SELECT ${uploadSelect}, storage_key
		FROM prescription_uploads
		WHERE id = ${id}
	`;

	if (!row) return null;

	if (!row.storage_key) throw new Error('No image key found for the upload.');
	const fileData = await loadImage(getDb(), String(row.storage_key));

	return {
		upload: toUpload(row),
		fileData
	};
}

export async function listPrescriptionVersions(prescriptionId: number) {
	const rows = await sql`
		SELECT prescription_versions.id, prescription_versions.prescription_id,
			prescription_versions.version, prescription_versions.model, prescription_versions.status,
			prescription_versions.extracted_data, prescription_versions.processing_error,
			prescription_versions.processing_attempts, prescription_versions.completed_at, prescription_versions.input_tokens,
			prescription_versions.output_tokens, prescription_versions.cached_input_tokens,
			prescription_versions.provider_cost_usd, prescription_versions.generation_id,
			prescription_versions.created_at, prescription_versions.updated_at,
			CASE
				WHEN prescription_versions.provider_cost_usd IS NOT NULL THEN prescription_versions.provider_cost_usd
				WHEN prescription_versions.input_tokens IS NOT NULL AND prescription_versions.output_tokens IS NOT NULL
					AND pricing.input_usd_per_million IS NOT NULL
					AND pricing.output_usd_per_million IS NOT NULL
				THEN (
					GREATEST(prescription_versions.input_tokens - prescription_versions.cached_input_tokens, 0) * pricing.input_usd_per_million
					+ prescription_versions.cached_input_tokens * COALESCE(pricing.cached_input_usd_per_million, pricing.input_usd_per_million)
					+ prescription_versions.output_tokens * pricing.output_usd_per_million
				) / 1000000.0
				ELSE NULL
			END AS calculated_cost_usd,
			CASE
				WHEN prescription_versions.provider_cost_usd IS NOT NULL THEN 'provider'
				WHEN prescription_versions.input_tokens IS NOT NULL AND prescription_versions.output_tokens IS NOT NULL
					AND pricing.input_usd_per_million IS NOT NULL
					AND pricing.output_usd_per_million IS NOT NULL THEN 'manual'
				ELSE 'unavailable'
			END AS cost_source
		FROM prescription_versions
		LEFT JOIN model_pricing pricing USING (model)
		WHERE prescription_versions.prescription_id = ${prescriptionId}
		ORDER BY version DESC
	`;

	return rows.map(toVersion);
}

export async function getPrescriptionVersion(prescriptionId: number, version: number) {
	const [row] = await sql`
		SELECT prescription_versions.id, prescription_versions.prescription_id,
			prescription_versions.version, prescription_versions.model, prescription_versions.status,
			prescription_versions.extracted_data, prescription_versions.processing_error,
			prescription_versions.processing_attempts, prescription_versions.completed_at, prescription_versions.input_tokens,
			prescription_versions.output_tokens, prescription_versions.cached_input_tokens,
			prescription_versions.provider_cost_usd, prescription_versions.generation_id,
			prescription_versions.created_at, prescription_versions.updated_at,
			CASE
				WHEN prescription_versions.provider_cost_usd IS NOT NULL THEN prescription_versions.provider_cost_usd
				WHEN prescription_versions.input_tokens IS NOT NULL AND prescription_versions.output_tokens IS NOT NULL
					AND pricing.input_usd_per_million IS NOT NULL
					AND pricing.output_usd_per_million IS NOT NULL
				THEN (
					GREATEST(prescription_versions.input_tokens - prescription_versions.cached_input_tokens, 0) * pricing.input_usd_per_million
					+ prescription_versions.cached_input_tokens * COALESCE(pricing.cached_input_usd_per_million, pricing.input_usd_per_million)
					+ prescription_versions.output_tokens * pricing.output_usd_per_million
				) / 1000000.0
				ELSE NULL
			END AS calculated_cost_usd,
			CASE
				WHEN prescription_versions.provider_cost_usd IS NOT NULL THEN 'provider'
				WHEN prescription_versions.input_tokens IS NOT NULL AND prescription_versions.output_tokens IS NOT NULL
					AND pricing.input_usd_per_million IS NOT NULL
					AND pricing.output_usd_per_million IS NOT NULL THEN 'manual'
				ELSE 'unavailable'
			END AS cost_source
		FROM prescription_versions
		LEFT JOIN model_pricing pricing USING (model)
		WHERE prescription_versions.prescription_id = ${prescriptionId}
			AND prescription_versions.version = ${version}
	`;

	return row ? toVersion(row) : null;
}

export async function createPrescriptionVersion(prescriptionId: number, model: Model) {
	// A single INSERT computes the next version atomically in SQLite.
	const [row] = await sql`
		INSERT INTO prescription_versions (prescription_id, version, model, extracted_data)
		SELECT id, (SELECT COALESCE(MAX(version), 0) + 1 FROM prescription_versions WHERE prescription_id = ${prescriptionId}),
			${model}, ${JSON.stringify(emptyExtractedData())}
		FROM prescription_uploads WHERE id = ${prescriptionId}
		RETURNING *
	`;
	if (!row) throw new Error(`Prescription ${prescriptionId} was not found.`);
	await sql`
		UPDATE prescription_uploads
		SET current_version = ${row.version}, model = ${model}, status = 'queued',
			extracted_data = ${JSON.stringify(emptyExtractedData())}, processing_error = NULL,
			processing_attempts = 0, completed_at = NULL, updated_at = NOW()
		WHERE id = ${prescriptionId} AND current_version <= ${row.version}
	`;
	return toVersion(row);
}

export async function markProcessingStarted(prescriptionId: number, versionId: number) {
	await sql`
		UPDATE prescription_versions
		SET status = 'processing', processing_error = NULL,
			processing_attempts = processing_attempts + 1, updated_at = NOW()
		WHERE id = ${versionId} AND prescription_id = ${prescriptionId}
	`;
	await sql`
		UPDATE prescription_uploads
		SET status = 'processing', processing_error = NULL,
			processing_attempts = processing_attempts + 1, updated_at = NOW()
		WHERE id = ${prescriptionId}
			AND current_version = (SELECT version FROM prescription_versions WHERE id = ${versionId})
	`;
}

export async function markProcessingQueued(prescriptionId: number, versionId: number, reason: string) {
	await sql`
		UPDATE prescription_versions
		SET status = 'queued', processing_error = ${reason}, updated_at = NOW()
		WHERE id = ${versionId} AND prescription_id = ${prescriptionId}
	`;
	await sql`
		UPDATE prescription_uploads
		SET status = 'queued', processing_error = ${reason}, updated_at = NOW()
		WHERE id = ${prescriptionId}
			AND current_version = (SELECT version FROM prescription_versions WHERE id = ${versionId})
	`;
}

export async function markProcessingFailed(prescriptionId: number, versionId: number, reason: string) {
	await sql`
		UPDATE prescription_versions
		SET status = 'failed', processing_error = ${reason}, updated_at = NOW()
		WHERE id = ${versionId} AND prescription_id = ${prescriptionId}
	`;
	await sql`
		UPDATE prescription_uploads
		SET status = 'failed', processing_error = ${reason}, updated_at = NOW()
		WHERE id = ${prescriptionId}
			AND current_version = (SELECT version FROM prescription_versions WHERE id = ${versionId})
	`;
}

export async function markProcessingCompleted(
	prescriptionId: number,
	versionId: number,
	extractedData: Record<string, unknown>,
	usage?: {
		inputTokens: number;
		outputTokens: number;
		cachedInputTokens?: number;
		providerCostUsd?: number;
		generationId?: string;
	}
) {
	const [row] = await sql`
		UPDATE prescription_versions SET status = 'completed', processing_error = NULL,
			completed_at = COALESCE(completed_at, NOW()), extracted_data = ${JSON.stringify(extractedData)},
			input_tokens = ${usage?.inputTokens ?? null}, output_tokens = ${usage?.outputTokens ?? null},
			cached_input_tokens = ${usage?.cachedInputTokens ?? 0},
			provider_cost_usd = ${usage?.providerCostUsd ?? null}, generation_id = ${usage?.generationId ?? null},
			updated_at = NOW()
		WHERE id = ${versionId} AND prescription_id = ${prescriptionId}
		RETURNING *
	`;
	if (row) {
		await sql`
			UPDATE prescription_uploads SET status = 'completed', processing_error = NULL,
				completed_at = COALESCE(completed_at, NOW()), extracted_data = ${extractedData},
				model = ${row.model}, updated_at = NOW()
			WHERE id = ${prescriptionId} AND current_version = ${row.version}
		`;
		await sql`
			INSERT INTO processing_notifications (prescription_id, version_id, event_type)
			VALUES (${prescriptionId}, ${versionId}, 'completed')
			ON CONFLICT (version_id, event_type) DO NOTHING
		`;
	}
	return row ? getPrescriptionVersion(prescriptionId, Number(row.version)) : null;
}

export type ModelPricing = {
	model: string;
	provider: 'openai' | 'openrouter';
	inputUsdPerMillion: number | null;
	cachedInputUsdPerMillion: number | null;
	outputUsdPerMillion: number | null;
	notes: string | null;
	updatedAt: string;
};

const toPricing = (row: Record<string, any>): ModelPricing => ({
	model: row.model,
	provider: row.provider,
	inputUsdPerMillion: row.input_usd_per_million === null ? null : Number(row.input_usd_per_million),
	cachedInputUsdPerMillion: row.cached_input_usd_per_million === null ? null : Number(row.cached_input_usd_per_million),
	outputUsdPerMillion: row.output_usd_per_million === null ? null : Number(row.output_usd_per_million),
	notes: row.notes ?? null,
	updatedAt: String(row.updated_at)
});

export async function listModelPricing() {
	const rows = await sql`
		SELECT model, provider, input_usd_per_million, cached_input_usd_per_million,
			output_usd_per_million, notes, updated_at
		FROM model_pricing
		ORDER BY provider, model
	`;
	return rows.map(toPricing);
}

export async function updateModelPricing(input: {
	model: string;
	inputUsdPerMillion: number | null;
	cachedInputUsdPerMillion: number | null;
	outputUsdPerMillion: number | null;
	notes: string | null;
}) {
	const [row] = await sql`
		UPDATE model_pricing
		SET input_usd_per_million = ${input.inputUsdPerMillion},
			cached_input_usd_per_million = ${input.cachedInputUsdPerMillion},
			output_usd_per_million = ${input.outputUsdPerMillion},
			notes = ${input.notes}, updated_at = NOW()
		WHERE model = ${input.model}
		RETURNING model, provider, input_usd_per_million, cached_input_usd_per_million,
			output_usd_per_million, notes, updated_at
	`;
	return row ? toPricing(row) : null;
}

export type CostRecord = {
	prescriptionId: number;
	filename: string;
	createdAt: string;
	version: number;
	model: string;
	status: string;
	inputTokens: number | null;
	outputTokens: number | null;
	cachedInputTokens: number;
	calculatedCostUsd: number | null;
	costSource: 'provider' | 'manual' | 'unavailable';
};

/**
 * Updates the extracted data for a prescription version and the parent upload.
 * Used when a user manually corrects the AI-extracted data.
 */
export async function updatePrescriptionExtractedData(
	prescriptionId: number,
	versionId: number,
	extractedData: Record<string, unknown>
) {
	// Update the version
	await sql`
		UPDATE prescription_versions
		SET extracted_data = ${JSON.stringify(extractedData)}, updated_at = NOW()
		WHERE id = ${versionId} AND prescription_id = ${prescriptionId}
	`;
	// Update the parent upload if this is the current version
	await sql`
		UPDATE prescription_uploads
		SET extracted_data = ${JSON.stringify(extractedData)}, updated_at = NOW()
		WHERE id = ${prescriptionId}
			AND current_version = (SELECT version FROM prescription_versions WHERE id = ${versionId})
	`;
}

/**
 * Saves a human-corrected prescription for fine-tuning purposes.
 * Stores the corrected JSON data along with the original image.
 */
export async function saveFinetuningCorrection(input: {
	prescriptionId: number;
	versionId: number;
	correctedData: Record<string, unknown>;
	imageData: Uint8Array;
	platform?: App.Platform;
	imageMimeType: string;
	editorKey?: string;
}) {
	const imageKey = await storeImage(getDb(), input.imageData, 'corrections');

	const [row] = await sql`
		INSERT INTO finetuning_corrections (
			prescription_id, version_id, corrected_data, image_url, image_mime_type, editor_key
		)
		VALUES (
			${input.prescriptionId}, ${input.versionId}, ${JSON.stringify(input.correctedData)},
			${imageKey}, ${input.imageMimeType}, ${input.editorKey ?? null}
		)
		RETURNING id, created_at
	`;
	return row ? { id: Number(row.id), createdAt: String(row.created_at) } : null;
}

export type FinetuningCorrection = {
	id: number;
	prescriptionId: number | null;  // null for benchmark-sourced corrections
	benchmarkId: number | null;     // set for benchmark-sourced corrections
	versionId: number | null;
	correctedData: Record<string, unknown>;
	imageMimeType: string;
	editorKey: string | null;
	createdAt: string;
};

/**
 * Lists all fine-tuning corrections (without image data for performance).
 */
export async function listFinetuningCorrections(): Promise<FinetuningCorrection[]> {
	const rows = await sql`
		SELECT id, prescription_id, benchmark_id, version_id, corrected_data, image_mime_type, editor_key, created_at
		FROM finetuning_corrections
		ORDER BY created_at DESC
	`;
	return rows.map((row) => ({
		id: Number(row.id),
		prescriptionId: row.prescription_id === null ? null : Number(row.prescription_id),
		benchmarkId: row.benchmark_id === null ? null : Number(row.benchmark_id),
		versionId: row.version_id === null ? null : Number(row.version_id),
		correctedData: row.corrected_data,
		imageMimeType: row.image_mime_type,
		editorKey: row.editor_key ?? null,
		createdAt: String(row.created_at)
	}));
}

/**
 * Delete a finetune correction by ID.
 */
export async function deleteFinetuningCorrection(id: number): Promise<void> {
	const [row] = await sql`DELETE FROM finetuning_corrections WHERE id = ${id} RETURNING image_url`;
	if (row?.image_url) await deleteImageIfUnused(getDb(), String(row.image_url));
}

export async function listCostRecords(): Promise<CostRecord[]> {
	const rows = await sql`
		SELECT upload.id AS prescription_id, upload.filename, upload.created_at,
			version.version, version.model, version.status,
			version.input_tokens, version.output_tokens, version.cached_input_tokens,
			CASE
				WHEN version.provider_cost_usd IS NOT NULL THEN version.provider_cost_usd
				WHEN version.input_tokens IS NOT NULL AND version.output_tokens IS NOT NULL
					AND pricing.input_usd_per_million IS NOT NULL
					AND pricing.output_usd_per_million IS NOT NULL
				THEN (
					GREATEST(version.input_tokens - version.cached_input_tokens, 0) * pricing.input_usd_per_million
					+ version.cached_input_tokens * COALESCE(pricing.cached_input_usd_per_million, pricing.input_usd_per_million)
					+ version.output_tokens * pricing.output_usd_per_million
				) / 1000000.0
				ELSE NULL
			END AS calculated_cost_usd,
			CASE
				WHEN version.provider_cost_usd IS NOT NULL THEN 'provider'
				WHEN version.input_tokens IS NOT NULL AND version.output_tokens IS NOT NULL
					AND pricing.input_usd_per_million IS NOT NULL
					AND pricing.output_usd_per_million IS NOT NULL THEN 'manual'
				ELSE 'unavailable'
			END AS cost_source
		FROM prescription_uploads upload
		JOIN prescription_versions version ON version.prescription_id = upload.id
		LEFT JOIN model_pricing pricing ON pricing.model = version.model
		ORDER BY upload.created_at DESC, version.version DESC
	`;

	return rows.map((row) => ({
		prescriptionId: Number(row.prescription_id),
		filename: row.filename,
		createdAt: String(row.created_at),
		version: Number(row.version),
		model: row.model,
		status: row.status,
		inputTokens: row.input_tokens === null ? null : Number(row.input_tokens),
		outputTokens: row.output_tokens === null ? null : Number(row.output_tokens),
		cachedInputTokens: Number(row.cached_input_tokens ?? 0),
		calculatedCostUsd: row.calculated_cost_usd === null ? null : Number(row.calculated_cost_usd),
		costSource: row.cost_source as CostRecord['costSource']
	}));
}
