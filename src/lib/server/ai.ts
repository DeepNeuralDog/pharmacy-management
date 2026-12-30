import type { Model } from './config';

export type AiProviderEnv = {
	GEMINI_API_KEY?: string;
	AI_TIMEOUT_MS?: string;
};

export type ExtractionResult =
	| { status: 'queued'; reason: string }
	| {
			status: 'completed';
			data: Record<string, unknown>;
			usage: {
				inputTokens: number;
				outputTokens: number;
				cachedInputTokens?: number;
				providerCostUsd?: number;
				generationId?: string;
			};
		};

// =============================================================================
// SHARED PROMPT AND SCHEMA
// =============================================================================

const SYSTEM_PROMPT = `You are a strict, highly accurate medical document OCR and data extraction engine. 
Your sole purpose is to transcribe and structure information exactly as it appears on the provided prescription document. You do not diagnose, interpret, infer medical intent, or hallucinate data.

Return EXACTLY ONE valid JSON object matching the provided schema. Output nothing but the JSON. Do not include markdown formatting like \`\`\`json, conversational text, explanations, or extra keys.

Follow these strict extraction rules:

### 1. NULL AND UNCERTAINTY HANDLING
- **Missing Data:** Use exactly \`null\` for unknown or missing scalar values, and \`[]\` for empty lists.
- **Ambiguity:** If handwriting is illegible, conflicting, or highly ambiguous, do NOT guess. Push a descriptive string to the "uncertainFields" array (e.g., "Illegible medicine name starting with 'Amox', dosage unclear").

### 2. CORE TRANSCRIPTION & LANGUAGE RULES
- **No Autocorrecting:** Extract names and terms EXACTLY as written, even if misspelled. Never auto-correct "Amoxcil" to "Amoxicillin". 
- **Language Preservation:** Support English and Bangla (বাংলা). Preserve medicine names in original script.
- **Output Language:** All fields EXCEPT medicine names should be in English. Translate Bangla instructions/frequency to English.
- **Bangla Numerals:** Convert Bangla numerals (১, ২, ৩, ৪, ৫, ৬, ৭, ৮, ৯, ০) to Arabic numerals (1, 2, 3, 4, 5, 6, 7, 8, 9, 0).
- **Crossed-out Text:** Completely ignore any text that has been visibly crossed out, scribbled over, or redacted by the prescriber.

### 3. PATIENT, PRESCRIBER, & CLINICAL BOUNDARIES
- **Patient Info:** Look for combined formats. If you see "25/M", extract age as "25" and sex as "M". Leave exact units (e.g., "2.5 y", "2.5 years").
- **Prescriber Info:** Extract the prescriber's name exactly as written, including any titles or degrees (e.g., "Dr. A. B. C., MBBS, MD").
- **Diagnosis vs. Symptoms:** Do not confuse Chief Complaints (C/C) or On Examination (O/E) findings with the Diagnosis (Dx). Put symptoms like "fever for 3 days" in "otherFindings". Only populate "diagnosis" if a specific disease/condition is stated.

### 4. MEDICATION EXTRACTION RULES
- **One Entry Per Medication:** Do not group separate medications into one entry.

- **doseType:** Extract as one of: 'tablet', 'capsule', 'syrup', 'injection', 'cream', 'ointment', 'drops', 'inhaler', 'suppository', 'powder', 'other'

- **name:** Medicine brand name exactly as written. Preserve original language (English or Bangla).

- **strength:** Extract as NUMBER ONLY (e.g., 500 not "500mg"). 
  - For compound strengths like "Amoxicillin 500mg + Clavulanic acid 125mg", extract the primary/first strength (500).
  - If strength is a range or fraction like "250-500", use the first value (250).
  
- **strengthUnit:** The unit of strength. Use lowercase: "mg", "ml", "g", "mcg", "iu", "%"

- **dosage:** MUST use the standardized pattern format with + separator.
  - Format: "morning+afternoon+night" where each value is: 0, 0.5, 1, 1.5, or 2
  - MUST be one of these exact patterns:
    '0+0+1', '1+0+0', '0+1+0', '1+0+1', '1+1+0', '0+1+1', '1+1+1',
    '2+0+0', '0+0+2', '2+0+2', '2+2+2', '0.5+0+0', '0+0+0.5',
    '0.5+0+0.5', '0.5+0.5+0.5', '1+0+0.5', '0.5+0+1', '1+0.5+1',
    '1+1+0.5', '0.5+1+1', '1.5+0+0', '0+0+1.5', '1.5+0+1.5',
    '1.5+1.5+1.5', '2+0+1', '1+0+2', '2+1+2', '1+2+1', '2+1+1', '1+1+2'
  - Conversion examples:
    - "১+০+১" or "twice daily" → "1+0+1"
    - "১+১+১" or "three times daily" or "TDS" → "1+1+1"
    - "once daily at night" or "০+০+১" → "0+0+1"
    - "once daily in morning" → "1+0+0"
    - "১/২+০+১/২" or "half tablet twice daily" → "0.5+0+0.5"
    - "BD" (bis die/twice daily) → "1+0+1"
    - "OD" (once daily) → "1+0+0" or "0+0+1" based on context
  - If dosage doesn't fit any pattern, use null and add to uncertainFields.

- **frequency:** Human-readable frequency in English (e.g., "twice daily", "every 8 hours", "after meals", "before food")

- **duration:** Extract as INTEGER (number of days).
  - Convert: 1 week = 7, 2 weeks = 14, 1 month = 30
  - "৫ দিন" → 5, "১ সপ্তাহ" → 7
  - If "continue" or indefinite, use null

- **quantity:** Computed field for tablets/capsules ONLY:
  - Formula: quantity = (sum of dosage parts) × duration
  - Example: dosage "1+0+1" (sum=2) × duration 7 = 14
  - For syrups/drops/creams/injections, set quantity to null (bottle/tube-based).

- **route:** Administration route in English (e.g., "oral", "topical", "intravenous", "intramuscular", "sublingual")

- **instructions:** Any special instructions in English (e.g., "take with food", "avoid dairy", "apply on affected area")

- **confidence:** 1.0 if perfectly legible, 0.5 if partially unclear, 0.0 if heavily guessing

### 5. QUANTITY CALCULATION EXAMPLES
| Dosage | Duration | Calculation | Quantity |
|--------|----------|-------------|----------|
| 1+0+1  | 7 days   | 2 × 7       | 14       |
| 1+1+1  | 5 days   | 3 × 5       | 15       |
| 0.5+0+0.5 | 10 days | 1 × 10   | 10       |
| 2+0+2  | 3 days   | 4 × 3       | 12       |

### 6. NOTE
- Always convert Bangla numerals to Arabic numerals in all fields.
- If you are unsure about any field, use null and describe in uncertainFields.
- This output is for pharmacy dispensing and human review.

Ensure all double quotes inside extracted text are properly escaped (e.g., \\") to prevent invalid JSON.`;

