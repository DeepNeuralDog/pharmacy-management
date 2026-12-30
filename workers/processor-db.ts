import { neon } from '@neondatabase/serverless';

export type ProcessingJob = {
	prescriptionId: number;
	versionId: number;
};

export type ProcessingSource = {
	model: string;
	mimeType: string;
	fileData: Uint8Array;
};

type Sql = ReturnType<typeof neon>;

function database(databaseUrl: string): Sql {
	if (!databaseUrl) throw new Error('DATABASE_URL is not configured for the processor Worker.');
	return neon(databaseUrl);
}

function decodeBase64(value: string) {
	const binary = atob(value);
	return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export async function getProcessingState(databaseUrl: string, job: ProcessingJob) {
	const sql = database(databaseUrl);
	const [row] = await sql`
		SELECT prescription_versions.status, prescription_versions.updated_at
		FROM prescription_versions
		WHERE prescription_versions.id = ${job.versionId}
			AND prescription_versions.prescription_id = ${job.prescriptionId}
	`;
	return row ? { status: String(row.status), updatedAt: String(row.updated_at) } : null;
}

export async function claimProcessingJob(databaseUrl: string, job: ProcessingJob) {
	const sql = database(databaseUrl);
	const [row] = await sql`
		UPDATE prescription_versions
		SET status = 'processing', processing_error = NULL,
			processing_attempts = processing_attempts + 1, updated_at = NOW()
		WHERE id = ${job.versionId}
			AND prescription_id = ${job.prescriptionId}
			AND (
				status IN ('queued', 'failed')
				OR (status = 'processing' AND updated_at < NOW() - INTERVAL '11 minutes')
			)
		RETURNING id, prescription_id, version
	`;

	if (row) {
		await sql`
			UPDATE prescription_uploads
			SET status = 'processing', processing_error = NULL,
				processing_attempts = processing_attempts + 1, updated_at = NOW()
			WHERE id = ${row.prescription_id}
				AND current_version = ${row.version}
		`;
		return true;
	}
	return false;
}

export async function markProcessingQueued(databaseUrl: string, job: ProcessingJob, reason: string) {
	const sql = database(databaseUrl);
	const [row] = await sql`
		UPDATE prescription_versions
		SET status = 'queued', processing_error = ${reason}, updated_at = NOW()
		WHERE id = ${job.versionId} AND prescription_id = ${job.prescriptionId}
		RETURNING prescription_id, version
	`;

	if (row) {
		await sql`
			UPDATE prescription_uploads
			SET status = 'queued', processing_error = ${reason}, updated_at = NOW()
			WHERE id = ${row.prescription_id}
				AND current_version = ${row.version}
		`;
	}
}

export async function getProcessingSource(databaseUrl: string, job: ProcessingJob, bucket?: any): Promise<ProcessingSource | null> {
	const sql = database(databaseUrl);
	const [row] = await sql`
		SELECT prescription_versions.model, prescription_uploads.mime_type,
			prescription_uploads.storage_key, encode(prescription_uploads.original_data, 'base64') AS original_data
		FROM prescription_versions
		JOIN prescription_uploads ON prescription_uploads.id = prescription_versions.prescription_id
		WHERE prescription_versions.id = ${job.versionId}
			AND prescription_versions.prescription_id = ${job.prescriptionId}
	`;

	if (!row) return null;

	let fileData: Uint8Array;
	if (row.storage_key) {
		if (!bucket) {
			throw new Error('R2 bucket binding is not configured in this environment, but the file is stored in R2.');
		}
		const object = await bucket.get(String(row.storage_key));
		if (!object) throw new Error(`Object not found in storage for key: ${row.storage_key}`);
		fileData = new Uint8Array(await object.arrayBuffer());
	} else if (row.original_data) {
		fileData = decodeBase64(String(row.original_data));
	} else {
		throw new Error('No original_data or storage_key found for the upload.');
	}

	return {
		model: String(row.model),
		mimeType: String(row.mime_type),
		fileData
	};
}

export async function markProcessingCompleted(
	databaseUrl: string,
	job: ProcessingJob,
	data: Record<string, unknown>,
	usage: {
		inputTokens: number;
		outputTokens: number;
		cachedInputTokens?: number;
		providerCostUsd?: number;
		generationId?: string;
	}
) {
	const sql = database(databaseUrl);
	const [row] = await sql`
		UPDATE prescription_versions
		SET status = 'completed', processing_error = NULL,
			completed_at = COALESCE(completed_at, NOW()),
			extracted_data = ${JSON.stringify(data)},
			input_tokens = ${usage.inputTokens},
			output_tokens = ${usage.outputTokens},
			cached_input_tokens = ${usage.cachedInputTokens ?? 0},
			provider_cost_usd = ${usage.providerCostUsd ?? null},
			generation_id = ${usage.generationId ?? null},
			updated_at = NOW()
		WHERE id = ${job.versionId} AND prescription_id = ${job.prescriptionId}
		RETURNING id, prescription_id, version, model, extracted_data
	`;

	if (row) {
		await sql`
			UPDATE prescription_uploads
			SET status = 'completed', processing_error = NULL,
				completed_at = COALESCE(completed_at, NOW()),
				extracted_data = ${row.extracted_data},
				model = ${row.model}, updated_at = NOW()
			WHERE id = ${row.prescription_id}
				AND current_version = ${row.version}
		`;

		await sql`
			INSERT INTO processing_notifications (prescription_id, version_id, event_type)
			VALUES (${row.prescription_id}, ${row.id}, 'completed')
			ON CONFLICT (version_id, event_type) DO NOTHING
		`;
	}
}

export async function markProcessingFailed(databaseUrl: string, job: ProcessingJob, reason: string) {
	const sql = database(databaseUrl);
	const [row] = await sql`
		UPDATE prescription_versions
		SET status = 'failed', processing_error = ${reason}, updated_at = NOW()
		WHERE id = ${job.versionId} AND prescription_id = ${job.prescriptionId}
		RETURNING prescription_id, version
	`;

	if (row) {
		await sql`
			UPDATE prescription_uploads
			SET status = 'failed', processing_error = ${reason}, updated_at = NOW()
			WHERE id = ${row.prescription_id}
				AND current_version = ${row.version}
		`;
	}
}

export async function getStuckProcessingJobs(databaseUrl: string): Promise<ProcessingJob[]> {
	const sql = database(databaseUrl);
	// We want jobs that have been processing for more than 15 minutes
	const rows = await sql`
		SELECT id AS "versionId", prescription_id AS "prescriptionId"
		FROM prescription_versions
		WHERE status = 'processing'
			AND updated_at < NOW() - INTERVAL '15 minutes'
	`;
	return rows.map(row => ({
		prescriptionId: Number(row.prescriptionId),
		versionId: Number(row.versionId)
	}));
}
