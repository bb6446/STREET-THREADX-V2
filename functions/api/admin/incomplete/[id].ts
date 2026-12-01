// functions/api/admin/incomplete/[id].ts
// Protected Admin Abandoned Lead Deletion: DELETE /api/admin/incomplete/:id

import {
  PagesFunction,
  errorResponse,
  jsonResponse,
  sanitizeText,
} from '../../../types';
import { requireAdmin } from '../../../utils/auth';

export const onRequestDelete: PagesFunction<{ id: string }> = async ({ request, env, params }) => {
  const auth = await requireAdmin(request, env);
  if (!auth.ok) return auth.response;
  if (!env?.DB) return errorResponse('D1 database binding unavailable.', 503);

  try {
    const id = sanitizeText(params.id, 64);
    const res = await env.DB.prepare('DELETE FROM incomplete_orders WHERE id = ? OR phone = ?')
      .bind(id, id)
      .run();
    if ((res.meta?.changes ?? 0) === 0) {
      return errorResponse('Incomplete lead not found.', 404);
    }
    return jsonResponse({ deleted: true, id }, 200, { 'Cache-Control': 'no-store' });
  } catch (err) {
    console.error('DELETE /api/admin/incomplete/:id error:', err);
    return errorResponse('Failed to remove incomplete lead.', 500);
  }
};
