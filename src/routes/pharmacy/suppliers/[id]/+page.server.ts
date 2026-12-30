import { neon } from '@neondatabase/serverless';
import { error, fail } from '@sveltejs/kit';
import { DATABASE_URL } from '$lib/server/config';
import { getSupplierById, updateSupplier } from '$lib/server/pharmacy';
import type { PageServerLoad, Actions } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ params }) => {
	const id = parseInt(params.id, 10);
	if (isNaN(id)) {
		error(400, 'Invalid supplier ID');
	}

	const supplier = await getSupplierById(sql, id);
	if (!supplier) {
		error(404, 'Supplier not found');
	}

	return {
		supplier
	};
};

export const actions: Actions = {
	update: async ({ params, request }) => {
		const id = parseInt(params.id, 10);
		const formData = await request.formData();

		const name = formData.get('name') as string;
		if (!name) {
			return fail(400, { error: 'Supplier name is required' });
		}

		try {
			await updateSupplier(sql, id, {
				name,
				contactPerson: (formData.get('contactPerson') as string) || null,
				phone: (formData.get('phone') as string) || null,
				email: (formData.get('email') as string) || null,
				address: (formData.get('address') as string) || null,
				paymentTerms: (formData.get('paymentTerms') as string) || null,
				notes: (formData.get('notes') as string) || null,
				status: (formData.get('status') as 'active' | 'inactive') || 'active'
			});

			return { success: true };
		} catch (err) {
			console.error('Error updating supplier:', err);
			return fail(500, { error: 'Failed to update supplier' });
		}
	}
};
