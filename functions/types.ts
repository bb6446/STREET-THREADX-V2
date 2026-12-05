// functions/types.ts
// Self-contained Cloudflare Pages Functions, D1, and R2 TypeScript definitions + response helpers.

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: {
    duration?: number;
    changes?: number;
    last_row_id?: number;
    rows_read?: number;
    rows_written?: number;
  };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<{ count: number; duration: number }>;
}

export interface R2HTTPMetadata {
  contentType?: string;
  cacheControl?: string;
  contentDisposition?: string;
}

export interface R2PutOptions {
  httpMetadata?: R2HTTPMetadata;
  customMetadata?: Record<string, string>;
}

export interface R2Object {
  key: string;
  size: number;
  etag: string;
}

export interface R2Bucket {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream | string | Blob,
    options?: R2PutOptions
  ): Promise<R2Object | null>;
  get(key: string): Promise<R2Object | null>;
  delete(keys: string | string[]): Promise<void>;
}

export interface Env {
  DB?: D1Database;
  IMAGES_BUCKET?: R2Bucket;
  ADMIN_UID?: string;
  ADMIN_EMAIL?: string;
  R2_PUBLIC_URL?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  FIREBASE_PROJECT_ID?: string;
}

export interface PagesEventContext<
  Params extends Record<string, string> = Record<string, string>
> {
  request: Request;
  env: Env;
  params: Params;
  waitUntil(promise: Promise<unknown>): void;
  next(input?: Request | string, init?: RequestInit): Promise<Response>;
  data: Record<string, unknown>;
}

export type PagesFunction<
  Params extends Record<string, string> = Record<string, string>
> = (context: PagesEventContext<Params>) => Response | Promise<Response>;

// ============================================================================
// SHARED JSON RESPONSE & SANITIZATION HELPERS
// ============================================================================

export function jsonResponse(
  data: unknown,
  status: number = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

export function errorResponse(
  message: string,
  status: number = 400,
  extraHeaders: Record<string, string> = {}
): Response {
  return jsonResponse({ error: message }, status, {
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
}

export function normalizeBdPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length >= 13) {
    return digits.slice(2, 13);
  }
  if (digits.startsWith('880') && digits.length > 3) {
    return digits.slice(2, 13);
  }
  return digits.slice(0, 11);
}

export function isValidBdPhone(raw: string): boolean {
  return /^01[3-9]\d{8}$/.test(normalizeBdPhone(raw));
}

export function sanitizeText(value: unknown, maxLen: number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return base || `item-${Date.now().toString(36)}`;
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/webp;base64,')) {
    return trimmed.length <= 220_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const ALLOWED_PRODUCT_CATEGORIES = [
  'Hoodies',
  'T-Shirts',
  'Accessories',
  'Sweaters',
] as const;

export const ALLOWED_ORDER_STATUSES = [
  'Pending',
  'Payment Verified',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
] as const;

export const ALLOWED_PAYMENT_METHODS = [
  'bKash',
  'Nagad',
  'Rocket',
  'COD',
] as const;

export interface ProductRow {
  id: string;
  title: string;
  slug: string;
  category: string;
  price: number;
  discount_price: number | null;
  sizes: string;
  stock: number;
  images: string;
  description: string;
  is_featured: number;
  is_active: number;
  created_at: string;
}

export interface OrderRow {
  id: string;
  order_code: string;
  customer_name: string;
  phone: string;
  address: string;
  delivery_zone: string;
  items: string;
  subtotal: number;
  discount_amount?: number;
  coupon_code?: string;
  delivery_charge: number;
  total_amount: number;
  advance_paid: number;
  payment_method: string;
  transaction_id: string;
  status: string;
  status_history: string;
  user_uid: string | null;
  created_at: string;
}

export interface CouponRow {
  id: string;
  code: string;
  discount_type: 'percentage' | 'fixed' | 'PERCENTAGE' | 'FIXED';
  discount_value: number;
  min_order_amount: number;
  usage_limit: number | null;
  usage_count: number;
  expiry_date: string | null;
  is_active: number;
  created_at: string;
}

export interface ReviewRow {
  id: string;
  product_id: string;
  customer_name: string;
  rating: number;
  comment: string;
  is_approved: number;
  verified_purchase: number;
  admin_reply: string;
  created_at: string;
}

export interface StoreSettingsRow {
  id: number;
  announcement_enabled: number;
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
  whatsapp_templates?: string;
  updated_at: string;
}

export function formatProductRow(row: ProductRow) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    category: row.category,
    price: Number(row.price),
    discount_price: row.discount_price !== null && row.discount_price !== undefined
      ? Number(row.discount_price)
      : null,
    sizes: safeJsonParse<string[]>(row.sizes, ['M', 'L', 'XL']),
    stock: Number(row.stock),
    images: safeJsonParse<string[]>(row.images, []),
    description: row.description || '',
    is_featured: Boolean(row.is_featured),
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  };
}

export function formatOrderRow(row: OrderRow) {
  return {
    id: row.id,
    order_code: row.order_code,
    customer_name: row.customer_name,
    phone: row.phone,
    address: row.address,
    delivery_zone: row.delivery_zone,
    items: safeJsonParse<unknown[]>(row.items, []),
    subtotal: Number(row.subtotal),
    discount_amount: Number(row.discount_amount ?? 0),
    coupon_code: row.coupon_code || '',
    delivery_charge: Number(row.delivery_charge),
    total_amount: Number(row.total_amount),
    advance_paid: Number(row.advance_paid),
    payment_method: row.payment_method,
    transaction_id: row.transaction_id || '',
    status: row.status,
    status_history: safeJsonParse<Array<{ status: string; timestamp: string; note?: string }>>(
      row.status_history,
      []
    ),
    user_uid: row.user_uid || null,
    created_at: row.created_at,
  };
}

export function formatCouponRow(row: CouponRow) {
  const normalizedType = String(row.discount_type || 'percentage').toLowerCase() === 'fixed'
    ? 'fixed'
    : 'percentage';
  const minOrder = Number(row.min_order_amount || 0);
  return {
    id: row.id,
    code: row.code,
    discount_type: normalizedType,
    discount_value: Number(row.discount_value),
    min_order_amount: minOrder,
    min_purchase: minOrder,
    usage_limit: row.usage_limit !== null && row.usage_limit !== undefined ? Number(row.usage_limit) : null,
    usage_count: Number(row.usage_count || 0),
    expiry_date: row.expiry_date || null,
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  };
}

export function formatReviewRow(row: ReviewRow) {
  const approved = Boolean(row.is_approved);
  return {
    id: row.id,
    product_id: row.product_id,
    customer_name: row.customer_name,
    author_name: row.customer_name,
    rating: Number(row.rating),
    comment: row.comment,
    is_approved: approved,
    verified_purchase: Boolean(row.verified_purchase),
    status: approved ? ('APPROVED' as const) : ('PENDING' as const),
    admin_reply: row.admin_reply || '',
    created_at: row.created_at,
  };
}

export interface IncompleteOrderRow {
  id: string;
  customer_name: string;
  phone: string;
  address: string;
  cart_items: string;
  total_amount: number;
  updated_at: string;
}

export function formatIncompleteOrderRow(row: IncompleteOrderRow) {
  return {
    id: row.id,
    customer_name: row.customer_name || '',
    phone: row.phone,
    address: row.address || '',
    cart_items: safeJsonParse<Array<{
      productId?: string;
      name: string;
      size?: string;
      color?: string;
      quantity: number;
      price: number;
    }>>(row.cart_items, []),
    total_amount: Number(row.total_amount || 0),
    updated_at: row.updated_at,
  };
}
