import React, { useState, useMemo } from 'react';
import { Star, CheckCircle2, EyeOff, Trash2, Loader2, ShieldCheck } from 'lucide-react';
import { Product, Review } from '../../../types';
import { api } from '../../services/api';

interface AdminReviewsTabProps {
  reviews: Review[];
  setReviews: React.Dispatch<React.SetStateAction<Review[]>>;
  products: Product[];
  isLoading: boolean;
  showToast: (msg: string) => void;
}

export const AdminReviewsTab: React.FC<AdminReviewsTabProps> = ({
  reviews,
  setReviews,
  products,
  isLoading,
  showToast,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'APPROVED'>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const productTitleById = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => map.set(p.id, p.name));
    return map;
  }, [products]);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return reviews;
    return reviews.filter((r) => r.status === filter);
  }, [reviews, filter]);

  const pendingCount = useMemo(
    () => reviews.filter((r) => r.status === 'PENDING').length,
    [reviews]
  );

  const handleToggleApproval = async (review: Review) => {
    const nextStatus = review.status === 'APPROVED' ? 'PENDING' : 'APPROVED';
    setBusyId(review.id);
    try {
      const updated = await api.updateAdminReviewStatus(review.id, nextStatus);
      setReviews((prev) => prev.map((r) => (r.id === review.id ? updated : r)));
      showToast(
        nextStatus === 'APPROVED'
          ? `Approved review by ${review.author}`
          : `Moved ${review.author}'s review to pending`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update review status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (review: Review) => {
    setBusyId(review.id);
    try {
      await api.deleteAdminReview(review.id);
      setReviews((prev) => prev.filter((r) => r.id !== review.id));
      showToast(`Deleted review by ${review.author}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete review.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-900">
          {(['ALL', 'PENDING', 'APPROVED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[34px] px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab
                  ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {tab === 'ALL'
                ? `All (${reviews.length})`
                : tab === 'PENDING'
                ? `Pending Approval (${pendingCount})`
                : `Live Approved (${reviews.length - pendingCount})`}
            </button>
          ))}
        </div>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          Only Approved reviews are visible to shoppers on product pages.
        </span>
      </div>

      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800">
        {isLoading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-zinc-100 dark:bg-zinc-900" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No reviews in this queue.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {filtered.map((review) => {
              const isBusy = busyId === review.id;
              const isApproved = review.status === 'APPROVED';
              return (
                <article
                  key={review.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-sm text-zinc-900 dark:text-white">
                        {review.author}
                      </span>
                      {review.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified Buyer
                        </span>
                      )}
                      <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`font-semibold ${
                          isApproved
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {isApproved ? 'Live on Storefront' : 'Pending Approval'}
                      </span>
                      <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {review.date}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-0.5 text-amber-500">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= review.rating
                                ? 'fill-amber-500 text-amber-500'
                                : 'text-zinc-300 dark:text-zinc-700'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        Product: {productTitleById.get(review.productId) || review.productId}
                      </span>
                    </div>

                    <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {review.comment}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleApproval(review)}
                      className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap ${
                        isApproved
                          ? 'border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isApproved ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      {isApproved ? 'Unpublish' : 'Approve & Go Live'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(review)}
                      aria-label={`Delete review by ${review.author}`}
                      className="min-w-[38px] min-h-[38px] border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-900 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
