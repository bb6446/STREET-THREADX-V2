import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Percent,
  Trash2,
  X,
} from 'lucide-react';
import { Product } from '../../../types';
import { api } from '../../services/api';
import { useOverlayAccessibility } from '../../../hooks/useOverlayAccessibility';

type AdjustmentMode = 'percentage' | 'fixed';
type AdjustmentDirection = 'increase' | 'decrease';
type RoundingStep = 1 | 10 | 50;

export interface BulkPriceAdjustmentModalProps {
  isOpen: boolean;
  selectedProducts: Product[];
  isDark: boolean;
  onClose: () => void;
  onRemoveProduct: (productId: string) => void;
  onSuccess: (result: {
    updatedProducts: Product[];
    updatedCount: number;
    failedCount: number;
  }) => void;
  showToast: (msg: string) => void;
}

interface ComputedPricePreview {
  product: Product;
  currentRegular: number;
  currentDiscount: number | null;
  newRegular: number;
  nextDiscount: number | null;
  delta: number;
  discountCleared: boolean;
  wasClamped: boolean;
  changed: boolean;
}

export function getProductRegularPrice(product: Product): number {
  if (product.originalPrice && product.originalPrice > product.price) {
    return Math.round(product.originalPrice);
  }
  return Math.round(product.price);
}

export function getProductDiscountPrice(product: Product): number | null {
  if (product.originalPrice && product.originalPrice > product.price) {
    return Math.round(product.price);
  }
  return null;
}

function roundToStep(value: number, step: RoundingStep): number {
  if (step === 1) return Math.round(value);
  return Math.round(value / step) * step;
}

const PERCENT_PRESETS = [5, 10, 15, 20, 25];
const FIXED_PRESETS = [50, 100, 200, 300, 500];

