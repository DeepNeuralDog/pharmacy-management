import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { listFinetuningCorrections, deleteFinetuningCorrection } from '$lib/server/db';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.authenticated) {
		redirect(302, '/');
	}

	const corrections = await listFinetuningCorrections();

	return {
		corrections
	};
};

export const actions: Actions = {
	delete: async ({ request, locals }) => {
		if (!locals.authenticated) {
			return fail(401, { error: 'Not authenticated' });
		}

		const formData = await request.formData();
		const id = parseInt(formData.get('id') as string);

		if (isNaN(id)) {
			return fail(400, { error: 'Invalid correction ID' });
		}

		try {
			await deleteFinetuningCorrection(id);
			return { success: true, deletedId: id };
		} catch (err) {
			console.error('[Finetune] Delete error:', err);
			return fail(500, {
				error: err instanceof Error ? err.message : 'Failed to delete correction'
			});
		}
	}
};
