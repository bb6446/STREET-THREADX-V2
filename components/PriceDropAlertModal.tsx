import React, { useState, useEffect } from 'react';
import { Bell, BellRing, Mail, X, Check, Trash2, Lock, ArrowDownRight } from 'lucide-react';
import { Product, PriceAlert } from '../types';
import { priceAlertService } from '../services/priceAlertService';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';

interface PriceDropAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  loggedInEmail: string | null;
  loggedInUserId?: string;
  existingAlert?: PriceAlert | null;
  onLoginRequired: () => void;
  onGoogleSignIn?: () => Promise<void>;
  onSuccessToast: (message: string) => void;
}

export const PriceDropAlertModal: React.FC<PriceDropAlertModalProps> = ({
  isOpen,
  onClose,
  product,
  loggedInEmail,
  loggedInUserId,
  existingAlert,
  onLoginRequired,
  onGoogleSignIn,
  onSuccessToast
}) => {
  const { isDark } = useTheme();
  const [targetPriceInput, setTargetPriceInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useOverlayAccessibility({
    isOpen: Boolean(isOpen && product),
    onClose,
  });

  useEffect(() => {
    if (!isOpen || !product) return;
    setErrorMsg('');
    if (existingAlert && existingAlert.status === 'ACTIVE') {
      setTargetPriceInput(String(existingAlert.targetPrice));
    } else {
      const suggested = Math.max(1, Math.round(product.price * 0.85));
      setTargetPriceInput(String(suggested));
    }
  }, [isOpen, product, existingAlert]);

  if (!isOpen || !product) return null;

  const numericTarget = Number(targetPriceInput);
  const isValidThreshold =
    !isNaN(numericTarget) &&
    numericTarget > 0 &&
    numericTarget < product.price;

  const potentialSavings = isValidThreshold ? product.price - numericTarget : 0;
  const discountPercent = isValidThreshold
    ? Math.round(((product.price - numericTarget) / product.price) * 100)
    : 0;

  const applyDiscountPreset = (percentOff: number) => {
    const computed = Math.max(1, Math.round(product.price * (1 - percentOff / 100)));
    setTargetPriceInput(String(computed));
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggedInEmail) return;

    if (isNaN(numericTarget) || numericTarget <= 0) {
      setErrorMsg('Please enter a valid positive target price.');
      return;
    }
    if (numericTarget >= product.price) {
      setErrorMsg(`Target price must be lower than current price (৳${product.price.toLocaleString()}).`);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      const { updatedExisting } = await priceAlertService.subscribePriceAlert({
        userEmail: loggedInEmail,
        userId: loggedInUserId,
        product,
        targetPrice: numericTarget
      });

      onSuccessToast(
        updatedExisting
          ? `Price alert updated: We will email ${loggedInEmail} if ${product.name} drops below ৳${numericTarget.toLocaleString()}.`
          : `Subscribed! We will email ${loggedInEmail} if ${product.name} drops below ৳${numericTarget.toLocaleString()}.`
      );
      onClose();
    } catch (err: any) {
      console.error('Failed to save price alert subscription:', err);
      setErrorMsg(err?.message || 'Unable to save subscription. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveAlert = async () => {
    if (!existingAlert) return;
    setIsRemoving(true);
    setErrorMsg('');
    try {
      await priceAlertService.removePriceAlert(existingAlert.id);
      onSuccessToast(`Price drop alert removed for ${product.name}.`);
      onClose();
    } catch (err: any) {
      console.error('Failed to remove price alert:', err);
      setErrorMsg(err?.message || 'Failed to remove alert.');
    } finally {
      setIsRemoving(false);
    }
  };

  const handleInlineGoogleLogin = async () => {
    if (!onGoogleSignIn) return;
    setIsSigningIn(true);
    setErrorMsg('');
    try {
      await onGoogleSignIn();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sign-in was cancelled or blocked.');
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[180] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="price-drop-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        className={`relative w-full max-w-md max-h-[90dvh] flex flex-col border-t sm:border shadow-2xl overflow-hidden font-sans animate-in zoom-in-95 duration-200 pb-safe ${
          isDark
            ? 'bg-[#0a0a0a] text-gray-100 border-zinc-800'
            : 'bg-white text-zinc-900 border-zinc-200'
        }`}
      >
        {/* Header */}
        <div
          className={`shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b ${
            isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-zinc-50'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-2 shrink-0 ${
                isDark ? 'bg-[#0055ff]/15 text-[#4da6ff]' : 'bg-zinc-900 text-white'
              }`}
            >
              {existingAlert ? <BellRing size={18} /> : <Bell size={18} />}
            </div>
            <div className="min-w-0">
              <h2
                id="price-drop-modal-title"
                className={`text-base font-semibold leading-tight truncate ${
                  isDark ? 'text-white' : 'text-zinc-900'
                }`}
              >
                {existingAlert ? 'Manage Price Drop Alert' : 'Notify Me on Price Drop'}
              </h2>
              <p className={`text-xs truncate ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Instant email notification when threshold is met
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close price drop alert dialog"
            className={`min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:text-white hover:border-zinc-600'
                : 'border-zinc-200 bg-white text-zinc-700 hover:text-zinc-950 hover:border-zinc-400'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Product Summary Strip */}
          <div
            className={`flex items-center gap-3.5 px-4 sm:px-5 py-3.5 border-b ${
              isDark ? 'bg-zinc-900/50 border-zinc-800' : 'bg-[#FAEDEB]/50 border-zinc-200'
            }`}
          >
            {product.images?.[0] && (
              <img
                src={product.images[0]}
                alt={product.name}
                referrerPolicy="no-referrer"
                className={`w-12 h-12 object-cover border shrink-0 ${
                  isDark ? 'border-zinc-800 bg-black' : 'border-zinc-200 bg-white'
                }`}
              />
            )}
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-medium truncate ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                {product.name}
              </p>
              <div className={`flex items-center gap-2 text-xs mt-0.5 tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                <span>Current price:</span>
                <span className={`font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                  ৳{product.price.toLocaleString()}
                </span>
                {product.originalPrice && product.originalPrice > product.price && (
                  <span className="line-through text-zinc-500">
                    ৳{product.originalPrice.toLocaleString()}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {!loggedInEmail ? (
              <div className="space-y-4">
                <div
                  className={`p-4 border flex items-start gap-3 ${
                    isDark ? 'bg-zinc-900/70 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                  }`}
                >
                  <Lock size={18} className={`shrink-0 mt-0.5 ${isDark ? 'text-[#4da6ff]' : 'text-zinc-900'}`} />
                  <div className="space-y-1 text-sm">
                    <p className={`font-medium ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                      Customer sign-in required
                    </p>
                    <p className={`text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Sign in to your customer account so we can save your target threshold and email you automatically when this item drops in price.
                    </p>
                  </div>
                </div>

                {errorMsg && (
                  <p
                    role="alert"
                    className={`text-xs border px-3 py-2 ${
                      isDark
                        ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
                        : 'text-rose-700 bg-rose-50 border-rose-200'
                    }`}
                  >
                    {errorMsg}
                  </p>
                )}

                <div className="flex flex-col gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onLoginRequired}
                    className={`w-full min-h-[46px] py-2.5 px-4 text-white text-sm font-medium transition-colors cursor-pointer ${
                      isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
                    }`}
                  >
                    Sign In to Subscribe
                  </button>
                  {onGoogleSignIn && (
                    <button
                      type="button"
                      disabled={isSigningIn}
                      onClick={handleInlineGoogleLogin}
                      className={`w-full min-h-[46px] py-2.5 px-4 border text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer ${
                        isDark
                          ? 'border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-100'
                          : 'border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-900'
                      }`}
                    >
                      {isSigningIn ? 'Connecting Google Account...' : 'Continue with Google'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className={`w-full min-h-[44px] py-2 px-4 text-xs font-medium transition-colors cursor-pointer ${
                      isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {/* Subscriber Email Notice */}
                <div
                  className={`flex items-center justify-between px-3.5 py-2.5 border text-xs ${
                    isDark ? 'bg-zinc-900/70 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                  }`}
                >
                  <div className={`flex items-center gap-2 min-w-0 ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                    <Mail size={14} className={`shrink-0 ${isDark ? 'text-[#4da6ff]' : 'text-zinc-900'}`} />
                    <span className={`shrink-0 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>Notify:</span>
                    <span className={`font-medium truncate ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                      {loggedInEmail}
                    </span>
                  </div>
                  <span className={`text-[11px] font-medium shrink-0 ml-2 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    Verified
                  </span>
                </div>

                {/* Target Price Input */}
                <div className="space-y-2">
                  <label
                    htmlFor="target-threshold-price"
                    className={`block text-xs font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}
                  >
                    Notify me if price drops below
                  </label>
                  <div className="relative">
                    <span
                      className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-medium ${
                        isDark ? 'text-zinc-400' : 'text-zinc-500'
                      }`}
                    >
                      ৳
                    </span>
                    <input
                      id="target-threshold-price"
                      type="number"
                      min={1}
                      max={Math.max(1, product.price - 1)}
                      step="1"
                      required
                      value={targetPriceInput}
                      onChange={(e) => {
                        setTargetPriceInput(e.target.value);
                        setErrorMsg('');
                      }}
                      aria-invalid={Boolean(errorMsg)}
                      aria-describedby={errorMsg ? 'price-drop-error' : undefined}
                      placeholder={`e.g. ${Math.max(1, Math.round(product.price * 0.85))}`}
                      className={`w-full min-h-[46px] pl-8 pr-4 py-2.5 border outline-none text-base font-medium tabular-nums transition-all ${
                        errorMsg
                          ? 'border-rose-500'
                          : isDark
                          ? 'bg-zinc-900 border-zinc-700 focus:border-[#0055ff] text-white'
                          : 'bg-zinc-50 border-zinc-300 focus:border-zinc-900 text-zinc-900'
                      }`}
                    />
                  </div>

                  {/* Quick Threshold Presets */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className={`text-xs mr-1 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Quick target:
                    </span>
                    {[10, 20, 30].map((pct) => {
                      const presetVal = Math.max(1, Math.round(product.price * (1 - pct / 100)));
                      const isSelected = Number(targetPriceInput) === presetVal;
                      return (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => applyDiscountPreset(pct)}
                          className={`min-h-[44px] px-3 py-1.5 text-xs font-medium tabular-nums transition-colors cursor-pointer border ${
                            isSelected
                              ? isDark
                                ? 'bg-[#0055ff] border-[#0055ff] text-white'
                                : 'bg-zinc-900 border-zinc-900 text-white'
                              : isDark
                              ? 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600 hover:text-white'
                              : 'bg-zinc-50 border-zinc-300 text-zinc-700 hover:border-zinc-900 hover:text-zinc-950'
                          }`}
                        >
                          -{pct}% (৳{presetVal.toLocaleString()})
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Savings Estimate */}
                {isValidThreshold && (
                  <div
                    className={`flex items-center justify-between px-3.5 py-2.5 border text-xs tabular-nums ${
                      isDark
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      <ArrowDownRight size={14} className={isDark ? 'text-emerald-400' : 'text-emerald-600'} />
                      Threshold Discount
                    </span>
                    <span className={`font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                      Save ৳{potentialSavings.toLocaleString()} ({discountPercent}% off)
                    </span>
                  </div>
                )}

                {errorMsg && (
                  <p
                    id="price-drop-error"
                    role="alert"
                    className={`text-xs border px-3 py-2 ${
                      isDark
                        ? 'text-rose-400 bg-rose-500/10 border-rose-500/30'
                        : 'text-rose-700 bg-rose-50 border-rose-200'
                    }`}
                  >
                    {errorMsg}
                  </p>
                )}

                {/* Actions */}
                <div className="flex flex-col gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting || isRemoving}
                    className={`w-full min-h-[46px] py-2.5 px-4 text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${
                      isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Saving Alert...</span>
                      </>
                    ) : (
                      <>
                        <Check size={16} />
                        <span>{existingAlert ? 'Update Price Alert' : 'Save Price Alert'}</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    {existingAlert ? (
                      <button
                        type="button"
                        disabled={isRemoving || isSubmitting}
                        onClick={handleRemoveAlert}
                        className={`min-h-[44px] px-3 py-2 text-xs font-medium transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${
                          isDark
                            ? 'text-rose-400 hover:text-rose-300 hover:bg-rose-500/10'
                            : 'text-rose-600 hover:text-rose-700 hover:bg-rose-50'
                        }`}
                      >
                        <Trash2 size={14} />
                        <span>{isRemoving ? 'Removing...' : 'Unsubscribe Alert'}</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className={`min-h-[44px] px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        isDark
                          ? 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                          : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                      }`}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
