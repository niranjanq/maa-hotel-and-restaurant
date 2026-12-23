import type { GalleryImage } from './qr-types';

export const MAX_GALLERY_IMAGES = 15;
const MAX_TARGET_BYTES = 350 * 1024;

export interface ProcessedGalleryAsset {
  blob: Blob;
  width: number;
  height: number;
  blurPlaceholder: string;
}

function encodeCanvasToWebP(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => {
        if (!blob) {
          reject(new Error('Could not encode image to WebP.'));
          return;
        }
        resolve(blob);
      },
      'image/webp',
      quality,
    );
  });
}

async function loadImageSource(file: File): Promise<{
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  }
  const objectUrl = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image file.'));
    el.src = objectUrl;
  });
  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    cleanup: () => URL.revokeObjectURL(objectUrl),
  };
}

export async function processGalleryImageFile(
  file: File,
  isHero = false,
): Promise<ProcessedGalleryAsset> {
  const loaded = await loadImageSource(file);
  try {
    const maxLongestEdge = isHero ? 1400 : 1080;
    const longest = Math.max(loaded.width, loaded.height);
    const scale = longest > maxLongestEdge ? maxLongestEdge / longest : 1;
    const width = Math.max(1, Math.round(loaded.width * scale));
    const height = Math.max(1, Math.round(loaded.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(loaded.source, 0, 0, width, height);

    let blob = await encodeCanvasToWebP(canvas, 0.8);
    if (blob.size > MAX_TARGET_BYTES) {
      blob = await encodeCanvasToWebP(canvas, 0.72);
    }

    // 24px LQIP blur placeholder
    const lqipWidth = 24;
    const lqipHeight = Math.max(1, Math.round((height / width) * lqipWidth));
    const lqipCanvas = document.createElement('canvas');
    lqipCanvas.width = lqipWidth;
    lqipCanvas.height = lqipHeight;
    const lqipCtx = lqipCanvas.getContext('2d');
    if (!lqipCtx) throw new Error('LQIP Canvas 2D context unavailable.');
    lqipCtx.filter = 'blur(1.5px)';
    lqipCtx.drawImage(canvas, 0, 0, lqipWidth, lqipHeight);
    const blurPlaceholder = lqipCanvas.toDataURL('image/webp', 0.45);

    return { blob, width, height, blurPlaceholder };
  } finally {
    loaded.cleanup();
  }
}

export async function processAndUploadGalleryFiles(
  files: File[],
  options: {
    remainingSlots: number;
    category: 'AMBIENCE' | 'DISHES';
    isHeroFirst?: boolean;
    caption?: string;
    onProgress?: (done: number, total: number) => void;
  },
): Promise<{ uploaded: GalleryImage[]; skippedCount: number }> {
  const imageFiles = files.filter(f => f.type.startsWith('image/'));
  const allowed = Math.max(0, Math.min(MAX_GALLERY_IMAGES, options.remainingSlots));
  const batch = imageFiles.slice(0, allowed);
  const skippedCount = Math.max(0, imageFiles.length - batch.length);
  const uploaded: GalleryImage[] = [];

  for (let i = 0; i < batch.length; i++) {
    const file = batch[i]!;
    const isHero = Boolean(options.isHeroFirst && i === 0);
    const processed = await processGalleryImageFile(file, isHero);

    const presignRes = await fetch('/api/storage/presign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder: 'gallery' }),
    });
    if (!presignRes.ok) {
      const err = (await presignRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not prepare gallery upload.');
    }
    const presign = (await presignRes.json()) as {
      uploadUrl: string;
      publicUrl: string;
      storageKey: string;
      cacheControl: string;
    };

    const putRes = await fetch(presign.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': presign.cacheControl,
      },
      body: processed.blob,
    });
    if (!putRes.ok) {
      throw new Error('Object storage upload failed.');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    const saveRes = await fetch('/api/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_url: presign.publicUrl,
        storage_key: presign.storageKey,
        blur_placeholder: processed.blurPlaceholder,
        width: processed.width,
        height: processed.height,
        caption: options.caption?.trim() || baseName,
        category: options.category,
        is_featured_hero: isHero,
      }),
    });
    if (!saveRes.ok) {
      const err = (await saveRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Could not save gallery image.');
    }
    const saved = (await saveRes.json()) as { image: GalleryImage };
    uploaded.push(saved.image);
    options.onProgress?.(i + 1, batch.length);
  }

  return { uploaded, skippedCount };
}
