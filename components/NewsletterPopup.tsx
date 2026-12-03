import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, CheckCircle2, Copy, Loader2, X } from 'lucide-react';
import {
  markBrowserNewsletterDismissed,
  markNewsletterShownInSession,
  newsletterService,
  shouldAutoShowNewsletterPopup,
} from '../services/newsletterService';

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

import { EDITORIAL_ASSETS } from '../src/assets/editorialAssets';

const POPUP_IMAGE = EDITORIAL_ASSETS.springSummer;
const WELCOME_CODE = 'WELCOME100';

export const NewsletterPopup: React.FC<NewsletterPopupProps> = ({
  isHomepage,
  isReturningVisitor,
  hasBlockingOverlay,
  delayMs = 10000,
  onVisibilityChange,
  onCopyPromoCode,
  onShopNow,
}) => {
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

    // Safety fallback shortly after dwell threshold so idle visitors still receive the timed invitation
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

  const handleDismiss = () => {
    if (status !== 'success') {
      markBrowserNewsletterDismissed();
    }
    setIsOpen(false);
  };

  // Escape key closes the modal cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, status]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setStatus('error');
      setFeedbackMessage('Please enter your email address.');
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
    navigator.clipboard?.writeText(issuedCode).catch(() => {});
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
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 sm:p-6 bg-black/65 backdrop-blur-sm"
          onClick={handleDismiss}
        >
          <motion.div
            id="newsletter-popup-card"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl max-h-[92dvh] overflow-y-auto bg-white dark:bg-[#0a0a0a] border border-zinc-200 dark:border-zinc-800 shadow-2xl grid grid-cols-1 md:grid-cols-12"
          >
            {/* Close button */}
            <button
              type="button"
              id="newsletter-popup-close"
              onClick={handleDismiss}
              aria-label="Close newsletter signup"
              className="absolute top-3 right-3 z-20 w-11 h-11 flex items-center justify-center bg-white/95 dark:bg-zinc-900/95 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            {/* Left Editorial Visual Column (Desktop & Tablet) */}
            <div className="hidden md:flex md:col-span-5 relative bg-[#FAEDEB] dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 overflow-hidden items-stretch">
              {!imageError ? (
                <img
                  src={POPUP_IMAGE}
                  alt="STREET THREADX Spring Summer lookbook editorial"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover object-center min-h-[380px]"
                />
              ) : (
                <div className="w-full h-full min-h-[380px] flex flex-col justify-between p-8 bg-gradient-to-br from-[#FAEDEB] via-white to-zinc-100 dark:from-zinc-900 dark:via-zinc-950 dark:to-black">
                  <span className="text-[11px] uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
                    Street Threadx
                  </span>
                  <div className="space-y-2">
                    <p className="heading-font text-2xl font-bold text-zinc-900 dark:text-white leading-tight">
                      Heavyweight Essentials.
                    </p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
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
            <div className="md:col-span-7 p-6 sm:p-9 lg:p-10 flex flex-col justify-center">
              <div className="space-y-5 pr-6 sm:pr-0">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>New Visitor Offer</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>Street Threadx Dispatch</span>
                </div>

                <div className="space-y-2.5">
                  <h2
                    id="newsletter-popup-title"
                    className="heading-font text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white tracking-tight leading-[1.15]"
                    style={{ textWrap: 'balance' }}
                  >
                    Get ৳100 Off Your First Order.
                  </h2>
                  <p className="text-[15px] text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-[44ch]">
                    Join our mailing list for early access to limited drops, archive restocks, and private seasonal previews.
                  </p>
                </div>

                {status === 'success' ? (
                  <div
                    id="newsletter-popup-success"
                    className="space-y-4 pt-2 animate-in fade-in duration-200"
                  >
                    <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm flex items-start gap-2.5 leading-relaxed">
                      <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
                      <span>
                        {alreadySubscribed
                          ? 'This email is already subscribed to our marketing dispatch.'
                          : feedbackMessage}
                      </span>
                    </div>

                    <div className="p-4 bg-[#FAEDEB]/70 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          First Order Code
                        </p>
                        <p className="font-mono tabular-nums text-base sm:text-lg font-bold text-zinc-900 dark:text-white tracking-wider mt-0.5">
                          {issuedCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="min-h-[44px] px-4 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-white text-zinc-900 dark:text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
                      className="w-full min-h-[46px] px-6 py-3 bg-zinc-900 dark:bg-[#0055ff] hover:bg-zinc-800 dark:hover:bg-[#0044cc] text-white text-sm font-semibold tracking-wide transition-colors cursor-pointer"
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
                        placeholder="Enter your email address"
                        className="w-full min-h-[46px] px-4 py-3 bg-zinc-50 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 focus:border-zinc-900 dark:focus:border-[#0055ff] text-zinc-900 dark:text-white text-base sm:text-sm placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none transition-colors"
                        required
                      />
                    </div>

                    {status === 'error' && feedbackMessage && (
                      <div
                        id="newsletter-popup-error"
                        className="p-3 bg-rose-50 dark:bg-red-950/40 border border-rose-200 dark:border-red-800 text-rose-700 dark:text-red-300 text-xs flex items-center gap-2"
                      >
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{feedbackMessage}</span>
                      </div>
                    )}

                    <button
                      id="newsletter-popup-submit"
                      type="submit"
                      disabled={status === 'submitting'}
                      className="w-full min-h-[46px] px-6 py-3 bg-zinc-900 dark:bg-[#0055ff] hover:bg-zinc-800 dark:hover:bg-[#0044cc] text-white text-sm font-semibold tracking-wide transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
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
                        className="min-h-[44px] px-2 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white underline underline-offset-4 transition-colors text-left cursor-pointer"
                      >
                        No thanks, continue browsing
                      </button>
                      <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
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
