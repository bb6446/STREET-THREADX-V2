// functions/api/admin/orders.ts
// Protected Admin Endpoint: GET /api/admin/orders
// Returns paginated, searchable, filterable orders from Cloudflare D1.

import {
  PagesFunction,
  OrderRow,
  ALLOWED_ORDER_STATUSES,
  errorResponse,
  formatOrderRow,
  jsonResponse,
  sanitizeText,
} from '../../types';
import { verifyAdminRequest } from '../../utils/auth';

export const onRequestGet: PagesFunction = async ({ request, env }) => {
  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.ok) return authCheck.response;

  try {
    const url = new URL(request.url);
    const pageRaw = Number.parseInt(url.searchParams.get('page') || '1', 10);
    const limitRaw = Number.parseInt(url.searchParams.get('limit') || '25', 10);
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
    const pageSize = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 25;
    const offset = (page - 1) * pageSize;

    const statusFilter = sanitizeText(url.searchParams.get('status') || '', 32);
    const search = sanitizeText(url.searchParams.get('q') || '', 80);

    const conditions: string[] = [];
    const bindings: unknown[] = [];

    if (
      statusFilter &&
      statusFilter !== 'ALL' &&
      (ALLOWED_ORDER_STATUSES as readonly string[]).includes(statusFilter)
    ) {
      conditions.push('status = ?');
      bindings.push(statusFilter);
    }

    if (search) {
      conditions.push(
        '(LOWER(order_code) LIKE ? OR LOWER(customer_name) LIKE ? OR phone LIKE ? OR LOWER(transaction_id) LIKE ? OR LOWER(address) LIKE ?)'
      );
      const pattern = `%${search.toLowerCase()}%`;
      bindings.push(pattern, pattern, `%${search}%`, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countStmt = env.DB.prepare(
      `SELECT COUNT(*) AS total FROM orders ${whereClause}`
    ).bind(...bindings);

    const listStmt = env.DB.prepare(
      `SELECT id, order_code, customer_name, phone, address, delivery_zone, items,
              subtotal, delivery_charge, total_amount, advance_paid,
              payment_method, transaction_id, status, status_history, user_uid, created_at
       FROM orders
       ${whereClause}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`
    ).bind(...bindings, pageSize, offset);

    const [countRes, listRes] = await env.DB.batch([countStmt, listStmt]);
    const total = Number((countRes.results?.[0] as { total?: number } | undefined)?.total || 0);
    const rows = (listRes.results || []) as unknown as OrderRow[];

    return jsonResponse(
      {
        orders: rows.map(formatOrderRow),
        pagination: {
          page,
          limit: pageSize,
          total,
          hasMore: offset + rows.length < total,
        },
      },
      200,
      { 'Cache-Control': 'no-store, private' }
    );
  } catch (err) {
    console.error('GET /api/admin/orders error:', err);
    return errorResponse('Failed to load orders.', 500);
  }
};
