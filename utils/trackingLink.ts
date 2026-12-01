/**
 * Builds the canonical shareable order tracking URL routed by App.tsx (#track=<id>).
 */
export function buildOrderTrackingUrl(orderId: string): string {
  const cleanId = (orderId || '').replace(/^#/, '').trim();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/#track=${encodeURIComponent(cleanId)}`;
}

/**
 * Copies the shareable tracking link for an order to the clipboard,
 * with a fallback textarea copy for restricted iframe contexts.
 */
export async function copyOrderTrackingLink(orderId: string): Promise<string> {
  const trackingUrl = buildOrderTrackingUrl(orderId);

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(trackingUrl);
      return trackingUrl;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = trackingUrl;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (copied) {
      return trackingUrl;
    }
  }

  throw new Error('Clipboard access is unavailable in this browser context.');
}
