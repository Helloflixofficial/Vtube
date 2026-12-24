// ============================================================
// utils/imageValidator.ts
// Validates uploaded image dimensions & aspect ratio (inspired
// by BongoCat 2.4.1's header-first asset validation).
// ============================================================

export interface ImageMetadata {
  width: number;
  height: number;
  aspectRatio: number;
  sizeBytes: number;
}

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 4 * 1024 * 1024;

/**
 * Validate file type, size, and verify the browser can decode its real
 * width/height before saving it into settings.
 */
export async function validateAndReadImage(
  file: File,
): Promise<{ dataUrl: string; meta: ImageMetadata }> {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('Only PNG, JPEG, or WebP images are supported.');
  }
  if (file.size === 0) {
    throw new Error('Selected file is empty.');
  }
  if (file.size > MAX_BYTES) {
    throw new Error('Image is larger than 4 MB. Please compress or resize it first.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });

  const dims = await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        reject(new Error('Image has invalid (zero) dimensions.'));
      } else {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      }
    };
    img.onerror = () => reject(new Error('Image file is corrupted or unreadable.'));
    img.src = dataUrl;
  });

  return {
    dataUrl,
    meta: {
      width: dims.width,
      height: dims.height,
      aspectRatio: dims.width / dims.height,
      sizeBytes: file.size,
    },
  };
}

/** Return true if two aspect ratios differ enough to cause visible jumping when swapping. */
export function hasAspectMismatch(a: number, b: number, tolerance = 0.08): boolean {
  if (a <= 0 || b <= 0) return false;
  return Math.abs(a - b) / Math.max(a, b) > tolerance;
}
