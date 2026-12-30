import { getRequestEvent } from '$app/server';
import type { D1Database } from '@cloudflare/workers-types';
import { createSql } from './sql';

export function getDb(): D1Database {
	let event;
	try {
		event = getRequestEvent();
	} catch {
		throw new Error('D1 database binding is only available while handling a request.');
	}
	const db = event.platform?.env?.DB;
	if (!db) {
		throw new Error(
			'D1 database binding "DB" is not configured. Add a d1_databases binding named DB in wrangler.jsonc.'
		);
	}
	return db as D1Database;
}

export const sql = createSql(getDb);

export { raw, NOW, parseJson } from './sql';
