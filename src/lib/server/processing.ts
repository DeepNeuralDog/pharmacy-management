import { extractPrescription, type AiProviderEnv } from './ai';
import { env } from '$env/dynamic/private';
import {
	markProcessingCompleted,
	markProcessingFailed,
	markProcessingStarted,
	type PrescriptionUpload
} from './db';
import type { PrescriptionVersion } from './db';
import type { Model } from './config';

export async function processUpload(
	upload: PrescriptionUpload,
	version: PrescriptionVersion,
	fileData: Uint8Array,
	mimeType: string
) {
	const model = version.model as Model;

	try {
		await markProcessingStarted(upload.id, version.id);
		const result = await extractPrescription({
			fileData,
			mimeType,
			model,
			// Dynamic private env keys are absent from CI's generated type when
			// secrets are not injected into the check job. The runtime object still
			// carries the configured provider keys in Pages.
			providerEnv: env as AiProviderEnv
		});

		if (result.status === 'completed') {
			const completed = await markProcessingCompleted(upload.id, version.id, result.data, result.usage);
			return {
					upload: {
					...upload,
					model,
					status: 'completed',
					extractedData: result.data,
					processingError: null,
					completedAt: completed?.completedAt ?? null,
					currentVersion: version.version,
					currentVersionId: version.id
				},
				version: completed ?? version
			};
		}

		// A "queued" extraction result means the selected provider is not
		// configured; this synchronous path has no queue that could retry it.
		await markProcessingFailed(upload.id, version.id, result.reason);
		return {
			upload: {
				...upload,
				model,
				status: 'failed',
				processingError: result.reason,
				processingAttempts: upload.processingAttempts + 1,
				currentVersion: version.version,
				currentVersionId: version.id
			},
			version: { ...version, status: 'failed', processingError: result.reason, processingAttempts: version.processingAttempts + 1 }
		};
	} catch (error) {
		const reason = error instanceof Error ? error.message : 'Extraction provider failed.';
		console.error(`Prescription extraction failed for upload ${upload.id}:`, error);

		try {
			await markProcessingFailed(upload.id, version.id, reason);
		} catch (databaseError) {
			console.error(`Could not record extraction failure for upload ${upload.id}:`, databaseError);
		}

		return {
				upload: {
					...upload,
					model,
					status: 'failed',
				processingError: reason,
				processingAttempts: upload.processingAttempts + 1,
				currentVersion: version.version,
				currentVersionId: version.id
			},
			version: { ...version, status: 'failed', processingError: reason, processingAttempts: version.processingAttempts + 1 }
		};
	}
}
