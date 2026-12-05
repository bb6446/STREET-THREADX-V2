import { useEffect, useId, useRef } from 'react';

interface OverlayEntry {
  id: string;
  getOnClose: () => (() => void) | undefined;
}

const activeOverlayStack: OverlayEntry[] = [];
const lockedOverlayIds = new Set<string>();

let savedHtmlOverflow = '';
let savedBodyOverflow = '';
let keydownBound = false;

const handleGlobalKeyDown = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return;
  if (activeOverlayStack.length === 0) return;

  const topOverlay = activeOverlayStack[activeOverlayStack.length - 1];
  const closeFn = topOverlay?.getOnClose();
  if (closeFn) {
    event.preventDefault();
    event.stopPropagation();
    closeFn();
  }
};

function ensureGlobalKeyListener() {
  if (typeof window === 'undefined' || keydownBound) return;
  window.addEventListener('keydown', handleGlobalKeyDown, true);
  keydownBound = true;
}

function removeGlobalKeyListenerIfEmpty() {
  if (typeof window === 'undefined' || !keydownBound) return;
  if (activeOverlayStack.length === 0) {
    window.removeEventListener('keydown', handleGlobalKeyDown, true);
    keydownBound = false;
  }
}

function acquireScrollLock(id: string) {
  if (typeof document === 'undefined') return;
  if (lockedOverlayIds.size === 0) {
    savedHtmlOverflow = document.documentElement.style.overflow;
    savedBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  lockedOverlayIds.add(id);
}

function releaseScrollLock(id: string) {
  if (typeof document === 'undefined') return;
  if (!lockedOverlayIds.has(id)) return;
  lockedOverlayIds.delete(id);
  if (lockedOverlayIds.size === 0) {
    document.documentElement.style.overflow = savedHtmlOverflow;
    document.body.style.overflow = savedBodyOverflow;
  }
}

export interface UseOverlayAccessibilityOptions {
  isOpen: boolean;
  onClose?: () => void;
  lockScroll?: boolean;
  closeOnEscape?: boolean;
  restoreFocus?: boolean;
}

/**
 * Shared LIFO overlay manager handling Escape key closing for only the topmost
 * open modal/drawer, reference-counted body scroll locking across stacked overlays,
 * and clean focus restoration to the triggering element on close.
 */
export function useOverlayAccessibility({
  isOpen,
  onClose,
  lockScroll = true,
  closeOnEscape = true,
  restoreFocus = true,
}: UseOverlayAccessibilityOptions) {
  const overlayId = useId();
  const onCloseRef = useRef(onClose);
  const previousFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    if (restoreFocus && typeof document !== 'undefined') {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body) {
        previousFocusedRef.current = active;
      } else {
        previousFocusedRef.current = null;
      }
    }

    if (closeOnEscape) {
      const existingIdx = activeOverlayStack.findIndex((item) => item.id === overlayId);
      if (existingIdx !== -1) {
        activeOverlayStack.splice(existingIdx, 1);
      }
      activeOverlayStack.push({
        id: overlayId,
        getOnClose: () => onCloseRef.current,
      });
      ensureGlobalKeyListener();
    }

    if (lockScroll) {
      acquireScrollLock(overlayId);
    }

    return () => {
      if (closeOnEscape) {
        const idx = activeOverlayStack.findIndex((item) => item.id === overlayId);
        if (idx !== -1) {
          activeOverlayStack.splice(idx, 1);
        }
        removeGlobalKeyListenerIfEmpty();
      }

      if (lockScroll) {
        releaseScrollLock(overlayId);
      }

      if (restoreFocus && previousFocusedRef.current) {
        const target = previousFocusedRef.current;
        previousFocusedRef.current = null;
        requestAnimationFrame(() => {
          if (target.isConnected && typeof target.focus === 'function') {
            try {
              target.focus({ preventScroll: true });
            } catch {
              target.focus();
            }
          }
        });
      }
    };
  }, [isOpen, overlayId, lockScroll, closeOnEscape, restoreFocus]);
}