export const BulkPriceAdjustmentModal: React.FC<BulkPriceAdjustmentModalProps> = ({
  isOpen,
  selectedProducts,
  isDark,
  onClose,
  onRemoveProduct,
  onSuccess,
  showToast,
}) => {
  const [mode, setMode] = useState<AdjustmentMode>('percentage');
  const [direction, setDirection] = useState<AdjustmentDirection>('increase');
  const [amountInput, setAmountInput] = useState<string>('10');
  const [roundingStep, setRoundingStep] = useState<RoundingStep>(1);
  const [isApplying, setIsApplying] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useOverlayAccessibility({
    isOpen,
    onClose: isApplying ? undefined : onClose,
    lockScroll: true,
    closeOnEscape: !isApplying,
    restoreFocus: true,
  });

  useEffect(() => {
    if (isOpen) {
      setSubmitError('');
      setIsApplying(false);
    }
  }, [isOpen]);

  const parsedAmount = useMemo(() => {
    const trimmed = amountInput.trim();
    if (!trimmed) return Number.NaN;
    return Number(trimmed);
  }, [amountInput]);

  const validationError = useMemo(() => {
    if (selectedProducts.length === 0) {
      return 'Select at least one product to adjust prices.';
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return mode === 'percentage'
        ? 'Enter a percentage greater than 0%.'
        : 'Enter an amount greater than ৳0.';
    }
    if (mode === 'percentage') {
      if (direction === 'decrease' && parsedAmount >= 100) {
        return 'Percentage decrease must be less than 100%.';
      }
      if (direction === 'increase' && parsedAmount > 500) {
        return 'Percentage increase cannot exceed 500% in a single bulk update.';
      }
    } else if (parsedAmount > 500_000) {
      return 'Fixed adjustment cannot exceed ৳500,000.';
    }
    return '';
  }, [selectedProducts.length, parsedAmount, mode, direction]);

  const previews: ComputedPricePreview[] = useMemo(() => {
    const isValidAmount = !validationError;
    return selectedProducts.map((product) => {
      const currentRegular = getProductRegularPrice(product);
      const currentDiscount = getProductDiscountPrice(product);

      if (!isValidAmount) {
        return {
          product,
          currentRegular,
          currentDiscount,
          newRegular: currentRegular,
          nextDiscount: currentDiscount,
          delta: 0,
          discountCleared: false,
          wasClamped: false,
          changed: false,
        };
      }

      const rawValue =
        mode === 'percentage'
          ? direction === 'increase'
            ? currentRegular * (1 + parsedAmount / 100)
            : currentRegular * (1 - parsedAmount / 100)
          : direction === 'increase'
            ? currentRegular + parsedAmount
            : currentRegular - parsedAmount;

      const stepped = roundToStep(rawValue, roundingStep);
      const newRegular = Math.max(1, Math.min(1_000_000, stepped));
      const wasClamped = stepped < 1 || stepped > 1_000_000;

      const discountCleared = currentDiscount !== null && newRegular <= currentDiscount;
      const nextDiscount = discountCleared ? null : currentDiscount;

      return {
        product,
        currentRegular,
        currentDiscount,
        newRegular,
        nextDiscount,
        delta: newRegular - currentRegular,
        discountCleared,
        wasClamped,
        changed: newRegular !== currentRegular || nextDiscount !== currentDiscount,
      };
    });
  }, [selectedProducts, validationError, mode, direction, parsedAmount, roundingStep]);

  const changedItems = useMemo(
    () => previews.filter((item) => item.changed),
    [previews]
  );

  const discountClearedCount = useMemo(
    () => previews.filter((item) => item.discountCleared).length,
    [previews]
  );

  const clampedCount = useMemo(
    () => previews.filter((item) => item.wasClamped).length,
    [previews]
  );

  const canSubmit =
    !isApplying &&
    !validationError &&
    changedItems.length > 0;

  const handleModeChange = (nextMode: AdjustmentMode) => {
    setMode(nextMode);
    setSubmitError('');
    if (nextMode === 'percentage' && (!amountInput || Number(amountInput) >= 100)) {
      setAmountInput('10');
    } else if (nextMode === 'fixed' && (!amountInput || Number(amountInput) <= 20)) {
      setAmountInput('100');
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (validationError) {
      setSubmitError(validationError);
      return;
    }
    if (changedItems.length === 0) {
      setSubmitError('No product regular prices would change with these settings.');
      return;
    }

    setIsApplying(true);
    try {
      const result = await api.bulkUpdateAdminProductPrices(
        changedItems.map((item) => ({
          productId: item.product.id,
          regularPrice: item.newRegular,
          discountPrice: item.nextDiscount,
        }))
      );

      if (result.failed.length > 0 && result.updated.length === 0) {
        setSubmitError(result.failed[0]?.error || 'Failed to update product prices.');
        return;
      }

      onSuccess({
        updatedProducts: result.updated,
        updatedCount: result.updated.length,
        failedCount: result.failed.length,
      });

      if (result.failed.length > 0) {
        showToast(
          `Updated ${result.updated.length} product(s); ${result.failed.length} failed.`
        );
      } else {
        showToast(`Updated regular prices for ${result.updated.length} product(s).`);
      }
      onClose();
    } catch (err: any) {
      setSubmitError(err?.message || 'Could not apply bulk price update.');
    } finally {
      setIsApplying(false);
    }
  };

  if (!isOpen) return null;

  const surfaceClass = isDark
    ? 'bg-[#111113] border-zinc-800 text-zinc-100'
    : 'bg-white border-zinc-200 text-zinc-900';
  const mutedTextClass = isDark ? 'text-zinc-400' : 'text-zinc-500';
  const subtleBgClass = isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-50 border-zinc-200';
  const dividerClass = isDark ? 'border-zinc-800' : 'border-zinc-200';
  const inputClass = isDark
    ? 'bg-zinc-950 border-zinc-800 text-white placeholder-zinc-500 focus:border-white'
    : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-zinc-900';

  const presets = mode === 'percentage' ? PERCENT_PRESETS : FIXED_PRESETS;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-price-modal-title"
    >
      <div
        className="absolute inset-0 bg-black/65 backdrop-blur-xs"
        onClick={() => !isApplying && onClose()}
      />

      <form
        onSubmit={handleApply}
        className={`relative w-full max-w-3xl max-h-[90dvh] flex flex-col border shadow-2xl overflow-hidden ${surfaceClass}`}
      >
        {/* Header */}
        <div className={`px-5 sm:px-6 py-4 border-b flex items-center justify-between gap-4 shrink-0 ${dividerClass}`}>
          <div className="min-w-0">
            <h2
              id="bulk-price-modal-title"
              className={`text-base sm:text-lg font-bold tracking-tight ${
                isDark ? 'text-white' : 'text-zinc-900'
              }`}
            >
              Bulk Regular Price Adjustment
            </h2>
            <p className={`text-xs mt-0.5 ${mutedTextClass}`}>
              Adjust regular prices across{' '}
              <span className="font-mono tabular-nums font-semibold">
                {selectedProducts.length}
              </span>{' '}
              selected product{selectedProducts.length === 1 ? '' : 's'} by percentage or fixed BDT amount.
            </p>
          </div>

          <button
            type="button"
            disabled={isApplying}
            onClick={onClose}
            aria-label="Close bulk price adjustment"
            className={`w-11 h-11 shrink-0 flex items-center justify-center border transition-colors cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'border-zinc-800 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Controls Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Adjustment Type */}
            <div className="space-y-1.5">
              <span className={`block text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                Adjustment Type
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => handleModeChange('percentage')}
                  className={`min-h-[44px] px-3 text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    mode === 'percentage'
                      ? isDark
                        ? 'bg-white text-zinc-900 border-white'
                        : 'bg-zinc-900 text-white border-zinc-900'
                      : isDark
                        ? 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:bg-zinc-900'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  <Percent className="w-3.5 h-3.5" />
                  Percentage (%)
                </button>
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => handleModeChange('fixed')}
                  className={`min-h-[44px] px-3 text-xs font-semibold border inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    mode === 'fixed'
                      ? isDark
                        ? 'bg-white text-zinc-900 border-white'
                        : 'bg-zinc-900 text-white border-zinc-900'
                      : isDark
                        ? 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:bg-zinc-900'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  <span className="font-mono font-bold">৳</span>
                  Fixed Amount (৳)
                </button>
              </div>
            </div>

            {/* Direction */}
            <div className="space-y-1.5">
              <span className={`block text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                Direction
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => {
                    setDirection('increase');
                    setSubmitError('');
                  }}
                  className={`min-h-[44px] px-3 text-xs font-semibold border transition-colors cursor-pointer ${
                    direction === 'increase'
                      ? isDark
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-500'
                      : isDark
                        ? 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:bg-zinc-900'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  + Increase Price
                </button>
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => {
                    setDirection('decrease');
                    setSubmitError('');
                  }}
                  className={`min-h-[44px] px-3 text-xs font-semibold border transition-colors cursor-pointer ${
                    direction === 'decrease'
                      ? isDark
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/60'
                        : 'bg-amber-50 text-amber-800 border-amber-500'
                      : isDark
                        ? 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:bg-zinc-900'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  − Decrease Price
                </button>
              </div>
            </div>
          </div>

          {/* Amount Input & Rounding */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <div className="sm:col-span-2 space-y-2">
              <label
                htmlFor="bulk-price-amount-input"
                className={`block text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}
              >
                {mode === 'percentage' ? 'Percentage Value (%)' : 'Fixed Amount (৳)'}
              </label>
              <div className="relative flex items-center">
                <span
                  className={`absolute left-3.5 text-sm font-mono font-semibold pointer-events-none ${mutedTextClass}`}
                >
                  {direction === 'increase' ? '+' : '−'}
                  {mode === 'fixed' ? '৳' : ''}
                </span>
                <input
                  id="bulk-price-amount-input"
                  type="number"
                  inputMode="decimal"
                  step={mode === 'percentage' ? '0.5' : '1'}
                  min={0.01}
                  max={mode === 'percentage' ? (direction === 'decrease' ? 99.9 : 500) : 500000}
                  disabled={isApplying}
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    setSubmitError('');
                  }}
                  placeholder={mode === 'percentage' ? '10' : '150'}
                  className={`w-full min-h-[44px] pl-10 pr-10 py-2 border text-sm font-mono tabular-nums focus:outline-none ${inputClass}`}
                />
                {mode === 'percentage' && (
                  <span
                    className={`absolute right-3.5 text-sm font-mono font-semibold pointer-events-none ${mutedTextClass}`}
                  >
                    %
                  </span>
                )}
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`text-[11px] mr-1 ${mutedTextClass}`}>Quick:</span>
                {presets.map((preset) => {
                  const isActive = Number(amountInput) === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      disabled={isApplying}
                      onClick={() => {
                        setAmountInput(String(preset));
                        setSubmitError('');
                      }}
                      className={`min-h-[32px] px-2.5 text-xs font-mono tabular-nums border transition-colors cursor-pointer ${
                        isActive
                          ? isDark
                            ? 'bg-white text-zinc-900 border-white font-semibold'
                            : 'bg-zinc-900 text-white border-zinc-900 font-semibold'
                          : isDark
                            ? 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-600'
                            : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      {direction === 'increase' ? '+' : '−'}
                      {mode === 'fixed' ? `৳${preset}` : `${preset}%`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="bulk-price-rounding"
                className={`block text-xs font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}
              >
                Rounding
              </label>
              <select
                id="bulk-price-rounding"
                disabled={isApplying}
                value={roundingStep}
                onChange={(e) => setRoundingStep(Number(e.target.value) as RoundingStep)}
                className={`w-full min-h-[44px] px-3 py-2 border text-xs font-medium focus:outline-none cursor-pointer ${inputClass}`}
              >
                <option value={1}>Exact (Nearest ৳1)</option>
                <option value={10}>Nearest ৳10</option>
                <option value={50}>Nearest ৳50</option>
              </select>
            </div>
          </div>

          {/* Validation / Error Banners */}
          {(validationError || submitError) && (
            <div
              role="alert"
              className={`p-3 border text-xs flex items-start gap-2 ${
                isDark
                  ? 'bg-rose-950/40 border-rose-900 text-rose-200'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError || validationError}</span>
            </div>
          )}

          {!validationError && discountClearedCount > 0 && (
            <div
              className={`p-3 border text-xs flex items-start gap-2 ${
                isDark
                  ? 'bg-amber-950/35 border-amber-900/70 text-amber-200'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {discountClearedCount} product{discountClearedCount === 1 ? '' : 's'} will have
                their active sale price cleared because the new regular price is at or below the
                existing discount price.
              </span>
            </div>
          )}

          {!validationError && clampedCount > 0 && (
            <div
              className={`p-3 border text-xs flex items-start gap-2 ${
                isDark
                  ? 'bg-amber-950/35 border-amber-900/70 text-amber-200'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {clampedCount} product{clampedCount === 1 ? '' : 's'} reached the ৳1 minimum or
                ৳1,000,000 maximum regular price limit.
              </span>
            </div>
          )}

          {/* Live Before / After Preview Table */}
          <div className={`border ${dividerClass}`}>
            <div
              className={`px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs ${subtleBgClass}`}
            >
              <span className={`font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                Live Price Preview ({previews.length} selected)
              </span>
              <span className={`font-mono tabular-nums ${mutedTextClass}`}>
                {changedItems.length} will update
              </span>
            </div>

            {previews.length === 0 ? (
              <div className={`p-6 text-center text-xs ${mutedTextClass}`}>
                No products selected. Close this window and select products from the list.
              </div>
            ) : (
              <div className={`divide-y ${dividerClass}`}>
                {previews.map((row) => (
                  <div
                    key={row.product.id}
                    className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-11 shrink-0 overflow-hidden border ${
                          isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-100 border-zinc-200'
                        }`}
                      >
                        {row.product.images?.[0] && (
                          <img
                            src={row.product.images[0]}
                            alt={row.product.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold truncate ${
                            isDark ? 'text-white' : 'text-zinc-900'
                          }`}
                        >
                          {row.product.name}
                        </p>
                        <div className={`text-[11px] flex flex-wrap items-center gap-x-2 ${mutedTextClass}`}>
                          <span>{row.product.category}</span>
                          {row.currentDiscount !== null && !row.discountCleared && (
                            <span className="font-mono tabular-nums">
                              · Sale ৳{row.currentDiscount.toLocaleString()} kept
                            </span>
                          )}
                          {row.discountCleared && (
                            <span
                              className={`font-medium ${
                                isDark ? 'text-amber-300' : 'text-amber-700'
                              }`}
                            >
                              · Sale ৳{row.currentDiscount?.toLocaleString()} cleared
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="flex items-center gap-2 font-mono tabular-nums text-xs">
                        <span className={mutedTextClass}>
                          ৳{row.currentRegular.toLocaleString()}
                        </span>
                        <ArrowRight className={`w-3.5 h-3.5 ${mutedTextClass}`} />
                        <span
                          className={`font-bold ${
                            row.changed
                              ? isDark
                                ? 'text-white'
                                : 'text-zinc-900'
                              : mutedTextClass
                          }`}
                        >
                          ৳{row.newRegular.toLocaleString()}
                        </span>
                        {row.delta !== 0 && (
                          <span
                            className={`text-[11px] font-semibold ${
                              row.delta > 0
                                ? isDark
                                  ? 'text-emerald-400'
                                  : 'text-emerald-700'
                                : isDark
                                  ? 'text-amber-400'
                                  : 'text-amber-700'
                            }`}
                          >
                            ({row.delta > 0 ? `+৳${row.delta.toLocaleString()}` : `−৳${Math.abs(row.delta).toLocaleString()}`})
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isApplying}
                        onClick={() => onRemoveProduct(row.product.id)}
                        aria-label={`Remove ${row.product.name} from bulk adjustment`}
                        title="Remove from batch"
                        className={`w-9 h-9 flex items-center justify-center border transition-colors cursor-pointer disabled:opacity-40 ${
                          isDark
                            ? 'border-zinc-800 text-zinc-400 hover:text-rose-400 hover:border-rose-900'
                            : 'border-zinc-200 text-zinc-500 hover:text-rose-600 hover:border-rose-300'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div
          className={`px-5 sm:px-6 py-4 border-t flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 shrink-0 ${dividerClass} ${
            isDark ? 'bg-[#111113]' : 'bg-white'
          }`}
        >
          <span className={`text-xs ${mutedTextClass}`}>
            Only regular prices{discountClearedCount > 0 ? ' (and cleared sale prices)' : ''} will be modified.
          </span>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isApplying}
              onClick={onClose}
              className={`min-h-[44px] px-4 border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-900'
                  : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
              }`}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={!canSubmit}
              className={`min-h-[44px] px-5 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                isDark
                  ? 'bg-white text-zinc-900 hover:bg-zinc-200'
                  : 'bg-zinc-900 text-white hover:bg-zinc-800'
              }`}
            >
              {isApplying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Updating {changedItems.length} product{changedItems.length === 1 ? '' : 's'}...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Apply to {changedItems.length} Product{changedItems.length === 1 ? '' : 's'}
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
