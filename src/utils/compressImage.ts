// ============================================================
// utils/compressImage.ts — Shared image compression helper
// Resizes oversized images to stay lightweight in RAM/storage
// ============================================================

function compressFromSrc(src: string, maxSize: number, quality: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let w = img.naturalWidth || img.width;
      let h = img.naturalHeight || img.height;
      if (!w || !h) {
        resolve(src);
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
      // Prefer WebP (preserves alpha, 5-10x smaller than PNG); fall back to PNG if unsupported
      const webp = canvas.toDataURL('image/webp', quality);
      resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png', quality));
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

export function compressImageFile(file: File, maxSize = 640, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = async (e) => {
      const raw = e.target?.result as string;
      if (!raw) {
        reject(new Error('Empty image data'));
        return;
      }
      const compressed = await compressFromSrc(raw, maxSize, quality);
      resolve(compressed);
    };
    reader.readAsDataURL(file);
  });
}

export function detectLayerMeta(filename: string): {
  name: string;
  type: import('../types').LayerType;
  isTalking: boolean;
  isClosedMouth: boolean;
  isClosedEyes: boolean;
  isOpenEyes: boolean;
  isBody: boolean;
  isHead: boolean;
  zIndex: number;
} {
  const lower = filename.toLowerCase();
  const cleanName = filename.replace(/\.(png|webp|jpg|jpeg)$/i, '');

  if (lower.includes('body')) {
    return { name: 'Body', type: 'body', isTalking: false, isClosedMouth: false, isClosedEyes: false, isOpenEyes: false, isBody: true, isHead: false, zIndex: 10 };
  }
  if (lower.includes('skull') || lower.includes('scul') || lower.includes('head')) {
    return { name: 'Head Base', type: 'head', isTalking: false, isClosedMouth: false, isClosedEyes: false, isOpenEyes: false, isBody: false, isHead: true, zIndex: 20 };
  }
  if (lower.includes('ear')) {
    return { name: 'Ears', type: 'ears', isTalking: false, isClosedMouth: false, isClosedEyes: false, isOpenEyes: false, isBody: false, isHead: false, zIndex: 25 };
  }
  if (lower.includes('opn') || lower.includes('open')) {
    return { name: 'Eyes (Open)', type: 'eyes_base', isTalking: false, isClosedMouth: false, isClosedEyes: false, isOpenEyes: true, isBody: false, isHead: false, zIndex: 40 };
  }
  if (lower.includes('close') || lower.includes('cls')) {
    return { name: 'Eyes (Closed)', type: 'eyes_base', isTalking: false, isClosedMouth: false, isClosedEyes: true, isOpenEyes: false, isBody: false, isHead: false, zIndex: 41 };
  }
  if (lower.includes('speak') || lower.includes('talk')) {
    return { name: 'Mouth (Speaking)', type: 'mouth_open', isTalking: true, isClosedMouth: false, isClosedEyes: false, isOpenEyes: false, isBody: false, isHead: false, zIndex: 45 };
  }
  if (lower.includes('mouth')) {
    return { name: 'Mouth (Closed)', type: 'mouth_closed', isTalking: false, isClosedMouth: true, isClosedEyes: false, isOpenEyes: false, isBody: false, isHead: false, zIndex: 44 };
  }
  if (lower.includes('hair') || lower.includes('hari')) {
    return { name: cleanName.charAt(0).toUpperCase() + cleanName.slice(1), type: 'hair_front', isTalking: false, isClosedMouth: false, isClosedEyes: false, isOpenEyes: false, isBody: false, isHead: false, zIndex: 50 };
  }
  return { name: cleanName.charAt(0).toUpperCase() + cleanName.slice(1), type: 'overlay', isTalking: false, isClosedMouth: false, isClosedEyes: false, isOpenEyes: false, isBody: false, isHead: false, zIndex: 70 };
}

export async function buildDefaultCharacterLayers(
  images: [string, string][]
): Promise<import('../types').CharacterLayer[]> {
  return Promise.all(
    images.map(async ([filename, dataUrl], index) => {
      const meta = detectLayerMeta(filename);
      const compactSrc = await compressFromSrc(dataUrl, 640, 0.82);
      return {
        id: `layer-${index}`,
        name: meta.name,
        type: meta.type,
        src: compactSrc,
        enabled: true,
        opacity: 100,
        zIndex: meta.zIndex + index,
        offsetX: 0,
        offsetY: 0,
        scale: 1,
        rotation: 0,
        flipX: false,
        flipY: false,
        showWhenTalking: meta.isTalking,
        hideWhenTalking: meta.isClosedEyes || meta.isClosedMouth,
        animateOnBlink: meta.isOpenEyes || meta.isClosedEyes,
        breatheIdle: meta.isBody,
        bobWhenTalking: meta.isHead,
        bobAmount: meta.isHead ? 3 : 0,
      };
    })
  );
}
