<script lang="ts">
	import '../../app.css';
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';
	import Header from '$lib/Header.svelte';
	let { data, form } = $props<{ data: PageData; form: ActionData }>();
</script>

<svelte:head>
	<title>Settings · Prescription Reader</title>
</svelte:head>

<main class="shell">
	<!-- Background Glows -->
	<div class="bg-glow bg-glow-1"></div>
	<div class="bg-glow bg-glow-2"></div>
	<div class="bg-glow bg-glow-3"></div>
	
	<div class="content-wrapper">
		<Header />
		
		<header class="page-heading">
			<div class="heading-content">
				<p class="eyebrow">Configuration</p>
				<h1>Settings</h1>
				<p class="lede">Choose how costs are displayed and which model new uploads use by default.</p>
			</div>
		</header>

		<section class="panel glass-panel">
			<form method="POST" action="?/save" use:enhance class="settings-form">
				<div class="field">
					<label for="currencyCode">Display currency</label>
					<select id="currencyCode" name="currencyCode" class="glass-input">
						{#each data.rates as rate}
							<option value={rate.currencyCode} selected={rate.currencyCode === data.settings.currencyCode}>{rate.currencyCode}</option>
						{/each}
					</select>
					<small>Use the navbar selector to switch this quickly.</small>
				</div>
				
				<div class="field">
					<label for="model">Default extraction model</label>
					<select id="model" name="defaultModel" class="glass-input">
						{#each data.models as model}
							<option value={model} selected={model === data.settings.defaultModel}>{model}</option>
						{/each}
					</select>
					<small>Used for new uploads when no model is selected.</small>
				</div>
				
				<div class="actions">
					<button type="submit" class="primary-btn">Save settings</button>
					{#if form?.type === 'saved'}
						<span class="saved-msg">
							<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
								<polyline points="20 6 9 17 4 12"></polyline>
							</svg>
							Settings saved
						</span>
					{:else if form?.type === 'error'}
						<span class="error-msg">{form.message}</span>
					{/if}
				</div>
			</form>
		</section>

		<section class="panel glass-panel rates-panel">
			<div class="panel-heading">
				<div>
					<p class="eyebrow-muted">Exchange rates</p>
					<h2>1 USD equals</h2>
				</div>
				<p class="hint">Edit the display conversion rate for each currency.</p>
			</div>
			
			<div class="rates-list">
				{#each data.rates as rate}
					<form method="POST" action="?/saveRate" use:enhance class="rate-row">
						<strong class="currency-code">{rate.currencyCode}</strong>
						<span class="rate-label">1 USD =</span>
						<input 
							class="glass-input" 
							name="usdRate" 
							type="number" 
							min="0.000001" 
							step="0.000001" 
							value={rate.usdRate} 
							aria-label={`${rate.currencyCode} rate`} 
						/>
						<input type="hidden" name="currencyCode" value={rate.currencyCode} />
						<button type="submit" class="primary-btn small">Save</button>
					</form>
				{/each}
			</div>
			
			<form method="POST" action="?/addRate" use:enhance class="add-rate">
				<div class="add-rate-inputs">
					<input 
						class="glass-input code-input" 
						name="currencyCode" 
						maxlength="3" 
						placeholder="JPY" 
						aria-label="New currency code" 
					/>
					<input 
						class="glass-input rate-input" 
						name="usdRate" 
						type="number" 
						min="0.000001" 
						step="0.000001" 
						placeholder="150" 
						aria-label="New currency rate" 
					/>
				</div>
				<button type="submit" class="secondary-btn">Add currency</button>
			</form>
		</section>
	</div>
</main>

<style>
	.shell {
		min-height: 100vh;
		position: relative;
		overflow-x: hidden;
	}

	.content-wrapper {
		max-width: 900px;
		margin: 0 auto;
		padding: 48px 40px;
		position: relative;
		z-index: 1;
	}

	.page-heading {
		padding: 48px 0 40px;
	}

	h1 {
		margin: 12px 0 0;
		font-size: clamp(2rem, 5vw, 3.5rem);
		font-weight: 700;
		letter-spacing: -0.04em;
		background: linear-gradient(to bottom, #ffffff 50%, #a1a1aa 100%);
		-webkit-background-clip: text;
		-webkit-text-fill-color: transparent;
		background-clip: text;
	}

	h2 {
		margin: 8px 0 0;
		font-size: 1.25rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.lede {
		margin: 16px 0 0;
		max-width: 520px;
		font-size: 1rem;
		color: var(--text-secondary);
		line-height: 1.6;
	}

	/* Panel */
	.panel {
		padding: 32px;
		margin-bottom: 20px;
	}

	.panel-heading {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 24px;
		margin-bottom: 24px;
	}

	.hint {
		margin: 0;
		max-width: 280px;
		font-size: 0.78rem;
		color: var(--text-muted);
		text-align: right;
		line-height: 1.5;
	}

	/* Settings Form */
	.settings-form {
		display: grid;
		gap: 28px;
		max-width: 480px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.field label {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--text-secondary);
	}

	.field select {
		min-height: 48px;
		padding: 0 16px;
		font-size: 0.9rem;
	}

	.field small {
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	.actions {
		display: flex;
		align-items: center;
		gap: 20px;
		padding-top: 8px;
	}

	.saved-msg {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--success-text);
	}

	.error-msg {
		font-size: 0.85rem;
		color: var(--error-text);
	}

	/* Rates */
	.rates-list {
		display: grid;
		gap: 10px;
	}

	.rate-row {
		display: grid;
		grid-template-columns: 70px auto 1fr auto;
		align-items: center;
		gap: 14px;
		padding: 14px 18px;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 12px;
	}

	.currency-code {
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.rate-label {
		font-size: 0.82rem;
		color: var(--text-muted);
	}

	.rate-row input {
		min-height: 40px;
		padding: 0 12px;
		font-size: 0.9rem;
	}

	.primary-btn.small {
		min-height: 40px;
		padding: 0 18px;
		font-size: 0.8rem;
	}

	/* Add Rate */
	.add-rate {
		display: flex;
		gap: 12px;
		margin-top: 24px;
		padding-top: 24px;
		border-top: 1px solid rgba(255, 255, 255, 0.06);
	}

	.add-rate-inputs {
		display: flex;
		gap: 10px;
	}

	.code-input {
		width: 90px;
		min-height: 44px;
		padding: 0 12px;
		font-size: 0.9rem;
		text-transform: uppercase;
	}

	.rate-input {
		width: 140px;
		min-height: 44px;
		padding: 0 12px;
		font-size: 0.9rem;
	}

	.secondary-btn {
		min-height: 44px;
	}

	/* Responsive */
	@media (max-width: 640px) {
		.content-wrapper {
			padding: 24px 20px;
		}

		.panel {
			padding: 24px;
		}

		.panel-heading {
			flex-direction: column;
		}

		.hint {
			text-align: left;
			max-width: none;
		}

		.rate-row {
			grid-template-columns: 60px 1fr;
			gap: 10px;
		}

		.rate-label {
			display: none;
		}

		.rate-row input {
			grid-column: span 1;
		}

		.rate-row button {
			grid-column: 1 / -1;
			justify-content: center;
		}

		.add-rate {
			flex-direction: column;
		}

		.add-rate-inputs {
			width: 100%;
		}

		.code-input,
		.rate-input {
			flex: 1;
		}

		.add-rate .secondary-btn {
			width: 100%;
			justify-content: center;
		}
	}
</style>
