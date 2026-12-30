import { extractPrescription, type AiProviderEnv } from '../src/lib/server/ai';
import {
	claimProcessingJob,
	getProcessingSource,
	getProcessingState,
	markProcessingCompleted,
	markProcessingFailed,
	markProcessingQueued,
	getStuckProcessingJobs,
	type ProcessingJob
} from './processor-db';

type ProcessorEnv = AiProviderEnv & {
	DATABASE_URL: string;
	DLQ: { send: (message: any) => Promise<void> };
	PRESCRIPTION_QUEUE: { send: (message: any) => Promise<void> };
	PRESCRIPTION_BUCKET: any;
};

type QueueMessage<T> = {
	body: T;
	attempts: number;
	ack(): void;
	retry(options?: { delaySeconds?: number }): void;
};

type MessageBatch<T> = {
	queue: string;
	messages: Array<QueueMessage<T>>;
};

const PROCESSING_LEASE_MS = 11 * 60 * 1000;
// Exponential backoff base for API transient errors (handles 429/529 from LLM providers)
const BASE_RETRY_DELAY_SECONDS = 5;
const MAX_RETRIES = 4;
const MAX_DELIVERY_ATTEMPTS = MAX_RETRIES + 1;
const DEAD_LETTER_QUEUE = 'prescription-generation-dlq';

function parseJob(value: unknown): ProcessingJob | null {
	if (!value || typeof value !== 'object') return null;
	const candidate = value as Record<string, unknown>;
	const prescriptionId = Number(candidate.prescriptionId);
	const versionId = Number(candidate.versionId);
	if (!Number.isSafeInteger(prescriptionId) || prescriptionId <= 0) return null;
	if (!Number.isSafeInteger(versionId) || versionId <= 0) return null;
	return { prescriptionId, versionId };
}

async function processJob(job: ProcessingJob, env: ProcessorEnv) {
	const state = await getProcessingState(env.DATABASE_URL, job);
	if (!state || state.status === 'completed') return 'ack' as const;
	if (state.status === 'processing' && Date.now() - Date.parse(state.updatedAt) < PROCESSING_LEASE_MS) {
		return 'retry' as const;
	}

	if (!(await claimProcessingJob(env.DATABASE_URL, job))) {
		return 'retry' as const;
	}

	try {
		const source = await getProcessingSource(env.DATABASE_URL, job, env.PRESCRIPTION_BUCKET);
		if (!source) throw new Error('The prescription source could not be loaded.');

		const result = await extractPrescription({
			fileData: source.fileData,
			mimeType: source.mimeType,
			model: source.model as Parameters<typeof extractPrescription>[0]['model'],
			providerEnv: env
		});

		if (result.status === 'queued') {
			await markProcessingFailed(env.DATABASE_URL, job, result.reason);
			return 'ack' as const;
		}

		await markProcessingCompleted(env.DATABASE_URL, job, result.data, result.usage);
		return 'ack' as const;
	} catch (error) {
		throw error;
	}
}

function errorReason(error: unknown) {
	return error instanceof Error ? error.message : 'Extraction provider failed.';
}

async function retryOrFail(
	message: QueueMessage<unknown>,
	env: ProcessorEnv,
	job: ProcessingJob,
	reason: string
) {
	if (message.attempts >= MAX_DELIVERY_ATTEMPTS) {
		try {
			await markProcessingFailed(
				env.DATABASE_URL,
				job,
				`Extraction failed after ${MAX_DELIVERY_ATTEMPTS} attempts. ${reason}`
			);
			message.ack();
			return;
		} catch (databaseError) {
			// Keep the message alive for the DLQ consumer when the terminal
			// database update itself is unavailable.
			console.error('Could not record terminal processor failure:', databaseError);
		}
	}

	try {
		await markProcessingQueued(env.DATABASE_URL, job, reason);
	} catch (databaseError) {
		console.error('Could not record queued retry state:', databaseError);
	}
	const delaySeconds = Math.min(BASE_RETRY_DELAY_SECONDS * Math.pow(2, message.attempts), 60);
	message.retry({ delaySeconds });
}

async function processDeadLetterMessage(
	message: QueueMessage<unknown>,
	env: ProcessorEnv,
	job: ProcessingJob
) {
	try {
		await markProcessingFailed(
			env.DATABASE_URL,
			job,
			'Extraction failed after all queue retry attempts. Please regenerate to try again.'
		);
		message.ack();
	} catch (error) {
		console.error(`Could not record DLQ failure for ${job.prescriptionId}/${job.versionId}:`, error);
		message.retry({ delaySeconds: BASE_RETRY_DELAY_SECONDS });
	}
}

export default {
	async scheduled(event: { cron: string, scheduledTime: number }, env: ProcessorEnv): Promise<void> {
		const stuckJobs = await getStuckProcessingJobs(env.DATABASE_URL);
		for (const job of stuckJobs) {
			console.error(`Retrying stuck job ${job.prescriptionId}/${job.versionId} via main queue.`);
			await env.PRESCRIPTION_QUEUE.send(job);
		}
	},
	async queue(batch: MessageBatch<unknown>, env: ProcessorEnv): Promise<void> {
		for (const message of batch.messages) {
			const job = parseJob(message.body);
			if (!job) {
				console.error('Discarding malformed prescription queue message.');
				message.ack();
				continue;
			}

			if (batch.queue === DEAD_LETTER_QUEUE) {
				await processDeadLetterMessage(message, env, job);
				continue;
			}

			try {
				const outcome = await processJob(job, env);
				if (outcome === 'ack') {
					message.ack();
				} else if (outcome === 'retry') {
					// Job is actively being processed by another worker, wait and retry without failing it.
					message.retry({ delaySeconds: BASE_RETRY_DELAY_SECONDS });
				}
			} catch (error) {
				console.error(`Prescription job ${job.prescriptionId}/${job.versionId} failed:`, error);
				await retryOrFail(message, env, job, errorReason(error));
			}
		}
	}
};
