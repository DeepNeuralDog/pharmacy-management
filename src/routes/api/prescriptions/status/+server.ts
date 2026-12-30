import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listPrescriptionUploads } from '$lib/server/db';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.authenticated) return new Response('Unauthorized', { status: 401 });

	return json(
		{ prescriptions: await listPrescriptionUploads() },
		{ headers: { 'Cache-Control': 'private, no-store' } }
	);
};
