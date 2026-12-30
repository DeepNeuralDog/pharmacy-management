import { getPrescriptionSource } from './src/lib/server/db.js';

async function main() {
	try {
		console.log('Fetching prescription 1...');
		const source = await getPrescriptionSource(1);
		console.log('Got source:', source ? {
			filename: source.upload.filename,
			fileSize: source.upload.fileSize,
			dataLength: source.fileData.length,
		} : 'null');
	} catch (e) {
		console.error('Error:', e);
	}
}

main();
