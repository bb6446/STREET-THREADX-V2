// functions/api/admin/products/[id].ts
// Protected Admin Endpoints:
// - PUT    /api/admin/products/[id]  (Update product fields, stock, or active toggle)
// - DELETE /api/admin/products/[id]  (Delete product from Cloudflare D1)

import {
  PagesFunction,
  ProductRow,
  ALLOWED_PRODUCT_CATEGORIES,
  errorResponse,
  formatProductRow,
  isSafeHttpUrl,
  jsonResponse,
  sanitizeText,
} from '../../../types';
import { verifyAdminRequest } from '../../../utils/auth';

interface ProductUpdateBody {
  title?: string;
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

export const onRequestPut: PagesFunction<{ id: string }> = async ({ request, env, params }) => {
  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.ok) return authCheck.response;
  if (!env?.DB) return errorResponse('D1 database binding (DB) is not configured yet.', 503);

  const productId = sanitizeText(params.id, 128);
  if (!productId || !/^[a-zA-Z0-9_-]+$/.test(productId)) {
    return errorResponse('Invalid product ID.', 400);
  }

  try {
    const existing = await env.DB.prepare('SELECT * FROM products WHERE id = ? LIMIT 1')
      .bind(productId)
      .first<ProductRow>();

    if (!existing) {
      return errorResponse('Product not found.', 404);
    }

    let body: ProductUpdateBody;
    try {
      body = (await request.json()) as ProductUpdateBody;
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const title = body.title !== undefined ? sanitizeText(body.title, 200) : existing.title;
    const category = body.category !== undefined ? sanitizeText(body.category, 40) : existing.category;
    const price = body.price !== undefined ? Math.round(Number(body.price)) : Number(existing.price);

    let discountPrice: number | null = existing.discount_price;
    if (body.discount_price !== undefined) {
      discountPrice =
        body.discount_price === null || body.discount_price === ('' as any)
          ? null
          : Math.round(Number(body.discount_price));
    }

    const stock = body.stock !== undefined ? Math.round(Number(body.stock)) : Number(existing.stock);
    const description =
      body.description !== undefined ? sanitizeText(body.description, 5000) : existing.description;
    const isFeatured =
      body.is_featured !== undefined ? (body.is_featured ? 1 : 0) : existing.is_featured;
    const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;

    if (title.length < 2) {
      return errorResponse('Product title must be at least 2 characters.', 400);
    }
    if (!(ALLOWED_PRODUCT_CATEGORIES as readonly string[]).includes(category)) {
      return errorResponse('Invalid product category.', 400);
    }
    if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) {
      return errorResponse('Price must be between ৳1 and ৳1,000,000.', 400);
    }
    if (
      discountPrice !== null &&
      (!Number.isFinite(discountPrice) || discountPrice <= 0 || discountPrice >= price)
    ) {
      return errorResponse('Discount price must be lower than the regular price.', 400);
    }
    if (!Number.isFinite(stock) || stock < 0 || stock > 100_000) {
      return errorResponse('Stock quantity must be between 0 and 100,000.', 400);
    }

    let sizesJson = existing.sizes;
    if (body.sizes !== undefined) {
      const cleanedSizes = Array.isArray(body.sizes)
        ? body.sizes.map((s) => sanitizeText(s, 16)).filter(Boolean).slice(0, 12)
        : [];
      if (cleanedSizes.length === 0) {
        return errorResponse('Provide at least one product size.', 400);
      }
      sizesJson = JSON.stringify(cleanedSizes);
    }

    let imagesJson = existing.images;
    if (body.images !== undefined) {
      const cleanedImages = Array.isArray(body.images)
        ? body.images.map((u) => String(u || '').trim()).filter(isSafeHttpUrl).slice(0, 12)
        : [];
      if (cleanedImages.length === 0) {
        return errorResponse('Provide at least one valid product image URL.', 400);
      }
      imagesJson = JSON.stringify(cleanedImages);
    }

    await env.DB.prepare(
      `UPDATE products
       SET title = ?, category = ?, price = ?, discount_price = ?, sizes = ?, stock = ?,
           images = ?, description = ?, is_featured = ?, is_active = ?
       WHERE id = ?`
    )
      .bind(
        title,
        category,
        price,
        discountPrice,
        sizesJson,
        stock,
        imagesJson,
        description,
        isFeatured,
        isActive,
        productId
      )
      .run();

    const updated = await env.DB.prepare('SELECT * FROM products WHERE id = ?')
      .bind(productId)
      .first<ProductRow>();

    return jsonResponse(
      { product: updated ? formatProductRow(updated) : null },
      200,
      { 'Cache-Control': 'no-store, private' }
    );
  } catch (err) {
    console.error('PUT /api/admin/products/[id] error:', err);
    return errorResponse('Failed to update product.', 500);
  }
};

export const onRequestDelete: PagesFunction<{ id: string }> = async ({ request, env, params }) => {
  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.ok) return authCheck.response;
  if (!env?.DB) return errorResponse('D1 database binding (DB) is not configured yet.', 503);

  const productId = sanitizeText(params.id, 128);
  if (!productId || !/^[a-zA-Z0-9_-]+$/.test(productId)) {
    return errorResponse('Invalid product ID.', 400);
  }

  try {
    const result = await env.DB.prepare('DELETE FROM products WHERE id = ?')
      .bind(productId)
      .run();

    if ((result.meta?.changes ?? 0) === 0) {
      return errorResponse('Product not found.', 404);
    }

    return jsonResponse(
      { deleted: true, id: productId },
      200,
      { 'Cache-Control': 'no-store, private' }
    );
  } catch (err) {
    console.error('DELETE /api/admin/products/[id] error:', err);
    return errorResponse('Failed to delete product.', 500);
  }
};
