import type { Handle } from '@sveltejs/kit';
import { sql } from '$lib/server/d1';
import { AUTH_COOKIE, AUTH_KEY } from '$lib/server/config';
import { initMedicines, isMedicinesInitialized } from '$lib/server/medicines';
import { validateSession, type User } from '$lib/server/auth';


export const handle: Handle = async ({ event, resolve }) => {
	// Initialize medicines from the bundled index on first request (cached for worker lifetime)
	if (!isMedicinesInitialized()) {
		await initMedicines();
	}

	// Check legacy key auth (for existing prescription features)
	const cookieKey = event.cookies.get(AUTH_COOKIE);
	const headerKey = event.request.headers.get('X-DeshiCode-Key');
	const legacyAuth = cookieKey === AUTH_KEY || headerKey === AUTH_KEY;

	// Check session-based auth (for pharmacy features)
	const sessionToken = event.cookies.get('pharmacy_session');
	let user: User | null = null;
	
	if (sessionToken) {
		try {
			user = await validateSession(sql, sessionToken);
		} catch (error) {
			console.error('Session validation error:', error);
		}
	}

	// Set locals
	event.locals.authenticated = legacyAuth || user !== null;
	event.locals.user = user;

	return resolve(event);
};
