#!/usr/bin/env node
/**
 * scripts/clean-dist.mjs
 * Post-build safeguard for Cloudflare Workers Static Assets.
 * Ensures legacy `dist/_redirects` is always removed before `npx wrangler deploy`,
 * preventing Cloudflare error [code: 100324] (infinite redirect loop with SPA mode).
 */
import fs from 'node:fs';
import path from 'node:path';

const distRedirects = path.resolve(process.cwd(), 'dist', '_redirects');
if (fs.existsSync(distRedirects)) {
  fs.rmSync(distRedirects, { force: true });
  console.log('[postbuild] Removed conflicting dist/_redirects for Cloudflare Workers Static Assets.');
}
