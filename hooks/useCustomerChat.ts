import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChatMessage, ChatSession } from '../types';
import { chatService, toTimestampMillis } from '../services/chatService';

/**
 * Assumptions & Firestore Schema Mapping for STREET THREADX Customer Chat:
 * - Parent session document: `chatSessions/{sessionId}`
 *   - Guest scoping: `guest_{token}` (persisted in localStorage)
 *   - Authenticated scoping: `user_{uid}` (bound to Firebase Auth UID)
 *   - Read-state field: `lastReadAt` (ISO timestamp string, also mirrored to `localStorage`)
 * - Message subcollection: `chatSessions/{sessionId}/messages/{messageId}`
 *   - `clientMsgId` is persisted with each customer write so optimistic local messages
 *     reconcile 1:1 with Firestore `onSnapshot` documents without duplicate bubbles.
 *   - `timestamp` (ISO string) + `createdAt` (Firestore serverTimestamp) are both normalized
 *     safely via `toTimestampMillis`.
 */

const LAST_READ_STORAGE_PREFIX = 'street_threadx_chat_last_read_';

function createClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cmsg_${crypto.randomUUID()}`;
  }
  return `cmsg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readStoredLastReadMs(sessionId: string): number {
  if (!sessionId || typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(`${LAST_READ_STORAGE_PREFIX}${sessionId}`);
    return toTimestampMillis(raw);
  } catch {
    return 0;
  }
}

