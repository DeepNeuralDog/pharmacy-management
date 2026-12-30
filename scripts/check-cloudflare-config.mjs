import { readFileSync } from 'node:fs';

const configs = ['wrangler.jsonc', 'wrangler.processor.jsonc'].map((file) => {
	const config = JSON.parse(readFileSync(file, 'utf8'));
	const db = config.d1_databases?.find((binding) => binding.binding === 'DB');
	if (!db?.database_id || db.database_id === 'PLACEHOLDER_DB_ID') {
		throw new Error(`Set the production D1 database_id in ${file} before deploying.`);
	}
	return { file, config, db };
});

if (configs[0].db.database_id !== configs[1].db.database_id) {
	throw new Error('Pages and the processor must use the same D1 database.');
}
if (configs.some(({ config }) => config.r2_buckets?.length)) {
	throw new Error('Image storage uses D1; remove R2 bindings before deploying.');
}
