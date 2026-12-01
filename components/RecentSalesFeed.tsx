import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShoppingBag, ArrowUpRight } from 'lucide-react';
import { Product, Order } from '../types';
import { LazyImage } from './LazyImage';

interface RecentSalesFeedProps {
  products: Product[];
  orders?: Order[];
  isVisible: boolean;
  onProductClick: (product: Product) => void;
}

interface SalesNotificationItem {
  id: string;
  buyerName: string;
  location: string;
  product: Product;
  timeAgo: string;
  isLiveOrder?: boolean;
}

const SIMULATED_BUYERS = [
  { name: 'Arafat H.', location: 'Banani, Dhaka' },
  { name: 'Nusrat J.', location: 'Dhanmondi, Dhaka' },
  { name: 'Tanvir R.', location: 'Agrabad, Chattogram' },
  { name: 'Farhan K.', location: 'Uttara, Dhaka' },
  { name: 'Sadia M.', location: 'Zindabazar, Sylhet' },
  { name: 'Zayed A.', location: 'Gulshan, Dhaka' },
  { name: 'Mehedi S.', location: 'Mirpur, Dhaka' },
  { name: 'Tahmid N.', location: 'Bashundhara, Dhaka' },
  { name: 'Raisa T.', location: 'Nasirabad, Chattogram' },
  { name: 'Ishrak B.', location: 'Shaheb Bazar, Rajshahi' },
  { name: 'Nabil F.', location: 'Sonadanga, Khulna' },
  { name: 'Samira L.', location: 'Kandirpar, Cumilla' },
];

const SIMULATED_TIME_LABELS = [
  'Just now',
  '1 min ago',
  '2 mins ago',
  '3 mins ago',
  '5 mins ago',
];

const DISPLAY_DURATION_MS = 5500;