const USER_PROMPT = `Extract all factual information visible in this prescription document. Focus on the patient, date, prescriber, diagnosis, medications, instructions, and other findings.`;

/**
 * Dosage patterns enum - all valid combinations of morning+afternoon+night
 * Each position can be: 0, 0.5, 1, 1.5, or 2
 */
const DOSAGE_PATTERNS = [
	// Single dose patterns
	'0+0+1', '1+0+0', '0+1+0',
	// Twice daily patterns
	'1+0+1', '1+1+0', '0+1+1',
	// Three times daily
	'1+1+1',
	// Double dose patterns
	'2+0+0', '0+0+2', '2+0+2', '2+2+2',
	// Half dose patterns
	'0.5+0+0', '0+0+0.5', '0.5+0+0.5', '0.5+0.5+0.5',
	// Mixed half patterns
	'1+0+0.5', '0.5+0+1', '1+0.5+1', '1+1+0.5', '0.5+1+1',
	// 1.5 dose patterns
	'1.5+0+0', '0+0+1.5', '1.5+0+1.5', '1.5+1.5+1.5',
	// Mixed double patterns
	'2+0+1', '1+0+2', '2+1+2', '1+2+1', '2+1+1', '1+1+2'
] as const;

/**
 * Gemini schema - uses nullable property instead of union types
 */
