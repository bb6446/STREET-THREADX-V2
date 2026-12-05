// server/edgeLocalApi.ts
// Local development & AI Studio preview mirror of the Cloudflare Pages Functions (/functions/api/*).
// In production on Cloudflare Pages, /functions/api/* runs natively on Cloudflare Workers + D1 + R2.

import express, { Express, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { MOCK_PRODUCTS } from '../constants';
import firebaseAppletConfig from '../firebase-applet-config.json';
import { verifyFirebaseIdToken, VerifiedFirebaseToken } from '../functions/utils/auth';
import {
  ALLOWED_ORDER_STATUSES,
  ALLOWED_PAYMENT_METHODS,
  ALLOWED_PRODUCT_CATEGORIES,
  isSafeHttpUrl,
  isValidBdPhone,
  normalizeBdPhone,
  sanitizeText,
  slugify,
} from '../functions/types';

interface LocalProduct {
  id: string;
  title: string;
  slug: string;
  category: string;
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

interface LocalOrderItem {
  productId: string;
  title: string;
  size: string;
  color: string;
  quantity: number;
  price: number;
  image: string;
}

interface LocalOrder {
  id: string;
  order_code: string;
  customer_name: string;
  phone: string;
  address: string;
  delivery_zone: 'dhaka' | 'outside';
  items: LocalOrderItem[];
  subtotal: number;
  discount_amount: number;
  coupon_code: string;
  delivery_charge: number;
  total_amount: number;
  advance_paid: number;
  payment_method: string;
  transaction_id: string;
  status: string;
  status_history: Array<{ status: string; timestamp: string; note?: string }>;
  user_uid: string | null;
  created_at: string;
}

interface LocalCoupon {
  id: string;
  code: string;
  discount_type: 'PERCENTAGE' | 'FIXED';
  discount_value: number;
  min_purchase: number;
  usage_limit: number | null;
  usage_count: number;
  expiry_date: string | null;
  is_active: boolean;
  created_at: string;
}

interface LocalReview {
  id: string;
  product_id: string;
  author_name: string;
  rating: number;
  comment: string;
  verified_purchase: boolean;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  admin_reply: string;
  created_at: string;
}

interface LocalIncompleteLead {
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

interface LocalStoreSettings {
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
  seo_description: string;
  og_image_url: string;
  seo_keywords: string;
  whatsapp_templates: Array<{
    id: string;
    title: string;
    category: string;
    message: string;
  }>;
  updated_at: string;
}

// Pre-seed in-memory mirror with the same starter catalog & settings as schema.sql + MOCK_PRODUCTS
const seededProducts: LocalProduct[] = MOCK_PRODUCTS.map((p, idx) => ({
  id: p.id,
  title: p.name,
  slug: slugify(p.name),
  category: ALLOWED_PRODUCT_CATEGORIES.includes(p.category as (typeof ALLOWED_PRODUCT_CATEGORIES)[number])
    ? p.category
    : 'Hoodies',
  price: Math.round(Number(p.price) || 1200),
  discount_price: p.originalPrice && p.originalPrice > p.price ? Math.round(p.price) : null,
  sizes: Array.isArray(p.sizes) && p.sizes.length > 0 ? p.sizes : ['M', 'L', 'XL'],
  stock: Math.max(0, Number(p.stock ?? 20)),
  images: (Array.isArray(p.images) ? p.images : []).filter(
    (img, i, arr) => typeof img === 'string' && img.length > 0 && arr.indexOf(img) === i
  ),
  description: p.description || '',
  is_featured: idx < 2,
  is_active: p.status !== 'Draft',
  created_at: new Date(Date.now() - idx * 60000).toISOString(),
}));

const localProducts: LocalProduct[] = [...seededProducts];
const localOrders: LocalOrder[] = [
  {
    id: 'ord_seed_1001',
    order_code: 'STX-1001',
    customer_name: 'Tanvir Ahmed',
    phone: '01712345678',
    address: 'House 14, Road 7, Dhanmondi, Dhaka (Inside Dhaka)',
    delivery_zone: 'dhaka',
    items: [
      {
        productId: seededProducts[0]?.id || 'stx-1',
        title: seededProducts[0]?.title || 'Heavyweight Oversized Hoodie',
        size: 'L',
        color: 'Jet Black',
        quantity: 1,
        price: seededProducts[0]?.price || 2490,
        image: seededProducts[0]?.images[0] || '',
      },
    ],
    subtotal: seededProducts[0]?.price || 2490,
    discount_amount: 0,
    coupon_code: '',
    delivery_charge: 80,
    total_amount: (seededProducts[0]?.price || 2490) + 80,
    advance_paid: Math.round(((seededProducts[0]?.price || 2490) + 80) * 0.5),
    payment_method: 'bKash',
    transaction_id: 'BHG84K29PL',
    status: 'Pending',
    status_history: [
      {
        status: 'Pending',
        timestamp: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
        note: 'Order received (bKash TrxID: BHG84K29PL).',
      },
    ],
    user_uid: null,
    created_at: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
  },
  {
    id: 'ord_seed_1002',
    order_code: 'STX-1002',
    customer_name: 'Nadia Rahman',
    phone: '01819876543',
    address: 'Flat 4B, Sector 11, Uttara, Dhaka (Inside Dhaka)',
    delivery_zone: 'dhaka',
    items: [
      {
        productId: seededProducts[1]?.id || 'stx-2',
        title: seededProducts[1]?.title || 'Boxy Drop-Shoulder Street Tee',
        size: 'M',
        color: 'Vintage White',
        quantity: 1,
        price: seededProducts[1]?.price || 1500,
        image: seededProducts[1]?.images[0] || '',
      },
    ],
    subtotal: seededProducts[1]?.price || 1500,
    discount_amount: 0,
    coupon_code: '',
    delivery_charge: 80,
    total_amount: (seededProducts[1]?.price || 1500) + 80,
    advance_paid: Math.round(((seededProducts[1]?.price || 1500) + 80) * 0.5),
    payment_method: 'Nagad',
    transaction_id: 'NGD55M10QR',
    status: 'Shipped',
    status_history: [
      {
        status: 'Pending',
        timestamp: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
        note: 'Order received (Nagad TrxID: NGD55M10QR).',
      },
      {
        status: 'Payment Verified',
        timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
        note: 'Advance verified via Nagad merchant ledger.',
      },
      {
        status: 'Shipped',
        timestamp: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
        note: 'Dispatched with Steadfast Express.',
      },
    ],
    user_uid: null,
    created_at: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
  },
];
let localSettings: LocalStoreSettings = {
  id: 1,
  announcement_enabled: true,
  announcement_text: 'FREE SHIPPING NATIONWIDE ON ORDERS OVER ৳3,500',
  inside_dhaka_charge: 80,
  outside_dhaka_charge: 150,
  free_delivery_threshold: 3500,
  bkash_number: '01334730266',
  nagad_number: '01334730266',
  rocket_number: '01334730266',
  whatsapp_number: '8801334730266',
  facebook_pixel_id: '',
  seo_description: '',
  og_image_url: '',
  seo_keywords: '',
  whatsapp_templates: [],
  updated_at: new Date().toISOString(),
};

let orderCounter = 1003;

const localCoupons: LocalCoupon[] = [
  {
    id: 'cpn-street10',
    code: 'STREET10',
    discount_type: 'PERCENTAGE',
    discount_value: 10,
    min_purchase: 1000,
    usage_limit: 500,
    usage_count: 12,
    expiry_date: null,
    is_active: true,
    created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
  },
  {
    id: 'cpn-dhaka150',
    code: 'DHAKA150',
    discount_type: 'FIXED',
    discount_value: 150,
    min_purchase: 1500,
    usage_limit: 250,
    usage_count: 5,
    expiry_date: null,
    is_active: true,
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
];

const localReviews: LocalReview[] = [
  {
    id: 'rev-seed-01',
    product_id: seededProducts[0]?.id || 'stx-1',
    author_name: 'Tanvir Ahmed',
    rating: 5,
    comment: 'Heavyweight fabric feels super solid for Dhaka winters. Drop-shoulder fit in size L matches the Size Guide accurately.',
    verified_purchase: true,
    status: 'APPROVED',
    admin_reply: '',
    created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
  },
  {
    id: 'rev-seed-02',
    product_id: seededProducts[1]?.id || 'stx-2',
    author_name: 'Sadia Islam',
    rating: 5,
    comment: 'Dense rib collar holds its shape after washing and delivery inside Dhanmondi arrived within 24 hours.',
    verified_purchase: true,
    status: 'APPROVED',
    admin_reply: '',
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'rev-seed-03',
    product_id: seededProducts[0]?.id || 'stx-1',
    author_name: 'Rafiqul Hasan',
    rating: 4,
    comment: 'Clean stitching and structured hood. Waiting on an olive colorway drop next!',
    verified_purchase: true,
    status: 'PENDING',
    admin_reply: '',
    created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
  },
];

const localIncompleteLeads: LocalIncompleteLead[] = [
  {
    id: 'lead-seed-01',
    customer_name: 'Mehedi Hasan',
    phone: '01911223344',
    address: 'House 22, Block C, Bashundhara R/A, Dhaka',
    cart_items: [
      {
        productId: seededProducts[0]?.id || 'stx-1',
        name: seededProducts[0]?.title || 'Heavyweight Oversized Hoodie',
        size: 'XL',
        color: 'Jet Black',
        quantity: 1,
        price: seededProducts[0]?.price || 2490,
      },
    ],
    total_amount: (seededProducts[0]?.price || 2490) + 80,
    updated_at: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
  },
];

// Validate image magic bytes (mirrors functions/api/admin/upload.ts)
function detectImageMagic(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length < 12) return null;
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    return { mime: 'image/avif', ext: 'avif' };
  }
  return null;
}

const DEFAULT_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.VITE_FIREBASE_PROJECT_ID ||
  firebaseAppletConfig.projectId ||
  '';

const DEFAULT_ADMIN_EMAILS = ['talukderbiplob498@gmail.com'];

interface AdminRequest extends Request {
  adminUser?: VerifiedFirebaseToken;
}

async function requireLocalAdmin(req: AdminRequest, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/);
  if (!match) {
    return res.status(401).json({ error: 'Missing Authorization Bearer token.' });
  }

  if (!DEFAULT_PROJECT_ID) {
    return res.status(500).json({ error: 'Firebase Project ID is not configured.' });
  }

  try {
    const verified = await verifyFirebaseIdToken(match[1], DEFAULT_PROJECT_ID);
    const configuredUid = (process.env.ADMIN_UID || process.env.VITE_ADMIN_UID || '').trim();
    const configuredEmail = (process.env.ADMIN_EMAIL || process.env.VITE_ADMIN_EMAIL || '')
      .trim()
      .toLowerCase();

    const isAllowed =
      (configuredUid && verified.uid === configuredUid) ||
      (configuredEmail && verified.emailVerified && verified.email === configuredEmail) ||
      (!configuredUid &&
        !configuredEmail &&
        verified.emailVerified &&
        DEFAULT_ADMIN_EMAILS.includes(verified.email));

    if (!isAllowed) {
      return res.status(403).json({ error: 'Forbidden: account is not authorized for /api/admin.' });
    }

    req.adminUser = verified;
    return next();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid Firebase ID token.';
    return res.status(401).json({ error: msg });
  }
}

export function mountLocalEdgeApiRoutes(app: Express) {
  const imageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  });

  // =========================================================================
  // PUBLIC ENDPOINTS
  // =========================================================================

  // GET /api/products
  app.get('/api/products', (req, res) => {
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(60, Math.max(1, Number.parseInt(String(req.query.limit || '24'), 10) || 24));
    const category = sanitizeText(req.query.category || '', 40);
    const search = sanitizeText(req.query.q || '', 80).toLowerCase();
    const featuredOnly = req.query.featured === '1' || req.query.featured === 'true';

    let filtered = localProducts.filter((p) => p.is_active);
    if (category && category !== 'ALL') {
      filtered = filtered.filter((p) => p.category.toLowerCase() === category.toLowerCase());
    }
    if (featuredOnly) {
      filtered = filtered.filter((p) => p.is_featured);
    }
    if (search) {
      filtered = filtered.filter(
        (p) =>
          p.title.toLowerCase().includes(search) ||
          p.description.toLowerCase().includes(search) ||
          p.category.toLowerCase().includes(search)
      );
    }

    const total = filtered.length;
    const offset = (page - 1) * limit;
    const products = filtered.slice(offset, offset + limit);

    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    return res.json({
      products,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        hasMore: offset + limit < total,
      },
    });
  });

  // GET /api/settings
  app.get('/api/settings', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    return res.json({ settings: localSettings });
  });

  // POST /api/orders
  app.post('/api/orders', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = req.body || {};

    const customerName = sanitizeText(body.customer_name ?? body.customerName, 100);
    const rawPhone = sanitizeText(body.phone, 24);
    const phone = normalizeBdPhone(rawPhone);
    const address = sanitizeText(body.address, 300);
    const rawZone = String(body.delivery_zone ?? body.deliveryZone ?? 'DHAKA').toUpperCase();
    const deliveryZone: 'dhaka' | 'outside' =
      rawZone === 'OUTSIDE_DHAKA' || rawZone === 'OUTSIDE' ? 'outside' : 'dhaka';
    const paymentMethod = sanitizeText(body.payment_method ?? body.paymentMethod ?? 'bKash', 24);
    const transactionId = sanitizeText(body.transaction_id ?? body.trxId ?? '', 64).toUpperCase();

    if (customerName.length < 2) {
      return res.status(400).json({ error: 'Please enter a valid customer name.' });
    }
    if (!isValidBdPhone(phone)) {
      return res.status(400).json({ error: 'Please enter a valid Bangladeshi mobile number (01XXXXXXXXX).' });
    }
    if (address.length < 5) {
      return res.status(400).json({ error: 'Please provide a complete delivery address.' });
    }
    if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod as (typeof ALLOWED_PAYMENT_METHODS)[number])) {
      return res.status(400).json({ error: 'Unsupported payment method.' });
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > 30) {
      return res.status(400).json({ error: 'Order must include between 1 and 30 items.' });
    }

    const normalizedItems: LocalOrderItem[] = [];
    let subtotal = 0;

    for (const item of rawItems) {
      const productId = sanitizeText(item.productId ?? item.id, 80);
      const quantity = Math.floor(Number(item.quantity));
      if (!productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 20) {
        return res.status(400).json({ error: 'Invalid cart item or quantity.' });
      }
      const product = localProducts.find((p) => p.id === productId && p.is_active);
      if (!product) {
        return res.status(404).json({ error: `Product "${productId}" is no longer available.` });
      }
      if (product.stock < quantity) {
        return res.status(409).json({
          error: `"${product.title}" only has ${product.stock} left in stock.`,
        });
      }
      const unitPrice =
        product.discount_price && product.discount_price > 0 && product.discount_price < product.price
          ? product.discount_price
          : product.price;
      subtotal += unitPrice * quantity;
      normalizedItems.push({
        productId: product.id,
        title: product.title,
        size: sanitizeText(item.selectedSize ?? item.size ?? 'L', 16),
        color: sanitizeText(item.selectedColor ?? item.color ?? 'Default', 32),
        quantity,
        price: unitPrice,
        image: product.images[0] || '',
      });
    }

    // Optional coupon validation
    const rawCoupon = sanitizeText(body.coupon_code || '', 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    let discountAmount = 0;
    let appliedCouponCode = '';
    if (rawCoupon.length >= 2) {
      const coupon = localCoupons.find((c) => c.code.toUpperCase() === rawCoupon && c.is_active);
      if (coupon) {
        const notExpired = !coupon.expiry_date || new Date(coupon.expiry_date).getTime() >= Date.now();
        const underLimit = coupon.usage_limit === null || coupon.usage_count < coupon.usage_limit;
        const meetsMin = subtotal >= coupon.min_purchase;
        if (notExpired && underLimit && meetsMin) {
          const calc =
            coupon.discount_type === 'PERCENTAGE'
              ? Math.round((subtotal * coupon.discount_value) / 100)
              : coupon.discount_value;
          discountAmount = Math.min(subtotal, Math.max(0, calc));
          appliedCouponCode = coupon.code;
          coupon.usage_count += 1;
        }
      }
    }

    const qualifiesFree =
      localSettings.free_delivery_threshold > 0 && subtotal >= localSettings.free_delivery_threshold;
    const deliveryCharge = qualifiesFree
      ? 0
      : deliveryZone === 'dhaka'
        ? localSettings.inside_dhaka_charge
        : localSettings.outside_dhaka_charge;
    const totalAmount = Math.max(0, subtotal - discountAmount + deliveryCharge);
    const advancePaid =
      paymentMethod === 'COD'
        ? Math.min(150, totalAmount)
        : Math.max(0, Math.min(totalAmount, Number(body.advance_paid ?? Math.ceil(totalAmount * 0.5)) || 0));

    // Decrement stock
    for (const item of normalizedItems) {
      const product = localProducts.find((p) => p.id === item.productId);
      if (product) {
        product.stock = Math.max(0, product.stock - item.quantity);
      }
    }

    // Optional verified customer UID
    let verifiedUid: string | null = null;
    const authHeader = req.headers.authorization || '';
    const tokenMatch = authHeader.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/);
    if (tokenMatch && DEFAULT_PROJECT_ID) {
      try {
        const verified = await verifyFirebaseIdToken(tokenMatch[1], DEFAULT_PROJECT_ID);
        verifiedUid = verified.uid;
      } catch {
        verifiedUid = null;
      }
    }

    const nowIso = new Date().toISOString();
    const orderCode = `STX-${orderCounter++}`;
    const newOrder: LocalOrder = {
      id: `ord_${uuidv4().replace(/-/g, '').slice(0, 16)}`,
      order_code: orderCode,
      customer_name: customerName,
      phone,
      address,
      delivery_zone: deliveryZone,
      items: normalizedItems,
      subtotal,
      discount_amount: discountAmount,
      coupon_code: appliedCouponCode,
      delivery_charge: deliveryCharge,
      total_amount: totalAmount,
      advance_paid: advancePaid,
      payment_method: paymentMethod,
      transaction_id: transactionId,
      status: 'Pending',
      status_history: [
        {
          status: 'Pending',
          timestamp: nowIso,
          note:
            paymentMethod === 'COD'
              ? `Order received (Cash on Delivery)${appliedCouponCode ? ` · Promo ${appliedCouponCode}` : ''}.`
              : `Order received (${paymentMethod}${transactionId ? ` TrxID: ${transactionId}` : ''})${appliedCouponCode ? ` · Promo ${appliedCouponCode}` : ''}.`,
        },
      ],
      user_uid: verifiedUid,
      created_at: nowIso,
    };

    localOrders.unshift(newOrder);
    // Remove matching abandoned checkout lead once converted
    const leadIdx = localIncompleteLeads.findIndex((l) => l.phone === phone);
    if (leadIdx !== -1) localIncompleteLeads.splice(leadIdx, 1);

    return res.status(201).json({
      order: newOrder,
      order_code: orderCode,
    });
  });

  // GET /api/orders/track?code=STX-1001&phone=01XXXXXXXXX
  app.get('/api/orders/track', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const code = sanitizeText(req.query.code || '', 32).replace(/^#/, '').toUpperCase();
    const phone = normalizeBdPhone(String(req.query.phone || ''));

    if (!code) {
      return res.status(400).json({ error: 'Order code is required (e.g., STX-1001).' });
    }
    if (!isValidBdPhone(phone)) {
      return res.status(400).json({ error: 'Please enter the 11-digit BD phone number used when placing this order.' });
    }

    const order = localOrders.find((o) => o.order_code.toUpperCase() === code && o.phone === phone);
    if (!order) {
      return res.status(404).json({ error: 'No matching order found for that Order ID and phone number.' });
    }

    return res.json({ order });
  });

  // =========================================================================
  // PROTECTED ADMIN ENDPOINTS (Bearer Firebase ID Token Required)
  // =========================================================================

  // GET /api/admin/products
  app.get('/api/admin/products', requireLocalAdmin, (_req, res) => {
    return res.json({
      products: localProducts,
      total: localProducts.length,
    });
  });

  // POST /api/admin/products
  app.post('/api/admin/products', requireLocalAdmin, (req, res) => {
    const body = req.body || {};
    const title = sanitizeText(body.title, 140);
    const category = sanitizeText(body.category || 'Hoodies', 40);
    const price = Math.round(Number(body.price));
    const discountPrice =
      body.discount_price !== null && body.discount_price !== undefined && body.discount_price !== ''
        ? Math.round(Number(body.discount_price))
        : null;
    const stock = Math.max(0, Math.floor(Number(body.stock ?? 0)));
    const description = sanitizeText(body.description || '', 2000);
    const sizes = Array.isArray(body.sizes) && body.sizes.length > 0
      ? body.sizes.map((s: unknown) => sanitizeText(s, 16)).filter(Boolean)
      : ['M', 'L', 'XL'];
    const images = Array.isArray(body.images)
      ? body.images.map((u: unknown) => String(u || '').trim()).filter(isSafeHttpUrl)
      : [];

    if (title.length < 2) {
      return res.status(400).json({ error: 'Product title must be at least 2 characters.' });
    }
    if (!ALLOWED_PRODUCT_CATEGORIES.includes(category as (typeof ALLOWED_PRODUCT_CATEGORIES)[number])) {
      return res.status(400).json({ error: `Category must be one of: ${ALLOWED_PRODUCT_CATEGORIES.join(', ')}` });
    }
    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: 'Price must be a positive number.' });
    }
    if (images.length === 0) {
      return res.status(400).json({ error: 'At least one valid product image URL is required.' });
    }

    const created: LocalProduct = {
      id: `prod_${uuidv4().replace(/-/g, '').slice(0, 12)}`,
      title,
      slug: `${slugify(title)}-${Date.now().toString(36).slice(-4)}`,
      category,
      price,
      discount_price: discountPrice && discountPrice > 0 && discountPrice < price ? discountPrice : null,
      sizes,
      stock,
      images,
      description,
      is_featured: Boolean(body.is_featured),
      is_active: body.is_active !== false,
      created_at: new Date().toISOString(),
    };

    localProducts.unshift(created);
    return res.status(201).json({ product: created });
  });

  // PUT /api/admin/products/:id
  app.put('/api/admin/products/:id', requireLocalAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 80);
    const idx = localProducts.findIndex((p) => p.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const existing = localProducts[idx];
    const body = req.body || {};
    const price = body.price !== undefined ? Math.round(Number(body.price)) : existing.price;
    const discountPrice =
      body.discount_price !== undefined
        ? body.discount_price === null || body.discount_price === ''
          ? null
          : Math.round(Number(body.discount_price))
        : existing.discount_price;

    const updated: LocalProduct = {
      ...existing,
      title: body.title !== undefined ? sanitizeText(body.title, 140) : existing.title,
      category:
        body.category !== undefined &&
        ALLOWED_PRODUCT_CATEGORIES.includes(body.category as (typeof ALLOWED_PRODUCT_CATEGORIES)[number])
          ? body.category
          : existing.category,
      price: Number.isFinite(price) && price > 0 ? price : existing.price,
      discount_price: discountPrice && discountPrice > 0 && discountPrice < price ? discountPrice : null,
      stock: body.stock !== undefined ? Math.max(0, Math.floor(Number(body.stock))) : existing.stock,
      sizes: Array.isArray(body.sizes) && body.sizes.length > 0
        ? body.sizes.map((s: unknown) => sanitizeText(s, 16)).filter(Boolean)
        : existing.sizes,
      images: Array.isArray(body.images)
        ? body.images.map((u: unknown) => String(u || '').trim()).filter(isSafeHttpUrl)
        : existing.images,
      description: body.description !== undefined ? sanitizeText(body.description, 2000) : existing.description,
      is_featured: body.is_featured !== undefined ? Boolean(body.is_featured) : existing.is_featured,
      is_active: body.is_active !== undefined ? Boolean(body.is_active) : existing.is_active,
    };

    localProducts[idx] = updated;
    return res.json({ product: updated });
  });

  // DELETE /api/admin/products/:id
  app.delete('/api/admin/products/:id', requireLocalAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 80);
    const idx = localProducts.findIndex((p) => p.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    localProducts.splice(idx, 1);
    return res.json({ deleted: true, id });
  });

  // GET /api/admin/orders
  app.get('/api/admin/orders', requireLocalAdmin, (req, res) => {
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit || '25'), 10) || 25));
    const statusFilter = sanitizeText(req.query.status || '', 32);
    const search = sanitizeText(req.query.q || '', 80).toLowerCase();

    let filtered = [...localOrders];
    if (statusFilter && statusFilter !== 'ALL') {
      filtered = filtered.filter((o) => o.status.toLowerCase() === statusFilter.toLowerCase());
    }
    if (search) {
      filtered = filtered.filter(
        (o) =>
          o.order_code.toLowerCase().includes(search) ||
          o.customer_name.toLowerCase().includes(search) ||
          o.phone.includes(search) ||
          o.transaction_id.toLowerCase().includes(search)
      );
    }

    const total = filtered.length;
    const offset = (page - 1) * limit;
    return res.json({
      orders: filtered.slice(offset, offset + limit),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        hasMore: offset + limit < total,
      },
    });
  });

  // PATCH /api/admin/orders/:id
  app.patch('/api/admin/orders/:id', requireLocalAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 80);
    const order = localOrders.find((o) => o.id === id || o.order_code === id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }

    const status = sanitizeText(req.body?.status, 32);
    const note = sanitizeText(req.body?.note || '', 240);
    if (!ALLOWED_ORDER_STATUSES.includes(status as (typeof ALLOWED_ORDER_STATUSES)[number])) {
      return res.status(400).json({ error: `Status must be one of: ${ALLOWED_ORDER_STATUSES.join(', ')}` });
    }

    order.status = status;
    order.status_history = [
      ...order.status_history,
      {
        status,
        timestamp: new Date().toISOString(),
        note: note || `Order status updated to ${status}.`,
      },
    ];

    return res.json({ order });
  });

  // POST /api/admin/upload (local mirror returns compressed data URL; production writes to Cloudflare R2)
  app.post('/api/admin/upload', requireLocalAdmin, imageUpload.single('file'), (req, res) => {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'No image file provided.' });
    }
    const magic = detectImageMagic(req.file.buffer);
    if (!magic) {
      return res.status(415).json({ error: 'Unsupported image format. Only WebP, PNG, JPEG, and AVIF are allowed.' });
    }
    const key = `products/${new Date().toISOString().slice(0, 7)}/${uuidv4()}.${magic.ext}`;
    const dataUrl = `data:${magic.mime};base64,${req.file.buffer.toString('base64')}`;
    return res.status(201).json({
      key,
      url: dataUrl,
      size: req.file.size,
      contentType: magic.mime,
    });
  });

  // PUT /api/admin/settings
  app.put('/api/admin/settings', requireLocalAdmin, (req, res) => {
    const body = req.body || {};
    const insideDhaka = Math.max(0, Math.min(5000, Math.round(Number(body.inside_dhaka_charge ?? localSettings.inside_dhaka_charge))));
    const outsideDhaka = Math.max(0, Math.min(5000, Math.round(Number(body.outside_dhaka_charge ?? localSettings.outside_dhaka_charge))));
    const freeThreshold = Math.max(0, Math.min(500000, Math.round(Number(body.free_delivery_threshold ?? localSettings.free_delivery_threshold))));
    const pixelRaw = sanitizeText(body.facebook_pixel_id ?? localSettings.facebook_pixel_id, 32).replace(/\D/g, '');

    const incomingTemplates = Array.isArray(body.whatsapp_templates)
      ? body.whatsapp_templates
          .slice(0, 25)
          .filter((t: unknown) => t && typeof t === 'object')
          .map((t: Record<string, unknown>, idx: number) => ({
            id: sanitizeText(t.id || `tpl-${idx + 1}`, 48) || `tpl-${idx + 1}`,
            title: sanitizeText(t.title || '', 60),
            category: sanitizeText(t.category || 'ORDER', 16).toUpperCase(),
            message: sanitizeText(t.message || '', 800),
          }))
          .filter((t: { title: string; message: string }) => t.title && t.message)
      : localSettings.whatsapp_templates;

    const ogImageRaw = sanitizeText(body.og_image_url ?? localSettings.og_image_url, 500);
    if (
      ogImageRaw &&
      !(ogImageRaw.startsWith('/') && !ogImageRaw.startsWith('//')) &&
      !isSafeHttpUrl(ogImageRaw)
    ) {
      return res.status(400).json({
        error: 'OpenGraph Image URL must be a valid https://, http://, or root-relative (/...) URL.',
      });
    }

    localSettings = {
      id: 1,
      announcement_enabled:
        body.announcement_enabled !== undefined
          ? Boolean(body.announcement_enabled)
          : localSettings.announcement_enabled,
      announcement_text:
        body.announcement_text !== undefined
          ? sanitizeText(body.announcement_text, 240)
          : localSettings.announcement_text,
      inside_dhaka_charge: insideDhaka,
      outside_dhaka_charge: outsideDhaka,
      free_delivery_threshold: freeThreshold,
      bkash_number: sanitizeText(body.bkash_number ?? localSettings.bkash_number, 24),
      nagad_number: sanitizeText(body.nagad_number ?? localSettings.nagad_number, 24),
      rocket_number: sanitizeText(body.rocket_number ?? localSettings.rocket_number, 24),
      whatsapp_number: sanitizeText(body.whatsapp_number ?? localSettings.whatsapp_number, 24).replace(/\D/g, ''),
      facebook_pixel_id: pixelRaw,
      seo_description:
        body.seo_description !== undefined
          ? sanitizeText(body.seo_description, 320)
          : localSettings.seo_description,
      og_image_url:
        body.og_image_url !== undefined ? ogImageRaw : localSettings.og_image_url,
      seo_keywords:
        body.seo_keywords !== undefined
          ? sanitizeText(body.seo_keywords, 320)
          : localSettings.seo_keywords,
      whatsapp_templates: incomingTemplates,
      updated_at: new Date().toISOString(),
    };

    return res.json({ settings: localSettings });
  });

  // =========================================================================
  // COUPONS / PROMO CODES (Public validate + Protected Admin CRUD)
  // =========================================================================

  app.post('/api/coupons/validate', (req, res) => {
    const code = sanitizeText(req.body?.code || '', 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const subtotal = Math.max(0, Math.round(Number(req.body?.subtotal || 0)));
    if (code.length < 2) {
      return res.status(400).json({ error: 'Enter a valid promo code.' });
    }
    const found = localCoupons.find((c) => c.code.toUpperCase() === code);
    if (!found || !found.is_active) {
      return res.status(404).json({ error: `Promo code "${code}" is invalid or inactive.` });
    }
    if (found.expiry_date && new Date(found.expiry_date).getTime() < Date.now()) {
      return res.status(400).json({ error: `Promo code "${found.code}" has expired.` });
    }
    if (found.usage_limit !== null && found.usage_count >= found.usage_limit) {
      return res.status(400).json({ error: `Promo code "${found.code}" has reached its redemption limit.` });
    }
    if (found.min_purchase > 0 && subtotal < found.min_purchase) {
      return res.status(400).json({
        error: `Minimum order of ৳${found.min_purchase.toLocaleString()} required for "${found.code}".`,
      });
    }
    const rawDiscount =
      found.discount_type === 'PERCENTAGE'
        ? Math.round((subtotal * found.discount_value) / 100)
        : found.discount_value;
    return res.json({
      coupon: found,
      discount_amount: Math.min(subtotal, Math.max(0, rawDiscount)),
    });
  });

  app.get('/api/admin/coupons', requireLocalAdmin, (_req, res) => {
    return res.json({ coupons: localCoupons });
  });

  app.post('/api/admin/coupons', requireLocalAdmin, (req, res) => {
    const body = req.body || {};
    const code = sanitizeText(body.code || '', 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const discountType =
      String(body.discount_type || 'percentage').toLowerCase() === 'fixed' ? 'FIXED' : 'PERCENTAGE';
    const discountValue = Math.round(Number(body.discount_value));
    const minPurchase = Math.max(0, Math.round(Number(body.min_order_amount ?? body.min_purchase ?? 0)));
    const usageLimit =
      body.usage_limit === null || body.usage_limit === undefined || body.usage_limit === ''
        ? null
        : Math.max(1, Math.round(Number(body.usage_limit)));
    const expiryDate = body.expiry_date ? sanitizeText(body.expiry_date, 32) : null;

    if (code.length < 3) {
      return res.status(400).json({ error: 'Coupon code must be at least 3 characters.' });
    }
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      return res.status(400).json({ error: 'Discount value must be greater than 0.' });
    }
    if (discountType === 'PERCENTAGE' && discountValue > 90) {
      return res.status(400).json({ error: 'Percentage discount cannot exceed 90%.' });
    }
    if (localCoupons.some((c) => c.code.toUpperCase() === code)) {
      return res.status(409).json({ error: `Coupon code "${code}" already exists.` });
    }

    const created: LocalCoupon = {
      id: `cpn-${uuidv4().slice(0, 8)}`,
      code,
      discount_type: discountType,
      discount_value: discountValue,
      min_purchase: minPurchase,
      usage_limit: usageLimit,
      usage_count: 0,
      expiry_date: expiryDate,
      is_active: body.is_active !== false,
      created_at: new Date().toISOString(),
    };
    localCoupons.unshift(created);
    return res.status(201).json({
      coupon: {
        ...created,
        discount_type: created.discount_type.toLowerCase(),
        min_order_amount: created.min_purchase,
      },
    });
  });

  app.patch('/api/admin/coupons/:id', requireLocalAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 64);
    const coupon = localCoupons.find((c) => c.id === id);
    if (!coupon) return res.status(404).json({ error: 'Coupon not found.' });
    const body = req.body || {};
    if (body.is_active !== undefined) coupon.is_active = Boolean(body.is_active);
    if (body.discount_value !== undefined) coupon.discount_value = Math.max(1, Math.round(Number(body.discount_value)));
    if (body.min_order_amount !== undefined || body.min_purchase !== undefined) {
      coupon.min_purchase = Math.max(0, Math.round(Number(body.min_order_amount ?? body.min_purchase)));
    }
    if (body.usage_limit !== undefined) {
      coupon.usage_limit = body.usage_limit === null || body.usage_limit === '' ? null : Math.max(1, Math.round(Number(body.usage_limit)));
    }
    if (body.expiry_date !== undefined) {
      coupon.expiry_date = body.expiry_date ? sanitizeText(body.expiry_date, 32) : null;
    }
    return res.json({
      coupon: {
        ...coupon,
        discount_type: coupon.discount_type.toLowerCase(),
        min_order_amount: coupon.min_purchase,
      },
    });
  });

  app.delete('/api/admin/coupons/:id', requireLocalAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 64);
    const idx = localCoupons.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Coupon not found.' });
    localCoupons.splice(idx, 1);
    return res.json({ deleted: true, id });
  });

  // =========================================================================
  // VERIFIED CUSTOMER REVIEWS (Public GET/POST + Protected Admin Moderation)
  // =========================================================================

  app.get('/api/reviews', (req, res) => {
    const productId = sanitizeText(req.query.productId || '', 128);
    const list = localReviews.filter(
      (r) => r.status === 'APPROVED' && (!productId || r.product_id === productId)
    );
    return res.json({ reviews: list });
  });

  app.post('/api/reviews', (req, res) => {
    const body = req.body || {};
    const productId = sanitizeText(body.product_id || '', 128);
    const authorName = sanitizeText(body.customer_name || body.author_name || '', 80);
    const rating = Number(body.rating);
    const comment = sanitizeText(body.comment || '', 1000);
    const cleanPhone = body.phone ? normalizeBdPhone(String(body.phone)) : '';

    if (!productId) return res.status(400).json({ error: 'Product ID is required.' });
    if (authorName.length < 2) return res.status(400).json({ error: 'Please enter your name (min 2 characters).' });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    }
    if (comment.length < 5) return res.status(400).json({ error: 'Please write at least 5 characters of feedback.' });

    const verifiedPurchase = Boolean(
      cleanPhone && isValidBdPhone(cleanPhone) && localOrders.some((o) => o.phone === cleanPhone)
    );

    const created: LocalReview = {
      id: `rev-${uuidv4().slice(0, 8)}`,
      product_id: productId,
      author_name: authorName,
      rating,
      comment,
      verified_purchase: verifiedPurchase,
      status: 'PENDING',
      admin_reply: '',
      created_at: new Date().toISOString(),
    };
    localReviews.unshift(created);
    return res.status(201).json({
      review: { ...created, customer_name: created.author_name, is_approved: false },
    });
  });

  app.get('/api/admin/reviews', requireLocalAdmin, (req, res) => {
    const statusFilter = sanitizeText(req.query.status || '', 16).toUpperCase();
    const list = statusFilter && ['PENDING', 'APPROVED', 'REJECTED'].includes(statusFilter)
      ? localReviews.filter((r) => r.status === statusFilter)
      : [...localReviews].sort((a, b) => (a.status === 'PENDING' ? -1 : b.status === 'PENDING' ? 1 : 0));
    return res.json({
      reviews: list.map((r) => ({
        ...r,
        customer_name: r.author_name,
        is_approved: r.status === 'APPROVED',
      })),
    });
  });

  app.patch('/api/admin/reviews/:id', requireLocalAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 64);
    const review = localReviews.find((r) => r.id === id);
    if (!review) return res.status(404).json({ error: 'Review not found.' });
    const body = req.body || {};
    if (body.is_approved !== undefined) {
      review.status = body.is_approved ? 'APPROVED' : 'PENDING';
    } else {
      const nextStatus = sanitizeText(body.status || review.status, 16).toUpperCase();
      if (nextStatus === 'APPROVED' || nextStatus === 'PENDING' || nextStatus === 'REJECTED') {
        review.status = nextStatus;
      }
    }
    if (body.admin_reply !== undefined) {
      review.admin_reply = sanitizeText(body.admin_reply, 600);
    }
    return res.json({ review });
  });

  app.delete('/api/admin/reviews/:id', requireLocalAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 64);
    const idx = localReviews.findIndex((r) => r.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Review not found.' });
    localReviews.splice(idx, 1);
    return res.json({ deleted: true, id });
  });

  // =========================================================================
  // ABANDONED CHECKOUT LEADS (Public POST + Protected Admin GET/DELETE)
  // =========================================================================

  app.post('/api/orders/incomplete', (req, res) => {
    const body = req.body || {};
    const phone = normalizeBdPhone(String(body.phone || ''));
    if (!isValidBdPhone(phone)) {
      return res.status(400).json({ error: 'Valid 11-digit BD phone number (01XXXXXXXXX) required.' });
    }
    const customerName = sanitizeText(body.customer_name || '', 120);
    const address = sanitizeText(body.address || '', 500);
    const totalAmount = Math.max(0, Math.round(Number(body.total_amount || 0)));
    const rawItems = Array.isArray(body.cart_items) ? body.cart_items.slice(0, 30) : [];
    const cartItems = rawItems.map((it: Record<string, unknown>) => ({
      productId: sanitizeText(it.productId || '', 64),
      name: sanitizeText(it.name || 'Streetwear Item', 140),
      size: sanitizeText(it.size || 'L', 16),
      color: sanitizeText(it.color || '', 32),
      quantity: Math.max(1, Math.min(50, Math.round(Number(it.quantity || 1)))),
      price: Math.max(0, Math.round(Number(it.price || 0))),
    }));

    const updatedAt = new Date().toISOString();
    const existing = localIncompleteLeads.find((l) => l.phone === phone);
    if (existing) {
      existing.customer_name = customerName;
      existing.address = address;
      existing.cart_items = cartItems;
      existing.total_amount = totalAmount;
      existing.updated_at = updatedAt;
    } else {
      localIncompleteLeads.unshift({
        id: `lead-${uuidv4().slice(0, 8)}`,
        customer_name: customerName,
        phone,
        address,
        cart_items: cartItems,
        total_amount: totalAmount,
        updated_at: updatedAt,
      });
    }

    return res.json({ saved: true, phone, updated_at: updatedAt });
  });

  app.get('/api/admin/incomplete', requireLocalAdmin, (_req, res) => {
    const sorted = [...localIncompleteLeads].sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    );
    return res.json({ leads: sorted });
  });

  app.delete('/api/admin/incomplete/:id', requireLocalAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 64);
    const idx = localIncompleteLeads.findIndex((l) => l.id === id || l.phone === id);
    if (idx === -1) return res.status(404).json({ error: 'Incomplete lead not found.' });
    localIncompleteLeads.splice(idx, 1);
    return res.json({ deleted: true, id });
  });
}
