// src/services/storeConfigService.ts
// Storefront configuration types, sanitization, caching, and XSS-safe Facebook Pixel injection.
// Backed by Cloudflare D1 via `/api/settings` and `/api/admin/settings` (zero Firestore SDK).

export type WhatsAppTemplateCategory = 'ORDER' | 'PAYMENT' | 'SHIPPING' | 'RECOVERY' | 'SUPPORT';

export interface WhatsAppTemplate {
  id: string;
  title: string;
  category: WhatsAppTemplateCategory;
  message: string;
}

export const DEFAULT_WHATSAPP_TEMPLATES: WhatsAppTemplate[] = [
  {
    id: 'tpl-order-confirm',
    title: 'Order Confirmation',
    category: 'ORDER',
    message:
      'Assalamu Alaikum {{customer_name}}, thank you for ordering from Street ThreadX! Your order {{order_id}} ({{items}}) is confirmed. Total: ৳{{total}} | Due on Delivery: ৳{{due_cod}}.',
  },
  {
    id: 'tpl-payment-verify',
    title: 'Payment Verification Request',
    category: 'PAYMENT',
    message:
      'Assalamu Alaikum {{customer_name}}, this is Street ThreadX regarding your order {{order_id}} (Total ৳{{total}}). Could you please share your bKash/Nagad TrxID or screenshot so we can verify and process your parcel today?',
  },
  {
    id: 'tpl-order-shipped',
    title: 'Dispatched & Delivery Notice',
    category: 'SHIPPING',
    message:
      'Assalamu Alaikum {{customer_name}}, great news! Your Street ThreadX order {{order_id}} has been handed over to our courier partner. Please keep ৳{{due_cod}} ready for Cash on Delivery.',
  },
  {
    id: 'tpl-cart-recovery',
    title: 'Abandoned Cart Recovery',
    category: 'RECOVERY',
    message:
      'Assalamu Alaikum {{customer_name}}, we noticed you left {{items}} in your Street ThreadX bag (৳{{total}}). Use promo code STREET10 for 10% OFF or reply here and we will confirm your order right away!',
  },
  {
    id: 'tpl-delivery-review',
    title: 'Post-Delivery Feedback',
    category: 'SUPPORT',
    message:
      'Assalamu Alaikum {{customer_name}}, hope you are loving your Street ThreadX drop from order {{order_id}}! If the fit and fabric look great, we would truly appreciate a quick 5-star review on our store.',
  },
];

const VALID_WA_CATEGORIES = new Set<WhatsAppTemplateCategory>([
  'ORDER',
  'PAYMENT',
  'SHIPPING',
  'RECOVERY',
  'SUPPORT',
]);

export function sanitizeWhatsAppTemplates(raw: unknown): WhatsAppTemplate[] {
  if (!Array.isArray(raw)) {
    return DEFAULT_WHATSAPP_TEMPLATES.map((t) => ({ ...t }));
  }

  const cleaned: WhatsAppTemplate[] = [];
  const seenIds = new Set<string>();

  for (const entry of raw.slice(0, 25)) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as Partial<WhatsAppTemplate>;
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 60) : '';
    const message = typeof item.message === 'string' ? item.message.trim().slice(0, 800) : '';
    if (!title || !message) continue;

    const rawCat = String(item.category || 'ORDER').toUpperCase() as WhatsAppTemplateCategory;
    const category: WhatsAppTemplateCategory = VALID_WA_CATEGORIES.has(rawCat) ? rawCat : 'ORDER';
    const baseId =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 48)
        : `tpl-${cleaned.length + 1}`;
    const id = seenIds.has(baseId) ? `${baseId}-${cleaned.length + 1}` : baseId;
    seenIds.add(id);

    cleaned.push({ id, title, category, message });
  }

  return cleaned.length > 0 ? cleaned : DEFAULT_WHATSAPP_TEMPLATES.map((t) => ({ ...t }));
}

