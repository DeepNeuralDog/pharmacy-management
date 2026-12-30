/**
 * Loss calculation for prescription extraction benchmarking.
 * All loss values are between 0 (perfect match) and 1 (complete mismatch).
 */

// @ts-ignore - munkres-js doesn't have types
import munkres from 'munkres-js';

/**
 * Calculate Levenshtein distance between two strings
 */
function levenshteinDistance(a: string, b: string): number {
	const matrix: number[][] = [];
	for (let i = 0; i <= a.length; i++) matrix[i] = [i];
	for (let j = 0; j <= b.length; j++) matrix[0][j] = j;

	for (let i = 1; i <= a.length; i++) {
		for (let j = 1; j <= b.length; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			matrix[i][j] = Math.min(
				matrix[i - 1][j] + 1,
				matrix[i][j - 1] + 1,
				matrix[i - 1][j - 1] + cost
			);
		}
	}
	return matrix[a.length][b.length];
}

/**
 * Normalized string loss (0-1)
 */
export function stringLoss(predicted: string | null | undefined, actual: string | null | undefined): number {
	// Both null/undefined = perfect match
	if ((actual === null || actual === undefined) && (predicted === null || predicted === undefined)) return 0;
	// One null/undefined = complete mismatch
	if (actual === null || actual === undefined || predicted === null || predicted === undefined) return 1;
	// Both empty = perfect match
	if (actual === '' && predicted === '') return 0;
	// One empty = complete mismatch
	if (actual === '' || predicted === '') return 1;

	const predNorm = predicted.toLowerCase().trim();
	const actualNorm = actual.toLowerCase().trim();

	if (predNorm === actualNorm) return 0;

	const distance = levenshteinDistance(predNorm, actualNorm);
	const maxLen = Math.max(predNorm.length, actualNorm.length);
	return Math.min(1, distance / maxLen);
}

export interface PatientSubWeights {
	name: number;
	age: number;
	sex: number;
	identifier: number;
}

export interface PatientLossResult {
	total: number;
	name: number;
	age: number;
	sex: number;
	identifier: number;
}

/**
 * Patient object loss with sub-field breakdown
 */
export function patientLoss(
	predicted: any,
	actual: any,
	subWeights: PatientSubWeights
): PatientLossResult {
	if (!actual && !predicted) {
		return { total: 0, name: 0, age: 0, sex: 0, identifier: 0 };
	}
	if (!actual || !predicted) {
		return { total: 1, name: 1, age: 1, sex: 1, identifier: 1 };
	}

	const losses = {
		name: stringLoss(predicted?.name, actual?.name),
		age: stringLoss(predicted?.age, actual?.age),
		sex: stringLoss(predicted?.sex, actual?.sex),
		identifier: stringLoss(predicted?.identifier, actual?.identifier)
	};

	// Normalize weights
	const totalWeight = subWeights.name + subWeights.age + subWeights.sex + subWeights.identifier;
	const total =
		(losses.name * subWeights.name +
			losses.age * subWeights.age +
			losses.sex * subWeights.sex +
			losses.identifier * subWeights.identifier) /
		totalWeight;

	return { total, ...losses };
}

export interface MedicationSubWeights {
	name: number;
	strength: number;
	dosage: number;
	frequency: number;
	duration: number;
}

export interface MedicationLossResult {
	total: number;
	name: number;
	strength: number;
	dosage: number;
	frequency: number;
	duration: number;
}

/**
 * Single medication item loss
 */
function medicationItemLoss(
	predicted: any,
	actual: any,
	subWeights: MedicationSubWeights
): MedicationLossResult {
	const losses = {
		name: stringLoss(predicted?.name, actual?.name),
		strength: stringLoss(predicted?.strength, actual?.strength),
		dosage: stringLoss(predicted?.dosage, actual?.dosage),
		frequency: stringLoss(predicted?.frequency, actual?.frequency),
		duration: stringLoss(predicted?.duration, actual?.duration)
	};

	const totalWeight =
		subWeights.name +
		subWeights.strength +
		subWeights.dosage +
		subWeights.frequency +
		subWeights.duration;
	const total =
		(losses.name * subWeights.name +
			losses.strength * subWeights.strength +
			losses.dosage * subWeights.dosage +
			losses.frequency * subWeights.frequency +
			losses.duration * subWeights.duration) /
		totalWeight;

	return { total, ...losses };
}

/**
 * Medications array loss with Hungarian matching algorithm
 */
