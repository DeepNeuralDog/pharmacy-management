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
		gap: 14px;
		width: min(420px, calc(100vw - 32px));
		padding: 16px 18px;
		border: 1px solid rgba(74, 222, 128, 0.3);
		border-radius: 16px;
		background: rgba(10, 15, 13, 0.95);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5), 0 0 30px rgba(74, 222, 128, 0.1);
		color: #f8faf9;
		overflow: hidden;
	}

	.notice.failure {
		border-color: rgba(239, 68, 68, 0.4);
		box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5), 0 0 30px rgba(239, 68, 68, 0.1);
	}

	.icon {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 10px;
		background: rgba(74, 222, 128, 0.15);
		color: #4ade80;
		box-shadow: 0 0 20px rgba(74, 222, 128, 0.2);
	}

	.notice.failure .icon {
		background: rgba(239, 68, 68, 0.15);
		color: #f87171;
		box-shadow: 0 0 20px rgba(239, 68, 68, 0.2);
	}

	p {
		margin: 0;
		font-size: 0.9rem;
		font-weight: 500;
		line-height: 1.4;
		color: #f8faf9;
	}

	button { 
		display: grid;
		place-items: center;
		width: 32px; 
		height: 32px; 
		border: 0; 
		border-radius: 8px; 
		background: transparent; 
		color: rgba(255, 255, 255, 0.4); 
		cursor: pointer; 
		transition: all 0.2s;
	}
	
	button:hover { 
		background: rgba(255, 255, 255, 0.1); 
		color: rgba(255, 255, 255, 0.9);
	}
	
	button:focus-visible {
		outline: 2px solid #4ade80;
		outline-offset: 2px;
	}

	.progress-bar-container {
		position: absolute;
		bottom: 0;
		left: 0;
		width: 100%;
		height: 3px;
		background: rgba(255, 255, 255, 0.05);
	}

	.progress-bar {
		height: 100%;
		background: linear-gradient(90deg, #4ade80, #22c55e);
		box-shadow: 0 0 10px rgba(74, 222, 128, 0.5);
		transform-origin: left;
	}

	.notice.failure .progress-bar {
		background: linear-gradient(90deg, #f87171, #ef4444);
		box-shadow: 0 0 10px rgba(239, 68, 68, 0.5);
	}

	@media (max-width: 520px) {
		.notice {
			top: 12px;
			right: 16px;
		}
	}
</style>