function writeStoredLastReadMs(sessionId: string, ms: number): void {
  if (!sessionId || typeof window === 'undefined' || ms <= 0) return;
  try {
    window.localStorage.setItem(`${LAST_READ_STORAGE_PREFIX}${sessionId}`, new Date(ms).toISOString());
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export interface UseCustomerChatOptions {
  sessionId: string;
  identity: string;
  customerName: string;
  senderId: string;
  isOpen: boolean;
  isDisabled?: boolean;
  onSessionUpdate?: (session: ChatSession | null) => void;
  onCustomerMessageSent?: (
    text: string,
    image: string | undefined,
    sessionId: string,
    recentHistory: ChatMessage[]
  ) => void;
}

export interface UseCustomerChatResult {
  session: ChatSession | null;
  messages: ChatMessage[];
  unreadCount: number;
  failedCount: number;
  lastReadAtMs: number;
  isSessionReady: boolean;
  sendMessage: (text: string, image?: string) => Promise<boolean>;
  retryMessage: (clientMsgId: string) => Promise<boolean>;
  retryAllFailed: () => Promise<void>;
  markAsRead: () => void;
}

export function useCustomerChat({
  sessionId,
  identity,
  customerName,
  senderId,
  isOpen,
  isDisabled = false,
  onSessionUpdate,
  onCustomerMessageSent,
}: UseCustomerChatOptions): UseCustomerChatResult {
  const [session, setSession] = useState<ChatSession | null>(null);
  const [serverMessages, setServerMessages] = useState<ChatMessage[]>([]);
  const [optimisticMessages, setOptimisticMessages] = useState<ChatMessage[]>([]);
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [localLastReadMs, setLocalLastReadMs] = useState<number>(() => readStoredLastReadMs(sessionId));

  // Tracks IDs present during the initial snapshot when a brand-new visitor has no prior `lastReadAt`.
  // Any non-user message arriving *after* initial load (or with timestamp > lastReadAt) increments unreadCount.
  const initialSnapshotDoneRef = useRef(false);
  const baselineMessageIdsRef = useRef<Set<string>>(new Set());
  const sessionExistsRef = useRef(false);
  const sessionInitPromiseRef = useRef<Promise<string> | null>(null);
  const markReadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedReadMsRef = useRef<number>(0);
  const serverMessagesRef = useRef<ChatMessage[]>([]);
  const onSessionUpdateRef = useRef(onSessionUpdate);
  const onCustomerMessageSentRef = useRef(onCustomerMessageSent);

  useEffect(() => {
    onSessionUpdateRef.current = onSessionUpdate;
  }, [onSessionUpdate]);

  useEffect(() => {
    onCustomerMessageSentRef.current = onCustomerMessageSent;
  }, [onCustomerMessageSent]);

  useEffect(() => {
    serverMessagesRef.current = serverMessages;
  }, [serverMessages]);

  // Reset per-session state cleanly when sessionId switches (e.g., guest -> logged-in user)
  useEffect(() => {
    initialSnapshotDoneRef.current = false;
    baselineMessageIdsRef.current = new Set();
    sessionExistsRef.current = false;
    sessionInitPromiseRef.current = null;
    setSession(null);
    setServerMessages([]);
    setOptimisticMessages([]);
    setIsSessionReady(false);
    const stored = readStoredLastReadMs(sessionId);
    setLocalLastReadMs(stored);
    lastSyncedReadMsRef.current = stored;
  }, [sessionId]);

  // 1. Always-on read-only Firestore listeners (when not in admin mode) so unread count updates
  //    in real time even while the chat drawer is closed. Cleaned up strictly on unmount/session change.
  useEffect(() => {
    if (isDisabled || !sessionId) return;

    const unsubscribeSession = chatService.subscribeToSession(sessionId, (incomingSession) => {
      sessionExistsRef.current = Boolean(incomingSession);
      setSession(incomingSession);
      if (incomingSession?.lastReadAt) {
        const remoteMs = toTimestampMillis(incomingSession.lastReadAt);
        if (remoteMs > 0) {
          lastSyncedReadMsRef.current = Math.max(lastSyncedReadMsRef.current, remoteMs);
          setLocalLastReadMs((prev) => {
            const next = Math.max(prev, remoteMs);
            writeStoredLastReadMs(sessionId, next);
            return next;
          });
        }
      }
      onSessionUpdateRef.current?.(incomingSession);
    });

    const unsubscribeMessages = chatService.subscribeToMessages(sessionId, (incomingMessages) => {
      const normalized = incomingMessages.map((msg) => ({
        ...msg,
        status: 'sent' as const,
      }));

      if (!initialSnapshotDoneRef.current) {
        baselineMessageIdsRef.current = new Set(normalized.map((m) => m.id));
        initialSnapshotDoneRef.current = true;
      }

      setServerMessages(normalized);

      // Reconcile optimistic queue: drop any optimistic message whose `clientMsgId` or `serverId`
      // has arrived from Firestore `onSnapshot` so no duplicate bubbles appear.
      setOptimisticMessages((prev) =>
        prev.filter((opt) => {
          const matched = normalized.some(
            (srv) =>
              (opt.clientMsgId && srv.clientMsgId === opt.clientMsgId) ||
              (opt.serverId && srv.id === opt.serverId) ||
              srv.id === opt.id
          );
          return !matched;
        })
      );
    });

    return () => {
      unsubscribeSession();
      unsubscribeMessages();
    };
  }, [sessionId, isDisabled]);

  const ensureSessionCreated = useCallback(async () => {
    if (!sessionId) return '';
    if (sessionExistsRef.current) return sessionId;
    if (sessionInitPromiseRef.current) return sessionInitPromiseRef.current;

    const pending = chatService
      .getOrCreateSession(identity || sessionId, customerName || 'GUEST_CONTACT', sessionId)
      .then((resolvedId) => {
        sessionExistsRef.current = true;
        return resolvedId;
      })
      .finally(() => {
        sessionInitPromiseRef.current = null;
      });

    sessionInitPromiseRef.current = pending;
    return pending;
  }, [sessionId, identity, customerName]);

  // 2. Active session initialization & presence heartbeat ONLY when the chat drawer is open
  //    (avoids creating empty Firestore chatSessions for visitors who never open support chat).
  useEffect(() => {
    if (isDisabled || !isOpen || !sessionId) {
      setIsSessionReady(false);
      return;
    }

    let isActive = true;

    ensureSessionCreated()
      .then(() => {
        if (!isActive) return;
        setIsSessionReady(true);
        chatService.updatePresence(sessionId, true);
      })
      .catch((err) => {
        console.error('Failed to initialize chat session', err);
      });

    const presenceInterval = setInterval(() => {
      if (sessionExistsRef.current) {
        chatService.updatePresence(sessionId, true);
      }
    }, 30000);

    return () => {
      isActive = false;
      clearInterval(presenceInterval);
      if (sessionExistsRef.current) {
        chatService.updatePresence(sessionId, false);
      }
    };
  }, [isOpen, sessionId, isDisabled, ensureSessionCreated]);

  // Merged chronological message list (confirmed Firestore docs + pending/failed optimistic items)
  const messages = useMemo(() => {
    const confirmedClientIds = new Set(
      serverMessages.map((m) => m.clientMsgId).filter((v): v is string => Boolean(v))
    );
    const confirmedDocIds = new Set(serverMessages.map((m) => m.id));

    const remainingOptimistic = optimisticMessages.filter((opt) => {
      if (opt.clientMsgId && confirmedClientIds.has(opt.clientMsgId)) return false;
      if (opt.serverId && confirmedDocIds.has(opt.serverId)) return false;
      return true;
    });

    const combined = [...serverMessages, ...remainingOptimistic];
    combined.sort((a, b) => {
      const aMs = toTimestampMillis(a.createdAt) || toTimestampMillis(a.timestamp);
      const bMs = toTimestampMillis(b.createdAt) || toTimestampMillis(b.timestamp);
      return aMs - bMs;
    });
    return combined;
  }, [serverMessages, optimisticMessages]);

  const failedCount = useMemo(
    () => messages.filter((m) => !m.isAdmin && m.status === 'failed').length,
    [messages]
  );

  // Effective `lastReadAt` timestamp in milliseconds (max of Firestore session field and localStorage fallback)
  const lastReadAtMs = useMemo(() => {
    const remoteMs = toTimestampMillis(session?.lastReadAt);
    return Math.max(localLastReadMs, remoteMs);
  }, [localLastReadMs, session?.lastReadAt]);

  // 3. Unread counter: counts incoming non-user (`isAdmin === true`) messages newer than `lastReadAtMs`
  //    (or arriving after initial snapshot when no prior `lastReadAt` exists).
  const unreadCount = useMemo(() => {
    if (isOpen) return 0;
    return serverMessages.reduce((count, msg) => {
      if (!msg.isAdmin) return count;
      const msgMs = toTimestampMillis(msg.createdAt) || toTimestampMillis(msg.timestamp);
      if (lastReadAtMs > 0) {
        return msgMs > lastReadAtMs ? count + 1 : count;
      }
      // Fallback when no lastReadAt exists yet: only count messages arriving after initial load
      if (initialSnapshotDoneRef.current && !baselineMessageIdsRef.current.has(msg.id)) {
        return count + 1;
      }
      return count;
    }, 0);
  }, [isOpen, serverMessages, lastReadAtMs]);

  // 4. Debounced & idempotent read-state updater: marks thread read on open or focus when needed.
  const markAsRead = useCallback(() => {
    if (!sessionId || isDisabled) return;

    const latestAdminMsgMs = serverMessages.reduce((maxMs, msg) => {
      if (!msg.isAdmin) return maxMs;
      const msgMs = toTimestampMillis(msg.createdAt) || toTimestampMillis(msg.timestamp);
      return Math.max(maxMs, msgMs);
    }, 0);

    const targetReadMs = Math.max(Date.now(), latestAdminMsgMs);
    const hasUnread =
      (latestAdminMsgMs > 0 && latestAdminMsgMs > lastReadAtMs) ||
      (lastReadAtMs === 0 && serverMessages.some((m) => m.isAdmin));

    // Always update local state immediately so any badge clears instantaneously on open
    if (hasUnread || lastReadAtMs === 0) {
      setLocalLastReadMs((prev) => {
        const next = Math.max(prev, targetReadMs);
        writeStoredLastReadMs(sessionId, next);
        return next;
      });
    }

    // Only write `lastReadAt` to Firestore once the parent session document exists and needs syncing
    if (!sessionExistsRef.current) return;
    if (!hasUnread && lastSyncedReadMsRef.current > 0) return;
    if (latestAdminMsgMs > 0 && lastSyncedReadMsRef.current >= latestAdminMsgMs) return;

    if (markReadTimerRef.current) {
      clearTimeout(markReadTimerRef.current);
    }

    const readIso = new Date(targetReadMs).toISOString();
    markReadTimerRef.current = setTimeout(() => {
      lastSyncedReadMsRef.current = Math.max(lastSyncedReadMsRef.current, targetReadMs);
      chatService.markSessionAsRead(sessionId, readIso).catch(() => {
        // Non-fatal: localStorage fallback already preserved the read cursor
      });
    }, 350);
  }, [sessionId, isDisabled, serverMessages, lastReadAtMs]);

  // Trigger markAsRead when drawer opens, session becomes ready, new messages arrive, or window gains focus
  useEffect(() => {
    if (!isOpen || isDisabled) return;

    if (typeof document === 'undefined' || document.visibilityState === 'visible') {
      markAsRead();
    }

    const handleFocusOrVisibility = () => {
      if (isOpen && document.visibilityState === 'visible') {
        markAsRead();
      }
    };

    window.addEventListener('focus', handleFocusOrVisibility);
    document.addEventListener('visibilitychange', handleFocusOrVisibility);

    return () => {
      window.removeEventListener('focus', handleFocusOrVisibility);
      document.removeEventListener('visibilitychange', handleFocusOrVisibility);
      if (markReadTimerRef.current) {
        clearTimeout(markReadTimerRef.current);
        markReadTimerRef.current = null;
      }
    };
  }, [isOpen, isDisabled, isSessionReady, session?.id, serverMessages.length, markAsRead]);

  // Core Firestore dispatcher shared by initial send + retry queue
  const dispatchOptimisticMessage = useCallback(
    async (draft: ChatMessage): Promise<boolean> => {
      const clientMsgId = draft.clientMsgId || draft.id;
      try {
        await ensureSessionCreated();
        const result = await chatService.sendMessage(sessionId, {
          clientMsgId,
          senderId: draft.senderId,
          senderName: draft.senderName,
          text: draft.text,
          image: draft.image,
          isAdmin: false,
        });

        setOptimisticMessages((prev) =>
          prev.map((m) =>
            (m.clientMsgId || m.id) === clientMsgId
              ? { ...m, serverId: result.id, status: 'sent', errorMessage: undefined }
              : m
          )
        );

        // Sending a message implies the user is caught up in the thread
        const nowMs = Date.now();
        setLocalLastReadMs((prev) => {
          const next = Math.max(prev, nowMs);
          writeStoredLastReadMs(sessionId, next);
          return next;
        });

        const recentHistory = [...serverMessagesRef.current.slice(-7), { ...draft, status: 'sent' as const }];
        onCustomerMessageSentRef.current?.(draft.text, draft.image, sessionId, recentHistory);
        return true;
      } catch (error: any) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to deliver message. Check your connection.';
        setOptimisticMessages((prev) =>
          prev.map((m) =>
            (m.clientMsgId || m.id) === clientMsgId
              ? { ...m, status: 'failed', errorMessage: message }
              : m
          )
        );
        return false;
      }
    },
    [sessionId, ensureSessionCreated]
  );

  // 5. Optimistic message send: appends local 'sending' bubble immediately before Firestore write
  const sendMessage = useCallback(
    async (rawText: string, image?: string): Promise<boolean> => {
      const trimmedText = rawText.trim();
      if (!trimmedText && !image) return false;

      const clientMsgId = createClientMessageId();
      const nowIso = new Date().toISOString();
      const optimisticMsg: ChatMessage = {
        id: clientMsgId,
        clientMsgId,
        senderId: senderId || sessionId || 'customer-1',
        senderName: customerName || 'GUEST',
        text: trimmedText || '📷 Image attachment',
        image,
        timestamp: nowIso,
        createdAt: nowIso,
        isAdmin: false,
        status: 'sending',
      };

      setOptimisticMessages((prev) => [...prev, optimisticMsg]);
      return dispatchOptimisticMessage(optimisticMsg);
    },
    [senderId, sessionId, customerName, dispatchOptimisticMessage]
  );

  // 6. Retry failed message in-place without creating duplicate bubbles
  const retryMessage = useCallback(
    async (clientMsgId: string): Promise<boolean> => {
      const target = optimisticMessages.find(
        (m) => (m.clientMsgId || m.id) === clientMsgId
      );
      if (!target || target.status === 'sending') return false;

      const refreshedDraft: ChatMessage = {
        ...target,
        status: 'sending',
        errorMessage: undefined,
      };

      setOptimisticMessages((prev) =>
        prev.map((m) => ((m.clientMsgId || m.id) === clientMsgId ? refreshedDraft : m))
      );

      return dispatchOptimisticMessage(refreshedDraft);
    },
    [optimisticMessages, dispatchOptimisticMessage]
  );

  // 7. Retry all failed messages sequentially without creating duplicates
  const retryAllFailed = useCallback(async () => {
    const failedQueue = optimisticMessages.filter((m) => !m.isAdmin && m.status === 'failed');
    for (const item of failedQueue) {
      await retryMessage(item.clientMsgId || item.id);
    }
  }, [optimisticMessages, retryMessage]);

  return {
    session,
    messages,
    unreadCount,
    failedCount,
    lastReadAtMs,
    isSessionReady,
    sendMessage,
    retryMessage,
    retryAllFailed,
    markAsRead,
  };
}
