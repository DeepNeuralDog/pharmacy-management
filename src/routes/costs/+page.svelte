<script lang="ts">
	import '../../app.css';
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';
	import Header from '$lib/Header.svelte';
	import { formatCurrency, formatUsd } from '$lib/currency';

	let { data, form } = $props<{ data: PageData; form: ActionData }>();

	let latestRecords = $derived((() => {
		const latest = new Map<number, PageData['records'][number]>();
		for (const record of data.records) {
			if (!latest.has(record.prescriptionId) || record.version > latest.get(record.prescriptionId)!.version) {
				latest.set(record.prescriptionId, record);
			}
		}
		return [...latest.values()];
	})());
	let latestPriced = $derived(latestRecords.filter((record: any) => record.calculatedCostUsd !== null));
	let allPriced = $derived(data.records.filter((record: any) => record.calculatedCostUsd !== null));
	let latestTotal = $derived(latestPriced.reduce((total: any, record: any) => total + record.calculatedCostUsd!, 0));
	let allAttemptsTotal = $derived(allPriced.reduce((total: any, record: any) => total + record.calculatedCostUsd!, 0));
	let latestUnavailable = $derived(latestRecords.length - latestPriced.length);
	let allAttemptsUnavailable = $derived(data.records.length - allPriced.length);

	const tokens = (value: number | null) => value === null ? '—' : value.toLocaleString();
</script>

