// functions/api/admin/reviews.ts
// Protected Admin Reviews Moderation List: GET /api/admin/reviews

import {
  PagesFunction,
  ReviewRow,
  errorResponse,
  formatReviewRow,
  jsonResponse,
  sanitizeText,
} from '../../types';
import { requireAdmin } from '../../utils/auth';

export const onRequestGet: PagesFunction = async ({ request, env }) => {
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);

  try {
    const url = new URL(request.url);
    const statusFilter = sanitizeText(url.searchParams.get('status') || '', 16).toUpperCase();

    const stmt =
      statusFilter === 'PENDING' || statusFilter === 'APPROVED'
        ? env.DB.prepare(
            `SELECT id, product_id, customer_name, rating, comment, is_approved, verified_purchase, admin_reply, created_at
             FROM reviews
             WHERE is_approved = ?
             ORDER BY created_at DESC
             LIMIT 200`
          ).bind(statusFilter === 'APPROVED' ? 1 : 0)
        : env.DB.prepare(
            `SELECT id, product_id, customer_name, rating, comment, is_approved, verified_purchase, admin_reply, created_at
             FROM reviews
             ORDER BY is_approved ASC, created_at DESC
             LIMIT 200`
          );

    const res = await stmt.all<ReviewRow>();
    return jsonResponse(
      { reviews: (res.results || []).map(formatReviewRow) },
      200,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('GET /api/admin/reviews error:', err);
    return errorResponse('Failed to load reviews.', 500);
  }
};
