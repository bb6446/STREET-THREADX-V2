// src/services/api.ts
// Frontend API client for Street ThreadX Cloudflare Pages Functions (`/api/*`) backed by
// Cloudflare D1 (SQLite) and Cloudflare R2 (Object Storage), authenticated with Firebase Auth ID Tokens.
// Includes an automatic defensive fallback layer for local / preview environments when D1/R2 bindings
// are not yet attached, while switching automatically to live D1/R2 once deployed on Cloudflare Pages.

import { MOCK_PRODUCTS } from '../../constants';
import { DiscountCode, Order, Product, Review } from '../../types';
import { normalizeBdPhone } from '../../utils/guestOrderStorage';
import { getAuthIdToken } from '../lib/firebase';
import { EDITORIAL_ASSETS } from '../assets/editorialAssets';
import {
  StoreConfig,
  DEFAULT_STORE_CONFIG,
  WhatsAppTemplate,
  sanitizeWhatsAppTemplates,
} from './storeConfigService';

const PRODUCT_CACHE_KEY = 'stx_d1_products_cache_v1';
const SETTINGS_CACHE_KEY = 'stx_d1_settings_cache_v1';

// Preview fallback storage keys (used only when `/api/*` has no live D1/R2 backend)
const FALLBACK_PRODUCTS_KEY = 'stx_preview_fallback_products_v1';
const FALLBACK_ORDERS_KEY = 'stx_preview_fallback_orders_v1';
const FALLBACK_SETTINGS_KEY = 'stx_preview_fallback_settings_v1';
const FALLBACK_COUPONS_KEY = 'stx_preview_fallback_coupons_v1';
const FALLBACK_REVIEWS_KEY = 'stx_preview_fallback_reviews_v1';
const FALLBACK_LEADS_KEY = 'stx_preview_fallback_leads_v1';

// ============================================================================
// D1 API RESPONSE TYPES
// ============================================================================

export interface ApiProduct {
  id: string;
  title: string;
  slug: string;
  category: Product['category'];
  price: number;
  discount_price: number | null;
  sizes: string[];
  stock: number;
  images: string[];
  description: string;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
}

export interface ApiOrderItem {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  selectedSize?: string;
  selectedColor?: string;
  image?: string;
}

export interface ApiOrder {
  id: string;
  order_code: string;
  customer_name: string;
  phone: string;
  address: string;
  delivery_zone: 'DHAKA' | 'OUTSIDE_DHAKA';
  items: ApiOrderItem[];
  subtotal: number;
  discount_amount?: number;
  coupon_code?: string;
  delivery_charge: number;
  total_amount: number;
  advance_paid: number;
  payment_method: 'bKash' | 'Nagad' | 'Rocket' | 'COD';
  transaction_id: string;
  status: 'Pending' | 'Payment Verified' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';
  status_history: Array<{ status: string; timestamp: string; note?: string }>;
  user_uid: string | null;
  created_at: string;
}

