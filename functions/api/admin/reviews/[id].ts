// functions/api/admin/reviews/[id].ts
// Protected Admin Review Approval & Deletion: PATCH & DELETE /api/admin/reviews/:id

import {
  PagesFunction,
  ReviewRow,
  errorResponse,
  formatReviewRow,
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
    const existing = await env.DB.prepare('SELECT * FROM reviews WHERE id = ? LIMIT 1')
      .bind(id)
      .first<ReviewRow>();
    if (!existing) {
      return errorResponse('Review not found.', 404);
    }

    let body: { is_approved?: boolean | number; status?: string; admin_reply?: string };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    let nextApproved = existing.is_approved ? 1 : 0;
    if (body.is_approved !== undefined) {
      nextApproved = body.is_approved ? 1 : 0;
    } else if (body.status !== undefined) {
      nextApproved = sanitizeText(body.status, 16).toUpperCase() === 'APPROVED' ? 1 : 0;
    }

    const nextReply =
      body.admin_reply !== undefined ? sanitizeText(body.admin_reply, 600) : existing.admin_reply;

    await env.DB.prepare('UPDATE reviews SET is_approved = ?, admin_reply = ? WHERE id = ?')
      .bind(nextApproved, nextReply, id)
      .run();

    const updated = await env.DB.prepare('SELECT * FROM reviews WHERE id = ? LIMIT 1')
      .bind(id)
      .first<ReviewRow>();

    return jsonResponse(
      { review: updated ? formatReviewRow(updated) : formatReviewRow(existing) },
      200,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('PATCH /api/admin/reviews/:id error:', err);
    return errorResponse('Failed to update review.', 500);
  }
};

export const onRequestDelete: PagesFunction<{ id: string }> = async ({ request, env, params }) => {
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);

  try {
    const id = sanitizeText(params.id, 64);
    const res = await env.DB.prepare('DELETE FROM reviews WHERE id = ?').bind(id).run();
    if ((res.meta?.changes ?? 0) === 0) {
      return errorResponse('Review not found.', 404);
    }
    return jsonResponse({ deleted: true, id }, 200, { 'Cache-Control': 'no-store' });
  } catch (err) {
    console.error('DELETE /api/admin/reviews/:id error:', err);
    return errorResponse('Failed to delete review.', 500);
  }
};
