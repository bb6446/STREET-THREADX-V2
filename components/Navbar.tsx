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
import { ViewState, SocialSettings, Order, Product } from '../types';
import { useStoreSettings } from '../hooks/useStoreSettings';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';
import { fetchOrdersByCustomerEmail } from '../services/orderService';
import { searchCatalogProducts } from '../utils/productSearch';
import { EDITORIAL_ASSETS } from '../src/assets/editorialAssets';

const POPULAR_SEARCH_CATEGORIES = ['T-Shirts', 'Hoodies', 'Sweaters', 'Accessories'] as const;

export const Navbar: React.FC<{
  cartCount: number;
  cartTotal?: number;
  setView: (v: ViewState) => void;
  toggleCart: () => void;
  toggleSearch: () => void;
  openSearchWithQuery?: (query?: string) => void;
  searchQuery?: string;
  setSearchQuery?: (q: string) => void;
  products?: Product[];
  recentSearches?: string[];
  addRecentSearch?: (q: string) => void;
  clearRecentSearch?: (q: string) => void;
  clearAllRecentSearches?: () => void;
  onSelectProduct?: (product: Product) => void;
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
  openSearchWithQuery,
  searchQuery: propSearchQuery,
  setSearchQuery: propSetSearchQuery,
  products = [],
  recentSearches = [],
  addRecentSearch,
  clearRecentSearch,
  clearAllRecentSearches,
  onSelectProduct,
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
  const { theme, isDark, toggleTheme } = useTheme();

  const [clickCount, setClickCount] = useState(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Header Product Search state (controlled via App when passed, with local fallback)
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const effectiveSearchQuery =
    propSearchQuery !== undefined ? propSearchQuery : localSearchQuery;
  const updateSearchQuery = (next: string) => {
    if (propSetSearchQuery) {
      propSetSearchQuery(next);
    } else {
      setLocalSearchQuery(next);
    }
  };
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [searchHighlightedIndex, setSearchHighlightedIndex] = useState(-1);

  // Header Quick Order Tracking state (desktop popover + mobile tray)
  const [trackOrderInput, setTrackOrderInput] = useState('');
  const [isDesktopTrackOpen, setIsDesktopTrackOpen] = useState(false);
  const [isMobileTrackOpen, setIsMobileTrackOpen] = useState(false);
  const [syncedOrders, setSyncedOrders] = useState<Order[]>([]);
  const [isSyncingRecent, setIsSyncingRecent] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const trackPopoverRef = useRef<HTMLDivElement>(null);
  const trackToggleBtnRef = useRef<HTMLButtonElement>(null);
  const desktopTrackInputRef = useRef<HTMLInputElement>(null);
  const mobileTrackInputRef = useRef<HTMLInputElement>(null);

  useOverlayAccessibility({
    isOpen: isMobileMenuOpen,
    onClose: () => setIsMobileMenuOpen(false),
    lockScroll: true,
  });

  useOverlayAccessibility({
    isOpen: isMobileTrackOpen,
    onClose: () => setIsMobileTrackOpen(false),
    lockScroll: true,
  });

  const rawActiveEmail = (loggedInCustomerEmail || customerInfo?.email || '').trim();
  const activeEmail = rawActiveEmail.toLowerCase();

  // Live multi-field catalog matches for the inline header search bar
  const liveSearchMatches = useMemo(
    () => searchCatalogProducts(products, effectiveSearchQuery),
    [products, effectiveSearchQuery]
  );
  const dropdownSearchMatches = useMemo(
    () => liveSearchMatches.slice(0, 6),
    [liveSearchMatches]
  );

  // Sync customer orders directly from Firestore when signed-in customer opens Quick Track
  useEffect(() => {
    let isCancelled = false;
    if (!rawActiveEmail) {
      setSyncedOrders([]);
      return;
    }
    if (!isDesktopTrackOpen && !isMobileTrackOpen) return;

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
  }, [rawActiveEmail, isDesktopTrackOpen, isMobileTrackOpen]);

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
  }, [trackOrderInput, isDesktopTrackOpen]);

  useEffect(() => {
    setSearchHighlightedIndex(-1);
  }, [effectiveSearchQuery, isSearchFocused]);

  useEffect(() => {
    onMobileDrawerChange?.(isMobileMenuOpen || isMobileTrackOpen);
  }, [isMobileMenuOpen, isMobileTrackOpen, onMobileDrawerChange]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setIsSearchFocused(false);
      }
      if (
        isDesktopTrackOpen &&
        trackPopoverRef.current &&
        !trackPopoverRef.current.contains(target) &&
        trackToggleBtnRef.current &&
        !trackToggleBtnRef.current.contains(target)
      ) {
        setIsDesktopTrackOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsSearchFocused(false);
        setIsDesktopTrackOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDesktopTrackOpen]);

  const executeHeaderSearch = (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    updateSearchQuery(trimmed);
    if (trimmed.length >= 2) {
      addRecentSearch?.(trimmed);
    }
    setIsSearchFocused(false);
    setIsDesktopTrackOpen(false);
    desktopSearchInputRef.current?.blur();

    if (openSearchWithQuery) {
      openSearchWithQuery(trimmed);
    } else {
      toggleSearch();
    }
  };

  const handleSelectSearchProduct = (product: Product) => {
    const trimmed = effectiveSearchQuery.trim();
    if (trimmed.length >= 2) {
      addRecentSearch?.(trimmed);
    }
    setIsSearchFocused(false);
    desktopSearchInputRef.current?.blur();
    if (onSelectProduct) {
      onSelectProduct(product);
    } else if (openSearchWithQuery) {
      openSearchWithQuery(trimmed);
    } else {
      toggleSearch();
    }
  };

  const submitTrackOrder = (rawId: string, _source: 'desktop' | 'mobile' = 'desktop') => {
    const cleanId = rawId.replace(/^#/, '').trim();
    if (!cleanId) {
      onQuickTrackEmpty?.();
      setIsDesktopTrackOpen(false);
      setIsMobileTrackOpen(false);
      setView(ViewState.TRACK_ORDER);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setTrackOrderInput(cleanId);
    setIsDesktopTrackOpen(false);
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
    isDark &&
    customHeaderColor &&
    customHeaderColor.toLowerCase() !== '#000000' &&
    customHeaderColor.toLowerCase() !== '#ffffff';

  return (
    <nav
      aria-label="Main storefront navigation"
      className={`fixed w-full z-50 backdrop-blur-md border-b transition-colors duration-200 ${
        isBannerEnabled && currentView === ViewState.STORE ? 'top-8' : 'top-0'
      } ${
        !useCustomHeaderBg
          ? isDark
            ? 'bg-black/95 border-zinc-800 text-white'
            : 'bg-white/95 border-zinc-200 text-zinc-900'
          : 'border-zinc-800 text-white'
      }`}
      style={useCustomHeaderBg ? { backgroundColor: `${customHeaderColor}E6` } : undefined}
    >
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-10 h-16 sm:h-20 flex items-center justify-between gap-1.5 sm:gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:gap-4">
        {/* Zone 1: Left Navigation Links (Desktop) & Hamburger + Compact Brand (Mobile/Tablet) */}
        <div className="flex items-center gap-1 sm:gap-3 lg:gap-5 min-w-0">
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen((prev) => !prev);
              setIsMobileTrackOpen(false);
            }}
            aria-label={isMobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={isMobileMenuOpen}
            className={`lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isDark ? 'text-zinc-200 hover:text-white' : 'text-zinc-800 hover:text-black'
            }`}
          >
            {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          {/* Compact Brand Mark on Mobile / Tablet (< 1024px) */}
          <button
            type="button"
            onClick={() => onNavigate('ALL', false)}
            className={`lg:hidden heading-font text-[12px] min-[375px]:text-[15px] sm:text-xl font-extrabold tracking-[0.03em] min-[375px]:tracking-[0.05em] sm:tracking-[0.06em] uppercase hover:opacity-80 transition-opacity whitespace-nowrap min-w-0 truncate cursor-pointer flex items-center min-h-[44px] ${
              isDark ? 'text-white' : 'text-zinc-900'
            }`}
          >
            <span className="truncate">STREET THREADX</span>
            <span
              onClick={handleSecretClick}
              className={`select-none cursor-default shrink-0 ${
                isDark ? 'text-[#4da6ff]' : 'text-zinc-900'
              }`}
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
                      ? isDark
                        ? 'border-[#0055ff] text-white font-semibold'
                        : 'border-zinc-900 text-zinc-900 font-semibold'
                      : isDark
                      ? 'border-transparent text-zinc-400 hover:text-white hover:border-zinc-500'
                      : 'border-transparent text-zinc-600 hover:text-zinc-900 hover:border-zinc-400'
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
                  ? isDark
                    ? 'border-[#0055ff] text-white font-semibold'
                    : 'border-zinc-900 text-zinc-900 font-semibold'
                  : isDark
                  ? 'border-transparent text-zinc-400 hover:text-white hover:border-zinc-500'
                  : 'border-transparent text-zinc-600 hover:text-zinc-900 hover:border-zinc-400'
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
            className={`heading-font text-xl font-extrabold tracking-[0.06em] uppercase hover:opacity-80 transition-opacity whitespace-nowrap shrink-0 cursor-pointer flex items-center min-h-[44px] ${
              isDark ? 'text-white' : 'text-zinc-900'
            }`}
          >
            <span>STREET THREADX</span>
            <span
              onClick={handleSecretClick}
              className={`select-none cursor-default ${isDark ? 'text-[#4da6ff]' : 'text-zinc-900'}`}
              title=""
            >
              .
            </span>
          </button>
        </div>

        {/* Zone 3: Right Utility Cluster */}
        <div className="relative flex items-center justify-end gap-0.5 sm:gap-2 lg:gap-3 shrink-0 min-w-0">
          {/* Exchanged Inline Product Search Form (Desktop lg+) */}
          <div ref={searchContainerRef} className="hidden lg:block relative">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const hasQuery = effectiveSearchQuery.trim().length > 0;
                if (
                  isSearchFocused &&
                  hasQuery &&
                  searchHighlightedIndex >= 0 &&
                  dropdownSearchMatches[searchHighlightedIndex]
                ) {
                  handleSelectSearchProduct(
                    dropdownSearchMatches[searchHighlightedIndex].product
                  );
                  return;
                }
                if (
                  isSearchFocused &&
                  !hasQuery &&
                  searchHighlightedIndex >= 0 &&
                  recentSearches[searchHighlightedIndex]
                ) {
                  executeHeaderSearch(recentSearches[searchHighlightedIndex]);
                  return;
                }
                executeHeaderSearch(effectiveSearchQuery);
              }}
              className={`flex items-center h-9 w-44 xl:w-56 border transition-colors duration-150 ${
                isDark
                  ? 'bg-zinc-950 border-zinc-800 focus-within:border-[#0055ff]'
                  : 'bg-zinc-50 border-zinc-300 focus-within:border-zinc-900'
              }`}
            >
              <Search
                size={13}
                className={`ml-2.5 shrink-0 ${isDark ? 'text-zinc-500' : 'text-zinc-500'}`}
                aria-hidden="true"
              />
              <label htmlFor="desktop-header-search-input" className="sr-only">
                Search catalog products
              </label>
              <input
                id="desktop-header-search-input"
                ref={desktopSearchInputRef}
                type="text"
                value={effectiveSearchQuery}
                onChange={(e) => {
                  updateSearchQuery(e.target.value);
                  setIsSearchFocused(true);
                  setIsDesktopTrackOpen(false);
                }}
                onFocus={() => {
                  setIsSearchFocused(true);
                  setIsDesktopTrackOpen(false);
                }}
                onClick={() => {
                  setIsSearchFocused(true);
                  setIsDesktopTrackOpen(false);
                }}
                onKeyDown={(e) => {
                  const hasQuery = effectiveSearchQuery.trim().length > 0;
                  const navCount = hasQuery
                    ? dropdownSearchMatches.length
                    : recentSearches.length;
                  if (navCount === 0) return;

                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setIsSearchFocused(true);
                    setSearchHighlightedIndex((prev) => (prev + 1) % navCount);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setIsSearchFocused(true);
                    setSearchHighlightedIndex((prev) =>
                      prev <= 0 ? navCount - 1 : prev - 1
                    );
                  }
                }}
                placeholder="Search products, SKU..."
                aria-label="Search products by name, category, tags, color, or SKU"
                aria-expanded={isSearchFocused}
                aria-haspopup="listbox"
                autoComplete="off"
                data-testid="header-search-input"
                className={`w-full min-w-0 bg-transparent px-2 text-xs outline-none ${
                  isDark ? 'text-white placeholder-zinc-500' : 'text-zinc-900 placeholder-zinc-500'
                }`}
              />
              {effectiveSearchQuery && (
                <div className="shrink-0 flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      updateSearchQuery('');
                      setIsSearchFocused(true);
                      desktopSearchInputRef.current?.focus();
                    }}
                    aria-label="Clear search query"
                    className={`p-1.5 transition-colors cursor-pointer ${
                      isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-zinc-900'
                    }`}
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
              <button
                type="submit"
                data-testid="header-search-submit-btn"
                className={`h-full px-2.5 text-white text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                  isDark
                    ? 'bg-[#0055ff] hover:bg-[#0044cc]'
                    : 'bg-zinc-900 hover:bg-zinc-700'
                }`}
                title="Search catalog"
              >
                Search
              </button>
            </form>

            {/* Live Header Product Search Dropdown */}
            {isSearchFocused && (
              <div
                className={`absolute right-0 top-full mt-2 w-96 max-w-[calc(100vw-2rem)] border shadow-2xl z-50 ${
                  isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-white border-zinc-200'
                }`}
                role="listbox"
                aria-label="Catalog search results"
                data-testid="header-search-dropdown"
              >
                <div
                  className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 text-[11px] ${
                    isDark ? 'border-zinc-800/80 text-zinc-400' : 'border-zinc-200 text-zinc-600'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Search
                      size={12}
                      className={`shrink-0 ${isDark ? 'text-[#4da6ff]' : 'text-zinc-900'}`}
                      aria-hidden="true"
                    />
                    <span className={`font-semibold truncate ${isDark ? 'text-zinc-100' : 'text-zinc-900'}`}>
                      {effectiveSearchQuery.trim() ? 'Catalog Matches' : 'Quick Search'}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-[10px] tabular-nums shrink-0 ${
                      isDark ? 'text-zinc-400' : 'text-zinc-600'
                    }`}
                  >
                    {effectiveSearchQuery.trim()
                      ? `${liveSearchMatches.length} result${liveSearchMatches.length === 1 ? '' : 's'}`
                      : `${products.filter((p) => p.status !== 'Draft').length} items`}
                  </span>
                </div>

                {effectiveSearchQuery.trim() ? (
                  dropdownSearchMatches.length === 0 ? (
                    <div className="px-3.5 py-4 space-y-2">
                      <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        No products matching &ldquo;{effectiveSearchQuery.trim()}&rdquo;.
                      </p>
                      <button
                        type="button"
                        onClick={() => updateSearchQuery('')}
                        className={`text-[11px] font-medium hover:underline transition-colors cursor-pointer ${
                          isDark ? 'text-[#4da6ff]' : 'text-zinc-900'
                        }`}
                      >
                        Clear search query
                      </button>
                    </div>
                  ) : (
                    <div
                      className={`divide-y max-h-80 overflow-y-auto ${
                        isDark ? 'divide-zinc-900' : 'divide-zinc-100'
                      }`}
                    >
                      {dropdownSearchMatches.map(({ product, matchedHint }, idx) => {
                        const isHighlighted = idx === searchHighlightedIndex;
                        const isSoldOut = (product.stock || 0) <= 0;

                        return (
                          <button
                            key={product.id}
                            type="button"
                            role="option"
                            aria-selected={isHighlighted}
                            data-testid={`header-search-option-${product.id}`}
                            onMouseEnter={() => setSearchHighlightedIndex(idx)}
                            onClick={() => handleSelectSearchProduct(product)}
                            className={`w-full text-left px-3.5 py-2.5 transition-colors duration-150 flex items-center justify-between gap-3 group cursor-pointer ${
                              isHighlighted
                                ? isDark
                                  ? 'bg-[#0055ff]/15'
                                  : 'bg-zinc-100'
                                : isDark
                                ? 'hover:bg-[#0055ff]/10'
                                : 'hover:bg-zinc-50'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div
                                className={`w-10 h-12 shrink-0 overflow-hidden ${
                                  isDark ? 'bg-zinc-900' : 'bg-zinc-100'
                                }`}
                              >
                                <img
                                  src={product.images?.[0] || EDITORIAL_ASSETS.baseTee}
                                  alt={product.name}
                                  className={`w-full h-full object-cover ${isSoldOut ? 'opacity-45' : ''}`}
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-xs font-semibold truncate transition-colors ${
                                    isDark
                                      ? 'text-white group-hover:text-[#4da6ff]'
                                      : 'text-zinc-900 group-hover:text-zinc-700'
                                  }`}
                                >
                                  {product.name}
                                </p>
                                <div
                                  className={`text-[11px] flex flex-wrap items-center gap-x-1.5 mt-0.5 ${
                                    isDark ? 'text-zinc-400' : 'text-zinc-600'
                                  }`}
                                >
                                  <span>{product.category}</span>
                                  {matchedHint && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className={isDark ? 'text-zinc-300' : 'text-zinc-700'}>
                                        {matchedHint}
                                      </span>
                                    </>
                                  )}
                                  {isSoldOut && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className={isDark ? 'text-rose-400' : 'text-rose-600'}>
                                        Sold Out
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div
                                className={`text-xs font-mono font-bold tabular-nums ${
                                  isDark ? 'text-[#4da6ff]' : 'text-zinc-900'
                                }`}
                              >
                                ৳{product.price.toLocaleString()}
                              </div>
                              {product.originalPrice && product.originalPrice > product.price && (
                                <div className="text-[10px] font-mono line-through text-zinc-400 tabular-nums">
                                  ৳{product.originalPrice.toLocaleString()}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="p-3.5 space-y-3">
                    {recentSearches.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              isDark ? 'text-zinc-400' : 'text-zinc-600'
                            }`}
                          >
                            Recent Searches
                          </span>
                          {clearAllRecentSearches && (
                            <button
                              type="button"
                              onClick={clearAllRecentSearches}
                              className={`text-[10px] font-semibold cursor-pointer ${
                                isDark
                                  ? 'text-zinc-400 hover:text-rose-400'
                                  : 'text-zinc-500 hover:text-rose-600'
                              }`}
                            >
                              Clear All
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {recentSearches.map((term, idx) => (
                            <div
                              key={`header-recent-${term}`}
                              className={`inline-flex items-center border text-xs ${
                                searchHighlightedIndex === idx
                                  ? isDark
                                    ? 'border-[#0055ff] bg-[#0055ff]/15 text-[#4da6ff]'
                                    : 'border-zinc-900 bg-zinc-100 text-zinc-900'
                                  : isDark
                                  ? 'border-zinc-800 bg-zinc-900 text-zinc-200'
                                  : 'border-zinc-200 bg-zinc-50 text-zinc-800'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => executeHeaderSearch(term)}
                                className="px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                              >
                                {term}
                              </button>
                              {clearRecentSearch && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    clearRecentSearch(term);
                                  }}
                                  aria-label={`Remove ${term}`}
                                  className={`px-1.5 py-1 cursor-pointer ${
                                    isDark
                                      ? 'text-zinc-400 hover:text-rose-400'
                                      : 'text-zinc-500 hover:text-rose-600'
                                  }`}
                                >
                                  <X size={11} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <span
                        className={`block text-[10px] font-bold uppercase tracking-wider ${
                          isDark ? 'text-zinc-400' : 'text-zinc-600'
                        }`}
                      >
                        Browse Categories
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {POPULAR_SEARCH_CATEGORIES.map((category) => (
                          <button
                            key={category}
                            type="button"
                            onClick={() => {
                              updateSearchQuery(category);
                              setIsSearchFocused(true);
                              desktopSearchInputRef.current?.focus();
                            }}
                            className={`px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                              isDark
                                ? 'border-zinc-800 text-zinc-300 hover:border-[#0055ff] hover:text-white'
                                : 'border-zinc-200 text-zinc-700 hover:border-zinc-900 hover:text-zinc-950'
                            }`}
                          >
                            {category}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => executeHeaderSearch(effectiveSearchQuery)}
                  className={`w-full text-left px-3.5 py-2.5 border-t text-[11px] font-medium transition-colors cursor-pointer flex items-center justify-between ${
                    isDark
                      ? 'border-zinc-800/80 text-[#4da6ff] hover:bg-zinc-900/70'
                      : 'border-zinc-200 text-zinc-900 hover:bg-zinc-50'
                  }`}
                >
                  <span>
                    {effectiveSearchQuery.trim() && liveSearchMatches.length > dropdownSearchMatches.length
                      ? `View all ${liveSearchMatches.length} results in Search Drawer`
                      : 'Open full Search Drawer'}
                  </span>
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
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors cursor-pointer ${
              isDark ? 'text-zinc-200 hover:text-white' : 'text-zinc-700 hover:text-zinc-950'
            }`}
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>

          {/* Exchanged Utility Icon Button: Quick Order Tracking */}
          <button
            ref={trackToggleBtnRef}
            type="button"
            onClick={() => {
              const isDesktop =
                typeof window !== 'undefined' && window.innerWidth >= 1024;
              setIsSearchFocused(false);
              setIsMobileMenuOpen(false);

              if (isDesktop) {
                setIsDesktopTrackOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    setTimeout(() => desktopTrackInputRef.current?.focus(), 40);
                  }
                  return next;
                });
              } else {
                setIsMobileTrackOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    setTimeout(() => mobileTrackInputRef.current?.focus(), 50);
                  }
                  return next;
                });
              }
            }}
            data-testid="header-track-order-toggle"
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors cursor-pointer ${
              isDesktopTrackOpen || isMobileTrackOpen || currentView === ViewState.TRACK_ORDER
                ? isDark
                  ? 'text-[#4da6ff]'
                  : 'text-zinc-950'
                : isDark
                ? 'text-zinc-200 hover:text-white'
                : 'text-zinc-700 hover:text-zinc-950'
            }`}
            aria-label="Track Order"
            aria-expanded={isDesktopTrackOpen || isMobileTrackOpen}
            title="Track Order"
          >
            <MapPin size={18} />
          </button>

          {/* Wishlist (Tablet/Desktop) */}
          <button
            type="button"
            onClick={() => setView(ViewState.WISHLIST)}
            className={`hidden sm:flex min-w-[44px] min-h-[44px] items-center justify-center transition-colors cursor-pointer ${
              currentView === ViewState.WISHLIST
                ? isDark
                  ? 'text-[#4da6ff]'
                  : 'text-zinc-950'
                : isDark
                ? 'text-zinc-200 hover:text-white'
                : 'text-zinc-700 hover:text-zinc-950'
            }`}
            aria-label="Wishlist"
            title="Wishlist"
          >
            <Heart size={18} />
          </button>

          {/* Mobile & Tablet Search Drawer Trigger (< lg) */}
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setIsMobileTrackOpen(false);
              toggleSearch();
            }}
            aria-label="Search catalog"
            className={`lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors cursor-pointer ${
              isDark ? 'text-zinc-200 hover:text-white' : 'text-zinc-700 hover:text-zinc-950'
            }`}
            title="Search catalog"
          >
            <Search size={18} />
          </button>

          {/* Cart Button: Icon + Count Badge on mobile/tablet, plus Total on xl+ */}
          <button
            type="button"
            onClick={toggleCart}
            aria-label={`Shopping bag, ${cartCount} items`}
            className={`relative min-w-[44px] min-h-[44px] px-1.5 sm:px-2 mr-0.5 flex items-center justify-center gap-2 hover:opacity-80 transition-transform duration-200 cursor-pointer ${
              isDark ? 'text-white' : 'text-zinc-900'
            } ${cartBounce ? 'scale-110' : 'scale-100'}`}
          >
            <span className="hidden xl:inline text-xs font-mono font-semibold tabular-nums whitespace-nowrap">
              ৳{cartTotal.toLocaleString()}
            </span>
            <div className="relative">
              <ShoppingBag size={19} />
              <span
                className={`absolute -top-2 -right-2 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center tabular-nums ${
                  isDark ? 'bg-[#0055ff]' : 'bg-zinc-900'
                }`}
              >
                {cartCount}
              </span>
            </div>
          </button>

          {/* Account / Log In */}
          {customerInfo?.email ? (
            <div className="relative group/account hidden sm:block">
              <button
                type="button"
                className={`min-h-[44px] pl-1.5 pr-2 flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isDark ? 'text-zinc-200 hover:text-white' : 'text-zinc-800 hover:text-black'
                }`}
                title="Account"
              >
                <User size={16} />
                <span className="max-w-[80px] truncate">{customerInfo.name.split(' ')[0]}</span>
              </button>
              <div
                className={`absolute top-full right-0 w-52 border shadow-xl opacity-0 invisible group-hover/account:opacity-100 group-hover/account:visible group-focus-within/account:opacity-100 group-focus-within/account:visible transition-all z-50 ${
                  isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-white border-zinc-200'
                }`}
              >
                <div className={`p-3.5 border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                  <div className={`text-xs font-semibold truncate ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                    {customerInfo.name}
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate">{customerInfo.email}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setView?.(ViewState.CUSTOMER_PROFILE)}
                  className={`w-full min-h-[44px] text-left px-3.5 py-2.5 text-xs font-medium transition-colors border-b cursor-pointer ${
                    isDark
                      ? 'text-zinc-200 hover:bg-zinc-900 border-zinc-800'
                      : 'text-zinc-800 hover:bg-zinc-100 border-zinc-200'
                  }`}
                >
                  My Orders &amp; Profile
                </button>
                <button
                  type="button"
                  onClick={onLogoutCustomer}
                  className={`w-full min-h-[44px] text-left px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    isDark
                      ? 'text-rose-400 hover:bg-zinc-900'
                      : 'text-rose-600 hover:bg-zinc-100'
                  }`}
                >
                  Log Out
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setView(ViewState.CUSTOMER_LOGIN)}
              className={`hidden sm:inline-flex min-h-[44px] items-center px-2 text-xs font-semibold tracking-wide uppercase whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                currentView === ViewState.CUSTOMER_LOGIN
                  ? isDark
                    ? 'text-[#4da6ff]'
                    : 'text-zinc-950'
                  : isDark
                  ? 'text-zinc-300 hover:text-white'
                  : 'text-zinc-700 hover:text-zinc-950'
              }`}
            >
              Log In
            </button>
          )}

          {/* Desktop Quick Order Track Popover (opened via exchanged MapPin icon button) */}
          {isDesktopTrackOpen && (
            <div
              ref={trackPopoverRef}
              role="dialog"
              aria-label="Quick track order"
              data-testid="desktop-quick-track-popover"
              className={`hidden lg:block absolute right-0 top-full mt-2 w-96 max-w-[calc(100vw-2rem)] border shadow-2xl z-50 ${
                isDark ? 'bg-zinc-950 border-zinc-800 text-white' : 'bg-white border-zinc-200 text-zinc-900'
              }`}
            >
              <div
                className={`px-3.5 py-2.5 border-b flex items-center justify-between gap-2 ${
                  isDark ? 'border-zinc-800' : 'border-zinc-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <MapPin size={14} className={isDark ? 'text-[#4da6ff]' : 'text-zinc-900'} />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Quick Order Track
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDesktopTrackOpen(false)}
                  aria-label="Close"
                  className={`w-9 h-9 flex items-center justify-center border transition-colors cursor-pointer ${
                    isDark
                      ? 'border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-900'
                      : 'border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100'
                  }`}
                >
                  <X size={15} />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (
                    activeEmail &&
                    highlightedIndex >= 0 &&
                    filteredRecentOrders[highlightedIndex]
                  ) {
                    submitTrackOrder(filteredRecentOrders[highlightedIndex].id, 'desktop');
                    return;
                  }
                  handleTrackFormSubmit(e, 'desktop');
                }}
                className="p-3.5 space-y-2.5"
              >
                <div
                  className={`flex items-center h-10 border transition-colors ${
                    isDark
                      ? 'bg-zinc-900 border-zinc-800 focus-within:border-[#0055ff]'
                      : 'bg-zinc-50 border-zinc-300 focus-within:border-zinc-900'
                  }`}
                >
                  <label htmlFor="desktop-quick-track-input" className="sr-only">
                    Quick track order by ID
                  </label>
                  <input
                    id="desktop-quick-track-input"
                    ref={desktopTrackInputRef}
                    type="text"
                    value={trackOrderInput}
                    onChange={(e) => setTrackOrderInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (!activeEmail || filteredRecentOrders.length === 0) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setHighlightedIndex((prev) => (prev + 1) % filteredRecentOrders.length);
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setHighlightedIndex((prev) =>
                          prev <= 0 ? filteredRecentOrders.length - 1 : prev - 1
                        );
                      }
                    }}
                    placeholder={activeEmail ? 'Enter Order ID or filter recent...' : 'Enter Order ID (e.g. STX-1001)'}
                    aria-label="Quick track order by ID"
                    data-testid="header-track-order-input"
                    className={`w-full min-w-0 bg-transparent px-3 text-xs font-mono outline-none tabular-nums ${
                      isDark ? 'text-white placeholder-zinc-500' : 'text-zinc-900 placeholder-zinc-500'
                    }`}
                  />
                  {trackOrderInput && (
                    <button
                      type="button"
                      onClick={() => {
                        setTrackOrderInput('');
                        desktopTrackInputRef.current?.focus();
                      }}
                      aria-label="Clear order ID"
                      className={`p-1.5 transition-colors shrink-0 cursor-pointer ${
                        isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-zinc-900'
                      }`}
                    >
                      <X size={13} />
                    </button>
                  )}
                  <button
                    type="submit"
                    className={`h-full px-3.5 text-white text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-700'
                    }`}
                  >
                    Track
                  </button>
                </div>
              </form>

              {activeEmail && (
                <div className={`border-t ${isDark ? 'border-zinc-800/80' : 'border-zinc-200'}`}>
                  <div
                    className={`px-3.5 py-2 flex items-center justify-between text-[11px] ${
                      isDark ? 'text-zinc-400' : 'text-zinc-600'
                    }`}
                  >
                    <span className={`font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                      Recent Orders
                    </span>
                    <span className="font-mono text-[10px] tabular-nums">
                      {isSyncingRecent && allCustomerRecentOrders.length === 0
                        ? 'Syncing...'
                        : `${filteredRecentOrders.length} shown`}
                    </span>
                  </div>
                  {isSyncingRecent && allCustomerRecentOrders.length === 0 ? (
                    <div className={`px-3.5 py-3 text-xs font-mono ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      Loading your recent orders...
                    </div>
                  ) : filteredRecentOrders.length === 0 ? (
                    <div className={`px-3.5 py-3 text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      {trackOrderInput.trim()
                        ? `No recent orders matching "${trackOrderInput.trim()}". Press Track to look up that ID.`
                        : 'No recent orders yet.'}
                    </div>
                  ) : (
                    <div
                      className={`divide-y max-h-60 overflow-y-auto ${
                        isDark ? 'divide-zinc-900' : 'divide-zinc-100'
                      }`}
                    >
                      {filteredRecentOrders.map((order, idx) => {
                        const isHighlighted = idx === highlightedIndex;
                        return (
                          <button
                            key={order.id}
                            type="button"
                            onMouseEnter={() => setHighlightedIndex(idx)}
                            onClick={() => submitTrackOrder(order.id, 'desktop')}
                            className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isHighlighted
                                ? isDark
                                  ? 'bg-[#0055ff]/15'
                                  : 'bg-zinc-100'
                                : isDark
                                ? 'hover:bg-[#0055ff]/10'
                                : 'hover:bg-zinc-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-mono font-semibold tabular-nums truncate">
                                #{order.id}
                              </div>
                              <div className={`text-[11px] font-mono tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                {order.status} · {order.date} · ৳{Number(order.total || 0).toLocaleString()}
                              </div>
                            </div>
                            <ArrowRight size={13} className="text-zinc-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsDesktopTrackOpen(false);
                  setView(ViewState.TRACK_ORDER);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`w-full text-left px-3.5 py-2.5 border-t text-[11px] font-medium transition-colors cursor-pointer flex items-center justify-between ${
                  isDark
                    ? 'border-zinc-800/80 text-[#4da6ff] hover:bg-zinc-900/70'
                    : 'border-zinc-200 text-zinc-900 hover:bg-zinc-50'
                }`}
              >
                <span>Open full tracking view</span>
                <ArrowRight size={12} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Horizontally Scrollable Category Bar (< 1024px) */}
      <div
        aria-label="Mobile category navigation"
        className={`lg:hidden border-t ${isDark ? 'border-zinc-800/80' : 'border-zinc-200/80'}`}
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
                className={`h-full inline-flex items-center text-xs tracking-wide whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? isDark
                      ? 'border-[#0055ff] text-white font-semibold'
                      : 'border-zinc-900 text-zinc-900 font-semibold'
                    : isDark
                    ? 'border-transparent text-zinc-400 hover:text-white font-medium'
                    : 'border-transparent text-zinc-600 hover:text-zinc-900 font-medium'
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
            className={`h-full inline-flex items-center text-xs tracking-wide whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
              currentView === ViewState.SUPPORT
                ? isDark
                  ? 'border-[#0055ff] text-white font-semibold'
                  : 'border-zinc-900 text-zinc-900 font-semibold'
                : isDark
                ? 'border-transparent text-zinc-400 hover:text-white font-medium'
                : 'border-transparent text-zinc-600 hover:text-zinc-900 font-medium'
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
            className={`lg:hidden fixed inset-x-0 bottom-0 bg-black/55 backdrop-blur-xs z-40 ${
              isBannerEnabled && currentView === ViewState.STORE
                ? 'top-[140px] sm:top-[156px]'
                : 'top-[108px] sm:top-[124px]'
            }`}
            onClick={() => setIsMobileMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mobile menu"
            className={`lg:hidden relative z-50 border-t px-4 sm:px-5 py-4 space-y-4 shadow-2xl max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain pb-safe ${
              isDark
                ? 'border-zinc-800 bg-zinc-950 text-white'
                : 'border-zinc-200 bg-white text-zinc-900'
            }`}
          >
            <div className={`flex items-center justify-between pb-2.5 border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
              <span className={`text-xs font-bold uppercase tracking-widest ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Navigation
              </span>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close"
                className={`min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer ${
                  isDark
                    ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:text-white'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:text-zinc-950'
                }`}
              >
                <X size={18} />
              </button>
            </div>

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
                        ? isDark
                          ? 'bg-[#0055ff] border-[#0055ff] text-white'
                          : 'bg-zinc-900 border-zinc-900 text-white'
                        : isDark
                        ? 'border-zinc-800 text-zinc-200 hover:border-white'
                        : 'border-zinc-200 text-zinc-800 hover:border-zinc-900'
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
                className={`min-h-[46px] px-3.5 text-left text-xs font-semibold border cursor-pointer ${
                  isDark
                    ? 'border-zinc-800 text-zinc-200 hover:border-white'
                    : 'border-zinc-200 text-zinc-800 hover:border-zinc-900'
                }`}
              >
                Support &amp; Sizing
              </button>
            </div>

            <div className={`flex flex-wrap items-center gap-2.5 pt-3 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
              <button
                type="button"
                onClick={() => {
                  setView(ViewState.WISHLIST);
                  setIsMobileMenuOpen(false);
                }}
                className={`min-h-[46px] flex-1 px-3 border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                  isDark ? 'border-zinc-800 text-zinc-200 hover:border-white' : 'border-zinc-200 text-zinc-800 hover:border-zinc-900'
                }`}
              >
                <Heart size={15} /> Wishlist
              </button>
              <button
                type="button"
                onClick={() => {
                  setView(customerInfo?.email ? ViewState.CUSTOMER_PROFILE : ViewState.CUSTOMER_LOGIN);
                  setIsMobileMenuOpen(false);
                }}
                className={`min-h-[46px] flex-1 px-3 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                  isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
                }`}
              >
                <User size={15} /> {customerInfo?.email ? 'My Profile' : 'Log In'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Mobile & Tablet Slim Quick-Track Tray */}
      {isMobileTrackOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick track order"
          className={`lg:hidden relative z-50 border-t px-4 py-3.5 space-y-3 shadow-lg max-h-[calc(100dvh-7.5rem)] overflow-y-auto overscroll-contain pb-safe ${
            isDark
              ? 'border-zinc-800 bg-black/95 text-white'
              : 'border-zinc-200 bg-white text-zinc-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-bold uppercase tracking-wider ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}>
              Quick Order Track
            </span>
            <button
              type="button"
              onClick={() => setIsMobileTrackOpen(false)}
              aria-label="Close"
              className={`min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer ${
                isDark
                  ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:text-white'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:text-zinc-950'
              }`}
            >
              <X size={18} />
            </button>
          </div>
          <form onSubmit={(e) => handleTrackFormSubmit(e, 'mobile')} className="flex items-center gap-2">
            <label htmlFor="mobile-quick-track-input" className="sr-only">
              Enter Order ID to track
            </label>
            <input
              id="mobile-quick-track-input"
              ref={mobileTrackInputRef}
              type="text"
              value={trackOrderInput}
              onChange={(e) => setTrackOrderInput(e.target.value)}
              placeholder={activeEmail ? 'Track ID or search recent...' : 'Enter Order ID to track...'}
              aria-label="Enter Order ID to track"
              className={`flex-1 min-w-0 min-h-[44px] px-3 border text-base sm:text-xs font-mono outline-none ${
                isDark
                  ? 'bg-zinc-950 border-zinc-800 focus:border-[#0055ff] text-white placeholder-zinc-500'
                  : 'bg-zinc-50 border-zinc-300 focus:border-zinc-900 text-zinc-900 placeholder-zinc-500'
              }`}
            />
            <button
              type="submit"
              className={`min-h-[44px] px-4 text-white text-xs font-semibold uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
              }`}
            >
              Track
            </button>
          </form>

          {activeEmail && (
            <div
              className={`border divide-y max-h-52 overflow-y-auto ${
                isDark ? 'border-zinc-800 bg-zinc-950 divide-zinc-900' : 'border-zinc-200 bg-white divide-zinc-100'
              }`}
            >
              <div
                className={`px-3 py-2 flex items-center justify-between text-[11px] ${
                  isDark ? 'text-zinc-400' : 'text-zinc-600'
                }`}
              >
                <span className={`font-semibold ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                  Recent Orders
                </span>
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
                    className={`w-full min-h-[44px] text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isDark ? 'hover:bg-[#0055ff]/10' : 'hover:bg-zinc-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className={`text-xs font-mono font-semibold tabular-nums ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                        #{order.id}
                      </span>
                      <span className={`text-[11px] ml-2 font-mono tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        {order.status} · {order.date}
                      </span>
                    </div>
                    <ArrowRight size={12} className="text-zinc-400 shrink-0" />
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
