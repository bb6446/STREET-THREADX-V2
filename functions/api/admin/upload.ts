// functions/api/admin/upload.ts
// Protected Admin Endpoint: POST /api/admin/upload
// Validates compressed WebP/JPEG/PNG image uploads (magic-byte + size verified),
// stores directly in Cloudflare R2 (`env.IMAGES_BUCKET`), and returns the public R2 URL.

import { PagesFunction, errorResponse, jsonResponse } from '../../types';
import { verifyAdminRequest } from '../../utils/auth';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB hard cap (client compresses WebP < 100KB)

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/avif': 'avif',
};

function detectImageTypeFromBytes(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // AVIF: ISO BMFF box ("ftypavif" / "ftypavis")
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70 &&
    bytes[8] === 0x61 &&
    bytes[9] === 0x76 &&
    bytes[10] === 0x69
  ) {
    return 'image/avif';
  }

  return null;
}

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.ok) return authCheck.response;

  try {
    if (!env?.IMAGES_BUCKET) {
      return errorResponse('Cloudflare R2 binding (IMAGES_BUCKET) is not configured yet.', 503);
    }

    const r2PublicBase = (env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
    if (!r2PublicBase || !r2PublicBase.startsWith('https://')) {
      return errorResponse(
        'Server misconfiguration: set R2_PUBLIC_URL (https://pub-xxx.r2.dev or custom domain) in Cloudflare Pages.',
        500
      );
    }

    const contentTypeHeader = request.headers.get('content-type') || '';
    let buffer: ArrayBuffer;
    let declaredMime = '';

    if (contentTypeHeader.includes('multipart/form-data')) {
      const formData = await request.formData();
      const fileEntry = formData.get('file');
      if (!fileEntry || typeof fileEntry === 'string') {
        return errorResponse('Missing image file field ("file").', 400);
      }
      const file = fileEntry as File;
      if (file.size === 0 || file.size > MAX_FILE_BYTES) {
        return errorResponse('Image file must be between 1 byte and 5MB.', 400);
      }
      declaredMime = file.type;
      buffer = await file.arrayBuffer();
    } else if (ALLOWED_MIME_TO_EXT[contentTypeHeader.split(';')[0].trim()]) {
      declaredMime = contentTypeHeader.split(';')[0].trim();
      buffer = await request.arrayBuffer();
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_FILE_BYTES) {
        return errorResponse('Image body must be between 1 byte and 5MB.', 400);
      }
    } else {
      return errorResponse('Upload image as multipart/form-data ("file") or raw WebP/JPEG/PNG.', 400);
    }

    const detectedMime = detectImageTypeFromBytes(new Uint8Array(buffer));
    if (!detectedMime || !ALLOWED_MIME_TO_EXT[detectedMime]) {
      return errorResponse(
        'Unsupported or corrupted image file. Only valid WebP, JPEG, PNG, or AVIF images are allowed.',
        400
      );
    }

    if (declaredMime && ALLOWED_MIME_TO_EXT[declaredMime] && declaredMime !== detectedMime) {
      // Trust magic-byte detected MIME over client header
      declaredMime = detectedMime;
    }

    const ext = ALLOWED_MIME_TO_EXT[detectedMime];
    const objectKey = `products/${Date.now()}-${crypto.randomUUID().slice(0, 10)}.${ext}`;

    await env.IMAGES_BUCKET.put(objectKey, buffer, {
      httpMetadata: {
        contentType: detectedMime,
        cacheControl: 'public, max-age=31536000, immutable',
      },
      customMetadata: {
        uploadedBy: authCheck.user.uid,
      },
    });

    const publicUrl = `${r2PublicBase}/${objectKey}`;

    return jsonResponse(
      {
        url: publicUrl,
        key: objectKey,
        contentType: detectedMime,
        sizeBytes: buffer.byteLength,
      },
      201,
      { 'Cache-Control': 'no-store, private' }
    );
  } catch (err) {
    console.error('POST /api/admin/upload error:', err);
    return errorResponse('Failed to upload image to Cloudflare R2.', 500);
  }
};
