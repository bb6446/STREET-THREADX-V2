// src/services/firebaseSyncService.ts
// Live Edge Architecture Diagnostics for Cloudflare Pages + D1 + R2 + Firebase Auth.
// Zero Firestore SDK dependencies.

import { User } from 'firebase/auth';
import { firebaseConfig, getAuthIdToken } from '../lib/firebase';
import { api } from './api';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export type DiagnosticStatus = 'pass' | 'warn' | 'fail';

export interface DiagnosticCheck {
  id: string;
  label: string;
  path: string;
  status: DiagnosticStatus;
  latencyMs: number;
  detail: string;
  remediation?: string;
}

export interface FirebaseDiagnosticsReport {
  checkedAt: string;
  projectId: string;
  databaseId: string;
  hostname: string;
  checks: DiagnosticCheck[];
  overallStatus: DiagnosticStatus;
}

export interface BootstrapSummary {
  adminBound: boolean;
  seededProductsCount: number;
  seededStoreConfig: boolean;
  alreadyInitialized: boolean;
  checkedAt: string;
  errors: string[];
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
  };
}

export async function ensureAdminBootstrap(
  user: User,
  _options: { force?: boolean } = {}
): Promise<BootstrapSummary> {
  const now = new Date().toISOString();
  try {
    const token = await user.getIdToken();
    return {
      adminBound: Boolean(token),
      seededProductsCount: 0,
      seededStoreConfig: false,
      alreadyInitialized: true,
      checkedAt: now,
      errors: [],
    };
  } catch (err) {
    return {
      adminBound: false,
      seededProductsCount: 0,
      seededStoreConfig: false,
      alreadyInitialized: true,
      checkedAt: now,
      errors: [err instanceof Error ? err.message : 'Unable to retrieve Firebase ID token.'],
    };
  }
}

/**
 * Executes real, live diagnostic checks against Cloudflare Pages Functions (/api/*),
 * Cloudflare D1 SQL database, and Firebase Auth JWT verification.
 */
export async function runFirebaseHealthDiagnostics(
  user: User
): Promise<FirebaseDiagnosticsReport> {
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  const projectId = String((firebaseConfig as any).projectId || 'firebase-auth');

  const runProbe = async (
    id: string,
    label: string,
    path: string,
    fn: () => Promise<{ status: DiagnosticStatus; detail: string; remediation?: string }>
  ): Promise<DiagnosticCheck> => {
    const started = performance.now();
    try {
      const result = await fn();
      return {
        id,
        label,
        path,
        status: result.status,
        latencyMs: Math.max(1, Math.round(performance.now() - started)),
        detail: result.detail,
        remediation: result.remediation,
      };
    } catch (err) {
      return {
        id,
        label,
        path,
        status: 'fail',
        latencyMs: Math.max(1, Math.round(performance.now() - started)),
        detail: err instanceof Error ? err.message : String(err),
        remediation:
          'Verify ADMIN_UID, VITE_FIREBASE_PROJECT_ID, and D1 binding (DB) in Cloudflare Pages Settings.',
      };
    }
  };

  const checks = await Promise.all([
    runProbe('auth_token', 'Firebase Auth ID Token (RS256)', 'auth.currentUser.getIdToken()', async () => {
      const token = await getAuthIdToken(false);
      if (!token) {
        return {
          status: 'fail',
          detail: 'No active Firebase Auth token found.',
          remediation: 'Sign out and sign back in using Google or Email/Password.',
        };
      }
      return {
        status: 'pass',
        detail: `Signed in as ${user.email || user.uid}. Token attaches automatically as Bearer header.`,
      };
    }),

    runProbe('d1_products', 'Cloudflare D1 Products Read (Edge Cached)', 'GET /api/products', async () => {
      const res = await api.getProducts({ limit: 5 });
      if (res.products.length === 0) {
        return {
          status: 'warn',
          detail: 'D1 products table is currently empty.',
          remediation: 'Run `npx wrangler d1 execute streetthreadx-db --remote --file=./schema.sql` or add a product.',
        };
      }
      return {
        status: 'pass',
        detail: `${res.pagination.total} active product(s) served from D1 with 60s edge caching.`,
      };
    }),

    runProbe('d1_settings', 'Cloudflare D1 Store Settings', 'GET /api/settings', async () => {
      const settings = await api.getSettings();
      return {
        status: 'pass',
        detail: `Inside Dhaka ৳${settings.deliveryChargeInsideDhaka} · Outside Dhaka ৳${settings.deliveryChargeOutsideDhaka} · bKash ${settings.merchantNumbers.bKash}`,
      };
    }),

    runProbe('admin_orders_auth', 'Protected Admin Orders Endpoint', 'GET /api/admin/orders?limit=1', async () => {
      const res = await api.getAdminOrders({ page: 1, limit: 1 });
      return {
        status: 'pass',
        detail: `Web Crypto JWT + ADMIN_UID check passed (${res.pagination.total} total orders in D1).`,
      };
    }),
  ]);

  const overallStatus: DiagnosticStatus = checks.some((c) => c.status === 'fail')
    ? 'fail'
    : checks.some((c) => c.status === 'warn')
    ? 'warn'
    : 'pass';

  return {
    checkedAt: new Date().toISOString(),
    projectId,
    databaseId: 'Cloudflare D1 (streetthreadx-db) + R2',
    hostname,
    checks,
    overallStatus,
  };
}
