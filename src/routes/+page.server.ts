import { fail } from '@sveltejs/kit';
import { MAX_COMPRESSED_IMAGE_BYTES, MAX_UPLOAD_BYTES } from '$lib/upload-limits';
import { dev } from '$app/environment';
import type { Actions, PageServerLoad } from './$types';
import {
	AUTH_COOKIE,
	AUTH_COOKIE_MAX_AGE,
	AUTH_KEY,
	MODELS,
	type Model
} from '$lib/server/config';
import {
	createPrescriptionVersion,
	getPrescriptionSource,
	getPrescriptionUpload,
	getPrescriptionVersion,
	getAppSettings,
	savePrescriptionUpload,
	updatePrescriptionExtractedData,
	saveFinetuningCorrection
} from '$lib/server/db';
import { dispatchProcessing, shouldQueueProcessing } from '$lib/server/dispatch';

const MAX_FILE_SIZE = MAX_UPLOAD_BYTES;
const ACCEPTED_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

export const load: PageServerLoad = ({ locals }) => ({
	authenticated: locals.authenticated
});

export const actions: Actions = {
	authenticate: async ({ request, cookies }) => {
		const headerKey = request.headers.get('X-DeshiCode-Key')?.trim();
		const formData = headerKey ? null : await request.formData();
		const key = headerKey || String(formData?.get('key') ?? '').trim();

		if (key !== AUTH_KEY) {
			return fail(401, { type: 'error', message: 'That access key is not valid.' });
		}

		cookies.set(AUTH_COOKIE, key, {
			path: '/',
			maxAge: AUTH_COOKIE_MAX_AGE,
			httpOnly: true,
			secure: !dev,
			sameSite: 'lax'
		});

		return { type: 'authenticated' as const };
	},

	logout: async ({ cookies }) => {
		cookies.delete(AUTH_COOKIE, { path: '/' });
		return { type: 'logged-out' as const };
	},

	upload: async ({ request, locals, platform }) => {
		if (!locals.authenticated) {
			return fail(401, { type: 'error', message: 'Your access session has expired.' });
		}

		const formData = await request.formData();
		const file = formData.get('prescription');
		const defaultModel = (await getAppSettings()).defaultModel;
		const requestedModel = String(formData.get('model') ?? defaultModel);
		const model: Model = MODELS.includes(requestedModel as Model)
			? (requestedModel as Model)
			: defaultModel;

		if (!(file instanceof File) || file.size === 0) {
			return fail(400, { type: 'error', message: 'Choose a prescription image or PDF first.' });
		}

		if (!ACCEPTED_TYPES.has(file.type)) {
			return fail(400, { type: 'error', message: 'Only PDF, JPEG, PNG, and WebP files are supported.' });
		}

		if (file.size > MAX_FILE_SIZE) {
			return fail(400, { type: 'error', message: 'Files must be smaller than 10 MB.' });
		}

		if (file.type.startsWith('image/') && file.size > MAX_COMPRESSED_IMAGE_BYTES) {
			return fail(400, { type: 'error', message: 'Image exceeds the D1 storage limit. Enable browser image compression or upload a smaller JPEG.' });
		}

		try {
			const fileData = new Uint8Array(await file.arrayBuffer());
			const upload = await savePrescriptionUpload({
				filename: file.name || 'prescription',
				mimeType: file.type,
				fileSize: file.size,
				fileData,
				model,
				platform
			});
			const version = await getPrescriptionVersion(upload.id, upload.currentVersion);
			if (!version) throw new Error('The initial result version could not be created.');

			const processed = await dispatchProcessing({
				upload,
				version,
				fileData,
				mimeType: file.type,
				platform
			});
			if (!processed) return { type: 'uploaded' as const, upload, version };
			return { type: 'uploaded' as const, upload: processed.upload, version: processed.version };
		} catch {
			return fail(500, {
				type: 'error',
				message: 'The upload could not be saved. Check the database connection and try again.'
			});
		}
	},

	regenerate: async ({ request, locals, platform }) => {
		if (!locals.authenticated) {
			return fail(401, { type: 'error', message: 'Your access session has expired.' });
		}

		const formData = await request.formData();
		const id = Number(formData.get('id'));
		if (!Number.isSafeInteger(id) || id <= 0) {
			return fail(400, { type: 'error', message: 'That prescription result could not be found.' });
		}

		try {
			const upload = await getPrescriptionUpload(id);
			if (!upload) {
				return fail(404, { type: 'error', message: 'That prescription result could not be found.' });
			}
			const version = await createPrescriptionVersion(upload.id, upload.model as Model);
			const queuedUpload = await getPrescriptionUpload(id);
			if (!queuedUpload) throw new Error('The regenerated prescription could not be loaded.');
			const fileData = shouldQueueProcessing(platform)
				? undefined
				: (await getPrescriptionSource(id, platform))?.fileData;
			const processed = await dispatchProcessing({
				upload: queuedUpload,
				version,
				fileData,
				mimeType: queuedUpload.mimeType,
				platform
			});
			if (!processed) return { type: 'uploaded' as const, upload: queuedUpload, version };

			return { type: 'uploaded' as const, upload: processed.upload, version: processed.version };
		} catch {
			return fail(500, {
				type: 'error',
				message: 'The result could not be regenerated. The original upload remains saved.'
			});
		}
	},

	saveEdit: async ({ request, locals, cookies, platform }) => {
		if (!locals.authenticated) {
			return fail(401, { type: 'error', message: 'Your access session has expired.' });
		}

		const formData = await request.formData();
		const id = Number(formData.get('id'));
		const versionId = Number(formData.get('versionId'));
		const extractedDataRaw = formData.get('extractedData');

		if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(versionId) || versionId <= 0) {
			return fail(400, { type: 'error', message: 'Invalid prescription or version ID.' });
		}

		if (typeof extractedDataRaw !== 'string') {
			return fail(400, { type: 'error', message: 'Invalid extracted data format.' });
		}

		let extractedData: Record<string, unknown>;
		try {
			extractedData = JSON.parse(extractedDataRaw);
		} catch {
			return fail(400, { type: 'error', message: 'Invalid JSON in extracted data.' });
		}

		try {
			// Get the original prescription with image data
			const source = await getPrescriptionSource(id, platform);
			if (!source) {
				return fail(404, { type: 'error', message: 'Prescription not found.' });
			}

			// Update the prescription data
			await updatePrescriptionExtractedData(id, versionId, extractedData);

			// Save the correction for fine-tuning
			const editorKey = cookies.get(AUTH_COOKIE) ?? undefined;
			await saveFinetuningCorrection({
				prescriptionId: id,
				versionId,
				correctedData: extractedData,
				imageData: source.fileData,
				platform,
				imageMimeType: source.upload.mimeType,
				editorKey
			});

			return { type: 'saved' as const };
		} catch (error) {
			console.error('Failed to save edit:', error);
			return fail(500, {
				type: 'error',
				message: 'The correction could not be saved. Please try again.'
			});
		}
	}
};
