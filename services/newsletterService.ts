import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { NewsletterSubscription } from '../types';

export const NEWSLETTER_STORAGE_KEY = 'street_threadx_newsletter_popup_v1';
export const NEWSLETTER_SESSION_KEY = 'street_threadx_newsletter_popup_shown_session';
const DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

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

function handleFirestoreError(error: any, operationType: OperationType, path: string | null) {
  const errMsg = error instanceof Error ? error.message : String(error);
  const isNetworkOrOffline =
    errMsg.includes('offline') ||
    errMsg.includes('Could not reach Cloud Firestore backend') ||
    errMsg.includes('unavailable') ||
    error?.code === 'unavailable' ||
    error?.code === 'failed-precondition';

  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error details:', JSON.stringify(errInfo));

  if (isNetworkOrOffline) {
    console.warn(`Firestore network or offline state bypassed safely in ${operationType} on ${path}.`);
    return;
  }

  throw new Error(JSON.stringify(errInfo));
}

export function markBrowserNewsletterSubscribed(email: string): void {
  try {
    localStorage.setItem(
      NEWSLETTER_STORAGE_KEY,
      JSON.stringify({
        status: 'subscribed',
        email: email.trim().toLowerCase(),
        timestamp: Date.now(),
      })
    );
    sessionStorage.setItem(NEWSLETTER_SESSION_KEY, '1');
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function markBrowserNewsletterDismissed(): void {
  try {
    const existingRaw = localStorage.getItem(NEWSLETTER_STORAGE_KEY);
    if (existingRaw) {
      const existing = JSON.parse(existingRaw);
      if (existing?.status === 'subscribed') {
        sessionStorage.setItem(NEWSLETTER_SESSION_KEY, '1');
        return;
      }
    }
    localStorage.setItem(
      NEWSLETTER_STORAGE_KEY,
      JSON.stringify({
        status: 'dismissed',
        timestamp: Date.now(),
      })
    );
    sessionStorage.setItem(NEWSLETTER_SESSION_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function markNewsletterShownInSession(): void {
  try {
    sessionStorage.setItem(NEWSLETTER_SESSION_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function shouldAutoShowNewsletterPopup(isReturningVisitor: boolean): boolean {
  if (isReturningVisitor) return false;
  try {
    if (sessionStorage.getItem(NEWSLETTER_SESSION_KEY) === '1') {
      return false;
    }
    const raw = localStorage.getItem(NEWSLETTER_STORAGE_KEY);
    if (!raw) return true;
    const parsed = JSON.parse(raw);
    if (parsed?.status === 'subscribed') return false;
    if (
      parsed?.status === 'dismissed' &&
      typeof parsed?.timestamp === 'number' &&
      Date.now() - parsed.timestamp < DISMISS_COOLDOWN_MS
    ) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

export interface SubscribeOptions {
  source?: 'homepage_popup' | 'footer';
  welcomeCode?: string;
}

export interface SubscribeResult {
  success: boolean;
  message: string;
  alreadySubscribed?: boolean;
  welcomeCode?: string;
}

/**
 * Service to handle customer newsletter subscriptions & marketing lead list in Firestore
 */
export const newsletterService = {
  /**
   * Subscribes an email to the 'newsletters' collection.
   */
  async subscribeEmail(email: string, options?: SubscribeOptions): Promise<SubscribeResult> {
    const trimmedEmail = email.trim().toLowerCase().slice(0, 200);
    const source: 'homepage_popup' | 'footer' = options?.source || 'footer';
    const welcomeCode = (options?.welcomeCode || 'WELCOME100').trim().slice(0, 32);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (trimmedEmail.length < 3 || !emailRegex.test(trimmedEmail)) {
      return { success: false, message: 'Please enter a valid e-mail address.' };
    }

    try {
      // Step 1: Check existing subscription
      let querySnapshot;
      try {
        const q = query(collection(db, 'newsletters'), where('email', '==', trimmedEmail));
        querySnapshot = await getDocs(q);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'newsletters');
        throw err;
      }

      const nowIso = new Date().toISOString();

      if (!querySnapshot.empty) {
        const foundDoc = querySnapshot.docs[0];
        const subscriptionData = foundDoc.data();

        if (subscriptionData.status === 'active') {
          markBrowserNewsletterSubscribed(trimmedEmail);
          return {
            success: true,
            message: 'You are already subscribed to our marketing newsletter list!',
            alreadySubscribed: true,
            welcomeCode: subscriptionData.welcomeCode || welcomeCode,
          };
        } else {
          // Re-subscribe if previously unsubscribed
          try {
            await updateDoc(doc(db, 'newsletters', foundDoc.id), {
              status: 'active',
              subscribedAt: nowIso,
              updatedAt: nowIso,
              source,
              welcomeCode,
            });
            markBrowserNewsletterSubscribed(trimmedEmail);
            return {
              success: true,
              message: 'Welcome back! Your subscription is active again.',
              alreadySubscribed: false,
              welcomeCode,
            };
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `newsletters/${foundDoc.id}`);
            throw err;
          }
        }
      }

      // Step 2: Create new marketing lead record in Firestore
      try {
        await addDoc(collection(db, 'newsletters'), {
          email: trimmedEmail,
          subscribedAt: nowIso,
          status: 'active',
          source,
          welcomeCode,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'newsletters');
        throw err;
      }

      markBrowserNewsletterSubscribed(trimmedEmail);
      return {
        success: true,
        message: 'Successfully subscribed! Thank you for joining STREET THREADX.',
        alreadySubscribed: false,
        welcomeCode,
      };
    } catch (error: any) {
      console.error('Error in subscribeEmail:', error);
      return {
        success: false,
        message: 'Unable to save your subscription right now. Please try again shortly.',
      };
    }
  },

  /**
   * Retrieves all newsletter subscribers for marketing dashboard usage.
   */
  async getAllSubscribers(): Promise<NewsletterSubscription[]> {
    try {
      const querySnapshot = await getDocs(collection(db, 'newsletters'));
      const list: NewsletterSubscription[] = [];
      querySnapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          email: data.email || '',
          subscribedAt: data.subscribedAt || '',
          status: data.status || 'active',
          source: data.source,
          welcomeCode: data.welcomeCode,
          updatedAt: data.updatedAt,
        });
      });
      return list.sort((a, b) => (b.subscribedAt || '').localeCompare(a.subscribedAt || ''));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'newsletters');
      return [];
    }
  },

  /**
   * Subscribes in real-time to the Firestore 'newsletters' collection for the admin marketing lead list.
   */
  subscribeToSubscribers(
    callback: (leads: NewsletterSubscription[]) => void,
    onError?: (error: unknown) => void
  ): Unsubscribe {
    return onSnapshot(
      collection(db, 'newsletters'),
      (snapshot) => {
        const leads: NewsletterSubscription[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          leads.push({
            id: docSnap.id,
            email: data.email || '',
            subscribedAt: data.subscribedAt || '',
            status: data.status || 'active',
            source: data.source,
            welcomeCode: data.welcomeCode,
            updatedAt: data.updatedAt,
          });
        });
        leads.sort((a, b) => (b.subscribedAt || '').localeCompare(a.subscribedAt || ''));
        callback(leads);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'newsletters');
        } catch (wrapped) {
          onError?.(wrapped);
        }
      }
    );
  },

  /**
   * Toggles a lead's subscription status ('active' | 'unsubscribed').
   */
  async updateSubscriberStatus(id: string, status: 'active' | 'unsubscribed'): Promise<void> {
    try {
      await updateDoc(doc(db, 'newsletters', id), {
        status,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `newsletters/${id}`);
    }
  },

  /**
   * Removes a subscriber record from Firestore.
   */
  async deleteSubscriber(id: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'newsletters', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `newsletters/${id}`);
    }
  },
};
