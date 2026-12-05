import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { newsletterService } from '../services/newsletterService';
import { useTheme } from '../hooks/useTheme';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const NewsletterSubscription: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isDark } = useTheme();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setStatus('error');
      setMessage('Please enter your email address.');
      return;
    }
    if (!EMAIL_PATTERN.test(trimmed)) {
      setStatus('error');
      setMessage('Please enter a valid email address (e.g. name@domain.com).');
      return;
    }

    setStatus('submitting');
    setMessage('');

    try {
      const response = await newsletterService.subscribeEmail(trimmed, { source: 'footer' });
      if (response.success) {
        setStatus('success');
        setMessage(response.message);
        setEmail('');
      } else {
        setStatus('error');
        setMessage(response.message);
      }
    } catch {
      setStatus('error');
      setMessage('Failed to subscribe. Please try again later.');
    }
  };

  return (
    <div id="newsletter-subscription-container" className="w-full max-w-xl mx-auto text-center">
      <div id="newsletter-subscription-info" className="space-y-2 mb-6">
        <h4
          className={`heading-font text-xl sm:text-2xl font-bold tracking-tight ${
            isDark ? 'text-white' : 'text-zinc-900'
          }`}
        >
          {compact ? 'Subscribe To Get Offers In Your Inbox' : 'Subscribe To Get Offers In Your Inbox'}
        </h4>
        <p
          className={`text-xs sm:text-sm leading-relaxed max-w-md mx-auto ${
            isDark ? 'text-zinc-400' : 'text-zinc-700'
          }`}
        >
          Claim early product drops, archive restocks, and exclusive member offers from STREET THREADX.
        </p>
      </div>

      <div id="newsletter-subscription-form-container" className="w-full">
        <form id="newsletter-subscription-form" onSubmit={handleSubmit} className="relative" noValidate>
          <label htmlFor="newsletter-email-input" className="sr-only">
            Email address
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="newsletter-email-input"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              disabled={status === 'submitting' || status === 'success'}
              onChange={(e) => {
                setEmail(e.target.value);
                if (status === 'error') {
                  setStatus('idle');
                  setMessage('');
                }
              }}
              aria-invalid={status === 'error'}
              aria-describedby={
                status === 'error'
                  ? 'newsletter-status-error'
                  : status === 'success'
                  ? 'newsletter-status-success'
                  : undefined
              }
              placeholder="Your Email Address *"
              className={`flex-1 min-h-[46px] px-4 py-3 border text-base sm:text-sm focus:outline-none transition-colors ${
                status === 'error'
                  ? isDark
                    ? 'bg-zinc-900 border-rose-500 text-white placeholder-zinc-500'
                    : 'bg-white border-rose-500 text-zinc-900 placeholder-zinc-500'
                  : isDark
                  ? 'bg-zinc-900 border-zinc-700 focus:border-[#0055ff] text-white placeholder-zinc-500'
                  : 'bg-white border-zinc-300 focus:border-zinc-900 text-zinc-900 placeholder-zinc-500'
              }`}
              required
            />
            <button
              id="newsletter-subscribe-button"
              type="submit"
              disabled={status === 'submitting' || status === 'success'}
              className={`min-h-[46px] px-7 py-3 text-white font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                isDark
                  ? 'bg-[#0055ff] hover:bg-[#0044cc]'
                  : 'bg-zinc-900 hover:bg-zinc-800'
              }`}
            >
              {status === 'submitting' ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Subscribing...</span>
                </>
              ) : (
                <span>{status === 'success' ? 'Subscribed' : 'Subscribe'}</span>
              )}
            </button>
          </div>

          <AnimatePresence mode="wait">
            {status === 'success' && (
              <motion.div
                id="newsletter-status-success"
                role="status"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className={`mt-3 p-3 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  isDark
                    ? 'bg-emerald-950/40 border-emerald-800 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-800'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>{message}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStatus('idle');
                    setMessage('');
                  }}
                  className="text-[11px] font-semibold underline underline-offset-4 cursor-pointer min-h-[32px] px-1"
                >
                  Add another email
                </button>
              </motion.div>
            )}

            {status === 'error' && (
              <motion.div
                id="newsletter-status-error"
                role="alert"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className={`mt-3 p-3 border text-xs flex items-center justify-center gap-2 ${
                  isDark
                    ? 'bg-red-950/40 border-red-800 text-red-300'
                    : 'bg-rose-50 border-rose-300 text-rose-700'
                }`}
              >
                <AlertCircle size={15} className="shrink-0" />
                <span>{message}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      </div>
    </div>
  );
};
