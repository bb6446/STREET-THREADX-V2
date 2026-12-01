import React, { useState } from 'react';
import { Tag, Plus, Copy, Check, Trash2, Loader2, Power } from 'lucide-react';
import { DiscountCode } from '../../../types';
import { api } from '../../services/api';

interface AdminCouponsTabProps {
  coupons: DiscountCode[];
  setCoupons: React.Dispatch<React.SetStateAction<DiscountCode[]>>;
  isLoading: boolean;
  showToast: (msg: string) => void;
}

export const AdminCouponsTab: React.FC<AdminCouponsTabProps> = ({
  coupons,
  setCoupons,
  isLoading,
  showToast,
}) => {
  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('10');
  const [minPurchase, setMinPurchase] = useState('1000');
  const [usageLimit, setUsageLimit] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const numericVal = Math.round(Number(discountValue));

    if (cleanCode.length < 3) {
      setFormError('Code must be at least 3 letters or numbers (e.g. EID20).');
      return;
    }
    if (!Number.isFinite(numericVal) || numericVal <= 0) {
      setFormError('Enter a valid discount value greater than 0.');
      return;
    }
    if (discountType === 'PERCENTAGE' && numericVal > 90) {
      setFormError('Percentage discount cannot exceed 90%.');
      return;
    }

    setIsCreating(true);
    try {
      const created = await api.createAdminCoupon({
        code: cleanCode,
        discount_type: discountType,
        discount_value: numericVal,
        min_purchase: Math.max(0, Math.round(Number(minPurchase || 0))),
        usage_limit: usageLimit.trim() ? Math.max(1, Math.round(Number(usageLimit))) : null,
        expiry_date: expiryDate.trim() || null,
        is_active: true,
      });
      setCoupons((prev) => [created, ...prev]);
      setCode('');
      setDiscountValue('10');
      setMinPurchase('1000');
      setUsageLimit('');
      setExpiryDate('');
      showToast(`Promo code ${created.code} created`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create promo code.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleActive = async (coupon: DiscountCode) => {
    setBusyId(coupon.id);
    try {
      const updated = await api.updateAdminCoupon(coupon.id, {
        is_active: !coupon.isActive,
      });
      setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? updated : c)));
      showToast(`${coupon.code} is now ${updated.isActive ? 'Active' : 'Paused'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not toggle promo code.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (coupon: DiscountCode) => {
    setBusyId(coupon.id);
    try {
      await api.deleteAdminCoupon(coupon.id);
      setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
      showToast(`Deleted promo code ${coupon.code}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete promo code.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = async (coupon: DiscountCode) => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopiedId(coupon.id);
      showToast(`Copied ${coupon.code}`);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      showToast(coupon.code);
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Create Coupon Form */}
      <form
        onSubmit={handleCreate}
        className="lg:col-span-4 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4"
      >
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <Tag className="w-4 h-4" />
            Create Promo Code
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Active codes work immediately in Fast-Track Checkout.
          </p>
        </div>

        {formError && (
          <div className="p-3 border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
            {formError}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Coupon Code *
          </label>
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
            placeholder="e.g. WINTER15"
            className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono uppercase text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Type
            </label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'PERCENTAGE' | 'FIXED')}
              className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
            >
              <option value="PERCENTAGE">Percent (%)</option>
              <option value="FIXED">Flat Taka (৳)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {discountType === 'PERCENTAGE' ? 'Discount (%)' : 'Amount (৳)'} *
            </label>
            <input
              type="number"
              min={1}
              max={discountType === 'PERCENTAGE' ? 90 : 50000}
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Min Order (৳)
            </label>
            <input
              type="number"
              min={0}
              value={minPurchase}
              onChange={(e) => setMinPurchase(e.target.value)}
              placeholder="0"
              className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Max Uses
            </label>
            <input
              type="number"
              min={1}
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value)}
              placeholder="Unlimited"
              className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Expiry Date (Optional)
          </label>
          <input
            type="date"
            value={expiryDate}
            onChange={(e) => setExpiryDate(e.target.value)}
            className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
          />
        </div>

        <button
          type="submit"
          disabled={isCreating}
          className="w-full min-h-[44px] px-4 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {isCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Create Coupon
        </button>
      </form>

      {/* Right: Coupon List */}
      <div className="lg:col-span-8 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Active &amp; Paused Codes
          </h2>
          <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
            {coupons.filter((c) => c.isActive).length} active / {coupons.length} total
          </span>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2].map((i) => (
              <div key={i} className="h-14 bg-zinc-100 dark:bg-zinc-900" />
            ))}
          </div>
        ) : coupons.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No promo codes created yet. Add your first code on the left.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {coupons.map((coupon) => {
              const isBusy = busyId === coupon.id;
              return (
                <div
                  key={coupon.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <code className="font-mono font-bold text-sm text-zinc-900 dark:text-white">
                        {coupon.code}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(coupon)}
                        className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                        title="Copy promo code"
                      >
                        {copiedId === coupon.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="text-xs font-semibold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                        {coupon.type === 'PERCENTAGE'
                          ? `${coupon.value}% OFF`
                          : `৳${coupon.value.toLocaleString()} OFF`}
                      </span>
                      <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          coupon.isActive
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {coupon.isActive ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                      Min ৳{(coupon.minPurchase || 0).toLocaleString()} · Used {coupon.usageCount}
                      {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ' times'}
                      {coupon.expiryDate ? ` · Expires ${coupon.expiryDate}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleActive(coupon)}
                      className={`min-h-[38px] px-3 py-1.5 border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap ${
                        coupon.isActive
                          ? 'border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                          : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Power className="w-3.5 h-3.5" />
                      )}
                      {coupon.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(coupon)}
                      aria-label={`Delete coupon ${coupon.code}`}
                      className="min-w-[38px] min-h-[38px] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-900 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
