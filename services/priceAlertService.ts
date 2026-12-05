import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { PriceAlert, Product } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const COLLECTION_NAME = 'PriceAlerts';

export const priceAlertService = {
  /**
   * Creates or updates an active price drop alert subscription in the 'PriceAlerts' collection.
   */
  async subscribePriceAlert(params: {
    userEmail: string;
    userId?: string;
    product: Product;
    targetPrice: number;
  }): Promise<{ alert: PriceAlert; updatedExisting: boolean }> {
    const normalizedEmail = params.userEmail.trim().toLowerCase();
    const numericTarget = Number(params.targetPrice);

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('A valid logged-in customer email address is required.');
    }
    if (!params.product?.id) {
      throw new Error('Product reference is missing.');
    }
    if (isNaN(numericTarget) || numericTarget <= 0) {
      throw new Error('Target price must be greater than zero.');
    }
    if (numericTarget >= params.product.price) {
      throw new Error(`Target price must be below the current price (৳${params.product.price.toLocaleString()}).`);
    }

    const now = new Date().toISOString();

    // Check if user already has an ACTIVE alert for this product
    let existingSnap;
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        where('userEmail', '==', normalizedEmail),
        where('productId', '==', params.product.id)
      );
      existingSnap = await getDocs(q);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, COLLECTION_NAME);
    }

    const activeDoc = existingSnap.docs.find(d => d.data().status === 'ACTIVE');

    if (activeDoc) {
      const updates = {
        targetPrice: numericTarget,
        currentPrice: params.product.price,
        productName: params.product.name,
        productImage: params.product.images?.[0] || '',
        updatedAt: now
      };
      try {
        await updateDoc(doc(db, COLLECTION_NAME, activeDoc.id), updates);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION_NAME}/${activeDoc.id}`);
      }
      return {
        alert: {
          id: activeDoc.id,
          ...(activeDoc.data() as Omit<PriceAlert, 'id'>),
          ...updates
        },
        updatedExisting: true
      };
    }

    const newPayload: Omit<PriceAlert, 'id'> = {
      userEmail: normalizedEmail,
      ...(params.userId ? { userId: params.userId } : {}),
      productId: params.product.id,
      productName: params.product.name,
      productImage: params.product.images?.[0] || '',
      currentPrice: params.product.price,
      targetPrice: numericTarget,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now
    };

    try {
      const docRef = await addDoc(collection(db, COLLECTION_NAME), newPayload);
      return {
        alert: { id: docRef.id, ...newPayload },
        updatedExisting: false
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, COLLECTION_NAME);
    }
  },

  /**
   * Real-time listener for all price alerts belonging to the logged-in user.
   */
  subscribeToUserPriceAlerts(
    userEmail: string,
    callback: (alerts: PriceAlert[]) => void
  ): () => void {
    const normalizedEmail = userEmail.trim().toLowerCase();
    const currentUser = auth.currentUser;
    const authEmail = (currentUser?.email || '').trim().toLowerCase();
    if (!normalizedEmail || !currentUser || currentUser.isAnonymous || !currentUser.emailVerified || authEmail !== normalizedEmail) {
      callback([]);
      return () => {};
    }

    const q = query(
      collection(db, COLLECTION_NAME),
      where('userEmail', '==', normalizedEmail)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const list: PriceAlert[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as Omit<PriceAlert, 'id'>) });
        });
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        callback(list);
      },
      (error: any) => {
        if (
          error?.code === 'permission-denied' ||
          error?.code === 'unavailable' ||
          error?.code === 'cancelled' ||
          error?.name === 'AbortError' ||
          error?.message?.includes('offline')
        ) {
          callback([]);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      }
    );
  },

  /**
   * Removes/cancels an existing price drop alert subscription.
   */
  async removePriceAlert(alertId: string): Promise<void> {
    if (!alertId) return;
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, alertId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${COLLECTION_NAME}/${alertId}`);
    }
  },

  /**
   * Checks active alerts for a product after its price changes.
   * Dispatches email notifications for subscriptions whose target threshold has been met/exceeded (newPrice <= targetPrice)
   * and marks them as TRIGGERED.
   */
  async checkAndTriggerPriceDropAlerts(
    product: { id: string; name?: string; price?: number; images?: string[] },
    newPrice: number,
    previousPrice?: number
  ): Promise<number> {
    if (!product?.id || typeof newPrice !== 'number' || isNaN(newPrice)) return 0;

    let snap;
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        where('productId', '==', product.id),
        where('status', '==', 'ACTIVE')
      );
      snap = await getDocs(q);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME);
    }

    if (snap.empty) return 0;

    let triggeredCount = 0;
    const now = new Date().toISOString();

    for (const docSnap of snap.docs) {
      const alert = docSnap.data() as Omit<PriceAlert, 'id'>;
      // Trigger when new price is strictly below current subscription threshold (or <= targetPrice)
      if (newPrice <= alert.targetPrice && newPrice < (previousPrice ?? alert.currentPrice)) {
        try {
          await fetch('/api/notify-price-drop', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: alert.userEmail,
              productId: product.id,
              productName: product.name || alert.productName,
              productImage: product.images?.[0] || alert.productImage || '',
              oldPrice: previousPrice ?? alert.currentPrice,
              newPrice,
              targetPrice: alert.targetPrice
            })
          });

          await updateDoc(doc(db, COLLECTION_NAME, docSnap.id), {
            status: 'TRIGGERED',
            triggeredAt: now,
            notifiedPrice: newPrice,
            updatedAt: now
          });
          triggeredCount += 1;
        } catch (err) {
          console.error(`Failed to process price drop alert ${docSnap.id}:`, err);
        }
      }
    }

    return triggeredCount;
  }
};