<svelte:head>
	<title>AI costs · Prescription Reader</title>
	<meta name="description" content="Review model pricing and prescription extraction costs." />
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
				<p class="eyebrow">Operations</p>
				<h1>AI cost viewer</h1>
			</div>
			<a class="secondary-btn" href="/">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
					<line x1="12" y1="5" x2="12" y2="19"></line>
					<line x1="5" y1="12" x2="19" y2="12"></line>
				</svg>
				New upload
			</a>
		</header>

		<section class="summary" aria-label="Cost summary">
			<div class="summary-card glass-panel">
				<div class="summary-icon">
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
						<polyline points="14 2 14 8 20 8"></polyline>
					</svg>
				</div>
				<span class="summary-label">Latest version per prescription</span>
				<strong class="summary-value">{formatCurrency(latestTotal, data.settings)}</strong>
				<small>{formatUsd(latestTotal)} USD · {latestPriced.length}/{latestRecords.length} priced{latestUnavailable ? ` · ${latestUnavailable} unavailable` : ''}</small>
			</div>
			<div class="summary-card glass-panel">
				<div class="summary-icon all">
					<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
					</svg>
				</div>
				<span class="summary-label">All extraction attempts</span>
				<strong class="summary-value">{formatCurrency(allAttemptsTotal, data.settings)}</strong>
				<small>{formatUsd(allAttemptsTotal)} USD · {allPriced.length}/{data.records.length} priced{allAttemptsUnavailable ? ` · ${allAttemptsUnavailable} unavailable` : ''}</small>
			</div>
		</section>

		{#if allAttemptsUnavailable > 0}
			<div class="warning" role="status">
				<div class="warning-icon">
					<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
						<line x1="12" y1="9" x2="12" y2="13"></line>
						<line x1="12" y1="17" x2="12.01" y2="17"></line>
					</svg>
				</div>
				<div class="warning-content">
					<strong>{allAttemptsUnavailable} extraction result(s) have no recorded usage.</strong>
					<span>They are not free and are excluded from totals. Open the prescription and regenerate it to record the provider usage.</span>
				</div>
			</div>
		{/if}

		<section class="panel glass-panel">
			<div class="panel-heading">
				<div>
					<p class="eyebrow-muted">Manual rate card</p>
					<h2>Model pricing</h2>
				</div>
				<p class="hint">USD per 1 million tokens. Costs below are also shown in {data.settings.currencyCode} at 1 USD = {data.settings.usdToCurrencyRate} {data.settings.currencyCode}.</p>
			</div>
			<div class="pricing-list">
				{#each data.pricing as pricing}
					<form method="POST" action="?/updatePricing" use:enhance class="pricing-row">
						<input type="hidden" name="model" value={pricing.model} />
						<div class="model-info">
							<strong>{pricing.model}</strong>
							<span>{pricing.provider}</span>
						</div>
						<label>
							<span>Input</span>
							<input class="glass-input" name="inputUsdPerMillion" inputmode="decimal" value={pricing.inputUsdPerMillion ?? ''} placeholder="—" />
						</label>
						<label>
							<span>Cached</span>
							<input class="glass-input" name="cachedInputUsdPerMillion" inputmode="decimal" value={pricing.cachedInputUsdPerMillion ?? ''} placeholder="same" />
						</label>
						<label>
							<span>Output</span>
							<input class="glass-input" name="outputUsdPerMillion" inputmode="decimal" value={pricing.outputUsdPerMillion ?? ''} placeholder="—" />
						</label>
						<label class="notes">
							<span>Notes</span>
							<input class="glass-input" name="notes" value={pricing.notes ?? ''} placeholder="Optional" />
						</label>
						<button type="submit" class="primary-btn small">Save</button>
					</form>
				{/each}
			</div>
			{#if form?.type === 'error'}
				<p class="error" role="alert">{form.message}</p>
			{:else if form?.type === 'updated'}
				<p class="saved" role="status">Saved pricing for {form.model}.</p>
			{/if}
		</section>

		<section class="panel glass-panel">
			<div class="panel-heading">
				<div>
					<p class="eyebrow-muted">Usage ledger</p>
					<h2>Cost by extraction</h2>
				</div>
				<p class="hint">Provider-reported cost is preferred when available; otherwise the saved rate card is used.</p>
			</div>
			{#if data.records.length === 0}
				<p class="empty-text">No extraction usage has been recorded yet.</p>
			{:else}
				<div class="table-wrap">
					<table>
						<thead>
							<tr>
								<th>Prescription</th>
								<th>Version</th>
								<th>Model</th>
								<th>Input</th>
								<th>Output</th>
								<th>Cost</th>
							</tr>
						</thead>
						<tbody>
							{#each data.records as record}
								<tr>
									<td><a href={`/prescriptions/${record.prescriptionId}`}>{record.filename}</a></td>
									<td>
										<span class="version-badge">v{record.version}</span>
										<span class="status-text {record.status}">{record.status}</span>
									</td>
									<td class="model-cell">{record.model}</td>
									<td class="token-cell">{tokens(record.inputTokens)}</td>
									<td class="token-cell">{tokens(record.outputTokens)}</td>
									<td class="cost-cell">
										<strong>{formatCurrency(record.calculatedCostUsd, data.settings)}</strong>
										<small>{formatUsd(record.calculatedCostUsd)} USD · {record.costSource}</small>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>

		<footer>Provider-reported costs are used when available; otherwise costs are estimates from recorded tokens and the saved rate card. Missing usage is shown as unavailable, not zero.</footer>
	</div>
</main>

<style>
	.shell {
		min-height: 100vh;
		position: relative;
		overflow-x: hidden;
	}

	.content-wrapper {
		max-width: 1280px;
		margin: 0 auto;
		padding: 48px 40px;
		position: relative;
		z-index: 1;
	}

	.page-heading {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 24px;
		padding: 48px 0 32px;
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

	.secondary-btn {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}

	/* Summary Cards */
	.summary {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 16px;
		margin-bottom: 24px;
	}

	.summary-card {
		padding: 28px;
		position: relative;
	}

	.summary-icon {
		position: absolute;
		top: 24px;
		right: 24px;
		width: 44px;
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(74, 222, 128, 0.1);
		border: 1px solid rgba(74, 222, 128, 0.2);
		border-radius: 12px;
		color: var(--primary-glow);
	}

	.summary-icon.all {
		background: rgba(139, 92, 246, 0.1);
		border-color: rgba(139, 92, 246, 0.2);
		color: #a78bfa;
	}

	.summary-label {
		display: block;
		font-size: 0.85rem;
		color: var(--text-muted);
		margin-bottom: 12px;
	}

	.summary-value {
		display: block;
		font-size: 2.25rem;
		font-weight: 700;
		letter-spacing: -0.03em;
		color: var(--text-primary);
		margin-bottom: 8px;
	}

	.summary-card small {
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	/* Warning */
	.warning {
		display: flex;
		gap: 16px;
		padding: 18px 20px;
		margin-bottom: 24px;
		background: rgba(251, 191, 36, 0.08);
		border: 1px solid rgba(251, 191, 36, 0.2);
		border-radius: 14px;
	}

	.warning-icon {
		flex-shrink: 0;
		width: 36px;
		height: 36px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(251, 191, 36, 0.15);
		border-radius: 10px;
		color: #fbbf24;
	}

	.warning-content {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.warning-content strong {
		font-size: 0.9rem;
		color: #fbbf24;
	}

	.warning-content span {
		font-size: 0.82rem;
		color: var(--text-muted);
		line-height: 1.5;
	}

	/* Panel */
	.panel {
		padding: 28px;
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
		max-width: 400px;
		margin: 0;
		font-size: 0.78rem;
		color: var(--text-muted);
		text-align: right;
		line-height: 1.5;
	}

	/* Pricing List */
	.pricing-list {
		display: grid;
		gap: 10px;
	}

	.pricing-row {
		display: grid;
		grid-template-columns: 1.5fr repeat(3, minmax(90px, 0.7fr)) 1.2fr auto;
		align-items: end;
		gap: 12px;
		padding: 16px;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 12px;
	}

	.model-info {
		align-self: center;
	}

	.model-info strong {
		display: block;
		font-size: 0.85rem;
		color: var(--text-primary);
		word-break: break-word;
	}

	.model-info span {
		font-size: 0.72rem;
		color: var(--text-muted);
		text-transform: capitalize;
	}

	.pricing-row label {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.pricing-row label span {
		font-size: 0.68rem;
		font-weight: 700;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.pricing-row input {
		min-height: 38px;
		padding: 0 10px;
		font-size: 0.82rem;
	}

	.pricing-row .notes {
		min-width: 0;
	}

	.primary-btn.small {
		min-height: 38px;
		padding: 0 16px;
		font-size: 0.78rem;
	}

	.error {
		margin: 16px 0 0;
		padding: 12px 16px;
		font-size: 0.82rem;
		color: var(--error-text);
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		border-radius: 10px;
	}

	.saved {
		margin: 16px 0 0;
		padding: 12px 16px;
		font-size: 0.82rem;
		color: var(--success-text);
		background: var(--success-bg);
		border: 1px solid var(--success-border);
		border-radius: 10px;
	}

	/* Table */
	.table-wrap {
		overflow-x: auto;
		margin: 0 -12px;
		padding: 0 12px;
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th, td {
		padding: 14px 12px;
		text-align: left;
		white-space: nowrap;
		border-bottom: 1px solid rgba(255, 255, 255, 0.06);
	}

	th {
		font-size: 0.68rem;
		font-weight: 700;
		color: var(--text-muted);
		text-transform: uppercase;
		letter-spacing: 0.08em;
	}

	td {
		font-size: 0.82rem;
		color: var(--text-secondary);
	}

	td a {
		color: var(--primary-glow);
		font-weight: 600;
		text-decoration: none;
		transition: color 0.2s;
	}

	td a:hover {
		color: #86efac;
	}

	.version-badge {
		display: inline-block;
		padding: 3px 8px;
		font-size: 0.7rem;
		font-weight: 700;
		background: rgba(255, 255, 255, 0.05);
		border-radius: 6px;
		margin-right: 8px;
	}

	.status-text {
		font-size: 0.75rem;
		text-transform: capitalize;
	}

	.status-text.completed { color: var(--success-text); }
	.status-text.failed { color: var(--error-text); }
	.status-text.processing, .status-text.queued { color: var(--warning-text); }

	.model-cell {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.78rem;
	}

	.token-cell {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	}

	.cost-cell {
		text-align: right;
	}

	.cost-cell strong {
		display: block;
		color: var(--text-primary);
		font-size: 0.9rem;
	}

	.cost-cell small {
		display: block;
		margin-top: 4px;
		font-size: 0.68rem;
		color: var(--text-muted);
		text-transform: capitalize;
	}

	.empty-text {
		margin: 0;
		padding: 40px 0;
		text-align: center;
		color: var(--text-muted);
	}

	/* Footer */
	footer {
		padding: 28px 0;
		font-size: 0.78rem;
		color: var(--text-muted);
		line-height: 1.6;
	}

	/* Responsive */
	@media (max-width: 1024px) {
		.pricing-row {
			grid-template-columns: 1fr 1fr 1fr;
		}

		.model-info {
			grid-column: 1 / -1;
		}

		.notes {
			grid-column: span 2;
		}
	}

	@media (max-width: 768px) {
		.content-wrapper {
			padding: 24px 20px;
		}

		.page-heading {
			flex-direction: column;
			align-items: flex-start;
		}

		.summary {
			grid-template-columns: 1fr;
		}

		.panel-heading {
			flex-direction: column;
		}

		.hint {
			text-align: left;
			max-width: none;
		}

		.pricing-row {
			grid-template-columns: 1fr 1fr;
		}

		.notes {
			grid-column: 1 / -1;
		}

		.pricing-row button {
			grid-column: 1 / -1;
			justify-content: center;
		}
	}
</style>
