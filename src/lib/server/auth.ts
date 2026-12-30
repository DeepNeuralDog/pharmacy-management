import bcrypt from 'bcryptjs';
import crypto from 'crypto';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SqlFunction = any;

export type UserRole = 'owner' | 'pharmacist' | 'staff';

export interface User {
	id: number;
	username: string;
	name: string;
	email: string | null;
	phone: string | null;
	role: UserRole;
	status: 'active' | 'suspended';
	lastLoginAt: Date | null;
	createdAt: Date;
}

export interface Session {
	id: number;
	userId: number;
	token: string;
	expiresAt: Date;
	createdAt: Date;
}

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Generate a secure random session token
 */
function generateSessionToken(): string {
	return crypto.randomBytes(32).toString('hex');
}

/**
 * Hash a password using bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
	return bcrypt.hash(password, 10);
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
	return bcrypt.compare(password, hash);
}

/**
 * Authenticate a user with username and password
 */
export async function authenticateUser(
	sql: SqlFunction,
	username: string,
	password: string
): Promise<{ user: User; session: Session } | null> {
	// Find user by username
	const users = await sql`
		SELECT id, username, password_hash, name, email, phone, role, status, last_login_at, created_at
		FROM users
		WHERE username = ${username} AND status = 'active'
	` as Record<string, unknown>[];

	if (users.length === 0) {
		return null;
	}

	const userRow = users[0];

	// Verify password
	const passwordValid = await verifyPassword(password, userRow.password_hash as string);
	if (!passwordValid) {
		return null;
	}

	// Create session
	const token = generateSessionToken();
	const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

	const sessions = await sql`
		INSERT INTO user_sessions (user_id, token, expires_at)
		VALUES (${userRow.id}, ${token}, ${expiresAt})
		RETURNING id, user_id, token, expires_at, created_at
	` as Record<string, unknown>[];

	// Update last login
	await sql`UPDATE users SET last_login_at = NOW() WHERE id = ${userRow.id}`;

	const user: User = {
		id: userRow.id as number,
		username: userRow.username as string,
		name: userRow.name as string,
		email: userRow.email as string | null,
		phone: userRow.phone as string | null,
		role: userRow.role as UserRole,
		status: userRow.status as 'active' | 'suspended',
		lastLoginAt: userRow.last_login_at as Date | null,
		createdAt: userRow.created_at as Date
	};

	const session: Session = {
		id: sessions[0].id as number,
		userId: sessions[0].user_id as number,
		token: sessions[0].token as string,
		expiresAt: sessions[0].expires_at as Date,
		createdAt: sessions[0].created_at as Date
	};

	return { user, session };
}

/**
 * Validate a session token and return the user
 */
export async function validateSession(
	sql: SqlFunction,
	token: string
): Promise<User | null> {
	const results = await sql`
		SELECT 
			u.id, u.username, u.name, u.email, u.phone, u.role, u.status, u.last_login_at, u.created_at,
			s.expires_at
		FROM user_sessions s
		JOIN users u ON s.user_id = u.id
		WHERE s.token = ${token} AND s.expires_at > NOW() AND u.status = 'active'
	` as Record<string, unknown>[];

	if (results.length === 0) {
		return null;
	}

	const row = results[0];
	return {
		id: row.id as number,
		username: row.username as string,
		name: row.name as string,
		email: row.email as string | null,
		phone: row.phone as string | null,
		role: row.role as UserRole,
		status: row.status as 'active' | 'suspended',
		lastLoginAt: row.last_login_at as Date | null,
		createdAt: row.created_at as Date
	};
}

/**
 * Invalidate a session (logout)
 */
export async function invalidateSession(
	sql: SqlFunction,
	token: string
): Promise<void> {
	await sql`DELETE FROM user_sessions WHERE token = ${token}`;
}

/**
 * Invalidate all sessions for a user
 */
export async function invalidateAllSessions(
	sql: SqlFunction,
	userId: number
): Promise<void> {
	await sql`DELETE FROM user_sessions WHERE user_id = ${userId}`;
}

/**
 * Create a new user
 */
export async function createUser(
	sql: SqlFunction,
	data: {
		username: string;
		password: string;
		name: string;
		email?: string;
		phone?: string;
		role: UserRole;
	}
): Promise<User> {
	const passwordHash = await hashPassword(data.password);

	const results = await sql`
		INSERT INTO users (username, password_hash, name, email, phone, role, status)
		VALUES (${data.username}, ${passwordHash}, ${data.name}, ${data.email ?? null}, ${data.phone ?? null}, ${data.role}, 'active')
		RETURNING id, username, name, email, phone, role, status, last_login_at, created_at
	` as Record<string, unknown>[];

	const row = results[0];
	return {
		id: row.id as number,
		username: row.username as string,
		name: row.name as string,
		email: row.email as string | null,
		phone: row.phone as string | null,
		role: row.role as UserRole,
		status: row.status as 'active' | 'suspended',
		lastLoginAt: row.last_login_at as Date | null,
		createdAt: row.created_at as Date
	};
}

/**
 * Update user password
 */
export async function updateUserPassword(
	sql: SqlFunction,
	userId: number,
	newPassword: string
): Promise<void> {
	const passwordHash = await hashPassword(newPassword);
	await sql`UPDATE users SET password_hash = ${passwordHash}, updated_at = NOW() WHERE id = ${userId}`;
}

/**
 * Get all users (for user management)
 */
