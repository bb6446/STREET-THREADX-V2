// Root compatibility shim for optional legacy admin/auxiliary modules.
// Core Cloudflare Pages storefront & /admin routes import directly from `./src/lib/firebase` (Auth-only)
// and `./src/services/api` (Cloudflare D1 + R2) so the main storefront bundle never loads Firestore.

import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { app, firebaseConfig } from './src/lib/firebase';

export * from './src/lib/firebase';

const firestoreDbId = (firebaseConfig as any).firestoreDatabaseId || '(default)';
export const db = getFirestore(app, firestoreDbId);
export const storage = getStorage(app);
