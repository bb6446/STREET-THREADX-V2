import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { newsletterService } from '../services/newsletterService';

export const NewsletterSubscription: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setStatus('submitting');
    setMessage('');

    try {
      const response = await newsletterService.subscribeEmail(email, { source: 'footer' });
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
        <h4 className="heading-font text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white tracking-tight">
          {compact ? 'Subscribe To Get Offers In Your Inbox' : 'Subscribe To Get Offers In Your Inbox'}
        </h4>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-md mx-auto">
          Claim early product drops, archive restocks, and exclusive member offers from STREET THREADX.
        </p>
      </div>

      <div id="newsletter-subscription-form-container" className="w-full">
        <form id="newsletter-subscription-form" onSubmit={handleSubmit} className="relative">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="newsletter-email-input"
              type="email"
              value={email}
              disabled={status === 'submitting' || status === 'success'}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your Email Address *"
              className="flex-1 min-h-[46px] px-4 py-3 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 focus:border-zinc-900 dark:focus:border-[#0055ff] text-zinc-900 dark:text-white text-sm placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none transition-colors"
              required
            />
            <button
              id="newsletter-subscribe-button"
              type="submit"
              disabled={status === 'submitting' || status === 'success'}
              className="min-h-[46px] px-7 py-3 bg-zinc-900 dark:bg-[#0055ff] hover:bg-zinc-800 dark:hover:bg-[#0044cc] text-white font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              {status === 'submitting' ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Subscribing...</span>
                </>
              ) : (
                <span>Subscribe</span>
              )}
            </button>
          </div>

          <AnimatePresence mode="wait">
            {status === 'success' && (
              <motion.div
                id="newsletter-status-success"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="mt-3 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center justify-center gap-2"
              >
                <CheckCircle2 size={15} className="shrink-0" />
                <span>{message}</span>
              </motion.div>
            )}

            {status === 'error' && (
              <motion.div
                id="newsletter-status-error"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="mt-3 p-3 bg-rose-50 dark:bg-red-950/40 border border-rose-300 dark:border-red-800 text-rose-700 dark:text-red-300 text-xs flex items-center justify-center gap-2"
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
