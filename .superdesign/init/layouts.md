# Layout Components

## Header.svelte
- Path: `src/lib/Header.svelte`
- Description: Main application header with brand, navigation, currency selector, and sign-out

```svelte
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
		<a class:active={isActive('/')} href="/">Upload</a>
		<a class:active={isActive('/prescriptions')} href="/prescriptions">Prescriptions</a>
		<a class:active={isActive('/benchmark')} href="/benchmark">Benchmark</a>
		<a class:active={isActive('/finetune')} href="/finetune">Finetune</a>
		<a class:active={isActive('/costs')} href="/costs">AI costs</a>
		<a class:active={isActive('/settings')} href="/settings">Settings</a>
		<form method="POST" action="/settings?/selectCurrency" use:enhance={refreshCurrency} bind:this={currencyForm} class="currency-form">
			<label for="nav-currency">Currency</label>
			<select id="nav-currency" name="currencyCode" value={$page.data.settings.currencyCode} onchange={() => currencyForm?.requestSubmit()}>
				{#each $page.data.currencyRates ?? [] as rate}<option value={rate.currencyCode}>{rate.currencyCode}</option>{/each}
			</select>
		</form>
		<form method="POST" action="/?/logout" use:enhance>
			<button class="sign-out" type="submit">Sign out</button>
		</form>
	</nav>
</header>

<style>
	.app-header { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding-bottom: 22px; border-bottom: 1px solid #d9ded5; }
	.brand { display: grid; gap: 5px; color: #1c2723; text-decoration: none; }
	.eyebrow { color: #718177; font-size: .72rem; font-weight: 750; letter-spacing: .16em; text-transform: uppercase; }
	.brand-name { font-size: 1.35rem; font-weight: 700; letter-spacing: -.04em; }
	nav { display: flex; align-items: center; gap: 16px; }
	nav a { color: #607168; font-size: .8rem; font-weight: 700; text-decoration: none; }
	nav a:hover, nav a.active { color: #295c40; }
	.currency-form { display: flex; align-items: center; gap: 6px; }
	.currency-form label { color: #718177; font-size: .7rem; font-weight: 700; }
	.currency-form select { min-height: 36px; padding: 0 7px; border: 1px solid #c9d1c8; border-radius: 9px; background: #fffdf8; color: #295c40; font: inherit; font-size: .78rem; font-weight: 700; }
	button { min-height: 36px; padding: 0 13px; border: 1px solid #c9d1c8; border-radius: 9px; background: transparent; color: #5f6d64; font: inherit; font-size: .8rem; font-weight: 700; cursor: pointer; }
	button:hover { background: #e8f1e8; color: #295c40; }
	@media (max-width: 620px) {
		.app-header { align-items: flex-start; flex-direction: column; gap: 16px; }
		nav { flex-wrap: wrap; gap: 12px 16px; }
	}
</style>
```

## Root Layout (+layout.svelte)
- Path: `src/routes/+layout.svelte`
- Description: Root layout with navigation progress indicator and notification polling

```svelte
<script lang="ts">
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { onDestroy, onMount } from 'svelte';
	import ProcessingNotice, { type ProcessingNotice as ProcessingNoticeData } from '$lib/ProcessingNotice.svelte';

	let { data, children } = $props<{ data: { authenticated: boolean }, children: import('svelte').Snippet }>();

	type CompletionNotification = { id: number; filename: string };

	const MINIMUM_DISPLAY_TIME = 280;
	let isNavigating = $state(false);
	let navigationStartedAt = 0;
	let hideTimer: ReturnType<typeof setTimeout> | undefined;
	let notificationTimer: ReturnType<typeof setTimeout> | undefined;
	let completionNotification: CompletionNotification | null = $state(null);
	let notice: ProcessingNoticeData | null = $state(null);
	let nextNoticeId = 0;

	// Navigation handling...
</script>

{#if isNavigating}
	<div class="navigation-progress" aria-hidden="true">
		<div class="navigation-progress-bar"></div>
	</div>
	<div class="navigation-status" role="status" aria-live="polite">
		<span class="spinner"></span>
		<span>Loading</span>
	</div>
{/if}

<ProcessingNotice {notice} ondismiss={dismissCompletionNotice} />

{@render children()}

<style>
	.navigation-progress {
		position: fixed;
		top: 0;
		left: 0;
		z-index: 1000;
		width: 100%;
		height: 3px;
		overflow: hidden;
		background: rgb(41 92 64 / 14%);
	}

	.navigation-progress-bar {
		width: 35%;
		height: 100%;
		background: #39704e;
		animation: navigation-progress 1.15s ease-in-out infinite;
	}

	.navigation-status {
		position: fixed;
		top: 16px;
		right: 18px;
		z-index: 1001;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 11px;
		border: 1px solid #cad8cb;
		border-radius: 999px;
		background: rgb(255 253 248 / 94%);
		box-shadow: 0 5px 18px rgb(48 65 55 / 12%);
		color: #295c40;
		font-size: .76rem;
		font-weight: 700;
	}

	.spinner {
		width: 13px;
		height: 13px;
		border: 2px solid #b6cdb9;
		border-top-color: #39704e;
		border-radius: 50%;
		animation: spin .7s linear infinite;
	}

	@keyframes navigation-progress {
		0% { transform: translateX(-100%); }
		50% { transform: translateX(170%); }
		100% { transform: translateX(300%); }
	}

	@keyframes spin {
		to { transform: rotate(360deg); }
	}
</style>
```
