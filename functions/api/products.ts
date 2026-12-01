// functions/api/products.ts
// Public Storefront Endpoint: GET /api/products
// Supports pagination, category filtering, search, featured filter, and 60s edge caching.

import {
  PagesFunction,
  ProductRow,
  ALLOWED_PRODUCT_CATEGORIES,
  formatProductRow,
  jsonResponse,
  errorResponse,
  sanitizeText,
} from '../types';

export const onRequestGet: PagesFunction = async ({ request, env }) => {
  if (!env?.DB) {
    return errorResponse('D1 database binding (DB) is not configured yet.', 503);
  }
  try {
    const url = new URL(request.url);
    const pageRaw = Number.parseInt(url.searchParams.get('page') || '1', 10);
    const limitRaw = Number.parseInt(url.searchParams.get('limit') || '40', 10);
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
    const pageSize = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 40;
    const offset = (page - 1) * pageSize;

    const category = sanitizeText(url.searchParams.get('category') || '', 40);
    const search = sanitizeText(url.searchParams.get('search') || '', 80);
    const featured = url.searchParams.get('featured');

    const conditions: string[] = ['is_active = 1'];
    const bindings: unknown[] = [];

    if (
      category &&
      category !== 'ALL' &&
      (ALLOWED_PRODUCT_CATEGORIES as readonly string[]).includes(category)
    ) {
      conditions.push('category = ?');
      bindings.push(category);
    }

    if (featured === '1' || featured === 'true') {
      conditions.push('is_featured = 1');
    }

    if (search) {
      conditions.push('(LOWER(title) LIKE ? OR LOWER(description) LIKE ?)');
      const likePattern = `%${search.toLowerCase()}%`;
      bindings.push(likePattern, likePattern);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const countStmt = env.DB.prepare(
      `SELECT COUNT(*) AS total FROM products ${whereClause}`
    ).bind(...bindings);

    const listStmt = env.DB.prepare(
      `SELECT id, title, slug, category, price, discount_price, sizes, stock, images, description, is_featured, is_active, created_at
       FROM products
       ${whereClause}
       ORDER BY is_featured DESC, created_at DESC
       LIMIT ? OFFSET ?`
    ).bind(...bindings, pageSize, offset);

    const [countResult, listResult] = await env.DB.batch([countStmt, listStmt]);
    const total = Number((countResult.results?.[0] as { total?: number } | undefined)?.total || 0);
    const rows = (listResult.results || []) as unknown as ProductRow[];

    return jsonResponse(
      {
        products: rows.map(formatProductRow),
        pagination: {
          page,
          limit: pageSize,
          total,
          hasMore: offset + rows.length < total,
        },
      },
      200,
      {
        'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
      }
    );
  } catch (err) {
    console.error('GET /api/products error:', err);
    return errorResponse('Failed to load storefront products.', 500);
  }
};
