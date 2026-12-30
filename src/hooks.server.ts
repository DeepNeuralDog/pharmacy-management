import type { Handle } from '@sveltejs/kit';
import { neon } from '@neondatabase/serverless';
import { AUTH_COOKIE, AUTH_KEY, DATABASE_URL } from '$lib/server/config';
import { initMedicines, isMedicinesInitialized } from '$lib/server/medicines';
import { validateSession, type User } from '$lib/server/auth';

const sql = neon(DATABASE_URL || 'postgresql://placeholder:placeholder@invalid.invalid/database?sslmode=require');

export const handle: Handle = async ({ event, resolve }) => {
	// Initialize medicines from R2 on first request (cached for worker lifetime)
	if (!isMedicinesInitialized() && event.platform?.env?.PRESCRIPTION_BUCKET) {
		await initMedicines(event.platform.env.PRESCRIPTION_BUCKET);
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
