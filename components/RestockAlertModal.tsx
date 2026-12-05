import React, { useState, useEffect, useMemo } from 'react';
import { Bell, BellRing, Check, Mail, PackageCheck, Trash2, X } from 'lucide-react';
import { Product, RestockAlert } from '../types';
import { getSizeStock, restockAlertService } from '../services/restockAlertService';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';

interface RestockAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  initialSize?: string;
  initialColor?: string;
  loggedInEmail: string | null;
  loggedInUserId?: string;
  existingAlerts?: RestockAlert[];
  onEmailSaved?: (email: string) => void;
  onSuccessToast: (message: string) => void;
}

export const RestockAlertModal: React.FC<RestockAlertModalProps> = ({
  isOpen,
  onClose,
  product,
  initialSize,
  initialColor,
  loggedInEmail,
  loggedInUserId,
  existingAlerts = [],
  onEmailSaved,
  onSuccessToast
}) => {
  const { isDark } = useTheme();
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [emailInput, setEmailInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [removingAlertId, setRemovingAlertId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useOverlayAccessibility({
    isOpen: Boolean(isOpen && product),
    onClose,
  });

  const availableSizes = useMemo(() => {
    if (!product) return [];
    return product.sizes && product.sizes.length > 0 ? product.sizes : ['One Size'];
  }, [product]);

  useEffect(() => {
    if (!isOpen || !product) return;
    setErrorMsg('');

    const defaultColor = initialColor || product.colors?.[0] || '';
    setSelectedColor(defaultColor);

    const sizes = product.sizes && product.sizes.length > 0 ? product.sizes : ['One Size'];
    if (initialSize && sizes.includes(initialSize) && getSizeStock(product, initialSize, defaultColor) <= 0) {
      setSelectedSizes([initialSize]);
    } else {
      const firstOutOfStock = sizes.find(s => getSizeStock(product, s, defaultColor) <= 0);
      setSelectedSizes([firstOutOfStock || initialSize || sizes[0]]);
    }

    const storedEmail = (() => {
      try {
        return localStorage.getItem('restock_alert_email') || '';
      } catch {
        return '';
      }
    })();
    setEmailInput((loggedInEmail || storedEmail || '').trim());
  }, [isOpen, product, initialSize, initialColor, loggedInEmail]);

  if (!isOpen || !product) return null;

  const activeAlertsForProduct = existingAlerts.filter(
    a => a.productId === product.id && a.status === 'ACTIVE'
  );

  const toggleSizeSelection = (size: string) => {
    setErrorMsg('');
    setSelectedSizes(prev => {
      if (prev.includes(size)) {
        return prev.length > 1 ? prev.filter(s => s !== size) : prev;
      }
      return [...prev, size];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = emailInput.trim().toLowerCase();

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (selectedSizes.length === 0) {
      setErrorMsg('Select at least one size to watch.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      let updatedCount = 0;
      let createdCount = 0;

      for (const size of selectedSizes) {
        const { updatedExisting } = await restockAlertService.subscribeRestockAlert({
          userEmail: normalizedEmail,
          userId: loggedInUserId,
          product,
          size,
          color: selectedColor || undefined
        });
        if (updatedExisting) updatedCount += 1;
        else createdCount += 1;
      }

      try {
        localStorage.setItem('restock_alert_email', normalizedEmail);
      } catch {
        // Ignore storage write errors
      }
      onEmailSaved?.(normalizedEmail);

      const sizeSummary = selectedSizes.join(', ');
      if (createdCount === 0 && updatedCount > 0) {
        onSuccessToast(
          `Restock preference updated: We will email ${normalizedEmail} when ${product.name} (${sizeSummary}) is back in stock.`
        );
      } else {
        onSuccessToast(
          `Restock alert saved! We will email ${normalizedEmail} as soon as ${product.name} (${sizeSummary}) restocks.`
        );
      }
      onClose();
    } catch (err: any) {
      console.error('Failed to save size restock alert:', err);
      setErrorMsg(err?.message || 'Unable to save restock alert. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveAlert = async (alert: RestockAlert) => {
    setRemovingAlertId(alert.id);
    setErrorMsg('');
    try {
      await restockAlertService.removeRestockAlert(alert.id);
      onSuccessToast(`Removed restock alert for ${product.name} (Size ${alert.size}).`);
    } catch (err: any) {
      console.error('Failed to remove restock alert:', err);
      setErrorMsg(err?.message || 'Unable to remove restock alert.');
    } finally {
      setRemovingAlertId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[185] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restock-alert-modal-title"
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
              {activeAlertsForProduct.length > 0 ? <BellRing size={18} /> : <Bell size={18} />}
            </div>
            <div className="min-w-0">
              <h2
                id="restock-alert-modal-title"
                className={`text-base font-semibold leading-tight truncate ${
                  isDark ? 'text-white' : 'text-zinc-900'
                }`}
              >
                Size Restock Alert
              </h2>
              <p className={`text-xs truncate ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Get notified immediately when your size is restocked
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close restock alert dialog"
            className={`min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:text-white hover:border-zinc-600'
                : 'border-zinc-200 bg-white text-zinc-700 hover:text-zinc-950 hover:border-zinc-400'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Product Summary */}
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
                <span className={`font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                  ৳{product.price.toLocaleString()}
                </span>
                <span>·</span>
                <span
                  className={`font-medium ${
                    product.stock <= 0
                      ? isDark
                        ? 'text-rose-400'
                        : 'text-rose-600'
                      : isDark
                      ? 'text-amber-400'
                      : 'text-amber-700'
                  }`}
                >
                  {product.stock <= 0 ? 'Currently Sold Out' : 'Selected Size Sold Out'}
                </span>
              </div>
            </div>
          </div>

          {/* Form Body */}
          <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4" noValidate>
            {/* Size Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className={`block text-xs font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}>
                  Select size(s) to watch
                </span>
                <span className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  {selectedSizes.length} selected
                </span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {availableSizes.map((size) => {
                  const sizeQty = getSizeStock(product, size, selectedColor);
                  const isSelected = selectedSizes.includes(size);
                  const isAlreadyActive = activeAlertsForProduct.some(a => a.size === size);
                  const isSoldOut = sizeQty <= 0;

                  return (
                    <button
                      key={size}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => toggleSizeSelection(size)}
                      className={`min-h-[48px] relative px-3 py-2 border text-left transition-all cursor-pointer ${
                        isSelected
                          ? isDark
                            ? 'bg-[#0055ff]/20 border-[#4da6ff] text-white ring-1 ring-[#4da6ff]/50'
                            : 'bg-zinc-900 border-zinc-900 text-white'
                          : isDark
                          ? 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          : 'bg-zinc-50 border-zinc-300 text-zinc-800 hover:border-zinc-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold">{size}</span>
                        {isSelected && (
                          <Check size={12} className={`shrink-0 ${isDark ? 'text-[#4da6ff]' : 'text-white'}`} />
                        )}
                      </div>
                      <span
                        className={`block text-[10px] mt-0.5 ${
                          isAlreadyActive
                            ? isDark
                              ? 'text-emerald-400'
                              : 'text-emerald-300'
                            : isSoldOut
                            ? isSelected
                              ? 'text-rose-300'
                              : isDark
                              ? 'text-rose-400'
                              : 'text-rose-600'
                            : isSelected
                            ? 'text-zinc-300'
                            : isDark
                            ? 'text-zinc-400'
                            : 'text-zinc-600'
                        }`}
                      >
                        {isAlreadyActive ? 'Watching' : isSoldOut ? 'Out of stock' : `${sizeQty} left`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Color Variant */}
            {product.colors && product.colors.length > 0 && (
              <div className="space-y-2">
                <label
                  htmlFor="restock-color-select"
                  className={`block text-xs font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}
                >
                  Preferred color
                </label>
                <select
                  id="restock-color-select"
                  value={selectedColor}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className={`w-full min-h-[44px] px-3 py-2 border outline-none text-base sm:text-xs cursor-pointer ${
                    isDark
                      ? 'bg-zinc-900 border-zinc-700 focus:border-[#0055ff] text-white'
                      : 'bg-zinc-50 border-zinc-300 focus:border-zinc-900 text-zinc-900'
                  }`}
                >
                  {product.colors.map(color => (
                    <option
                      key={color}
                      value={color}
                      className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-zinc-900'}
                    >
                      {color}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Email Field */}
            <div className="space-y-2">
              <label
                htmlFor="restock-alert-email"
                className={`block text-xs font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}
              >
                Email address for restock alert
              </label>
              <div className="relative">
                <Mail
                  size={15}
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${
                    isDark ? 'text-[#4da6ff]' : 'text-zinc-500'
                  }`}
                />
                <input
                  id="restock-alert-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  maxLength={200}
                  value={emailInput}
                  onChange={(e) => {
                    setEmailInput(e.target.value);
                    setErrorMsg('');
                  }}
                  aria-invalid={Boolean(errorMsg)}
                  aria-describedby={errorMsg ? 'restock-alert-error' : undefined}
                  placeholder="you@example.com"
                  className={`w-full min-h-[46px] pl-10 pr-4 py-2.5 border outline-none text-base sm:text-sm transition-all ${
                    errorMsg
                      ? 'border-rose-500'
                      : isDark
                      ? 'bg-zinc-900 border-zinc-700 focus:border-[#0055ff] text-white'
                      : 'bg-zinc-50 border-zinc-300 focus:border-zinc-900 text-zinc-900'
                  }`}
                />
              </div>
            </div>

            {/* Existing Active Subscriptions for This Product */}
            {activeAlertsForProduct.length > 0 && (
              <div className="space-y-2 pt-1">
                <p
                  className={`text-[11px] font-medium flex items-center gap-1.5 ${
                    isDark ? 'text-emerald-400' : 'text-emerald-700'
                  }`}
                >
                  <PackageCheck size={13} />
                  Active restock alerts for this product
                </p>
                <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                  {activeAlertsForProduct.map((alert) => (
                    <div
                      key={alert.id}
                      className={`flex items-center justify-between px-3 py-1.5 border text-xs ${
                        isDark ? 'bg-zinc-900/70 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                      }`}
                    >
                      <span className={`truncate ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                        Size <strong className={isDark ? 'text-white' : 'text-zinc-950'}>{alert.size}</strong>
                        {alert.color ? ` · ${alert.color}` : ''} ({alert.userEmail})
                      </span>
                      <button
                        type="button"
                        disabled={removingAlertId === alert.id}
                        onClick={() => handleRemoveAlert(alert)}
                        aria-label={`Unsubscribe size ${alert.size} alert`}
                        className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors shrink-0 ml-1 disabled:opacity-50 cursor-pointer ${
                          isDark
                            ? 'text-rose-400 hover:text-rose-300 hover:bg-rose-500/10'
                            : 'text-rose-600 hover:text-rose-700 hover:bg-rose-50'
                        }`}
                        title="Unsubscribe size alert"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {errorMsg && (
              <p
                id="restock-alert-error"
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
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full min-h-[46px] py-2.5 px-4 text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${
                  isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
                }`}
              >
                {isSubmitting ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Saving Preference...</span>
                  </>
                ) : (
                  <>
                    <Check size={16} />
                    <span>Notify Me When Restocked</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                className={`w-full min-h-[44px] py-2 px-4 text-xs font-medium transition-colors cursor-pointer ${
                  isDark
                    ? 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                }`}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