export async function getAllUsers(sql: SqlFunction): Promise<User[]> {
	const results = await sql`
		SELECT id, username, name, email, phone, role, status, last_login_at, created_at
		FROM users
		ORDER BY created_at DESC
	` as Record<string, unknown>[];

	return results.map((row) => ({
		id: row.id as number,
		username: row.username as string,
		name: row.name as string,
		email: row.email as string | null,
		phone: row.phone as string | null,
		role: row.role as UserRole,
		status: row.status as 'active' | 'suspended',
		lastLoginAt: row.last_login_at as Date | null,
		createdAt: row.created_at as Date
	}));
}

/**
 * Check if a user has a specific role or higher
 */
export function hasRole(user: User, requiredRole: UserRole): boolean {
	const roleHierarchy: Record<UserRole, number> = {
		owner: 3,
		pharmacist: 2,
		staff: 1
	};

	return roleHierarchy[user.role] >= roleHierarchy[requiredRole];
}

/**
 * Check if user can perform a specific action
 */
export function canPerform(user: User, action: string): boolean {
	const permissions: Record<string, UserRole[]> = {
		// Dashboard
		'dashboard:view': ['owner', 'pharmacist'],
		'dashboard:full': ['owner'],

		// Products
		'products:view': ['owner', 'pharmacist', 'staff'],
		'products:create': ['owner', 'pharmacist'],
		'products:edit': ['owner', 'pharmacist'],
		'products:delete': ['owner'],
		'products:set_price': ['owner'],

		// Inventory
		'inventory:view': ['owner', 'pharmacist', 'staff'],
		'inventory:adjust': ['owner', 'pharmacist'],
		'inventory:import': ['owner', 'pharmacist'],

		// Suppliers
		'suppliers:view': ['owner', 'pharmacist'],
		'suppliers:manage': ['owner'],

		// Purchase Orders
		'orders:view': ['owner', 'pharmacist'],
		'orders:create': ['owner', 'pharmacist'],
		'orders:receive': ['owner', 'pharmacist'],

		// Sales
		'sales:create': ['owner', 'pharmacist', 'staff'],
		'sales:view_all': ['owner', 'pharmacist'],
		'sales:refund': ['owner', 'pharmacist'],

		// Prescriptions
		'prescriptions:upload': ['owner', 'pharmacist', 'staff'],
		'prescriptions:fulfill': ['owner', 'pharmacist', 'staff'],

		// Reports
		'reports:view': ['owner'],
		'reports:hot_selling': ['owner', 'pharmacist'],

		// Users
		'users:manage': ['owner'],
		'settings:manage': ['owner']
	};

	const allowedRoles = permissions[action];
	if (!allowedRoles) return false;

	return allowedRoles.includes(user.role);
}

/**
 * Clean up expired sessions
 */
export async function cleanupExpiredSessions(sql: SqlFunction): Promise<number> {
	const result = await sql`
		DELETE FROM user_sessions WHERE expires_at < NOW()
		RETURNING id
	` as Record<string, unknown>[];
	return result.length;
}

/**
 * Get user by ID
 */
export async function getUserById(sql: SqlFunction, id: number): Promise<User | null> {
	const results = await sql`
		SELECT id, username, name, email, phone, role, status, last_login_at, created_at
		FROM users
		WHERE id = ${id}
	` as Record<string, unknown>[];

	if (results.length === 0) {
		return null;
	}

	const row = results[0];
	return {
		id: row.id as number,
		username: row.username as string,
		name: row.name as string,
		email: row.email as string | null,
		phone: row.phone as string | null,
		role: row.role as UserRole,
		status: row.status as 'active' | 'suspended',
		lastLoginAt: row.last_login_at as Date | null,
		createdAt: row.created_at as Date
	};
}

/**
 * Update user details
 */
export async function updateUser(
	sql: SqlFunction,
	id: number,
	data: {
		name?: string;
		email?: string;
		phone?: string;
		role?: UserRole;
		status?: 'active' | 'suspended';
	}
): Promise<void> {
	const updates: string[] = [];
	const values: unknown[] = [];

	if (data.name !== undefined) {
		updates.push('name = $' + (values.length + 1));
		values.push(data.name);
	}
	if (data.email !== undefined) {
		updates.push('email = $' + (values.length + 1));
		values.push(data.email);
	}
	if (data.phone !== undefined) {
		updates.push('phone = $' + (values.length + 1));
		values.push(data.phone);
	}
	if (data.role !== undefined) {
		updates.push('role = $' + (values.length + 1));
		values.push(data.role);
	}
	if (data.status !== undefined) {
		updates.push('status = $' + (values.length + 1));
		values.push(data.status);
	}

	if (updates.length === 0) return;

	// Use template literal for simple update
	if (data.name !== undefined) {
		await sql`UPDATE users SET name = ${data.name}, updated_at = NOW() WHERE id = ${id}`;
	}
	if (data.email !== undefined) {
		await sql`UPDATE users SET email = ${data.email}, updated_at = NOW() WHERE id = ${id}`;
	}
	if (data.phone !== undefined) {
		await sql`UPDATE users SET phone = ${data.phone}, updated_at = NOW() WHERE id = ${id}`;
	}
	if (data.role !== undefined) {
		await sql`UPDATE users SET role = ${data.role}, updated_at = NOW() WHERE id = ${id}`;
	}
	if (data.status !== undefined) {
		await sql`UPDATE users SET status = ${data.status}, updated_at = NOW() WHERE id = ${id}`;
	}
}