export interface ApiCoupon {
  id: string;
  code: string;
  discount_type: 'percentage' | 'fixed' | 'PERCENTAGE' | 'FIXED';
  discount_value: number;
  min_order_amount?: number;
  min_purchase?: number;
  usage_limit: number | null;
  usage_count: number;
  expiry_date: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface ApiReview {
  id: string;
  product_id: string;
  customer_name?: string;
  author_name?: string;
  rating: number;
  comment: string;
  is_approved?: boolean | number;
  verified_purchase: boolean;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  admin_reply?: string;
  created_at: string;
}

export interface IncompleteLead {
  id: string;
  customer_name: string;
  phone: string;
  address: string;
  cart_items: Array<{
    productId?: string;
    name: string;
    size?: string;
    color?: string;
    quantity: number;
    price: number;
  }>;
  total_amount: number;
  updated_at: string;
}

export interface ApiStoreSettings {
  id: number;
  announcement_enabled: boolean;
  announcement_text: string;
  inside_dhaka_charge: number;
  outside_dhaka_charge: number;
  free_delivery_threshold: number;
  bkash_number: string;
  nagad_number: string;
  rocket_number: string;
  whatsapp_number: string;
  facebook_pixel_id: string;
  seo_description?: string;
  og_image_url?: string;
  seo_keywords?: string;
  whatsapp_templates?: WhatsAppTemplate[];
  updated_at?: string;
}

// ============================================================================
// MAPPERS (D1 API <-> Frontend App Types)
// ============================================================================

export function d1StatusToFrontend(status: string): Order['status'] {
  const key = (status || 'Pending').trim().toUpperCase();
  if (key === 'PAYMENT VERIFIED' || key === 'PAYMENT_VERIFIED') return 'PAYMENT_VERIFIED';
  if (key === 'PROCESSING') return 'PROCESSING';
  if (key === 'SHIPPED') return 'SHIPPED';
  if (key === 'DELIVERED') return 'DELIVERED';
  if (key === 'CANCELLED') return 'CANCELLED';
  return 'PENDING';
}

export function frontendStatusToD1(status: string): ApiOrder['status'] {
  const key = (status || 'PENDING').trim().toUpperCase();
  if (key === 'PAYMENT_VERIFIED' || key === 'PAYMENT VERIFIED') return 'Payment Verified';
  if (key === 'PROCESSING') return 'Processing';
  if (key === 'SHIPPED') return 'Shipped';
  if (key === 'DELIVERED') return 'Delivered';
  if (key === 'CANCELLED') return 'Cancelled';
  return 'Pending';
}

export function d1ProductToProduct(row: ApiProduct): Product {
  const hasDiscount =
    typeof row.discount_price === 'number' && row.discount_price > 0 && row.discount_price < row.price;
  return {
    id: row.id,
    name: row.title,
    category: row.category,
    price: hasDiscount ? Number(row.discount_price) : Number(row.price),
    ...(hasDiscount ? { originalPrice: Number(row.price) } : {}),
    description: row.description || '',
    images:
      Array.isArray(row.images) && row.images.length > 0
        ? row.images
        : [EDITORIAL_ASSETS.heroModel],
    stock: Number(row.stock) || 0,
    sizes: Array.isArray(row.sizes) && row.sizes.length > 0 ? row.sizes : ['M', 'L', 'XL'],
    colors: ['Jet Black'],
    isBestSeller: Boolean(row.is_featured),
    isNewArrival: Boolean(row.is_featured),
    status: row.is_active ? 'Published' : 'Draft',
    taxCategory: 'Standard',
    createdAt: row.created_at,
  };
}

export function productToD1Payload(product: Product) {
  const regularPrice =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(product.originalPrice)
      : Math.round(product.price);
  const discountPrice =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(product.price)
      : null;

  return {
    id: product.id,
    title: product.name,
    category: product.category,
    price: regularPrice,
    discount_price: discountPrice,
    sizes: product.sizes && product.sizes.length > 0 ? product.sizes : ['M', 'L', 'XL'],
    stock: Math.max(0, Math.round(Number(product.stock) || 0)),
    images: product.images || [],
    description: product.description || '',
    is_featured: Boolean(product.isBestSeller || product.isNewArrival),
    is_active: product.status !== 'Draft',
  };
}

export function d1OrderToOrder(row: ApiOrder): Order {
  const createdDate = row.created_at ? new Date(row.created_at) : new Date();
  const dateStr = Number.isNaN(createdDate.getTime())
    ? new Date().toISOString().split('T')[0]
    : createdDate.toISOString().split('T')[0];
  const timeStr = Number.isNaN(createdDate.getTime())
    ? ''
    : createdDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const frontendStatus = d1StatusToFrontend(row.status);
  const dueOnDelivery = Math.max(0, Number(row.total_amount) - Number(row.advance_paid));

  const paymentMethodSafe: Order['paymentMethod'] =
    row.payment_method === 'bKash' ||
    row.payment_method === 'Nagad' ||
    row.payment_method === 'Rocket' ||
    row.payment_method === 'COD'
      ? row.payment_method
      : 'bKash';

  return {
    id: row.order_code,
    customerName: row.customer_name,
    customerEmail: '',
    customerPhone: row.phone,
    isGuestOrder: !row.user_uid,
    date: dateStr,
    time: timeStr,
    total: Number(row.total_amount),
    subtotal: Number(row.subtotal),
    discount: Number(row.discount_amount ?? 0),
    couponCode: row.coupon_code || undefined,
    status: frontendStatus,
    paymentStatus:
      frontendStatus === 'DELIVERED'
        ? 'FULLY_PAID'
        : frontendStatus === 'PAYMENT_VERIFIED' ||
          frontendStatus === 'PROCESSING' ||
          frontendStatus === 'SHIPPED'
        ? 'ADVANCE_VERIFIED'
        : 'PENDING_ADVANCE',
    paymentMethod: paymentMethodSafe,
    transactionId: row.transaction_id,
    senderNumber: row.phone,
    advancePaid: Number(row.advance_paid),
    dueAmount: dueOnDelivery,
    shippingAddress: row.address,
    items: (row.items || []).reduce((acc, item) => acc + (Number(item.quantity) || 1), 0),
    orderItems: (row.items || []).map((item) => ({
      productId: item.productId,
      name: item.title,
      price: Number(item.price),
      quantity: Number(item.quantity) || 1,
      variant: {
        size: item.selectedSize || 'L',
        color: item.selectedColor || 'Default',
      },
    })),
    isPaid: frontendStatus === 'DELIVERED',
    statusHistory: (row.status_history || []).map((entry, idx) => ({
      id: `${row.order_code}-hist-${idx}`,
      status: d1StatusToFrontend(entry.status),
      timestamp: entry.timestamp,
      notes: entry.note,
      updatedBy: 'System',
    })),
    updatedAt: row.status_history?.[0]?.timestamp || row.created_at,
  };
}

export function d1CouponToDiscountCode(row: ApiCoupon): DiscountCode {
  const isFixed = String(row.discount_type || '').toLowerCase() === 'fixed';
  return {
    id: row.id,
    code: row.code,
    type: isFixed ? 'FIXED' : 'PERCENTAGE',
    value: Number(row.discount_value),
    minPurchase: Number(row.min_order_amount ?? row.min_purchase ?? 0),
    usageLimit: row.usage_limit ?? undefined,
    usageCount: Number(row.usage_count || 0),
    expiryDate: row.expiry_date || undefined,
    isActive: Boolean(row.is_active),
  };
}

export function d1ReviewToReview(row: ApiReview): Review {
  const created = row.created_at ? new Date(row.created_at) : new Date();
  const dateStr = Number.isNaN(created.getTime())
    ? new Date().toISOString().split('T')[0]
    : created.toISOString().split('T')[0];
  const isApproved =
    row.is_approved !== undefined ? Boolean(row.is_approved) : row.status === 'APPROVED';
  return {
    id: row.id,
    productId: row.product_id,
    rating: Number(row.rating),
    comment: row.comment,
    author: row.customer_name || row.author_name || 'Anonymous',
    date: dateStr,
    status: isApproved ? 'APPROVED' : 'PENDING',
    reply: row.admin_reply || undefined,
    verifiedPurchase: Boolean(row.verified_purchase),
  };
}

export function d1SettingsToStoreConfig(row: ApiStoreSettings): StoreConfig {
  return {
    announcementEnabled: Boolean(row.announcement_enabled),
    announcementText: row.announcement_text || DEFAULT_STORE_CONFIG.announcementText,
    deliveryChargeInsideDhaka: Number(row.inside_dhaka_charge ?? 80),
    deliveryChargeOutsideDhaka: Number(row.outside_dhaka_charge ?? 150),
    freeDeliveryThreshold: Number(row.free_delivery_threshold ?? 2000),
    merchantNumbers: {
      bKash: row.bkash_number || DEFAULT_STORE_CONFIG.merchantNumbers.bKash,
      Nagad: row.nagad_number || DEFAULT_STORE_CONFIG.merchantNumbers.Nagad,
      Rocket: row.rocket_number || DEFAULT_STORE_CONFIG.merchantNumbers.Rocket,
    },
    facebookPixelId: row.facebook_pixel_id || '',
    seoDescription:
      row.seo_description && row.seo_description.trim()
        ? row.seo_description.trim()
        : DEFAULT_STORE_CONFIG.seoDescription,
    ogImageUrl:
      row.og_image_url && row.og_image_url.trim()
        ? row.og_image_url.trim()
        : DEFAULT_STORE_CONFIG.ogImageUrl,
    seoKeywords:
      row.seo_keywords && row.seo_keywords.trim()
        ? row.seo_keywords.trim()
        : DEFAULT_STORE_CONFIG.seoKeywords,
    whatsappTemplates: sanitizeWhatsAppTemplates(row.whatsapp_templates),
    updatedAt: row.updated_at || '',
  };
}

export function storeConfigToD1Payload(config: StoreConfig) {
  return {
    announcement_enabled: Boolean(config.announcementEnabled),
    announcement_text: config.announcementText,
    inside_dhaka_charge: Number(config.deliveryChargeInsideDhaka),
    outside_dhaka_charge: Number(config.deliveryChargeOutsideDhaka),
    free_delivery_threshold: Number(config.freeDeliveryThreshold),
    bkash_number: config.merchantNumbers.bKash,
    nagad_number: config.merchantNumbers.Nagad,
    rocket_number: config.merchantNumbers.Rocket,
    whatsapp_number: config.merchantNumbers.bKash,
    facebook_pixel_id: config.facebookPixelId || '',
    seo_description: (config.seoDescription || '').trim(),
    og_image_url: (config.ogImageUrl || '').trim(),
    seo_keywords: (config.seoKeywords || '').trim(),
    whatsapp_templates: sanitizeWhatsAppTemplates(config.whatsappTemplates),
  };
}

// ============================================================================
// DEFENSIVE PREVIEW FALLBACK LAYER (Active ONLY when D1/R2 API is unavailable)
// ============================================================================

const SEED_FALLBACK_ORDERS: Order[] = [
  {
    id: 'STX-1001',
    customerName: 'Tanvir Ahmed',
    customerEmail: '',
    customerPhone: '01712345678',
    isGuestOrder: true,
    date: new Date().toISOString().split('T')[0],
    time: '11:40 AM',
    total: 2570,
    subtotal: 2490,
    discount: 0,
    status: 'PENDING',
    paymentStatus: 'PENDING_ADVANCE',
    paymentMethod: 'bKash',
    transactionId: 'BHG84K29PL',
    senderNumber: '01712345678',
    advancePaid: 1285,
    dueAmount: 1285,
    shippingAddress: 'House 14, Road 7, Dhanmondi, Dhaka (Inside Dhaka)',
    items: 1,
    orderItems: [
      {
        productId: MOCK_PRODUCTS[0]?.id || 'stx-1',
        name: MOCK_PRODUCTS[0]?.name || 'Heavyweight Oversized Hoodie',
        price: MOCK_PRODUCTS[0]?.price || 2490,
        quantity: 1,
        variant: { size: 'L', color: 'Jet Black' },
      },
    ],
    isPaid: false,
    statusHistory: [
      {
        id: 'STX-1001-hist-0',
        status: 'PENDING',
        timestamp: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
        notes: 'Order received (bKash TrxID: BHG84K29PL).',
        updatedBy: 'System',
      },
    ],
    updatedAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
  },
  {
    id: 'STX-1002',
    customerName: 'Nadia Rahman',
    customerEmail: '',
    customerPhone: '01819876543',
    isGuestOrder: true,
    date: new Date().toISOString().split('T')[0],
    time: '09:15 AM',
    total: 1580,
    subtotal: 1500,
    discount: 0,
    status: 'SHIPPED',
    paymentStatus: 'ADVANCE_VERIFIED',
    paymentMethod: 'Nagad',
    transactionId: 'NGD55M10QR',
    senderNumber: '01819876543',
    advancePaid: 790,
    dueAmount: 790,
    shippingAddress: 'Flat 4B, Sector 11, Uttara, Dhaka (Inside Dhaka)',
    items: 1,
    orderItems: [
      {
        productId: MOCK_PRODUCTS[1]?.id || 'stx-2',
        name: MOCK_PRODUCTS[1]?.name || 'Boxy Drop-Shoulder Street Tee',
        price: MOCK_PRODUCTS[1]?.price || 1500,
        quantity: 1,
        variant: { size: 'M', color: 'Vintage White' },
      },
    ],
    isPaid: false,
    statusHistory: [
      {
        id: 'STX-1002-hist-0',
        status: 'PENDING',
        timestamp: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
        notes: 'Order received (Nagad TrxID: NGD55M10QR).',
        updatedBy: 'System',
      },
      {
        id: 'STX-1002-hist-1',
        status: 'PAYMENT_VERIFIED',
        timestamp: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
        notes: 'Advance payment verified by admin.',
        updatedBy: 'Admin',
      },
      {
        id: 'STX-1002-hist-2',
        status: 'SHIPPED',
        timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
        notes: 'Handed over to Dhaka Express Courier.',
        updatedBy: 'Admin',
      },
    ],
    updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
];

function readFallbackProducts(): Product[] {
  try {
    const raw = localStorage.getItem(FALLBACK_PRODUCTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Product[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Ignore storage access errors
  }
  return MOCK_PRODUCTS.map((p) => ({ ...p }));
}

function writeFallbackProducts(list: Product[]) {
  try {
    localStorage.setItem(FALLBACK_PRODUCTS_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

function readFallbackOrders(): Order[] {
  try {
    const raw = localStorage.getItem(FALLBACK_ORDERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Order[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return SEED_FALLBACK_ORDERS.map((o) => ({ ...o }));
}

function writeFallbackOrders(list: Order[]) {
  try {
    localStorage.setItem(FALLBACK_ORDERS_KEY, JSON.stringify(list));
  } catch {
    // Ignore
  }
}

function readFallbackSettings(): StoreConfig {
  try {
    const raw = localStorage.getItem(FALLBACK_SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_STORE_CONFIG, ...(JSON.parse(raw) as Partial<StoreConfig>) };
    }
  } catch {
    // Ignore
  }
  return { ...DEFAULT_STORE_CONFIG };
}

function writeFallbackSettings(config: StoreConfig) {
  try {
    localStorage.setItem(FALLBACK_SETTINGS_KEY, JSON.stringify(config));
  } catch {
    // Ignore
  }
}

const SEED_FALLBACK_COUPONS: DiscountCode[] = [
  {
    id: 'cpn-street10',
    code: 'STREET10',
    type: 'PERCENTAGE',
    value: 10,
    minPurchase: 1000,
    usageLimit: 500,
    usageCount: 12,
    isActive: true,
  },
  {
    id: 'cpn-dhaka150',
    code: 'DHAKA150',
    type: 'FIXED',
    value: 150,
    minPurchase: 1500,
    usageLimit: 250,
    usageCount: 5,
    isActive: true,
  },
];

function readFallbackCoupons(): DiscountCode[] {
  try {
    const raw = localStorage.getItem(FALLBACK_COUPONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DiscountCode[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return SEED_FALLBACK_COUPONS.map((c) => ({ ...c }));
}

function writeFallbackCoupons(items: DiscountCode[]) {
  try {
    localStorage.setItem(FALLBACK_COUPONS_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

const SEED_FALLBACK_REVIEWS: Review[] = [
  {
    id: 'rev-seed-01',
    productId: MOCK_PRODUCTS[0]?.id || 'stx-1',
    rating: 5,
    comment: 'Heavyweight fabric feels super solid for Dhaka winters. Drop-shoulder fit in size L matches the Size Guide accurately.',
    author: 'Tanvir Ahmed',
    date: new Date(Date.now() - 86400000 * 4).toISOString().split('T')[0],
    status: 'APPROVED',
    verifiedPurchase: true,
  },
  {
    id: 'rev-seed-02',
    productId: MOCK_PRODUCTS[1]?.id || 'stx-2',
    rating: 5,
    comment: 'Dense rib collar holds its shape after washing and delivery inside Dhanmondi arrived within 24 hours.',
    author: 'Sadia Islam',
    date: new Date(Date.now() - 86400000 * 2).toISOString().split('T')[0],
    status: 'APPROVED',
    verifiedPurchase: true,
  },
  {
    id: 'rev-seed-03',
    productId: MOCK_PRODUCTS[0]?.id || 'stx-1',
    rating: 4,
    comment: 'Clean stitching and structured hood. Waiting on an olive colorway drop next!',
    author: 'Rafiqul Hasan',
    date: new Date().toISOString().split('T')[0],
    status: 'PENDING',
    verifiedPurchase: true,
  },
];

function readFallbackReviews(): Review[] {
  try {
    const raw = localStorage.getItem(FALLBACK_REVIEWS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Review[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return SEED_FALLBACK_REVIEWS.map((r) => ({ ...r }));
}

function writeFallbackReviews(items: Review[]) {
  try {
    localStorage.setItem(FALLBACK_REVIEWS_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

const SEED_FALLBACK_LEADS: IncompleteLead[] = [
  {
    id: 'lead-seed-01',
    customer_name: 'Mehedi Hasan',
    phone: '01911223344',
    address: 'House 22, Block C, Bashundhara R/A, Dhaka',
    cart_items: [
      {
        productId: MOCK_PRODUCTS[0]?.id || 'stx-1',
        name: MOCK_PRODUCTS[0]?.name || 'Heavyweight Oversized Hoodie',
        size: 'XL',
        color: 'Jet Black',
        quantity: 1,
        price: MOCK_PRODUCTS[0]?.price || 2490,
      },
    ],
    total_amount: (MOCK_PRODUCTS[0]?.price || 2490) + 80,
    updated_at: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
  },
];

function readFallbackLeads(): IncompleteLead[] {
  try {
    const raw = localStorage.getItem(FALLBACK_LEADS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as IncompleteLead[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore
  }
  return SEED_FALLBACK_LEADS.map((l) => ({ ...l }));
}

function writeFallbackLeads(items: IncompleteLead[]) {
  try {
    localStorage.setItem(FALLBACK_LEADS_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

class ApiHttpError extends Error {
  status: number;
  isUnboundEdge: boolean;

  constructor(message: string, status: number, isUnboundEdge: boolean) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.isUnboundEdge = isUnboundEdge;
  }
}

function shouldUsePreviewFallback(err: unknown): boolean {
  if (err instanceof ApiHttpError) {
    // Never mask real 400/401/403/409 business or auth errors from a live backend
    if (err.status === 400 || err.status === 401 || err.status === 403 || err.status === 409) {
      return false;
    }
    return err.isUnboundEdge || err.status >= 500 || err.status === 404;
  }
  // Network error / offline preview
  return true;
}

// ============================================================================
// LOCAL CACHE HELPERS (Sub-50ms mobile hydration while Edge API responds)
// ============================================================================

export function getCachedEdgeProducts(): Product[] | null {
  try {
    const raw = localStorage.getItem(PRODUCT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts?: number; products?: Product[] };
    if (!Array.isArray(parsed.products) || parsed.products.length === 0) return null;
    if (parsed.ts && Date.now() - parsed.ts > 6 * 60 * 60 * 1000) return null;
    return parsed.products;
  } catch {
    return null;
  }
}

function saveCachedEdgeProducts(products: Product[]) {
  try {
    if (products.length === 0) return;
    localStorage.setItem(PRODUCT_CACHE_KEY, JSON.stringify({ ts: Date.now(), products }));
  } catch {
    // Ignore WebView storage quota errors
  }
}

export function getCachedEdgeSettings(): StoreConfig | null {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoreConfig;
  } catch {
    return null;
  }
}

function saveCachedEdgeSettings(config: StoreConfig) {
  try {
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(config));
  } catch {
    // Ignore
  }
}

// ============================================================================
// HTTP FETCH CORE WITH AUTOMATIC FIREBASE ID TOKEN ATTACHMENT
// ============================================================================

async function apiFetch<T>(
  path: string,
  options: RequestInit & { requireAuth?: boolean; optionalAuth?: boolean } = {}
): Promise<T> {
  const { requireAuth = false, optionalAuth = false, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders || {});

  if (!(rest.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (requireAuth || optionalAuth) {
    const token = await getAuthIdToken();
    if (requireAuth && !token) {
      throw new ApiHttpError('Admin session required. Please sign in again.', 401, false);
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const res = await fetch(path, {
    ...rest,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();

  // If Vite SPA returned HTML instead of JSON, edge API functions are not mounted here
  if (!contentType.includes('application/json') && text.trim().startsWith('<')) {
    throw new ApiHttpError('Edge API endpoint unavailable in preview mode.', res.status || 404, true);
  }

  let parsed: any = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { error: text || `Request failed (${res.status})` };
  }

  if (!res.ok) {
    const errText = String(parsed?.error || `Request failed with status ${res.status}`);
    const looksUnbound =
      res.status >= 500 ||
      errText.includes('D1_ERROR') ||
      errText.includes('IMAGES_BUCKET') ||
      errText.includes('not bound');
    throw new ApiHttpError(errText, res.status, looksUnbound);
  }

  return parsed as T;
}

// ============================================================================
// EXPORTED API CLIENT (Live Cloudflare D1/R2 with Automatic Preview Fallback)
// ============================================================================

export const api = {
  // --- Public Storefront Endpoints ---

  async getProducts(params?: {
    page?: number;
    limit?: number;
    category?: string;
    search?: string;
    featured?: boolean;
  }): Promise<{
    products: Product[];
    pagination: { page: number; limit: number; total: number; hasMore: boolean };
  }> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params?.search) qs.set('search', params.search);
    if (params?.featured) qs.set('featured', '1');

    const queryString = qs.toString() ? `?${qs.toString()}` : '';
    try {
      const data = await apiFetch<{
        products: ApiProduct[];
        pagination: { page: number; limit: number; total: number; hasMore?: boolean; totalPages?: number };
      }>(`/api/products${queryString}`);

      const mapped = (data.products || []).map(d1ProductToProduct);
      if (!params?.category && !params?.search && (!params?.page || params.page === 1)) {
        saveCachedEdgeProducts(mapped);
      }

      const page = data.pagination?.page || params?.page || 1;
      const limit = data.pagination?.limit || params?.limit || 24;
      const total = data.pagination?.total ?? mapped.length;
      const hasMore =
        typeof data.pagination?.hasMore === 'boolean'
          ? data.pagination.hasMore
          : page * limit < total;

      return { products: mapped, pagination: { page, limit, total, hasMore } };
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const all = readFallbackProducts().filter((p) => p.status !== 'Draft');
      let filtered = all;
      if (params?.category && params.category !== 'ALL') {
        filtered = filtered.filter((p) => p.category.toLowerCase() === params.category!.toLowerCase());
      }
      if (params?.search) {
        const q = params.search.toLowerCase();
        filtered = filtered.filter(
          (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
        );
      }
      if (params?.featured) {
        filtered = filtered.filter((p) => p.isBestSeller || p.isNewArrival);
      }
      const page = params?.page || 1;
      const limit = params?.limit || 24;
      const slice = filtered.slice((page - 1) * limit, page * limit);
      return {
        products: slice,
        pagination: {
          page,
          limit,
          total: filtered.length,
          hasMore: page * limit < filtered.length,
        },
      };
    }
  },

  async createOrder(payload: {
    customer_name: string;
    phone: string;
    address: string;
    delivery_zone: 'DHAKA' | 'OUTSIDE_DHAKA';
    items: Array<{
      productId: string;
      quantity: number;
      selectedSize?: string;
      selectedColor?: string;
    }>;
    payment_method: 'bKash' | 'Nagad' | 'Rocket' | 'COD';
    transaction_id: string;
    advance_paid?: number;
    coupon_code?: string;
  }): Promise<Order> {
    try {
      const data = await apiFetch<{ order: ApiOrder }>('/api/orders', {
        method: 'POST',
        optionalAuth: true,
        body: JSON.stringify(payload),
      });
      return d1OrderToOrder(data.order);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;

      // Graceful preview order creation
      const catalog = readFallbackProducts();
      const settings = readFallbackSettings();
      const orders = readFallbackOrders();
      const cleanPhone = normalizeBdPhone(payload.phone);

      let subtotal = 0;
      const orderItems = payload.items.map((item) => {
        const prod = catalog.find((p) => p.id === item.productId);
        const unitPrice = prod ? Number(prod.price) : 1490;
        subtotal += unitPrice * item.quantity;
        if (prod) {
          prod.stock = Math.max(0, prod.stock - item.quantity);
        }
        return {
          productId: item.productId,
          name: prod?.name || 'Street ThreadX Essential',
          price: unitPrice,
          quantity: item.quantity,
          variant: {
            size: item.selectedSize || 'L',
            color: item.selectedColor || 'Jet Black',
          },
        };
      });

      let discount = 0;
      let appliedCode = '';
      if (payload.coupon_code) {
        const coupons = readFallbackCoupons();
        const found = coupons.find(
          (c) => c.code.toUpperCase() === payload.coupon_code!.trim().toUpperCase() && c.isActive
        );
        if (found && (!found.minPurchase || subtotal >= found.minPurchase)) {
          discount =
            found.type === 'PERCENTAGE'
              ? Math.round((subtotal * found.value) / 100)
              : found.value;
          discount = Math.min(subtotal, Math.max(0, discount));
          appliedCode = found.code;
          found.usageCount = (found.usageCount || 0) + 1;
          writeFallbackCoupons(coupons);
        }
      }

      const qualifiesFree =
        settings.freeDeliveryThreshold > 0 && subtotal >= settings.freeDeliveryThreshold;
      const deliveryCharge = qualifiesFree
        ? 0
        : payload.delivery_zone === 'DHAKA'
          ? settings.deliveryChargeInsideDhaka
          : settings.deliveryChargeOutsideDhaka;
      const total = Math.max(0, subtotal - discount + deliveryCharge);
      const advancePaid = Math.min(total, Number(payload.advance_paid ?? deliveryCharge) || 0);
      const now = new Date();
      const nextCode = `STX-${1001 + orders.length + Math.floor(Math.random() * 9)}`;

      const created: Order = {
        id: nextCode,
        customerName: payload.customer_name.trim(),
        customerEmail: '',
        customerPhone: cleanPhone,
        isGuestOrder: true,
        date: now.toISOString().split('T')[0],
        time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        total,
        subtotal,
        discount,
        couponCode: appliedCode || undefined,
        status: 'PENDING',
        paymentStatus: 'PENDING_ADVANCE',
        paymentMethod: payload.payment_method,
        transactionId: payload.transaction_id.trim().toUpperCase(),
        senderNumber: cleanPhone,
        advancePaid,
        dueAmount: Math.max(0, total - advancePaid),
        shippingAddress: payload.address.trim(),
        items: orderItems.reduce((sum, i) => sum + i.quantity, 0),
        orderItems,
        isPaid: false,
        statusHistory: [
          {
            id: `${nextCode}-hist-0`,
            status: 'PENDING',
            timestamp: now.toISOString(),
            notes: `Order received (${payload.payment_method}${payload.transaction_id ? ` TrxID: ${payload.transaction_id}` : ''}).`,
            updatedBy: 'System',
          },
        ],
        updatedAt: now.toISOString(),
      };

      writeFallbackProducts(catalog);
      writeFallbackOrders([created, ...orders]);
      writeFallbackLeads(readFallbackLeads().filter((l) => l.phone !== cleanPhone));
      return created;
    }
  },

  async trackOrder(code: string, phone: string): Promise<Order> {
    const qs = new URLSearchParams({
      code: code.trim().toUpperCase(),
      phone: phone.trim(),
    });
    try {
      const data = await apiFetch<{ order: ApiOrder }>(`/api/orders/track?${qs.toString()}`);
      return d1OrderToOrder(data.order);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const cleanCode = code.trim().replace(/^#/, '').toUpperCase();
      const cleanPhone = normalizeBdPhone(phone);
      const match = readFallbackOrders().find(
        (o) =>
          o.id.toUpperCase() === cleanCode &&
          normalizeBdPhone(o.customerPhone || '') === cleanPhone
      );
      if (!match) {
        throw new Error('No matching order found for that Order ID and phone number.');
      }
      return match;
    }
  },

  async getSettings(): Promise<StoreConfig> {
    try {
      const data = await apiFetch<{ settings: ApiStoreSettings }>('/api/settings');
      const mapped = d1SettingsToStoreConfig(data.settings);
      saveCachedEdgeSettings(mapped);
      return mapped;
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      return readFallbackSettings();
    }
  },

  // --- Protected Admin Endpoints (Firebase ID Token attached automatically) ---

  async getAdminProducts(): Promise<Product[]> {
    try {
      const data = await apiFetch<{ products: ApiProduct[] }>('/api/admin/products', {
        requireAuth: true,
      });
      return (data.products || []).map(d1ProductToProduct);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      return readFallbackProducts();
    }
  },

  async createAdminProduct(product: Product): Promise<Product> {
    try {
      const data = await apiFetch<{ product: ApiProduct }>('/api/admin/products', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify(productToD1Payload(product)),
      });
      return d1ProductToProduct(data.product);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const list = readFallbackProducts();
      const created: Product = {
        ...product,
        id: product.id || `stx-${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
      };
      writeFallbackProducts([created, ...list]);
      return created;
    }
  },

  async updateAdminProduct(
    productId: string,
    updates: Partial<{
      title: string;
      category: Product['category'];
      price: number;
      discount_price: number | null;
      sizes: string[];
      stock: number;
      images: string[];
      description: string;
      is_featured: boolean;
      is_active: boolean;
    }>
  ): Promise<Product> {
    try {
      const data = await apiFetch<{ product: ApiProduct }>(
        `/api/admin/products/${encodeURIComponent(productId)}`,
        {
          method: 'PUT',
          requireAuth: true,
          body: JSON.stringify(updates),
        }
      );
      return d1ProductToProduct(data.product);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const list = readFallbackProducts();
      const idx = list.findIndex((p) => p.id === productId);
      if (idx === -1) throw new Error('Product not found.');
      const existing = list[idx];
      const existingDiscount =
        existing.originalPrice && existing.originalPrice > existing.price ? existing.price : null;
      const nextRegular = updates.price ?? existing.originalPrice ?? existing.price;
      const nextDiscount =
        updates.discount_price === undefined ? existingDiscount : updates.discount_price;
      const hasDiscount =
        typeof nextDiscount === 'number' &&
        nextDiscount > 0 &&
        nextDiscount < nextRegular;

      const updated: Product = {
        ...existing,
        name: updates.title ?? existing.name,
        category: updates.category ?? existing.category,
        price: hasDiscount ? nextDiscount : nextRegular,
        originalPrice: hasDiscount ? nextRegular : undefined,
        sizes: updates.sizes ?? existing.sizes,
        stock: updates.stock ?? existing.stock,
        images: updates.images ?? existing.images,
        description: updates.description ?? existing.description,
        isBestSeller: updates.is_featured ?? existing.isBestSeller,
        status: updates.is_active === undefined ? existing.status : updates.is_active ? 'Published' : 'Draft',
      };
      list[idx] = updated;
      writeFallbackProducts(list);
      return updated;
    }
  },

  async bulkUpdateAdminProductPrices(
    items: Array<{
      productId: string;
      regularPrice: number;
      discountPrice: number | null;
    }>
  ): Promise<{
    updated: Product[];
    failed: Array<{ productId: string; error: string }>;
  }> {
    const updated: Product[] = [];
    const failed: Array<{ productId: string; error: string }> = [];
    let useLocalFallback = false;

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (useLocalFallback) break;

      try {
        const data = await apiFetch<{ product: ApiProduct }>(
          `/api/admin/products/${encodeURIComponent(item.productId)}`,
          {
            method: 'PUT',
            requireAuth: true,
            body: JSON.stringify({
              price: Math.round(item.regularPrice),
              discount_price:
                typeof item.discountPrice === 'number' &&
                item.discountPrice > 0 &&
                item.discountPrice < Math.round(item.regularPrice)
                  ? Math.round(item.discountPrice)
                  : null,
            }),
          }
        );
        updated.push(d1ProductToProduct(data.product));
      } catch (err: any) {
        if (shouldUsePreviewFallback(err)) {
          useLocalFallback = true;
          const remaining = items.slice(i);
          const list = readFallbackProducts();
          const remainingMap = new Map(remaining.map((r) => [r.productId, r]));

          const nextList = list.map((existing) => {
            const match = remainingMap.get(existing.id);
            if (!match) return existing;
            const nextRegular = Math.max(1, Math.round(match.regularPrice));
            const hasDiscount =
              typeof match.discountPrice === 'number' &&
              match.discountPrice > 0 &&
              match.discountPrice < nextRegular;
            const nextProduct: Product = {
              ...existing,
              price: hasDiscount ? Math.round(match.discountPrice!) : nextRegular,
              originalPrice: hasDiscount ? nextRegular : undefined,
              updatedAt: new Date().toISOString(),
            };
            updated.push(nextProduct);
            remainingMap.delete(existing.id);
            return nextProduct;
          });

          writeFallbackProducts(nextList);
          remainingMap.forEach((_val, missingId) => {
            failed.push({ productId: missingId, error: 'Product not found.' });
          });
          break;
        }
        failed.push({
          productId: item.productId,
          error: err?.message || 'Failed to update product price.',
        });
      }
    }

    return { updated, failed };
  },

  async deleteAdminProduct(productId: string): Promise<void> {
    try {
      await apiFetch<{ deleted: boolean }>(
        `/api/admin/products/${encodeURIComponent(productId)}`,
        {
          method: 'DELETE',
          requireAuth: true,
        }
      );
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const list = readFallbackProducts().filter((p) => p.id !== productId);
      writeFallbackProducts(list);
    }
  },

  async getAdminOrders(params?: {
    page?: number;
    limit?: number;
    status?: string;
    q?: string;
  }): Promise<{
    orders: Order[];
    pagination: { page: number; limit: number; total: number; hasMore: boolean };
  }> {
    const qs = new URLSearchParams();
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.status && params.status !== 'ALL') {
      qs.set('status', frontendStatusToD1(params.status));
    }
    if (params?.q) qs.set('q', params.q);

    const queryString = qs.toString() ? `?${qs.toString()}` : '';
    try {
      const data = await apiFetch<{
        orders: ApiOrder[];
        pagination: { page: number; limit: number; total: number; hasMore?: boolean; totalPages?: number };
      }>(`/api/admin/orders${queryString}`, {
        requireAuth: true,
      });

      const page = data.pagination?.page || params?.page || 1;
      const limit = data.pagination?.limit || params?.limit || 25;
      const total = data.pagination?.total ?? (data.orders || []).length;
      const hasMore =
        typeof data.pagination?.hasMore === 'boolean'
          ? data.pagination.hasMore
          : page * limit < total;

      return {
        orders: (data.orders || []).map(d1OrderToOrder),
        pagination: { page, limit, total, hasMore },
      };
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      let list = readFallbackOrders();
      if (params?.status && params.status !== 'ALL') {
        const target = d1StatusToFrontend(params.status);
        list = list.filter((o) => o.status === target);
      }
      if (params?.q) {
        const q = params.q.toLowerCase();
        list = list.filter(
          (o) =>
            o.id.toLowerCase().includes(q) ||
            o.customerName.toLowerCase().includes(q) ||
            (o.customerPhone || '').includes(q) ||
            (o.transactionId || '').toLowerCase().includes(q)
        );
      }
      const page = params?.page || 1;
      const limit = params?.limit || 25;
      const slice = list.slice((page - 1) * limit, page * limit);
      return {
        orders: slice,
        pagination: {
          page,
          limit,
          total: list.length,
          hasMore: page * limit < list.length,
        },
      };
    }
  },

  async updateAdminOrderStatus(
    orderIdOrCode: string,
    nextStatus: Order['status'],
    note?: string
  ): Promise<Order> {
    try {
      const data = await apiFetch<{ order: ApiOrder }>(
        `/api/admin/orders/${encodeURIComponent(orderIdOrCode)}`,
        {
          method: 'PATCH',
          requireAuth: true,
          body: JSON.stringify({
            status: frontendStatusToD1(nextStatus),
            ...(note ? { note } : {}),
          }),
        }
      );
      return d1OrderToOrder(data.order);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const orders = readFallbackOrders();
      const idx = orders.findIndex((o) => o.id === orderIdOrCode);
      if (idx === -1) throw new Error('Order not found.');
      const nowIso = new Date().toISOString();
      const updated: Order = {
        ...orders[idx],
        status: nextStatus,
        paymentStatus:
          nextStatus === 'DELIVERED'
            ? 'FULLY_PAID'
            : nextStatus === 'PAYMENT_VERIFIED' || nextStatus === 'PROCESSING' || nextStatus === 'SHIPPED'
              ? 'ADVANCE_VERIFIED'
              : orders[idx].paymentStatus,
        isPaid: nextStatus === 'DELIVERED',
        updatedAt: nowIso,
        statusHistory: [
          ...(orders[idx].statusHistory || []),
          {
            id: `${orderIdOrCode}-hist-${Date.now()}`,
            status: nextStatus,
            timestamp: nowIso,
            notes: note || `Status updated to ${nextStatus}.`,
            updatedBy: 'Admin',
          },
        ],
      };
      orders[idx] = updated;
      writeFallbackOrders(orders);
      return updated;
    }
  },

  async uploadAdminImage(
    fileOrBlob: Blob,
    filename: string = 'product.webp'
  ): Promise<{ url: string; key: string; contentType: string; sizeBytes: number }> {
    const formData = new FormData();
    formData.append('file', fileOrBlob, filename);

    try {
      return await apiFetch<{ url: string; key: string; contentType: string; sizeBytes: number }>(
        '/api/admin/upload',
        {
          method: 'POST',
          requireAuth: true,
          body: formData,
        }
      );
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to encode preview image.'));
        reader.readAsDataURL(fileOrBlob);
      });
      return {
        url: dataUrl,
        key: `preview/${Date.now()}_${filename}`,
        contentType: fileOrBlob.type || 'image/webp',
        sizeBytes: fileOrBlob.size,
      };
    }
  },

  async updateAdminSettings(config: StoreConfig): Promise<StoreConfig> {
    try {
      const data = await apiFetch<{ settings: ApiStoreSettings }>('/api/admin/settings', {
        method: 'PUT',
        requireAuth: true,
        body: JSON.stringify(storeConfigToD1Payload(config)),
      });
      const mapped = d1SettingsToStoreConfig(data.settings);
      saveCachedEdgeSettings(mapped);
      return mapped;
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const saved: StoreConfig = {
        ...config,
        updatedAt: new Date().toISOString(),
      };
      writeFallbackSettings(saved);
      saveCachedEdgeSettings(saved);
      return saved;
    }
  },

  // --- Promo Codes / Coupons (Public Validate + Admin CRUD) ---

  async validateCoupon(
    code: string,
    subtotal: number
  ): Promise<{ coupon: DiscountCode; discountAmount: number }> {
    const cleanCode = code.trim().toUpperCase();
    try {
      const data = await apiFetch<{ coupon: ApiCoupon; discount_amount: number }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: cleanCode, subtotal }),
        }
      );
      return {
        coupon: d1CouponToDiscountCode(data.coupon),
        discountAmount: Number(data.discount_amount || 0),
      };
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const list = readFallbackCoupons();
      const found = list.find((c) => c.code.toUpperCase() === cleanCode);
      if (!found || !found.isActive) {
        throw new Error(`Promo code "${cleanCode}" is invalid or inactive.`);
      }
      if (found.expiryDate && new Date(found.expiryDate).getTime() < Date.now()) {
        throw new Error(`Promo code "${found.code}" has expired.`);
      }
      if (found.usageLimit && found.usageCount >= found.usageLimit) {
        throw new Error(`Promo code "${found.code}" has reached its redemption limit.`);
      }
      if (found.minPurchase && subtotal < found.minPurchase) {
        throw new Error(
          `Minimum order of ৳${found.minPurchase.toLocaleString()} required for "${found.code}".`
        );
      }
      const rawDiscount =
        found.type === 'PERCENTAGE'
          ? Math.round((subtotal * found.value) / 100)
          : found.value;
      return {
        coupon: found,
        discountAmount: Math.min(subtotal, Math.max(0, rawDiscount)),
      };
    }
  },

  async getAdminCoupons(): Promise<DiscountCode[]> {
    try {
      const data = await apiFetch<{ coupons: ApiCoupon[] }>('/api/admin/coupons', {
        method: 'GET',
        requireAuth: true,
      });
      return (data.coupons || []).map(d1CouponToDiscountCode);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      return readFallbackCoupons();
    }
  },

  async createAdminCoupon(payload: {
    code: string;
    discount_type: 'PERCENTAGE' | 'FIXED';
    discount_value: number;
    min_purchase?: number;
    usage_limit?: number | null;
    expiry_date?: string | null;
    is_active?: boolean;
  }): Promise<DiscountCode> {
    try {
      const data = await apiFetch<{ coupon: ApiCoupon }>('/api/admin/coupons', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify(payload),
      });
      return d1CouponToDiscountCode(data.coupon);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const list = readFallbackCoupons();
      const cleanCode = payload.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (list.some((c) => c.code.toUpperCase() === cleanCode)) {
        throw new Error(`Coupon code "${cleanCode}" already exists.`);
      }
      const created: DiscountCode = {
        id: `cpn-${Date.now().toString(36)}`,
        code: cleanCode,
        type: payload.discount_type,
        value: payload.discount_value,
        minPurchase: payload.min_purchase || 0,
        usageLimit: payload.usage_limit ?? undefined,
        usageCount: 0,
        expiryDate: payload.expiry_date || undefined,
        isActive: payload.is_active !== false,
      };
      writeFallbackCoupons([created, ...list]);
      return created;
    }
  },

  async updateAdminCoupon(
    id: string,
    patch: {
      is_active?: boolean;
      discount_value?: number;
      min_purchase?: number;
      usage_limit?: number | null;
      expiry_date?: string | null;
    }
  ): Promise<DiscountCode> {
    try {
      const data = await apiFetch<{ coupon: ApiCoupon }>(
        `/api/admin/coupons/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          requireAuth: true,
          body: JSON.stringify(patch),
        }
      );
      return d1CouponToDiscountCode(data.coupon);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const list = readFallbackCoupons();
      const idx = list.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error('Coupon not found.');
      const updated: DiscountCode = {
        ...list[idx],
        ...(patch.is_active !== undefined ? { isActive: patch.is_active } : {}),
        ...(patch.discount_value !== undefined ? { value: patch.discount_value } : {}),
        ...(patch.min_purchase !== undefined ? { minPurchase: patch.min_purchase } : {}),
        ...(patch.usage_limit !== undefined ? { usageLimit: patch.usage_limit ?? undefined } : {}),
        ...(patch.expiry_date !== undefined ? { expiryDate: patch.expiry_date || undefined } : {}),
      };
      list[idx] = updated;
      writeFallbackCoupons(list);
      return updated;
    }
  },

  async deleteAdminCoupon(id: string): Promise<void> {
    try {
      await apiFetch<{ deleted: boolean }>(`/api/admin/coupons/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        requireAuth: true,
      });
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const list = readFallbackCoupons().filter((c) => c.id !== id);
      writeFallbackCoupons(list);
    }
  },

  // --- Verified Customer Reviews (Public GET/POST + Admin Moderation) ---

  async getReviews(productId?: string): Promise<Review[]> {
    try {
      const qs = productId ? `?productId=${encodeURIComponent(productId)}` : '';
      const data = await apiFetch<{ reviews: ApiReview[] }>(`/api/reviews${qs}`, {
        method: 'GET',
      });
      return (data.reviews || []).map(d1ReviewToReview);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const all = readFallbackReviews();
      return all.filter((r) => r.status === 'APPROVED' && (!productId || r.productId === productId));
    }
  },

  async submitReview(payload: {
    product_id: string;
    author_name: string;
    rating: number;
    comment: string;
    phone?: string;
  }): Promise<Review> {
    try {
      const data = await apiFetch<{ review: ApiReview }>('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          customer_name: payload.author_name,
        }),
      });
      return d1ReviewToReview(data.review);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const all = readFallbackReviews();
      const orders = readFallbackOrders();
      const cleanPhone = payload.phone ? normalizeBdPhone(payload.phone) : '';
      const verifiedPurchase = Boolean(
        cleanPhone && orders.some((o) => o.customerPhone === cleanPhone)
      );
      const created: Review = {
        id: `rev-${Date.now().toString(36)}`,
        productId: payload.product_id,
        author: payload.author_name.trim(),
        rating: payload.rating,
        comment: payload.comment.trim(),
        date: new Date().toISOString().split('T')[0],
        status: 'PENDING',
        verifiedPurchase,
      };
      writeFallbackReviews([created, ...all]);
      return created;
    }
  },

  async getAdminReviews(): Promise<Review[]> {
    try {
      const data = await apiFetch<{ reviews: ApiReview[] }>('/api/admin/reviews', {
        method: 'GET',
        requireAuth: true,
      });
      return (data.reviews || []).map(d1ReviewToReview);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      return readFallbackReviews();
    }
  },

  async updateAdminReviewStatus(
    id: string,
    status: 'APPROVED' | 'PENDING',
    adminReply?: string
  ): Promise<Review> {
    try {
      const data = await apiFetch<{ review: ApiReview }>(
        `/api/admin/reviews/${encodeURIComponent(id)}`,
        {
          method: 'PATCH',
          requireAuth: true,
          body: JSON.stringify({
            status,
            is_approved: status === 'APPROVED' ? 1 : 0,
            ...(adminReply !== undefined ? { admin_reply: adminReply } : {}),
          }),
        }
      );
      return d1ReviewToReview(data.review);
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const all = readFallbackReviews();
      const idx = all.findIndex((r) => r.id === id);
      if (idx === -1) throw new Error('Review not found.');
      all[idx] = {
        ...all[idx],
        status,
        ...(adminReply !== undefined ? { reply: adminReply } : {}),
      };
      writeFallbackReviews(all);
      return all[idx];
    }
  },

  async deleteAdminReview(id: string): Promise<void> {
    try {
      await apiFetch<{ deleted: boolean }>(`/api/admin/reviews/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        requireAuth: true,
      });
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const all = readFallbackReviews().filter((r) => r.id !== id);
      writeFallbackReviews(all);
    }
  },

  // --- Abandoned Checkout Lead Capture (Public POST + Admin GET/DELETE) ---

  async saveIncompleteOrder(payload: {
    customer_name: string;
    phone: string;
    address: string;
    cart_items: Array<{
      productId?: string;
      name: string;
      size?: string;
      color?: string;
      quantity: number;
      price: number;
    }>;
    total_amount: number;
  }): Promise<void> {
    const cleanPhone = normalizeBdPhone(payload.phone);
    if (!/^01[3-9]\d{8}$/.test(cleanPhone)) return;

    try {
      await apiFetch<{ saved: boolean }>('/api/orders/incomplete', {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          phone: cleanPhone,
        }),
      });
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) return;
      const leads = readFallbackLeads();
      const updatedAt = new Date().toISOString();
      const idx = leads.findIndex((l) => l.phone === cleanPhone);
      if (idx !== -1) {
        leads[idx] = {
          ...leads[idx],
          customer_name: payload.customer_name.trim(),
          address: payload.address.trim(),
          cart_items: payload.cart_items,
          total_amount: Math.max(0, Math.round(payload.total_amount)),
          updated_at: updatedAt,
        };
      } else {
        leads.unshift({
          id: `lead-${Date.now().toString(36)}`,
          customer_name: payload.customer_name.trim(),
          phone: cleanPhone,
          address: payload.address.trim(),
          cart_items: payload.cart_items,
          total_amount: Math.max(0, Math.round(payload.total_amount)),
          updated_at: updatedAt,
        });
      }
      writeFallbackLeads(leads);
    }
  },

  async getAdminIncompleteLeads(): Promise<IncompleteLead[]> {
    try {
      const data = await apiFetch<{ leads: IncompleteLead[] }>('/api/admin/incomplete', {
        method: 'GET',
        requireAuth: true,
      });
      return data.leads || [];
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      return readFallbackLeads();
    }
  },

  async deleteAdminIncompleteLead(id: string): Promise<void> {
    try {
      await apiFetch<{ deleted: boolean }>(`/api/admin/incomplete/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        requireAuth: true,
      });
    } catch (err) {
      if (!shouldUsePreviewFallback(err)) throw err;
      const list = readFallbackLeads().filter((l) => l.id !== id && l.phone !== id);
      writeFallbackLeads(list);
    }
  },
};
