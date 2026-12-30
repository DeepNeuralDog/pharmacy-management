<script lang="ts">
	import '../../../app.css';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { onDestroy } from 'svelte';
	import type { SubmitFunction } from '@sveltejs/kit';
	import type { ActionData, PageData } from './$types';
	import Header from '$lib/Header.svelte';
	import PrescriptionEditor from '$lib/PrescriptionEditor.svelte';
	import { formatCurrency, formatUsd } from '$lib/currency';
	import ProcessingNotice, { type ProcessingNotice as ProcessingNoticeData } from '$lib/ProcessingNotice.svelte';

	let { data, form } = $props<{ data: PageData; form: ActionData }>();
	type UploadedResult = Extract<NonNullable<ActionData>, { type: 'uploaded' }>;

	let displayMode: 'human' | 'machine' = $state('human');
	let isRegenerating = $state(false);
	let isEditing = $state(false);
	let isSavingEdit = $state(false);
	let isDeleting = $state(false);
	let showDeleteConfirm = $state(false);
	let editedData: Record<string, unknown> | null = $state(null);
	let liveResult: UploadedResult | null = $state(null);
	let pollTimer: ReturnType<typeof setTimeout> | undefined;
	let pollKey = '';
	let notice: ProcessingNoticeData | null = $state(null);
	let nextNoticeId = 0;

	const isPending = (status: string) => status === 'queued' || status === 'processing';
	const formatDate = (value: string) =>
		new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

	// Truncate filename for display
	const truncateFilename = (filename: string, maxLength: number = 40) => {
		if (filename.length <= maxLength) return filename;
		const ext = filename.lastIndexOf('.') > 0 ? filename.slice(filename.lastIndexOf('.')) : '';
		const name = filename.slice(0, filename.length - ext.length);
		const truncatedName = name.slice(0, maxLength - ext.length - 3);
		return `${truncatedName}...${ext}`;
	};

	function notify(kind: ProcessingNoticeData['kind'], message: string) {
		notice = { id: ++nextNoticeId, kind, message };
	}

	function stopPolling() {
		if (pollTimer) clearTimeout(pollTimer);
		pollTimer = undefined;
		pollKey = '';
	}

	function startPolling(id: number, versionNumber: number) {
		const key = `${id}:${versionNumber}`;
		if (pollKey === key) return;
		stopPolling();
		pollKey = key;

		const poll = async () => {
			try {
				const response = await fetch(`/api/prescriptions/${id}/status?version=${versionNumber}`);
				if (response.ok) {
					const previousStatus = selectedVersion.status;
					const result = (await response.json()) as UploadedResult;
					liveResult = result;
					if (!isPending(result.version.status)) {
						if (isPending(previousStatus) && result.version.status === 'failed') {
							notify(
								'error',
								result.version.processingError ?? `Extraction failed for ${result.upload.filename}.`
							);
						}
						stopPolling();
						return;
					}
				}
			} catch {
				// A later poll can recover from a transient browser/network failure.
			}
			if (pollKey === key) pollTimer = setTimeout(poll, 2000);
		};

		void poll();
	}

	onDestroy(stopPolling);

	let formResult = $derived(form?.type === 'uploaded' ? form : null);
	let activeResult = $derived(liveResult ?? formResult);
	let prescription = $derived(activeResult?.upload ?? data.prescription);
	let selectedVersion = $derived(activeResult?.version ??
		(form?.type === 'saved'
			? { ...data.selectedVersion, extractedData: editedData ?? data.selectedVersion.extractedData }
			: data.selectedVersion));

	$effect(() => {
		if (prescription && isPending(selectedVersion.status)) startPolling(prescription.id, selectedVersion.version);
	});

	let json = $derived(JSON.stringify(editedData ?? selectedVersion.extractedData, null, 2));
	let fields = $derived(Object.entries(editedData ?? selectedVersion.extractedData).filter(([key]) => !['schemaVersion'].includes(key)));

	const regenerateWithLoading: SubmitFunction = () => {
		stopPolling();
		liveResult = null;
		notice = null;
		isRegenerating = true;
		return async ({ update }) => {
			await update();
			isRegenerating = false;
			isEditing = false;
			editedData = null;
		};
	};

	function handleEditSave(event: CustomEvent<{ data: Record<string, unknown> }>) {
		editedData = event.detail.data;
		isEditing = false;
	}

	function handleEditCancel() {
		isEditing = false;
	}

	async function saveCorrection() {
		if (!editedData) return;
		isSavingEdit = true;

		const formData = new FormData();
		formData.append('extractedData', JSON.stringify(editedData));

		try {
			const response = await fetch('?/saveEdit', {
				method: 'POST',
				body: formData
			});
			if (response.ok) {
				selectedVersion = { ...selectedVersion, extractedData: editedData };
				editedData = null;
			}
		} finally {
			isSavingEdit = false;
		}
	}

	const label = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (value) => value.toUpperCase());
	const value = (item: unknown) => item === null || item === undefined || item === '' ? 'Not available' : typeof item === 'object' ? JSON.stringify(item, null, 2) : String(item);
