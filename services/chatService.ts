import { 
  collection, 
  doc, 
  setDoc, 
  addDoc, 
  query, 
  orderBy, 
  onSnapshot, 
  where, 
  serverTimestamp, 
  Timestamp,
  updateDoc,
  getDoc,
  limit
} from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { db, auth } from '../firebase';
import { ChatMessage, ChatSession, FirestoreTimestampLike } from '../types';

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
  }
}

function handleFirestoreError(error: any, operationType: OperationType, path: string | null) {
  const errMsg = error instanceof Error ? error.message : String(error);
  const isNetworkOrOffline = 
    errMsg.includes('offline') || 
    errMsg.includes('Could not reach Cloud Firestore backend') || 
    errMsg.includes('unavailable') || 
    errMsg.includes('signal is aborted') ||
    error?.name === 'AbortError' ||
    error?.code === 'cancelled' ||
    error?.code === 'aborted' ||
    error?.code === 'unavailable' || 
    error?.code === 'failed-precondition';

  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('Firestore Error details:', JSON.stringify(errInfo));
  
  if (isNetworkOrOffline) {
    console.warn(`Firestore network or offline state bypassed safely in ${operationType} on ${path}.`);
    return;
  }
  
  throw new Error(JSON.stringify(errInfo));
}

let authPromise: Promise<any> | null = null;
let anonymousAuthDisabled = (() => {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('stx_anon_auth_disabled') === '1';
  } catch {
    return false;
  }
})();

async function ensureAuth(retries = 2) {
  if (auth.currentUser) return auth.currentUser;
  if (anonymousAuthDisabled) return null;
  if (authPromise) return authPromise;

  authPromise = (async () => {
    for (let i = 0; i < retries; i++) {
      try {
        const result = await signInAnonymously(auth);
        return result.user;
      } catch (error: any) {
        const isNetworkError = error?.code === 'auth/network-request-failed';
        if (isNetworkError && i < retries - 1) {
          const delay = Math.pow(2, i) * 1000;
          await new Promise(r => setTimeout(r, delay));
          continue;
        }

        if (
          error?.code === 'auth/admin-restricted-operation' ||
          error?.code === 'auth/operation-not-allowed'
        ) {
          anonymousAuthDisabled = true;
          try {
            if (typeof sessionStorage !== 'undefined') {
              sessionStorage.setItem('stx_anon_auth_disabled', '1');
            }
          } catch {
            // Ignore restricted storage
          }
        } else {
          console.warn("Chat auth fallback:", error?.code || error?.message);
        }
        return null;
      }
    }
    return null;
  })();

  const finalUser = await authPromise;
  authPromise = null;
  return finalUser;
}

function sanitizeSessionId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `guest_${Date.now().toString(36)}`;
}

/**
 * Safely converts Firestore Timestamp instances, `{ seconds, nanoseconds }` plain objects,
 * `Date` instances, epoch numbers, or ISO strings into epoch milliseconds.
 */
export function toTimestampMillis(value: FirestoreTimestampLike | null | undefined): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'string') {
    if (!value.trim()) return 0;
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      const ms = value.toMillis();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof value.toDate === 'function') {
      const ms = value.toDate().getTime();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof value.seconds === 'number') {
      const nanos = typeof value.nanoseconds === 'number' ? value.nanoseconds : 0;
      return value.seconds * 1000 + Math.floor(nanos / 1_000_000);
    }
  }
  return 0;
}

