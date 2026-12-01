// functions/api/coupons/validate.ts
// Public Promo Code Validation Endpoint: POST /api/coupons/validate

import {
  PagesFunction,
  CouponRow,
  errorResponse,
  formatCouponRow,
  jsonResponse,
  sanitizeText,
} from '../../types';

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  if (!env?.DB) {
    return errorResponse('D1 database binding is unavailable in this environment.', 503);
  }
  try {
    let body: { code?: string; subtotal?: number };
    try {
      body = (await request.json()) as { code?: string; subtotal?: number };
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const code = sanitizeText(body.code || '', 32).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const subtotal = Math.max(0, Math.round(Number(body.subtotal || 0)));

    if (code.length < 2) {
      return errorResponse('Enter a valid promo code.', 400);
    }

    const row = await env.DB.prepare(
      `SELECT id, code, discount_type, discount_value, min_order_amount, usage_limit,
              usage_count, expiry_date, is_active, created_at
       FROM coupons
       WHERE UPPER(code) = ?
       LIMIT 1`
    )
      .bind(code)
      .first<CouponRow>();

    if (!row || !row.is_active) {
      return errorResponse(`Promo code "${code}" is invalid or inactive.`, 404);
    }

    if (row.expiry_date) {
      const exp = new Date(row.expiry_date);
      if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
        return errorResponse(`Promo code "${row.code}" has expired.`, 400);
      }
    }

    if (row.usage_limit !== null && Number(row.usage_count) >= Number(row.usage_limit)) {
      return errorResponse(`Promo code "${row.code}" has reached its redemption limit.`, 400);
    }

    if (Number(row.min_order_amount) > 0 && subtotal < Number(row.min_order_amount)) {
      return errorResponse(
        `Minimum order of ৳${Number(row.min_order_amount).toLocaleString()} required for "${row.code}".`,
        400
      );
    }

    const isPercentage = String(row.discount_type || '').toLowerCase() === 'percentage';
    const rawDiscount = isPercentage
      ? Math.round((subtotal * Number(row.discount_value)) / 100)
      : Number(row.discount_value);
    const discountAmount = Math.min(subtotal, Math.max(0, rawDiscount));

    return jsonResponse(
      {
        coupon: formatCouponRow(row),
        discount_amount: discountAmount,
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('POST /api/coupons/validate error:', err);
    return errorResponse('Unable to verify promo code right now.', 500);
  }
};
