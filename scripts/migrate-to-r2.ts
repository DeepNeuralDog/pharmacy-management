/**
 * Migration script to move image data from PostgreSQL to Cloudflare R2.
 * 
 * This script migrates:
 * 1. prescription_uploads.original_data (BYTEA) -> R2, stores URL in storage_key
 * 2. benchmarks.image_base64 (TEXT) -> R2, stores URL in image_url
 * 3. benchmarks.thumbnail_base64 (TEXT) -> R2, stores URL in thumbnail_url
 * 4. finetuning_corrections.image_data (BYTEA) -> R2, stores URL in image_url
 * 
 * Usage:
 *   # Dry run (shows what would be migrated)
 *   npx tsx scripts/migrate-to-r2.ts --dry-run
 * 
 *   # Run migration (uploads to R2, updates URLs)
 *   npx tsx scripts/migrate-to-r2.ts
 * 
 *   # Run migration and clear original data from DB
 *   npx tsx scripts/migrate-to-r2.ts --clear-db
 * 
 *   # Migrate specific table only
 *   npx tsx scripts/migrate-to-r2.ts --table=prescriptions
 *   npx tsx scripts/migrate-to-r2.ts --table=benchmarks
 *   npx tsx scripts/migrate-to-r2.ts --table=finetuning
 * 
 * Prerequisites:
 *   1. Create R2 bucket: npx wrangler r2 bucket create prescription-uploads
 *   2. Set DATABASE_URL in .env or environment
 *   3. Authenticate with Cloudflare: npx wrangler login
 *   4. Run schema migration first: npm run db:push
 */

import 'dotenv/config';
import { neon } from '@neondatabase/serverless';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
	console.error('ERROR: DATABASE_URL environment variable is not set.');
	process.exit(1);
}

const sql = neon(DATABASE_URL);
const BUCKET_NAME = 'prescription-uploads';

// ============================================================================
// Types
// ============================================================================

interface PrescriptionRow {
	id: number;
	filename: string;
	mime_type: string;
	file_size: number;
	original_data: string; // Base64 encoded
	created_at: string;
}

interface BenchmarkRow {
	id: number;
	image_base64: string;
	thumbnail_base64: string;
	mime_type: string;
	created_at: string;
}

interface FinetuningRow {
	id: number;
	prescription_id: number;
	image_data: string; // Base64 encoded
	image_mime_type: string;
	created_at: string;
}

// ============================================================================
// Utility Functions
// ============================================================================

