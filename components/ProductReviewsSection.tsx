import React, { useState, useEffect, useMemo } from 'react';
import { Star, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { Review } from '../types';
import { api } from '../src/services/api';

interface ProductReviewsSectionProps {
  productId: string;
  productName: string;
  defaultAuthorName?: string;
  defaultPhone?: string;
  onReviewCountChange?: (productId: string, approvedReviews: Review[]) => void;
  showToast?: (msg: string) => void;
}

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  productId,
  productName,
  defaultAuthorName = '',
  defaultPhone = '',
  onReviewCountChange,
  showToast,
}) => {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'recent' | 'highest'>('recent');

  // Submission form state
  const [authorName, setAuthorName] = useState(defaultAuthorName);
  const [phone, setPhone] = useState(defaultPhone);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (defaultAuthorName && !authorName) setAuthorName(defaultAuthorName);
  }, [defaultAuthorName, authorName]);

  useEffect(() => {
    if (defaultPhone && !phone) setPhone(defaultPhone);
  }, [defaultPhone, phone]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setSubmitMessage(null);

    api
      .getReviews(productId)
      .then((list) => {
        if (!active) return;
        const approved = list.filter((r) => r.status === 'APPROVED');
        setReviews(approved);
        onReviewCountChange?.(productId, approved);
      })
      .catch(() => {
        if (!active) return;
        setReviews([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const sortedReviews = useMemo(() => {
    return [...reviews].sort((a, b) => {
      if (sortBy === 'highest' && b.rating !== a.rating) return b.rating - a.rating;
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  }, [reviews, sortBy]);

  const averageRating = useMemo(() => {
    if (reviews.length === 0) return 0;
    return reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  }, [reviews]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMessage(null);

    if (authorName.trim().length < 2) {
      setSubmitMessage({ type: 'error', text: 'Please enter your name (at least 2 characters).' });
      return;
    }
    if (comment.trim().length < 5) {
      setSubmitMessage({ type: 'error', text: 'Please share a few words about fit, fabric, or delivery.' });
      return;
    }

    setIsSubmitting(true);
    try {
      await api.submitReview({
        product_id: productId,
        author_name: authorName.trim(),
        rating,
        comment: comment.trim(),
        phone: phone.trim() || undefined,
      });
      setComment('');
      setRating(5);
      setSubmitMessage({
        type: 'success',
        text: 'Thank you! Your review has been submitted and will appear live once approved by our team.',
      });
      showToast?.('Review submitted for admin approval');
    } catch (err) {
      setSubmitMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit review right now.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      id="product-reviews"
      className="w-full border-t border-zinc-200 dark:border-zinc-800 pt-10 pb-12"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        {/* Left Column: Summary + Submit Review Form */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-2">
            <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
              Verified Customer Reviews
            </h2>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-0.5 text-amber-500">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= Math.round(averageRating)
                        ? 'fill-amber-500 text-amber-500'
                        : 'text-zinc-300 dark:text-zinc-700'
                    }`}
                  />
                ))}
              </div>
              <span className="text-sm font-semibold font-mono tabular-nums text-zinc-900 dark:text-white">
                {reviews.length > 0 ? `${averageRating.toFixed(1)} / 5.0` : 'No ratings yet'}
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                · {reviews.length} review{reviews.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {/* Rating Breakdown Bars */}
          <div className="space-y-2 pt-3 border-t border-zinc-200 dark:border-zinc-800 text-xs">
            {[5, 4, 3, 2, 1].map((stars) => {
              const count = reviews.filter((r) => r.rating === stars).length;
              const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
              return (
                <div key={stars} className="flex items-center gap-3">
                  <span className="w-12 font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                    {stars} star
                  </span>
                  <div className="flex-1 h-2 bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-9 text-right font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {pct}%
                  </span>
                </div>
              );
            })}
          </div>

          {/* Review Submission Form */}
          <form
            onSubmit={handleSubmit}
            className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-4"
          >
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                Write a Review
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Rate fabric weight, sizing fit, and delivery for {productName}.
              </p>
            </div>

            {/* Interactive Star Picker */}
            <div>
              <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Your Rating
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= (hoverRating || rating);
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      className="p-1 cursor-pointer transition-transform active:scale-95"
                    >
                      <Star
                        className={`w-6 h-6 transition-colors ${
                          active
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-zinc-300 dark:text-zinc-700'
                        }`}
                      />
                    </button>
                  );
                })}
                <span className="ml-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {rating === 5
                    ? 'Excellent'
                    : rating === 4
                    ? 'Very Good'
                    : rating === 3
                    ? 'Good'
                    : rating === 2
                    ? 'Fair'
                    : 'Poor'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="stx-review-name"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Your Name *
                </label>
                <input
                  id="stx-review-name"
                  type="text"
                  required
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="e.g. Tanvir Ahmed"
                  className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                />
              </div>
              <div>
                <label
                  htmlFor="stx-review-phone"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Order Phone (Optional)
                </label>
                <input
                  id="stx-review-phone"
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX (for Verified tag)"
                  className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="stx-review-comment"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Feedback *
              </label>
              <textarea
                id="stx-review-comment"
                rows={3}
                required
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="How is the GSM fabric quality, drop-shoulder fit, and sizing?"
                className="w-full p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
              />
            </div>

            {submitMessage && (
              <div
                className={`p-3 border text-xs flex items-start gap-2 ${
                  submitMessage.type === 'success'
                    ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                }`}
              >
                {submitMessage.type === 'success' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{submitMessage.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] px-4 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold uppercase tracking-wider hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit Review
            </button>
          </form>
        </div>

        {/* Right Column: Approved Reviews Feed */}
        <div className="lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
            <div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                Customer Feedback
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Moderated &amp; approved by Street ThreadX
              </p>
            </div>
            <select
              aria-label="Sort reviews"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'highest')}
              className="min-h-[38px] px-3 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-zinc-900 dark:focus:border-white cursor-pointer"
            >
              <option value="recent">Most Recent</option>
              <option value="highest">Highest Rated</option>
            </select>
          </div>

          {isLoading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="p-4 border border-zinc-200 dark:border-zinc-800 space-y-2 animate-pulse"
                >
                  <div className="h-4 w-32 bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-3 w-full bg-zinc-100 dark:bg-zinc-900" />
                </div>
              ))}
            </div>
          ) : sortedReviews.length === 0 ? (
            <div className="p-8 border border-zinc-200 dark:border-zinc-800 text-center space-y-1">
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                No approved reviews yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Be the first to review {productName} using the form.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {sortedReviews.map((review) => (
                <article key={review.id} className="py-5 first:pt-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 bg-zinc-900 dark:bg-zinc-800 text-white text-xs font-bold flex items-center justify-center uppercase">
                        {(review.author || 'C')[0]}
                      </span>
                      <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                        {review.author}
                      </span>
                      {review.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified Buyer
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {review.date}
                    </span>
                  </div>

                  <div className="flex items-center gap-0.5 text-amber-500">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3.5 h-3.5 ${
                          star <= review.rating
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-zinc-300 dark:text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>

                  <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                    {review.comment}
                  </p>

                  {review.reply && (
                    <div className="mt-2 p-3 bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-300">
                      <span className="font-semibold text-zinc-900 dark:text-white">
                        Street ThreadX Reply:
                      </span>{' '}
                      {review.reply}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
