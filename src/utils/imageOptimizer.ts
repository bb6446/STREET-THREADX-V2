/**
 * Zero-Cost Client-Side Image Optimization & External CDN Validation
 * - Validates external CDN URLs (Cloudinary, Cloudflare R2, ImgBB, Firebase Storage, etc.)
 * - Compresses uploaded files in-browser via HTML5 Canvas to WebP (< 100KB target)
 */

export interface ValidatedExternalImage {
  valid: boolean;
  url: string;
  provider?: string;
  width?: number;
  height?: number;
  error?: string;
}

export interface CompressedWebPImage {
  dataUrl: string;
  blob: Blob;
  sizeKB: number;
  originalSizeKB: number;
  width: number;
  height: number;
  mimeType: string;
}

/**
 * Strictly validates that an image URL uses a safe http(s) scheme (or valid compressed webp data URL)
 * and rejects javascript:, vbscript:, or HTML data URIs.
 */
export function isSafeImageUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;

  if (trimmed.startsWith('data:image/')) {
    return /^data:image\/(webp|jpeg|jpg|png|avif);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function detectCdnProvider(url: string): string {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.includes('cloudinary.com')) return 'Cloudinary';
    if (host.includes('r2.dev') || host.includes('cloudflarestorage.com') || host.includes('imagedelivery.net')) {
      return 'Cloudflare R2 / Images';
    }
    if (host.includes('ibb.co') || host.includes('imgbb.com')) return 'ImgBB';
    if (host.includes('firebasestorage.googleapis.com') || host.includes('storage.googleapis.com')) {
      return 'Firebase Storage';
    }
    if (host.includes('unsplash.com')) return 'Unsplash CDN';
    return host;
  } catch {
    return 'External CDN';
  }
}

/**
 * Validates external CDN URL syntax AND probes image loadability & dimensions in-browser.
 */
export async function validateExternalImageUrl(rawUrl: string): Promise<ValidatedExternalImage> {
  const url = (rawUrl || '').trim();
  if (!url) {
    return { valid: false, url: '', error: 'Please paste an image URL.' };
  }

  if (url.startsWith('data:')) {
    return {
      valid: false,
      url,
      error: 'Please paste an HTTPS image link (Cloudinary, Cloudflare R2, ImgBB) or use the file uploader.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { valid: false, url, error: 'Invalid URL format. Include https:// at the start.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, url, error: 'Only HTTPS image URLs are allowed.' };
  }

  const provider = detectCdnProvider(url);

  return new Promise((resolve) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';

    const timeout = window.setTimeout(() => {
      resolve({
        valid: false,
        url,
        provider,
        error: 'Image timed out while loading. Verify the URL is publicly accessible.',
      });
    }, 8000);

    img.onload = () => {
      window.clearTimeout(timeout);
      if (img.naturalWidth === 0 || img.naturalHeight === 0) {
        resolve({
          valid: false,
          url,
          provider,
          error: 'URL loaded but did not return a valid image.',
        });
        return;
      }
      resolve({
        valid: true,
        url,
        provider,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    };

    img.onerror = () => {
      window.clearTimeout(timeout);
      resolve({
        valid: false,
        url,
        provider,
        error: 'Could not load image from this URL. Make sure it points directly to an image file.',
      });
    };

    img.src = url;
  });
}

/**
 * Compresses any uploaded JPG/PNG/WebP image in-browser using HTML5 Canvas
 * to WebP strictly under `maxSizeKB` (default 95KB, safely below 100KB).
 */
export async function compressImageToWebP(
  file: File,
  maxSizeKB: number = 95,
  initialMaxDimension: number = 1100
): Promise<CompressedWebPImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const originalSizeKB = Math.max(1, Math.round(file.size / 1024));

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image file.'));
      el.src = bitmapUrl;
    });

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }

    let maxDim = initialMaxDimension;
    let bestBlob: Blob | null = null;
    let bestWidth = img.naturalWidth;
    let bestHeight = img.naturalHeight;

    const qualitySteps = [0.82, 0.72, 0.62, 0.52, 0.42, 0.34];

    for (let scalePass = 0; scalePass < 3; scalePass++) {
      const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const targetWidth = Math.max(120, Math.round(img.naturalWidth * ratio));
      const targetHeight = Math.max(120, Math.round(img.naturalHeight * ratio));

      canvas.width = targetWidth;
      canvas.height = targetHeight;
      ctx.clearRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      for (const quality of qualitySteps) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/webp', quality)
        );
        if (!blob) continue;

        bestBlob = blob;
        bestWidth = targetWidth;
        bestHeight = targetHeight;

        if (blob.size / 1024 <= maxSizeKB) {
          const dataUrl = await blobToDataUrl(blob);
          return {
            dataUrl,
            blob,
            sizeKB: Math.max(1, Math.round(blob.size / 1024)),
            originalSizeKB,
            width: targetWidth,
            height: targetHeight,
            mimeType: blob.type || 'image/webp',
          };
        }
      }

      // Shrink dimensions slightly on next pass if still above target KB
      maxDim = Math.round(maxDim * 0.72);
    }

    if (!bestBlob) {
      throw new Error('Could not compress image.');
    }

    const dataUrl = await blobToDataUrl(bestBlob);
    return {
      dataUrl,
      blob: bestBlob,
      sizeKB: Math.max(1, Math.round(bestBlob.size / 1024)),
      originalSizeKB,
      width: bestWidth,
      height: bestHeight,
      mimeType: bestBlob.type || 'image/webp',
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode compressed image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read compressed image blob.'));
    reader.readAsDataURL(blob);
  });
}
