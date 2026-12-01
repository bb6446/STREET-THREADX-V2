// functions/api/admin/incomplete.ts
// Protected Admin Abandoned Checkout Leads List: GET /api/admin/incomplete

import {
  PagesFunction,
  IncompleteOrderRow,
  errorResponse,
  formatIncompleteOrderRow,
  jsonResponse,
} from '../../types';
import { requireAdmin } from '../../utils/auth';

export const onRequestGet: PagesFunction = async ({ request, env }) => {
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);

  try {
    const res = await env.DB.prepare(
      `SELECT id, customer_name, phone, address, cart_items, total_amount, updated_at
       FROM incomplete_orders
       ORDER BY updated_at DESC
       LIMIT 100`
    ).all<IncompleteOrderRow>();

    return jsonResponse(
      { leads: (res.results || []).map(formatIncompleteOrderRow) },
      200,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('GET /api/admin/incomplete error:', err);
    return errorResponse('Failed to load incomplete leads.', 500);
  }
};
