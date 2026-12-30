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

	const finishNavigation = () => {
		const remaining = Math.max(0, MINIMUM_DISPLAY_TIME - (performance.now() - navigationStartedAt));
		hideTimer = setTimeout(() => {
			isNavigating = false;
			hideTimer = undefined;
		}, remaining);
	};

	beforeNavigate(() => {
		if (hideTimer) clearTimeout(hideTimer);
		navigationStartedAt = performance.now();
		isNavigating = true;
	});

	afterNavigate(() => {
		if (isNavigating) finishNavigation();
	});

	function scheduleNotificationPoll(delay = 2500) {
		if (notificationTimer) clearTimeout(notificationTimer);
		if (data.authenticated && !notice) notificationTimer = setTimeout(pollNotifications, delay);
	}

	async function pollNotifications() {
		notificationTimer = undefined;
		if (!data.authenticated || notice) return;

		try {
			const response = await fetch('/api/notifications');
			if (response.ok) {
				const result = (await response.json()) as { notifications: CompletionNotification[] };
				const notification = result.notifications[0];
				if (notification) {
					completionNotification = notification;
					notice = { id: ++nextNoticeId, kind: 'success', message: `Extraction completed for ${notification.filename}.` };
					return;
				}
			}
		} catch {
			// Keep trying; the database record remains pending until it is shown.
		}

		scheduleNotificationPoll();
	}

	function dismissCompletionNotice() {
		const notification = completionNotification;
		completionNotification = null;
		notice = null;
		if (notification) {
			void fetch(`/api/notifications/${notification.id}`, { method: 'POST' }).finally(() => scheduleNotificationPoll(0));
		} else {
			scheduleNotificationPoll(0);
		}
	}

	onMount(() => scheduleNotificationPoll(0));
	onDestroy(() => {
		if (hideTimer) clearTimeout(hideTimer);
		if (notificationTimer) clearTimeout(notificationTimer);
	});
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
		background: rgba(74, 222, 128, 0.1);
	}

	.navigation-progress-bar {
		width: 35%;
		height: 100%;
		background: linear-gradient(90deg, #4ade80, #22c55e);
		box-shadow: 0 0 20px rgba(74, 222, 128, 0.5);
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
		padding: 10px 14px;
		border: 1px solid rgba(74, 222, 128, 0.3);
		border-radius: 999px;
		background: rgba(10, 15, 13, 0.9);
		backdrop-filter: blur(12px);
		box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), 0 0 20px rgba(74, 222, 128, 0.1);
		color: #4ade80;
		font-size: .76rem;
		font-weight: 700;
	}

	.spinner {
		width: 13px;
		height: 13px;
		border: 2px solid rgba(74, 222, 128, 0.3);
		border-top-color: #4ade80;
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

	@media (prefers-reduced-motion: reduce) {
		.navigation-progress-bar,
		.spinner { animation-duration: 1.8s; }
	}
</style>
