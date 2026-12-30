import type { D1Database } from '@cloudflare/workers-types';

/** A trusted, static SQL fragment. Never construct one from request input. */
export class RawSql {
	constructor(public readonly text: string) {}
}
export const raw = (text: string) => new RawSql(text);
export const NOW = raw("strftime('%Y-%m-%dT%H:%M:%fZ','now')");
export type SqlRow = Record<string, any>;

export function parseJson<T>(value: unknown, fallback: T): T {
	if (value == null) return fallback;
	if (typeof value !== 'string') return value as T;
	try { return JSON.parse(value) as T; } catch { return fallback; }
}

// Compatibility for the PostgreSQL expressions used by this application.
// Queries involving data-modifying CTEs are expressed separately in their callers.
export function sqliteExpressions(query: string): string {
	return query
		.replace(/::(?:INTEGER|int|NUMERIC|TEXT|BIGINT|DATE)\b/gi, '')
		.replace(/\bNOW\(\)\s*-\s*INTERVAL\s+'(\d+) minutes'/gi,
			(_, minutes) => `strftime('%Y-%m-%dT%H:%M:%fZ','now','-${minutes} minutes')`)
		.replace(/\bNOW\(\)/gi, NOW.text)
		.replace(/\bCURRENT_DATE\s*([+-])\s*(\d+)/gi,
			(_, sign, days) => `date('now','${sign}${days} days')`)
		.replace(/\bGREATEST\(/gi, 'max(')
		.replace(/\bILIKE\b/gi, 'LIKE');
}

const jsonColumns = new Set([
	'extracted_data', 'corrected_data', 'ground_truth', 'driving_model_response', 'response',
	'groundTruth', 'drivingModelResponse', 'expiry_alert_days', 'hot_selling_products', 'reorder_suggestions'
]);

function normalizeRow(row: SqlRow): SqlRow {
	for (const key of Object.keys(row)) {
		if (jsonColumns.has(key) && typeof row[key] === 'string') {
			row[key] = parseJson(row[key], null);
		}
	}
	return row;
}

function toSqlParam(value: unknown): string | number | null | ArrayBuffer {
	if (value == null) return null;
	if (typeof value === 'boolean') return Number(value);
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
	if (value instanceof ArrayBuffer) return value;
	if (ArrayBuffer.isView(value)) {
		return new Uint8Array(value.buffer, value.byteOffset, value.byteLength).slice().buffer;
	}
	if (typeof value === 'object') return JSON.stringify(value);
	if (typeof value === 'string' || typeof value === 'number') return value;
	throw new Error('Unsupported SQL parameter');
}

export function createSql(getDb: () => D1Database) {
	return async function sql(strings: TemplateStringsArray, ...values: unknown[]): Promise<SqlRow[]> {
		let query = '';
		const params: ReturnType<typeof toSqlParam>[] = [];
		for (let i = 0; i < strings.length; i++) {
			query += strings[i];
			if (i < values.length) {
				const value = values[i];
				if (value instanceof RawSql) query += value.text;
				else { query += '?'; params.push(toSqlParam(value)); }
			}
		}
		const statement = getDb().prepare(sqliteExpressions(query));
		const result = await (params.length ? statement.bind(...params) : statement).all<SqlRow>();
		return (result.results ?? []).map(normalizeRow);
	};
}
