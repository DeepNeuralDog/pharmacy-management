import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { listPrescriptionUploads } from '$lib/server/db';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.authenticated) redirect(303, '/');
	return { prescriptions: await listPrescriptionUploads() };
};
