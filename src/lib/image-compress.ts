export interface CompressedWebPResult {
  blob: Blob;
  width: number;
  height: number;
  blur_placeholder: string;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = err => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToWebPBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      blob => {
        if (!blob) reject(new Error('Failed to encode WebP image.'));
        else resolve(blob);
      },
      'image/webp',
      quality,
    );
  });
}

/**
 * Compress an image file in the browser using HTML5 <canvas> to WebP.
 * - Menu items: maxWidth = 800, quality = 0.75
 * - Gallery photos: maxWidth = 1600, quality = 0.80, withBlurPlaceholder = true (20px base64)
 */
export async function compressImageToWebP(
  file: File,
  opts: { maxWidth: number; quality: number; withBlurPlaceholder?: boolean },
): Promise<CompressedWebPResult> {
  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  const scale = srcWidth > opts.maxWidth ? opts.maxWidth / srcWidth : 1;
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.drawImage(img, 0, 0, width, height);

  const blob = await canvasToWebPBlob(canvas, opts.quality);

  let blur_placeholder = '';
  if (opts.withBlurPlaceholder) {
    const blurWidth = 20;
    const blurHeight = Math.max(1, Math.round((height / width) * blurWidth));
    const blurCanvas = document.createElement('canvas');
    blurCanvas.width = blurWidth;
    blurCanvas.height = blurHeight;
    const bCtx = blurCanvas.getContext('2d');
    if (bCtx) {
      bCtx.drawImage(canvas, 0, 0, blurWidth, blurHeight);
      blur_placeholder = blurCanvas.toDataURL('image/webp', 0.5);
    }
  }

  return { blob, width, height, blur_placeholder };
}

/** Compress to WebP in browser and upload directly to Neon Object Storage via presigned PUT URL. */
export async function uploadCompressedWebP(
  file: File,
  folder: 'menu' | 'gallery' | 'team',
): Promise<{
  image_url: string;
  storage_key: string;
  width: number;
  height: number;
  blur_placeholder: string;
}> {
  const compressed = await compressImageToWebP(
    file,
    folder === 'menu'
      ? { maxWidth: 800, quality: 0.75, withBlurPlaceholder: false }
      : folder === 'team'
        ? { maxWidth: 800, quality: 0.8, withBlurPlaceholder: true }
        : { maxWidth: 1600, quality: 0.8, withBlurPlaceholder: true },
  );

  const presignRes = await fetch('/api/storage/presign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folder }),
  });
  const presign = (await presignRes.json().catch(() => null)) as {
    uploadUrl?: string;
    storageKey?: string;
    publicUrl?: string;
    error?: string;
  } | null;

  if (!presignRes.ok || !presign?.uploadUrl || !presign.storageKey || !presign.publicUrl) {
    throw new Error(presign?.error ?? 'Could not obtain upload URL.');
  }

  let finalUrl = presign.publicUrl;
  let finalKey = presign.storageKey;

  try {
    const putRes = await fetch(presign.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
      body: compressed.blob,
    });
    if (!putRes.ok) {
      throw new Error(`Upload failed (${putRes.status}).`);
    }
  } catch {
    // Fallback when direct *.neon.tech storage DNS is blocked on local network
    const localRes = await fetch(
      `/api/storage/local-upload?key=${encodeURIComponent(presign.storageKey)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/webp' },
        body: compressed.blob,
      },
    );
    const localData = (await localRes.json().catch(() => null)) as {
      image_url?: string;
      storage_key?: string;
      error?: string;
    } | null;
    if (!localRes.ok || !localData?.image_url || !localData.storage_key) {
      throw new Error(localData?.error ?? 'Image upload failed.');
    }
    finalUrl = localData.image_url;
    finalKey = localData.storage_key;
  }

  return {
    image_url: finalUrl,
    storage_key: finalKey,
    width: compressed.width,
    height: compressed.height,
    blur_placeholder: compressed.blur_placeholder,
  };
}
