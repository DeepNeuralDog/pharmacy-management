<script lang="ts">
	import '../../app.css';
	import { onDestroy, onMount } from 'svelte';
	import type { PageData } from './$types';
	import Header from '$lib/Header.svelte';
	import ProcessingNotice, { type ProcessingNotice as ProcessingNoticeData } from '$lib/ProcessingNotice.svelte';

	let { data } = $props<{ data: PageData }>();
	let polledPrescriptions: PageData['prescriptions'] | null = $state(null);
	let prescriptions = $derived(polledPrescriptions ?? data.prescriptions);
	let pollTimer: ReturnType<typeof setTimeout> | undefined;
	let notice: ProcessingNoticeData | null = $state(null);
	let nextNoticeId = 0;

	const formatDate = (value: string) =>
		new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
	const isPending = (status: string) => status === 'queued' || status === 'processing';

	function notify(kind: ProcessingNoticeData['kind'], message: string) {
		notice = { id: ++nextNoticeId, kind, message };
	}

	function stopPolling() {
		if (pollTimer) clearTimeout(pollTimer);
		pollTimer = undefined;
	}

	async function poll() {
		try {
			const response = await fetch('/api/prescriptions/status');
			if (response.ok) {
				const result = (await response.json()) as { prescriptions: PageData['prescriptions'] };
				const previousById = new Map(prescriptions.map((prescription: any) => [prescription.id, prescription]));
				const failed = result.prescriptions.filter((prescription: any) => {
					const previous: any = previousById.get(prescription.id);
					return previous && isPending(previous.status) && prescription.status === 'failed';
				});

				polledPrescriptions = result.prescriptions;
				if (failed.length) {
					notify(
						'error',
						failed.length === 1
							? (failed[0].processingError ?? `Extraction failed for ${failed[0].filename}.`)
							: `${failed.length} prescription extractions failed.`
					);
				}
			}
		} catch {
			// A later poll can recover from a transient browser/network failure.
		}

		if (prescriptions.some((prescription: any) => isPending(prescription.status))) {
			pollTimer = setTimeout(poll, 2000);
		} else {
			stopPolling();
		}
	}

	onMount(() => {
		if (prescriptions.some((prescription: any) => isPending(prescription.status))) void poll();
	});

	onDestroy(stopPolling);
</script>

<svelte:head>
	<title>Prescription library · Prescription Reader</title>
</svelte:head>

