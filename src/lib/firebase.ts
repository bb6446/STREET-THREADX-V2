// src/lib/firebase.ts
// Ultra-lightweight Firebase Authentication ONLY module (zero Firestore/Storage SDKs).
// Domain-safe for localhost, Cloudflare Pages (*.pages.dev), and custom domains.

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  browserLocalPersistence,
  indexedDBLocalPersistence,
  browserSessionPersistence,
  GoogleAuthProvider,
  FacebookAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult,
  browserPopupRedirectResolver,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  User,
} from 'firebase/auth';
import firebaseAppletConfig from '../../firebase-applet-config.json';

/**
 * Keep Firebase's provisioned `authDomain` intact (never override with window.location.hostname)
 * so OAuth popups and redirects work across localhost, *.pages.dev, and custom domains once added
 * under Firebase Console -> Authentication -> Settings -> Authorized domains.
 */
const firebaseConfig = {
  ...firebaseAppletConfig,
  ...(import.meta.env.VITE_FIREBASE_API_KEY ? { apiKey: import.meta.env.VITE_FIREBASE_API_KEY } : {}),
  ...(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ? { authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN } : {}),
  ...(import.meta.env.VITE_FIREBASE_PROJECT_ID ? { projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID } : {}),
  ...(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ? { storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET } : {}),
  ...(import.meta.env.VITE_FIREBASE_APP_ID ? { appId: import.meta.env.VITE_FIREBASE_APP_ID } : {}),
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || navigator.vendor || '';
  return /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Instagram|WhatsApp|Messenger|Line\/|MicroMessenger|BytedanceWebview|TikTok|wv\)|WebView/i.test(
    ua
  );
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export const AUTH_REDIRECT_CONTEXT_KEY = 'stx_auth_redirect_context';
export type AuthRedirectContext = 'checkout' | 'customer_login' | 'admin_login' | 'general';

function saveRedirectContext(context: AuthRedirectContext) {
  try {
    sessionStorage.setItem(
      AUTH_REDIRECT_CONTEXT_KEY,
      JSON.stringify({ context, timestamp: Date.now() })
    );
  } catch {
    // Ignore restricted storage
  }
}

export function consumeRedirectContext(): AuthRedirectContext | null {
  try {
    const raw = sessionStorage.getItem(AUTH_REDIRECT_CONTEXT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(AUTH_REDIRECT_CONTEXT_KEY);
    const parsed = JSON.parse(raw) as { context?: AuthRedirectContext; timestamp?: number };
    if (parsed.timestamp && Date.now() - parsed.timestamp > 10 * 60 * 1000) {
      return null;
    }
    return parsed.context || null;
  } catch {
    return null;
  }
}

function createAuthInstance() {
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = createAuthInstance();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export const facebookProvider = new FacebookAuthProvider();

/**
 * Returns the current signed-in user's Firebase ID Token (JWT) for authenticating
 * Cloudflare Pages Functions (`/api/admin/*`) via `Authorization: Bearer <token>`.
 */
export async function getAuthIdToken(forceRefresh: boolean = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

export function getFriendlyAuthError(error: any): {
  code: string;
  title: string;
  message: string;
  canContinueAsGuest: boolean;
} {
  const code = error?.code || '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return {
        code,
        title: 'Domain Not Yet Authorized for Sign-In',
        message: `Google/Email sign-in is not yet authorized on "${hostname}". Store admin: add "${hostname}" in Firebase Console → Authentication → Settings → Authorized domains. Shoppers can still place orders instantly with Guest Checkout.`,
        canContinueAsGuest: true,
      };
    case 'auth/popup-blocked':
      return {
        code,
        title: 'Sign-In Popup Blocked',
        message:
          'Your browser blocked the Google sign-in window. Open this link in Chrome/Safari or continue instantly with Guest Checkout.',
        canContinueAsGuest: true,
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        title: 'Sign-In Cancelled',
        message: isEmbeddedIframe()
          ? 'The sign-in window was closed. Open the site in a new tab or continue with Guest Checkout.'
          : 'The Google sign-in window was closed before finishing. Try again or continue with Guest Checkout.',
        canContinueAsGuest: true,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        title: 'Sign-In Method Disabled',
        message:
          'This sign-in provider is not enabled yet in Firebase Console → Authentication → Sign-in method.',
        canContinueAsGuest: true,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        title: 'Incorrect Email or Password',
        message: 'We could not match that email and password. Double-check your credentials or sign in with Google.',
        canContinueAsGuest: true,
      };
    case 'auth/email-already-in-use':
      return {
        code,
        title: 'Account Already Exists',
        message: 'An account with this email already exists. Switch to Sign In or use Continue with Google.',
        canContinueAsGuest: true,
      };
    case 'auth/weak-password':
      return {
        code,
        title: 'Password Too Short',
        message: 'Please choose a password with at least 6 characters.',
        canContinueAsGuest: true,
      };
    case 'auth/invalid-email':
      return {
        code,
        title: 'Invalid Email Address',
        message: 'Please enter a valid email address (for example, name@gmail.com).',
        canContinueAsGuest: true,
      };
    case 'auth/network-request-failed':
      return {
        code,
        title: 'Connection Interrupted',
        message: 'Network error while connecting to Google. Check your mobile data/Wi-Fi and try again.',
        canContinueAsGuest: true,
      };
    case 'auth/too-many-requests':
      return {
        code,
        title: 'Too Many Attempts',
        message: 'Please wait a minute before trying to sign in again, or complete your order with Guest Checkout.',
        canContinueAsGuest: true,
      };
    default:
      return {
        code: code || 'auth/unknown',
        title: 'Sign-In Unavailable',
        message:
          error?.message ||
          'We could not complete sign-in right now. Please try again or continue with Guest Checkout.',
        canContinueAsGuest: true,
      };
  }
}

export const signUpWithEmail = async (email: string, pass: string, name: string): Promise<User> => {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), pass);
  if (result.user && name.trim()) {
    await updateProfile(result.user, { displayName: name.trim() });
  }
  return result.user;
};