const GEMINI_OUTPUT_SCHEMA = {
	type: 'object',
	properties: {
		patient: {
			type: 'object',
			nullable: true,
			properties: {
				name: { type: 'string', nullable: true },
				age: { type: 'string', nullable: true },
				sex: { type: 'string', nullable: true },
				identifier: { type: 'string', nullable: true }
			},
			required: ['name', 'age', 'sex', 'identifier']
		},
		prescriptionDate: { type: 'string', nullable: true },
		prescriber: { type: 'string', nullable: true },
		diagnosis: { type: 'string', nullable: true },
		medications: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					doseType: {
						type: 'string',
						enum: ['tablet', 'capsule', 'syrup', 'injection', 'cream', 'ointment', 'drops', 'inhaler', 'suppository', 'powder', 'other'],
						nullable: true
					},
					name: { type: 'string', nullable: true },
					strength: { type: 'number', nullable: true },
					strengthUnit: { type: 'string', nullable: true },
					dosage: {
						type: 'string',
						enum: [...DOSAGE_PATTERNS],
						nullable: true
					},
					frequency: { type: 'string', nullable: true },
					duration: { type: 'integer', nullable: true },
					route: { type: 'string', nullable: true },
					quantity: { type: 'integer', nullable: true },
					instructions: { type: 'string', nullable: true },
					confidence: { type: 'number', nullable: true }
				},
				required: ['doseType', 'name', 'strength', 'strengthUnit', 'dosage', 'frequency', 'duration', 'route', 'quantity', 'instructions', 'confidence']
			}
		},
		instructions: { type: 'array', items: { type: 'string' } },
		otherFindings: { type: 'array', items: { type: 'string' } },
		uncertainFields: { type: 'array', items: { type: 'string' } }
	},
	required: [
		'patient',
		'prescriptionDate',
		'prescriber',
		'diagnosis',
		'medications',
		'instructions',
		'otherFindings',
		'uncertainFields'
	]
};

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

function toBase64(bytes: Uint8Array) {
	let binary = '';
	const chunkSize = 0x8000;
	for (let offset = 0; offset < bytes.length; offset += chunkSize) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
	}
	return btoa(binary);
}

/**
 * Parse error details from Gemini API error response
 */
function parseGeminiError(error: unknown): {
	code: number | null;
	status: string | null;
	message: string;
	isRateLimit: boolean;
	isNotFound: boolean;
	retryAfterSeconds: number | null;
} {
	const errorStr = error instanceof Error ? error.message : String(error);
	
	let code: number | null = null;
	let status: string | null = null;
	let retryAfterSeconds: number | null = null;
	
	// Try to parse JSON error
	try {
		const jsonMatch = errorStr.match(/\{[\s\S]*\}/);
		if (jsonMatch) {
			const parsed = JSON.parse(jsonMatch[0]);
			code = parsed.error?.code ?? null;
			status = parsed.error?.status ?? null;
			
			// Extract retry delay
			const retryMatch = errorStr.match(/retry in (\d+(?:\.\d+)?)/i);
			if (retryMatch) {
				retryAfterSeconds = Math.ceil(parseFloat(retryMatch[1]));
			}
		}
	} catch {
		// Ignore parsing errors
	}
	
	const isRateLimit = code === 429 || status === 'RESOURCE_EXHAUSTED' || errorStr.includes('quota');
	const isNotFound = code === 404 || status === 'NOT_FOUND';
	
	return {
		code,
		status,
		message: errorStr,
		isRateLimit,
		isNotFound,
		retryAfterSeconds
	};
}

// =============================================================================
// GEMINI EXTRACTION
// =============================================================================

