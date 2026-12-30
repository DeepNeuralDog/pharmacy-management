import Fuse, { type IFuseOptions } from 'fuse.js';
import type { R2Bucket } from '@cloudflare/workers-types';

export type Medicine = {
	brand_name: string;
	dosage_form: string | null;
	strength: string | null;
	generic_name: string | null;
	company: string | null;
};

// Module-level cache - populated at server startup
let medicinesData: Medicine[] = [];
let fuse: Fuse<Medicine> | null = null;
let strengthsByBrand: Map<string, Set<string>> = new Map();
let isInitialized = false;

// Fuse.js configuration for fuzzy matching
const fuseOptions: IFuseOptions<Medicine> = {
	keys: [
		{
			name: 'brand_name',
			weight: 1
		}
	],
	threshold: 0.5,
	distance: 100,
	includeScore: true,
	minMatchCharLength: 2,
	shouldSort: true,
	ignoreLocation: true,
	isCaseSensitive: false
};

/**
 * Initialize medicines data from R2 bucket.
 * Call this once at server startup to avoid cold starts on requests.
 */
export async function initMedicines(bucket: R2Bucket): Promise<void> {
	if (isInitialized) return;

	const startTime = Date.now();
	console.log('[Medicines] Initializing from R2...');

	try {
		const object = await bucket.get('medicines.json');
		if (!object) {
			console.warn('[Medicines] medicines.json not found in R2 bucket - autocomplete disabled');
			isInitialized = true;
			return;
		}

		const text = await object.text();
		medicinesData = JSON.parse(text) as Medicine[];

		// Build Fuse.js index
		fuse = new Fuse<Medicine>(medicinesData, fuseOptions);

		// Build strengths map
		strengthsByBrand = new Map();
		for (const med of medicinesData) {
			const key = med.brand_name.toLowerCase();
			if (!strengthsByBrand.has(key)) {
				strengthsByBrand.set(key, new Set());
			}
			if (med.strength) {
				strengthsByBrand.get(key)!.add(med.strength);
			}
		}

		isInitialized = true;
		const elapsed = Date.now() - startTime;
		console.log(`[Medicines] Initialized ${medicinesData.length} medicines in ${elapsed}ms`);
	} catch (error) {
		console.error('[Medicines] Failed to initialize from R2:', error);
		isInitialized = true; // Mark as initialized to avoid retrying on every request
	}
}

/**
 * Check if medicines data has been initialized.
 */
export function isMedicinesInitialized(): boolean {
	return isInitialized;
}

/**
 * Get the count of loaded medicines.
 */
export function getMedicinesCount(): number {
	return medicinesData.length;
}

/**
 * Sanitize medicine name input for better fuzzy search results.
 * Removes common prefixes (Tab, Cap, etc.), suffixes (mg, ml, etc.),
 * numbers, and normalizes Bangla numerals.
 */
export function sanitizeMedicineName(input: string): string {
	return (
		input
			// Normalize Bangla numerals to English
			.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)))
			// Remove common prefixes (Tab, Cap, Inj, Syp, etc.) - case insensitive
			.replace(
				/^(tab|tablet|cap|capsule|inj|injection|syp|syrup|susp|suspension|drops?|cream|gel|oint|ointment|spray|iv|im|sr|er|xr|cr|ds|forte|plus|extra)\b\.?\s*/gi,
				''
			)
			// Remove strength patterns (500mg, 10ml, 5%, 100 IU, etc.)
			.replace(/\d+(\.\d+)?\s*(mg|ml|gm?|mcg|%|iu|u)\b/gi, '')
			// Remove dosage patterns like "500 mg" with space
			.replace(/\d+\s+(mg|ml|gm?|mcg|%|iu|u)\b/gi, '')
			// Remove patterns like "5/10" or "500/125"
			.replace(/\d+\/\d+/g, '')
			// Remove standalone numbers
			.replace(/\b\d+\b/g, '')
			// Remove trailing suffixes that might remain
			.replace(/\s+(mg|ml|gm?|mcg|%|iu|u|tab|cap)\.?\s*$/gi, '')
			// Clean up extra whitespace and trim
			.replace(/\s+/g, ' ')
			.trim()
	);
}

export type MedicineSearchResult = {
	brand_name: string;
	dosage_form: string | null;
	strength: string | null;
	generic_name: string | null;
	company: string | null;
	display: string; // Formatted display string
	score: number; // Match score (lower = better)
};

/**
 * Format medicine for display in autocomplete dropdown.
 * Shows: "BrandName DosageForm Strength"
 */
function formatMedicineDisplay(med: Medicine): string {
	const parts = [med.brand_name];
	if (med.dosage_form) parts.push(med.dosage_form);
	if (med.strength) parts.push(med.strength);
	return parts.join(' ');
}

/**
 * Calculate Levenshtein distance between two strings
 */
function levenshteinDistance(a: string, b: string): number {
	const matrix: number[][] = [];
	const aLen = a.length;
	const bLen = b.length;

	if (aLen === 0) return bLen;
	if (bLen === 0) return aLen;

	for (let i = 0; i <= bLen; i++) {
		matrix[i] = [i];
	}
	for (let j = 0; j <= aLen; j++) {
		matrix[0][j] = j;
	}

	for (let i = 1; i <= bLen; i++) {
		for (let j = 1; j <= aLen; j++) {
			const cost = a[j - 1] === b[i - 1] ? 0 : 1;
			matrix[i][j] = Math.min(
				matrix[i - 1][j] + 1, // deletion
				matrix[i][j - 1] + 1, // insertion
				matrix[i - 1][j - 1] + cost // substitution
			);
		}
	}

	return matrix[bLen][aLen];
}

