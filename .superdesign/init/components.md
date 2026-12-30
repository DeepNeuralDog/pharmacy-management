# Shared UI Components

## ProcessingNotice.svelte
- Path: `src/lib/ProcessingNotice.svelte`
- Description: Toast notification component for success/error messages with auto-dismiss

```svelte
<script module lang="ts">
	export type ProcessingNotice = {
		id: number;
		kind: 'success' | 'error';
		message: string;
	};
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import { fly, fade } from 'svelte/transition';

	let { notice = null, ondismiss } = $props<{ notice?: import('./ProcessingNotice.svelte').ProcessingNotice | null, ondismiss?: () => void }>();

	let scheduledNoticeId: number | null = $state(null);
	let raf: number;
	let isHovered = $state(false);
	let timeRemaining = $state(6000);
	let lastTick = 0;

	function tick(timestamp: number) {
		if (!lastTick) lastTick = timestamp;
		const delta = timestamp - lastTick;
		lastTick = timestamp;

		if (!isHovered) {
			timeRemaining -= delta;
		}

		if (timeRemaining <= 0) {
			dismiss();
		} else {
			raf = requestAnimationFrame(tick);
		}
	}

	function clearTimers() {
		if (raf) cancelAnimationFrame(raf);
	}

	function dismiss() {
		clearTimers();
		ondismiss?.();
	}

	$effect(() => {
		if (notice?.id !== scheduledNoticeId) {
			clearTimers();
			scheduledNoticeId = notice?.id ?? null;
			if (notice) {
				timeRemaining = 6000;
				lastTick = 0;
				raf = requestAnimationFrame(tick);
			}
		}
	});

	onDestroy(clearTimers);
</script>

{#if notice}
	<div
		class:failure={notice.kind === 'error'}
		class="notice"
		role={notice.kind === 'error' ? 'alert' : 'status'}
		aria-live={notice.kind === 'error' ? 'assertive' : 'polite'}
		in:fly={{ y: -20, duration: 400, opacity: 0 }}
		out:fade={{ duration: 300 }}
		onmouseenter={() => isHovered = true}
		onmouseleave={() => {
			isHovered = false;
			lastTick = performance.now();
		}}
	>
		<div class="icon" aria-hidden="true">
			{#if notice.kind === 'error'}
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
			{:else}
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
			{/if}
		</div>
		
		<p>{notice.message}</p>
		
		<button type="button" aria-label="Dismiss notification" onclick={dismiss}>
			<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
		</button>
		
		<div class="progress-bar-container" aria-hidden="true">
			<div class="progress-bar" style:width="{(Math.max(0, timeRemaining) / 6000) * 100}%"></div>
		</div>
	</div>
{/if}

<style>
	.notice {
		position: fixed;
		top: 20px;
		right: 20px;
		z-index: 1000;
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 12px;
		width: min(420px, calc(100vw - 32px));
		padding: 14px 16px;
		border: 1px solid rgba(255, 255, 255, 0.4);
		border-radius: 12px;
		background: rgba(255, 255, 255, 0.85);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		box-shadow: 0 10px 40px -10px rgba(0, 0, 0, 0.1), 0 1px 3px rgba(0, 0, 0, 0.05);
		color: #1a1f1c;
		overflow: hidden;
	}

	.notice.failure {
		background: rgba(255, 245, 245, 0.85);
		border-color: rgba(255, 200, 200, 0.5);
		color: #4a1515;
	}

	.icon {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: rgba(57, 112, 78, 0.1);
		color: #39704e;
	}

	.notice.failure .icon {
		background: rgba(229, 62, 62, 0.1);
		color: #e53e3e;
	}

	p { margin: 0; font-size: 0.875rem; font-weight: 500; line-height: 1.4; }

	button { 
		display: grid;
		place-items: center;
		width: 28px; 
		height: 28px; 
		border: 0; 
		border-radius: 8px; 
		background: transparent; 
		color: rgba(0, 0, 0, 0.4); 
		cursor: pointer; 
		transition: all 0.2s;
	}
	
	button:hover { 
		background: rgba(0, 0, 0, 0.05); 
		color: rgba(0, 0, 0, 0.8);
	}

	.progress-bar-container {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 100%;
		height: 3px;
		background: rgba(0, 0, 0, 0.05);
	}

	.progress-bar {
		height: 100%;
		background: #39704e;
		transform-origin: left;
	}

	.notice.failure .progress-bar {
		background: #e53e3e;
	}
</style>
```

## MedicineAutocomplete.svelte
- Path: `src/lib/MedicineAutocomplete.svelte`
- Description: Autocomplete input for medicine names with API search
- Key props: value, placeholder

## StrengthAutocomplete.svelte
- Path: `src/lib/StrengthAutocomplete.svelte`
- Description: Autocomplete input for medicine strength values
- Key props: value, brandName, placeholder

## PrescriptionEditor.svelte
- Path: `src/lib/PrescriptionEditor.svelte`
- Description: Form editor for prescription data with patient info, medications, instructions
- Key props: extractedData, isEditing

## ModelBarChart.svelte
- Path: `src/lib/ModelBarChart.svelte`
- Description: Bar chart component using Chart.js for model comparison

## LossHeatmap.svelte
- Path: `src/lib/LossHeatmap.svelte`
- Description: Heatmap visualization component

## WeightSlider.svelte
- Path: `src/lib/WeightSlider.svelte`
- Description: Slider component for weight adjustments

## BenchmarkEditor.svelte
- Path: `src/lib/BenchmarkEditor.svelte`
- Description: Editor for benchmark data
