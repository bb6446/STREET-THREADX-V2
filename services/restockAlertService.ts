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
import { Product, RestockAlert } from '../types';
import { OperationType } from './priceAlertService';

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

const COLLECTION_NAME = 'RestockAlerts';

// Volumetric bounds synced verbatim with firebase-blueprint.json
const MAX_EMAIL_LEN = 200;
const MAX_ID_LEN = 128;
const MAX_NAME_LEN = 200;
const MAX_IMAGE_LEN = 1000;
const MAX_SIZE_LEN = 32;
const MAX_COLOR_LEN = 64;

/**
 * Resolves available stock for a specific size (and optional color) on a product.
 * Falls back to overall product.stock when variant-level stock is unavailable.
 */
export function getSizeStock(product: Product | null | undefined, size: string, color?: string): number {
  if (!product) return 0;
  if ((product.stock ?? 0) <= 0) return 0;

  if (product.variants && product.variants.length > 0 && size) {
    if (color) {
      const exactMatch = product.variants.find(
        v => v.size === size && v.color?.toLowerCase() === color.toLowerCase()
      );
      if (exactMatch) return Math.max(0, Number(exactMatch.stock ?? 0));
    }

    const sizeMatches = product.variants.filter(v => v.size === size);
    if (sizeMatches.length > 0) {
      return Math.max(0, ...sizeMatches.map(v => Number(v.stock ?? 0)));
    }
  }

  return Math.max(0, Number(product.stock ?? 0));
}

/**
 * Returns all sizes on a product that currently have zero stock.
 */
export function getOutOfStockSizes(product: Product | null | undefined, color?: string): string[] {
  if (!product) return [];
  const sizes = product.sizes && product.sizes.length > 0 ? product.sizes : ['One Size'];
  return sizes.filter(size => getSizeStock(product, size, color) <= 0);
}

export const restockAlertService = {
  getSizeStock,
  getOutOfStockSizes,

  /**
   * Creates or refreshes an active size-specific restock alert subscription in 'RestockAlerts'.
   */
  async subscribeRestockAlert(params: {
    userEmail: string;
    userId?: string;
    product: Product;
    size: string;
    color?: string;
  }): Promise<{ alert: RestockAlert; updatedExisting: boolean }> {
    const normalizedEmail = params.userEmail.trim().toLowerCase().slice(0, MAX_EMAIL_LEN);
    const normalizedSize = params.size.trim().slice(0, MAX_SIZE_LEN);
    const normalizedColor = params.color ? params.color.trim().slice(0, MAX_COLOR_LEN) : '';
    const productId = (params.product?.id || '').trim().slice(0, MAX_ID_LEN);

    if (!normalizedEmail || normalizedEmail.length < 4 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Please enter a valid email address for restock notifications.');
    }
    if (!productId) {
      throw new Error('Product reference is missing.');
    }
    if (!normalizedSize) {
      throw new Error('Please choose a size to watch for restock.');
    }

    const now = new Date().toISOString();
    const productName = (params.product.name || 'Product').slice(0, MAX_NAME_LEN);
    const productImage = (params.product.images?.[0] || '').slice(0, MAX_IMAGE_LEN);

    let existingSnap;
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        where('userEmail', '==', normalizedEmail),
        where('productId', '==', productId)
      );
      existingSnap = await getDocs(q);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, COLLECTION_NAME);
    }

    const activeDoc = existingSnap.docs.find((d) => {
      const data = d.data();
      return data.status === 'ACTIVE' && String(data.size || '') === normalizedSize;
    });

    if (activeDoc) {
      const updates: Record<string, any> = {
        productName,
        productImage,
        updatedAt: now,
        ...(normalizedColor ? { color: normalizedColor } : {})
      };
      try {
        await updateDoc(doc(db, COLLECTION_NAME, activeDoc.id), updates);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `${COLLECTION_NAME}/${activeDoc.id}`);
      }
      return {
        alert: {
          id: activeDoc.id,
          ...(activeDoc.data() as Omit<RestockAlert, 'id'>),
          ...updates
        },
        updatedExisting: true
      };
    }

    const newPayload: Omit<RestockAlert, 'id'> = {
      userEmail: normalizedEmail,
      ...(params.userId ? { userId: params.userId.slice(0, MAX_ID_LEN) } : {}),
      productId,
      productName,
      ...(productImage ? { productImage } : {}),
      size: normalizedSize,
      ...(normalizedColor ? { color: normalizedColor } : {}),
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
   * Real-time listener for all size restock alerts belonging to an email address.
   */
  subscribeToUserRestockAlerts(
    userEmail: string,
    callback: (alerts: RestockAlert[]) => void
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
        const list: RestockAlert[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as Omit<RestockAlert, 'id'>) });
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
   * Deletes an existing restock alert preference from Firestore.
   */
  async removeRestockAlert(alertId: string): Promise<void> {
    if (!alertId) return;
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, alertId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${COLLECTION_NAME}/${alertId}`);
    }
  },

  /**
   * Checks active RestockAlerts for a product after an inventory update.
   * Sends back-in-stock email notifications for any watched size that moved from 0 to > 0 stock,
   * and marks those alerts as NOTIFIED.
   */
  async checkAndTriggerRestockAlerts(
    updatedProduct: Product,
    previousProduct?: Product | null
  ): Promise<number> {
    if (!updatedProduct?.id || (updatedProduct.stock ?? 0) <= 0) return 0;

    let snap;
    try {
      const q = query(
        collection(db, COLLECTION_NAME),
        where('productId', '==', updatedProduct.id),
        where('status', '==', 'ACTIVE')
      );
      snap = await getDocs(q);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME);
    }

    if (snap.empty) return 0;

    let notifiedCount = 0;
    const now = new Date().toISOString();

    for (const docSnap of snap.docs) {
      const alert = docSnap.data() as Omit<RestockAlert, 'id'>;
      const newSizeQty = getSizeStock(updatedProduct, alert.size, alert.color);
      const prevSizeQty = previousProduct ? getSizeStock(previousProduct, alert.size, alert.color) : 0;

      if (newSizeQty > 0 && prevSizeQty <= 0) {
        try {
          await fetch('/api/notify-restock', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: alert.userEmail,
              productId: updatedProduct.id,
              productName: updatedProduct.name || alert.productName,
              productImage: updatedProduct.images?.[0] || alert.productImage || '',
              size: alert.size,
              color: alert.color,
              price: updatedProduct.price,
              restockedQty: newSizeQty
            })
          });

          await updateDoc(doc(db, COLLECTION_NAME, docSnap.id), {
            status: 'NOTIFIED',
            notifiedAt: now,
            restockedQty: newSizeQty,
            updatedAt: now
          });
          notifiedCount += 1;
        } catch (err) {
          console.error(`Failed to process restock alert ${docSnap.id}:`, err);
        }
      }
    }

    return notifiedCount;
  }
};
