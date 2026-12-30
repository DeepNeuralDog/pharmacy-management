import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPrescriptionUpload, getPrescriptionVersion } from '$lib/server/db';

export const GET: RequestHandler = async ({ locals, params, url }) => {
	if (!locals.authenticated) return new Response('Unauthorized', { status: 401 });

	const id = Number(params.id);
	if (!Number.isSafeInteger(id) || id <= 0) return new Response('Not found', { status: 404 });

	const upload = await getPrescriptionUpload(id);
	if (!upload) return new Response('Not found', { status: 404 });

	const requestedVersion = Number(url.searchParams.get('version') ?? upload.currentVersion);
	const version = await getPrescriptionVersion(id, requestedVersion);
	if (!version) return new Response('Not found', { status: 404 });

	return json(
		{ upload, version },
		{ headers: { 'Cache-Control': 'private, no-store' } }
	);
};
