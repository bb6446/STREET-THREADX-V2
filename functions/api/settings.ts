// functions/api/settings.ts
// Public Storefront Settings Endpoint: GET /api/settings
// Returns singleton store_settings row (id = 1) with edge caching headers.

import {
  PagesFunction,
  StoreSettingsRow,
  jsonResponse,
  errorResponse,
  safeJsonParse,
} from '../types';

const FALLBACK_SETTINGS = {
  id: 1,
  announcement_enabled: true,
  announcement_text: 'Free delivery across Bangladesh on orders over ৳2,000',
  inside_dhaka_charge: 80,
  outside_dhaka_charge: 150,
  free_delivery_threshold: 2000,
  bkash_number: '01929667716',
  nagad_number: '01929667716',
  rocket_number: '01929667716',
  whatsapp_number: '01929667716',
  facebook_pixel_id: '',
  seo_description: '',
  og_image_url: '',
  seo_keywords: '',
  whatsapp_templates: [],
  updated_at: '',
};

export const onRequestGet: PagesFunction = async ({ env }) => {
  if (!env?.DB) {
    return errorResponse('D1 database binding unavailable.', 503);
  }
  try {
    const row = await env.DB.prepare(
      'SELECT * FROM store_settings WHERE id = 1 LIMIT 1'
    ).first<StoreSettingsRow>();

    if (!row) {
      return jsonResponse(
        { settings: FALLBACK_SETTINGS },
        200,
        { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' }
      );
    }

    const parsedTemplates = safeJsonParse<unknown[]>(row.whatsapp_templates, []);

    return jsonResponse(
      {
        settings: {
          id: row.id,
          announcement_enabled: Boolean(row.announcement_enabled),
          announcement_text: row.announcement_text,
          inside_dhaka_charge: Number(row.inside_dhaka_charge),
          outside_dhaka_charge: Number(row.outside_dhaka_charge),
          free_delivery_threshold: Number(row.free_delivery_threshold ?? 2000),
          bkash_number: row.bkash_number,
          nagad_number: row.nagad_number,
          rocket_number: row.rocket_number,
          whatsapp_number: row.whatsapp_number,
          facebook_pixel_id: row.facebook_pixel_id || '',
          seo_description: row.seo_description || '',
          og_image_url: row.og_image_url || '',
          seo_keywords: row.seo_keywords || '',
          whatsapp_templates: Array.isArray(parsedTemplates) ? parsedTemplates : [],
          updated_at: row.updated_at || '',
        },
      },
      200,
      { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' }
    );
  } catch (err) {
    console.error('GET /api/settings error:', err);
    return errorResponse('Failed to load storefront settings.', 500);
  }
};
