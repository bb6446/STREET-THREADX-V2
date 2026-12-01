// functions/api/admin/orders/[id].ts
// Protected Admin Endpoint: PATCH /api/admin/orders/[id]
// Updates order status (Pending -> Payment Verified -> Processing -> Shipped -> Delivered / Cancelled)
// and appends an immutable timestamped status_history entry.

import {
  PagesFunction,
  OrderRow,
  ALLOWED_ORDER_STATUSES,
  errorResponse,
  formatOrderRow,
  jsonResponse,
  safeJsonParse,
  sanitizeText,
} from '../../../types';
import { verifyAdminRequest } from '../../../utils/auth';

const STATUS_ALIASES: Record<string, (typeof ALLOWED_ORDER_STATUSES)[number]> = {
  PENDING: 'Pending',
  'PAYMENT VERIFIED': 'Payment Verified',
  PAYMENT_VERIFIED: 'Payment Verified',
  PROCESSING: 'Processing',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const onRequestPatch: PagesFunction<{ id: string }> = async ({ request, env, params }) => {
  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.ok) return authCheck.response;
  if (!env?.DB) return errorResponse('D1 database binding (DB) is not configured yet.', 503);

  const orderIdOrCode = sanitizeText(params.id, 128);
  if (!orderIdOrCode || !/^[a-zA-Z0-9_-]+$/.test(orderIdOrCode)) {
    return errorResponse('Invalid order ID.', 400);
  }

  try {
    let body: { status?: string; note?: string };
    try {
      body = (await request.json()) as { status?: string; note?: string };
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const rawStatus = sanitizeText(body.status || '', 40);
    const canonicalStatus =
      (ALLOWED_ORDER_STATUSES as readonly string[]).includes(rawStatus)
        ? (rawStatus as (typeof ALLOWED_ORDER_STATUSES)[number])
        : STATUS_ALIASES[rawStatus.toUpperCase()];

    if (!canonicalStatus) {
      return errorResponse(
        `Invalid status. Allowed values: ${ALLOWED_ORDER_STATUSES.join(', ')}.`,
        400
      );
    }

    const existing = await env.DB.prepare(
      'SELECT * FROM orders WHERE id = ? OR UPPER(order_code) = UPPER(?) LIMIT 1'
    )
      .bind(orderIdOrCode, orderIdOrCode)
      .first<OrderRow>();

    if (!existing) {
      return errorResponse('Order not found.', 404);
    }

    const history = safeJsonParse<Array<{ status: string; timestamp: string; note?: string }>>(
      existing.status_history,
      []
    );
    const timestamp = new Date().toISOString();
    const note =
      sanitizeText(body.note || '', 240) || `Status updated to ${canonicalStatus} by Admin`;

    const updatedHistory = [{ status: canonicalStatus, timestamp, note }, ...history].slice(0, 30);

    await env.DB.prepare(
      'UPDATE orders SET status = ?, status_history = ? WHERE id = ?'
    )
      .bind(canonicalStatus, JSON.stringify(updatedHistory), existing.id)
      .run();

    const updated = await env.DB.prepare('SELECT * FROM orders WHERE id = ?')
      .bind(existing.id)
      .first<OrderRow>();

    return jsonResponse(
      { order: updated ? formatOrderRow(updated) : null },
      200,
      { 'Cache-Control': 'no-store, private' }
    );
  } catch (err) {
    console.error('PATCH /api/admin/orders/[id] error:', err);
    return errorResponse('Failed to update order status.', 500);
  }
};
