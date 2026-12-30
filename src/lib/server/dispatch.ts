import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';
import { markProcessingFailed, type PrescriptionUpload, type PrescriptionVersion } from './db';
import { processUpload } from './processing';

type DispatchInput = {
	upload: PrescriptionUpload;
	version: PrescriptionVersion;
	fileData?: Uint8Array;
	mimeType: string;
	platform: App.Platform | undefined;
};

/**
 * Queues production work and keeps synchronous processing available for local
 * development. Set PROCESSING_MODE=queue to require the Cloudflare binding.
 */
export function shouldQueueProcessing(platform: App.Platform | undefined) {
	const mode = env.PROCESSING_MODE ?? (dev ? 'sync' : 'queue');
	const queue = platform?.env.PRESCRIPTION_QUEUE;
	return mode === 'queue' || (mode !== 'sync' && Boolean(queue));
}

async function markQueueFailure(input: DispatchInput) {
	const reason = 'The extraction job could not be queued. Please try again.';
	await markProcessingFailed(input.upload.id, input.version.id, reason);
	return {
		upload: {
			...input.upload,
			status: 'failed',
			processingError: reason,
			currentVersion: input.version.version,
			currentVersionId: input.version.id
		},
		version: { ...input.version, status: 'failed', processingError: reason }
	};
}

export async function dispatchProcessing(input: DispatchInput) {
	const queue = input.platform?.env.PRESCRIPTION_QUEUE;

	if (shouldQueueProcessing(input.platform)) {
		if (!queue) {
			console.error('PRESCRIPTION_QUEUE is not configured for asynchronous processing.');
			return markQueueFailure(input);
		}

		try {
			await queue.send({
				prescriptionId: input.upload.id,
				versionId: input.version.id
			});
		} catch (error) {
			console.error(`Could not queue prescription ${input.upload.id}/${input.version.id}:`, error);
			return markQueueFailure(input);
		}
		return null;
	}

	if (!input.fileData) throw new Error('File data is required for processing.');
	
	const promise = processUpload(input.upload, input.version, input.fileData, input.mimeType).catch(error => {
		console.error(`Background processing failed for ${input.upload.id}/${input.version.id}:`, error);
	});

	if (input.platform?.context?.waitUntil) {
		input.platform.context.waitUntil(promise);
	}

	return null;
}
