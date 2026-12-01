// functions/api/orders/track.ts
// Public Customer Order Tracking Endpoint: GET /api/orders/track?code=STX-XXXX&phone=01XXXXXXXXX
// Requires BOTH order_code AND matching normalized BD phone number so customers
// cannot view or enumerate other shoppers' orders.

import {
  PagesFunction,
  OrderRow,
  errorResponse,
  formatOrderRow,
  isValidBdPhone,
  jsonResponse,
  normalizeBdPhone,
  sanitizeText,
} from '../../types';

export const onRequestGet: PagesFunction = async ({ request, env }) => {
  try {
    const url = new URL(request.url);
    const rawCode = sanitizeText(url.searchParams.get('code') || '', 32).toUpperCase();
    const rawPhone = url.searchParams.get('phone') || '';
    const normalizedPhone = normalizeBdPhone(rawPhone);

    if (!rawCode || !/^STX-[A-Z0-9-]{3,20}$/.test(rawCode)) {
      return errorResponse('Enter a valid Order Code (for example, STX-1001).', 400);
    }

    if (!isValidBdPhone(normalizedPhone)) {
      return errorResponse(
        'Enter the 11-digit Bangladesh phone number (01XXXXXXXXX) used when placing this order.',
        400
      );
    }

    const row = await env.DB.prepare(
      `SELECT id, order_code, customer_name, phone, address, delivery_zone, items,
              subtotal, delivery_charge, total_amount, advance_paid,
              payment_method, transaction_id, status, status_history, user_uid, created_at
       FROM orders
       WHERE UPPER(order_code) = ? AND phone = ?
       LIMIT 1`
    )
      .bind(rawCode, normalizedPhone)
      .first<OrderRow>();

    if (!row) {
      return errorResponse(
        'No order found matching that Order Code and phone number. Double-check both and try again.',
        404
      );
    }

    return jsonResponse(
      { order: formatOrderRow(row) },
      200,
      { 'Cache-Control': 'no-store, private' }
    );
  } catch (err) {
    console.error('GET /api/orders/track error:', err);
    return errorResponse('Failed to look up order status.', 500);
  }
};
