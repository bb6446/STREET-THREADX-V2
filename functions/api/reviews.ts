// functions/api/reviews.ts
// Public Product Reviews Endpoint:
// GET /api/reviews?productId=... -> returns APPROVED reviews only
// POST /api/reviews -> submits new review as PENDING (requires Admin approval)

import {
  PagesFunction,
  ReviewRow,
  errorResponse,
  formatReviewRow,
  isValidBdPhone,
  jsonResponse,
  normalizeBdPhone,
  sanitizeText,
} from '../types';

export const onRequestGet: PagesFunction = async ({ request, env }) => {
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);
  try {
    const url = new URL(request.url);
    const productId = sanitizeText(url.searchParams.get('productId') || '', 128);

    const stmt = productId
      ? env.DB.prepare(
          `SELECT id, product_id, customer_name, rating, comment, is_approved, verified_purchase, admin_reply, created_at
           FROM reviews
           WHERE product_id = ? AND is_approved = 1
           ORDER BY created_at DESC
           LIMIT 100`
        ).bind(productId)
      : env.DB.prepare(
          `SELECT id, product_id, customer_name, rating, comment, is_approved, verified_purchase, admin_reply, created_at
           FROM reviews
           WHERE is_approved = 1
           ORDER BY created_at DESC
           LIMIT 200`
        );

    const res = await stmt.all<ReviewRow>();
    return jsonResponse(
      { reviews: (res.results || []).map(formatReviewRow) },
      200,
      { 'Cache-Control': 'public, max-age=30, s-maxage=60' }
    );
  } catch (err) {
    console.error('GET /api/reviews error:', err);
    return errorResponse('Failed to fetch product reviews.', 500);
  }
};

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);
  try {
    let body: {
      product_id?: string;
      customer_name?: string;
      author_name?: string;
      rating?: number;
      comment?: string;
      phone?: string;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const productId = sanitizeText(body.product_id || '', 128);
    const customerName = sanitizeText(body.customer_name || body.author_name || '', 80);
    const rating = Number(body.rating);
    const comment = sanitizeText(body.comment || '', 1000);
    const cleanPhone = body.phone ? normalizeBdPhone(body.phone) : '';

    if (!productId) {
      return errorResponse('Product ID is required.', 400);
    }
    if (customerName.length < 2) {
      return errorResponse('Please enter your name (at least 2 characters).', 400);
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return errorResponse('Rating must be between 1 and 5 stars.', 400);
    }
    if (comment.length < 5) {
      return errorResponse('Please share at least 5 characters of feedback.', 400);
    }

    // Optionally check if the supplied BD phone matches a real order in D1
    let verifiedPurchase = 0;
    if (cleanPhone && isValidBdPhone(cleanPhone)) {
      const matchedOrder = await env.DB.prepare(
        'SELECT id FROM orders WHERE phone = ? LIMIT 1'
      )
        .bind(cleanPhone)
        .first();
      if (matchedOrder) verifiedPurchase = 1;
    }

    const id = `rev-${crypto.randomUUID().slice(0, 10)}`;
    const createdAt = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO reviews (
        id, product_id, customer_name, rating, comment, is_approved, verified_purchase, admin_reply, created_at
      ) VALUES (?, ?, ?, ?, ?, 0, ?, '', ?)`
    )
      .bind(id, productId, customerName, rating, comment, verifiedPurchase, createdAt)
      .run();

    return jsonResponse(
      {
        review: {
          id,
          product_id: productId,
          customer_name: customerName,
          author_name: customerName,
          rating,
          comment,
          is_approved: false,
          verified_purchase: Boolean(verifiedPurchase),
          status: 'PENDING',
          admin_reply: '',
          created_at: createdAt,
        },
      },
      201,
      { 'Cache-Control': 'no-store' }
    );
  } catch (err) {
    console.error('POST /api/reviews error:', err);
    return errorResponse('Unable to submit review right now.', 500);
  }
};