</script>

<svelte:head>
	<title>{prescription.filename} · Prescription Reader</title>
</svelte:head>

<main class="shell">
	<!-- Background Glows -->
	<div class="bg-glow bg-glow-1"></div>
	<div class="bg-glow bg-glow-2"></div>
	<div class="bg-glow bg-glow-3"></div>
	
	<div class="content-wrapper">
		<Header />
		<ProcessingNotice {notice} ondismiss={() => (notice = null)} />

		<header class="topbar">
			<div class="topbar-left">
				<a class="back" href="/prescriptions">
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<polyline points="15 18 9 12 15 6"></polyline>
					</svg>
					All prescriptions
				</a>
				<h1 title={prescription.filename}>{truncateFilename(prescription.filename)}</h1>
			</div>
			<button type="button" class="btn-delete" onclick={() => showDeleteConfirm = true}>
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<polyline points="3 6 5 6 21 6"></polyline>
					<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
				</svg>
				Delete
			</button>
		</header>

		{#if showDeleteConfirm}
			<div class="delete-confirm glass-panel">
				<div class="delete-icon">
					<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<circle cx="12" cy="12" r="10"></circle>
						<line x1="12" y1="8" x2="12" y2="12"></line>
						<line x1="12" y1="16" x2="12.01" y2="16"></line>
					</svg>
				</div>
				<div class="delete-content">
					<p class="delete-title">Delete this prescription?</p>
					<p class="delete-desc">This will permanently delete the prescription, all {data.versions.length} version(s), and any associated finetune corrections.</p>
				</div>
				<div class="delete-actions">
					<button type="button" class="btn-cancel" onclick={() => showDeleteConfirm = false}>
						Cancel
					</button>
					<form 
						method="POST" 
						action="?/delete"
						use:enhance={() => {
							isDeleting = true;
							return async ({ result }) => {
								isDeleting = false;
								if (result.type === 'redirect') {
									goto('/prescriptions');
								}
							};
						}}
					>
						<button type="submit" class="btn-confirm-delete" disabled={isDeleting}>
							{isDeleting ? 'Deleting...' : 'Yes, Delete'}
						</button>
					</form>
				</div>
			</div>
		{/if}

		<div class="meta-bar">
			<div class="meta-info">
				<span class="status-pill {selectedVersion.status === 'failed' ? 'error' : selectedVersion.status === 'completed' ? 'success' : 'warning'}">
					{selectedVersion.status}
				</span>
				<span class="meta-text">{selectedVersion.model}</span>
				<span class="meta-text">{selectedVersion.processingAttempts} attempt(s)</span>
				{#if selectedVersion.completedAt}
					<span class="meta-text">Completed {formatDate(selectedVersion.completedAt)}</span>
				{/if}
			</div>
			<div class="cost-info">
				<span class="cost-label">Version cost</span>
				<strong class="cost-value">{formatCurrency(selectedVersion.calculatedCostUsd, data.settings)}</strong>
				{#if selectedVersion.calculatedCostUsd !== null}
					<small class="cost-usd">{formatUsd(selectedVersion.calculatedCostUsd)} USD</small>
				{/if}
				{#if selectedVersion.costSource !== 'unavailable'}
					<small class="cost-source">({selectedVersion.costSource})</small>
				{/if}
			</div>
		</div>
		
		{#if selectedVersion.calculatedCostUsd === null && selectedVersion.status === 'completed'}
			<p class="cost-note">Usage was not recorded for this historical result. Regenerate it to measure cost.</p>
		{/if}

		<div class="grid">
			<section class="panel glass-panel preview-panel">
				<div class="panel-heading">
					<h2>Original upload</h2>
					<a href={`/prescriptions/${prescription.id}/file`} target="_blank" class="open-link">
						<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
							<polyline points="15 3 21 3 21 9"></polyline>
							<line x1="10" y1="14" x2="21" y2="3"></line>
						</svg>
						Open
					</a>
				</div>
				{#if prescription.mimeType === 'application/pdf'}
					<iframe title="{prescription.filename} preview" src={`/prescriptions/${prescription.id}/file`}></iframe>
				{:else}
					<img src={`/prescriptions/${prescription.id}/file`} alt={`Preview of ${prescription.filename}`} />
				{/if}
			</section>

			<section class="panel glass-panel">
				<div class="panel-heading">
					<h2>Generated data · v{selectedVersion.version}</h2>
				</div>
				
				<div class="result-actions">
					{#if !isEditing}
						<div class="mode-switch">
							<button class:active={displayMode === 'human'} type="button" onclick={() => (displayMode = 'human')}>Table</button>
							<button class:active={displayMode === 'machine'} type="button" onclick={() => (displayMode = 'machine')}>JSON</button>
						</div>
						{#if selectedVersion.status === 'completed'}
							<button type="button" class="action-btn edit" onclick={() => (isEditing = true)}>Edit</button>
						{/if}
						<form method="POST" action="?/regenerate" use:enhance={regenerateWithLoading} class="regen-form">
							<select name="model" class="glass-input" aria-label="Generation model">
								{#each data.models as model}
									<option value={model} selected={model === data.defaultModel}>{model}</option>
								{/each}
							</select>
							<button type="submit" class="primary-btn small" disabled={isRegenerating}>
								{isRegenerating ? 'Generating…' : 'Regenerate'}
							</button>
						</form>
					{/if}
				</div>

				{#if editedData && !isEditing}
					<div class="pending-changes">
						<span>You have unsaved changes</span>
						<div class="pending-actions">
							<button class="primary-btn small" type="button" onclick={saveCorrection} disabled={isSavingEdit}>
								{isSavingEdit ? 'Saving...' : 'Save Correction'}
							</button>
							<button class="action-btn discard" type="button" onclick={() => (editedData = null)}>Discard</button>
						</div>
					</div>
				{/if}

				{#if isRegenerating}
					<p class="loading" role="status" aria-live="polite">
						<span class="spinner"></span> Generating a new version…
					</p>
				{/if}
				
				{#if selectedVersion.status === 'failed'}
					<div class="notice error">
						<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
							<circle cx="12" cy="12" r="10"></circle>
							<line x1="12" y1="8" x2="12" y2="12"></line>
							<line x1="12" y1="16" x2="12.01" y2="16"></line>
						</svg>
						{selectedVersion.processingError ?? 'Extraction failed. You can regenerate this result.'}
					</div>
				{:else if selectedVersion.status === 'queued' || selectedVersion.status === 'processing'}
					<div class="notice processing" role="status" aria-live="polite">
						<span class="spinner"></span>
						<span>The original upload is saved. Extraction is running in the background and this page will update automatically.</span>
					</div>
				{/if}

				{#if isEditing}
					<PrescriptionEditor
						extractedData={editedData ?? selectedVersion.extractedData}
						isEditing={true}
						on:save={handleEditSave}
						on:cancel={handleEditCancel}
					/>
				{:else if displayMode === 'human'}
					<div class="fields">
						{#each fields as [key, item]}
							<div class="field">
								<div class="field-label">{label(key)}</div>
								{#if typeof item === 'object' && item !== null}<pre>{value(item)}</pre>{:else}<div class="field-value">{value(item)}</div>{/if}
							</div>
						{/each}
					</div>
				{:else}
					<pre class="json-result">{json}</pre>
				{/if}
				
				<div class="history">
					<div class="history-title">Version History</div>
					<div class="history-list">
						{#each data.versions as version}
							<a class="history-item" class:current={version.version === selectedVersion.version} href={`/prescriptions/${prescription.id}?version=${version.version}`}>
								<span class="version-num">v{version.version}</span>
								<span class="version-status {version.status}">{version.status}</span>
							</a>
						{/each}
					</div>
				</div>
			</section>
		</div>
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

	/* Topbar */
	.topbar {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 24px;
		padding: 48px 0 24px;
	}

	.topbar-left {
		min-width: 0;
		flex: 1;
	}

	.back {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		margin-bottom: 12px;
		color: var(--primary-glow);
		font-size: 0.85rem;
		font-weight: 600;
		text-decoration: none;
		transition: all 0.2s;
	}

	.back:hover {
		color: #86efac;
	}

	h1 {
		margin: 0;
		font-size: clamp(1.5rem, 4vw, 2.5rem);
		font-weight: 700;
		letter-spacing: -0.03em;
		color: var(--text-primary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	h2 {
		margin: 0;
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.btn-delete {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 40px;
		padding: 0 16px;
		background: rgba(239, 68, 68, 0.1);
		color: #f87171;
		border: 1px solid rgba(239, 68, 68, 0.3);
		border-radius: 10px;
		font-size: 0.85rem;
		font-weight: 700;
		transition: all 0.3s;
		flex-shrink: 0;
	}

	.btn-delete:hover {
		background: rgba(239, 68, 68, 0.2);
		border-color: rgba(239, 68, 68, 0.5);
	}

	/* Delete Confirm */
	.delete-confirm {
		display: flex;
		align-items: flex-start;
		gap: 16px;
		padding: 20px 24px;
		margin-bottom: 24px;
		border-color: rgba(239, 68, 68, 0.3) !important;
	}

	.delete-icon {
		flex-shrink: 0;
		width: 44px;
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(239, 68, 68, 0.15);
		border-radius: 12px;
		color: #f87171;
	}

	.delete-content {
		flex: 1;
		min-width: 0;
	}

	.delete-title {
		margin: 0 0 6px;
		font-size: 1rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.delete-desc {
		margin: 0;
		font-size: 0.85rem;
		color: var(--text-muted);
		line-height: 1.5;
	}

	.delete-actions {
		display: flex;
		gap: 10px;
		flex-shrink: 0;
	}

	.btn-cancel {
		min-height: 38px;
		padding: 0 16px;
		background: rgba(255, 255, 255, 0.05);
		color: var(--text-secondary);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 8px;
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.3s;
	}

	.btn-cancel:hover {
		background: rgba(255, 255, 255, 0.1);
	}

	.btn-confirm-delete {
		min-height: 38px;
		padding: 0 16px;
		background: #ef4444;
		color: white;
		border: none;
		border-radius: 8px;
		font-size: 0.85rem;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.3s;
	}

	.btn-confirm-delete:hover:not(:disabled) {
		background: #dc2626;
	}

	.btn-confirm-delete:disabled {
		opacity: 0.6;
		cursor: wait;
	}

	/* Meta Bar */
	.meta-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 20px;
		padding: 16px 0;
		margin-bottom: 8px;
		border-bottom: 1px solid rgba(255, 255, 255, 0.08);
	}

	.meta-info {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.meta-text {
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.cost-info {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.cost-label {
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	.cost-value {
		font-size: 1rem;
		font-weight: 700;
		color: var(--primary-glow);
	}

	.cost-usd,
	.cost-source {
		font-size: 0.7rem;
		color: var(--text-muted);
		text-transform: capitalize;
	}

	.cost-note {
		margin: 0 0 20px;
		padding: 12px 16px;
		background: rgba(251, 191, 36, 0.1);
		border: 1px solid rgba(251, 191, 36, 0.2);
		border-radius: 10px;
		font-size: 0.82rem;
		color: var(--warning-text);
	}

	/* Grid */
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
		gap: 20px;
	}

	.panel {
		padding: 24px;
		min-width: 0;
	}

	.panel-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin-bottom: 20px;
	}

	.open-link {
		display: flex;
		align-items: center;
		gap: 6px;
		color: var(--primary-glow);
		font-size: 0.8rem;
		font-weight: 600;
		text-decoration: none;
		transition: color 0.2s;
	}

	.open-link:hover {
		color: #86efac;
	}

	/* Preview */
	img, iframe {
		display: block;
		width: 100%;
		height: 500px;
		border: 0;
		border-radius: 12px;
		background: rgba(0, 0, 0, 0.3);
		object-fit: contain;
	}

	/* Result Actions */
	.result-actions {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
		margin-bottom: 20px;
		padding-bottom: 16px;
		border-bottom: 1px solid rgba(255, 255, 255, 0.08);
	}

	.mode-switch {
		display: flex;
		padding: 4px;
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 10px;
	}

	.mode-switch button {
		min-height: 32px;
		padding: 0 14px;
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: var(--text-muted);
		font-size: 0.78rem;
		font-weight: 700;
		cursor: pointer;
		transition: all 0.3s;
	}

	.mode-switch button:hover {
		color: var(--text-secondary);
	}

	.mode-switch button.active {
		background: rgba(255, 255, 255, 0.1);
		color: var(--text-primary);
	}

	.action-btn {
		min-height: 32px;
		padding: 0 14px;
		font-size: 0.78rem;
		font-weight: 700;
		color: var(--text-secondary);
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 8px;
		cursor: pointer;
		transition: all 0.3s;
	}

	.action-btn:hover {
		background: rgba(255, 255, 255, 0.1);
		color: var(--text-primary);
	}

	.action-btn.edit {
		color: var(--primary-glow);
		border-color: rgba(74, 222, 128, 0.3);
	}

	.action-btn.edit:hover {
		background: rgba(74, 222, 128, 0.1);
	}

	.action-btn.discard {
		color: var(--error-text);
		border-color: rgba(239, 68, 68, 0.3);
	}

	.action-btn.discard:hover {
		background: rgba(239, 68, 68, 0.1);
	}

	.regen-form {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-left: auto;
	}

	.regen-form select {
		min-height: 32px;
		max-width: 160px;
		padding: 0 10px;
		font-size: 0.75rem;
	}

	.primary-btn.small {
		min-height: 32px;
		padding: 0 14px;
		font-size: 0.78rem;
	}

	/* Pending Changes */
	.pending-changes {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 14px 18px;
		margin-bottom: 16px;
		background: rgba(251, 191, 36, 0.1);
		border: 1px solid rgba(251, 191, 36, 0.2);
		border-radius: 12px;
		font-size: 0.85rem;
		color: var(--warning-text);
	}

	.pending-actions {
		display: flex;
		gap: 10px;
	}

	/* Notice */
	.notice {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 14px 16px;
		margin-bottom: 16px;
		border-radius: 12px;
		font-size: 0.85rem;
	}

	.notice.error {
		background: rgba(239, 68, 68, 0.1);
		border: 1px solid rgba(239, 68, 68, 0.2);
		color: #f87171;
	}

	.notice.processing {
		background: rgba(251, 191, 36, 0.1);
		border: 1px solid rgba(251, 191, 36, 0.2);
		color: var(--warning-text);
	}

	.loading {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 0 0 16px;
		color: var(--primary-glow);
		font-size: 0.85rem;
	}

	.spinner {
		width: 16px;
		height: 16px;
		border: 2px solid rgba(74, 222, 128, 0.3);
		border-top-color: var(--primary-glow);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to { transform: rotate(360deg); }
	}

	/* Fields */
	.fields {
		display: grid;
		gap: 10px;
		max-height: 450px;
		overflow-y: auto;
	}

	.field {
		padding: 14px;
		background: rgba(255, 255, 255, 0.03);
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 10px;
	}

	.field-label {
		margin-bottom: 8px;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.field-value {
		color: var(--text-primary);
		font-size: 0.9rem;
	}

	pre {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.8rem;
		color: var(--text-secondary);
	}

	.json-result {
		max-height: 450px;
		overflow: auto;
		padding: 18px;
		background: rgba(0, 0, 0, 0.3);
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 12px;
		color: var(--primary-glow);
		line-height: 1.6;
	}

	/* History */
	.history {
		margin-top: 20px;
		padding-top: 20px;
		border-top: 1px solid rgba(255, 255, 255, 0.08);
	}

	.history-title {
		margin-bottom: 12px;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.history-list {
		display: grid;
		gap: 6px;
	}

	.history-item {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 10px 12px;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 8px;
		font-size: 0.8rem;
		color: var(--text-secondary);
		text-decoration: none;
		transition: all 0.3s;
	}

	.history-item:hover {
		background: rgba(255, 255, 255, 0.05);
		border-color: rgba(255, 255, 255, 0.1);
	}

	.history-item.current {
		background: rgba(74, 222, 128, 0.1);
		border-color: rgba(74, 222, 128, 0.3);
	}

	.version-num {
		font-weight: 700;
		color: var(--text-primary);
	}

	.history-item.current .version-num {
		color: var(--primary-glow);
	}

	.version-status {
		font-size: 0.72rem;
		font-weight: 600;
		text-transform: capitalize;
	}

	.version-status.completed { color: var(--success-text); }
	.version-status.failed { color: var(--error-text); }
	.version-status.processing, .version-status.queued { color: var(--warning-text); }

	/* Responsive */
	@media (max-width: 900px) {
		.content-wrapper {
			padding: 24px 20px;
		}

		.grid {
			grid-template-columns: 1fr;
		}

		img, iframe {
			height: 350px;
		}

		.topbar {
			flex-direction: column;
			align-items: flex-start;
			gap: 16px;
		}

		.btn-delete {
			align-self: flex-start;
		}

		.delete-confirm {
			flex-direction: column;
		}

		.delete-actions {
			width: 100%;
		}

		.delete-actions button,
		.delete-actions form {
			flex: 1;
		}

		.delete-actions form button {
			width: 100%;
		}

		.meta-bar {
			flex-direction: column;
			align-items: flex-start;
			gap: 12px;
		}

		.result-actions {
			flex-direction: column;
			align-items: flex-start;
		}

		.regen-form {
			margin-left: 0;
			width: 100%;
		}

		.regen-form select {
			flex: 1;
			max-width: none;
		}
	}
</style>
