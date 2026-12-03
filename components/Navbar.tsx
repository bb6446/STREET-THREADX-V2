import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  MapPin,
  X,
  ArrowRight,
  Search,
  Sun,
  Moon,
  Menu,
  ShoppingBag,
  Heart,
  User
} from 'lucide-react';
import { ViewState, SocialSettings, Order } from '../types';
import { useStoreSettings } from '../hooks/useStoreSettings';
import { useTheme } from '../hooks/useTheme';
import { fetchOrdersByCustomerEmail } from '../services/orderService';

export const Navbar: React.FC<{
  cartCount: number;
  cartTotal?: number;
  setView: (v: ViewState) => void;
  toggleCart: () => void;
  toggleSearch: () => void;
  currentView: ViewState;
  onNavigate: (filter: string, scroll?: boolean) => void;
  activeFilter: string;
  socialSettings?: SocialSettings;
  isBannerEnabled?: boolean;
  cartBounce?: boolean;
  customerInfo?: { name: string; email: string };
  loggedInCustomerEmail?: string;
  orders?: Order[];
  onQuickTrackOrder?: (orderId: string) => void;
  onQuickTrackEmpty?: () => void;
  onLogoutCustomer?: () => void;
  onMobileDrawerChange?: (isOpen: boolean) => void;
}> = ({
  cartCount,
  cartTotal = 0,
  setView,
  toggleCart,
  toggleSearch,
  currentView,
  onNavigate,
  activeFilter,
  socialSettings: propSocialSettings,
  isBannerEnabled: propIsBannerEnabled,
  cartBounce,
  customerInfo,
  loggedInCustomerEmail,
  orders = [],
  onQuickTrackOrder,
  onQuickTrackEmpty,
  onLogoutCustomer,
  onMobileDrawerChange
}) => {
  const hookSettings = useStoreSettings();
  const socialSettings = propSocialSettings || hookSettings.socialSettings;
  const isBannerEnabled =
    propIsBannerEnabled !== undefined
      ? propIsBannerEnabled
      : socialSettings.announcementBanner?.enabled ?? false;
  const { theme, toggleTheme } = useTheme();

  const [clickCount, setClickCount] = useState(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Header Quick Order Tracking state
  const [trackOrderInput, setTrackOrderInput] = useState('');
  const [isTrackFocused, setIsTrackFocused] = useState(false);
  const [isMobileTrackOpen, setIsMobileTrackOpen] = useState(false);
  const [syncedOrders, setSyncedOrders] = useState<Order[]>([]);
  const [isSyncingRecent, setIsSyncingRecent] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const trackContainerRef = useRef<HTMLDivElement>(null);
  const desktopTrackInputRef = useRef<HTMLInputElement>(null);
  const mobileTrackInputRef = useRef<HTMLInputElement>(null);

  const rawActiveEmail = (loggedInCustomerEmail || customerInfo?.email || '').trim();
  const activeEmail = rawActiveEmail.toLowerCase();

  // Sync customer orders directly from Firestore when signed-in customer interacts with the header tracking input
  useEffect(() => {
    let isCancelled = false;
    if (!rawActiveEmail) {
      setSyncedOrders([]);
      return;
    }
    if (!isTrackFocused && !isMobileTrackOpen) return;

    setIsSyncingRecent(true);
    fetchOrdersByCustomerEmail(rawActiveEmail)
      .then((fetched) => {
        if (!isCancelled) {
          setSyncedOrders(fetched);
        }
      })
      .catch((err) => {
        console.warn('Header recent orders Firestore sync skipped:', err);
      })
      .finally(() => {
        if (!isCancelled) {
          setIsSyncingRecent(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [rawActiveEmail, isTrackFocused, isMobileTrackOpen]);

  // All recent orders scoped strictly to the signed-in customer, sorted newest-first
  const allCustomerRecentOrders = useMemo(() => {
    if (!activeEmail) return [];
    const mergedMap = new Map<string, Order>();
    syncedOrders.forEach((o) => {
      if (o?.id) mergedMap.set(o.id, o);
    });
    orders.forEach((o) => {
      if (o?.id) mergedMap.set(o.id, o);
    });

    return Array.from(mergedMap.values())
      .filter((o) => (o.customerEmail || '').trim().toLowerCase() === activeEmail)
      .sort((a, b) => {
        const aTs = new Date(`${a.date || ''} ${a.time || '00:00'}`).getTime();
        const bTs = new Date(`${b.date || ''} ${b.time || '00:00'}`).getTime();
        if (!isNaN(bTs) && !isNaN(aTs) && bTs !== aTs) return bTs - aTs;
        return `${b.date || ''} ${b.time || ''}`.localeCompare(`${a.date || ''} ${a.time || ''}`);
      });
  }, [orders, syncedOrders, activeEmail]);

  // Searchable recent orders filtered live by input query
  const filteredRecentOrders = useMemo(() => {
    if (!activeEmail) return [];
    const normalizedQuery = trackOrderInput.replace(/^#/, '').trim().toLowerCase();
    const matched = !normalizedQuery
      ? allCustomerRecentOrders
      : allCustomerRecentOrders.filter((o) => {
          const itemMatch = o.orderItems?.some((item) =>
            item.name?.toLowerCase().includes(normalizedQuery)
          );
          return (
            o.id.toLowerCase().includes(normalizedQuery) ||
            o.status.toLowerCase().includes(normalizedQuery) ||
            (o.date || '').toLowerCase().includes(normalizedQuery) ||
            (o.trackingNumber || '').toLowerCase().includes(normalizedQuery) ||
            Boolean(itemMatch)
          );
        });
    return matched.slice(0, 6);
  }, [allCustomerRecentOrders, activeEmail, trackOrderInput]);

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [trackOrderInput, isTrackFocused]);

  useEffect(() => {
    onMobileDrawerChange?.(isMobileMenuOpen || isMobileTrackOpen);
  }, [isMobileMenuOpen, isMobileTrackOpen, onMobileDrawerChange]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (trackContainerRef.current && !trackContainerRef.current.contains(event.target as Node)) {
        setIsTrackFocused(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsTrackFocused(false);
        setIsMobileTrackOpen(false);
        setIsMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const submitTrackOrder = (rawId: string, source: 'desktop' | 'mobile' = 'desktop') => {
    const cleanId = rawId.replace(/^#/, '').trim();
    if (!cleanId) {
      setIsTrackFocused(false);
      setIsMobileTrackOpen(false);
      setView(ViewState.TRACK_ORDER);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setTrackOrderInput(cleanId);
    setIsTrackFocused(false);
    setIsMobileTrackOpen(false);
    desktopTrackInputRef.current?.blur();
    mobileTrackInputRef.current?.blur();

    if (onQuickTrackOrder) {
      onQuickTrackOrder(cleanId);
    } else {
      window.location.hash = `track=${encodeURIComponent(cleanId)}`;
      setView(ViewState.TRACK_ORDER);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleTrackFormSubmit = (e: React.FormEvent, source: 'desktop' | 'mobile' = 'desktop') => {
    e.preventDefault();
    submitTrackOrder(trackOrderInput, source);
  };

  const handleSecretClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const newCount = clickCount + 1;
    setClickCount(newCount);
    if (newCount === 5) {
      setView(ViewState.ADMIN_LOGIN);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setClickCount(0);
    }
    setTimeout(() => setClickCount(0), 2000);
  };

  const navItems: Array<{ label: string; filter: string; scroll: boolean }> = [
    { label: 'Buy All', filter: 'ALL', scroll: true },
    { label: 'T-Shirts', filter: 'T-Shirts', scroll: true },
    { label: 'Hoodies', filter: 'Hoodies', scroll: true },
    { label: 'Sweaters', filter: 'Sweaters', scroll: true },
    { label: 'Accessories', filter: 'Accessories', scroll: true }
  ];

  // Respect custom dark header override only if customized away from legacy default in dark mode
  const customHeaderColor = socialSettings.appearance?.headerColor;
  const useCustomHeaderBg =
    theme === 'dark' &&
    customHeaderColor &&
    customHeaderColor.toLowerCase() !== '#000000' &&
    customHeaderColor.toLowerCase() !== '#ffffff';

  return (
    <nav
      className={`fixed w-full z-50 backdrop-blur-md border-b transition-colors duration-200 ${
        isBannerEnabled && currentView === ViewState.STORE ? 'top-8' : 'top-0'
      } ${
        !useCustomHeaderBg
          ? theme === 'dark'
            ? 'bg-black/95 border-zinc-800 text-white'
            : 'bg-white/95 border-zinc-200 text-zinc-900'
          : 'border-zinc-800 text-white'
      }`}
      style={useCustomHeaderBg ? { backgroundColor: `${customHeaderColor}E6` } : undefined}
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 h-16 sm:h-20 flex items-center justify-between gap-1.5 sm:gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
        {/* Zone 1: Left Navigation Links (Desktop) & Hamburger + Compact Brand (Mobile/Tablet) */}
        <div className="flex items-center gap-1.5 sm:gap-3 lg:gap-5 min-w-0">
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen((prev) => !prev);
              setIsMobileTrackOpen(false);
            }}
            aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isMobileMenuOpen}
            className="lg:hidden min-w-[34px] min-[375px]:min-w-[40px] sm:min-w-[44px] min-h-[44px] -ml-1 sm:-ml-2 flex items-center justify-center text-zinc-800 dark:text-zinc-200 hover:text-black dark:hover:text-white transition-colors cursor-pointer shrink-0"
          >
            {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          {/* Compact Brand Mark on Mobile / Tablet (< 1024px) */}
          <button
            type="button"
            onClick={() => onNavigate('ALL', false)}
            className="lg:hidden heading-font text-[12px] min-[375px]:text-[15px] sm:text-xl font-extrabold tracking-[0.03em] min-[375px]:tracking-[0.05em] sm:tracking-[0.06em] uppercase text-zinc-900 dark:text-white hover:opacity-80 transition-opacity whitespace-nowrap min-w-0 truncate cursor-pointer flex items-center min-h-[44px]"
          >
            <span className="truncate">STREET THREADX</span>
            <span
              onClick={handleSecretClick}
              className="text-zinc-900 dark:text-[#0055ff] select-none cursor-default shrink-0"
              title=""
            >
              .
            </span>
          </button>

          <div className="hidden lg:flex items-center gap-5 text-[12px] font-medium tracking-wide">
            {navItems.map((item) => {
              const isActive = currentView === ViewState.STORE && activeFilter === item.filter;
              return (
                <button
                  key={item.filter}
                  type="button"
                  onClick={() => onNavigate(item.filter, item.scroll)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors cursor-pointer ${
                    isActive
                      ? 'border-zinc-900 dark:border-[#0055ff] text-zinc-900 dark:text-white font-semibold'
                      : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:border-zinc-400'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setView(ViewState.SUPPORT);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`whitespace-nowrap shrink-0 py-1 border-b transition-colors cursor-pointer ${
                currentView === ViewState.SUPPORT
                  ? 'border-zinc-900 dark:border-[#0055ff] text-zinc-900 dark:text-white font-semibold'
                  : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:border-zinc-400'
              }`}
            >
              Support
            </button>
          </div>
        </div>

        {/* Zone 2: Centered Brand Mark (Desktop lg+) */}
        <div className="hidden lg:flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('ALL', false)}
            className="heading-font text-xl font-extrabold tracking-[0.06em] uppercase text-zinc-900 dark:text-white hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer flex items-center"
          >
            <span>STREET THREADX</span>
            <span
              onClick={handleSecretClick}
              className="text-zinc-900 dark:text-[#0055ff] select-none cursor-default"
              title=""
            >
              .
            </span>
          </button>
        </div>

        {/* Zone 3: Right Utility Cluster */}
        <div className="flex items-center justify-end gap-0.5 sm:gap-2 lg:gap-3 shrink-0 min-w-0">
          {/* Compact Header Quick Order Tracking Form (Desktop lg+) */}
          <div ref={trackContainerRef} className="hidden lg:block relative">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  isTrackFocused &&
                  activeEmail &&
                  highlightedIndex >= 0 &&
                  filteredRecentOrders[highlightedIndex]
                ) {
                  submitTrackOrder(filteredRecentOrders[highlightedIndex].id, 'desktop');
                  return;
                }
                handleTrackFormSubmit(e, 'desktop');
              }}
              className="flex items-center h-9 w-44 xl:w-56 bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 focus-within:border-zinc-900 dark:focus-within:border-[#0055ff] transition-colors duration-150"
            >
              <MapPin
                size={13}
                className="text-zinc-400 dark:text-zinc-500 ml-2.5 shrink-0"
                aria-hidden="true"
              />
              <input
                ref={desktopTrackInputRef}
                type="text"
                value={trackOrderInput}
                onChange={(e) => {
                  setTrackOrderInput(e.target.value);
                  setIsTrackFocused(true);
                }}
                onFocus={() => setIsTrackFocused(true)}
                onClick={() => setIsTrackFocused(true)}
                onKeyDown={(e) => {
                  if (!activeEmail) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setIsTrackFocused(true);
                    setHighlightedIndex((prev) =>
                      filteredRecentOrders.length === 0
                        ? -1
                        : (prev + 1) % filteredRecentOrders.length
                    );
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setIsTrackFocused(true);
                    setHighlightedIndex((prev) =>
                      filteredRecentOrders.length === 0
                        ? -1
                        : prev <= 0
                        ? filteredRecentOrders.length - 1
                        : prev - 1
                    );
                  }
                }}
                placeholder={activeEmail ? 'Track ID or recent...' : 'Track Order ID...'}
                aria-label="Quick track order by ID"
                aria-expanded={Boolean(isTrackFocused && activeEmail)}
                aria-haspopup="listbox"
                data-testid="header-track-order-input"
                className="w-full min-w-0 bg-transparent px-2 text-xs font-mono text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 outline-none tabular-nums"
              />
              {trackOrderInput && (
                <button
                  type="button"
                  onClick={() => {
                    setTrackOrderInput('');
                    setIsTrackFocused(true);
                    desktopTrackInputRef.current?.focus();
                  }}
                  aria-label="Clear order ID"
                  className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors shrink-0 cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
              <button
                type="submit"
                className="h-full px-2.5 bg-zinc-900 dark:bg-[#0055ff] hover:bg-zinc-700 dark:hover:bg-[#0044cc] text-white text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer"
                title="Look up shipment tracking status"
              >
                Track
              </button>
            </form>

            {/* Signed-in customer searchable Recent Orders dropdown */}
            {isTrackFocused && activeEmail && (
              <div
                className="absolute right-0 top-full mt-2 w-96 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-2xl z-50"
                role="listbox"
                aria-label="Recent orders"
                data-testid="header-recent-orders-dropdown"
              >
                <div className="px-3.5 py-2.5 border-b border-zinc-200 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <div className="flex items-center gap-2 min-w-0">
                    <Search size={12} className="text-zinc-900 dark:text-[#0055ff] shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      Recent Orders
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                    {isSyncingRecent && allCustomerRecentOrders.length === 0
                      ? 'Syncing...'
                      : trackOrderInput.trim()
                      ? `${filteredRecentOrders.length} match${filteredRecentOrders.length === 1 ? '' : 'es'}`
                      : `${allCustomerRecentOrders.length} total`}
                  </span>
                </div>

                {isSyncingRecent && allCustomerRecentOrders.length === 0 ? (
                  <div className="px-3.5 py-4 text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                    Loading your recent orders...
                  </div>
                ) : filteredRecentOrders.length === 0 ? (
                  <div className="px-3.5 py-3.5 space-y-2">
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      {trackOrderInput.trim()
                        ? `No recent orders matching "${trackOrderInput.trim()}". Press Enter or Track to look up that Order ID directly.`
                        : 'No recent orders found for this account. Enter any Order ID above to look it up.'}
                    </p>
                    {trackOrderInput.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          setTrackOrderInput('');
                          desktopTrackInputRef.current?.focus();
                        }}
                        className="text-[11px] font-medium text-zinc-900 dark:text-[#4da6ff] hover:underline transition-colors cursor-pointer"
                      >
                        Show all recent orders
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-900 max-h-72 overflow-y-auto">
                    {filteredRecentOrders.map((order, idx) => {
                      const isHighlighted = idx === highlightedIndex;
                      const primaryItemName = order.orderItems?.[0]?.name;
                      const extraCount = (order.orderItems?.length || 0) - 1;
                      const itemSummary = primaryItemName
                        ? `${primaryItemName}${extraCount > 0 ? ` +${extraCount}` : ''}`
                        : `${order.items || 0} item${order.items === 1 ? '' : 's'}`;
                      const statusColor =
                        order.status === 'DELIVERED'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : order.status === 'SHIPPED'
                          ? 'text-blue-700 dark:text-[#4da6ff]'
                          : order.status === 'CANCELLED'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-700 dark:text-amber-400';

                      return (
                        <button
                          key={order.id}
                          type="button"
                          role="option"
                          aria-selected={isHighlighted}
                          data-testid={`header-recent-order-option-${order.id}`}
                          onMouseEnter={() => setHighlightedIndex(idx)}
                          onClick={() => submitTrackOrder(order.id, 'desktop')}
                          className={`w-full text-left px-3.5 py-2.5 transition-colors duration-150 flex items-center justify-between gap-3 group cursor-pointer ${
                            isHighlighted
                              ? 'bg-zinc-100 dark:bg-[#0055ff]/15'
                              : 'hover:bg-zinc-50 dark:hover:bg-[#0055ff]/10'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-mono font-semibold text-zinc-900 dark:text-white group-hover:text-zinc-700 dark:group-hover:text-[#4da6ff] transition-colors truncate tabular-nums">
                                #{order.id}
                              </span>
                              <span className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusColor}`}>
                                {order.status}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5 tabular-nums">
                              <span className="text-zinc-700 dark:text-zinc-300">{itemSummary}</span>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono">{order.date}</span>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono text-zinc-800 dark:text-zinc-300">
                                ৳{Number(order.total || 0).toLocaleString()}
                              </span>
                            </div>
                          </div>
                          <ArrowRight
                            size={13}
                            className="text-zinc-400 dark:text-zinc-600 group-hover:text-zinc-900 dark:group-hover:text-[#0055ff] shrink-0 transition-colors"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsTrackFocused(false);
                    setView(ViewState.TRACK_ORDER);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full text-left px-3.5 py-2.5 border-t border-zinc-200 dark:border-zinc-800/80 text-[11px] font-medium text-zinc-900 dark:text-[#4da6ff] hover:bg-zinc-50 dark:hover:bg-zinc-900/70 transition-colors cursor-pointer flex items-center justify-between"
                >
                  <span>Open full tracking view</span>
                  <ArrowRight size={12} />
                </button>
              </div>
            )}
          </div>

          {/* Theme Toggle (Light / Dark Mode) */}
          <button
            type="button"
            onClick={toggleTheme}
            data-testid="theme-toggle-button"
            aria-pressed={theme === 'dark'}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            className="min-w-[34px] min-[375px]:min-w-[40px] sm:min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055ff]"
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>

          {/* Search Toggle */}
          <button
            type="button"
            onClick={toggleSearch}
            className="min-w-[34px] min-[375px]:min-w-[40px] sm:min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            aria-label="Search catalog"
            title="Search"
          >
            <Search size={18} />
          </button>

          {/* Wishlist (Tablet/Desktop) */}
          <button
            type="button"
            onClick={() => setView(ViewState.WISHLIST)}
            className={`hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center transition-colors cursor-pointer ${
              currentView === ViewState.WISHLIST
                ? 'text-zinc-900 dark:text-[#0055ff]'
                : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
            aria-label="Wishlist"
            title="Wishlist"
          >
            <Heart size={18} />
          </button>

          {/* Mobile Quick Track Toggle */}
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setIsMobileTrackOpen((prev) => {
                const next = !prev;
                if (next) {
                  setTimeout(() => mobileTrackInputRef.current?.focus(), 50);
                }
                return next;
              });
            }}
            aria-label="Quick track order"
            aria-expanded={isMobileTrackOpen}
            className={`lg:hidden min-w-[34px] min-[375px]:min-w-[40px] sm:min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors cursor-pointer ${
              isMobileTrackOpen || currentView === ViewState.TRACK_ORDER
                ? 'text-zinc-900 dark:text-[#0055ff]'
                : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
            title="Track Order by ID"
          >
            <MapPin size={18} />
          </button>

          {/* Cart Button: Icon + Count Badge on mobile/tablet, plus Total on xl+ */}
          <button
            type="button"
            onClick={toggleCart}
            aria-label={`Shopping bag, ${cartCount} items`}
            className={`relative min-w-[38px] min-[375px]:min-w-[44px] min-h-[44px] px-1.5 sm:px-2 mr-0.5 flex items-center justify-center gap-2 text-zinc-900 dark:text-white hover:opacity-80 transition-transform duration-200 cursor-pointer ${
              cartBounce ? 'scale-110' : 'scale-100'
            }`}
          >
            <span className="hidden xl:inline text-xs font-mono font-semibold tabular-nums whitespace-nowrap">
              ৳{cartTotal.toLocaleString()}
            </span>
            <div className="relative">
              <ShoppingBag size={19} />
              <span className="absolute -top-2 -right-2 bg-zinc-900 dark:bg-[#0055ff] text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center tabular-nums">
                {cartCount}
              </span>
            </div>
          </button>

          {/* Account / Log In */}
          {customerInfo?.email ? (
            <div className="relative group/account hidden sm:block">
              <button
                type="button"
                className="min-h-[40px] pl-1 pr-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:text-black dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                title="Account"
              >
                <User size={16} />
                <span className="max-w-[80px] truncate">{customerInfo.name.split(' ')[0]}</span>
              </button>
              <div className="absolute top-full right-0 w-52 bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-xl opacity-0 invisible group-hover/account:opacity-100 group-hover/account:visible transition-all z-50">
                <div className="p-3.5 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                    {customerInfo.name}
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">{customerInfo.email}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setView?.(ViewState.CUSTOMER_PROFILE)}
                  className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors border-b border-zinc-200 dark:border-zinc-800 cursor-pointer"
                >
                  My Orders &amp; Profile
                </button>
                <button
                  type="button"
                  onClick={onLogoutCustomer}
                  className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
                >
                  Log Out
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setView(ViewState.CUSTOMER_LOGIN)}
              className={`hidden sm:inline-flex min-h-[40px] items-center px-2 text-xs font-semibold tracking-wide uppercase whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                currentView === ViewState.CUSTOMER_LOGIN
                  ? 'text-zinc-900 dark:text-[#0055ff]'
                  : 'text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Log In
            </button>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Horizontally Scrollable Category Bar (< 1024px) */}
      <div
        aria-label="Mobile category navigation"
        className="lg:hidden border-t border-zinc-200/80 dark:border-zinc-800/80"
      >
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-11 flex items-center gap-5 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const isActive = currentView === ViewState.STORE && activeFilter === item.filter;
            return (
              <button
                key={`mobile-strip-${item.filter}`}
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setIsMobileTrackOpen(false);
                  onNavigate(item.filter, item.scroll);
                }}
                className={`h-full inline-flex items-center text-xs tracking-wide whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055ff] ${
                  isActive
                    ? 'border-zinc-900 dark:border-[#0055ff] text-zinc-900 dark:text-white font-semibold'
                    : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-medium'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setIsMobileTrackOpen(false);
              setView(ViewState.SUPPORT);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`h-full inline-flex items-center text-xs tracking-wide whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055ff] ${
              currentView === ViewState.SUPPORT
                ? 'border-zinc-900 dark:border-[#0055ff] text-zinc-900 dark:text-white font-semibold'
                : 'border-transparent text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-medium'
            }`}
          >
            Support
          </button>
        </div>
      </div>

      {/* Responsive Mobile & Tablet Slide-Out Navigation Drawer */}
      {isMobileMenuOpen && (
        <>
          <div
            className={`lg:hidden fixed inset-x-0 bottom-0 bg-black/45 backdrop-blur-xs z-40 ${
              isBannerEnabled && currentView === ViewState.STORE
                ? 'top-[140px] sm:top-[156px]'
                : 'top-[108px] sm:top-[124px]'
            }`}
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <div className="lg:hidden relative z-50 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-5 py-5 space-y-4 shadow-2xl max-h-[calc(100dvh-7.5rem)] overflow-y-auto pb-safe">
            <div className="grid grid-cols-2 gap-2.5">
              {navItems.map((item) => {
                const isActive = currentView === ViewState.STORE && activeFilter === item.filter;
                return (
                  <button
                    key={item.filter}
                    type="button"
                    onClick={() => {
                      onNavigate(item.filter, item.scroll);
                      setIsMobileMenuOpen(false);
                    }}
                    className={`min-h-[46px] px-3.5 text-left text-xs font-semibold border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-[#0055ff] dark:border-[#0055ff]'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:border-zinc-900 dark:hover:border-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setView(ViewState.SUPPORT);
                  setIsMobileMenuOpen(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-[46px] px-3.5 text-left text-xs font-semibold border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 cursor-pointer"
              >
                Support &amp; Sizing
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setView(ViewState.WISHLIST);
                  setIsMobileMenuOpen(false);
                }}
                className="min-h-[46px] flex-1 px-3 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Heart size={15} /> Wishlist
              </button>
              <button
                type="button"
                onClick={() => {
                  setView(customerInfo?.email ? ViewState.CUSTOMER_PROFILE : ViewState.CUSTOMER_LOGIN);
                  setIsMobileMenuOpen(false);
                }}
                className="min-h-[46px] flex-1 px-3 bg-zinc-900 dark:bg-[#0055ff] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <User size={15} /> {customerInfo?.email ? 'My Profile' : 'Log In'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Mobile & Tablet Slim Quick-Track Tray */}
      {isMobileTrackOpen && (
        <div className="lg:hidden relative z-50 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-black/95 px-4 py-3.5 space-y-2.5 shadow-lg max-h-[calc(100dvh-7.5rem)] overflow-y-auto pb-safe">
          <form onSubmit={(e) => handleTrackFormSubmit(e, 'mobile')} className="flex items-center gap-2">
            <input
              ref={mobileTrackInputRef}
              type="text"
              value={trackOrderInput}
              onChange={(e) => setTrackOrderInput(e.target.value)}
              placeholder={activeEmail ? 'Track ID or search recent...' : 'Enter Order ID to track...'}
              aria-label="Enter Order ID to track"
              className="flex-1 min-w-0 min-h-[44px] px-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-800 focus:border-zinc-900 dark:focus:border-[#0055ff] text-base sm:text-xs font-mono text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 outline-none"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 bg-zinc-900 dark:bg-[#0055ff] text-white text-xs font-semibold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Track
            </button>
          </form>

          {activeEmail && (
            <div className="border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 divide-y divide-zinc-100 dark:divide-zinc-900 max-h-52 overflow-y-auto">
              <div className="px-3 py-2 flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">Recent Orders</span>
                <span className="font-mono tabular-nums">{filteredRecentOrders.length}</span>
              </div>
              {filteredRecentOrders.length === 0 ? (
                <div className="px-3 py-2.5 text-xs text-zinc-500">
                  {trackOrderInput.trim() ? 'No matching recent orders.' : 'No recent orders yet.'}
                </div>
              ) : (
                filteredRecentOrders.map((order) => (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => submitTrackOrder(order.id, 'mobile')}
                    className="w-full min-h-[44px] text-left px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-zinc-50 dark:hover:bg-[#0055ff]/10 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">
                        #{order.id}
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400 ml-2 font-mono tabular-nums">
                        {order.status} · {order.date}
                      </span>
                    </div>
                    <ArrowRight size={12} className="text-zinc-400 dark:text-zinc-500 shrink-0" />
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </nav>
  );
};
