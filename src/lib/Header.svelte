<script lang="ts">
	import { page } from '$app/stores';
	import { applyAction, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { SubmitFunction } from '@sveltejs/kit';
	let currencyForm: HTMLFormElement | undefined = $state();

	const refreshCurrency: SubmitFunction = () => {
		return async ({ result }) => {
			if (result.type === 'success') {
				await invalidateAll();
				return;
			}
			await applyAction(result);
		};
	};

	const isActive = (path: string) =>
		path === '/' ? $page.url.pathname === '/' : $page.url.pathname.startsWith(path);
</script>

<header class="app-header">
	<a class="brand" href="/" aria-label="Prescription Reader home">
		<span class="eyebrow">DeshiCode proof of concept</span>
		<span class="brand-name">Prescription Reader</span>
	</a>

	<nav aria-label="Primary navigation">
		<div class="nav-pills">
			<a class:active={isActive('/')} href="/">Upload</a>
			<a class:active={isActive('/prescriptions')} href="/prescriptions">Library</a>
			<a class:active={isActive('/benchmark')} href="/benchmark">Benchmark</a>
			<a class:active={isActive('/finetune')} href="/finetune">Finetune</a>
			<a class:active={isActive('/costs')} href="/costs">Costs</a>
			<a class:active={isActive('/pharmacy')} href="/pharmacy">Pharmacy</a>
		</div>
		
		<div class="nav-divider"></div>
		
		<div class="nav-actions">
			<form method="POST" action="/settings?/selectCurrency" use:enhance={refreshCurrency} bind:this={currencyForm} class="currency-form">
				<label for="nav-currency">Currency</label>
				<select id="nav-currency" name="currencyCode" value={$page.data.settings.currencyCode} onchange={() => currencyForm?.requestSubmit()}>
					{#each $page.data.currencyRates ?? [] as rate}<option value={rate.currencyCode}>{rate.currencyCode}</option>{/each}
				</select>
			</form>
			
			<a href="/settings" class="settings-btn" aria-label="Settings">
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<circle cx="12" cy="12" r="3"></circle>
					<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
				</svg>
			</a>
			
			<form method="POST" action="/?/logout" use:enhance>
				<button class="sign-out" type="submit">Sign out</button>
			</form>
		</div>
	</nav>
</header>

<style>
	.app-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 24px;
		padding-bottom: 28px;
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
	}

	.brand {
		display: flex;
		flex-direction: column;
		gap: 6px;
		text-decoration: none;
		transition: all 0.3s ease;
	}

	.brand:hover .eyebrow {
		letter-spacing: 0.2em;
	}

	.eyebrow {
		font-size: 0.72rem;
		font-weight: 750;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: var(--primary-glow);
		text-shadow: 0 0 10px rgba(74, 222, 128, 0.3);
		transition: letter-spacing 0.3s ease;
	}

	.brand-name {
		font-size: 1.5rem;
		font-weight: 700;
		letter-spacing: -0.03em;
		color: var(--text-primary);
	}

	nav {
		display: flex;
		align-items: center;
		gap: 20px;
	}

	.nav-pills {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 5px;
		background: rgba(255, 255, 255, 0.05);
		backdrop-filter: blur(12px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 99px;
	}

	.nav-pills a {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-secondary);
		padding: 8px 18px;
		border-radius: 99px;
		text-decoration: none;
		transition: all 0.3s ease;
	}

	.nav-pills a:hover {
		color: var(--text-primary);
		background: rgba(255, 255, 255, 0.08);
	}

	.nav-pills a.active {
		color: #0a0f0d;
		background: var(--primary-glow);
		box-shadow: 0 0 20px rgba(74, 222, 128, 0.4);
	}

	.nav-divider {
		width: 1px;
		height: 32px;
		background: rgba(255, 255, 255, 0.1);
	}

	.nav-actions {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.currency-form {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.currency-form label {
		font-size: 0.65rem;
		font-weight: 700;
		color: rgba(255, 255, 255, 0.4);
		text-transform: uppercase;
		letter-spacing: 0.1em;
	}

	.currency-form select {
		min-height: 36px;
		padding: 0 12px;
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 8px;
		color: var(--text-primary);
		font-size: 0.8rem;
		font-weight: 700;
		outline: none;
		transition: all 0.3s ease;
		cursor: pointer;
	}

	.currency-form select:hover,
	.currency-form select:focus {
		border-color: var(--primary-glow);
		box-shadow: 0 0 15px rgba(74, 222, 128, 0.15);
	}

	.settings-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border-radius: 8px;
		border: 1px solid rgba(255, 255, 255, 0.1);
		color: rgba(255, 255, 255, 0.6);
		transition: all 0.3s ease;
	}

	.settings-btn:hover {
		background: rgba(255, 255, 255, 0.1);
		color: var(--text-primary);
		border-color: rgba(255, 255, 255, 0.2);
	}

	.sign-out {
		min-height: 36px;
		padding: 0 16px;
		font-size: 0.8rem;
		font-weight: 700;
		color: #f87171;
		background: rgba(239, 68, 68, 0.1);
		border: 1px solid rgba(239, 68, 68, 0.2);
		border-radius: 8px;
		transition: all 0.3s ease;
	}

	.sign-out:hover {
		background: rgba(239, 68, 68, 0.2);
		border-color: rgba(239, 68, 68, 0.3);
	}

	@media (max-width: 1100px) {
		.nav-divider {
			display: none;
		}
	}

	@media (max-width: 900px) {
		.app-header {
			flex-direction: column;
			align-items: flex-start;
			gap: 20px;
		}

		nav {
			width: 100%;
			flex-wrap: wrap;
			gap: 12px;
		}

		.nav-pills {
			flex-wrap: wrap;
			border-radius: 16px;
		}

		.nav-actions {
			width: 100%;
			justify-content: flex-start;
		}
	}

	@media (max-width: 480px) {
		.nav-pills a {
			padding: 6px 12px;
			font-size: 0.75rem;
		}

		.currency-form label {
			display: none;
		}
	}
</style>
