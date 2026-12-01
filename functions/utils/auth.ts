// functions/utils/auth.ts
// Zero-dependency Firebase ID Token verifier using Web Crypto API for Cloudflare Workers / Pages Functions.
// Verifies RS256 signatures against Google's official JWKS public keys and enforces ADMIN_UID authorization.

import { Env, errorResponse } from '../types';

const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

interface GoogleJwk extends JsonWebKey {
  kid: string;
  alg?: string;
  use?: string;
}

interface JwksCache {
  keys: Map<string, CryptoKey>;
  expiresAt: number;
}

let cachedJwks: JwksCache | null = null;

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  exp: number;
  iat: number;
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLen);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtPart<T>(segment: string): T {
  const bytes = base64UrlToUint8Array(segment);
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json) as T;
}

async function getGooglePublicKey(kid: string): Promise<CryptoKey | null> {
  const now = Date.now();
  if (cachedJwks && cachedJwks.expiresAt > now && cachedJwks.keys.has(kid)) {
    return cachedJwks.keys.get(kid) || null;
  }

  const res = await fetch(GOOGLE_JWKS_URL, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Google Firebase public keys (${res.status})`);
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSeconds = maxAgeMatch ? Math.min(Math.max(parseInt(maxAgeMatch[1], 10), 60), 21600) : 3600;

  const body = (await res.json()) as { keys?: GoogleJwk[] };
  const keyMap = new Map<string, CryptoKey>();

  for (const jwk of body.keys || []) {
    if (!jwk.kid || jwk.kty !== 'RSA') continue;
    try {
      const cryptoKey = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      keyMap.set(jwk.kid, cryptoKey);
    } catch {
      // Skip malformed keys
    }
  }

  cachedJwks = {
    keys: keyMap,
    expiresAt: now + ttlSeconds * 1000,
  };

  return keyMap.get(kid) || null;
}

export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization') || request.headers.get('authorization');
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/);
  return match ? match[1] : null;
}

/**
 * Cryptographically verifies a Firebase Auth ID token using Web Crypto API (RS256).
 */
export async function verifyFirebaseIdToken(
  token: string,
  expectedProjectId: string
): Promise<VerifiedFirebaseToken> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeJwtPart<{ alg?: string; kid?: string; typ?: string }>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm or missing key ID.');
  }

  const publicKey = await getGooglePublicKey(header.kid);
  if (!publicKey) {
    throw new Error('Unknown Firebase signing key.');
  }

  const signedData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlToUint8Array(signatureB64);

  const validSignature = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    publicKey,
    signatureBytes,
    signedData
  );
  if (!validSignature) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = decodeJwtPart<{
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  }>(payloadB64);

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;

  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Token missing valid subject (uid).');
  }
  if (payload.aud !== expectedProjectId) {
    throw new Error('Token audience does not match Firebase project.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Token issuer does not match Firebase project.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new Error('Firebase ID token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSeconds + 300) {
    throw new Error('Firebase ID token issued-at time is invalid.');
  }

  return {
    uid: payload.sub,
    email: String(payload.email || '').trim().toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    name: payload.name,
    exp: payload.exp,
    iat: payload.iat,
  };
}

/**
 * Verifies the caller has a valid Firebase ID token AND matches `env.ADMIN_UID`
 * (or verified `env.ADMIN_EMAIL` when `ADMIN_UID` is not configured).
 */
export async function verifyAdminRequest(
  request: Request,
  env: Env
): Promise<
  | { ok: true; user: VerifiedFirebaseToken; response?: never }
  | { ok: false; user?: never; response: Response }
> {
  const token = extractBearerToken(request);
  if (!token) {
    return {
      ok: false,
      response: errorResponse('Missing Authorization Bearer token.', 401),
    };
  }

  const projectId = (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || '').trim();
  if (!projectId) {
    return {
      ok: false,
      response: errorResponse(
        'Server misconfiguration: VITE_FIREBASE_PROJECT_ID is not set in Cloudflare Pages environment variables.',
        500
      ),
    };
  }

  let verified: VerifiedFirebaseToken;
  try {
    verified = await verifyFirebaseIdToken(token, projectId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid authentication token.';
    return {
      ok: false,
      response: errorResponse(msg, 401),
    };
  }

  const configuredAdminUid = (env.ADMIN_UID || '').trim();
  const configuredAdminEmail = (env.ADMIN_EMAIL || '').trim().toLowerCase();

  if (configuredAdminUid) {
    if (verified.uid !== configuredAdminUid) {
      return {
        ok: false,
        response: errorResponse('Forbidden: account does not match authorized ADMIN_UID.', 403),
      };
    }
    return { ok: true, user: verified };
  }

  if (configuredAdminEmail && verified.emailVerified && verified.email === configuredAdminEmail) {
    return { ok: true, user: verified };
  }

  return {
    ok: false,
    response: errorResponse(
      'Forbidden: configure ADMIN_UID (or verified ADMIN_EMAIL) in Cloudflare Pages environment variables.',
      403
    ),
  };
}

export const requireAdmin = verifyAdminRequest;
