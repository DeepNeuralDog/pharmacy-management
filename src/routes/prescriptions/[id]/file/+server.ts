import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPrescriptionSource } from '$lib/server/db';

export const GET: RequestHandler = async ({ locals, params, platform }) => {
	if (!locals.authenticated) return new Response('Unauthorized', { status: 401 });

	const id = Number(params.id);
	if (!Number.isSafeInteger(id) || id <= 0) error(404, 'Prescription not found');

	const source = await getPrescriptionSource(id, platform);
	if (!source) error(404, 'Prescription not found');

	const filename = source.upload.filename.replace(/["\r\n]/g, '_');
	return new Response(source.fileData as any, {
		headers: {
			'Content-Type': source.upload.mimeType,
			'Content-Disposition': `inline; filename="${filename}"`,
			'Cache-Control': 'private, no-store'
		}
	});
};
