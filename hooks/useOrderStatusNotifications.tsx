import React, { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { Truck, CheckCircle2, ArrowRight, X } from 'lucide-react';
import {
  subscribeToCustomerOrderStatusChanges,
  OrderStatusTransitionEvent,
} from '../services/orderService';

interface UseOrderStatusNotificationsOptions {
  customerEmail?: string | null;
  isEnabled?: boolean;
  isDark?: boolean;
  onTrackOrder?: (orderId: string) => void;
}

function formatOrderCode(orderId: string): string {
  const cleaned = orderId.replace(/^#/, '').trim();
  if (!cleaned) return '#ORDER';
  return `#${cleaned.toUpperCase()}`;
}

export function useOrderStatusNotifications({
  customerEmail,
  isEnabled = true,
  isDark = false,
  onTrackOrder,
}: UseOrderStatusNotificationsOptions): void {
  const onTrackOrderRef = useRef(onTrackOrder);
  const isDarkRef = useRef(isDark);

  useEffect(() => {
    onTrackOrderRef.current = onTrackOrder;
  }, [onTrackOrder]);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const email = (customerEmail || '').trim();
    if (!isEnabled || !email) {
      return;
    }

    const showStatusTransitionToast = (event: OrderStatusTransitionEvent) => {
      const { order, orderId, nextStage } = event;
      const isDelivered = nextStage === 'Delivered';
      const orderCode = formatOrderCode(orderId);
      const itemCount =
        order.orderItems?.reduce((sum, item) => sum + (item.quantity || 1), 0) ||
        order.items ||
        1;
      const itemLabel = itemCount === 1 ? '1 item' : `${itemCount} items`;

      const trackingDetail =
        order.trackingProvider && order.trackingNumber
          ? `${order.trackingProvider} · ${order.trackingNumber}`
          : order.trackingNumber
          ? `Tracking: ${order.trackingNumber}`
          : `${itemLabel} · ৳${Number(order.total || 0).toLocaleString()}`;

      const toastId = `order-status-${orderId}-${nextStage.toLowerCase()}`;
      const darkTheme = isDarkRef.current;

      toast.custom(
        (t) => (
          <div
            role="status"
            aria-live="polite"
            className={`w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border p-4 shadow-2xl backdrop-blur-md transition-all ${
              darkTheme
                ? 'bg-zinc-950/95 border-zinc-800 text-zinc-100 shadow-black/60'
                : 'bg-white/95 border-[#f2dce2] text-zinc-900 shadow-zinc-900/10'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  isDelivered
                    ? darkTheme
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-600'
                    : darkTheme
                    ? 'bg-[#0055ff]/15 border-[#0055ff]/35 text-[#4d8dff]'
                    : 'bg-blue-50 border-blue-200 text-[#0055ff]'
                }`}
              >
                {isDelivered ? <CheckCircle2 size={20} /> : <Truck size={20} />}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] ${
                      isDelivered
                        ? darkTheme
                          ? 'text-emerald-400'
                          : 'text-emerald-700'
                        : darkTheme
                        ? 'text-[#6ea2ff]'
                        : 'text-[#0055ff]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isDelivered ? 'bg-emerald-500' : 'bg-[#0055ff]'
                      }`}
                    />
                    {isDelivered ? 'Order Delivered' : 'Order Dispatched'}
                  </span>

                  <button
                    type="button"
                    onClick={() => toast.dismiss(t)}
                    aria-label="Dismiss order status notification"
                    className={`rounded-lg p-1 transition-colors ${
                      darkTheme
                        ? 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'
                        : 'text-zinc-400 hover:bg-[#faf1f4] hover:text-zinc-700'
                    }`}
                  >
                    <X size={14} />
                  </button>
                </div>

                <p className="mt-1 text-sm font-semibold leading-snug">
                  Order {orderCode} {isDelivered ? 'has been delivered' : 'is on the way'}
                </p>

                <p
                  className={`mt-0.5 text-xs ${
                    darkTheme ? 'text-zinc-400' : 'text-zinc-600'
                  }`}
                >
                  Updated from <span className="font-medium">Pending</span> to{' '}
                  <span className="font-semibold">{nextStage}</span>
                </p>

                <p
                  className={`mt-1.5 truncate text-[11px] font-medium ${
                    darkTheme ? 'text-zinc-500' : 'text-zinc-500'
                  }`}
                >
                  {trackingDetail}
                </p>

                {onTrackOrderRef.current && (
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onTrackOrderRef.current?.(orderId);
                        toast.dismiss(t);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                        isDelivered
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : darkTheme
                          ? 'bg-[#0055ff] text-white hover:bg-[#1a68ff]'
                          : 'bg-zinc-900 text-white hover:bg-zinc-800'
                      }`}
                    >
                      <span>{isDelivered ? 'View Order' : 'Track Order'}</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ),
        {
          id: toastId,
          duration: 8000,
        }
      );
    };

    const unsubscribe = subscribeToCustomerOrderStatusChanges(
      email,
      showStatusTransitionToast,
      (error) => {
        console.warn('Real-time order status listener encountered an error:', error.message);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [customerEmail, isEnabled]);
}
