import React, { useState, useEffect } from 'react';
import { Bell, BellRing, Mail, X, Check, Trash2, Lock, ArrowDownRight } from 'lucide-react';
import { Product, PriceAlert } from '../types';
import { priceAlertService } from '../services/priceAlertService';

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
  const [targetPriceInput, setTargetPriceInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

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
      className="fixed inset-0 z-[180] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="price-drop-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative w-full max-w-md bg-[#071324] text-gray-100 border border-[#1C3A6E] rounded-xl shadow-2xl overflow-hidden font-sans animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1C3A6E] bg-[#061122]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#0055ff]/15 text-[#4da6ff]">
              {existingAlert ? <BellRing size={18} /> : <Bell size={18} />}
            </div>
            <div>
              <h2
                id="price-drop-modal-title"
                className="text-base font-semibold text-white leading-tight"
              >
                {existingAlert ? 'Manage Price Drop Alert' : 'Notify Me on Price Drop'}
              </h2>
              <p className="text-xs text-gray-400">
                Instant email notification when threshold is met
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close price drop dialog"
            className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-[#112A4A] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Product Summary Strip */}
        <div className="flex items-center gap-3.5 px-5 py-3.5 bg-[#0A192F] border-b border-[#1C3A6E]/70">
          {product.images?.[0] && (
            <img
              src={product.images[0]}
              alt={product.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded object-cover border border-[#1C3A6E] bg-[#0d0d0d] shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white truncate">{product.name}</p>
            <div className="flex items-center gap-2 text-xs text-gray-400 mt-0.5 tabular-nums">
              <span>Current price:</span>
              <span className="font-semibold text-white">৳{product.price.toLocaleString()}</span>
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="line-through text-gray-500">
                  ৳{product.originalPrice.toLocaleString()}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4">
          {!loggedInEmail ? (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-[#0A192F] border border-[#1C3A6E] flex items-start gap-3">
                <Lock size={18} className="text-[#4da6ff] shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <p className="font-medium text-white">Customer sign-in required</p>
                  <p className="text-xs text-gray-400 leading-relaxed">
                    Sign in to your customer account so we can save your target threshold and email you automatically when this item drops in price.
                  </p>
                </div>
              </div>

              {errorMsg && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onLoginRequired}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0055ff] hover:bg-[#0044cc] text-white text-sm font-medium transition-colors"
                >
                  Sign In to Subscribe
                </button>
                {onGoogleSignIn && (
                  <button
                    type="button"
                    disabled={isSigningIn}
                    onClick={handleInlineGoogleLogin}
                    className="w-full py-2.5 px-4 rounded-lg border border-[#1C3A6E] bg-[#0B1A2F] hover:bg-[#112A4A] text-gray-100 text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    {isSigningIn ? 'Connecting Google Account...' : 'Continue with Google'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2 px-4 text-xs font-medium text-gray-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Subscriber Email Notice */}
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#0A192F] border border-[#1C3A6E]/80 text-xs">
                <div className="flex items-center gap-2 text-gray-300 min-w-0">
                  <Mail size={14} className="text-[#4da6ff] shrink-0" />
                  <span className="text-gray-400 shrink-0">Notify:</span>
                  <span className="font-medium text-white truncate">{loggedInEmail}</span>
                </div>
                <span className="text-[11px] text-emerald-400 font-medium shrink-0 ml-2">
                  Verified
                </span>
              </div>

              {/* Target Price Input */}
              <div className="space-y-2">
                <label
                  htmlFor="target-threshold-price"
                  className="block text-xs font-medium text-gray-300"
                >
                  Notify me if price drops below
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-medium text-gray-400">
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
                    placeholder={`e.g. ${Math.max(1, Math.round(product.price * 0.85))}`}
                    className="w-full pl-8 pr-4 py-2.5 rounded-lg bg-[#061122] border border-[#1C3A6E] focus:border-[#4da6ff] focus:ring-2 focus:ring-[#4da6ff]/25 outline-none text-base font-medium text-white tabular-nums transition-all"
                  />
                </div>

                {/* Quick Threshold Presets */}
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs text-gray-400 mr-1">Quick target:</span>
                  {[10, 20, 30].map((pct) => {
                    const presetVal = Math.max(1, Math.round(product.price * (1 - pct / 100)));
                    const isSelected = Number(targetPriceInput) === presetVal;
                    return (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => applyDiscountPreset(pct)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium tabular-nums transition-colors ${
                          isSelected
                            ? 'bg-[#0055ff] text-white'
                            : 'bg-[#0B1A2F] border border-[#1C3A6E] text-gray-300 hover:border-[#4da6ff] hover:text-white'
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
                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 tabular-nums">
                  <span className="flex items-center gap-1.5 font-medium">
                    <ArrowDownRight size={14} className="text-emerald-400" />
                    Threshold Discount
                  </span>
                  <span className="font-semibold text-emerald-400">
                    Save ৳{potentialSavings.toLocaleString()} ({discountPercent}% off)
                  </span>
                </div>
              )}

              {errorMsg && (
                <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}

              {/* Actions */}
              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || isRemoving}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0055ff] hover:bg-[#0044cc] text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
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
                      className="px-3 py-2 rounded-lg text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors flex items-center gap-1.5 disabled:opacity-50"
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
                    className="px-4 py-2 rounded-lg text-xs font-medium text-gray-400 hover:text-white hover:bg-[#112A4A] transition-colors"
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
  );
};