async function extractWithGeminiInternal(input: {
	imageBase64: string;
	mimeType: string;
	model: string;
	apiKey: string;
	signal?: AbortSignal;
}): Promise<{ data: Record<string, unknown>; usage: { inputTokens: number; outputTokens: number } }> {
	const { GoogleGenAI } = await import('@google/genai');
	
	const requestId = Math.random().toString(36).substring(2, 10);
	const startTime = Date.now();
	
	console.log(`[Gemini:${requestId}] Starting request to model=${input.model}, imageSize=${input.imageBase64.length} chars`);

	const ai = new GoogleGenAI({ apiKey: input.apiKey });

	try {
		const response = await ai.models.generateContent({
			model: input.model,
			contents: [
				{
					role: 'user',
					parts: [
						{
							inlineData: {
								mimeType: input.mimeType,
								data: input.imageBase64
							}
						},
						{ text: USER_PROMPT }
					]
				}
			],
			config: {
				systemInstruction: SYSTEM_PROMPT,
				responseMimeType: 'application/json',
				responseSchema: GEMINI_OUTPUT_SCHEMA
			}
		});

		const latency = Date.now() - startTime;
		const text = response.text;
		
		if (!text) {
			console.error(`[Gemini:${requestId}] ERROR: Empty response from model=${input.model} after ${latency}ms`);
			throw new Error('Gemini returned no content');
		}

		// Parse the JSON response
		let data: Record<string, unknown>;
		try {
			data = JSON.parse(text);
		} catch (e) {
			console.error(`[Gemini:${requestId}] ERROR: JSON parse failed for model=${input.model} after ${latency}ms:`, e);
			console.error(`[Gemini:${requestId}] Raw response (first 500 chars): ${text.substring(0, 500)}`);
			throw new Error(`Failed to parse Gemini response as JSON: ${e}`);
		}

		const usage = {
			inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
			outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0
		};

		console.log(`[Gemini:${requestId}] SUCCESS: model=${input.model}, latency=${latency}ms, tokens=${usage.inputTokens}/${usage.outputTokens}`);

		return { data, usage };
	} catch (error) {
		const latency = Date.now() - startTime;
		const parsed = parseGeminiError(error);
		
		if (parsed.isRateLimit) {
			console.error(`[Gemini:${requestId}] RATE_LIMIT: model=${input.model}, latency=${latency}ms, code=${parsed.code}, retryAfter=${parsed.retryAfterSeconds}s`);
			console.error(`[Gemini:${requestId}] Rate limit details: ${parsed.message.substring(0, 300)}...`);
		} else if (parsed.isNotFound) {
			console.error(`[Gemini:${requestId}] NOT_FOUND: model=${input.model}, latency=${latency}ms - Model may be deprecated or unavailable`);
		} else {
			console.error(`[Gemini:${requestId}] ERROR: model=${input.model}, latency=${latency}ms, code=${parsed.code}, status=${parsed.status}`);
			console.error(`[Gemini:${requestId}] Error details: ${parsed.message.substring(0, 500)}`);
		}
		
		throw error;
	}
}

// =============================================================================
// MAIN EXTRACTION FUNCTION
// =============================================================================

export async function extractPrescription(input: {
	fileData: Uint8Array;
	mimeType: string;
	model: Model;
	providerEnv: AiProviderEnv;
}): Promise<ExtractionResult> {
	console.log(`[AI] Starting extraction with model: ${input.model}, mimeType: ${input.mimeType}, fileSize: ${input.fileData.length}`);

	const apiKey = input.providerEnv.GEMINI_API_KEY;
	if (!apiKey) {
		console.log(`[AI] GEMINI_API_KEY not configured, returning queued`);
		return { status: 'queued', reason: 'GEMINI_API_KEY is not configured' };
	}

	const controller = new AbortController();
	const configuredTimeout = Number(input.providerEnv.AI_TIMEOUT_MS ?? 600_000);
	const timeoutMs = Number.isFinite(configuredTimeout)
		? Math.min(Math.max(configuredTimeout, 30_000), 600_000)
		: 600_000;
	const timeout = setTimeout(() => controller.abort(), timeoutMs);

	try {
		const encoded = toBase64(input.fileData);
		console.log(`[AI] Calling Gemini API`);
		const result = await extractWithGeminiInternal({
			imageBase64: encoded,
			mimeType: input.mimeType,
			model: input.model,
			apiKey,
			signal: controller.signal
		});
		console.log(`[AI] Extraction completed successfully, usage:`, result.usage);
		return { status: 'completed', data: result.data, usage: result.usage };
	} catch (error) {
		console.error(`[AI] Extraction failed:`, error);
		throw error;
	} finally {
		clearTimeout(timeout);
	}
}

// =============================================================================
// EXPORTED GEMINI FUNCTION FOR BENCHMARKING
// =============================================================================

/**
 * Extract prescription data using Gemini API directly with base64 image.
 * Used by the benchmarking system which already has images in base64 format.
 * 
 * @param input.apiKey - Optional API key. If not provided, uses GEMINI_API_KEY from environment.
 */
export async function extractWithGemini(input: {
	imageBase64: string;
	mimeType: string;
	model: string;
	apiKey?: string;
	signal?: AbortSignal;
}): Promise<{ data: Record<string, unknown>; usage: { inputTokens: number; outputTokens: number } }> {
	// Lazy import env to avoid issues in worker context
	let apiKey = input.apiKey;
	if (!apiKey) {
		const { env } = await import('$env/dynamic/private');
		apiKey = env.GEMINI_API_KEY;
	}
	if (!apiKey) {
		throw new Error('GEMINI_API_KEY not configured');
	}
	return extractWithGeminiInternal({ ...input, apiKey });
}
