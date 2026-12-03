import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  ShieldCheck,
  Lock,
  ArrowLeft,
  LogOut,
  Loader2,
  AlertTriangle,
  Copy,
  Check,
  Mail,
  KeyRound,
} from 'lucide-react';
import {
  auth,
  isAdminUser,
  signInWithGoogle,
  signInWithEmail,
  getFriendlyAuthError,
  logOut,
  isInAppBrowser,
} from '../../lib/firebase';

const DEFAULT_ADMIN_EMAILS = [
  'talukderbiplob498@gmail.com',
  'biplobnbc04@gmail.com',
  'parvesvai00@gmail.com',
];

export function isAuthorizedAdminUser(user: User | null): boolean {
  if (!user || user.isAnonymous) return false;

  // Strict UID match takes top priority when VITE_ADMIN_UID is configured
  if (isAdminUser(user)) {
    return true;
  }

  const configuredUid = (import.meta.env?.VITE_ADMIN_UID || '').trim();
  const configuredEmail = (import.meta.env?.VITE_ADMIN_EMAIL || '').trim().toLowerCase();

  // Verified email match (requires emailVerified === true to prevent email spoofing)
  const userEmail = (user.email || '').trim().toLowerCase();
  if (!userEmail || !user.emailVerified) {
    return false;
  }

  if (configuredEmail && userEmail === configuredEmail) {
    return true;
  }

  // When VITE_ADMIN_UID is not explicitly locking out fallback emails, allow verified owner emails
  if (!configuredUid && DEFAULT_ADMIN_EMAILS.includes(userEmail)) {
    return true;
  }

  return false;
}

interface AdminGuardProps {
  onExitToStorefront: () => void;
  children: (adminUser: User) => React.ReactNode;
}

/**
 * Strict Admin Authentication & Route Guard (`/admin`).
 * Never mounts or downloads the lazy Admin Dashboard chunk until Firebase Auth
 * confirms the signed-in user matches `VITE_ADMIN_UID` or a verified Admin email.
 */
export const AdminGuard: React.FC<AdminGuardProps> = ({
  onExitToStorefront,
  children,
}) => {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<{ title: string; message: string } | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const authorized = isAuthorizedAdminUser(currentUser);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setIsSubmitting(true);
    try {
      const user = await signInWithGoogle({
        context: 'admin_login',
        allowRedirectFallback: true,
      });
      if (!user) {
        // Redirect flow started on mobile/in-app browser
        return;
      }
      if (!isAuthorizedAdminUser(user)) {
        setAuthError({
          title: 'Account Not Authorized',
          message: `Signed in as ${user.email || user.uid}, which does not match the authorized Store Admin account.`,
        });
      }
    } catch (err: any) {
      const friendly = getFriendlyAuthError(err);
      setAuthError({ title: friendly.title, message: friendly.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!email.trim() || !password) {
      setAuthError({
        title: 'Missing Credentials',
        message: 'Enter both your Admin email address and password.',
      });
      return;
    }
    setIsSubmitting(true);
    try {
      const user = await signInWithEmail(email.trim(), password);
      if (!isAuthorizedAdminUser(user)) {
        setAuthError({
          title: 'Access Denied',
          message: user.emailVerified
            ? `${user.email} is not authorized as Store Admin.`
            : 'Your email address must be verified in Firebase Auth (or matched via VITE_ADMIN_UID) to access /admin.',
        });
      }
    } catch (err: any) {
      const friendly = getFriendlyAuthError(err);
      setAuthError({ title: friendly.title, message: friendly.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyUid = async () => {
    if (!currentUser?.uid) return;
    try {
      await navigator.clipboard.writeText(currentUser.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  // 1. Auth still initializing — never flash admin UI
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex flex-col items-center justify-center p-6 text-zinc-900 dark:text-zinc-100">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-zinc-900 dark:text-white" />
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
            Verifying admin session...
          </p>
        </div>
      </div>
    );
  }

  // 2. Authorized Admin — mount protected dashboard children (lazy chunk loads ONLY here)
  if (authorized && currentUser) {
    return <>{children(currentUser)}</>;
  }

  // 3. Signed in, but NOT the authorized Admin account
  if (currentUser && !currentUser.isAnonymous) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex items-center justify-center p-4 sm:p-6 text-zinc-900 dark:text-zinc-100">
        <div className="w-full max-w-md bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-white">
                Admin Access Restricted
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                This account is not authorized to manage Street ThreadX.
              </p>
            </div>
          </div>

          <div className="bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 dark:text-zinc-400">Signed-in email</span>
              <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                {currentUser.email || 'Unknown'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <span className="text-zinc-500 dark:text-zinc-400">Firebase UID</span>
              <div className="flex items-center gap-1.5 min-w-0">
                <code className="font-mono text-[11px] text-zinc-800 dark:text-zinc-200 truncate max-w-[170px]">
                  {currentUser.uid}
                </code>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="p-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                  title="Copy UID"
                  aria-label="Copy Firebase UID"
                >
                  {copiedUid ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 pt-1 leading-relaxed">
              Store owner? Set both <code className="font-mono">VITE_ADMIN_UID</code> and{' '}
              <code className="font-mono">ADMIN_UID</code> in Cloudflare Pages environment variables to this UID.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={async () => {
                await logOut();
                setAuthError(null);
              }}
              className="flex-1 min-h-[44px] px-4 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-sm font-medium hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Switch Account
            </button>
            <button
              type="button"
              onClick={onExitToStorefront}
              className="flex-1 min-h-[44px] px-4 py-2.5 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Store
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Unauthenticated visitor on `/admin` — clean Admin Login screen
  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] flex flex-col items-center justify-center p-4 sm:p-6 text-zinc-900 dark:text-zinc-100">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onExitToStorefront}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors min-h-[40px] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to Storefront
          </button>
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Street ThreadX Admin
          </span>
        </div>

        <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="w-10 h-10 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
              Admin Sign In
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Sign in with your authorized store owner account to manage orders, inventory, and settings.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-xs space-y-1"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{authError.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthError(null)}
                  aria-label="Dismiss error"
                  className="shrink-0 text-rose-500 hover:text-rose-800 dark:hover:text-rose-100 font-bold leading-none px-1 cursor-pointer"
                >
                  ×
                </button>
              </div>
              <p className="leading-relaxed opacity-90">{authError.message}</p>
            </div>
          )}

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[46px] px-4 py-3 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-sm font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors flex items-center justify-center gap-3 disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          {isInAppBrowser() && (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center">
              In-app browser detected — Google Sign-In will use a secure page redirect automatically.
            </p>
          )}

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
            <span className="px-3 text-xs text-zinc-400 dark:text-zinc-500">or email sign in</span>
            <div className="flex-1 border-t border-zinc-200 dark:border-zinc-800" />
          </div>

          <form onSubmit={handleEmailSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-email" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@streetthreadx.com"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2.5 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="admin-password" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2.5 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-white transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] px-4 py-2.5 border border-zinc-900 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white text-sm font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              Sign in with Email
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default AdminGuard;
