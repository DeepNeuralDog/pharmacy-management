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
		img.onerror = reject;
		img.src = URL.createObjectURL(file);
	});
}

/**
 * Resize an image using canvas
 */
function resizeImage(
	img: HTMLImageElement,
	maxWidth: number,
	maxHeight: number,
	mimeType: string,
	quality: number = 0.9
): { dataUrl: string; width: number; height: number } {
	let width = img.width;
	let height = img.height;

	// Only resize if larger than max
	if (width > maxWidth || height > maxHeight) {
		const ratio = Math.min(maxWidth / width, maxHeight / height);
		width = Math.round(width * ratio);
		height = Math.round(height * ratio);
	}

	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;

	const ctx = canvas.getContext('2d');
	if (!ctx) {
		throw new Error('Failed to get canvas context');
	}

	// Use high-quality image smoothing
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(img, 0, 0, width, height);

	// Convert to data URL
	const dataUrl = canvas.toDataURL(mimeType, quality);

	return { dataUrl, width, height };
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
	// Load the image
	const img = await loadImage(file);
	const originalResolution = `${img.width}x${img.height}`;

	// Determine output MIME type (preserve original for JPEG/PNG, use JPEG for others)
	const outputMimeType = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
		? file.type
		: 'image/jpeg';

	// Resize main image
	const resized = resizeImage(img, settings.maxWidth, settings.maxHeight, outputMimeType);
	const storedResolution = `${resized.width}x${resized.height}`;

	// Create thumbnail
	const thumbnailDataUrl = createThumbnail(
		img,
		settings.thumbnailWidth,
		settings.thumbnailHeight,
		outputMimeType
	);

	// Clean up object URL
	URL.revokeObjectURL(img.src);

	return {
		imageBase64: extractBase64(resized.dataUrl),
		thumbnailBase64: extractBase64(thumbnailDataUrl),
		mimeType: outputMimeType,
		originalResolution,
		storedResolution
	};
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