/**
 * Search medicines by name using hybrid fuzzy matching.
 * Combines Fuse.js results with Levenshtein distance for better typo handling.
 * @param query - The search query (will be sanitized)
 * @param limit - Maximum number of results to return
 * @returns Array of matching medicines with scores
 */
export function searchMedicines(query: string, limit = 10): MedicineSearchResult[] {
	if (!fuse || medicinesData.length === 0) {
		return [];
	}

	const sanitized = sanitizeMedicineName(query);
	if (sanitized.length < 2) return [];

	const sanitizedLower = sanitized.toLowerCase();

	// Get Fuse.js results (more than needed for re-scoring)
	const fuseResults = fuse.search(sanitized, { limit: limit * 3 });

	// Also do a direct Levenshtein search on brand names that start similarly
	const levenshteinCandidates: Array<{ item: Medicine; editDistance: number }> = [];
	const firstChar = sanitizedLower[0];

	for (const med of medicinesData) {
		const brandLower = med.brand_name.toLowerCase();
		// Only check medicines starting with same or similar letter
		if (
			brandLower[0] === firstChar ||
			Math.abs(brandLower.charCodeAt(0) - firstChar.charCodeAt(0)) <= 2
		) {
			const editDist = levenshteinDistance(sanitizedLower, brandLower);
			// Only include if edit distance is reasonable (less than half the query length + 2)
			if (editDist <= Math.max(sanitized.length / 2 + 2, 3)) {
				levenshteinCandidates.push({ item: med, editDistance: editDist });
			}
		}
	}

	// Combine and deduplicate results with smart scoring
	const seen = new Map<string, MedicineSearchResult>();

	// Process Levenshtein candidates FIRST - these handle typos better
	// Use a very low score for exact/close matches to prioritize them
	for (const candidate of levenshteinCandidates) {
		const key = `${candidate.item.brand_name}|${candidate.item.dosage_form}|${candidate.item.strength}`;
		// Score: 0 for exact match, scales up with edit distance
		// Multiply by 0.001 to ensure close Levenshtein matches beat Fuse substring matches
		const score = candidate.editDistance * 0.001;

		if (!seen.has(key) || seen.get(key)!.score > score) {
			seen.set(key, {
				brand_name: candidate.item.brand_name,
				dosage_form: candidate.item.dosage_form,
				strength: candidate.item.strength,
				generic_name: candidate.item.generic_name,
				company: candidate.item.company,
				display: formatMedicineDisplay(candidate.item),
				score
			});
		}
	}

	// Add Fuse.js results - these handle substring/partial matches
	// Offset Fuse scores slightly to rank after close Levenshtein matches
	for (const result of fuseResults) {
		const key = `${result.item.brand_name}|${result.item.dosage_form}|${result.item.strength}`;
		// Only add if not already found by Levenshtein (which is more accurate for typos)
		if (!seen.has(key)) {
			// Offset Fuse score: matches with very low Fuse scores (good substring matches)
			// should still rank after close Levenshtein matches
			const fuseScore = (result.score ?? 1) + 0.01;
			seen.set(key, {
				brand_name: result.item.brand_name,
				dosage_form: result.item.dosage_form,
				strength: result.item.strength,
				generic_name: result.item.generic_name,
				company: result.item.company,
				display: formatMedicineDisplay(result.item),
				score: fuseScore
			});
		}
	}

	// Sort by score and return top results
	const combined = Array.from(seen.values());
	combined.sort((a, b) => a.score - b.score);

	return combined.slice(0, limit);
}

/**
 * Get available strengths for a specific medicine brand name.
 * Used for strength field autocomplete after user selects a medicine.
 * @param brandName - The medicine brand name
 * @returns Array of available strength values
 */
export function getStrengthsForBrand(brandName: string): string[] {
	const key = brandName.toLowerCase();
	const strengths = strengthsByBrand.get(key);
	if (!strengths) return [];
	return Array.from(strengths).sort();
}

/**
 * Get unique brand names matching a query (deduplicated).
 * Useful when you just want brand suggestions without duplicate entries
 * for different strengths/forms.
 */
export function searchUniqueBrands(query: string, limit = 10): MedicineSearchResult[] {
	if (!fuse) return [];

	const sanitized = sanitizeMedicineName(query);
	if (sanitized.length < 2) return [];

	// Get more results than needed to account for duplicates
	const results = fuse.search(sanitized, { limit: limit * 3 });

	// Deduplicate by brand_name, keeping the best match for each
	const seen = new Set<string>();
	const unique: MedicineSearchResult[] = [];

	for (const result of results) {
		const key = result.item.brand_name.toLowerCase();
		if (!seen.has(key)) {
			seen.add(key);
			unique.push({
				brand_name: result.item.brand_name,
				dosage_form: result.item.dosage_form,
				strength: result.item.strength,
				generic_name: result.item.generic_name,
				company: result.item.company,
				display: formatMedicineDisplay(result.item),
				score: result.score ?? 1
			});
			if (unique.length >= limit) break;
		}
	}

	return unique;
}