export function formatChatMessageTime(
  timestamp?: FirestoreTimestampLike,
  createdAt?: FirestoreTimestampLike
): string {
  const ms = toTimestampMillis(createdAt) || toTimestampMillis(timestamp);
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export interface SendMessageResult {
  id: string;
  clientMsgId?: string;
  timestamp: string;
}

export const chatService = {
  // Start or get a session by explicit sessionId or email/guest identity
  async getOrCreateSession(email: string, name: string, explicitSessionId?: string): Promise<string> {
    const user = await ensureAuth();
    const sessionId = sanitizeSessionId(explicitSessionId || email);
    const sessionRef = doc(db, 'chatSessions', sessionId);

    let docSnap;
    let retries = 3;
    while (retries > 0) {
      try {
        docSnap = await getDoc(sessionRef);
        break;
      } catch (error: any) {
        const isOffline = error?.message?.includes('offline') || error?.code === 'unavailable';
        if (isOffline && retries > 1) {
          console.warn(`StreetThreadX: Firestore offline/unavailable. Retrying... (${retries - 1} left)`);
          retries--;
          await new Promise(r => setTimeout(r, 2000));
          continue;
        }
        handleFirestoreError(error, OperationType.GET, `chatSessions/${sessionId}`);
        return sessionId;
      }
    }

    try {
      const now = new Date().toISOString();
      if (!docSnap || !docSnap.exists()) {
        await setDoc(sessionRef, {
          id: sessionId,
          customerName: (name || 'GUEST').trim().slice(0, 120) || 'GUEST',
          customerEmail: (email || sessionId).trim().slice(0, 200),
          userId: user?.uid || null,
          status: 'ACTIVE',
          lastMessage: '',
          lastTimestamp: now,
          isPresenceActive: true,
          lastPresenceUpdate: now,
          lastReadAt: now
        });
      } else {
        // Update presence when re-joining
        await updateDoc(sessionRef, {
          isPresenceActive: true,
          lastPresenceUpdate: now
        });
      }
      return sessionId;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `chatSessions/${sessionId}`);
      return sessionId;
    }
  },

  async sendMessage(
    sessionId: string,
    message: Omit<ChatMessage, 'id' | 'timestamp'>
  ): Promise<SendMessageResult> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('You appear to be offline. Tap to retry when connected.');
    }

    await ensureAuth().catch(() => null);

    const safeSessionId = sanitizeSessionId(sessionId);
    const messagesRef = collection(db, 'chatSessions', safeSessionId, 'messages');
    const sessionRef = doc(db, 'chatSessions', safeSessionId);

    const timestamp = new Date().toISOString();
    const safeText = (message.text || '...').slice(0, 3000);
    const newMessage: Record<string, any> = {
      senderId: (message.senderId || 'customer-1').slice(0, 128),
      senderName: (message.senderName || 'GUEST').slice(0, 120),
      text: safeText,
      isAdmin: Boolean(message.isAdmin),
      timestamp,
      createdAt: serverTimestamp()
    };

    if (message.clientMsgId) {
      newMessage.clientMsgId = message.clientMsgId.slice(0, 128);
    }

    if (message.image && message.image.length <= 900000) {
      newMessage.image = message.image;
    }

    try {
      const isCustomerMessage = !message.isAdmin && message.senderId !== 'ai-stylist';
      const docRef = await addDoc(messagesRef, newMessage);
      try {
        await updateDoc(sessionRef, {
          lastMessage: safeText,
          lastTimestamp: timestamp,
          isPresenceActive: true,
          lastPresenceUpdate: timestamp,
          ...(isCustomerMessage ? { lastCustomerMessageAt: serverTimestamp() } : {}),
        });
      } catch (metaError: any) {
        // Best-effort metadata sync if parent session wasn't created yet
        if (metaError?.code === 'not-found') {
          await setDoc(sessionRef, {
            id: safeSessionId,
            customerName: (message.senderName || 'GUEST').slice(0, 120),
            customerEmail: safeSessionId,
            userId: auth.currentUser?.uid || null,
            status: 'ACTIVE',
            lastMessage: safeText,
            lastTimestamp: timestamp,
            isPresenceActive: true,
            lastPresenceUpdate: timestamp,
            lastReadAt: message.isAdmin ? '1970-01-01T00:00:01.000Z' : timestamp,
            ...(isCustomerMessage ? { lastCustomerMessageAt: serverTimestamp() } : {}),
          });
        }
      }
      return {
        id: docRef.id,
        clientMsgId: message.clientMsgId,
        timestamp
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `chatSessions/${safeSessionId}/messages`);
      throw error;
    }
  },

  subscribeToSession(sessionId: string, callback: (session: ChatSession | null) => void) {
    let unsubscribe = () => {};
    let isSubscribed = false;
    let isDisposed = false;
    const safeSessionId = sanitizeSessionId(sessionId);
    const sessionRef = doc(db, 'chatSessions', safeSessionId);

    const setupSnapshot = () => {
      if (isDisposed || isSubscribed) return;
      isSubscribed = true;
      unsubscribe = onSnapshot(sessionRef, (docSnap) => {
        if (docSnap.exists()) {
          callback({ id: docSnap.id, ...docSnap.data(), messages: [] } as ChatSession);
        } else {
          callback(null);
        }
      }, (error) => {
        // Don't throw for guests who haven't initialized yet
        console.warn("Session subscription warning:", error.message);
      });
    };

    if (safeSessionId.startsWith('guest_') || auth.currentUser) {
      setupSnapshot();
    } else {
      ensureAuth()
        .then(setupSnapshot)
        .catch(() => {
          setupSnapshot();
        });
    }

    return () => {
      isDisposed = true;
      unsubscribe();
    };
  },

  subscribeToMessages(sessionId: string, callback: (messages: ChatMessage[]) => void) {
    let unsubscribe = () => {};
    let isSubscribed = false;
    let isDisposed = false;
    const safeSessionId = sanitizeSessionId(sessionId);
    const messagesRef = collection(db, 'chatSessions', safeSessionId, 'messages');
    const q = query(messagesRef, orderBy('timestamp', 'desc'), limit(100));

    const setupSnapshot = () => {
      if (isDisposed || isSubscribed) return;
      isSubscribed = true;
      unsubscribe = onSnapshot(q, (snapshot) => {
        const messages = snapshot.docs
          .map(docSnap => ({ id: docSnap.id, ...docSnap.data() } as ChatMessage))
          .reverse();
        callback(messages);
      }, (error: any) => {
        if (error?.name === 'AbortError' || error?.code === 'cancelled' || error?.message?.includes('signal is aborted')) {
          return;
        }
        // If the parent session doesn't exist yet, we'll get a permission error in strict rules.
        // We should handle this more gracefully to avoid console noise for uninitialized chats.
        if (error?.message?.includes('insufficient permissions')) {
          console.warn("Chat Messages sync: insufficient permissions (likely session not yet created)");
          callback([]);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, `chatSessions/${safeSessionId}/messages`);
      });
    };

    if (safeSessionId.startsWith('guest_') || auth.currentUser) {
      setupSnapshot();
    } else {
      ensureAuth()
        .then(setupSnapshot)
        .catch(() => {
          setupSnapshot();
        });
    }

    return () => {
      isDisposed = true;
      unsubscribe();
    };
  },

  subscribeToSessions(callback: (sessions: ChatSession[]) => void) {
    let unsubscribe = () => {};
    let isSubscribed = false;
    let isDisposed = false;
    const sessionsRef = collection(db, 'chatSessions');
    const q = query(sessionsRef, orderBy('lastTimestamp', 'desc'));

    const setupSnapshot = () => {
      if (isDisposed || isSubscribed) return;
      isSubscribed = true;
      unsubscribe = onSnapshot(q, (snapshot) => {
        const sessions = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data(), messages: [] } as ChatSession));
        callback(sessions);
      }, (error: any) => {
        if (error?.name === 'AbortError' || error?.code === 'cancelled' || error?.message?.includes('signal is aborted')) {
          return;
        }
        if (error?.message?.includes('insufficient permissions')) {
          console.warn("Admin Chat Sessions sync: insufficient permissions");
          callback([]);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'chatSessions');
      });
    };

    ensureAuth()
      .then(setupSnapshot)
      .catch(() => {
        console.warn("Auth failed, subscribing to sessions anyway");
        setupSnapshot();
      });

    return () => {
      isDisposed = true;
      unsubscribe();
    };
  },

  async updatePresence(sessionId: string, isActive: boolean) {
    const safeSessionId = sanitizeSessionId(sessionId);
    const sessionRef = doc(db, 'chatSessions', safeSessionId);
    try {
      await updateDoc(sessionRef, {
        isPresenceActive: isActive,
        lastPresenceUpdate: new Date().toISOString()
      });
    } catch (error) {
      // Ignore presence update errors to prevent crashing
      console.warn("Presence update failed", error);
    }
  },

  async markSessionAsRead(sessionId: string, lastReadAtIso?: string) {
    const safeSessionId = sanitizeSessionId(sessionId);
    const sessionRef = doc(db, 'chatSessions', safeSessionId);
    try {
      await updateDoc(sessionRef, {
        lastReadAt: lastReadAtIso || new Date().toISOString()
      });
    } catch (error: any) {
      // Ignore not-found/offline read cursor errors since localStorage tracks fallback state
      if (error?.code !== 'not-found') {
        console.warn("Read-state update skipped:", error?.message || error);
      }
    }
  },

  async submitRating(sessionId: string, rating: number, feedbackText: string = '') {
    const safeSessionId = sanitizeSessionId(sessionId);
    const sessionRef = doc(db, 'chatSessions', safeSessionId);
    try {
      await updateDoc(sessionRef, {
        rating,
        feedbackText,
        ratedAt: new Date().toISOString()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `chatSessions/${safeSessionId}`);
    }
  },

  async closeSession(sessionId: string) {
    const safeSessionId = sanitizeSessionId(sessionId);
    const sessionRef = doc(db, 'chatSessions', safeSessionId);
    try {
      await updateDoc(sessionRef, {
        status: 'CLOSED',
        isPresenceActive: false
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `chatSessions/${safeSessionId}`);
    }
  }
};
