// functions/api/admin/coupons.ts
// Protected Admin Coupon Management: GET & POST /api/admin/coupons

import {
  PagesFunction,
  CouponRow,
  errorResponse,
  formatCouponRow,
  jsonResponse,
  sanitizeText,
} from '../../types';
import { requireAdmin } from '../../utils/auth';

export const onRequestGet: PagesFunction = async ({ request, env }) => {
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);

  try {
    const res = await env.DB.prepare(
      `SELECT id, code, discount_type, discount_value, min_order_amount, usage_limit,
              usage_count, expiry_date, is_active, created_at
       FROM coupons
       ORDER BY created_at DESC`
    ).all<CouponRow>();

    return jsonResponse(
      { coupons: (res.results || []).map(formatCouponRow) },
      200,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('GET /api/admin/coupons error:', err);
    return errorResponse('Failed to load coupons.', 500);
  }
};

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);

  try {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const code = sanitizeText(body.code || '', 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const rawType = String(body.discount_type || 'percentage').toLowerCase();
    const discountType = rawType === 'fixed' ? 'fixed' : 'percentage';
    const discountValue = Math.round(Number(body.discount_value));
    const minOrderAmount = Math.max(
      0,
      Math.round(Number(body.min_order_amount ?? body.min_purchase ?? 0))
    );
    const rawLimit = body.usage_limit;
    const usageLimit =
      rawLimit === null || rawLimit === undefined || rawLimit === ''
        ? null
        : Math.max(1, Math.round(Number(rawLimit)));
    const expiryDate = body.expiry_date ? sanitizeText(body.expiry_date, 32) : null;
    const isActive = body.is_active === false ? 0 : 1;

    if (code.length < 3) {
      return errorResponse('Coupon code must be at least 3 letters/numbers.', 400);
    }
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      return errorResponse('Discount value must be greater than 0.', 400);
    }
    if (discountType === 'percentage' && discountValue > 90) {
      return errorResponse('Percentage discount cannot exceed 90%.', 400);
    }

    const existing = await env.DB.prepare('SELECT id FROM coupons WHERE UPPER(code) = ? LIMIT 1')
      .bind(code)
      .first();
    if (existing) {
      return errorResponse(`Coupon code "${code}" already exists.`, 409);
    }

    const id = `cpn-${crypto.randomUUID().slice(0, 8)}`;
    const createdAt = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO coupons (
        id, code, discount_type, discount_value, min_order_amount,
        usage_limit, usage_count, expiry_date, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    )
      .bind(id, code, discountType, discountValue, minOrderAmount, usageLimit, expiryDate, isActive, createdAt)
      .run();

    return jsonResponse(
      {
        coupon: {
          id,
          code,
          discount_type: discountType,
          discount_value: discountValue,
          min_order_amount: minOrderAmount,
          min_purchase: minOrderAmount,
          usage_limit: usageLimit,
          usage_count: 0,
          expiry_date: expiryDate,
          is_active: Boolean(isActive),
          created_at: createdAt,
        },
      },
      201,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('POST /api/admin/coupons error:', err);
    return errorResponse('Failed to create coupon.', 500);
  }
};
