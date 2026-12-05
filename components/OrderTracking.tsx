import React, { useState, useEffect, useMemo } from 'react';
import { Order } from '../types';
import { OrderTimeline } from './OrderTimeline';
import { LiveGpsTrackerCard } from './LiveGpsTrackerCard';
import { OrderStatusHistoryTimeline } from './OrderStatusHistoryTimeline';
import { useTheme } from '../hooks/useTheme';
import {
  getLocalTrackedOrders,
  LocalTrackedOrder,
  normalizeBdPhone,
  isValidBdPhone,
  updateLocalTrackedOrderStatus,
  getGuestProfileDraft,
} from '../utils/guestOrderStorage';
import { copyOrderTrackingLink } from '../utils/trackingLink';
import { api } from '../src/services/api';

interface OrderTrackingProps {
  onNavigateBack: () => void;
  onOpenSmartPreview?: (order: Order) => void;
  orders?: Order[];
  quickTrackRequest?: { id: string; seq: number } | null;
}

export const OrderTracking: React.FC<OrderTrackingProps> = ({
  onNavigateBack,
  onOpenSmartPreview,
  orders = [],
  quickTrackRequest
}) => {
  const { isDark } = useTheme();
  const initialLocal = getLocalTrackedOrders();
  const initialPhone =
    initialLocal[0]?.phone || getGuestProfileDraft()?.phone || '';

  const [orderIdInput, setOrderIdInput] = useState('');
  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [activeQuery, setActiveQuery] = useState<{ code: string; phone: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [orderIdError, setOrderIdError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [errorParam, setErrorParam] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [isSummaryView, setIsSummaryView] = useState(false);
  const [localTrackedOrders, setLocalTrackedOrders] = useState<LocalTrackedOrder[]>(initialLocal);
  const [linkCopied, setLinkCopied] = useState(false);

  const activeTrackId = activeQuery?.code || '';

  useEffect(() => {
    setLocalTrackedOrders(getLocalTrackedOrders());
  }, [activeTrackId]);

  const quickTrackOrders = useMemo(() => {
    const merged: Array<{ id: string; phone: string; status: string; isLocalGuest?: boolean }> = [];
    const seen = new Set<string>();

    localTrackedOrders.forEach((local) => {
      if (local.id && !seen.has(local.id)) {
        seen.add(local.id);
        merged.push({
          id: local.id,
          phone: local.phone || '',
          status: local.status || 'PENDING',
          isLocalGuest: true,
        });
      }
    });

    orders
      .filter((o) => o.status !== 'CANCELLED')
      .forEach((o) => {
        if (o.id && !seen.has(o.id)) {
          seen.add(o.id);
          merged.push({
            id: o.id,
            phone: o.customerPhone || '',
            status: o.status,
          });
        }
      });

    return merged.slice(0, 6);
  }, [orders, localTrackedOrders]);

  const resolvePhoneForOrder = (code: string, fallbackPhone?: string): string => {
    if (fallbackPhone && isValidBdPhone(fallbackPhone)) return normalizeBdPhone(fallbackPhone);
    const localMatch = getLocalTrackedOrders().find(
      (o) => o.id.toUpperCase() === code.toUpperCase() && o.phone
    );
    if (localMatch?.phone && isValidBdPhone(localMatch.phone)) {
      return normalizeBdPhone(localMatch.phone);
    }
    const propMatch = orders.find(
      (o) => o.id.toUpperCase() === code.toUpperCase() && o.customerPhone
    );
    if (propMatch?.customerPhone && isValidBdPhone(propMatch.customerPhone)) {
      return normalizeBdPhone(propMatch.customerPhone);
    }
    return normalizeBdPhone(phoneInput);
  };

  // Read from URL query params (`/track?code=STX-1001&phone=01...`) or hash (`#track=...`)
  useEffect(() => {
    const parseRoute = () => {
      const searchParams = new URLSearchParams(window.location.search);
      const queryCode = searchParams.get('code') || searchParams.get('order') || '';
      const queryPhone = searchParams.get('phone') || '';

      const hash = window.location.hash;
      let id = queryCode;
      if (!id && hash.startsWith('#track=')) {
        const queryStr = hash.slice('#track='.length);
        id = decodeURIComponent(queryStr.split('&')[0]);
        if (queryStr.includes('view=summary')) {
          setIsSummaryView(true);
        }
      } else if (!id && hash.startsWith('#summary=')) {
        id = decodeURIComponent(hash.slice('#summary='.length).split('&')[0]);
        setIsSummaryView(true);
      }

      if (id) {
        const cleanId = id.trim().toUpperCase();
        setOrderIdInput(cleanId);
        const resolvedPhone = resolvePhoneForOrder(cleanId, queryPhone || undefined);
        if (resolvedPhone) {
          setPhoneInput(resolvedPhone);
          setActiveQuery({ code: cleanId, phone: resolvedPhone });
        }
      }
    };
    parseRoute();
    window.addEventListener('hashchange', parseRoute);
    window.addEventListener('popstate', parseRoute);
    return () => {
      window.removeEventListener('hashchange', parseRoute);
      window.removeEventListener('popstate', parseRoute);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!quickTrackRequest?.id) return;
    const cleanId = quickTrackRequest.id.replace(/^#/, '').trim().toUpperCase();
    if (!cleanId) return;
    setIsSummaryView(false);
    setOrderIdInput(cleanId);
    const resolvedPhone = resolvePhoneForOrder(cleanId);
    if (resolvedPhone) {
      setPhoneInput(resolvedPhone);
      setActiveQuery({ code: cleanId, phone: resolvedPhone });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickTrackRequest]);

  // Fetch order status from Cloudflare D1 Edge API (`/api/orders/track`) with gentle live polling
  useEffect(() => {
    if (!activeQuery?.code || !activeQuery?.phone) return;
    let active = true;

    const loadOrder = async (silent: boolean = false) => {
      if (!silent) {
        setLoading(true);
        setErrorParam('');
      }
      try {
        const liveOrder = await api.trackOrder(activeQuery.code, activeQuery.phone);
        if (!active) return;
        setOrder(liveOrder);
        if (liveOrder.status) {
          updateLocalTrackedOrderStatus(liveOrder.id, liveOrder.status);
          setLocalTrackedOrders(getLocalTrackedOrders());
        }
        setErrorParam('');
      } catch (err) {
        if (!active) return;
        if (!silent) {
          setOrder(null);
          setErrorParam(
            err instanceof Error
              ? err.message
              : 'Order not found. Check both your Order Code and phone number.'
          );
        }
      } finally {
        if (active && !silent) setLoading(false);
      }
    };

    loadOrder(false);
    const pollInterval = window.setInterval(() => loadOrder(true), 20000);

    return () => {
      active = false;
      window.clearInterval(pollInterval);
    };
  }, [activeQuery]);

  const selectOrderToTrack = (id: string, explicitPhone?: string) => {
    const cleanId = id.replace(/^#/, '').trim().toUpperCase();
    const resolvedPhone = resolvePhoneForOrder(cleanId, explicitPhone);

    let hasError = false;
    if (!cleanId) {
      setOrderIdError('Enter your Order Code (e.g. STX-8492).');
      hasError = true;
    } else {
      setOrderIdError('');
      setOrderIdInput(cleanId);
    }

    if (resolvedPhone) {
      setPhoneInput(resolvedPhone);
    }

    if (!isValidBdPhone(resolvedPhone)) {
      setPhoneError('Enter a valid 11-digit BD phone number (01XXXXXXXXX).');
      hasError = true;
    } else {
      setPhoneError('');
    }

    if (hasError) {
      setErrorParam('');
      return;
    }

    setErrorParam('');
    const targetHash = isSummaryView
      ? `track=${encodeURIComponent(cleanId)}&view=summary`
      : `track=${encodeURIComponent(cleanId)}`;
    window.location.hash = targetHash;
    setActiveQuery({ code: cleanId, phone: resolvedPhone });
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    selectOrderToTrack(orderIdInput, phoneInput);
  };

  return (
    <div
      className={`min-h-screen animate-in fade-in duration-500 ${
        isDark ? 'bg-black text-zinc-100' : 'bg-white text-zinc-900'
      }`}
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-14">
        <button
          type="button"
          onClick={onNavigateBack}
          className={`group min-h-[44px] inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest mb-6 transition-colors cursor-pointer ${
            isDark ? 'text-[#4da6ff] hover:text-blue-300' : 'text-zinc-800 hover:text-black'
          }`}
        >
          <svg
            className="w-4 h-4 transform group-hover:-translate-x-1 transition-transform"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M10 19l-7-7m0 0l7-7m-7 7h18"
            />
          </svg>
          <span>Back to Store</span>
        </button>

        <div className="mb-8">
          <h1 className={`text-3xl sm:text-4xl font-bold tracking-tight mb-2 ${isDark ? 'text-white' : 'text-zinc-900'}`}>
            Track Order &amp; Live Status
          </h1>
          <p className={`text-sm max-w-2xl ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
            Enter your Order Code and Bangladesh mobile number to verify payment confirmation, fulfillment stage, and delivery updates privately.
          </p>
        </div>

        <form onSubmit={handleTrackSubmit} className="space-y-4 mb-10" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
            <div className="sm:col-span-5">
              <label
                htmlFor="track-order-id-input"
                className={`block text-xs font-semibold uppercase tracking-wider mb-2 ${
                  isDark ? 'text-zinc-300' : 'text-zinc-700'
                }`}
              >
                Order Code
              </label>
              <input
                id="track-order-id-input"
                type="text"
                value={orderIdInput}
                onChange={(e) => {
                  setOrderIdInput(e.target.value.toUpperCase());
                  if (orderIdError) setOrderIdError('');
                  if (errorParam) setErrorParam('');
                }}
                aria-invalid={Boolean(orderIdError)}
                aria-describedby={orderIdError ? 'track-order-id-error' : undefined}
                placeholder="e.g. STX-8492"
                className={`w-full min-h-[46px] px-4 py-3 border text-base sm:text-sm focus:outline-none transition-colors font-mono uppercase ${
                  orderIdError
                    ? 'border-rose-500'
                    : isDark
                    ? 'bg-zinc-900 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                    : 'bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-500 focus:border-zinc-900'
                }`}
              />
              {orderIdError && (
                <p
                  id="track-order-id-error"
                  role="alert"
                  className={`mt-1.5 text-xs font-medium ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
                >
                  {orderIdError}
                </p>
              )}
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="track-order-phone-input"
                className={`block text-xs font-semibold uppercase tracking-wider mb-2 ${
                  isDark ? 'text-zinc-300' : 'text-zinc-700'
                }`}
              >
                Phone Number (BD)
              </label>
              <input
                id="track-order-phone-input"
                type="tel"
                inputMode="numeric"
                maxLength={14}
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(normalizeBdPhone(e.target.value));
                  if (phoneError) setPhoneError('');
                  if (errorParam) setErrorParam('');
                }}
                aria-invalid={Boolean(phoneError)}
                aria-describedby={phoneError ? 'track-order-phone-error' : undefined}
                placeholder="01XXXXXXXXX"
                className={`w-full min-h-[46px] px-4 py-3 border text-base sm:text-sm focus:outline-none transition-colors font-mono ${
                  phoneError
                    ? 'border-rose-500'
                    : isDark
                    ? 'bg-zinc-900 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                    : 'bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-500 focus:border-zinc-900'
                }`}
              />
              {phoneError && (
                <p
                  id="track-order-phone-error"
                  role="alert"
                  className={`mt-1.5 text-xs font-medium ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
                >
                  {phoneError}
                </p>
              )}
            </div>

            <div className="sm:col-span-3 sm:pt-6">
              <button
                type="submit"
                disabled={loading}
                className={`w-full min-h-[46px] px-6 py-3 text-white text-xs font-semibold uppercase tracking-widest transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap ${
                  isDark ? 'bg-[#0055ff] hover:bg-blue-600' : 'bg-[#111111] hover:bg-zinc-800'
                }`}
              >
                {loading ? 'Locating...' : 'Track Order'}
              </button>
            </div>
          </div>

          {errorParam && (
            <p
              role="alert"
              className={`p-3 border text-xs font-medium ${
                isDark
                  ? 'bg-rose-950/30 border-rose-800 text-rose-300'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {errorParam}
            </p>
          )}

          {quickTrackOrders.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className={`font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                {localTrackedOrders.length > 0 ? 'Your Saved Orders (1-Click Track):' : 'Quick Track:'}
              </span>
              {quickTrackOrders.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectOrderToTrack(item.id, item.phone)}
                  className={`min-h-[44px] px-3 py-1.5 border font-mono text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    activeTrackId === item.id
                      ? isDark
                        ? 'border-[#0055ff] bg-[#0055ff]/15 text-white font-semibold'
                        : 'border-zinc-900 bg-[#FAEDEB] text-zinc-900 font-semibold'
                      : isDark
                      ? 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-900'
                  }`}
                >
                  #{item.id} · {item.status}
                </button>
              ))}
            </div>
          ) : (
            <div className={`flex flex-wrap items-center gap-2 pt-1 text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              <span>Demo order lookup:</span>
              <button
                type="button"
                onClick={() => selectOrderToTrack('STX-1002', '01819876543')}
                className={`min-h-[44px] px-2 font-mono underline cursor-pointer ${
                  isDark ? 'hover:text-white' : 'hover:text-zinc-900'
                }`}
              >
                STX-1002 (01819876543)
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => selectOrderToTrack('STX-1001', '01712345678')}
                className={`min-h-[44px] px-2 font-mono underline cursor-pointer ${
                  isDark ? 'hover:text-white' : 'hover:text-zinc-900'
                }`}
              >
                STX-1001 (01712345678)
              </button>
            </div>
          )}
        </form>

        {order && (
          <div
            className={`border p-4 sm:p-7 animate-in slide-in-from-bottom-4 duration-300 ${
              isDark ? 'border-zinc-800 bg-zinc-950/80' : 'border-zinc-200 bg-zinc-50/40'
            }`}
          >
            {/* View Mode Switcher */}
            <div
              className={`flex flex-col sm:flex-row sm:items-center justify-between border p-2.5 mb-6 gap-2 ${
                isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-white border-zinc-200'
              }`}
            >
              <span className={`text-xs font-mono px-1 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Tracking Presentation
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsSummaryView(true);
                    window.location.hash = `track=${encodeURIComponent(order.id)}&view=summary`;
                  }}
                  className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    isSummaryView
                      ? isDark
                        ? 'bg-[#0055ff] text-white'
                        : 'bg-[#111111] text-white'
                      : isDark
                      ? 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                      : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                  }`}
                  data-testid="toggle-simplified-summary"
                >
                  Simplified Summary
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsSummaryView(false);
                    window.location.hash = `track=${encodeURIComponent(order.id)}`;
                  }}
                  className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    !isSummaryView
                      ? isDark
                        ? 'bg-[#0055ff] text-white'
                        : 'bg-[#111111] text-white'
                      : isDark
                      ? 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                      : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                  }`}
                  data-testid="toggle-full-timeline"
                >
                  Detailed Timeline
                </button>
              </div>
            </div>

            {/* Order Header Summary */}
            <div
              className={`flex flex-wrap items-center justify-between gap-4 mb-6 border-b pb-6 ${
                isDark ? 'border-zinc-800' : 'border-zinc-200'
              }`}
            >
              <div>
                <div className={`text-xs font-semibold uppercase tracking-wider mb-1 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Order ID
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className={`text-xl font-bold tracking-tight font-mono ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                    {order.id}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await copyOrderTrackingLink(order.id);
                        setLinkCopied(true);
                        setTimeout(() => setLinkCopied(false), 2000);
                      } catch {}
                    }}
                    className={`min-h-[44px] px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                      isDark
                        ? 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#0055ff]'
                        : 'border-zinc-300 bg-white text-zinc-800 hover:border-zinc-900'
                    }`}
                  >
                    {linkCopied ? 'Link Copied ✓' : 'Copy Share Link'}
                  </button>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <div className={`text-xs font-semibold uppercase tracking-wider mb-1 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Shipment Status
                </div>
                <div
                  className={`text-xs font-bold uppercase px-3 py-1 inline-block border ${
                    order.status === 'DELIVERED'
                      ? isDark
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30'
                      : order.status === 'SHIPPED'
                        ? isDark
                          ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                          : 'bg-blue-500/15 text-blue-700 border-blue-500/30'
                        : order.status === 'CANCELLED'
                          ? isDark
                            ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                            : 'bg-rose-500/15 text-rose-700 border-rose-500/30'
                          : isDark
                          ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                          : 'bg-amber-500/15 text-amber-700 border-amber-500/30'
                  }`}
                >
                  {order.status}
                </div>
              </div>
            </div>

            {/* Visual 5-Step Progress Timeline */}
            {(() => {
              const statusKey = (order.status || 'PENDING').toUpperCase();
              const isCancelled = statusKey === 'CANCELLED';
              const steps = [
                { key: 'PENDING', label: 'Order Placed', desc: 'Received by store' },
                { key: 'PAYMENT_VERIFIED', label: 'Payment Verified', desc: 'Advance confirmed' },
                { key: 'PROCESSING', label: 'Processing', desc: 'Quality check & packed' },
                { key: 'SHIPPED', label: 'Shipped', desc: 'Out with courier' },
                { key: 'DELIVERED', label: 'Delivered', desc: 'Completed' },
              ];
              const stepOrder = ['PENDING', 'PAYMENT_VERIFIED', 'PROCESSING', 'SHIPPED', 'DELIVERED'];
              const currentIdx = Math.max(0, stepOrder.indexOf(statusKey));

              return (
                <div
                  className={`mb-6 p-4 sm:p-5 border ${
                    isDark ? 'bg-zinc-900/50 border-zinc-800' : 'bg-white border-zinc-200'
                  }`}
                >
                  {isCancelled ? (
                    <div
                      className={`p-3 border text-xs font-medium ${
                        isDark
                          ? 'bg-rose-950/30 border-rose-900 text-rose-300'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      This order was cancelled. Reach out to Street ThreadX support if you need assistance or a refund check.
                    </div>
                  ) : (
                    <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3 sm:gap-2">
                      {steps.map((step, idx) => {
                        const completed = idx <= currentIdx;
                        const isCurrent = idx === currentIdx;
                        return (
                          <li key={step.key} className="relative flex sm:flex-col items-start sm:items-center gap-3 sm:gap-2 sm:text-center">
                            {idx < steps.length - 1 && (
                              <span
                                aria-hidden="true"
                                className={`hidden sm:block absolute top-3.5 left-[calc(50%+16px)] right-[calc(-50%+16px)] h-0.5 ${
                                  idx < currentIdx
                                    ? 'bg-emerald-500'
                                    : isDark
                                    ? 'bg-zinc-800'
                                    : 'bg-zinc-200'
                                }`}
                              />
                            )}
                            <span
                              className={`relative z-10 w-7 h-7 shrink-0 flex items-center justify-center text-xs font-mono font-bold border ${
                                completed
                                  ? isCurrent
                                    ? isDark
                                      ? 'bg-white text-zinc-900 border-white'
                                      : 'bg-zinc-900 text-white border-zinc-900'
                                    : 'bg-emerald-600 text-white border-emerald-600'
                                  : isDark
                                  ? 'bg-zinc-900 text-zinc-500 border-zinc-700'
                                  : 'bg-zinc-50 text-zinc-500 border-zinc-300'
                              }`}
                            >
                              {idx < currentIdx ? '✓' : idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div
                                className={`text-xs font-semibold ${
                                  completed
                                    ? isDark
                                      ? 'text-white'
                                      : 'text-zinc-900'
                                    : isDark
                                    ? 'text-zinc-500'
                                    : 'text-zinc-500'
                                }`}
                              >
                                {step.label}
                              </div>
                              <div className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                {step.desc}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {/* Itemized Breakdown & Payment Totals */}
                  <div
                    className={`mt-5 pt-4 border-t grid grid-cols-1 md:grid-cols-2 gap-4 text-xs ${
                      isDark ? 'border-zinc-800' : 'border-zinc-200'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className={`font-semibold uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Ordered Items
                      </div>
                      {(order.orderItems || []).map((item, idx) => (
                        <div
                          key={`${order.id}-trk-item-${idx}`}
                          className={`flex items-center justify-between gap-2 ${
                            isDark ? 'text-zinc-200' : 'text-zinc-800'
                          }`}
                        >
                          <span className="truncate">
                            {item.name} ({item.variant?.size || 'Std'}) × {item.quantity}
                          </span>
                          <span className="font-mono tabular-nums font-semibold shrink-0">
                            ৳{(Number(item.price) * Number(item.quantity)).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div
                      className={`space-y-1 font-mono tabular-nums md:border-l md:pl-4 ${
                        isDark ? 'md:border-zinc-800' : 'md:border-zinc-200'
                      }`}
                    >
                      <div className={`flex justify-between ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        <span>Subtotal</span>
                        <span>৳{Number(order.subtotal || 0).toLocaleString()}</span>
                      </div>
                      {Number(order.discount || 0) > 0 && (
                        <div className={`flex justify-between ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                          <span>Promo{order.couponCode ? ` (${order.couponCode})` : ''}</span>
                          <span>-৳{Number(order.discount).toLocaleString()}</span>
                        </div>
                      )}
                      <div className={`flex justify-between ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        <span>Advance Paid ({order.paymentMethod || 'MFS'})</span>
                        <span>-৳{Number(order.advancePaid || 0).toLocaleString()}</span>
                      </div>
                      <div
                        className={`flex justify-between font-bold text-sm pt-1 border-t ${
                          isDark ? 'text-white border-zinc-800' : 'text-zinc-900 border-zinc-200'
                        }`}
                      >
                        <span>Due on Delivery (COD)</span>
                        <span>৳{Math.max(0, Number(order.dueAmount ?? order.total - (order.advancePaid || 0))).toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Real-Time Mock GPS Location Module for Active Shipments */}
            <LiveGpsTrackerCard order={order} />

            {/* Comprehensive Order Status History Timeline */}
            <OrderStatusHistoryTimeline order={order} />

            {isSummaryView ? (
              <div className="space-y-6 mb-6">
                <div
                  className={`p-4 border font-mono space-y-3 ${
                    isDark ? 'border-zinc-800 bg-zinc-900/50' : 'border-zinc-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${isDark ? 'text-[#4da6ff]' : 'text-zinc-900'}`}>
                      Carrier Dispatch Summary
                    </span>
                    <span className={`text-xs font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                      {order.carrierLiveStatus
                        ? `Live: ${order.carrierLiveStatus}`
                        : 'Verified Carrier Scan'}
                    </span>
                  </div>
                  <div className={`text-sm font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                    Destination:{' '}
                    <span className={`font-normal ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
                      {order.carrierCurrentLocation ||
                        order.shippingAddress ||
                        'Dhaka Central Hub'}
                    </span>
                  </div>
                  {order.trackingNumber && (
                    <div className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Tracking ID:{' '}
                      <span className={`font-bold ${isDark ? 'text-[#4da6ff]' : 'text-zinc-900'}`}>
                        {order.trackingNumber}
                      </span>
                    </div>
                  )}
                  <div
                    className={`grid grid-cols-2 gap-3 text-xs pt-3 border-t ${
                      isDark ? 'border-zinc-800 text-zinc-300' : 'border-zinc-200 text-zinc-700'
                    }`}
                  >
                    <div>
                      <span className={`block uppercase text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                        Carrier Gateway
                      </span>
                      <strong className={isDark ? 'text-white' : 'text-zinc-900'}>
                        {order.trackingProvider ||
                          order.carrierData?.carrierName ||
                          'Steadfast Courier'}
                      </strong>
                    </div>
                    <div>
                      <span className={`block uppercase text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                        Estimated Arrival
                      </span>
                      <strong className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>
                        {order.carrierEta ||
                          (order.status === 'DELIVERED' ? 'Delivered' : 'Active Transit')}
                      </strong>
                    </div>
                  </div>
                </div>

                <OrderTimeline
                  status={order.status}
                  isDarkMode={isDark}
                  orderId={order.id}
                  customerEmail={order.customerEmail}
                  customerName={order.customerName}
                  statusHistory={order.statusHistory}
                />
              </div>
            ) : (
              <OrderTimeline
                status={order.status}
                isDarkMode={isDark}
                orderId={order.id}
                customerEmail={order.customerEmail}
                customerName={order.customerName}
                statusHistory={order.statusHistory}
              />
            )}

            <div
              className={`mt-8 pt-6 border-t grid grid-cols-1 md:grid-cols-2 gap-6 text-sm ${
                isDark ? 'border-zinc-800' : 'border-zinc-200'
              }`}
            >
              <div>
                <div className={`text-xs font-semibold uppercase tracking-wider mb-1 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Order Date
                </div>
                <div className={`font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-900'}`}>{order.date}</div>
              </div>
              <div>
                <div className={`text-xs font-semibold uppercase tracking-wider mb-1 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Total Amount
                </div>
                <div className={`font-bold font-mono tabular-nums ${isDark ? 'text-[#4da6ff]' : 'text-zinc-900'}`}>
                  ৳{order.total.toLocaleString()}
                </div>
              </div>
            </div>

            {onOpenSmartPreview && (
              <div className={`mt-8 pt-4 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                <button
                  type="button"
                  onClick={() => onOpenSmartPreview(order)}
                  className={`w-full min-h-[48px] text-white text-xs font-semibold uppercase tracking-widest py-4 transition-colors cursor-pointer ${
                    isDark ? 'bg-[#0055ff] hover:bg-blue-600' : 'bg-[#111111] hover:bg-zinc-800'
                  }`}
                >
                  View Complete Smart Invoice
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
