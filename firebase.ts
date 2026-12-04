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
  // Disable Fetch streaming transport in WebChannel (`useFetchStreams: false`) so Firestore uses
  // XHR instead of Fetch+AbortController, preventing `AbortError: signal is aborted without reason`
  // when listeners unsubscribe or proxies close long-lived streams.
  const settings = {
    experimentalAutoDetectLongPolling: true,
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
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}
