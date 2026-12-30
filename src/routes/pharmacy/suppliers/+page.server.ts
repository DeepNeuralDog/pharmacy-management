import { neon } from '@neondatabase/serverless';
import { fail } from '@sveltejs/kit';
import { DATABASE_URL } from '$lib/server/config';
import { getSuppliers, createSupplier, deleteSupplier } from '$lib/server/pharmacy';
import type { PageServerLoad, Actions } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ url }) => {
	const status = (url.searchParams.get('status') as 'active' | 'inactive' | 'all') || 'all';

	const suppliers = await getSuppliers(sql, status);

	return {
		suppliers,
		filters: { status }
	};
};

export const actions: Actions = {
	create: async ({ request }) => {
		const formData = await request.formData();

		const name = formData.get('name') as string;
		if (!name) {
			return fail(400, { error: 'Supplier name is required' });
		}

		try {
			const supplier = await createSupplier(sql, {
				name,
				contactPerson: (formData.get('contactPerson') as string) || null,
				phone: (formData.get('phone') as string) || null,
				email: (formData.get('email') as string) || null,
				address: (formData.get('address') as string) || null,
				paymentTerms: (formData.get('paymentTerms') as string) || null,
				notes: (formData.get('notes') as string) || null,
				status: (formData.get('status') as 'active' | 'inactive') || 'active'
			});

			return { success: true, supplier };
		} catch (error) {
			console.error('Error creating supplier:', error);
			return fail(500, { error: 'Failed to create supplier' });
		}
	},

	delete: async ({ request }) => {
		const formData = await request.formData();
		const id = parseInt(formData.get('id') as string, 10);

		if (!id) {
			return fail(400, { error: 'Supplier ID is required' });
		}

		try {
			await deleteSupplier(sql, id);
			return { success: true, deleted: id };
		} catch (error) {
			console.error('Error deleting supplier:', error);
			return fail(500, { error: 'Failed to delete supplier' });
		}
	}
};
