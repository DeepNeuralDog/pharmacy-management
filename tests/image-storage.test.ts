import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import type { D1Database } from '@cloudflare/workers-types';
import { storeImage, loadImage, deleteImage, deleteImageIfUnused, MAX_IMAGE_BYTES } from '../src/lib/server/image-storage';

// Exercise the same SQL and chunk encoding against an in-memory SQLite database.
function testDatabase(): D1Database {
	const sqlite = new DatabaseSync(':memory:');
	sqlite.exec(readFileSync('migrations/0001_initial.sql', 'utf8'));
	sqlite.exec(readFileSync('migrations/0002_image_chunks.sql', 'utf8'));
	function prepare(query: string, values: (string | number | null)[] = []) {
		return {
			bind: (...params: (string | number | null)[]) => prepare(query, params),
			all: async () => ({ results: sqlite.prepare(query).all(...values) }),
			run: async () => sqlite.prepare(query).run(...values)
		};
	}
	return {
		prepare,
		batch: async (statements: ReturnType<typeof prepare>[]) => {
			sqlite.exec('BEGIN');
			try {
				const results = await Promise.all(statements.map((statement) => statement.run()));
				sqlite.exec('COMMIT');
				return results;
			} catch (error) {
				sqlite.exec('ROLLBACK');
				throw error;
			}
		}
	} as unknown as D1Database;
}

test('multi-chunk images round trip and can be removed', async () => {
	const db = testDatabase();
	const bytes = Uint8Array.from({ length: 3 * 1024 * 1024 + 17 }, (_, index) => index % 251);
	const key = await storeImage(db, bytes, 'prescriptions');
	assert.deepEqual(await loadImage(db, key), bytes);
	await deleteImage(db, key);
	await assert.rejects(loadImage(db, key), /missing or incomplete/);
});

test('empty and oversized uploads are rejected', async () => {
	const db = testDatabase();
	await assert.rejects(storeImage(db, new Uint8Array(), 'prescriptions'), /between/);
	await assert.rejects(storeImage(db, new Uint8Array(MAX_IMAGE_BYTES + 1), 'prescriptions'), /between/);
});

test('shared benchmark images survive until their last reference is removed', async () => {
	const db = testDatabase();
	const key = await storeImage(db, new Uint8Array([1, 2, 3]), 'benchmarks');
	await db.prepare(`INSERT INTO benchmarks (image_url, mime_type, original_resolution, stored_resolution)
		VALUES (?, 'image/png', '1x1', '1x1')`).bind(key).run();
	await deleteImageIfUnused(db, key);
	assert.deepEqual(await loadImage(db, key), new Uint8Array([1, 2, 3]));
	await db.prepare('DELETE FROM benchmarks WHERE image_url = ?').bind(key).run();
	await deleteImageIfUnused(db, key);
	await assert.rejects(loadImage(db, key), /missing or incomplete/);
});

test('compressed-size images occupy a single D1 row', async () => {
	const db = testDatabase();
	const bytes = new Uint8Array(1_350_000).fill(42);
	const key = await storeImage(db, bytes, 'prescriptions');
	const rows = await db.prepare('SELECT length(base64_data) AS size FROM image_chunks WHERE image_key = ?')
		.bind(key).all<{ size: number }>();
	assert.equal(rows.results.length, 1);
	assert.equal(rows.results[0].size, 1_800_000);
	assert.deepEqual(await loadImage(db, key), bytes);
});
