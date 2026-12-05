// Root compatibility shim for optional legacy admin/auxiliary modules.
// Core Cloudflare Pages storefront & /admin routes import directly from `./src/lib/firebase` (Auth-only)
// and `./src/services/api` (Cloudflare D1 + R2) so the main storefront bundle never loads Firestore.

import {
  initializeFirestore,
  getFirestore,
  Firestore,
  FirestoreSettings,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { app, firebaseConfig } from './src/lib/firebase';

export * from './src/lib/firebase';

const firestoreDbId = (firebaseConfig as any).firestoreDatabaseId || '(default)';

let dbInstance: Firestore;
try {
  // Force XHR long-polling (`experimentalForceLongPolling: true`) with `useFetchStreams: false`:
  // 1. Avoids WebChannel's 10s+ buffering-proxy detection hang behind Cloud Run/CDN proxies,
  //    which triggers `Backend didn't respond within 10 seconds` / `the client is offline`.
  // 2. Uses XHR instead of Fetch+AbortController, preventing `AbortError: signal is aborted without reason`.
  const settings = {
    experimentalForceLongPolling: true,
    experimentalLongPollingOptions: { timeoutSeconds: 15 },
    useFetchStreams: false,
  } as FirestoreSettings & { useFetchStreams?: boolean };
  dbInstance = initializeFirestore(app, settings, firestoreDbId);
} catch {
  dbInstance = getFirestore(app, firestoreDbId);
}

export const db = dbInstance;
export const storage = getStorage(app);

let connectionChecked = false;
export async function testConnection(): Promise<void> {
  if (connectionChecked || typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      // Retry once after a short delay in case the first long-polling handshake is still settling
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (retryError) {
        if (retryError instanceof Error && retryError.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}
