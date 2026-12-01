import React, { useState, useEffect, useMemo } from 'react';
import { Bell, BellRing, Check, Mail, PackageCheck, Trash2, X } from 'lucide-react';
import { Product, RestockAlert } from '../types';
import { getSizeStock, restockAlertService } from '../services/restockAlertService';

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
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [emailInput, setEmailInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [removingAlertId, setRemovingAlertId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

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
      className="fixed inset-0 z-[185] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restock-alert-modal-title"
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
              {activeAlertsForProduct.length > 0 ? <BellRing size={18} /> : <Bell size={18} />}
            </div>
            <div>
              <h2
                id="restock-alert-modal-title"
                className="text-base font-semibold text-white leading-tight"
              >
                Size Restock Alert
              </h2>
              <p className="text-xs text-gray-400">
                Get notified immediately when your size is restocked
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close restock alert dialog"
            className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-[#112A4A] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Product Summary */}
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
              <span className="font-semibold text-white">৳{product.price.toLocaleString()}</span>
              <span>·</span>
              <span className={product.stock <= 0 ? 'text-rose-400 font-medium' : 'text-amber-400 font-medium'}>
                {product.stock <= 0 ? 'Currently Sold Out' : 'Selected Size Sold Out'}
              </span>
            </div>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Size Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-gray-300">
                Select size(s) to watch
              </label>
              <span className="text-[11px] text-gray-400">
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
                    onClick={() => toggleSizeSelection(size)}
                    className={`relative px-3 py-2 rounded-lg border text-left transition-all ${
                      isSelected
                        ? 'bg-[#0055ff]/20 border-[#4da6ff] text-white ring-1 ring-[#4da6ff]/50'
                        : 'bg-[#061122] border-[#1C3A6E] text-gray-300 hover:border-[#4da6ff]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold">{size}</span>
                      {isSelected && <Check size={12} className="text-[#4da6ff] shrink-0" />}
                    </div>
                    <span
                      className={`block text-[10px] mt-0.5 ${
                        isAlreadyActive
                          ? 'text-emerald-400'
                          : isSoldOut
                            ? 'text-rose-400'
                            : 'text-gray-400'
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
                className="block text-xs font-medium text-gray-300"
              >
                Preferred color
              </label>
              <select
                id="restock-color-select"
                value={selectedColor}
                onChange={(e) => setSelectedColor(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#061122] border border-[#1C3A6E] focus:border-[#4da6ff] outline-none text-xs text-white"
              >
                {product.colors.map(color => (
                  <option key={color} value={color} className="bg-[#0A192F] text-white">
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
              className="block text-xs font-medium text-gray-300"
            >
              Email address for restock alert
            </label>
            <div className="relative">
              <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#4da6ff]" />
              <input
                id="restock-alert-email"
                type="email"
                required
                maxLength={200}
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="you@example.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#061122] border border-[#1C3A6E] focus:border-[#4da6ff] focus:ring-2 focus:ring-[#4da6ff]/25 outline-none text-sm text-white transition-all"
              />
            </div>
          </div>

          {/* Existing Active Subscriptions for This Product */}
          {activeAlertsForProduct.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[11px] font-medium text-emerald-400 flex items-center gap-1.5">
                <PackageCheck size={13} />
                Active restock alerts for this product
              </p>
              <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                {activeAlertsForProduct.map((alert) => (
                  <div
                    key={alert.id}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0A192F] border border-[#1C3A6E]/80 text-xs"
                  >
                    <span className="text-gray-200 truncate">
                      Size <strong className="text-white">{alert.size}</strong>
                      {alert.color ? ` · ${alert.color}` : ''} ({alert.userEmail})
                    </span>
                    <button
                      type="button"
                      disabled={removingAlertId === alert.id}
                      onClick={() => handleRemoveAlert(alert)}
                      className="text-rose-400 hover:text-rose-300 p-1 rounded hover:bg-rose-500/10 transition-colors shrink-0 ml-2 disabled:opacity-50"
                      title="Unsubscribe size alert"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
              {errorMsg}
            </p>
          )}

          {/* Actions */}
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0055ff] hover:bg-[#0044cc] text-white text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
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
              className="w-full py-2 px-4 rounded-lg text-xs font-medium text-gray-400 hover:text-white hover:bg-[#112A4A] transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
