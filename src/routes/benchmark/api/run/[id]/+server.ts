import { bytesToBase64 } from '$lib/server/image-storage';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { getBenchmarkImageSource, saveDrivingModelResponse, saveBenchmarkResults, updateBenchmarkStatus } from '$lib/server/benchmarkDb';
import { DRIVING_MODEL, BENCHMARK_MODELS } from '$lib/server/config';
import { extractWithGemini } from '$lib/server/ai';

interface ModelResult {
	model: string;
	response: Record<string, unknown> | null;
	error: string | null;
	inputTokens: number;
	outputTokens: number;
	latencyMs: number;
}

const MAX_RETRIES = 3;
const BASE_RETRY_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 120_000;

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute a single model extraction with retry logic
 */
async function executeModel(
	model: string,
	imageBase64: string,
	mimeType: string
): Promise<ModelResult> {
	const start = Date.now();
	let lastError: Error | null = null;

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

			const isRateLimited = errorMessage.includes('429') || errorMessage.includes('RESOURCE_EXHAUSTED') || errorMessage.includes('quota');
			const isServerError = errorMessage.includes('500') || errorMessage.includes('502') || errorMessage.includes('503');
			const isTimeout = errorMessage.includes('timeout') || errorMessage.includes('abort') || errorMessage.includes('AbortError');
			const isNotFound = errorMessage.includes('404') || errorMessage.includes('NOT_FOUND');

			// Don't retry 404 (model not found)
			if (isNotFound) {
				break;
			}

			const isRetryable = isRateLimited || isServerError || isTimeout;

			if (!isRetryable || attempt === MAX_RETRIES) {
				break;
			}

			// Calculate delay with exponential backoff
			let delay = BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1);
			const retryMatch = errorMessage.match(/retry in (\d+(?:\.\d+)?)/i);
			if (retryMatch && isRateLimited) {
				delay = Math.min(Math.ceil(parseFloat(retryMatch[1])) * 1000, 60000);
			}

			await sleep(delay);
		}
	}

	const latency = Date.now() - start;
	return {
		model,
		response: null,
		error: lastError?.message ?? 'Unknown error',
		inputTokens: 0,
		outputTokens: 0,
		latencyMs: latency
	};
}

export const GET: RequestHandler = async ({ params, locals, platform }) => {
	if (!locals.authenticated) {
		return new Response('Not authenticated', { status: 401 });
	}

	const benchmarkId = parseInt(params.id, 10);
	if (isNaN(benchmarkId)) {
		return new Response('Invalid benchmark ID', { status: 400 });
	}

	// Get the image data from R2
	const imageData = await getBenchmarkImageSource(benchmarkId, false, platform);
	if (!imageData) {
		return new Response('Benchmark not found', { status: 404 });
	}

	// Convert image to base64
	const imageBase64 = bytesToBase64(imageData.data);
	const mimeType = imageData.mimeType;

	const allModels = [DRIVING_MODEL, ...BENCHMARK_MODELS];

	// Create a readable stream for SSE
	const stream = new ReadableStream({
		async start(controller) {
			const encoder = new TextEncoder();
			const results: ModelResult[] = [];

			function sendEvent(data: Record<string, unknown>) {
				controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
			}

			try {
				// Run models concurrently but report results as they complete
				const promises = allModels.map(async (model, index) => {
					// Small stagger to avoid hitting rate limits immediately
					await sleep(index * 200);

					sendEvent({ type: 'model_start', model });

					const result = await executeModel(model, imageBase64, mimeType);
					results.push(result);

					sendEvent({
						type: 'model_complete',
						model,
						success: result.response !== null,
						error: result.error,
						latencyMs: result.latencyMs
					});

					return result;
				});

				// Wait for all models to complete
				await Promise.all(promises);

				// Separate driving model from benchmark models
				const drivingResult = results.find((r) => r.model === DRIVING_MODEL);
				const benchmarkResults = results.filter((r) => r.model !== DRIVING_MODEL);

				if (drivingResult) {
					// Save driving model response
					await saveDrivingModelResponse(benchmarkId, drivingResult.response);

					// Save all benchmark results
					await saveBenchmarkResults(benchmarkId, [drivingResult, ...benchmarkResults]);

					// Update status to completed
					await updateBenchmarkStatus(benchmarkId, 'completed');
				}

				sendEvent({ type: 'complete', benchmarkId });
			} catch (error) {
				console.error('[Benchmark SSE] Error:', error);
				sendEvent({
					type: 'error',
					error: error instanceof Error ? error.message : 'Unknown error'
				});
			} finally {
				controller.close();
			}
		}
	});

	return new Response(stream, {
		headers: {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache',
			'Connection': 'keep-alive'
		}
	});
};
