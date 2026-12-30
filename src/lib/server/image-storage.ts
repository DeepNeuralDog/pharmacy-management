import type { D1Database } from '@cloudflare/workers-types';
import { MAX_COMPRESSED_IMAGE_BYTES } from '../upload-limits';

const CHUNK_BYTES = 256 * 1024;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function bytesToBase64(bytes: Uint8Array): string {
	let binary = '';
	for (let offset = 0; offset < bytes.length; offset += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
	}
	return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
	const binary = atob(value);
	return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

export async function storeImage(db: D1Database, bytes: Uint8Array, prefix: string): Promise<string> {
	if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) {
		throw new Error('Image must be between 1 byte and 10 MB.');
	}
	const key = `${prefix}/${crypto.randomUUID()}`;
	try {
		// Compressed images fit in one row. Larger PDFs and older uploads use small chunks.
		const chunkBytes = bytes.length <= MAX_COMPRESSED_IMAGE_BYTES ? MAX_COMPRESSED_IMAGE_BYTES : CHUNK_BYTES;
		for (let offset = 0; offset < bytes.length; offset += chunkBytes * 4) {
			const statements = [];
			for (let partOffset = offset; partOffset < Math.min(offset + chunkBytes * 4, bytes.length); partOffset += chunkBytes) {
				statements.push(db.prepare('INSERT INTO image_chunks (image_key, part, base64_data) VALUES (?, ?, ?)')
					.bind(key, Math.floor(partOffset / chunkBytes), bytesToBase64(bytes.subarray(partOffset, partOffset + chunkBytes))));
			}
			await db.batch(statements);
		}
		return key;
	} catch (error) {
		await deleteImage(db, key).catch(() => {});
		throw error;
	}
}

export async function loadImage(db: D1Database, key: string): Promise<Uint8Array> {
	const result = await db.prepare('SELECT part, base64_data FROM image_chunks WHERE image_key = ? ORDER BY part')
		.bind(key).all<{ part: number; base64_data: string }>();
	const rows = result.results ?? [];
	if (!rows.length || rows.some((row, index) => row.part !== index)) {
		throw new Error('Image data is missing or incomplete.');
	}
	const parts = rows.map((row) => base64ToBytes(row.base64_data));
	const output = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
	let offset = 0;
	for (const part of parts) { output.set(part, offset); offset += part.length; }
	return output;
}

export async function deleteImage(db: D1Database, key: string): Promise<void> {
	await db.prepare('DELETE FROM image_chunks WHERE image_key = ?').bind(key).run();
}

/** Corrections can share a benchmark image. Remove chunks only after the last reference is gone. */
export async function deleteImageIfUnused(db: D1Database, key: string): Promise<void> {
	await db.prepare(`DELETE FROM image_chunks WHERE image_key = ?
		AND NOT EXISTS (SELECT 1 FROM prescription_uploads WHERE storage_key = ?)
		AND NOT EXISTS (SELECT 1 FROM benchmarks WHERE image_url = ? OR thumbnail_url = ?)
		AND NOT EXISTS (SELECT 1 FROM finetuning_corrections WHERE image_url = ?)`)
		.bind(key, key, key, key, key).run();
}