export const signInWithEmail = async (email: string, pass: string): Promise<User> => {
  const result = await signInWithEmailAndPassword(auth, email.trim(), pass);
  return result.user;
};

export interface GoogleSignInOptions {
  context?: AuthRedirectContext;
  allowRedirectFallback?: boolean;
}

let isGoogleSignInPending = false;

export const signInWithGoogle = async (options: GoogleSignInOptions = {}): Promise<User | null> => {
  const { context = 'general', allowRedirectFallback = true } = options;

  if (isGoogleSignInPending) {
    throw { code: 'auth/cancelled-popup-request', message: 'A sign-in window is already open.' };
  }

  isGoogleSignInPending = true;
  const inIframe = isEmbeddedIframe();
  const inAppWebView = isInAppBrowser();

  try {
    if (allowRedirectFallback && inAppWebView && !inIframe) {
      saveRedirectContext(context);
      await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
      return null;
    }

    const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
    return result.user;
  } catch (error: any) {
    const code = error?.code || '';
    if (
      allowRedirectFallback &&
      !inIframe &&
      (code === 'auth/popup-blocked' ||
        (isMobileBrowser() &&
          (code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/internal-error')))
    ) {
      saveRedirectContext(context);
      await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
      return null;
    }
    throw error;
  } finally {
    isGoogleSignInPending = false;
  }
};

export const completeRedirectSignIn = async (): Promise<{
  user: User | null;
  context: AuthRedirectContext | null;
  error?: ReturnType<typeof getFriendlyAuthError>;
}> => {
  try {
    const result = await getRedirectResult(auth, browserPopupRedirectResolver);
    if (result?.user) {
      const context = consumeRedirectContext();
      return { user: result.user, context };
    }
    return { user: null, context: null };
  } catch (error: any) {
    const context = consumeRedirectContext();
    return {
      user: null,
      context,
      error: getFriendlyAuthError(error),
    };
  }
};

let isFacebookSignInPending = false;

export const signInWithFacebook = async (): Promise<User | null> => {
  if (isFacebookSignInPending) {
    throw { code: 'auth/cancelled-popup-request', message: 'Popup request already pending' };
  }

  isFacebookSignInPending = true;
  try {
    if (isInAppBrowser() && !isEmbeddedIframe()) {
      saveRedirectContext('customer_login');
      await signInWithRedirect(auth, facebookProvider, browserPopupRedirectResolver);
      return null;
    }
    const result = await signInWithPopup(auth, facebookProvider, browserPopupRedirectResolver);
    return result.user;
  } catch (error: any) {
    if (error?.code === 'auth/popup-blocked' && !isEmbeddedIframe()) {
      saveRedirectContext('customer_login');
      await signInWithRedirect(auth, facebookProvider, browserPopupRedirectResolver);
      return null;
    }
    throw error;
  } finally {
    isFacebookSignInPending = false;
  }
};

export const setupRecaptcha = (containerId: string) => {
  if ((window as any).recaptchaVerifier) {
    try {
      (window as any).recaptchaVerifier.clear();
    } catch {
      // Ignore
    }
    (window as any).recaptchaVerifier = null;
  }

  const container = document.getElementById(containerId);
  if (container) {
    container.innerHTML = '';
  }

  (window as any).recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
    callback: () => {},
  });
  return (window as any).recaptchaVerifier;
};

export const signInWithPhone = async (
  phoneNumber: string,
  appVerifier: any
): Promise<ConfirmationResult> => {
  return signInWithPhoneNumber(auth, phoneNumber, appVerifier);
};

export const logOut = async () => {
  await signOut(auth);
};

export { app, firebaseConfig };
