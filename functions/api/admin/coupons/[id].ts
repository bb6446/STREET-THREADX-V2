// functions/api/admin/coupons/[id].ts
// Protected Admin Coupon Mutation: PATCH & DELETE /api/admin/coupons/:id

import {
  PagesFunction,
  CouponRow,
  errorResponse,
  formatCouponRow,
  jsonResponse,
  sanitizeText,
} from '../../../types';
import { requireAdmin } from '../../../utils/auth';

export const onRequestPatch: PagesFunction<{ id: string }> = async ({ request, env, params }) => {
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);

  try {
    const id = sanitizeText(params.id, 64);
    const existing = await env.DB.prepare('SELECT * FROM coupons WHERE id = ? LIMIT 1')
      .bind(id)
      .first<CouponRow>();
    if (!existing) {
      return errorResponse('Coupon not found.', 404);
    }

    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const nextActive =
      body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;
    const nextValue =
      body.discount_value !== undefined
        ? Math.max(1, Math.round(Number(body.discount_value)))
        : existing.discount_value;
    const rawMin = body.min_order_amount !== undefined ? body.min_order_amount : body.min_purchase;
    const nextMin =
      rawMin !== undefined
        ? Math.max(0, Math.round(Number(rawMin)))
        : existing.min_order_amount;
    const nextLimit =
      body.usage_limit === undefined
        ? existing.usage_limit
        : body.usage_limit === null || body.usage_limit === ''
        ? null
        : Math.max(1, Math.round(Number(body.usage_limit)));
    const nextExpiry =
      body.expiry_date === undefined
        ? existing.expiry_date
        : body.expiry_date
        ? sanitizeText(body.expiry_date, 32)
        : null;

    await env.DB.prepare(
      `UPDATE coupons
       SET is_active = ?, discount_value = ?, min_order_amount = ?, usage_limit = ?, expiry_date = ?
       WHERE id = ?`
    )
      .bind(nextActive, nextValue, nextMin, nextLimit, nextExpiry, id)
      .run();

    const updated = await env.DB.prepare('SELECT * FROM coupons WHERE id = ? LIMIT 1')
      .bind(id)
      .first<CouponRow>();

    return jsonResponse(
      { coupon: updated ? formatCouponRow(updated) : formatCouponRow(existing) },
      200,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('PATCH /api/admin/coupons/:id error:', err);
    return errorResponse('Failed to update coupon.', 500);
  }
};

export const onRequestDelete: PagesFunction<{ id: string }> = async ({ request, env, params }) => {
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);

  try {
    const id = sanitizeText(params.id, 64);
    const res = await env.DB.prepare('DELETE FROM coupons WHERE id = ?').bind(id).run();
    if ((res.meta?.changes ?? 0) === 0) {
      return errorResponse('Coupon not found.', 404);
    }
    return jsonResponse({ deleted: true, id }, 200, { 'Cache-Control': 'no-store' });
  } catch (err) {
    console.error('DELETE /api/admin/coupons/:id error:', err);
    return errorResponse('Failed to delete coupon.', 500);
  }
};
