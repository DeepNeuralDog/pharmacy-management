import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	// For now, check basic authentication
	// TODO: Replace with role-based auth once user system is fully implemented
	if (!locals.authenticated) {
		redirect(303, '/');
	}

	return {
		// Pass user info when available
	};
};