export function medicationsLoss(
	predicted: any[],
	actual: any[],
	subWeights: MedicationSubWeights
): MedicationLossResult {
	if (!actual?.length && !predicted?.length) {
		return { total: 0, name: 0, strength: 0, dosage: 0, frequency: 0, duration: 0 };
	}
	if (!actual?.length || !predicted?.length) {
		return { total: 1, name: 1, strength: 1, dosage: 1, frequency: 1, duration: 1 };
	}

	// Build cost matrix based on medication name similarity
	const costMatrix: number[][] = predicted.map((pred) =>
		actual.map((act) => stringLoss(pred?.name, act?.name))
	);

	// Use Hungarian algorithm for optimal assignment
	// munkres expects a square matrix or handles rectangular
	let assignments: [number, number][];
	try {
		assignments = munkres(costMatrix);
	} catch (e) {
		// Fallback to greedy matching if munkres fails
		assignments = [];
		const usedActual = new Set<number>();
		for (let i = 0; i < predicted.length; i++) {
			let bestJ = -1;
			let bestCost = Infinity;
			for (let j = 0; j < actual.length; j++) {
				if (!usedActual.has(j) && costMatrix[i][j] < bestCost) {
					bestCost = costMatrix[i][j];
					bestJ = j;
				}
			}
			if (bestJ !== -1) {
				assignments.push([i, bestJ]);
				usedActual.add(bestJ);
			}
		}
	}

	// Calculate losses for matched pairs
	const subLosses = { name: 0, strength: 0, dosage: 0, frequency: 0, duration: 0 };
	let matchedCount = 0;

	for (const [predIdx, actualIdx] of assignments) {
		const itemLoss = medicationItemLoss(predicted[predIdx], actual[actualIdx], subWeights);
		subLosses.name += itemLoss.name;
		subLosses.strength += itemLoss.strength;
		subLosses.dosage += itemLoss.dosage;
		subLosses.frequency += itemLoss.frequency;
		subLosses.duration += itemLoss.duration;
		matchedCount++;
	}

	// Penalty for count mismatch
	const countDiff = Math.abs(predicted.length - actual.length);
	const countPenalty = countDiff * 0.3; // Each missing/extra med adds 0.3 to loss

	// Average sub-losses
	const divisor = Math.max(matchedCount, 1);
	const avgSubLosses = {
		name: subLosses.name / divisor,
		strength: subLosses.strength / divisor,
		dosage: subLosses.dosage / divisor,
		frequency: subLosses.frequency / divisor,
		duration: subLosses.duration / divisor
	};

	// Calculate total
	const totalWeight =
		subWeights.name +
		subWeights.strength +
		subWeights.dosage +
		subWeights.frequency +
		subWeights.duration;
	const total = Math.min(
		1,
		(avgSubLosses.name * subWeights.name +
			avgSubLosses.strength * subWeights.strength +
			avgSubLosses.dosage * subWeights.dosage +
			avgSubLosses.frequency * subWeights.frequency +
			avgSubLosses.duration * subWeights.duration) /
			totalWeight +
			countPenalty
	);

	return { total, ...avgSubLosses };
}

export interface BenchmarkWeights {
	// Main field weights
	patient: number;
	prescriber: number;
	prescriptionDate: number;
	diagnosis: number;
	medications: number;
	// Patient sub-field weights
	patientName: number;
	patientAge: number;
	patientSex: number;
	patientIdentifier: number;
	// Medication sub-field weights
	medName: number;
	medStrength: number;
	medDosage: number;
	medFrequency: number;
	medDuration: number;
}

export interface BenchmarkLossResult {
	total: number;
	patient: number;
	prescriber: number;
	prescriptionDate: number;
	diagnosis: number;
	medications: number;
	// Sub-fields
	patientName: number;
	patientAge: number;
	patientSex: number;
	patientIdentifier: number;
	medName: number;
	medStrength: number;
	medDosage: number;
	medFrequency: number;
	medDuration: number;
}

/**
 * Calculate full benchmark loss with all field breakdowns
 */
export function calculateBenchmarkLoss(
	response: Record<string, any>,
	groundTruth: Record<string, any>,
	weights: BenchmarkWeights
): BenchmarkLossResult {
	// Patient sub-field losses
	const patientResult = patientLoss(response.patient, groundTruth.patient, {
		name: weights.patientName,
		age: weights.patientAge,
		sex: weights.patientSex,
		identifier: weights.patientIdentifier
	});

	// Simple string field losses
	const prescriberLoss = stringLoss(response.prescriber, groundTruth.prescriber);
	const dateLoss = stringLoss(response.prescriptionDate, groundTruth.prescriptionDate);
	const diagnosisLoss = stringLoss(response.diagnosis, groundTruth.diagnosis);

	// Medications loss
	const medsResult = medicationsLoss(response.medications ?? [], groundTruth.medications ?? [], {
		name: weights.medName,
		strength: weights.medStrength,
		dosage: weights.medDosage,
		frequency: weights.medFrequency,
		duration: weights.medDuration
	});

	// Calculate total weighted loss
	const totalWeight =
		weights.patient +
		weights.prescriber +
		weights.prescriptionDate +
		weights.diagnosis +
		weights.medications;
	const total =
		(patientResult.total * weights.patient +
			prescriberLoss * weights.prescriber +
			dateLoss * weights.prescriptionDate +
			diagnosisLoss * weights.diagnosis +
			medsResult.total * weights.medications) /
		totalWeight;

	return {
		total,
		patient: patientResult.total,
		prescriber: prescriberLoss,
		prescriptionDate: dateLoss,
		diagnosis: diagnosisLoss,
		medications: medsResult.total,
		patientName: patientResult.name,
		patientAge: patientResult.age,
		patientSex: patientResult.sex,
		patientIdentifier: patientResult.identifier,
		medName: medsResult.name,
		medStrength: medsResult.strength,
		medDosage: medsResult.dosage,
		medFrequency: medsResult.frequency,
		medDuration: medsResult.duration
	};
}

/**
 * Get default benchmark weights
 */
export function getDefaultWeights(): BenchmarkWeights {
	return {
		patient: 0.25,
		prescriber: 0.2,
		prescriptionDate: 0.2,
		diagnosis: 0.1,
		medications: 0.25,
		patientName: 0.5,
		patientAge: 0.2,
		patientSex: 0.15,
		patientIdentifier: 0.15,
		medName: 0.4,
		medStrength: 0.2,
		medDosage: 0.15,
		medFrequency: 0.15,
		medDuration: 0.1
	};
}