export function renderWhatsAppTemplate(
  templateMessage: string,
  vars: {
    customerName?: string;
    orderId?: string;
    total?: number;
    dueCod?: number;
    items?: string;
  }
): string {
  const customerName = (vars.customerName || 'there').trim();
  const orderId = (vars.orderId || 'your order').trim();
  const total = Number.isFinite(vars.total) ? Math.max(0, Math.round(vars.total!)).toLocaleString() : '0';
  const dueCod = Number.isFinite(vars.dueCod) ? Math.max(0, Math.round(vars.dueCod!)).toLocaleString() : '0';
  const items = (vars.items || 'your Street ThreadX items').trim();

  return templateMessage
    .replace(/\{\{\s*customer_name\s*\}\}/gi, customerName)
    .replace(/\{\{\s*order_id\s*\}\}/gi, orderId)
    .replace(/\{\{\s*total\s*\}\}/gi, total)
    .replace(/\{\{\s*due_cod\s*\}\}/gi, dueCod)
    .replace(/\{\{\s*items\s*\}\}/gi, items);
}

export const DEFAULT_GLOBAL_SEO_DESCRIPTION =
  'Shop heavyweight hoodies, graphic tees, and minimalist streetwear engineered in Dhaka. Explore limited drops and order online at STREET THREADX.';
export const DEFAULT_GLOBAL_OG_IMAGE_URL =
  'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&q=80&w=800';
export const DEFAULT_GLOBAL_SEO_KEYWORDS =
  'streetwear, minimalist fashion, heavyweight hoodie, graphic tee, dhaka fashion, limited drop, street threadx';

export interface StoreConfig {
  announcementEnabled: boolean;
  announcementText: string;
  deliveryChargeInsideDhaka: number;
  deliveryChargeOutsideDhaka: number;
  freeDeliveryThreshold: number;
  merchantNumbers: {
    bKash: string;
    Nagad: string;
    Rocket: string;
  };
  facebookPixelId: string;
  seoDescription: string;
  ogImageUrl: string;
  seoKeywords: string;
  whatsappTemplates: WhatsAppTemplate[];
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_STORE_CONFIG: StoreConfig = {
  announcementEnabled: true,
  announcementText: 'Free delivery across Bangladesh on orders over ৳2,000',
  deliveryChargeInsideDhaka: 80,
  deliveryChargeOutsideDhaka: 150,
  freeDeliveryThreshold: 2000,
  merchantNumbers: {
    bKash: '01929667716',
    Nagad: '01929667716',
    Rocket: '01929667716',
  },
  facebookPixelId: '',
  seoDescription: DEFAULT_GLOBAL_SEO_DESCRIPTION,
  ogImageUrl: DEFAULT_GLOBAL_OG_IMAGE_URL,
  seoKeywords: DEFAULT_GLOBAL_SEO_KEYWORDS,
  whatsappTemplates: DEFAULT_WHATSAPP_TEMPLATES,
};

const STORE_CONFIG_CACHE_KEY = 'stx_d1_settings_cache_v1';

export function isValidFacebookPixelId(rawId: string): boolean {
  const trimmed = (rawId || '').trim();
  if (!trimmed) return true;
  return /^\d{5,20}$/.test(trimmed);
}

export function isValidSeoOgImageUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeSeoKeywords(rawKeywords: string): string {
  const parts = String(rawKeywords || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    unique.push(part);
    if (unique.length >= 25) break;
  }
  return unique.join(', ').slice(0, 320);
}

export function sanitizeStoreConfig(raw: Partial<StoreConfig> | null | undefined): StoreConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_STORE_CONFIG,
      whatsappTemplates: DEFAULT_WHATSAPP_TEMPLATES.map((t) => ({ ...t })),
    };
  }

  const insideDhaka = Number(raw.deliveryChargeInsideDhaka);
  const outsideDhaka = Number(raw.deliveryChargeOutsideDhaka);
  const freeThreshold = Number(raw.freeDeliveryThreshold);
  const rawPixel = typeof raw.facebookPixelId === 'string' ? raw.facebookPixelId.trim() : '';
  const rawSeoDesc =
    typeof raw.seoDescription === 'string' ? raw.seoDescription.trim().slice(0, 320) : '';
  const rawOgUrl = typeof raw.ogImageUrl === 'string' ? raw.ogImageUrl.trim().slice(0, 500) : '';
  const rawKeywords =
    typeof raw.seoKeywords === 'string' ? normalizeSeoKeywords(raw.seoKeywords) : '';

  return {
    announcementEnabled:
      typeof raw.announcementEnabled === 'boolean'
        ? raw.announcementEnabled
        : DEFAULT_STORE_CONFIG.announcementEnabled,
    announcementText:
      typeof raw.announcementText === 'string' && raw.announcementText.trim().length > 0
        ? raw.announcementText.trim().slice(0, 240)
        : DEFAULT_STORE_CONFIG.announcementText,
    deliveryChargeInsideDhaka:
      Number.isFinite(insideDhaka) && insideDhaka >= 0 && insideDhaka <= 5000
        ? Math.round(insideDhaka)
        : DEFAULT_STORE_CONFIG.deliveryChargeInsideDhaka,
    deliveryChargeOutsideDhaka:
      Number.isFinite(outsideDhaka) && outsideDhaka >= 0 && outsideDhaka <= 5000
        ? Math.round(outsideDhaka)
        : DEFAULT_STORE_CONFIG.deliveryChargeOutsideDhaka,
    freeDeliveryThreshold:
      Number.isFinite(freeThreshold) && freeThreshold >= 0 && freeThreshold <= 100000
        ? Math.round(freeThreshold)
        : DEFAULT_STORE_CONFIG.freeDeliveryThreshold,
    merchantNumbers: {
      bKash:
        typeof raw.merchantNumbers?.bKash === 'string' && raw.merchantNumbers.bKash.trim()
          ? raw.merchantNumbers.bKash.trim().slice(0, 24)
          : DEFAULT_STORE_CONFIG.merchantNumbers.bKash,
      Nagad:
        typeof raw.merchantNumbers?.Nagad === 'string' && raw.merchantNumbers.Nagad.trim()
          ? raw.merchantNumbers.Nagad.trim().slice(0, 24)
          : DEFAULT_STORE_CONFIG.merchantNumbers.Nagad,
      Rocket:
        typeof raw.merchantNumbers?.Rocket === 'string' && raw.merchantNumbers.Rocket.trim()
          ? raw.merchantNumbers.Rocket.trim().slice(0, 24)
          : DEFAULT_STORE_CONFIG.merchantNumbers.Rocket,
    },
    facebookPixelId: /^\d{5,20}$/.test(rawPixel) ? rawPixel : '',
    seoDescription: rawSeoDesc || DEFAULT_GLOBAL_SEO_DESCRIPTION,
    ogImageUrl:
      rawOgUrl && isValidSeoOgImageUrl(rawOgUrl) ? rawOgUrl : DEFAULT_GLOBAL_OG_IMAGE_URL,
    seoKeywords: rawKeywords || DEFAULT_GLOBAL_SEO_KEYWORDS,
    whatsappTemplates: sanitizeWhatsAppTemplates(raw.whatsappTemplates),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
  };
}

