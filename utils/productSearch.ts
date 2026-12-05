import { Product } from '../types';

export interface ProductSearchMatch {
  product: Product;
  score: number;
  matchedHint: string | null;
}

/**
 * Searches Published catalog products across name, category, tags, colors, SKU,
 * and description using tokenized matching and relevance ranking.
 */
export function searchCatalogProducts(
  products: Product[],
  rawQuery: string
): ProductSearchMatch[] {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) return [];

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const matches: ProductSearchMatch[] = [];

  for (const product of products) {
    if (product.status === 'Draft') continue;

    const name = (product.name || '').toLowerCase();
    const category = (product.category || '').toLowerCase();
    const sku = (product.sku || '').toLowerCase();
    const brand = (product.brand || '').toLowerCase();
    const colors = Array.isArray(product.colors)
      ? product.colors.map((c) => c.toLowerCase())
      : [];
    const tags = Array.isArray(product.tags)
      ? product.tags.map((t) => t.toLowerCase())
      : [];
    const description = (product.description || '').toLowerCase();

    const combined = [
      name,
      category,
      sku,
      brand,
      colors.join(' '),
      tags.join(' '),
      description,
    ].join(' ');

    const allTokensMatch = tokens.every((token) => combined.includes(token));
    if (!allTokensMatch) continue;

    let score = 0;
    let matchedHint: string | null = null;

    if (sku) {
      if (sku === normalized) {
        score += 120;
        matchedHint = `SKU: ${product.sku}`;
      } else if (sku.includes(normalized) || tokens.some((t) => sku.includes(t))) {
        score += 80;
        matchedHint = `SKU: ${product.sku}`;
      }
    }

    if (name.startsWith(normalized)) {
      score += 95;
    } else if (name.includes(normalized)) {
      score += 70;
    } else if (tokens.some((t) => name.includes(t))) {
      score += 45;
    }

    if (category.includes(normalized) || tokens.some((t) => category.includes(t))) {
      score += 40;
    }

    const matchedTag = (product.tags || []).find((tag) => {
      const lowerTag = tag.toLowerCase();
      return lowerTag.includes(normalized) || tokens.some((t) => lowerTag.includes(t));
    });
    if (matchedTag) {
      score += 35;
      if (!matchedHint && !name.includes(normalized)) {
        matchedHint = `Tag: ${matchedTag}`;
      }
    }

    const matchedColor = (product.colors || []).find((color) => {
      const lowerColor = color.toLowerCase();
      return lowerColor.includes(normalized) || tokens.some((t) => lowerColor.includes(t));
    });
    if (matchedColor) {
      score += 32;
      if (!matchedHint && !name.includes(normalized)) {
        matchedHint = `Color: ${matchedColor}`;
      }
    }

    if (description.includes(normalized) || tokens.some((t) => description.includes(t))) {
      score += 15;
    }

    if ((product.stock || 0) > 0) {
      score += 10;
    }

    matches.push({ product, score, matchedHint });
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.product.name.localeCompare(b.product.name);
  });

  return matches;
}
