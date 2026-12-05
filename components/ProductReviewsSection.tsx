import React, { useState, useEffect, useMemo } from 'react';
import { Star, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { Review } from '../types';
import { api } from '../src/services/api';
import { useTheme } from '../hooks/useTheme';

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
  const { isDark } = useTheme();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'recent' | 'highest'>('recent');

  const [authorName, setAuthorName] = useState(defaultAuthorName);
  const [phone, setPhone] = useState(defaultPhone);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [nameError, setNameError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [commentError, setCommentError] = useState('');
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
    setNameError('');
    setPhoneError('');
    setCommentError('');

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

  const validateName = (val: string) => {
    if (val.trim().length < 2) {
      return 'Please enter your name (at least 2 characters).';
    }
    return '';
  };

  const validatePhone = (val: string) => {
    const clean = val.trim().replace(/[\s-]/g, '');
    if (clean && !/^(\+?88)?01[3-9]\d{8}$/.test(clean) && !/^\+?\d{8,15}$/.test(clean)) {
      return 'Enter a valid mobile number (e.g. 01XXXXXXXXX).';
    }
    return '';
  };

  const validateComment = (val: string) => {
    if (val.trim().length < 5) {
      return 'Please share at least 5 characters about fit, fabric, or delivery.';
    }
    return '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitMessage(null);

    const nErr = validateName(authorName);
    const pErr = validatePhone(phone);
    const cErr = validateComment(comment);

    setNameError(nErr);
    setPhoneError(pErr);
    setCommentError(cErr);

    if (nErr || pErr || cErr) {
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
      setNameError('');
      setPhoneError('');
      setCommentError('');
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
      className={`w-full border-t pt-10 pb-12 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        {/* Left Column: Summary + Submit Review Form */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-2">
            <h2 className={`text-xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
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
                        : isDark
                        ? 'text-zinc-700'
                        : 'text-zinc-300'
                    }`}
                  />
                ))}
              </div>
              <span className={`text-sm font-semibold font-mono tabular-nums ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                {reviews.length > 0 ? `${averageRating.toFixed(1)} / 5.0` : 'No ratings yet'}
              </span>
              <span className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                · {reviews.length} review{reviews.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          {/* Rating Breakdown Bars */}
          <div className={`space-y-2 pt-3 border-t text-xs ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
            {[5, 4, 3, 2, 1].map((stars) => {
              const count = reviews.filter((r) => r.rating === stars).length;
              const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
              return (
                <div key={stars} className="flex items-center gap-3">
                  <span className={`w-12 font-mono tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    {stars} star
                  </span>
                  <div className={`flex-1 h-2 overflow-hidden ${isDark ? 'bg-zinc-900' : 'bg-zinc-200'}`}>
                    <div
                      className="h-full bg-amber-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className={`w-9 text-right font-mono tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    {pct}%
                  </span>
                </div>
              );
            })}
          </div>

          {/* Review Submission Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className={`pt-6 border-t space-y-4 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}
          >
            <div>
              <h3 className={`text-sm font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                Write a Review
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Rate fabric weight, sizing fit, and delivery for {productName}.
              </p>
            </div>

            {/* Interactive Star Picker */}
            <div>
              <span className={`block text-xs font-medium mb-1.5 ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                Your Rating
              </span>
              <div className="flex items-center gap-0.5">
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
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                    >
                      <Star
                        className={`w-6 h-6 transition-colors ${
                          active
                            ? 'fill-amber-500 text-amber-500'
                            : isDark
                            ? 'text-zinc-700'
                            : 'text-zinc-300'
                        }`}
                      />
                    </button>
                  );
                })}
                <span className={`ml-2 text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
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
                  className={`block text-xs font-medium mb-1 ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                >
                  Your Name *
                </label>
                <input
                  id="stx-review-name"
                  type="text"
                  required
                  value={authorName}
                  onChange={(e) => {
                    setAuthorName(e.target.value);
                    if (nameError) setNameError('');
                    if (submitMessage?.type === 'error') setSubmitMessage(null);
                  }}
                  onBlur={() => setNameError(validateName(authorName))}
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? 'stx-review-name-error' : undefined}
                  placeholder="e.g. Tanvir Ahmed"
                  className={`w-full min-h-[44px] px-3 py-2 border text-base sm:text-sm focus:outline-none transition-colors ${
                    nameError
                      ? 'border-rose-500 focus:border-rose-500'
                      : isDark
                      ? 'bg-zinc-950 border-zinc-800 text-white placeholder:text-zinc-500 focus:border-white'
                      : 'bg-zinc-50 border-zinc-300 text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-900'
                  }`}
                />
                {nameError && (
                  <p id="stx-review-name-error" role="alert" className="text-[11px] font-medium text-rose-500 mt-1">
                    {nameError}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="stx-review-phone"
                  className={`block text-xs font-medium mb-1 ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                >
                  Order Phone (Optional)
                </label>
                <input
                  id="stx-review-phone"
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (phoneError) setPhoneError('');
                  }}
                  onBlur={() => setPhoneError(validatePhone(phone))}
                  aria-invalid={Boolean(phoneError)}
                  aria-describedby={phoneError ? 'stx-review-phone-error' : undefined}
                  placeholder="01XXXXXXXXX"
                  className={`w-full min-h-[44px] px-3 py-2 border text-base sm:text-sm font-mono focus:outline-none transition-colors ${
                    phoneError
                      ? 'border-rose-500 focus:border-rose-500'
                      : isDark
                      ? 'bg-zinc-950 border-zinc-800 text-white placeholder:text-zinc-500 focus:border-white'
                      : 'bg-zinc-50 border-zinc-300 text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-900'
                  }`}
                />
                {phoneError && (
                  <p id="stx-review-phone-error" role="alert" className="text-[11px] font-medium text-rose-500 mt-1">
                    {phoneError}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="stx-review-comment"
                className={`block text-xs font-medium mb-1 ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
              >
                Feedback *
              </label>
              <textarea
                id="stx-review-comment"
                rows={3}
                required
                maxLength={1000}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (commentError) setCommentError('');
                  if (submitMessage?.type === 'error') setSubmitMessage(null);
                }}
                onBlur={() => setCommentError(validateComment(comment))}
                aria-invalid={Boolean(commentError)}
                aria-describedby={commentError ? 'stx-review-comment-error' : undefined}
                placeholder="How is the GSM fabric quality, drop-shoulder fit, and sizing?"
                className={`w-full p-3 border text-base sm:text-sm focus:outline-none transition-colors ${
                  commentError
                    ? 'border-rose-500 focus:border-rose-500'
                    : isDark
                    ? 'bg-zinc-950 border-zinc-800 text-white placeholder:text-zinc-500 focus:border-white'
                    : 'bg-zinc-50 border-zinc-300 text-zinc-900 placeholder:text-zinc-500 focus:border-zinc-900'
                }`}
              />
              {commentError && (
                <p id="stx-review-comment-error" role="alert" className="text-[11px] font-medium text-rose-500 mt-1">
                  {commentError}
                </p>
              )}
            </div>

            {submitMessage && (
              <div
                role={submitMessage.type === 'error' ? 'alert' : 'status'}
                className={`p-3 border text-xs flex items-start gap-2 ${
                  submitMessage.type === 'success'
                    ? isDark
                      ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : isDark
                    ? 'border-rose-800 bg-rose-950/40 text-rose-300'
                    : 'border-rose-200 bg-rose-50 text-rose-700'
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
              className={`w-full min-h-[46px] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer ${
                isDark
                  ? 'bg-[#0055ff] text-white hover:bg-[#0044cc]'
                  : 'bg-zinc-900 text-white hover:bg-zinc-800'
              }`}
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isSubmitting ? 'Submitting...' : 'Submit Review'}</span>
            </button>
          </form>
        </div>

        {/* Right Column: Approved Reviews Feed */}
        <div className="lg:col-span-7 space-y-5">
          <div className={`flex flex-wrap items-center justify-between gap-3 pb-4 border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
            <div>
              <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                Customer Feedback
              </h3>
              <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Moderated &amp; approved by Street ThreadX
              </p>
            </div>
            <label htmlFor="stx-review-sort" className="sr-only">
              Sort reviews
            </label>
            <select
              id="stx-review-sort"
              aria-label="Sort reviews"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'highest')}
              className={`min-h-[44px] px-3 py-1.5 border text-sm sm:text-xs font-medium focus:outline-none cursor-pointer ${
                isDark
                  ? 'bg-zinc-950 border-zinc-800 text-zinc-200 focus:border-white'
                  : 'bg-white border-zinc-300 text-zinc-800 focus:border-zinc-900'
              }`}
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
                  className={`p-4 border space-y-2 animate-pulse ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}
                >
                  <div className={`h-4 w-32 ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />
                  <div className={`h-3 w-full ${isDark ? 'bg-zinc-900' : 'bg-zinc-100'}`} />
                </div>
              ))}
            </div>
          ) : sortedReviews.length === 0 ? (
            <div className={`p-8 border text-center space-y-1 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
              <p className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                No approved reviews yet
              </p>
              <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Be the first to review {productName} using the form.
              </p>
            </div>
          ) : (
            <div className={`divide-y ${isDark ? 'divide-zinc-800' : 'divide-zinc-200'}`}>
              {sortedReviews.map((review) => (
                <article key={review.id} className="py-5 first:pt-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-7 h-7 text-xs font-bold flex items-center justify-center uppercase ${
                          isDark ? 'bg-zinc-800 text-white' : 'bg-zinc-900 text-white'
                        }`}
                      >
                        {(review.author || 'C')[0]}
                      </span>
                      <span className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                        {review.author}
                      </span>
                      {review.verifiedPurchase && (
                        <span className={`inline-flex items-center gap-1 text-xs font-medium ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified Buyer
                        </span>
                      )}
                    </div>
                    <span className={`text-xs font-mono tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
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
                            : isDark
                            ? 'text-zinc-700'
                            : 'text-zinc-300'
                        }`}
                      />
                    ))}
                  </div>

                  <p className={`text-sm leading-relaxed whitespace-pre-line ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                    {review.comment}
                  </p>

                  {review.reply && (
                    <div
                      className={`mt-2 p-3 border text-xs ${
                        isDark
                          ? 'bg-zinc-900/70 border-zinc-800 text-zinc-300'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                      }`}
                    >
                      <span className={`font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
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
