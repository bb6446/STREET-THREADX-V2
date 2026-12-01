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
    const cleanId = id.trim().toUpperCase();
    if (!cleanId) return;
    const resolvedPhone = resolvePhoneForOrder(cleanId, explicitPhone);
    setOrderIdInput(cleanId);
    if (resolvedPhone) setPhoneInput(resolvedPhone);

    if (!isValidBdPhone(resolvedPhone)) {
      setErrorParam('Enter the 11-digit BD phone number (01XXXXXXXXX) used for this order.');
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
    <div className="min-h-screen bg-white dark:bg-slate-950 text-zinc-900 dark:text-zinc-100 animate-in fade-in duration-500">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <button
          type="button"
          onClick={onNavigateBack}
          className="group flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-700 dark:text-[#4da6ff] mb-8 hover:text-zinc-900 dark:hover:text-blue-400 transition-colors cursor-pointer"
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
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mb-2 text-zinc-900 dark:text-white">
            Track Order &amp; Live Status
          </h1>
          <p className="text-zinc-600 dark:text-slate-400 text-sm max-w-2xl">
            Enter your Order Code and Bangladesh mobile number to verify payment confirmation, fulfillment stage, and delivery updates privately.
          </p>
        </div>

        <form onSubmit={handleTrackSubmit} className="space-y-4 mb-10">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label
                htmlFor="track-order-id-input"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-slate-400 mb-2"
              >
                Order Code
              </label>
              <input
                id="track-order-id-input"
                type="text"
                value={orderIdInput}
                onChange={(e) => setOrderIdInput(e.target.value)}
                placeholder="e.g. STX-8492"
                className="w-full px-4 py-3 bg-zinc-50 dark:bg-slate-900 border border-zinc-300 dark:border-slate-800 text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-slate-500 text-sm focus:outline-none focus:border-zinc-900 dark:focus:border-[#0055ff] transition-colors font-mono"
              />
            </div>
            <div className="sm:col-span-4">
              <label
                htmlFor="track-order-phone-input"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-slate-400 mb-2"
              >
                Phone Number (BD)
              </label>
              <input
                id="track-order-phone-input"
                type="tel"
                inputMode="numeric"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-4 py-3 bg-zinc-50 dark:bg-slate-900 border border-zinc-300 dark:border-slate-800 text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-slate-500 text-sm focus:outline-none focus:border-zinc-900 dark:focus:border-[#0055ff] transition-colors font-mono"
              />
            </div>
            <div className="sm:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={loading || !orderIdInput.trim() || !phoneInput.trim()}
                className="w-full px-6 py-3 bg-[#111111] dark:bg-[#0055ff] text-white text-xs font-semibold uppercase tracking-widest hover:bg-zinc-800 dark:hover:bg-blue-600 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {loading ? 'Locating...' : 'Track Order'}
              </button>
            </div>
          </div>
          {errorParam && <p className="text-rose-600 dark:text-rose-400 text-xs">{errorParam}</p>}

          {quickTrackOrders.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="text-zinc-500 dark:text-slate-500 font-medium">
                {localTrackedOrders.length > 0 ? 'Your Saved Orders (1-Click Track):' : 'Quick Track:'}
              </span>
              {quickTrackOrders.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectOrderToTrack(item.id, item.phone)}
                  className={`px-2.5 py-1 border font-mono text-xs transition-colors cursor-pointer whitespace-nowrap ${
                    activeTrackId === item.id
                      ? 'border-zinc-900 dark:border-[#0055ff] bg-[#FAEDEB] dark:bg-[#0055ff]/15 text-zinc-900 dark:text-white font-semibold'
                      : 'border-zinc-200 dark:border-slate-800 bg-zinc-50 dark:bg-slate-900 text-zinc-700 dark:text-slate-300 hover:border-zinc-900 dark:hover:border-slate-700'
                  }`}
                >
                  #{item.id} · {item.status}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-zinc-500 dark:text-slate-400">
              <span>Demo order lookup:</span>
              <button
                type="button"
                onClick={() => selectOrderToTrack('STX-1002', '01819876543')}
                className="font-mono underline hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                STX-1002 (01819876543)
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => selectOrderToTrack('STX-1001', '01712345678')}
                className="font-mono underline hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                STX-1001 (01712345678)
              </button>
            </div>
          )}
        </form>

        {order && (
          <div className="border border-zinc-200 dark:border-slate-800 bg-zinc-50/40 dark:bg-slate-900/40 p-5 sm:p-7 animate-in slide-in-from-bottom-4 duration-300">
            {/* View Mode Switcher */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white dark:bg-slate-950 border border-zinc-200 dark:border-slate-800 p-2.5 mb-6 gap-2">
              <span className="text-xs font-mono text-zinc-500 dark:text-slate-400 px-1">
                Tracking Presentation
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsSummaryView(true);
                    window.location.hash = `track=${encodeURIComponent(order.id)}&view=summary`;
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    isSummaryView
                      ? 'bg-[#111111] dark:bg-[#0055ff] text-white'
                      : 'text-zinc-500 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-slate-900'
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
                  className={`px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    !isSummaryView
                      ? 'bg-[#111111] dark:bg-[#0055ff] text-white'
                      : 'text-zinc-500 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-slate-900'
                  }`}
                  data-testid="toggle-full-timeline"
                >
                  Detailed Timeline
                </button>
              </div>
            </div>

            {/* Order Header Summary */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6 border-b border-zinc-200 dark:border-slate-800 pb-6">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
                  Order ID
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white font-mono">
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
                    className="px-2.5 py-1 text-[11px] font-semibold border border-zinc-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-zinc-700 dark:text-slate-300 hover:border-zinc-900 dark:hover:border-[#0055ff] transition-colors cursor-pointer"
                  >
                    {linkCopied ? 'Link Copied ✓' : 'Copy Share Link'}
                  </button>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
                  Shipment Status
                </div>
                <div
                  className={`text-xs font-bold uppercase px-3 py-1 inline-block ${
                    order.status === 'DELIVERED'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                      : order.status === 'SHIPPED'
                        ? 'bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/30'
                        : order.status === 'CANCELLED'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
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
                <div className="mb-6 p-4 sm:p-5 bg-white dark:bg-slate-950 border border-zinc-200 dark:border-slate-800">
                  {isCancelled ? (
                    <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 font-medium">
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
                                    ? 'bg-emerald-600 dark:bg-emerald-500'
                                    : 'bg-zinc-200 dark:bg-slate-800'
                                }`}
                              />
                            )}
                            <span
                              className={`relative z-10 w-7 h-7 shrink-0 flex items-center justify-center text-xs font-mono font-bold border ${
                                completed
                                  ? isCurrent
                                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-zinc-900 dark:border-white'
                                    : 'bg-emerald-600 text-white border-emerald-600'
                                  : 'bg-zinc-50 dark:bg-slate-900 text-zinc-400 border-zinc-300 dark:border-slate-700'
                              }`}
                            >
                              {idx < currentIdx ? '✓' : idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div
                                className={`text-xs font-semibold ${
                                  completed
                                    ? 'text-zinc-900 dark:text-white'
                                    : 'text-zinc-400 dark:text-slate-500'
                                }`}
                              >
                                {step.label}
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-slate-400">
                                {step.desc}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {/* Itemized Breakdown & Payment Totals */}
                  <div className="mt-5 pt-4 border-t border-zinc-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                      <div className="font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
                        Ordered Items
                      </div>
                      {(order.orderItems || []).map((item, idx) => (
                        <div key={`${order.id}-trk-item-${idx}`} className="flex items-center justify-between gap-2 text-zinc-800 dark:text-slate-200">
                          <span className="truncate">
                            {item.name} ({item.variant?.size || 'Std'}) × {item.quantity}
                          </span>
                          <span className="font-mono tabular-nums font-semibold shrink-0">
                            ৳{(Number(item.price) * Number(item.quantity)).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1 font-mono tabular-nums md:border-l md:border-zinc-200 dark:md:border-slate-800 md:pl-4">
                      <div className="flex justify-between text-zinc-600 dark:text-slate-400">
                        <span>Subtotal</span>
                        <span>৳{Number(order.subtotal || 0).toLocaleString()}</span>
                      </div>
                      {Number(order.discount || 0) > 0 && (
                        <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                          <span>Promo{order.couponCode ? ` (${order.couponCode})` : ''}</span>
                          <span>-৳{Number(order.discount).toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-zinc-600 dark:text-slate-400">
                        <span>Advance Paid ({order.paymentMethod || 'MFS'})</span>
                        <span>-৳{Number(order.advancePaid || 0).toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between font-bold text-sm text-zinc-900 dark:text-white pt-1 border-t border-zinc-200 dark:border-slate-800">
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
                <div className="p-4 border border-zinc-200 dark:border-slate-800 bg-white dark:bg-slate-950 font-mono space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-zinc-900 dark:text-[#4da6ff] font-semibold">
                      Carrier Dispatch Summary
                    </span>
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                      {order.carrierLiveStatus
                        ? `Live: ${order.carrierLiveStatus}`
                        : 'Verified Carrier Scan'}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Destination:{' '}
                    <span className="text-zinc-600 dark:text-slate-300 font-normal">
                      {order.carrierCurrentLocation ||
                        order.shippingAddress ||
                        'Dhaka Central Hub'}
                    </span>
                  </div>
                  {order.trackingNumber && (
                    <div className="text-xs text-zinc-500 dark:text-slate-400">
                      Tracking ID:{' '}
                      <span className="text-zinc-900 dark:text-[#4da6ff] font-bold">
                        {order.trackingNumber}
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-3 text-xs pt-3 border-t border-zinc-200 dark:border-slate-800 text-zinc-600 dark:text-slate-300">
                    <div>
                      <span className="text-zinc-500 dark:text-slate-500 block uppercase text-[11px]">
                        Carrier Gateway
                      </span>
                      <strong className="text-zinc-900 dark:text-white">
                        {order.trackingProvider ||
                          order.carrierData?.carrierName ||
                          'Steadfast Courier'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-zinc-500 dark:text-slate-500 block uppercase text-[11px]">
                        Estimated Arrival
                      </span>
                      <strong className="text-emerald-600 dark:text-emerald-400">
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

            <div className="mt-8 pt-6 border-t border-zinc-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
                  Order Date
                </div>
                <div className="font-medium text-zinc-900 dark:text-slate-200">{order.date}</div>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400 mb-1">
                  Total Amount
                </div>
                <div className="font-bold text-zinc-900 dark:text-[#4da6ff] font-mono tabular-nums">
                  ৳{order.total.toLocaleString()}
                </div>
              </div>
            </div>

            {onOpenSmartPreview && (
              <div className="mt-8 pt-4 border-t border-zinc-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onOpenSmartPreview(order)}
                  className="w-full bg-[#111111] dark:bg-[#0055ff] text-white text-xs font-semibold uppercase tracking-widest py-4 hover:bg-zinc-800 dark:hover:bg-blue-600 transition-colors cursor-pointer"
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

