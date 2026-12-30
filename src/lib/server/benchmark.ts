import { env } from '$env/dynamic/private';
/**
 * Benchmark execution module with concurrent model execution,
 * staggered delays, retry logic with exponential backoff, and queue management.
 */

import { extractWithGemini } from './ai';
import { BENCHMARK_MODELS, DRIVING_MODEL } from './config';

export interface ModelResult {
	model: string;
	response: Record<string, unknown> | null;
	error: string | null;
	inputTokens: number;
	outputTokens: number;
	latencyMs: number;
}

export interface BenchmarkExecutionResult {
	drivingResult: ModelResult;
	benchmarkResults: ModelResult[];
}

// Configuration
const STAGGER_DELAY_MS = 200; // Delay between starting each model
const MAX_RETRIES = 3;
const BASE_RETRY_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 120_000;

/**
 * Sleep for a given number of milliseconds
 */
function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generate a unique benchmark run ID
 */
function generateRunId(): string {
	return `bench-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
}

/**
 * Execute a single model extraction with retry logic
 */
async function executeWithRetry(
	runId: string,
	model: string,
	imageBase64: string,
	mimeType: string
): Promise<ModelResult> {
	const start = Date.now();
	let lastError: Error | null = null;

	console.log(`[${runId}] Starting extraction for model=${model}`);

	for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

		try {
			const result = await extractWithGemini({
				apiKey: env.GEMINI_API_KEY,
				imageBase64,
				mimeType,
				model,
				signal: controller.signal
			});

			clearTimeout(timeout);

			const latency = Date.now() - start;
			console.log(`[${runId}] SUCCESS: model=${model}, attempt=${attempt}, latency=${latency}ms, tokens=${result.usage.inputTokens}/${result.usage.outputTokens}`);

			return {
				model,
				response: result.data,
				error: null,
				inputTokens: result.usage.inputTokens,
				outputTokens: result.usage.outputTokens,
				latencyMs: latency
			};
		} catch (error) {
			clearTimeout(timeout);
			lastError = error instanceof Error ? error : new Error(String(error));
			const errorMessage = lastError.message;

			// Categorize error type
			const isRateLimited = errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED') || errorMessage.includes('quota');
			const isServerError = errorMessage.includes('500') || errorMessage.includes('502') || errorMessage.includes('503');
			const isTimeout = errorMessage.includes('timeout') || errorMessage.includes('abort') || errorMessage.includes('AbortError');
			const isNotFound = errorMessage.includes('404') || errorMessage.includes('NOT_FOUND');
			
			const errorType = isRateLimited ? 'RATE_LIMIT' : 
				isNotFound ? 'NOT_FOUND' : 
				isServerError ? 'SERVER_ERROR' : 
				isTimeout ? 'TIMEOUT' : 'UNKNOWN';

			// Don't retry 404 (model not found)
			if (isNotFound) {
				console.error(`[${runId}] ${errorType}: model=${model}, attempt=${attempt} - Model not available, skipping retries`);
				break;
			}

			const isRetryable = isRateLimited || isServerError || isTimeout;

			if (!isRetryable || attempt === MAX_RETRIES) {
				console.error(`[${runId}] ${errorType}: model=${model}, attempt=${attempt}/${MAX_RETRIES}, giving up`);
				if (isRateLimited) {
					// Log rate limit details
					const quotaMatch = errorMessage.match(/Quota exceeded for metric: ([^,]+)/g);
					if (quotaMatch) {
						console.error(`[${runId}] Rate limit quotas exceeded: ${quotaMatch.slice(0, 2).join(', ')}`);
					}
				}
				break;
			}

			// For rate limits, try to extract retry delay from error
			let delay = BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1);
			const retryMatch = errorMessage.match(/retry in (\d+(?:\.\d+)?)/i);
			if (retryMatch && isRateLimited) {
				// Use suggested retry time if available (convert to ms, cap at 60s)
				delay = Math.min(Math.ceil(parseFloat(retryMatch[1])) * 1000, 60000);
			}

			console.warn(`[${runId}] ${errorType}: model=${model}, attempt=${attempt}/${MAX_RETRIES}, retrying in ${delay}ms`);
			await sleep(delay);
		}
	}

	const latency = Date.now() - start;
	console.error(`[${runId}] FAILED: model=${model}, latency=${latency}ms, error=${lastError?.message?.substring(0, 100)}...`);

	return {
		model,
		response: null,
		error: lastError?.message ?? 'Unknown error',
		inputTokens: 0,
		outputTokens: 0,
		latencyMs: latency
	};
}

/**
 * Run all benchmark models on an image with staggered execution
 */
export async function runAllModels(
	imageBase64: string,
	mimeType: string
): Promise<BenchmarkExecutionResult> {
	const runId = generateRunId();
	const allModels = [DRIVING_MODEL, ...BENCHMARK_MODELS];
	const results: ModelResult[] = [];

	console.log(`[${runId}] ========== BENCHMARK RUN STARTED ==========`);
	console.log(`[${runId}] Models to test: ${allModels.length} (driving: ${DRIVING_MODEL})`);
	console.log(`[${runId}] Image size: ${imageBase64.length} chars, mimeType: ${mimeType}`);
	console.log(`[${runId}] Config: stagger=${STAGGER_DELAY_MS}ms, maxRetries=${MAX_RETRIES}, timeout=${REQUEST_TIMEOUT_MS}ms`);

	const startTime = Date.now();

	// Create promises with staggered start times
	const promises = allModels.map(async (model, index) => {
		// Stagger the start of each request
		await sleep(index * STAGGER_DELAY_MS);
		return executeWithRetry(runId, model, imageBase64, mimeType);
	});

	// Wait for all to complete
	const settledResults = await Promise.allSettled(promises);

	for (const settled of settledResults) {
		if (settled.status === 'fulfilled') {
			results.push(settled.value);
		} else {
			// This shouldn't happen as executeWithRetry handles errors
			console.error(`[${runId}] Unexpected rejection:`, settled.reason);
		}
	}

	const totalTime = Date.now() - startTime;

	// Separate driving model from benchmark models
	const drivingResult = results.find((r) => r.model === DRIVING_MODEL);
	if (!drivingResult) {
		console.error(`[${runId}] CRITICAL: Driving model result not found!`);
		throw new Error('Driving model result not found');
	}

	const benchmarkResults = results.filter((r) => r.model !== DRIVING_MODEL);

	// Log summary
	const successful = results.filter(r => r.response !== null);
	const failed = results.filter(r => r.response === null);
	
	console.log(`[${runId}] ========== BENCHMARK RUN COMPLETED ==========`);
	console.log(`[${runId}] Total time: ${totalTime}ms`);
	console.log(`[${runId}] Results: ${successful.length}/${results.length} successful`);
	
	if (successful.length > 0) {
		console.log(`[${runId}] Successful models: ${successful.map(r => r.model).join(', ')}`);
	}
	if (failed.length > 0) {
		console.log(`[${runId}] Failed models: ${failed.map(r => `${r.model} (${r.error?.substring(0, 50)}...)`).join(', ')}`);
	}

	return { drivingResult, benchmarkResults };
}

// ============================================================================
// QUEUE SYSTEM FOR MULTIPLE UPLOADS
// ============================================================================

interface QueuedBenchmark {
	id: string;
	imageBase64: string;
	mimeType: string;
	resolve: (result: BenchmarkExecutionResult) => void;
	reject: (error: Error) => void;
}

class BenchmarkQueue {
	private queue: QueuedBenchmark[] = [];
	private isProcessing = false;
	private concurrentLimit = 1; // Process one benchmark at a time to avoid rate limits

	/**
	 * Add a benchmark to the queue
	 */
	enqueue(
		id: string,
		imageBase64: string,
		mimeType: string
	): Promise<BenchmarkExecutionResult> {
		return new Promise((resolve, reject) => {
			this.queue.push({ id, imageBase64, mimeType, resolve, reject });
			this.processQueue();
		});
	}

	/**
	 * Process the queue
	 */
	private async processQueue(): Promise<void> {
		if (this.isProcessing) return;
		this.isProcessing = true;

		console.log(`[Queue] Starting queue processing, ${this.queue.length} items pending`);

		while (this.queue.length > 0) {
			const item = this.queue.shift();
			if (!item) break;

			const queueStart = Date.now();
			try {
				console.log(`[Queue] Processing benchmark ${item.id}, ${this.queue.length} remaining in queue`);
				const result = await runAllModels(item.imageBase64, item.mimeType);
				const duration = Date.now() - queueStart;
				console.log(`[Queue] Completed benchmark ${item.id} in ${duration}ms`);
				item.resolve(result);
			} catch (error) {
				const duration = Date.now() - queueStart;
				console.error(`[Queue] Failed benchmark ${item.id} after ${duration}ms:`, error);
				item.reject(error instanceof Error ? error : new Error(String(error)));
			}

			// Small delay between benchmarks to avoid overwhelming the API
			if (this.queue.length > 0) {
				console.log(`[Queue] Waiting 1s before next benchmark...`);
				await sleep(1000);
			}
		}

		console.log(`[Queue] Queue processing completed`);
		this.isProcessing = false;
	}

	/**
	 * Get current queue length
	 */
	getQueueLength(): number {
		return this.queue.length;
	}

	/**
	 * Check if currently processing
	 */
	isActive(): boolean {
		return this.isProcessing;
	}
}

// Singleton queue instance
export const benchmarkQueue = new BenchmarkQueue();

/**
 * Execute a benchmark (directly or through queue based on context)
 */
export async function executeBenchmark(
	id: string,
	imageBase64: string,
	mimeType: string,
	useQueue: boolean = false
): Promise<BenchmarkExecutionResult> {
	if (useQueue) {
		return benchmarkQueue.enqueue(id, imageBase64, mimeType);
	}
	return runAllModels(imageBase64, mimeType);
}
