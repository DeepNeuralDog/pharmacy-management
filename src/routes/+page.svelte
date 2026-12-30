<script lang="ts">
	import '../app.css';
	import { enhance } from "$app/forms";
	import { onDestroy } from "svelte";
	import type { SubmitFunction } from "@sveltejs/kit";
	import type { ActionData, PageData } from "./$types";
	import Header from "$lib/Header.svelte";
	import { compressPrescriptionImage } from "$lib/imageProcessing";
	import PrescriptionEditor from "$lib/PrescriptionEditor.svelte";
	import ProcessingNotice, {
		type ProcessingNotice as ProcessingNoticeData,
	} from "$lib/ProcessingNotice.svelte";

	let { data, form } = $props<{ data: PageData; form: any }>();
	type UploadedResult = any;

	let displayMode: "human" | "machine" = $state("human");
	let isGenerating = $state(false);
	let isRegenerating = $state(false);
	let isEditing = $state(false);
	let isSavingEdit = $state(false);
	let editedData: Record<string, unknown> | null = $state(null);
	let liveResult: UploadedResult | null = $state(null);
	let pollTimer: ReturnType<typeof setTimeout> | undefined;
	let pollKey = "";
	let notice: ProcessingNoticeData | null = $state(null);
	let nextNoticeId = 0;

	const isPending = (status: string) => status === "queued" || status === "processing";

	function notify(kind: ProcessingNoticeData["kind"], message: string) {
		notice = { id: ++nextNoticeId, kind, message };
	}

	function stopPolling() {
		if (pollTimer) clearTimeout(pollTimer);
		pollTimer = undefined;
		pollKey = "";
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
					const previousStatus = version?.status;
					const result = (await response.json()) as UploadedResult;
					liveResult = result;
					if (!isPending(result.version.status)) {
						if (previousStatus && isPending(previousStatus) && result.version.status === "failed") {
							notify(
								"error",
								result.version.processingError ?? `Extraction failed for ${result.upload.filename}.`,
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

	const submitWithLoading: SubmitFunction = async ({ formData, cancel }) => {
		const file = formData.get("prescription");
		if (file instanceof File && file.type.startsWith("image/")) {
			isGenerating = true;
			try {
				const compressed = await compressPrescriptionImage(file);
				formData.set("prescription", compressed, compressed.name);
			} catch (error) {
				cancel();
				isGenerating = false;
				notify("error", error instanceof Error ? error.message : "Image compression failed.");
				return;
			}
		}
		stopPolling();
		liveResult = null;
		notice = null;
		isGenerating = true;
		return async ({ update }) => {
			await update();
			isGenerating = false;
			isEditing = false;
			editedData = null;
		};
	};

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

	let persistentUpload: any = $state(null);
	let persistentVersion: any = $state(null);

	$effect(() => {
		const activeResult = liveResult ?? (form?.type === "uploaded" ? form : null);
		if (activeResult) {
			persistentUpload = activeResult.upload;
			persistentVersion = activeResult.version;
		}
	});

	let upload = $derived(persistentUpload);
	let version = $derived(persistentVersion);
	$effect(() => {
		if (form?.type === "error") notify("error", form.message);
	});
	$effect(() => {
		if (upload && version && isPending(version.status)) startPolling(upload.id, version.version);
	});
	let extractedJson = $derived(upload
		? JSON.stringify(editedData ?? upload.extractedData, null, 2)
		: "");
	let fields = $derived(upload
		? Object.entries(editedData ?? upload.extractedData).filter(
				([key]) => key !== "schemaVersion",
			)
		: []);

	function handleEditSave(
		event: CustomEvent<{ data: Record<string, unknown> }>,
	) {
		editedData = event.detail.data;
		isEditing = false;
	}

	function handleEditCancel() {
		isEditing = false;
	}

	async function saveCorrection() {
		if (!upload || !version || !editedData) return;
		isSavingEdit = true;

		const formData = new FormData();
		formData.append("id", String(upload.id));
		formData.append("versionId", String(version.id));
		formData.append("extractedData", JSON.stringify(editedData));

		try {
			const response = await fetch("?/saveEdit", {
				method: "POST",
				body: formData,
			});
			if (response.ok) {
				if (upload) {
					upload.extractedData = editedData;
				}
				editedData = null;
			}
		} finally {
			isSavingEdit = false;
		}
	}

	const label = (key: string) =>
		key
			.replace(/([A-Z])/g, " $1")
			.replace(/^./, (value) => value.toUpperCase());
	const value = (item: unknown) =>
		item === null || item === undefined || item === ""
			? "Not available"
			: typeof item === "object"
				? JSON.stringify(item, null, 2)
				: String(item);
</script>

<svelte:head>
	<title>Prescription Reader</title>
	<meta
		name="description"
		content="Upload a prescription and inspect its extracted data."
	/>
</svelte:head>

{#if !data.authenticated}
	<main class="gate-shell">
		<!-- Background Glows -->
		<div class="bg-glow bg-glow-1"></div>
		<div class="bg-glow bg-glow-2"></div>
		
		<section class="gate-card glass-panel" aria-labelledby="gate-title">
			<div class="eyebrow">DeshiCode proof of concept</div>
			<h1 id="gate-title">Prescription Reader</h1>
			<p class="lede">
				A focused workspace for turning prescription documents into
				reviewable data.
			</p>

			<form
				method="POST"
				action="?/authenticate"
				use:enhance
				class="access-form"
			>
				<label for="key">Access key</label>
				<div class="input-row">
					<input
						id="key"
						name="key"
						type="password"
						autocomplete="off"
						required
						placeholder="Enter your access key"
						class="glass-input"
					/>
					<button type="submit" class="primary-btn">Continue</button>
				</div>
				{#if form?.type === "error"}
					<p class="error" role="alert">{form.message}</p>
				{/if}
			</form>
		</section>
	</main>
{:else}
	<main class="app-shell">
		<!-- Background Glows -->
		<div class="bg-glow bg-glow-1"></div>
		<div class="bg-glow bg-glow-2"></div>
		<div class="bg-glow bg-glow-3"></div>
		
		<div class="content-wrapper">
			<Header />
			<ProcessingNotice {notice} ondismiss={() => (notice = null)} />

			<section class="intro">
				<div class="intro-content">
					<div class="intro-badges">
						<span class="eyebrow">Secure intake</span>
						<span class="badge-divider"></span>
						<span class="status-badge">
							<span class="status-dot"></span>
							HIPAA Compliant
						</span>
					</div>
					<h2 class="hero-title">Bring a prescription into focus.</h2>
					<p class="lede">
						Digitize medical records with precision. Our AI extracts structured clinical data while maintaining full document provenance.
					</p>
				</div>
				<div class="status-pill">
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
						<circle cx="12" cy="12" r="10"></circle>
						<polyline points="12 6 12 12 16 14"></polyline>
					</svg>
					Session active for 24h
				</div>
			</section>

			<div class="workspace-grid">
				<section class="panel glass-panel upload-panel" aria-labelledby="upload-title">
					<div class="panel-glow"></div>
					
					<div class="panel-heading">
						<div>
							<p class="eyebrow-muted">01 / Document Input</p>
							<h3 id="upload-title">Add prescription</h3>
						</div>
						<div class="file-types">PDF · JPG · PNG · WebP</div>
					</div>

					<form
						method="POST"
						action="?/upload"
						enctype="multipart/form-data"
						use:enhance={submitWithLoading}
						class="upload-form"
						aria-busy={isGenerating}
					>
						<label class="dropzone" for="prescription">
							<div class="upload-icon">
								<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
									<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
									<polyline points="17 8 12 3 7 8"></polyline>
									<line x1="12" y1="3" x2="12" y2="15"></line>
								</svg>
							</div>
							<strong>Choose a file or capture image</strong>
							<span class="dropzone-hint">Drag and drop your document here or browse your system</span>
							<span class="dropzone-meta">Images are resized and saved as JPEG · PDF up to 10 MiB</span>
							<input
								id="prescription"
								name="prescription"
								type="file"
								accept="image/*,.pdf"
								capture="environment"
								required
							/>
						</label>

						<div class="form-footer">
							<div class="model-select-wrapper">
								<label for="model">Extraction model</label>
								<select id="model" name="model" class="glass-input">
									{#each data.models as model}
										<option
											value={model}
											selected={model === data.defaultModel}
											>{model}</option
										>
									{/each}
								</select>
							</div>
							<button type="submit" class="primary-btn" disabled={isGenerating}>
								{#if isGenerating}
									<span class="spinner"></span>
									Processing...
								{:else}
									Start Analysis
									<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
										<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
									</svg>
								{/if}
							</button>
						</div>
						{#if form?.type === "error"}
							<p class="error" role="alert">{form.message}</p>
						{/if}
					</form>
				</section>

				<section
					class="panel glass-panel results-panel"
					aria-labelledby="results-title"
				>
					<div class="panel-glow"></div>
					
					<div class="panel-heading">
						<div>
							<p class="eyebrow-muted">02 / Output Analysis</p>
							<h3 id="results-title">Extracted data</h3>
						</div>
						{#if !isEditing}
							<div class="mode-switch">
								<button
									class:active={displayMode === "human"}
									type="button"
									onclick={() => (displayMode = "human")}
									>Table</button
								>
								<button
									class:active={displayMode === "machine"}
									type="button"
									onclick={() => (displayMode = "machine")}
									>JSON</button
								>
							</div>
						{/if}
					</div>

					{#if upload}
						<div class="result-meta">
							<strong>{upload.filename}</strong>
							<div class="result-meta-right">
								<span class="status-pill {upload.status === 'failed' ? 'error' : upload.status === 'completed' ? 'success' : 'warning'}">
									{upload.status}
								</span>
								<span class="model-tag">{upload.model}</span>
								{#if !isEditing}
									{#if upload.status === "completed"}
										<button
											class="action-btn edit"
											type="button"
											onclick={() => (isEditing = true)}
											>Edit</button
										>
									{/if}
									<form
										method="POST"
										action="?/regenerate"
										use:enhance={regenerateWithLoading}
										style="display: contents"
									>
										<input
											type="hidden"
											name="id"
											value={upload.id}
										/>
										<button class="action-btn" type="submit" disabled={isRegenerating}
											>{isRegenerating ? "Regenerating..." : "Regenerate"}</button
										>
									</form>
								{/if}
							</div>
						</div>

						{#if editedData && !isEditing}
							<div class="pending-changes">
								<span>You have unsaved changes</span>
								<div class="pending-actions">
									<button
										class="primary-btn small"
										type="button"
										onclick={saveCorrection}
										disabled={isSavingEdit}
									>
										{isSavingEdit ? "Saving..." : "Save Correction"}
									</button>
									<button
										class="action-btn discard"
										type="button"
										onclick={() => (editedData = null)}
										>Discard</button
									>
								</div>
							</div>
						{/if}

						{#if isEditing}
							<PrescriptionEditor
								extractedData={editedData ?? upload.extractedData}
								isEditing={true}
								on:save={handleEditSave}
								on:cancel={handleEditCancel}
							/>
						{:else if displayMode === "human"}
							{#if upload.status === "completed"}
								<div class="fields">
									{#each fields as [key, item]}
										<div class="field">
											<div class="field-label">
												{label(key)}
											</div>
											{#if typeof item === "object" && item !== null}<pre>{value(item)}</pre>{:else}<div class="field-value">{value(item)}</div>{/if}
										</div>
									{/each}
								</div>
							{:else}
								<div class="empty-result">
									<div class="result-icon processing">
										{#if upload.status === "failed"}
											<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
												<circle cx="12" cy="12" r="10"></circle>
												<line x1="15" y1="9" x2="9" y2="15"></line>
												<line x1="9" y1="9" x2="15" y2="15"></line>
											</svg>
										{:else}
											<span class="spinner large"></span>
										{/if}
									</div>
									<h4>
										{upload.status === "failed"
											? "Extraction needs another attempt"
											: upload.status === "processing"
												? "Extraction in progress"
												: "Queued for extraction"}
									</h4>
									<p>
										{upload.status === "failed"
											? (upload.processingError ?? "Extraction failed. You can regenerate this result.")
											: "The document is saved. This page will update when results are available."}
									</p>
								</div>
							{/if}
						{:else}
							<pre class="json-result">{extractedJson}</pre>
						{/if}
					{:else}
						<div class="empty-result initial">
							<div class="result-icon">
								<div class="icon-glow"></div>
								<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
									<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon>
								</svg>
							</div>
							<h4>Ready for processing</h4>
							<p>
								Automated clinical extraction results will appear here once you upload a document.
							</p>
						</div>
					{/if}
				</section>
			</div>

			<footer>
				<p>Clinical Disclaimer: All AI-extracted data must be verified by a licensed professional.</p>
				<div class="footer-links">
					<span class="footer-link">Help Center</span>
					<span class="footer-link">Privacy Policy</span>
					<span class="version-tag">v2.4.0</span>
				</div>
			</footer>
		</div>
	</main>
{/if}

<style>
	/* Gate (Login) Page */
	.gate-shell {
		min-height: 100vh;
		display: grid;
		place-items: center;
		padding: 24px;
		position: relative;
		overflow: hidden;
	}

	.gate-card {
		width: min(100%, 520px);
		padding: 52px;
		position: relative;
		z-index: 1;
	}

	.gate-card h1 {
		margin: 16px 0 0;
		font-size: 2rem;
		font-weight: 700;
		letter-spacing: -0.03em;
		color: var(--text-primary);
	}

	.gate-card .lede {
		margin: 16px 0 0;
		color: var(--text-secondary);
		line-height: 1.6;
	}

	.access-form {
		margin-top: 36px;
	}

	.access-form label {
		display: block;
		margin-bottom: 10px;
		color: var(--text-muted);
		font-size: 0.8rem;
		font-weight: 700;
	}

	.input-row {
		display: flex;
		gap: 12px;
	}

	.input-row input {
		flex: 1;
		min-width: 0;
		min-height: 48px;
		padding: 0 16px;
	}

	/* App Shell */
	.app-shell {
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

	/* Intro Section */
	.intro {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 32px;
		padding: 60px 0 80px;
	}

	.intro-content {
		max-width: 720px;
	}

	.intro-badges {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-bottom: 24px;
	}

	.badge-divider {
		width: 48px;
		height: 1px;
		background: rgba(255, 255, 255, 0.1);
	}

	.status-badge {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 8px 16px;
		font-size: 0.7rem;
		font-weight: 700;
		color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.1);
		border: 1px solid rgba(74, 222, 128, 0.2);
		border-radius: 99px;
	}

	.status-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--primary-glow);
		box-shadow: 0 0 10px var(--primary-glow);
		animation: pulse-glow 2s infinite;
	}

	.hero-title {
		margin: 0 0 24px;
		font-size: clamp(2.5rem, 6vw, 4.5rem);
		font-weight: 700;
		line-height: 0.95;
		letter-spacing: -0.05em;
		background: linear-gradient(to bottom, #ffffff 50%, #a1a1aa 100%);
		-webkit-background-clip: text;
		-webkit-text-fill-color: transparent;
		background-clip: text;
	}

	.intro .lede {
		margin: 0;
		font-size: 1.25rem;
		color: var(--text-secondary);
		line-height: 1.6;
	}

	.intro .status-pill {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		padding: 14px 20px;
		background: rgba(255, 255, 255, 0.05);
		backdrop-filter: blur(12px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 16px;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--text-secondary);
		white-space: nowrap;
	}

	.intro .status-pill svg {
		color: var(--primary-glow);
	}

	/* Workspace Grid */
	.workspace-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 24px;
	}

	.panel {
		padding: 48px;
		min-height: 560px;
		display: flex;
		flex-direction: column;
		position: relative;
		overflow: hidden;
	}

	.panel-glow {
		position: absolute;
		top: 0;
		right: 0;
		width: 128px;
		height: 128px;
		background: var(--primary-glow);
		opacity: 0.03;
		filter: blur(60px);
		border-radius: 50%;
		pointer-events: none;
	}

	.panel-heading {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 20px;
		margin-bottom: 32px;
	}

	.panel-heading h3 {
		margin: 8px 0 0;
		font-size: 1.5rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		color: var(--text-primary);
	}

	.file-types {
		padding: 8px 14px;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--text-dimmed);
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 8px;
	}

	/* Dropzone */
	.dropzone {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 12px;
		padding: 40px;
		border: 2px dashed rgba(74, 222, 128, 0.2);
		border-radius: 16px;
		background: rgba(255, 255, 255, 0.02);
		text-align: center;
		cursor: pointer;
		transition: all 0.3s ease;
		animation: border-glow 3s infinite ease-in-out;
	}

	.dropzone:hover {
		border-color: var(--primary-glow);
		background: rgba(74, 222, 128, 0.03);
		transform: translateY(-2px);
		box-shadow: inset 0 0 30px rgba(74, 222, 128, 0.05);
	}

	.upload-icon {
		width: 80px;
		height: 80px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(255, 255, 255, 0.05);
		backdrop-filter: blur(12px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 24px;
		color: var(--primary-glow);
		margin-bottom: 16px;
		transition: all 0.3s ease;
	}

	.dropzone:hover .upload-icon {
		transform: scale(1.05);
		box-shadow: 0 0 30px rgba(74, 222, 128, 0.2);
	}

	.dropzone strong {
		font-size: 1.25rem;
		color: var(--text-primary);
	}

	.dropzone-hint {
		color: var(--text-muted);
		font-size: 0.95rem;
		max-width: 340px;
	}

	.dropzone-meta {
		margin-top: 16px;
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.15em;
		color: var(--text-dimmed);
	}

	.dropzone input {
		display: none;
	}

	/* Form Footer */
	.form-footer {
		display: flex;
		align-items: flex-end;
		gap: 20px;
		margin-top: 32px;
	}

	.model-select-wrapper {
		flex: 1;
	}

	.model-select-wrapper label {
		display: block;
		margin-bottom: 10px;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--text-dimmed);
	}

	.model-select-wrapper select {
		width: 100%;
		min-height: 48px;
		padding: 0 16px;
		border-radius: 12px;
	}

	.form-footer .primary-btn {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 48px;
		padding: 0 28px;
		flex-shrink: 0;
	}

	/* Mode Switch */
	.mode-switch {
		display: flex;
		padding: 6px;
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 16px;
	}

	.mode-switch button {
		min-height: 36px;
		padding: 0 20px;
		border: 0;
		border-radius: 12px;
		background: transparent;
		color: var(--text-muted);
		font-size: 0.8rem;
		font-weight: 700;
		transition: all 0.3s ease;
	}

	.mode-switch button:hover {
		color: var(--text-secondary);
	}

	.mode-switch button.active {
		background: rgba(255, 255, 255, 0.1);
		color: var(--text-primary);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
	}

	/* Result Meta */
	.result-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 16px 0;
		border-top: 1px solid rgba(255, 255, 255, 0.08);
		border-bottom: 1px solid rgba(255, 255, 255, 0.08);
		margin-bottom: 20px;
	}

	.result-meta strong {
		font-size: 0.9rem;
		color: var(--text-primary);
	}

	.result-meta-right {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.model-tag {
		padding: 4px 10px;
		font-size: 0.72rem;
		font-weight: 600;
		color: var(--text-muted);
		background: rgba(255, 255, 255, 0.05);
		border-radius: 6px;
	}

	.action-btn {
		min-height: 32px;
		padding: 0 14px;
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--text-secondary);
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 8px;
		transition: all 0.3s ease;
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

	/* Pending Changes */
	.pending-changes {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 14px 18px;
		margin-bottom: 20px;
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

	.primary-btn.small {
		min-height: 32px;
		padding: 0 14px;
		font-size: 0.75rem;
	}

	/* Fields */
	.fields {
		display: grid;
		gap: 12px;
		flex: 1;
		overflow-y: auto;
	}

	.field {
		padding: 16px;
		background: rgba(255, 255, 255, 0.03);
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 12px;
	}

	.field-label {
		margin-bottom: 8px;
		font-size: 0.72rem;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--text-muted);
	}

	.field-value {
		color: var(--text-primary);
		font-size: 0.9rem;
	}

	.field pre {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.8rem;
		color: var(--text-secondary);
	}

	/* JSON Result */
	.json-result {
		flex: 1;
		margin: 0;
		padding: 20px;
		background: rgba(0, 0, 0, 0.3);
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 12px;
		color: var(--primary-glow);
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.8rem;
		line-height: 1.6;
		overflow: auto;
	}

	/* Empty State */
	.empty-result {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
		padding: 48px 32px;
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid rgba(255, 255, 255, 0.05);
		border-radius: 24px;
	}

	.result-icon {
		position: relative;
		width: 72px;
		height: 72px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(255, 255, 255, 0.05);
		backdrop-filter: blur(12px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 20px;
		color: var(--primary-glow);
		margin-bottom: 24px;
	}

	.icon-glow {
		position: absolute;
		inset: -20px;
		background: var(--primary-glow);
		opacity: 0.15;
		filter: blur(40px);
		border-radius: 50%;
	}

	.result-icon.processing {
		color: var(--warning-text);
	}

	.empty-result h4 {
		margin: 0 0 12px;
		font-size: 1.25rem;
		font-weight: 700;
		color: var(--text-primary);
	}

	.empty-result p {
		margin: 0;
		max-width: 340px;
		font-size: 0.95rem;
		color: var(--text-muted);
		line-height: 1.6;
	}

	/* Spinner */
	.spinner {
		width: 16px;
		height: 16px;
		border: 2px solid rgba(10, 15, 13, 0.3);
		border-top-color: #0a0f0d;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	.spinner.large {
		width: 32px;
		height: 32px;
		border-width: 3px;
		border-color: rgba(251, 191, 36, 0.3);
		border-top-color: var(--warning-text);
	}

	/* Footer */
	footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 24px;
		margin-top: 60px;
		padding-top: 32px;
		border-top: 1px solid rgba(255, 255, 255, 0.05);
		opacity: 0.6;
		transition: opacity 0.3s ease;
	}

	footer:hover {
		opacity: 1;
	}

	footer p {
		margin: 0;
		font-size: 0.78rem;
		color: var(--text-muted);
	}

	.footer-links {
		display: flex;
		align-items: center;
		gap: 24px;
	}

	.footer-link {
		font-size: 0.8rem;
		font-weight: 700;
		color: var(--text-muted);
		cursor: default;
	}

	.version-tag {
		padding: 4px 10px;
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		color: var(--text-dimmed);
		background: rgba(255, 255, 255, 0.05);
		border-radius: 4px;
	}

	/* Error */
	.error {
		margin: 16px 0 0;
		padding: 12px 16px;
		font-size: 0.85rem;
		color: var(--error-text);
		background: var(--error-bg);
		border: 1px solid var(--error-border);
		border-radius: 10px;
	}

	/* Responsive */
	@media (max-width: 1024px) {
		.workspace-grid {
			grid-template-columns: 1fr;
		}

		.panel {
			min-height: 480px;
		}
	}

	@media (max-width: 768px) {
		.content-wrapper {
			padding: 24px 20px;
		}

		.intro {
			flex-direction: column;
			align-items: flex-start;
			padding: 40px 0 60px;
		}

		.intro .status-pill {
			align-self: flex-start;
		}

		.panel {
			padding: 28px;
		}

		.form-footer {
			flex-direction: column;
			align-items: stretch;
		}

		.form-footer .primary-btn {
			justify-content: center;
		}
	}

	@media (max-width: 480px) {
		.intro-badges {
			flex-direction: column;
			align-items: flex-start;
			gap: 12px;
		}

		.badge-divider {
			display: none;
		}

		.result-meta {
			flex-direction: column;
			align-items: flex-start;
		}

		.result-meta-right {
			width: 100%;
		}

		footer {
			flex-direction: column;
			align-items: flex-start;
		}
	}
</style>
