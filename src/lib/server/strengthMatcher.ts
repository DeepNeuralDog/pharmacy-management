import type { Product } from './pharmacy';

// ============================================================================
// TYPES
// ============================================================================

export interface ExtractedMedication {
	doseType: string | null;
	name: string | null;
	strength: number | null;
	strengthUnit: string | null;
	dosage: string | null;
	frequency: string | null;
	duration: number | null;
	route: string | null;
	quantity: number | null;
	instructions: string | null;
	confidence: number | null;
}

export interface ParsedStrength {
	value: number;
	unit: string;
}

export type MatchType = 'exact' | 'name_only' | 'none';

export interface MedicationMatch extends ExtractedMedication {
	matchType: MatchType;
	matchedProduct: Product | null;
	computedQuantity: number;
}

// ============================================================================
// STRENGTH PARSING
// ============================================================================

/**
 * Parse strength strings from DB format.
 * Handles various formats:
 * - "500mg"
 * - "4ml/500mg" (compound)
 * - "10mg/5ml" (concentration)
 * - "100 IU"
 * - "0.5%"
 * - "250/125mg" (combined active ingredients)
 */
export function parseStrength(strengthStr: string | null): ParsedStrength[] {
	if (!strengthStr) return [];

	const results: ParsedStrength[] = [];
	
	// Match patterns like: 500mg, 4ml, 100IU, 0.5%, 250mcg
	const regex = /(\d+(?:\.\d+)?)\s*(mg|ml|g|mcg|iu|%|u)/gi;
	let match;

	while ((match = regex.exec(strengthStr)) !== null) {
		results.push({
			value: parseFloat(match[1]),
			unit: match[2].toLowerCase()
		});
	}

	return results;
}

/**
 * Check if extracted strength matches DB strength.
 * Handles various DB formats like "500mg", "4ml/500mg", etc.
 */
export function strengthMatches(
	extractedValue: number | null,
	extractedUnit: string | null,
	dbStrength: string | null
): boolean {
	if (extractedValue === null || !dbStrength) return false;

	const parsed = parseStrength(dbStrength);
	if (parsed.length === 0) return false;

	// Normalize unit for comparison
	const normalizedUnit = extractedUnit?.toLowerCase() || '';

	return parsed.some((p) => {
		// Exact value match required
		if (p.value !== extractedValue) return false;
		// Unit match (if provided) - be lenient if no unit provided
		if (normalizedUnit && p.unit !== normalizedUnit) return false;
		return true;
	});
}

// ============================================================================
// NAME NORMALIZATION
// ============================================================================

/**
 * Normalize medicine name for comparison.
 * Removes common prefixes/suffixes, handles Bangla/English.
 */
export function normalizeMedicineName(name: string | null): string {
	if (!name) return '';

	return name
		.toLowerCase()
		.trim()
		// Remove common dosage form prefixes
		.replace(/^(tab\.?|cap\.?|syp\.?|inj\.?|cr\.?|oint\.?|susp\.?)\s*/i, '')
		// Remove trailing dosage form indicators
		.replace(/\s+(tablet|capsule|syrup|injection|cream|ointment|suspension)s?$/i, '')
		// Normalize whitespace
		.replace(/\s+/g, ' ')
		.trim();
}

// ============================================================================
// QUANTITY CALCULATION
// ============================================================================

/**
 * Valid dosage patterns that can be parsed
 */
export const VALID_DOSAGE_PATTERNS = [
	'0+0+1', '1+0+0', '0+1+0',
	'1+0+1', '1+1+0', '0+1+1',
	'1+1+1',
	'2+0+0', '0+0+2', '2+0+2', '2+2+2',
	'0.5+0+0', '0+0+0.5', '0.5+0+0.5', '0.5+0.5+0.5',
	'1+0+0.5', '0.5+0+1', '1+0.5+1', '1+1+0.5', '0.5+1+1',
	'1.5+0+0', '0+0+1.5', '1.5+0+1.5', '1.5+1.5+1.5',
	'2+0+1', '1+0+2', '2+1+2', '1+2+1', '2+1+1', '1+1+2'
] as const;

export type DosagePattern = typeof VALID_DOSAGE_PATTERNS[number];

/**
 * Parse dosage pattern and return sum of daily doses.
 * Pattern format: "morning+afternoon+night" e.g., "1+0+1"
 */
export function parseDosageSum(dosage: string | null): number {
	if (!dosage) return 0;

	// Validate pattern format
	const parts = dosage.split('+');
	if (parts.length !== 3) return 0;

	const values = parts.map((p) => parseFloat(p.trim()));
	if (values.some((v) => isNaN(v))) return 0;

	return values.reduce((sum, val) => sum + val, 0);
}

/**
 * Calculate quantity from dosage pattern and duration.
 * Only for countable dose types (tablets/capsules).
 * Returns 0 for syrups, creams, etc. (bottle/tube-based).
 */
export function calculateQuantity(
	dosage: string | null,
	duration: number | null,
	doseType: string | null
): number {
	// Skip calculation for non-countable dose types
	if (!dosage || !duration || duration <= 0) return 0;

	const nonCountableTypes = ['syrup', 'drops', 'cream', 'ointment', 'injection', 'inhaler', 'other'];
	if (!doseType || nonCountableTypes.includes(doseType.toLowerCase())) {
		return 0;
	}

	const dailyDose = parseDosageSum(dosage);
	if (dailyDose <= 0) return 0;

	return Math.ceil(dailyDose * duration);
}

// ============================================================================
// PRODUCT MATCHING
// ============================================================================

/**
 * Find matching product from pharmacy inventory for a single medication.
 */
export function matchMedication(
	medication: ExtractedMedication,
	products: Product[]
): MedicationMatch {
	const normalizedName = normalizeMedicineName(medication.name);

	// 1. Try exact match (name + strength)
	const exactMatch = products.find((p) => {
		const pName = normalizeMedicineName(p.brandName);
		const nameMatches =
			pName === normalizedName ||
			p.brandName.toLowerCase() === medication.name?.toLowerCase();

		if (!nameMatches) return false;

		return strengthMatches(medication.strength, medication.strengthUnit, p.strength);
	});

	if (exactMatch) {
		return {
			...medication,
			matchType: 'exact',
			matchedProduct: exactMatch,
			computedQuantity:
				medication.quantity ||
				calculateQuantity(medication.dosage, medication.duration, medication.doseType)
		};
	}

	// 2. Try name-only match (for strength mismatch or generic match)
	const nameMatch = products.find((p) => {
		const pName = normalizeMedicineName(p.brandName);
		const pGeneric = normalizeMedicineName(p.genericName);

		return (
			pName === normalizedName ||
			p.brandName.toLowerCase() === medication.name?.toLowerCase() ||
			(pGeneric && pGeneric === normalizedName)
		);
	});

	if (nameMatch) {
		return {
			...medication,
			matchType: 'name_only',
			matchedProduct: nameMatch,
			computedQuantity:
				medication.quantity ||
				calculateQuantity(medication.dosage, medication.duration, medication.doseType)
		};
	}

	// 3. No match found
	return {
		...medication,
		matchType: 'none',
		matchedProduct: null,
		computedQuantity:
			medication.quantity ||
			calculateQuantity(medication.dosage, medication.duration, medication.doseType)
	};
}

/**
 * Match all medications from prescription against products.
 */
export function matchAllMedications(
	medications: ExtractedMedication[],
	products: Product[]
): MedicationMatch[] {
	return medications.map((med) => matchMedication(med, products));
}

// ============================================================================
// EXPORTS
// ============================================================================

export type { Product };
