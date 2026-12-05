// functions/api/admin/settings.ts
// Protected Admin Endpoint: PUT /api/admin/settings
// Updates singleton store_settings row (id = 1) in Cloudflare D1 with strict validation.

import {
  PagesFunction,
  StoreSettingsRow,
  errorResponse,
  jsonResponse,
  safeJsonParse,
  sanitizeText,
} from '../../types';
import { verifyAdminRequest } from '../../utils/auth';

interface IncomingWhatsAppTemplate {
  id?: string;
  title?: string;
  category?: string;
  message?: string;
}

interface SettingsUpdateBody {
  announcement_enabled?: boolean;
  announcement_text?: string;
  inside_dhaka_charge?: number;
  outside_dhaka_charge?: number;
  free_delivery_threshold?: number;
  bkash_number?: string;
  nagad_number?: string;
  rocket_number?: string;
  whatsapp_number?: string;
  facebook_pixel_id?: string;
  seo_description?: string;
  og_image_url?: string;
  seo_keywords?: string;
  whatsapp_templates?: IncomingWhatsAppTemplate[];
}

function isValidOgImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const ALLOWED_TEMPLATE_CATEGORIES = new Set(['ORDER', 'PAYMENT', 'SHIPPING', 'RECOVERY', 'SUPPORT']);

function sanitizeIncomingTemplates(raw: unknown) {
  if (!Array.isArray(raw)) return null;
  const cleaned: Array<{ id: string; title: string; category: string; message: string }> = [];
  for (const item of raw.slice(0, 25)) {
    if (!item || typeof item !== 'object') continue;
    const t = item as IncomingWhatsAppTemplate;
    const title = sanitizeText(t.title || '', 60);
    const message = sanitizeText(t.message || '', 800);
    if (!title || !message) continue;
    const catUpper = sanitizeText(t.category || 'ORDER', 16).toUpperCase();
    const category = ALLOWED_TEMPLATE_CATEGORIES.has(catUpper) ? catUpper : 'ORDER';
    const id = sanitizeText(t.id || `tpl-${cleaned.length + 1}`, 48) || `tpl-${cleaned.length + 1}`;
    cleaned.push({ id, title, category, message });
  }
  return cleaned;
}

