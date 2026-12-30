import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { AUTH_COOKIE, MODELS, type Model } from '$lib/server/config';
import {
	createPrescriptionVersion,
	deletePrescription,
	getPrescriptionSource,
	getPrescriptionUpload,
	getPrescriptionVersion,
	getAppSettings,
	listPrescriptionVersions,
	updatePrescriptionExtractedData,
	saveFinetuningCorrection
} from '$lib/server/db';
import { dispatchProcessing, shouldQueueProcessing } from '$lib/server/dispatch';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.authenticated) redirect(303, '/');

	const id = Number(params.id);
	if (!Number.isSafeInteger(id) || id <= 0) error(404, 'Prescription not found');

	const prescription = await getPrescriptionUpload(id);
	if (!prescription) error(404, 'Prescription not found');

	const versions = await listPrescriptionVersions(id);
	const requestedVersion = Number(url.searchParams.get('version') ?? prescription.currentVersion);
	const selectedVersion = versions.find((version) => version.version === requestedVersion) ?? versions[0];
	if (!selectedVersion) error(404, 'Prescription version not found');

	const settings = await getAppSettings();
	return { prescription, versions, selectedVersion, models: MODELS, defaultModel: settings.defaultModel, settings };
};

export const actions: Actions = {
	regenerate: async ({ locals, params, request, platform }) => {
		if (!locals.authenticated) return fail(401, { type: 'error', message: 'Your access session has expired.' });

		const id = Number(params.id);
		const upload = await getPrescriptionUpload(id);
		if (!upload) return fail(404, { type: 'error', message: 'Prescription not found.' });

		const formData = await request.formData();
		const defaultModel = (await getAppSettings()).defaultModel;
		const requestedModel = String(formData.get('model') ?? defaultModel);
		const model: Model = MODELS.includes(requestedModel as Model)
			? (requestedModel as Model)
			: defaultModel;
		const version = await createPrescriptionVersion(upload.id, model);
		const queuedUpload = await getPrescriptionUpload(id);
		if (!queuedUpload) return fail(404, { type: 'error', message: 'Prescription not found.' });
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
	},

	saveEdit: async ({ locals, params, request, url, cookies, platform }) => {
		if (!locals.authenticated) return fail(401, { type: 'error', message: 'Your access session has expired.' });

		const id = Number(params.id);
		const formData = await request.formData();
		const extractedDataRaw = formData.get('extractedData');

		if (!Number.isSafeInteger(id) || id <= 0) {
			return fail(400, { type: 'error', message: 'Invalid prescription ID.' });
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
			// Get the prescription and determine the version
			const prescription = await getPrescriptionUpload(id);
			if (!prescription) {
				return fail(404, { type: 'error', message: 'Prescription not found.' });
			}

			// Use the version from URL param or current version
			const requestedVersion = Number(url.searchParams.get('version') ?? prescription.currentVersion);
			const version = await getPrescriptionVersion(id, requestedVersion);
			if (!version) {
				return fail(404, { type: 'error', message: 'Prescription version not found.' });
			}

			// Get the source with image data
			const source = await getPrescriptionSource(id, platform);
			if (!source) {
				return fail(404, { type: 'error', message: 'Prescription source not found.' });
			}

			// Update the prescription data
			await updatePrescriptionExtractedData(id, version.id, extractedData);

			// Save the correction for fine-tuning
			const editorKey = cookies.get(AUTH_COOKIE) ?? undefined;
			await saveFinetuningCorrection({
				prescriptionId: id,
				versionId: version.id,
				correctedData: extractedData,
				imageData: source.fileData,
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
	},

	delete: async ({ locals, params, platform }) => {
		if (!locals.authenticated) return fail(401, { type: 'error', message: 'Your access session has expired.' });

		const id = Number(params.id);
		if (!Number.isSafeInteger(id) || id <= 0) {
			return fail(400, { type: 'error', message: 'Invalid prescription ID.' });
		}

		const bucket = platform?.env?.PRESCRIPTION_BUCKET;

		try {
			await deletePrescription(id, bucket);
		} catch (err) {
			console.error('[Prescription] Delete error:', err);
			return fail(500, {
				type: 'error',
				message: err instanceof Error ? err.message : 'Failed to delete prescription.'
			});
		}

		redirect(302, '/prescriptions');
	}
};