<main class="shell">
	<!-- Background Glows -->
	<div class="bg-glow bg-glow-1"></div>
	<div class="bg-glow bg-glow-2"></div>
	<div class="bg-glow bg-glow-3"></div>
	
	<div class="content-wrapper">
		<Header />
		<ProcessingNotice {notice} ondismiss={() => (notice = null)} />

		<header class="page-heading">
			<div class="heading-content">
				<p class="eyebrow">Library</p>
				<h1>Prescription library</h1>
				<p class="lede">Every uploaded document and its generated result is stored here.</p>
			</div>
			<a class="primary-btn" href="/">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
					<line x1="12" y1="5" x2="12" y2="19"></line>
					<line x1="5" y1="12" x2="19" y2="12"></line>
				</svg>
				New upload
			</a>
		</header>

		{#if prescriptions.length === 0}
			<section class="empty glass-panel">
				<div class="empty-icon">
					<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
						<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
						<polyline points="14 2 14 8 20 8"></polyline>
						<line x1="12" y1="18" x2="12" y2="12"></line>
						<line x1="9" y1="15" x2="15" y2="15"></line>
					</svg>
				</div>
				<h2>No prescriptions yet</h2>
				<p>Upload a prescription to create the first result.</p>
				<a class="primary-btn" href="/">Upload prescription</a>
			</section>
		{:else}
			<section class="list" aria-label="Uploaded prescriptions">
				{#each prescriptions as prescription}
					<a class="card glass-panel" href={`/prescriptions/${prescription.id}`}>
						<div class="file-mark" class:pdf={prescription.mimeType === 'application/pdf'}>
							{prescription.mimeType === 'application/pdf' ? 'PDF' : 'IMG'}
						</div>
						<div class="card-main">
							<h2>{prescription.filename}</h2>
							<p>
								{formatDate(prescription.createdAt)} · {Math.round(prescription.fileSize / 1024)} KB
								{#if prescription.completedAt}
									· Completed {formatDate(prescription.completedAt)}
								{/if}
							</p>
						</div>
						<div class="status-pill {prescription.status === 'failed' ? 'error' : prescription.status === 'completed' ? 'success' : 'warning'}">
							{#if prescription.status === 'processing' || prescription.status === 'queued'}
								<span class="status-spinner"></span>
							{/if}
							{prescription.status}
						</div>
						<div class="arrow">
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
								<polyline points="9 18 15 12 9 6"></polyline>
							</svg>
						</div>
					</a>
				{/each}
			</section>
		{/if}
	</div>
</main>

<style>
	.shell {
		min-height: 100vh;
		position: relative;
		overflow-x: hidden;
	}

	.content-wrapper {
		max-width: 1100px;
		margin: 0 auto;
		padding: 48px 40px;
		position: relative;
		z-index: 1;
	}

	.page-heading {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 32px;
		padding: 60px 0 48px;
	}

	.heading-content {
		max-width: 600px;
	}

	h1 {
		margin: 12px 0 0;
		font-size: clamp(2.5rem, 5vw, 4rem);
		font-weight: 700;
		letter-spacing: -0.04em;
		line-height: 1;
		background: linear-gradient(to bottom, #ffffff 50%, #a1a1aa 100%);
		-webkit-background-clip: text;
		-webkit-text-fill-color: transparent;
		background-clip: text;
	}

	.lede {
		margin: 20px 0 0;
		font-size: 1.1rem;
		color: var(--text-secondary);
		line-height: 1.6;
	}

	.primary-btn {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding: 0 24px;
		flex-shrink: 0;
	}

	/* List */
	.list {
		display: grid;
		gap: 12px;
	}

	.card {
		display: grid;
		grid-template-columns: 56px 1fr auto 32px;
		align-items: center;
		gap: 20px;
		padding: 20px 24px;
		text-decoration: none;
		transition: all 0.3s ease;
	}

	.card:hover {
		transform: translateY(-2px);
		border-color: var(--border-hover);
	}

	.file-mark {
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		border-radius: 14px;
		background: rgba(74, 222, 128, 0.1);
		border: 1px solid rgba(74, 222, 128, 0.2);
		color: var(--primary-glow);
		font-size: 0.72rem;
		font-weight: 800;
		letter-spacing: 0.05em;
	}

	.file-mark.pdf {
		background: rgba(239, 68, 68, 0.1);
		border-color: rgba(239, 68, 68, 0.2);
		color: #f87171;
	}

	.card-main h2 {
		margin: 0 0 6px;
		font-size: 1rem;
		font-weight: 600;
		color: var(--text-primary);
	}

	.card-main p {
		margin: 0;
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.status-spinner {
		width: 10px;
		height: 10px;
		border: 2px solid currentColor;
		border-top-color: transparent;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to { transform: rotate(360deg); }
	}

	.arrow {
		color: var(--text-muted);
		transition: all 0.3s ease;
	}

	.card:hover .arrow {
		color: var(--primary-glow);
		transform: translateX(4px);
	}

	/* Empty State */
	.empty {
		padding: 80px 40px;
		text-align: center;
	}

	.empty-icon {
		width: 80px;
		height: 80px;
		margin: 0 auto 24px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 20px;
		color: var(--text-muted);
	}

	.empty h2 {
		margin: 0 0 12px;
		font-size: 1.5rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.empty p {
		margin: 0 0 28px;
		color: var(--text-muted);
	}

	.empty .primary-btn {
		margin: 0 auto;
	}

	/* Responsive */
	@media (max-width: 768px) {
		.content-wrapper {
			padding: 24px 20px;
		}

		.page-heading {
			flex-direction: column;
			align-items: flex-start;
			padding: 40px 0 32px;
		}

		.card {
			grid-template-columns: 48px 1fr 32px;
			padding: 16px;
		}

		.file-mark {
			width: 48px;
			height: 48px;
		}

		.status-pill {
			grid-column: 2;
			justify-self: start;
			margin-top: 8px;
		}

		.arrow {
			grid-column: 3;
			grid-row: 1 / span 2;
		}
	}
</style>