export const onRequestPut: PagesFunction = async ({ request, env }) => {
  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.ok) return authCheck.response;
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);

  try {
    let body: SettingsUpdateBody;
    try {
      body = (await request.json()) as SettingsUpdateBody;
    } catch {
      return errorResponse('Invalid JSON payload.', 400);
    }

    const announcementEnabled = body.announcement_enabled === false ? 0 : 1;
    const announcementText = sanitizeText(body.announcement_text || '', 240);
    const insideCharge = Math.round(Number(body.inside_dhaka_charge ?? 80));
    const outsideCharge = Math.round(Number(body.outside_dhaka_charge ?? 150));
    const freeThreshold = Math.round(Number(body.free_delivery_threshold ?? 2000));
    const bkash = sanitizeText(body.bkash_number || '', 24);
    const nagad = sanitizeText(body.nagad_number || '', 24);
    const rocket = sanitizeText(body.rocket_number || '', 24);
    const whatsapp = sanitizeText(body.whatsapp_number || bkash, 24);
    const facebookPixelId = sanitizeText(body.facebook_pixel_id || '', 20);
    const seoDescription = sanitizeText(body.seo_description || '', 320);
    const ogImageUrl = sanitizeText(body.og_image_url || '', 500);
    const seoKeywords = sanitizeText(body.seo_keywords || '', 320);
    const sanitizedTemplates = sanitizeIncomingTemplates(body.whatsapp_templates);

    if (!Number.isFinite(insideCharge) || insideCharge < 0 || insideCharge > 5000) {
      return errorResponse('Inside Dhaka delivery charge must be between ৳0 and ৳5,000.', 400);
    }
    if (!Number.isFinite(outsideCharge) || outsideCharge < 0 || outsideCharge > 5000) {
      return errorResponse('Outside Dhaka delivery charge must be between ৳0 and ৳5,000.', 400);
    }
    if (!Number.isFinite(freeThreshold) || freeThreshold < 0 || freeThreshold > 100_000) {
      return errorResponse('Free delivery threshold must be between ৳0 and ৳100,000.', 400);
    }
    if (facebookPixelId && !/^\d{5,20}$/.test(facebookPixelId)) {
      return errorResponse('Facebook Pixel ID must contain 5 to 20 digits only (or be empty).', 400);
    }
    if (!isValidOgImageUrl(ogImageUrl)) {
      return errorResponse(
        'OpenGraph Image URL must be a valid https://, http://, or root-relative (/...) URL.',
        400
      );
    }

    const updatedAt = new Date().toISOString();
    const templatesJson = JSON.stringify(sanitizedTemplates || []);

    const upsertFullSettings = async () => {
      await env.DB!.prepare(
        `INSERT INTO store_settings (
          id, announcement_enabled, announcement_text, inside_dhaka_charge,
          outside_dhaka_charge, free_delivery_threshold, bkash_number,
          nagad_number, rocket_number, whatsapp_number, facebook_pixel_id,
          seo_description, og_image_url, seo_keywords, whatsapp_templates, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          announcement_enabled = excluded.announcement_enabled,
          announcement_text = excluded.announcement_text,
          inside_dhaka_charge = excluded.inside_dhaka_charge,
          outside_dhaka_charge = excluded.outside_dhaka_charge,
          free_delivery_threshold = excluded.free_delivery_threshold,
          bkash_number = excluded.bkash_number,
          nagad_number = excluded.nagad_number,
          rocket_number = excluded.rocket_number,
          whatsapp_number = excluded.whatsapp_number,
          facebook_pixel_id = excluded.facebook_pixel_id,
          seo_description = excluded.seo_description,
          og_image_url = excluded.og_image_url,
          seo_keywords = excluded.seo_keywords,
          whatsapp_templates = excluded.whatsapp_templates,
          updated_at = excluded.updated_at`
      )
        .bind(
          announcementEnabled,
          announcementText,
          insideCharge,
          outsideCharge,
          freeThreshold,
          bkash,
          nagad,
          rocket,
          whatsapp,
          facebookPixelId,
          seoDescription,
          ogImageUrl,
          seoKeywords,
          templatesJson,
          updatedAt
        )
        .run();
    };

    try {
      await upsertFullSettings();
    } catch {
      // Idempotent column migration for existing D1 databases created prior to SEO / template columns
      const alterStatements = [
        "ALTER TABLE store_settings ADD COLUMN seo_description TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE store_settings ADD COLUMN og_image_url TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE store_settings ADD COLUMN seo_keywords TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE store_settings ADD COLUMN whatsapp_templates TEXT NOT NULL DEFAULT '[]'",
      ];
      for (const sql of alterStatements) {
        try {
          await env.DB.prepare(sql).run();
        } catch {
          // Column already exists
        }
      }

      try {
        await upsertFullSettings();
      } catch {
        // Legacy fallback if schema modification is restricted
        await env.DB.prepare(
          `INSERT INTO store_settings (
            id, announcement_enabled, announcement_text, inside_dhaka_charge,
            outside_dhaka_charge, free_delivery_threshold, bkash_number,
            nagad_number, rocket_number, whatsapp_number, facebook_pixel_id, updated_at
          ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            announcement_enabled = excluded.announcement_enabled,
            announcement_text = excluded.announcement_text,
            inside_dhaka_charge = excluded.inside_dhaka_charge,
            outside_dhaka_charge = excluded.outside_dhaka_charge,
            free_delivery_threshold = excluded.free_delivery_threshold,
            bkash_number = excluded.bkash_number,
            nagad_number = excluded.nagad_number,
            rocket_number = excluded.rocket_number,
            whatsapp_number = excluded.whatsapp_number,
            facebook_pixel_id = excluded.facebook_pixel_id,
            updated_at = excluded.updated_at`
        )
          .bind(
            announcementEnabled,
            announcementText,
            insideCharge,
            outsideCharge,
            freeThreshold,
            bkash,
            nagad,
            rocket,
            whatsapp,
            facebookPixelId,
            updatedAt
          )
          .run();
      }
    }

    const saved = await env.DB.prepare('SELECT * FROM store_settings WHERE id = 1')
      .first<StoreSettingsRow>();

    const persistedTemplates = saved?.whatsapp_templates
      ? safeJsonParse<unknown[]>(saved.whatsapp_templates, sanitizedTemplates || [])
      : sanitizedTemplates || [];

    return jsonResponse(
      {
        settings: saved
          ? {
              id: saved.id,
              announcement_enabled: Boolean(saved.announcement_enabled),
              announcement_text: saved.announcement_text,
              inside_dhaka_charge: Number(saved.inside_dhaka_charge),
              outside_dhaka_charge: Number(saved.outside_dhaka_charge),
              free_delivery_threshold: Number(saved.free_delivery_threshold ?? 2000),
              bkash_number: saved.bkash_number,
              nagad_number: saved.nagad_number,
              rocket_number: saved.rocket_number,
              whatsapp_number: saved.whatsapp_number,
              facebook_pixel_id: saved.facebook_pixel_id || '',
              seo_description: saved.seo_description ?? seoDescription,
              og_image_url: saved.og_image_url ?? ogImageUrl,
              seo_keywords: saved.seo_keywords ?? seoKeywords,
              whatsapp_templates: Array.isArray(persistedTemplates) ? persistedTemplates : [],
              updated_at: saved.updated_at,
            }
          : null,
      },
      200,
      { 'Cache-Control': 'no-store, private' }
    );
  } catch (err) {
    console.error('PUT /api/admin/settings error:', err);
    return errorResponse('Failed to save store settings.', 500);
  }
};
