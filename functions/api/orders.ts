// functions/api/orders.ts
// Public Fast-Track Checkout Endpoint: POST /api/orders
// Validates BD phone (01XXXXXXXXX), verifies product prices & stock against D1,
// generates unique STX-XXXX order code, inserts order, and decrements stock atomically.

import {
  PagesFunction,
  ProductRow,
  StoreSettingsRow,
  CouponRow,
  ALLOWED_PAYMENT_METHODS,
  errorResponse,
  jsonResponse,
  isValidBdPhone,
  normalizeBdPhone,
  sanitizeText,
} from '../types';
import { extractBearerToken, verifyFirebaseIdToken } from '../utils/auth';

interface IncomingOrderItem {
  productId?: string;
  id?: string;
  quantity?: number;
  selectedSize?: string;
  size?: string;
  selectedColor?: string;
  color?: string;
}

interface IncomingOrderPayload {
  customer_name?: string;
  phone?: string;
  address?: string;
  delivery_zone?: string;
  items?: IncomingOrderItem[];
  payment_method?: string;
  transaction_id?: string;
  advance_paid?: number;
  coupon_code?: string;
}

function generateCandidateOrderCode(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const num = 1000 + (bytes[0] % 9000);
  return `STX-${num}`;
}

async function allocateUniqueOrderCode(db: NonNullable<Parameters<PagesFunction>[0]['env']['DB']>): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = generateCandidateOrderCode();
    const existing = await db
      .prepare('SELECT id FROM orders WHERE order_code = ? LIMIT 1')
      .bind(candidate)
      .first();
    if (!existing) return candidate;
  }
  const suffix = Date.now().toString().slice(-4);
  return `STX-${suffix}${Math.floor(10 + Math.random() * 89)}`;
}

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  if (!env?.DB) {
    return errorResponse('D1 database binding (DB) is not configured yet.', 503);
  }
  try {
    let body: IncomingOrderPayload;
    try {
      body = (await request.json()) as IncomingOrderPayload;
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const customerName = sanitizeText(body.customer_name, 120);
    const normalizedPhone = normalizeBdPhone(body.phone || '');
    const address = sanitizeText(body.address, 500);
    const deliveryZone = body.delivery_zone === 'OUTSIDE_DHAKA' ? 'OUTSIDE_DHAKA' : 'DHAKA';
    const paymentMethod = sanitizeText(body.payment_method || 'bKash', 20);
    const transactionId = sanitizeText(body.transaction_id || '', 80).toUpperCase();

    if (customerName.length < 2) {
      return errorResponse('Customer name must be at least 2 characters.', 400);
    }
    if (!isValidBdPhone(normalizedPhone)) {
      return errorResponse('Enter a valid 11-digit Bangladesh mobile number (01XXXXXXXXX).', 400);
    }
    if (address.length < 6) {
      return errorResponse('Enter your full delivery address (House/Road, Area, District).', 400);
    }
    if (!(ALLOWED_PAYMENT_METHODS as readonly string[]).includes(paymentMethod)) {
      return errorResponse('Unsupported payment method.', 400);
    }
    if (transactionId.length < 4) {
      return errorResponse('Enter a valid payment / advance Transaction ID (TrxID).', 400);
    }

    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
      return errorResponse('Order must include between 1 and 50 items.', 400);
    }

    // Optional verified Firebase user_uid if shopper is signed in
    let verifiedUserUid: string | null = null;
    const token = extractBearerToken(request);
    const projectId = (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '').trim();
    if (token && projectId) {
      try {
        const verified = await verifyFirebaseIdToken(token, projectId);
        verifiedUserUid = verified.uid;
      } catch {
        // Guest checkout proceeds cleanly even if an expired token header was sent
      }
    }

    // Consolidate requested quantities per productId to verify stock & authoritative prices in D1
    const qtyByProductId = new Map<string, number>();
    const normalizedItems: Array<{
      productId: string;
      quantity: number;
      size: string;
      color: string;
    }> = [];

    for (const rawItem of body.items) {
      const productId = sanitizeText(rawItem.productId || rawItem.id || '', 128);
      const quantity = Number(rawItem.quantity);
      if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
        return errorResponse('Each order item requires a valid product ID and quantity (1–50).', 400);
      }
      const size = sanitizeText(rawItem.selectedSize || rawItem.size || 'M', 24);
      const color = sanitizeText(rawItem.selectedColor || rawItem.color || 'Default', 40);
      normalizedItems.push({ productId, quantity, size, color });
      qtyByProductId.set(productId, (qtyByProductId.get(productId) || 0) + quantity);
    }

    const uniqueIds = Array.from(qtyByProductId.keys());
    const placeholders = uniqueIds.map(() => '?').join(', ');

    const [productsRes, settingsRow] = await Promise.all([
      env.DB.prepare(
        `SELECT id, title, price, discount_price, stock, images, is_active
         FROM products
         WHERE id IN (${placeholders}) AND is_active = 1`
      )
        .bind(...uniqueIds)
        .all<ProductRow>(),
      env.DB.prepare('SELECT * FROM store_settings WHERE id = 1').first<StoreSettingsRow>(),
    ]);

    const productMap = new Map<string, ProductRow>();
    for (const row of productsRes.results || []) {
      productMap.set(row.id, row);
    }

    // Verify all products exist and have sufficient stock
    for (const [productId, requestedQty] of qtyByProductId.entries()) {
      const product = productMap.get(productId);
      if (!product) {
        return errorResponse(`Product "${productId}" is unavailable or inactive.`, 400);
      }
      if (Number(product.stock) < requestedQty) {
        return errorResponse(
          `Insufficient stock for "${product.title}" (only ${product.stock} remaining).`,
          409
        );
      }
    }

    // Recompute authoritative subtotal, delivery charge, and total on the server
    let subtotal = 0;
    const finalizedItems = normalizedItems.map((item) => {
      const product = productMap.get(item.productId)!;
      const unitPrice =
        product.discount_price && Number(product.discount_price) > 0
          ? Number(product.discount_price)
          : Number(product.price);
      subtotal += unitPrice * item.quantity;

      let primaryImage = '';
      try {
        const imgs = JSON.parse(product.images || '[]');
        if (Array.isArray(imgs) && imgs[0]) primaryImage = String(imgs[0]);
      } catch {
        // Ignore
      }

      return {
        productId: product.id,
        title: product.title,
        price: unitPrice,
        quantity: item.quantity,
        selectedSize: item.size,
        selectedColor: item.color,
        image: primaryImage,
      };
    });

    // Optional server-side promo code validation against D1
    const rawCouponCode = sanitizeText(body.coupon_code || '', 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    let discountAmount = 0;
    let appliedCouponCode = '';
    if (rawCouponCode.length >= 2) {
      const coupon = await env.DB.prepare(
        `SELECT id, code, discount_type, discount_value, min_order_amount, usage_limit, usage_count, expiry_date, is_active
         FROM coupons WHERE UPPER(code) = ? AND is_active = 1 LIMIT 1`
      )
        .bind(rawCouponCode)
        .first<CouponRow>();

      if (coupon) {
        const notExpired = !coupon.expiry_date || new Date(coupon.expiry_date).getTime() >= Date.now();
        const underLimit = coupon.usage_limit === null || Number(coupon.usage_count) < Number(coupon.usage_limit);
        const meetsMin = subtotal >= Number(coupon.min_order_amount || 0);
        if (notExpired && underLimit && meetsMin) {
          const isPercentage = String(coupon.discount_type || '').toLowerCase() === 'percentage';
          const calc = isPercentage
            ? Math.round((subtotal * Number(coupon.discount_value)) / 100)
            : Number(coupon.discount_value);
          discountAmount = Math.min(subtotal, Math.max(0, calc));
          appliedCouponCode = coupon.code;
        }
      }
    }

    const insideCharge = Number(settingsRow?.inside_dhaka_charge ?? 80);
    const outsideCharge = Number(settingsRow?.outside_dhaka_charge ?? 150);
    const freeThreshold = Number(settingsRow?.free_delivery_threshold ?? 2000);

    const deliveryCharge =
      freeThreshold > 0 && subtotal >= freeThreshold
        ? 0
        : deliveryZone === 'DHAKA'
        ? insideCharge
        : outsideCharge;

    const totalAmount = Math.max(0, subtotal - discountAmount + deliveryCharge);
    const expectedAdvance =
      paymentMethod === 'COD' ? Math.min(150, totalAmount) : Math.ceil(totalAmount * 0.5);
    const rawAdvance = Number(body.advance_paid);
    const advancePaid =
      Number.isFinite(rawAdvance) && rawAdvance >= 0 && rawAdvance <= totalAmount
        ? Math.round(rawAdvance)
        : expectedAdvance;

    const orderId = crypto.randomUUID();
    const orderCode = await allocateUniqueOrderCode(env.DB);
    const createdAt = new Date().toISOString();
    const initialHistory = [
      {
        status: 'Pending',
        timestamp: createdAt,
        note: `Order placed via ${paymentMethod} (TrxID: ${transactionId})${appliedCouponCode ? ` · Promo ${appliedCouponCode} (-৳${discountAmount})` : ''}. Awaiting payment verification.`,
      },
    ];

    // Atomic batch: decrement stock (guarded with stock >= qty) + optional coupon usage + insert order
    const statements = [];
    for (const [productId, requestedQty] of qtyByProductId.entries()) {
      statements.push(
        env.DB.prepare(
          'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?'
        ).bind(requestedQty, productId, requestedQty)
      );
    }

    if (appliedCouponCode) {
      statements.push(
        env.DB.prepare(
          'UPDATE coupons SET usage_count = usage_count + 1 WHERE UPPER(code) = ? AND is_active = 1'
        ).bind(appliedCouponCode)
      );
    }

    statements.push(
      env.DB.prepare(
        `INSERT INTO orders (
          id, order_code, customer_name, phone, address, delivery_zone,
          items, subtotal, discount_amount, coupon_code, delivery_charge, total_amount, advance_paid,
          payment_method, transaction_id, status, status_history, user_uid, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?)`
      ).bind(
        orderId,
        orderCode,
        customerName,
        normalizedPhone,
        address,
        deliveryZone,
        JSON.stringify(finalizedItems),
        subtotal,
        discountAmount,
        appliedCouponCode,
        deliveryCharge,
        totalAmount,
        advancePaid,
        paymentMethod,
        transactionId,
        JSON.stringify(initialHistory),
        verifiedUserUid,
        createdAt
      )
    );

    const batchResults = await env.DB.batch(statements);

    // Check every stock update changed 1 row; if a race condition occurred, roll back order
    for (let i = 0; i < qtyByProductId.size; i++) {
      const changes = batchResults[i]?.meta?.changes ?? 0;
      if (changes !== 1) {
        await env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(orderId).run();
        return errorResponse('One or more items just sold out. Please review your bag and try again.', 409);
      }
    }

    // Clear any matching abandoned checkout lead now that the order is confirmed
    try {
      await env.DB.prepare('DELETE FROM incomplete_orders WHERE phone = ?')
        .bind(normalizedPhone)
        .run();
    } catch {
      // Ignore if incomplete_orders table has not been migrated yet
    }

    return jsonResponse(
      {
        order: {
          id: orderId,
          order_code: orderCode,
          customer_name: customerName,
          phone: normalizedPhone,
          address,
          delivery_zone: deliveryZone,
          items: finalizedItems,
          subtotal,
          discount_amount: discountAmount,
          coupon_code: appliedCouponCode,
          delivery_charge: deliveryCharge,
          total_amount: totalAmount,
          advance_paid: advancePaid,
          payment_method: paymentMethod,
          transaction_id: transactionId,
          status: 'Pending',
          status_history: initialHistory,
          user_uid: verifiedUserUid,
          created_at: createdAt,
        },
      },
      201,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('POST /api/orders error:', err);
    return errorResponse('Unable to place order right now. Please try again.', 500);
  }
};
