import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, CheckCircle2, Copy, Loader2, X } from 'lucide-react';
import {
  markBrowserNewsletterDismissed,
  markNewsletterShownInSession,
  newsletterService,
  shouldAutoShowNewsletterPopup,
} from '../services/newsletterService';
import { EDITORIAL_ASSETS } from '../src/assets/editorialAssets';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';

interface NewsletterPopupProps {
  /** True when the storefront homepage (StoreView) is currently active */
  isHomepage: boolean;
  /** True when the visitor is signed in, an admin, or has prior order history */
  isReturningVisitor: boolean;
  /** True when another modal, drawer, or live editor is currently open */
  hasBlockingOverlay: boolean;
  /** Time delay in milliseconds before showing to new homepage visitors (default 10s) */
  delayMs?: number;
  /** Notifies parent App when popup opens/closes so floating widgets can hide */
  onVisibilityChange?: (isOpen: boolean) => void;
  /** Optional toast callback for promo code copy feedback */
  onCopyPromoCode?: (code: string) => void;
  /** Optional callback to navigate straight to catalog after subscribing */
  onShopNow?: () => void;
}

const POPUP_IMAGE = EDITORIAL_ASSETS.springSummer;
const WELCOME_CODE = 'WELCOME100';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const NewsletterPopup: React.FC<NewsletterPopupProps> = ({
  isHomepage,
  isReturningVisitor,
  hasBlockingOverlay,
  delayMs = 10000,
  onVisibilityChange,
  onCopyPromoCode,
  onShopNow,
}) => {
  const { isDark } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [dwellElapsed, setDwellElapsed] = useState(false);
  const [hasUserIntent, setHasUserIntent] = useState(false);
  const [imageError, setImageError] = useState(false);

  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [alreadySubscribed, setAlreadySubscribed] = useState(false);
  const [issuedCode, setIssuedCode] = useState(WELCOME_CODE);
  const [copiedCode, setCopiedCode] = useState(false);

  const hasTriggeredThisMountRef = useRef(false);

  // Notify parent whenever visibility changes
  useEffect(() => {
    onVisibilityChange?.(isOpen);
  }, [isOpen, onVisibilityChange]);

  // Listen for genuine user browsing intent (scroll / pointer / key) on the homepage
  useEffect(() => {
    if (!isHomepage || isReturningVisitor || hasUserIntent) return;
    if (!shouldAutoShowNewsletterPopup(isReturningVisitor)) return;

    const markIntent = () => setHasUserIntent(true);
    window.addEventListener('scroll', markIntent, { passive: true, once: true });
    window.addEventListener('pointerdown', markIntent, { passive: true, once: true });
    window.addEventListener('keydown', markIntent, { passive: true, once: true });

    const fallbackIntentTimer = window.setTimeout(() => {
      setHasUserIntent(true);
    }, delayMs + 2000);

    return () => {
      window.removeEventListener('scroll', markIntent);
      window.removeEventListener('pointerdown', markIntent);
      window.removeEventListener('keydown', markIntent);
      window.clearTimeout(fallbackIntentTimer);
    };
  }, [isHomepage, isReturningVisitor, hasUserIntent, delayMs]);

  // Homepage dwell timer (>= 10 seconds before eligibility)
  useEffect(() => {
    if (!isHomepage || isReturningVisitor || hasTriggeredThisMountRef.current) return;
    if (!shouldAutoShowNewsletterPopup(isReturningVisitor)) return;

    const timer = window.setTimeout(() => {
      setDwellElapsed(true);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [isHomepage, isReturningVisitor, delayMs]);

  // Open automatically once dwell + intent are satisfied, on homepage, with no blocking overlay
  useEffect(() => {
    if (hasTriggeredThisMountRef.current || isOpen) return;
    if (!isHomepage || isReturningVisitor || hasBlockingOverlay) return;
    if (!dwellElapsed || !hasUserIntent) return;
    if (!shouldAutoShowNewsletterPopup(isReturningVisitor)) return;

    hasTriggeredThisMountRef.current = true;
    markNewsletterShownInSession();
    setIsOpen(true);
  }, [isHomepage, isReturningVisitor, hasBlockingOverlay, dwellElapsed, hasUserIntent, isOpen]);

  const handleDismiss = useCallback(() => {
    if (status !== 'success') {
      markBrowserNewsletterDismissed();
    }
    setIsOpen(false);
  }, [status]);

  useOverlayAccessibility({
    isOpen,
    onClose: handleDismiss,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setStatus('error');
      setFeedbackMessage('Please enter your email address.');
      return;
    }
    if (!EMAIL_PATTERN.test(trimmed)) {
      setStatus('error');
      setFeedbackMessage('Please enter a valid email address.');
      return;
    }

    setStatus('submitting');
    setFeedbackMessage('');

    try {
      const result = await newsletterService.subscribeEmail(trimmed, {
        source: 'homepage_popup',
        welcomeCode: WELCOME_CODE,
      });

      if (result.success) {
        setStatus('success');
        setAlreadySubscribed(Boolean(result.alreadySubscribed));
        setIssuedCode(result.welcomeCode || WELCOME_CODE);
        setFeedbackMessage(result.message);
        setEmail('');
      } else {
        setStatus('error');
        setFeedbackMessage(result.message);
      }
    } catch {
      setStatus('error');
      setFeedbackMessage('Unable to complete subscription. Please try again.');
    }
  };

  const handleCopyCode = () => {
    try {
      navigator.clipboard?.writeText(issuedCode).catch(() => {});
    } catch {
      // Ignore clipboard failures in restricted frames
    }
    setCopiedCode(true);
    onCopyPromoCode?.(issuedCode);
    window.setTimeout(() => setCopiedCode(false), 2500);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          id="newsletter-popup-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="newsletter-popup-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-sm"
          onClick={handleDismiss}
        >
          <motion.div
            id="newsletter-popup-card"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-3xl max-h-[90dvh] overflow-y-auto overscroll-contain border shadow-2xl grid grid-cols-1 md:grid-cols-12 pb-safe ${
              isDark
                ? 'bg-[#0a0a0a] border-zinc-800 text-white'
                : 'bg-white border-zinc-200 text-zinc-900'
            }`}
          >
            {/* Close button */}
            <button
              type="button"
              id="newsletter-popup-close"
              onClick={handleDismiss}
              aria-label="Close"
              title="Close newsletter signup"
              className={`absolute top-3 right-3 z-20 min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-zinc-900/95 border-zinc-700 text-zinc-200 hover:text-white'
                  : 'bg-white/95 border-zinc-300 text-zinc-700 hover:text-zinc-950'
              }`}
            >
              <X size={18} />
            </button>

            {/* Left Editorial Visual Column (Desktop & Tablet) */}
            <div
              className={`hidden md:flex md:col-span-5 relative border-r overflow-hidden items-stretch ${
                isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-[#FAEDEB] border-zinc-200'
              }`}
            >
              {!imageError ? (
                <img
                  src={POPUP_IMAGE}
                  alt="STREET THREADX Spring Summer lookbook editorial"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover object-center min-h-[380px]"
                />
              ) : (
                <div
                  className={`w-full h-full min-h-[380px] flex flex-col justify-between p-8 bg-gradient-to-br ${
                    isDark ? 'from-zinc-900 via-zinc-950 to-black' : 'from-[#FAEDEB] via-white to-zinc-100'
                  }`}
                >
                  <span className={`text-[11px] uppercase tracking-[0.22em] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    Street Threadx
                  </span>
                  <div className="space-y-2">
                    <p className={`heading-font text-2xl font-bold leading-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                      Heavyweight Essentials.
                    </p>
                    <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Limited seasonal silhouettes crafted for daily rotation.
                    </p>
                  </div>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent pointer-events-none" />
              <div className="absolute bottom-6 left-6 right-6 text-white space-y-1 pointer-events-none">
                <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-200">
                  Private Dispatch
                </p>
                <p className="heading-font text-lg font-bold tracking-tight">
                  STREET THREADX.
                </p>
              </div>
            </div>

            {/* Right Capture Column */}
            <div className="md:col-span-7 p-5 sm:p-8 lg:p-10 flex flex-col justify-center">
              <div className="space-y-5 pr-8 sm:pr-6 md:pr-4">
                <div className={`flex items-center gap-2 text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  <span>New Visitor Offer</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>Street Threadx Dispatch</span>
                </div>

                <div className="space-y-2.5">
                  <h2
                    id="newsletter-popup-title"
                    className={`heading-font text-2xl sm:text-3xl font-bold tracking-tight leading-[1.15] ${
                      isDark ? 'text-white' : 'text-zinc-900'
                    }`}
                    style={{ textWrap: 'balance' }}
                  >
                    Get ৳100 Off Your First Order.
                  </h2>
                  <p className={`text-[15px] leading-relaxed max-w-[44ch] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Join our mailing list for early access to limited drops, archive restocks, and private seasonal previews.
                  </p>
                </div>

                {status === 'success' ? (
                  <div
                    id="newsletter-popup-success"
                    className="space-y-4 pt-2 animate-in fade-in duration-200"
                  >
                    <div
                      role="status"
                      className={`p-4 border text-xs sm:text-sm flex items-start gap-2.5 leading-relaxed ${
                        isDark
                          ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                      <span>
                        {alreadySubscribed
                          ? 'This email is already subscribed to our marketing dispatch.'
                          : feedbackMessage}
                      </span>
                    </div>

                    <div
                      className={`p-4 border flex items-center justify-between gap-3 ${
                        isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-[#FAEDEB]/70 border-zinc-200'
                      }`}
                    >
                      <div>
                        <p className={`text-[11px] uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                          First Order Code
                        </p>
                        <p
                          className={`font-mono tabular-nums text-base sm:text-lg font-bold tracking-wider mt-0.5 ${
                            isDark ? 'text-white' : 'text-zinc-900'
                          }`}
                        >
                          {issuedCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className={`min-h-[44px] px-4 py-2 border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          isDark
                            ? 'bg-zinc-950 border-zinc-700 hover:border-white text-white'
                            : 'bg-white border-zinc-300 hover:border-zinc-900 text-zinc-900'
                        }`}
                      >
                        {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                        <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsOpen(false);
                        onShopNow?.();
                      }}
                      className={`w-full min-h-[46px] px-6 py-3 text-white text-sm font-semibold tracking-wide transition-colors cursor-pointer ${
                        isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
                      }`}
                    >
                      Continue Shopping
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-3.5 pt-1" noValidate>
                    <div>
                      <label htmlFor="newsletter-popup-email" className="sr-only">
                        Email Address
                      </label>
                      <input
                        id="newsletter-popup-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        value={email}
                        disabled={status === 'submitting'}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (status === 'error') {
                            setStatus('idle');
                            setFeedbackMessage('');
                          }
                        }}
                        aria-invalid={status === 'error'}
                        aria-describedby={status === 'error' ? 'newsletter-popup-error' : undefined}
                        placeholder="Enter your email address"
                        className={`w-full min-h-[46px] px-4 py-3 border text-base sm:text-sm focus:outline-none transition-colors ${
                          status === 'error'
                            ? 'border-rose-500'
                            : isDark
                            ? 'bg-zinc-900 border-zinc-700 focus:border-[#0055ff] text-white placeholder-zinc-500'
                            : 'bg-zinc-50 border-zinc-300 focus:border-zinc-900 text-zinc-900 placeholder-zinc-500'
                        }`}
                        required
                      />
                    </div>

                    {status === 'error' && feedbackMessage && (
                      <div
                        id="newsletter-popup-error"
                        role="alert"
                        className={`p-3 border text-xs flex items-center gap-2 ${
                          isDark
                            ? 'bg-red-950/40 border-red-800 text-red-300'
                            : 'bg-rose-50 border-rose-200 text-rose-700'
                        }`}
                      >
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{feedbackMessage}</span>
                      </div>
                    )}

                    <button
                      id="newsletter-popup-submit"
                      type="submit"
                      disabled={status === 'submitting'}
                      className={`w-full min-h-[46px] px-6 py-3 text-white text-sm font-semibold tracking-wide transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer ${
                        isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
                      }`}
                    >
                      {status === 'submitting' ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>Joining Dispatch...</span>
                        </>
                      ) : (
                        <span>Unlock ৳100 Off</span>
                      )}
                    </button>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDismiss}
                        className={`min-h-[44px] px-2 text-xs underline underline-offset-4 transition-colors text-left cursor-pointer ${
                          isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                        }`}
                      >
                        No thanks, continue browsing
                      </button>
                      <span className={`text-[11px] ${isDark ? 'text-zinc-500' : 'text-zinc-600'}`}>
                        Unsubscribe anytime
                      </span>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
