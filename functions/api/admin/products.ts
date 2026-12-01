// functions/api/admin/products.ts
// Protected Admin Endpoints:
// - GET  /api/admin/products  (Returns all products, including Draft/inactive)
// - POST /api/admin/products  (Creates a new product in Cloudflare D1)

import {
  PagesFunction,
  ProductRow,
  ALLOWED_PRODUCT_CATEGORIES,
  errorResponse,
  formatProductRow,
  isSafeHttpUrl,
  jsonResponse,
  sanitizeText,
  slugify,
} from '../../types';
import { verifyAdminRequest } from '../../utils/auth';

interface ProductWriteBody {
  id?: string;
  title?: string;
  slug?: string;
  category?: string;
  price?: number;
  discount_price?: number | null;
  sizes?: string[];
  stock?: number;
  images?: string[];
  description?: string;
  is_featured?: boolean;
  is_active?: boolean;
}

export const onRequestGet: PagesFunction = async ({ request, env }) => {
  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.ok) return authCheck.response;
  if (!env?.DB) return errorResponse('D1 database binding (DB) is not configured yet.', 503);

  try {
    const res = await env.DB.prepare(
      `SELECT id, title, slug, category, price, discount_price, sizes, stock, images, description, is_featured, is_active, created_at
       FROM products
       ORDER BY created_at DESC`
    ).all<ProductRow>();

    return jsonResponse(
      { products: (res.results || []).map(formatProductRow) },
      200,
      { 'Cache-Control': 'no-store, private' }
    );
  } catch (err) {
    console.error('GET /api/admin/products error:', err);
    return errorResponse('Failed to load admin product catalog.', 500);
  }
};

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.ok) return authCheck.response;
  if (!env?.DB) return errorResponse('D1 database binding (DB) is not configured yet.', 503);

  try {
    let body: ProductWriteBody;
    try {
      body = (await request.json()) as ProductWriteBody;
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const title = sanitizeText(body.title, 200);
    const category = sanitizeText(body.category, 40);
    const price = Math.round(Number(body.price));
    const discountPriceRaw =
      body.discount_price !== null && body.discount_price !== undefined && body.discount_price !== ('' as any)
        ? Math.round(Number(body.discount_price))
        : null;
    const stock = Math.round(Number(body.stock ?? 0));
    const description = sanitizeText(body.description || '', 5000);
    const isFeatured = body.is_featured ? 1 : 0;
    const isActive = body.is_active === false ? 0 : 1;

    if (title.length < 2) {
      return errorResponse('Product title must be at least 2 characters.', 400);
    }
    if (!(ALLOWED_PRODUCT_CATEGORIES as readonly string[]).includes(category)) {
      return errorResponse('Invalid product category.', 400);
    }
    if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) {
      return errorResponse('Price must be between ৳1 and ৳1,000,000.', 400);
    }
    if (discountPriceRaw !== null && (!Number.isFinite(discountPriceRaw) || discountPriceRaw <= 0 || discountPriceRaw >= price)) {
      return errorResponse('Discount price must be lower than the regular price.', 400);
    }
    if (!Number.isFinite(stock) || stock < 0 || stock > 100_000) {
      return errorResponse('Stock quantity must be between 0 and 100,000.', 400);
    }

    const sizes = Array.isArray(body.sizes)
      ? body.sizes.map((s) => sanitizeText(s, 16)).filter(Boolean).slice(0, 12)
      : ['M', 'L', 'XL'];
    if (sizes.length === 0) {
      return errorResponse('Provide at least one product size.', 400);
    }

    const images = Array.isArray(body.images)
      ? body.images.map((u) => String(u || '').trim()).filter(isSafeHttpUrl).slice(0, 12)
      : [];
    if (images.length === 0) {
      return errorResponse('Provide at least one valid product image URL.', 400);
    }

    const id =
      body.id && /^[a-zA-Z0-9_-]{3,64}$/.test(body.id)
        ? body.id
        : `stx-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`;
    const baseSlug = slugify(body.slug || title);
    const uniqueSlug = `${baseSlug}-${id.slice(-4).toLowerCase()}`;
    const createdAt = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO products (
        id, title, slug, category, price, discount_price, sizes, stock, images, description, is_featured, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        title,
        uniqueSlug,
        category,
        price,
        discountPriceRaw,
        JSON.stringify(sizes),
        stock,
        JSON.stringify(images),
        description,
        isFeatured,
        isActive,
        createdAt
      )
      .run();

    const createdRow = await env.DB.prepare('SELECT * FROM products WHERE id = ?')
      .bind(id)
      .first<ProductRow>();

    return jsonResponse(
      { product: createdRow ? formatProductRow(createdRow) : null },
      201,
      { 'Cache-Control': 'no-store, private' }
    );
  } catch (err) {
    console.error('POST /api/admin/products error:', err);
    return errorResponse('Failed to create product.', 500);
  }
};
