<script lang="ts">
	import { enhance } from '$app/forms';

	let { form } = $props<{
		form: { error?: string; username?: string } | null;
	}>();

	let isSubmitting = $state(false);
</script>

<svelte:head>
	<title>Login - Pharmacy Management</title>
</svelte:head>

<div class="login-page">
	<div class="bg-glow bg-glow-1"></div>
	<div class="bg-glow bg-glow-2"></div>

	<div class="login-container">
		<div class="login-card glass-panel">
			<div class="login-header">
				<div class="logo">
					<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
						<path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"></path>
						<path d="M12 8v8"></path>
						<path d="M8 12h8"></path>
					</svg>
				</div>
				<h1>Pharmacy Login</h1>
				<p>Sign in to access the pharmacy management system</p>
			</div>

			{#if form?.error}
				<div class="error-banner">
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<circle cx="12" cy="12" r="10"></circle>
						<line x1="12" y1="8" x2="12" y2="12"></line>
						<line x1="12" y1="16" x2="12.01" y2="16"></line>
					</svg>
					{form.error}
				</div>
			{/if}

			<form 
				method="POST" 
				use:enhance={() => {
					isSubmitting = true;
					return async ({ update }) => {
						await update();
						isSubmitting = false;
					};
				}}
			>
				<div class="form-group">
					<label for="username">Username</label>
					<input 
						type="text" 
						id="username" 
						name="username" 
						value={form?.username || ''}
						required 
						autocomplete="username"
						class="glass-input"
						placeholder="Enter your username"
					/>
				</div>

				<div class="form-group">
					<label for="password">Password</label>
					<input 
						type="password" 
						id="password" 
						name="password" 
						required 
						autocomplete="current-password"
						class="glass-input"
						placeholder="Enter your password"
					/>
				</div>

				<button type="submit" class="primary-btn login-btn" disabled={isSubmitting}>
					{#if isSubmitting}
						<span class="spinner"></span>
						Signing in...
					{:else}
						Sign In
					{/if}
				</button>
			</form>

			<div class="login-footer">
				<p>Default credentials: <code>admin</code> / <code>admin123</code></p>
			</div>
		</div>
	</div>
</div>

<style>
	.login-page {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 2rem;
		position: relative;
		background: var(--bg-page);
	}

	.login-container {
		width: 100%;
		max-width: 420px;
		position: relative;
		z-index: 1;
	}

	.login-card {
		padding: 2.5rem;
	}

	.login-header {
		text-align: center;
		margin-bottom: 2rem;
	}

	.logo {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 64px;
		height: 64px;
		background: linear-gradient(135deg, #4ade80, #22c55e);
		border-radius: var(--radius-lg);
		color: var(--bg-page);
		margin-bottom: 1rem;
		box-shadow: 0 0 30px rgba(74, 222, 128, 0.4);
	}

	h1 {
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
		margin: 0 0 0.5rem;
	}

	.login-header p {
		color: var(--text-secondary);
		margin: 0;
		font-size: 0.9rem;
	}

	.error-banner {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		color: var(--error-text);
		padding: 1rem;
		border-radius: var(--radius-md);
		margin-bottom: 1.5rem;
		font-size: 0.9rem;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	label {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-secondary);
	}

	input {
		min-height: 48px;
		padding: 0 14px;
		font-size: 1rem;
	}

	.login-btn {
		min-height: 48px;
		font-size: 1rem;
		margin-top: 0.5rem;
	}

	.login-btn:disabled {
		opacity: 0.7;
		cursor: not-allowed;
	}

	.spinner {
		display: inline-block;
		width: 18px;
		height: 18px;
		border: 2px solid transparent;
		border-top-color: currentColor;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
		margin-right: 0.5rem;
	}

	@keyframes spin {
		to { transform: rotate(360deg); }
	}

	.login-footer {
		margin-top: 2rem;
		padding-top: 1.5rem;
		border-top: 1px solid var(--border-subtle);
		text-align: center;
	}

	.login-footer p {
		font-size: 0.8rem;
		color: var(--text-muted);
		margin: 0;
	}

	code {
		background: rgba(255, 255, 255, 0.1);
		padding: 0.15em 0.4em;
		border-radius: 4px;
		font-family: ui-monospace, monospace;
		font-size: 0.85em;
	}

	/* Background glows */
	:global(.bg-glow) {
		position: absolute;
		border-radius: 50%;
		filter: blur(100px);
		opacity: 0.3;
		pointer-events: none;
	}

	:global(.bg-glow-1) {
		width: 400px;
		height: 400px;
		background: var(--primary-glow);
		top: -100px;
		right: -100px;
	}

	:global(.bg-glow-2) {
		width: 300px;
		height: 300px;
		background: #22c55e;
		bottom: -50px;
		left: -50px;
	}
</style>
