import { Product } from '../types';

export interface ResolvedScanResult {
  product: Product;
  size?: string;
  matchedBy: 'payload' | 'id' | 'sku' | 'variant_sku' | 'url' | 'name';
}

/**
 * Generates a compact, high-reliability QR payload for product hangtags & labels.
 * Format: STX|<productId>|<size>
 */
export const buildProductQrPayload = (productId: string, size?: string): string => {
  const cleanId = productId.trim();
  const cleanSize = (size || 'OS').trim();
  return `STX|${cleanId}|${cleanSize}`;
};

/**
 * Resolves a scanned QR code or hardware barcode string against the active product catalog.
 * Supports:
 * - Compact STX label format: STX|<productId>|<size> or POS|<productId>|<size>
 * - JSON payloads: {"productId":"...","size":"...","sku":"..."} or {"id":"..."}
 * - Product URLs containing ?product=<id>, ?id=<id>, ?sku=<sku>, or /product/<id>
 * - Exact product ID, product SKU, or variant SKU (auto-selecting variant size)
 * - Optional name fallback for manual entry
 */
export const resolveProductFromScan = (
  rawValue: string,
  products: Product[],
  options: { allowNameFallback?: boolean } = {}
): ResolvedScanResult | null => {
  const raw = rawValue.trim();
  if (!raw) return null;

  const findById = (id: string) =>
    products.find(p => p.id.toLowerCase() === id.toLowerCase());

  const findBySku = (sku: string): { product: Product; size?: string; viaVariant?: boolean } | null => {
    const target = sku.toLowerCase();
    const direct = products.find(p => p.sku && p.sku.toLowerCase() === target);
    if (direct) return { product: direct };

    for (const p of products) {
      if (p.variants && p.variants.length > 0) {
        const matchedVariant = p.variants.find(v => v.sku && v.sku.toLowerCase() === target);
        if (matchedVariant) {
          return { product: p, size: matchedVariant.size, viaVariant: true };
        }
      }
    }
    return null;
  };

  // 1. Compact delimited format: STX|<id>|<size> or POS|<id>|<size>
  if (/^(STX|POS)[|:]/i.test(raw)) {
    const delimiter = raw.includes('|') ? '|' : ':';
    const parts = raw.split(delimiter).map(s => s.trim());
    const candidateIdOrSku = parts[1];
    const candidateSize = parts[2];

    if (candidateIdOrSku) {
      const byId = findById(candidateIdOrSku);
      if (byId) {
        return {
          product: byId,
          size: candidateSize || undefined,
          matchedBy: 'payload'
        };
      }
      const bySku = findBySku(candidateIdOrSku);
      if (bySku) {
        return {
          product: bySku.product,
          size: candidateSize || bySku.size,
          matchedBy: 'payload'
        };
      }
    }
  }

  // 2. JSON payload
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const idVal = typeof parsed.productId === 'string'
        ? parsed.productId
        : typeof parsed.id === 'string'
        ? parsed.id
        : '';
      const skuVal = typeof parsed.sku === 'string' ? parsed.sku : '';
      const sizeVal = typeof parsed.size === 'string' ? parsed.size : undefined;

      if (idVal) {
        const byId = findById(idVal.trim());
        if (byId) {
          return { product: byId, size: sizeVal, matchedBy: 'payload' };
        }
      }
      if (skuVal) {
        const bySku = findBySku(skuVal.trim());
        if (bySku) {
          return { product: bySku.product, size: sizeVal || bySku.size, matchedBy: 'payload' };
        }
      }
    } catch {
      // Ignore invalid JSON and continue trying other matchers
    }
  }

  // 3. URL payload
  if (/^https?:\/\//i.test(raw) || raw.includes('product=') || raw.includes('sku=')) {
    try {
      const parsedUrl = new URL(raw.startsWith('http') ? raw : `https://local.pos/${raw.replace(/^\/+/, '')}`);
      const qId = parsedUrl.searchParams.get('product') || parsedUrl.searchParams.get('id');
      const qSku = parsedUrl.searchParams.get('sku');
      const qSize = parsedUrl.searchParams.get('size') || undefined;

      if (qId) {
        const byId = findById(qId.trim());
        if (byId) return { product: byId, size: qSize, matchedBy: 'url' };
      }
      if (qSku) {
        const bySku = findBySku(qSku.trim());
        if (bySku) return { product: bySku.product, size: qSize || bySku.size, matchedBy: 'url' };
      }

      const pathParts = parsedUrl.pathname.split('/').filter(Boolean);
      const lastSegment = pathParts[pathParts.length - 1];
      if (lastSegment) {
        const byId = findById(lastSegment);
        if (byId) return { product: byId, size: qSize, matchedBy: 'url' };
      }
    } catch {
      // Fall through to ID / SKU checks
    }
  }

  // 4. Direct Product ID match
  const exactId = findById(raw);
  if (exactId) {
    return { product: exactId, matchedBy: 'id' };
  }

  // 5. Direct Product SKU or Variant SKU match
  const skuMatch = findBySku(raw);
  if (skuMatch) {
    return {
      product: skuMatch.product,
      size: skuMatch.size,
      matchedBy: skuMatch.viaVariant ? 'variant_sku' : 'sku'
    };
  }

  // 6. Optional name fallback (used for manual keyboard input)
  if (options.allowNameFallback) {
    const q = raw.toLowerCase();
    const byName =
      products.find(p => p.name.toLowerCase() === q) ||
      products.find(p => p.name.toLowerCase().includes(q));
    if (byName) {
      return { product: byName, matchedBy: 'name' };
    }
  }

  return null;
};

/**
 * Plays a short, non-intrusive confirmation tone on successful QR scan.
 */
export const playScanBeep = (success: boolean = true) => {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = success ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(success ? 1180 : 320, ctx.currentTime);
    if (success) {
      osc.frequency.exponentialRampToValueAtTime(1560, ctx.currentTime + 0.08);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 250);
  } catch {
    // Ignore audio context restrictions
  }
};
