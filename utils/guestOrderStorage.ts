// utils/guestOrderStorage.ts
// Utilities for Bangladesh phone validation (01XXXXXXXXX), STX-XXXX Order Tracking IDs,
// and passwordless localStorage persistence for Guest Fast-Track Checkout.

const SAVED_ORDERS_KEY = 'stx_tracked_orders_v1';
const LAST_TRACKING_ID_KEY = 'stx_last_tracking_id';
const GUEST_CHECKOUT_DRAFT_KEY = 'stx_guest_profile_v1';

export interface LocalTrackedOrder {
  id: string;
  customerName: string;
  phone: string;
  total: number;
  advancePaid: number;
  paymentMethod: string;
  status: string;
  createdAt: string;
  itemsCount: number;
}

export interface GuestProfileDraft {
  name: string;
  phone: string;
  address: string;
  email?: string;
  deliveryZone?: 'DHAKA' | 'OUTSIDE_DHAKA';
}

/**
 * Strips spaces, dashes, and optional +88 / 88 country prefix to produce canonical `01XXXXXXXXX`.
 */
export function normalizeBdPhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length >= 13) {
    return digits.slice(2, 13);
  }
  if (digits.startsWith('880') && digits.length > 3) {
    return digits.slice(2, 13);
  }
  return digits.slice(0, 11);
}

/**
 * Strict Bangladesh mobile number validation:
 * Must be 11 digits starting with 01 followed by operator digit [3-9] (e.g., 017XXXXXXXX, 019XXXXXXXX).
 */
export function isValidBdPhone(raw: string): boolean {
  const normalized = normalizeBdPhone(raw);
  return /^01[3-9]\d{8}$/.test(normalized);
}

export function getBdPhoneValidationError(raw: string): string {
  const normalized = normalizeBdPhone(raw);
  if (!normalized) {
    return 'Phone number is required (e.g., 017XXXXXXXX).';
  }
  if (!normalized.startsWith('01')) {
    return 'Bangladesh mobile number must start with 01 (e.g., 01712345678).';
  }
  if (normalized.length !== 11) {
    return `Enter an 11-digit BD number (${normalized.length}/11 digits).`;
  }
  if (!/^01[3-9]\d{8}$/.test(normalized)) {
    return 'Invalid BD operator prefix. Use 013, 014, 015, 016, 017, 018, or 019.';
  }
  return '';
}

/**
 * Generates a unique, memorable, shareable Street ThreadX tracking ID (e.g., STX-8492).
 */
export function generateOrderTrackingId(): string {
  const existingIds = new Set(getLocalTrackedOrders().map((o) => o.id));
  for (let attempt = 0; attempt < 25; attempt++) {
    let num = 0;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      num = 1000 + (buf[0] % 9000);
    } else {
      num = Math.floor(1000 + Math.random() * 9000);
    }
    const candidate = `STX-${num}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }
  return `STX-${Math.floor(1000 + Math.random() * 9000)}${String(Date.now()).slice(-2)}`;
}

/**
 * Saves an order tracking entry to localStorage so guests can track anytime without a password.
 */
export function saveLocalTrackedOrder(entry: LocalTrackedOrder): void {
  try {
    const existing = getLocalTrackedOrders().filter((item) => item.id !== entry.id);
    const updated = [entry, ...existing].slice(0, 15);
    localStorage.setItem(SAVED_ORDERS_KEY, JSON.stringify(updated));
    localStorage.setItem(LAST_TRACKING_ID_KEY, entry.id);
  } catch (e) {
    console.warn('Could not persist tracking ID to localStorage:', e);
  }
}

export function updateLocalTrackedOrderStatus(orderId: string, nextStatus: string): void {
  if (!orderId || !nextStatus) return;
  try {
    const existing = getLocalTrackedOrders();
    let changed = false;
    const updated = existing.map((item) => {
      if (item.id === orderId && item.status !== nextStatus) {
        changed = true;
        return { ...item, status: nextStatus };
      }
      return item;
    });
    if (changed) {
      localStorage.setItem(SAVED_ORDERS_KEY, JSON.stringify(updated));
    }
  } catch {
    // Ignore restricted WebView storage errors
  }
}

export function getLocalTrackedOrders(): LocalTrackedOrder[] {
  try {
    const raw = localStorage.getItem(SAVED_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getLastLocalTrackingId(): string | null {
  try {
    return localStorage.getItem(LAST_TRACKING_ID_KEY);
  } catch {
    return null;
  }
}

/**
 * Persists non-sensitive guest contact fields locally for instant repeat checkouts.
 */
export function saveGuestProfileDraft(profile: GuestProfileDraft): void {
  try {
    localStorage.setItem(GUEST_CHECKOUT_DRAFT_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota / private mode
  }
}

export function getGuestProfileDraft(): GuestProfileDraft | null {
  try {
    const raw = localStorage.getItem(GUEST_CHECKOUT_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as GuestProfileDraft;
  } catch {
    return null;
  }
}
