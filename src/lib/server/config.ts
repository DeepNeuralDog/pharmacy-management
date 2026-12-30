import { env } from '$env/dynamic/private';

export const AUTH_COOKIE = 'deshicode_key';
export const AUTH_KEY = env.DESHICODE_KEY ?? 'deshicode-31';
export const AUTH_COOKIE_MAX_AGE = 60 * 60 * 24;

// Gemini models for prescription extraction (ordered by quality/capability)
export const MODELS = [
	'gemini-3.6-flash',
	'gemini-3.5-flash',
	'gemini-3.5-flash-lite',
	'gemini-3.1-flash-lite',
	'gemini-2.5-flash'
] as const;
export type Model = (typeof MODELS)[number];
export const DEFAULT_MODEL: Model = 'gemini-3.6-flash';

// Benchmark: driving model (user corrects this) vs other models for comparison
export const DRIVING_MODEL: Model = 'gemini-3.6-flash';
export const BENCHMARK_MODELS = MODELS.filter((m) => m !== DRIVING_MODEL);

/**
 * Check if a model is a Gemini model
 */
export function isGeminiModel(model: string): boolean {
	return model.startsWith('gemini-');
}

// Benchmark image settings
export const BENCHMARK_IMAGE_MAX_WIDTH = parseInt(env.BENCHMARK_IMAGE_MAX_WIDTH || '1024');
export const BENCHMARK_IMAGE_MAX_HEIGHT = parseInt(env.BENCHMARK_IMAGE_MAX_HEIGHT || '1024');
export const BENCHMARK_THUMBNAIL_WIDTH = parseInt(env.BENCHMARK_THUMBNAIL_WIDTH || '150');
export const BENCHMARK_THUMBNAIL_HEIGHT = parseInt(env.BENCHMARK_THUMBNAIL_HEIGHT || '150');

export const DATABASE_URL = env.DATABASE_URL ?? '';