export const RecentSalesFeed: React.FC<RecentSalesFeedProps> = ({
  products,
  orders = [],
  isVisible,
  onProductClick,
}) => {
  const [activeNotification, setActiveNotification] = useState<SalesNotificationItem | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  const lastProductIdRef = useRef<string | null>(null);
  const prevOrdersCountRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextStreamTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const eligibleProducts = useMemo(() => {
    const published = products.filter((p) => p.status !== 'Draft' && p.stock > 0);
    return published.length > 0 ? published : products;
  }, [products]);

  const clearTimers = () => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (nextStreamTimerRef.current) {
      clearTimeout(nextStreamTimerRef.current);
      nextStreamTimerRef.current = null;
    }
  };

  const scheduleAutoDismiss = () => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    dismissTimerRef.current = setTimeout(() => {
      setActiveNotification(null);
    }, DISPLAY_DURATION_MS);
  };

  // Emit live notifications if a real order arrives during the active session
  useEffect(() => {
    if (prevOrdersCountRef.current === null) {
      prevOrdersCountRef.current = orders.length;
      return;
    }

    if (orders.length > prevOrdersCountRef.current && orders.length > 0 && isVisible) {
      const latestOrder = orders[0];
      const firstItem = latestOrder?.orderItems?.[0];
      const matchedProduct =
        eligibleProducts.find((p) => p.id === firstItem?.productId || p.name === firstItem?.name) ||
        eligibleProducts[0];

      if (matchedProduct) {
        const rawName = latestOrder.customerName?.trim() || 'Verified Buyer';
        const parts = rawName.split(/\s+/);
        const formattedName =
          parts.length > 1 ? `${parts[0]} ${parts[1].charAt(0)}.` : parts[0];

        const addressParts = (latestOrder.shippingAddress || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const location = addressParts.length >= 2
          ? addressParts[addressParts.length - 1]
          : addressParts[0] || 'Dhaka';
        setActiveNotification({
          id: `live-${latestOrder.id}-${Date.now()}`,
          buyerName: formattedName,
          location,
          product: matchedProduct,
          timeAgo: 'Just now',
          isLiveOrder: true,
        });
        scheduleAutoDismiss();
      }
    }
    prevOrdersCountRef.current = orders.length;
  }, [orders, eligibleProducts, isVisible]);

  // Simulated purchase data stream
  useEffect(() => {
    if (!isVisible || eligibleProducts.length === 0) {
      setActiveNotification(null);
      clearTimers();
      return;
    }

    let cancelled = false;

    const triggerSimulatedNotification = () => {
      if (cancelled || eligibleProducts.length === 0) return;

      const pool =
        eligibleProducts.length > 1 && lastProductIdRef.current
          ? eligibleProducts.filter((p) => p.id !== lastProductIdRef.current)
          : eligibleProducts;

      const pickedProduct = pool[Math.floor(Math.random() * pool.length)];
      const pickedBuyer = SIMULATED_BUYERS[Math.floor(Math.random() * SIMULATED_BUYERS.length)];
      const pickedTime = SIMULATED_TIME_LABELS[Math.floor(Math.random() * SIMULATED_TIME_LABELS.length)];

      lastProductIdRef.current = pickedProduct.id;

      setActiveNotification({
        id: `sim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        buyerName: pickedBuyer.name,
        location: pickedBuyer.location,
        product: pickedProduct,
        timeAgo: pickedTime,
        isLiveOrder: false,
      });

      scheduleAutoDismiss();

      // Queue next simulated sale notification in 13-19 seconds
      const nextDelay = 13000 + Math.floor(Math.random() * 6000);
      nextStreamTimerRef.current = setTimeout(triggerSimulatedNotification, nextDelay);
    };

    // Initial delay so page arrival stays calm
    nextStreamTimerRef.current = setTimeout(triggerSimulatedNotification, 6000);

    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [isVisible, eligibleProducts]);

  // Pause / resume auto-dismiss on hover
  useEffect(() => {
    if (!activeNotification) return;
    if (isPaused) {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    } else {
      scheduleAutoDismiss();
    }
  }, [isPaused, activeNotification?.id]);

  if (!isVisible) return null;

  return (
    <div
      className="fixed bottom-[76px] md:bottom-6 left-3 right-20 md:left-6 md:right-auto z-[65] pointer-events-none"
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence mode="wait">
        {activeNotification && (
          <motion.div
            key={activeNotification.id}
            data-testid="recent-sales-notification"
            role="status"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onClick={() => {
              onProductClick(activeNotification.product);
              setActiveNotification(null);
            }}
            className="pointer-events-auto relative w-full max-w-[310px] bg-[#061122]/95 backdrop-blur-md border border-[#1C3A6E] hover:border-[#4da6ff] rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.65)] overflow-hidden cursor-pointer group transition-colors"
          >
            <div className="p-3 flex items-center gap-3">
              {/* Product Thumbnail */}
              <div className="w-12 h-14 rounded-lg overflow-hidden bg-[#020611] border border-[#1C3A6E]/70 shrink-0">
                <LazyImage
                  eager
                  src={activeNotification.product.images?.[0]}
                  fallbackSrc="https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&q=80&w=300"
                  alt={activeNotification.product.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>

              {/* Sale Content */}
              <div className="min-w-0 flex-1 pr-5">
                <div className="flex items-center gap-1.5 text-[11px] text-gray-300 leading-tight">
                  <ShoppingBag size={11} className="text-[#4da6ff] shrink-0" />
                  <span className="font-semibold text-white truncate">
                    {activeNotification.buyerName}
                  </span>
                  <span className="text-gray-400 shrink-0">purchased</span>
                </div>

                <p className="text-xs font-semibold text-[#4da6ff] group-hover:text-white transition-colors truncate mt-0.5 flex items-center gap-1">
                  <span className="truncate">{activeNotification.product.name}</span>
                  <ArrowUpRight size={12} className="shrink-0 opacity-70 group-hover:opacity-100" />
                </p>

                <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mt-1 tabular-nums">
                  <span className="truncate">{activeNotification.location}</span>
                  <span aria-hidden="true">&middot;</span>
                  <span className="shrink-0 text-emerald-400 font-medium">
                    ৳{activeNotification.product.price.toLocaleString()}
                  </span>
                  <span aria-hidden="true">&middot;</span>
                  <span className="shrink-0 text-gray-400">{activeNotification.timeAgo}</span>
                </div>
              </div>

              {/* Dismiss Button */}
              <button
                type="button"
                aria-label="Dismiss recent sale notification"
                title="Dismiss notification"
                onClick={(e) => {
                  e.stopPropagation();
                  if (dismissTimerRef.current) {
                    clearTimeout(dismissTimerRef.current);
                    dismissTimerRef.current = null;
                  }
                  setActiveNotification(null);
                }}
                className="absolute top-2 right-2 p-1 rounded-md text-gray-400 hover:text-white hover:bg-[#112A4A] transition-colors"
              >
                <X size={13} />
              </button>
            </div>

            {/* Auto-dismiss progress bar */}
            {!isPaused && (
              <motion.div
                key={`progress-${activeNotification.id}`}
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: DISPLAY_DURATION_MS / 1000, ease: 'linear' }}
                className="h-0.5 w-full bg-[#0055ff]/80 origin-left"
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
