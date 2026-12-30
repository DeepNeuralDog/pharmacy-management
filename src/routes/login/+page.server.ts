import { neon } from '@neondatabase/serverless';
import { fail, redirect } from '@sveltejs/kit';
import { DATABASE_URL } from '$lib/server/config';
import { authenticateUser } from '$lib/server/auth';
import type { PageServerLoad, Actions } from './$types';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const load: PageServerLoad = async ({ locals }) => {
	// If already authenticated, redirect to pharmacy
	if (locals.authenticated) {
		redirect(303, '/pharmacy');
	}
	return {};
};

export const actions: Actions = {
	default: async ({ request, cookies }) => {
		const formData = await request.formData();
		const username = formData.get('username') as string;
		const password = formData.get('password') as string;

		if (!username || !password) {
			return fail(400, { error: 'Username and password are required', username });
		}

		try {
			const result = await authenticateUser(sql, username, password);

			if (!result) {
				return fail(401, { error: 'Invalid username or password', username });
			}

			// Set session cookie
			cookies.set('pharmacy_session', result.session.token, {
				path: '/',
				httpOnly: true,
				secure: true,
				sameSite: 'lax',
				maxAge: 60 * 60 * 24 * 7 // 7 days
			});

			redirect(303, '/pharmacy');
		} catch (error) {
			console.error('Login error:', error);
			return fail(500, { error: 'An error occurred during login', username });
		}
	}
};