function base64ToUint8Array(base64: string): Uint8Array {
	// Handle data URL prefix if present
	const cleanBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
	const binary = atob(cleanBase64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

function estimateBase64Size(base64: string): number {
	const cleanBase64 = base64.includes(',') ? base64.split(',')[1] : base64;
	return Math.ceil(cleanBase64.length * 0.75);
}

async function uploadToR2(storageKey: string, data: Uint8Array, mimeType: string): Promise<void> {
	const { execSync } = await import('child_process');
	const fs = await import('fs');
	const path = await import('path');
	const os = await import('os');
	
	const tempFile = path.join(os.tmpdir(), `r2-upload-${Date.now()}.bin`);
	fs.writeFileSync(tempFile, data);
	
	try {
		// IMPORTANT: --remote flag uploads to actual Cloudflare R2, not local emulator
		execSync(`npx wrangler r2 object put ${BUCKET_NAME}/${storageKey} --file="${tempFile}" --content-type="${mimeType}" --remote`, {
			stdio: 'inherit'
		});
	} finally {
		fs.unlinkSync(tempFile);
	}
}

// ============================================================================
// Prescription Uploads Migration
// ============================================================================

async function getPrescriptionsToMigrate(): Promise<PrescriptionRow[]> {
	console.log('Querying prescription_uploads to migrate...');
	const rows = await sql`
		SELECT id, filename, mime_type, file_size, 
			encode(original_data, 'base64') AS original_data,
			created_at
		FROM prescription_uploads
		WHERE original_data IS NOT NULL
			AND (storage_key IS NULL OR storage_key = '')
		ORDER BY id
	`;
	return rows as unknown as PrescriptionRow[];
}

async function updatePrescriptionStorageKey(id: number, storageKey: string): Promise<void> {
	await sql`
		UPDATE prescription_uploads
		SET storage_key = ${storageKey}, updated_at = NOW()
		WHERE id = ${id}
	`;
}

async function clearPrescriptionOriginalData(id: number): Promise<void> {
	await sql`
		UPDATE prescription_uploads
		SET original_data = NULL, updated_at = NOW()
		WHERE id = ${id}
	`;
}

async function migratePrescriptions(dryRun: boolean, clearDb: boolean): Promise<{ success: number; error: number; size: number }> {
	console.log('\n' + '='.repeat(60));
	console.log('MIGRATING: prescription_uploads');
	console.log('='.repeat(60));
	
	const uploads = await getPrescriptionsToMigrate();
	
	if (uploads.length === 0) {
		console.log('No prescription uploads to migrate.');
		return { success: 0, error: 0, size: 0 };
	}
	
	console.log(`Found ${uploads.length} prescription uploads to migrate.\n`);
	
	let totalSize = 0, successCount = 0, errorCount = 0;
	
	for (const upload of uploads) {
		const storageKey = `prescriptions/${new Date(upload.created_at).getTime()}-${upload.filename.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
		const sizeKB = Math.round(upload.file_size / 1024);
		totalSize += upload.file_size;
		
		console.log(`[${upload.id}] ${upload.filename} (${sizeKB} KB)`);
		console.log(`    -> ${storageKey}`);
		
		if (dryRun) {
			console.log('    (skipped - dry run)');
			successCount++;
			continue;
		}
		
		try {
			const fileData = base64ToUint8Array(upload.original_data);
			
			console.log('    Uploading to R2...');
			await uploadToR2(storageKey, fileData, upload.mime_type);
			
			console.log('    Updating database...');
			await updatePrescriptionStorageKey(upload.id, storageKey);
			
			if (clearDb) {
				console.log('    Clearing original_data...');
				await clearPrescriptionOriginalData(upload.id);
			}
			
			console.log('    Done!');
			successCount++;
		} catch (error) {
			console.error(`    ERROR: ${error instanceof Error ? error.message : error}`);
			errorCount++;
		}
		console.log('');
	}
	
	return { success: successCount, error: errorCount, size: totalSize };
}

// ============================================================================
// Benchmarks Migration
// ============================================================================

async function getBenchmarksToMigrate(): Promise<BenchmarkRow[]> {
	console.log('Querying benchmarks to migrate...');
	const rows = await sql`
		SELECT id, image_base64, thumbnail_base64, mime_type, created_at
		FROM benchmarks
		WHERE image_base64 IS NOT NULL
			AND (image_url IS NULL OR image_url = '')
		ORDER BY id
	`;
	return rows as unknown as BenchmarkRow[];
}

async function updateBenchmarkUrls(id: number, imageUrl: string, thumbnailUrl: string): Promise<void> {
	await sql`
		UPDATE benchmarks
		SET image_url = ${imageUrl}, thumbnail_url = ${thumbnailUrl}, updated_at = NOW()
		WHERE id = ${id}
	`;
}

async function clearBenchmarkBase64(id: number): Promise<void> {
	await sql`
		UPDATE benchmarks
		SET image_base64 = NULL, thumbnail_base64 = NULL, updated_at = NOW()
		WHERE id = ${id}
	`;
}

async function migrateBenchmarks(dryRun: boolean, clearDb: boolean): Promise<{ success: number; error: number; size: number }> {
	console.log('\n' + '='.repeat(60));
	console.log('MIGRATING: benchmarks');
	console.log('='.repeat(60));
	
	const benchmarks = await getBenchmarksToMigrate();
	
	if (benchmarks.length === 0) {
		console.log('No benchmarks to migrate.');
		return { success: 0, error: 0, size: 0 };
	}
	
	console.log(`Found ${benchmarks.length} benchmarks to migrate.\n`);
	
	let totalSize = 0, successCount = 0, errorCount = 0;
	
	for (const benchmark of benchmarks) {
		const timestamp = new Date(benchmark.created_at).getTime();
		const imageKey = `benchmarks/${timestamp}-${benchmark.id}-image`;
		const thumbnailKey = `benchmarks/${timestamp}-${benchmark.id}-thumb`;
		
		const imageSize = estimateBase64Size(benchmark.image_base64);
		const thumbSize = estimateBase64Size(benchmark.thumbnail_base64);
		totalSize += imageSize + thumbSize;
		
		console.log(`[${benchmark.id}] Benchmark (${Math.round(imageSize / 1024)} KB image, ${Math.round(thumbSize / 1024)} KB thumb)`);
		console.log(`    -> ${imageKey}`);
		console.log(`    -> ${thumbnailKey}`);
		
		if (dryRun) {
			console.log('    (skipped - dry run)');
			successCount++;
			continue;
		}
		
		try {
			// Upload image
			console.log('    Uploading image to R2...');
			const imageData = base64ToUint8Array(benchmark.image_base64);
			await uploadToR2(imageKey, imageData, benchmark.mime_type);
			
			// Upload thumbnail
			console.log('    Uploading thumbnail to R2...');
			const thumbData = base64ToUint8Array(benchmark.thumbnail_base64);
			await uploadToR2(thumbnailKey, thumbData, benchmark.mime_type);
			
			// Update database
			console.log('    Updating database...');
			await updateBenchmarkUrls(benchmark.id, imageKey, thumbnailKey);
			
			if (clearDb) {
				console.log('    Clearing base64 data...');
				await clearBenchmarkBase64(benchmark.id);
			}
			
			console.log('    Done!');
			successCount++;
		} catch (error) {
			console.error(`    ERROR: ${error instanceof Error ? error.message : error}`);
			errorCount++;
		}
		console.log('');
	}
	
	return { success: successCount, error: errorCount, size: totalSize };
}

// ============================================================================
// Finetuning Corrections Migration
// ============================================================================

async function getFinetuningToMigrate(): Promise<FinetuningRow[]> {
	console.log('Querying finetuning_corrections to migrate...');
	const rows = await sql`
		SELECT id, prescription_id, 
			encode(image_data, 'base64') AS image_data,
			image_mime_type, created_at
		FROM finetuning_corrections
		WHERE image_data IS NOT NULL
			AND (image_url IS NULL OR image_url = '')
		ORDER BY id
	`;
	return rows as unknown as FinetuningRow[];
}

async function updateFinetuningUrl(id: number, imageUrl: string): Promise<void> {
	await sql`
		UPDATE finetuning_corrections
		SET image_url = ${imageUrl}
		WHERE id = ${id}
	`;
}

async function clearFinetuningImageData(id: number): Promise<void> {
	await sql`
		UPDATE finetuning_corrections
		SET image_data = NULL
		WHERE id = ${id}
	`;
}

async function migrateFinetuning(dryRun: boolean, clearDb: boolean): Promise<{ success: number; error: number; size: number }> {
	console.log('\n' + '='.repeat(60));
	console.log('MIGRATING: finetuning_corrections');
	console.log('='.repeat(60));
	
	const corrections = await getFinetuningToMigrate();
	
	if (corrections.length === 0) {
		console.log('No finetuning corrections to migrate.');
		return { success: 0, error: 0, size: 0 };
	}
	
	console.log(`Found ${corrections.length} finetuning corrections to migrate.\n`);
	
	let totalSize = 0, successCount = 0, errorCount = 0;
	
	for (const correction of corrections) {
		const timestamp = new Date(correction.created_at).getTime();
		const imageKey = `finetuning/${timestamp}-${correction.id}-p${correction.prescription_id}`;
		
		const imageSize = estimateBase64Size(correction.image_data);
		totalSize += imageSize;
		
		console.log(`[${correction.id}] Finetuning correction for prescription ${correction.prescription_id} (${Math.round(imageSize / 1024)} KB)`);
		console.log(`    -> ${imageKey}`);
		
		if (dryRun) {
			console.log('    (skipped - dry run)');
			successCount++;
			continue;
		}
		
		try {
			console.log('    Uploading to R2...');
			const imageData = base64ToUint8Array(correction.image_data);
			await uploadToR2(imageKey, imageData, correction.image_mime_type);
			
			console.log('    Updating database...');
			await updateFinetuningUrl(correction.id, imageKey);
			
			if (clearDb) {
				console.log('    Clearing image_data...');
				await clearFinetuningImageData(correction.id);
			}
			
			console.log('    Done!');
			successCount++;
		} catch (error) {
			console.error(`    ERROR: ${error instanceof Error ? error.message : error}`);
			errorCount++;
		}
		console.log('');
	}
	
	return { success: successCount, error: errorCount, size: totalSize };
}

// ============================================================================
// Main
// ============================================================================

async function main() {
	const args = process.argv.slice(2);
	const dryRun = args.includes('--dry-run');
	const clearDb = args.includes('--clear-db');
	const tableArg = args.find(a => a.startsWith('--table='));
	const table = tableArg ? tableArg.split('=')[1] : 'all';
	
	console.log('='.repeat(60));
	console.log('R2 Migration Script');
	console.log('='.repeat(60));
	console.log(`Mode: ${dryRun ? 'DRY RUN (no changes)' : 'LIVE'}`);
	console.log(`Clear DB after migration: ${clearDb ? 'YES' : 'NO'}`);
	console.log(`Tables: ${table}`);
	
	const results: { [key: string]: { success: number; error: number; size: number } } = {};
	
	if (table === 'all' || table === 'prescriptions') {
		results.prescriptions = await migratePrescriptions(dryRun, clearDb);
	}
	
	if (table === 'all' || table === 'benchmarks') {
		results.benchmarks = await migrateBenchmarks(dryRun, clearDb);
	}
	
	if (table === 'all' || table === 'finetuning') {
		results.finetuning = await migrateFinetuning(dryRun, clearDb);
	}
	
	// Summary
	console.log('\n' + '='.repeat(60));
	console.log('MIGRATION SUMMARY');
	console.log('='.repeat(60));
	
	let totalSuccess = 0, totalError = 0, totalSize = 0;
	
	for (const [tableName, result] of Object.entries(results)) {
		console.log(`\n${tableName}:`);
		console.log(`  Successful: ${result.success}`);
		console.log(`  Errors: ${result.error}`);
		console.log(`  Size: ${(result.size / 1024 / 1024).toFixed(2)} MB`);
		totalSuccess += result.success;
		totalError += result.error;
		totalSize += result.size;
	}
	
	console.log(`\nTOTAL:`);
	console.log(`  Successful: ${totalSuccess}`);
	console.log(`  Errors: ${totalError}`);
	console.log(`  Size: ${(totalSize / 1024 / 1024).toFixed(2)} MB`);
	
	if (dryRun) {
		console.log('\nThis was a dry run. No changes were made.');
		console.log('Run without --dry-run to perform the migration.');
	} else if (!clearDb && totalSuccess > 0) {
		console.log('\nFiles have been uploaded to R2 and URLs have been set.');
		console.log('The original data columns still contain the data.');
		console.log('Run with --clear-db to remove original data from the database.');
	}
}

main().catch((error) => {
	console.error('Fatal error:', error);
	process.exit(1);
});
