// ============================================================
// utils/compressImage.ts — Shared image compression helper
// Resizes oversized images to stay lightweight in RAM/storage.
// Rejects cleanly on unreadable or corrupt image files.
// ============================================================

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

function compressFromSrc(src: string, maxSize: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (!w || !h) {
        reject(new Error('Image has invalid dimensions'));
        return;
      }
      if (w > maxSize || h > maxSize) {
        if (w >= h) {
          h = Math.round((h * maxSize) / w);
          w = maxSize;
        } else {
          w = Math.round((w * maxSize) / h);
          h = maxSize;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(src);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      // Prefer WebP (preserves alpha, smaller than PNG); fall back to PNG if unsupported
      const webp = canvas.toDataURL('image/webp', quality);
      resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png', quality));
    };
    img.onerror = () => reject(new Error('Image file appears missing or corrupt'));
    img.src = src;
  });
}

export function compressImageFile(file: File, maxSize = 640, quality = 0.82): Promise<string> {
  if (file.type && !ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return Promise.reject(new Error('Unsupported image format (use PNG, WebP, JPG, or GIF)'));
  }
  if (file.size === 0) {
    return Promise.reject(new Error('Selected image file is empty'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = async (e) => {
      const raw = e.target?.result as string;
      if (!raw) {
        reject(new Error('Empty image data'));
        return;
      }
      try {
        const compressed = await compressFromSrc(raw, maxSize, quality);
        resolve(compressed);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to decode image'));
      }
    };
    reader.readAsDataURL(file);
  });
}
