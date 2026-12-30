import { MAX_COMPRESSED_IMAGE_BYTES, MAX_UPLOAD_BYTES, PRESCRIPTION_IMAGE_MAX_EDGE } from './upload-limits';

/**
 * Client-side image processing utilities for benchmarking.
 * Uses canvas for resizing to avoid server-side sharp dependency issues with Cloudflare.
 */

export interface ProcessedImage {
	imageBase64: string;
	thumbnailBase64: string;
	mimeType: string;
	originalResolution: string;
	storedResolution: string;
}

export interface ImageSettings {
	maxWidth: number;
	maxHeight: number;
	thumbnailWidth: number;
	thumbnailHeight: number;
}

const DEFAULT_SETTINGS: ImageSettings = {
	maxWidth: 1024,
	maxHeight: 1024,
	thumbnailWidth: 150,
	thumbnailHeight: 150
};

/**
 * Load an image from a File object
 */
function loadImage(file: File): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.onload = () => resolve(img);
		img.onerror = () => {
			URL.revokeObjectURL(img.src);
			reject(new Error('Could not read this image.'));
		};
		img.src = URL.createObjectURL(file);
	});
}

/** Encode a resized image, reducing quality and dimensions until it fits D1. */
async function compressLoadedImage(
	img: HTMLImageElement,
	maxWidth: number,
	maxHeight: number
): Promise<{ blob: Blob; width: number; height: number }> {
	const ratio = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
	let width = Math.max(1, Math.round(img.naturalWidth * ratio));
	let height = Math.max(1, Math.round(img.naturalHeight * ratio));
	const canvas = document.createElement('canvas');
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Image processing is unavailable in this browser.');
	for (let pass = 0; pass < 8; pass++) {
		canvas.width = width;
		canvas.height = height;
		ctx.fillStyle = '#fff';
		ctx.fillRect(0, 0, width, height);
		ctx.imageSmoothingEnabled = true;
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, 0, 0, width, height);
		for (const quality of [0.88, 0.82, 0.76, 0.70, 0.64]) {
			const blob = await new Promise<Blob>((resolve, reject) => {
				canvas.toBlob((value) => value ? resolve(value) : reject(new Error('JPEG encoding failed.')), 'image/jpeg', quality);
			});
			if (blob.size <= MAX_COMPRESSED_IMAGE_BYTES) return { blob, width, height };
		}
		if (Math.max(width, height) <= 1000) break;
		width = Math.max(1, Math.round(width * 0.82));
		height = Math.max(1, Math.round(height * 0.82));
	}
	throw new Error('This image could not be compressed sufficiently. Please crop it or use a clearer, smaller image.');
}

export async function compressPrescriptionImage(file: File): Promise<File> {
	if (file.size > MAX_UPLOAD_BYTES) throw new Error('The original file must be 10 MiB or smaller.');
	const img = await loadImage(file);
	try {
		const { blob } = await compressLoadedImage(img, PRESCRIPTION_IMAGE_MAX_EDGE, PRESCRIPTION_IMAGE_MAX_EDGE);
		const name = file.name.replace(/\.[^.]*$/, '') || 'prescription';
		return new File([blob], `${name}.jpg`, { type: 'image/jpeg' });
	} finally {
		URL.revokeObjectURL(img.src);
	}
}

async function blobToBase64(blob: Blob): Promise<string> {
	const bytes = new Uint8Array(await blob.arrayBuffer());
	let binary = '';
	for (let offset = 0; offset < bytes.length; offset += 0x8000) {
		binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
	}
	return btoa(binary);
}

/**
 * Create a thumbnail using canvas with cover fit
 */
function createThumbnail(
	img: HTMLImageElement,
	thumbWidth: number,
	thumbHeight: number,
	mimeType: string,
	quality: number = 0.8
): string {
	const canvas = document.createElement('canvas');
	canvas.width = thumbWidth;
	canvas.height = thumbHeight;

	const ctx = canvas.getContext('2d');
	if (!ctx) {
		throw new Error('Failed to get canvas context');
	}

	// Calculate cover fit dimensions
	const imgRatio = img.width / img.height;
	const thumbRatio = thumbWidth / thumbHeight;

	let srcX = 0;
	let srcY = 0;
	let srcWidth = img.width;
	let srcHeight = img.height;

	if (imgRatio > thumbRatio) {
		// Image is wider - crop sides
		srcWidth = img.height * thumbRatio;
		srcX = (img.width - srcWidth) / 2;
	} else {
		// Image is taller - crop top/bottom
		srcHeight = img.width / thumbRatio;
		srcY = (img.height - srcHeight) / 2;
	}

	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(img, srcX, srcY, srcWidth, srcHeight, 0, 0, thumbWidth, thumbHeight);

	return canvas.toDataURL(mimeType, quality);
}

/**
 * Extract base64 data from a data URL
 */
function extractBase64(dataUrl: string): string {
	const parts = dataUrl.split(',');
	if (parts.length !== 2) {
		throw new Error('Invalid data URL format');
	}
	return parts[1];
}

/**
 * Process an image file for benchmarking.
 * Resizes the image if necessary and creates a thumbnail.
 */
export async function processImageForBenchmark(
	file: File,
	settings: ImageSettings = DEFAULT_SETTINGS
): Promise<ProcessedImage> {
	if (file.size > MAX_UPLOAD_BYTES) throw new Error('The original file must be 10 MiB or smaller.');
	const img = await loadImage(file);
	try {
		const originalResolution = `${img.naturalWidth}x${img.naturalHeight}`;
		const resized = await compressLoadedImage(img, settings.maxWidth, settings.maxHeight);
		const thumbnail = createThumbnail(img, settings.thumbnailWidth, settings.thumbnailHeight, 'image/jpeg');
		return {
			imageBase64: await blobToBase64(resized.blob),
			thumbnailBase64: extractBase64(thumbnail),
			mimeType: 'image/jpeg',
			originalResolution,
			storedResolution: `${resized.width}x${resized.height}`
		};
	} finally {
		URL.revokeObjectURL(img.src);
	}
}

/**
 * Validate that a file is a supported image type
 */
export function isValidImageType(file: File): boolean {
	const supportedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
	return supportedTypes.includes(file.type);
}

/**
 * Get image dimensions from a File
 */
export async function getImageDimensions(file: File): Promise<{ width: number; height: number }> {
	const img = await loadImage(file);
	const dimensions = { width: img.width, height: img.height };
	URL.revokeObjectURL(img.src);
	return dimensions;
}