export function getCachedStoreConfig(): StoreConfig | null {
  try {
    const raw = localStorage.getItem(STORE_CONFIG_CACHE_KEY);
    if (!raw) return null;
    return sanitizeStoreConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveCachedStoreConfig(config: StoreConfig): void {
  try {
    localStorage.setItem(STORE_CONFIG_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors in restricted WebViews
  }
}

let activeInjectedPixelId: string | null = null;

/**
 * Safely injects Meta / Facebook Pixel only when a strictly numeric Pixel ID (5–20 digits) is provided.
 * Uses pure DOM script insertion without HTML string interpolation to prevent XSS.
 */
export function injectFacebookPixel(pixelId: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const cleanId = (pixelId || '').trim();
  if (!/^\d{5,20}$/.test(cleanId)) return;
  if (activeInjectedPixelId === cleanId) return;

  activeInjectedPixelId = cleanId;
  const win = window as any;

  if (!win.fbq) {
    const fbqFn: any = function (...args: any[]) {
      if (fbqFn.callMethod) {
        fbqFn.callMethod.apply(fbqFn, args);
      } else {
        fbqFn.queue.push(args);
      }
    };
    fbqFn.push = fbqFn;
    fbqFn.loaded = true;
    fbqFn.version = '2.0';
    fbqFn.queue = [];
    win.fbq = fbqFn;
    if (!win._fbq) win._fbq = fbqFn;

    const existingScript = document.querySelector('script[data-stx-meta-pixel="true"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://connect.facebook.net/en_US/fbevents.js';
      script.setAttribute('data-stx-meta-pixel', 'true');
      document.head.appendChild(script);
    }
  }

  try {
    win.fbq('init', cleanId);
    win.fbq('track', 'PageView');
  } catch {
    // Blocked by ad-blocker — ignore silently
  }
}
