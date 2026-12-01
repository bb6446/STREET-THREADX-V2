// functions/api/orders/incomplete.ts
// Public Abandoned Checkout Lead Capture Endpoint: POST /api/orders/incomplete
// Debounce-called from checkout once a valid BD phone (01XXXXXXXXX) is entered.
// Upserts by normalized phone so repeated keystrokes update the same lead cleanly.

import {
  PagesFunction,
  errorResponse,
  isValidBdPhone,
  jsonResponse,
  normalizeBdPhone,
  sanitizeText,
} from '../../types';

interface IncomingIncompleteItem {
  productId?: string;
  name?: string;
  size?: string;
  color?: string;
  quantity?: number;
  price?: number;
}

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);
  try {
    let body: {
      customer_name?: string;
      phone?: string;
      address?: string;
      cart_items?: IncomingIncompleteItem[];
      total_amount?: number;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const phone = normalizeBdPhone(body.phone || '');
    if (!isValidBdPhone(phone)) {
      return errorResponse('Valid 11-digit BD phone number (01XXXXXXXXX) required.', 400);
    }

    const customerName = sanitizeText(body.customer_name || '', 120);
    const address = sanitizeText(body.address || '', 500);
    const totalAmount = Math.max(0, Math.round(Number(body.total_amount || 0)));

    const rawItems = Array.isArray(body.cart_items) ? body.cart_items.slice(0, 30) : [];
    const safeItems = rawItems.map((it) => ({
      productId: sanitizeText(it.productId || '', 64),
      name: sanitizeText(it.name || 'Streetwear Item', 140),
      size: sanitizeText(it.size || 'L', 16),
      color: sanitizeText(it.color || '', 32),
      quantity: Math.max(1, Math.min(50, Math.round(Number(it.quantity || 1)))),
      price: Math.max(0, Math.round(Number(it.price || 0))),
    }));

    const id = `lead-${crypto.randomUUID().slice(0, 10)}`;
    const updatedAt = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO incomplete_orders (id, customer_name, phone, address, cart_items, total_amount, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(phone) DO UPDATE SET
         customer_name = excluded.customer_name,
         address = excluded.address,
         cart_items = excluded.cart_items,
         total_amount = excluded.total_amount,
         updated_at = excluded.updated_at`
    )
      .bind(id, customerName, phone, address, JSON.stringify(safeItems), totalAmount, updatedAt)
      .run();

    return jsonResponse(
      {
        saved: true,
        phone,
        updated_at: updatedAt,
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('POST /api/orders/incomplete error:', err);
    return errorResponse('Unable to save checkout draft.', 500);
  }
};
