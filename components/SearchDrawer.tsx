import React, { useRef, useEffect, useState } from 'react';
import { X, ArrowRightLeft, Heart, Search, Trash2, Clock, AlertCircle } from 'lucide-react';
import { Product } from '../types';
import { LazyImage } from './LazyImage';
import { EDITORIAL_ASSETS } from '../src/assets/editorialAssets';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';
import { searchCatalogProducts } from '../utils/productSearch';

interface SearchDrawerProps {
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  addRecentSearch: (q: string) => void;
  recentSearches: string[];
  clearAllRecentSearches: () => void;
  clearRecentSearch: (q: string) => void;
  products: Product[];
  setSelectedProduct: (p: Product) => void;
  compareList: Product[];
  toggleCompare: (p: Product) => void;
  wishlist: Product[];
  toggleWishlist: (p: Product) => void;
}

export const SearchDrawer: React.FC<SearchDrawerProps> = ({
  isSearchOpen,
  setIsSearchOpen,
  searchQuery,
  setSearchQuery,
  addRecentSearch,
  recentSearches,
  clearAllRecentSearches,
  clearRecentSearch,
  products,
  setSelectedProduct,
  compareList,
  toggleCompare,
  wishlist,
  toggleWishlist
}) => {
  const { isDark } = useTheme();
  const inputRef = useRef<HTMLInputElement>(null);
  const [searchError, setSearchError] = useState('');

  useOverlayAccessibility({
    isOpen: isSearchOpen,
    onClose: () => setIsSearchOpen(false),
  });

  useEffect(() => {
    if (isSearchOpen) {
      setSearchError('');
      const timer = window.setTimeout(() => {
        inputRef.current?.focus({ preventScroll: true });
      }, 50);
      return () => window.clearTimeout(timer);
    }
  }, [isSearchOpen]);

  if (!isSearchOpen) return null;

  const handleExecuteSearch = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchError('Enter a product name, tag, or category to search.');
      inputRef.current?.focus();
      return;
    }
    setSearchError('');
    setSearchQuery(trimmed);
    if (trimmed.length >= 2) {
      addRecentSearch(trimmed);
    }
  };

  const handleClearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    clearAllRecentSearches();
  };

  const searchMatches = searchQuery.trim().length > 0
    ? searchCatalogProducts(products, searchQuery)
    : [];

  return (
    <div
      className="fixed inset-0 z-[100] flex justify-center items-start pt-10 sm:pt-16 px-3 sm:px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="search-drawer-title"
    >
      <div
        className={`absolute inset-0 backdrop-blur-sm animate-in fade-in duration-300 ${
          isDark ? 'bg-black/80' : 'bg-black/50'
        }`}
        onClick={() => setIsSearchOpen(false)}
      />
      <div
        className={`relative w-full max-w-2xl border flex flex-col p-4 sm:p-6 pb-safe animate-in slide-in-from-top-4 duration-300 shadow-2xl max-h-[88dvh] overflow-hidden ${
          isDark ? 'bg-[#0a0a0a] text-white border-zinc-800' : 'bg-white text-zinc-900 border-zinc-200'
        }`}
      >
        {/* Header with Visible Close Button */}
        <div
          className={`flex items-center justify-between gap-3 pb-3 mb-3.5 border-b shrink-0 ${
            isDark ? 'border-zinc-800' : 'border-zinc-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Search size={16} className={isDark ? 'text-[#4da6ff] shrink-0' : 'text-zinc-900 shrink-0'} />
            <h2
              id="search-drawer-title"
              className="text-sm font-bold uppercase tracking-wider truncate"
            >
              Search Catalog
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsSearchOpen(false)}
            aria-label="Close"
            title="Close search"
            className={`min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:text-white hover:border-zinc-600'
                : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:text-zinc-950 hover:border-zinc-400'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Search Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleExecuteSearch(searchQuery);
          }}
          className="shrink-0 space-y-2"
          noValidate
        >
          <label htmlFor="search-catalog-input" className="sr-only">
            Search T-shirts, hoodies, categories
          </label>
          <div className="relative flex items-center">
            <input
              ref={inputRef}
              type="text"
              placeholder="Search T-shirts, hoodies, categories..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (searchError) setSearchError('');
              }}
              aria-invalid={Boolean(searchError)}
              aria-describedby={searchError ? 'search-catalog-error' : undefined}
              className={`w-full min-h-[48px] border pl-4 pr-24 py-3 text-base sm:text-sm font-medium outline-none transition-all ${
                searchError
                  ? 'border-rose-500'
                  : isDark
                  ? 'bg-zinc-900/80 border-zinc-800 text-white focus:border-[#0055ff] placeholder:text-zinc-500'
                  : 'bg-zinc-50 border-zinc-300 text-zinc-900 focus:border-zinc-900 placeholder:text-zinc-500'
              }`}
              data-testid="search-catalog-input"
              id="search-catalog-input"
              autoComplete="off"
            />
            <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchError('');
                    inputRef.current?.focus();
                  }}
                  className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors cursor-pointer ${
                    isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-500 hover:text-zinc-900'
                  }`}
                  title="Clear input"
                  aria-label="Clear input"
                  data-testid="clear-search-input-btn"
                >
                  <X size={16} />
                </button>
              )}
              <button
                type="submit"
                className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors cursor-pointer ${
                  isDark ? 'text-zinc-400 hover:text-[#4da6ff]' : 'text-zinc-600 hover:text-zinc-900'
                }`}
                title="Execute search"
                aria-label="Search"
                data-testid="search-submit-btn"
              >
                <Search size={18} />
              </button>
            </div>
          </div>
          {searchError && (
            <p
              id="search-catalog-error"
              role="alert"
              className={`text-xs flex items-center gap-1.5 ${
                isDark ? 'text-rose-400' : 'text-rose-600'
              }`}
            >
              <AlertCircle size={13} className="shrink-0" />
              <span>{searchError}</span>
            </p>
          )}
        </form>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 pt-4">
          {/* Recent Search History Section */}
          {recentSearches && recentSearches.length > 0 && (
            <div
              className={`pt-4 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}
              data-testid="recent-searches-container"
            >
              <div className="flex justify-between items-center mb-3">
                <div
                  className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider ${
                    isDark ? 'text-zinc-400' : 'text-zinc-600'
                  }`}
                >
                  <Clock size={12} className="shrink-0" />
                  <span>Recent Searches</span>
                </div>
                <button
                  type="button"
                  id="clear-all-recent-searches"
                  data-testid="clear-all-recent-searches"
                  aria-label="Clear All Recent Searches"
                  onClick={handleClearAll}
                  className={`inline-flex items-center gap-1 min-h-[44px] text-xs font-semibold transition-colors cursor-pointer px-2.5 hover:bg-rose-500/10 ${
                    isDark ? 'text-zinc-400 hover:text-rose-400' : 'text-zinc-600 hover:text-rose-600'
                  }`}
                >
                  <Trash2 size={12} />
                  <span>Clear All</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term, idx) => {
                  const isActive = searchQuery.toLowerCase().trim() === term.toLowerCase().trim();
                  return (
                    <div
                      key={`recent-search-${idx}`}
                      className={`group min-h-[44px] inline-flex items-center border transition-all ${
                        isActive
                          ? isDark
                            ? 'bg-[#0055ff]/15 border-[#0055ff] text-[#4da6ff]'
                            : 'bg-[#FAEDEB] border-zinc-900 text-zinc-900'
                          : isDark
                          ? 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:border-[#0055ff]'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-800 hover:border-zinc-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleExecuteSearch(term)}
                        data-testid={`recent-search-item-${idx}`}
                        aria-label={`Search for ${term}`}
                        className="min-h-[44px] pl-3 pr-1.5 text-xs font-semibold cursor-pointer text-left"
                      >
                        {term}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          clearRecentSearch(term);
                        }}
                        className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors cursor-pointer ${
                          isDark ? 'text-zinc-400 hover:text-rose-400' : 'text-zinc-500 hover:text-rose-600'
                        }`}
                        title={`Remove ${term}`}
                        aria-label={`Remove ${term}`}
                        data-testid={`remove-recent-search-${idx}`}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search Results Section */}
          {searchQuery.trim().length > 0 && (
            <div
              className={`space-y-2 pt-4 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}
            >
              <div className="flex items-center justify-between text-xs pb-1">
                <span className={`font-semibold uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Search Results
                </span>
                <span className={`font-mono tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  {searchMatches.length} match{searchMatches.length === 1 ? '' : 'es'}
                </span>
              </div>

              {searchMatches.length > 0 ? (
                searchMatches.map(({ product, matchedHint }) => (
                  <div
                    key={product.id}
                    className={`flex items-center gap-3 sm:gap-4 p-2.5 transition-colors border ${
                      isDark
                        ? 'border-transparent hover:bg-white/5 hover:border-zinc-800'
                        : 'border-transparent hover:bg-zinc-50 hover:border-zinc-200'
                    }`}
                    data-testid={`product-result-${product.id}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        handleExecuteSearch(searchQuery);
                        setSelectedProduct(product);
                        setIsSearchOpen(false);
                      }}
                      className="flex-1 min-w-0 flex items-center gap-3 sm:gap-4 text-left cursor-pointer"
                    >
                      <div
                        className={`relative w-14 h-16 shrink-0 overflow-hidden ${
                          isDark ? 'bg-zinc-900' : 'bg-[#F7F7F7]'
                        }`}
                      >
                        <LazyImage
                          src={product.images?.[0]}
                          fallbackSrc={EDITORIAL_ASSETS.baseTee}
                          alt={product.name}
                          rootMargin="100px 0px"
                          className={`w-full h-full object-cover ${product.stock <= 0 ? 'opacity-40' : ''}`}
                        />
                        {product.stock <= 0 && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                            <span className="text-[9px] font-bold text-white uppercase px-1">Sold Out</span>
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4
                          className={`text-sm font-semibold truncate ${
                            product.stock <= 0
                              ? 'text-zinc-400'
                              : isDark
                              ? 'text-white'
                              : 'text-zinc-900'
                          }`}
                        >
                          {product.name}
                        </h4>
                        <div className={`text-[11px] flex flex-wrap items-center gap-x-1.5 mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                          <span>{product.category}</span>
                          {matchedHint && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className={isDark ? 'text-zinc-300' : 'text-zinc-700'}>{matchedHint}</span>
                            </>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <p
                            className={`text-xs font-bold tabular-nums ${
                              isDark ? 'text-[#4da6ff]' : 'text-zinc-900'
                            }`}
                          >
                            ৳{product.price.toLocaleString()}
                          </p>
                          {product.originalPrice && product.originalPrice > product.price && (
                            <p className="text-[11px] text-zinc-400 line-through tabular-nums">
                              ৳{product.originalPrice.toLocaleString()}
                            </p>
                          )}
                          {product.stock <= 0 && (
                            <span className={`text-[10px] font-semibold ${isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                              Out of Stock
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCompare(product);
                      }}
                      className={`min-w-[44px] min-h-[44px] transition-all flex items-center justify-center border cursor-pointer shrink-0 ${
                        compareList.find(p => p.id === product.id)
                          ? isDark
                            ? 'bg-[#0055ff] border-[#0055ff] text-white'
                            : 'bg-[#111111] border-[#111111] text-white'
                          : isDark
                          ? 'border-zinc-800 text-zinc-400 hover:text-white'
                          : 'border-zinc-200 text-zinc-600 hover:text-zinc-900'
                      }`}
                      title="Compare Product"
                      aria-label={`Compare ${product.name}`}
                    >
                      <ArrowRightLeft size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWishlist(product);
                      }}
                      className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-all border cursor-pointer shrink-0 ${
                        wishlist.some(p => p.id === product.id)
                          ? 'bg-rose-500 text-white border-rose-500'
                          : isDark
                          ? 'border-zinc-800 text-zinc-400 hover:text-rose-400'
                          : 'border-zinc-200 text-zinc-600 hover:text-rose-600'
                      }`}
                      title={wishlist.some(p => p.id === product.id) ? 'Remove from Wishlist' : 'Add to Wishlist'}
                      aria-label={
                        wishlist.some(p => p.id === product.id)
                          ? `Remove ${product.name} from Wishlist`
                          : `Add ${product.name} to Wishlist`
                      }
                    >
                      <Heart size={15} className={wishlist.some(p => p.id === product.id) ? 'fill-current' : ''} />
                    </button>
                  </div>
                ))
              ) : (
                <div className="text-center py-10 space-y-2">
                  <p className={`text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    No matches found for &ldquo;{searchQuery}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchError('');
                      inputRef.current?.focus();
                    }}
                    className={`text-xs font-semibold underline cursor-pointer ${
                      isDark ? 'text-[#4da6ff]' : 'text-zinc-900'
                    }`}
                  >
                    Clear search
                  </button>
                </div>
              )}
            </div>
          )}

          {searchQuery.trim().length === 0 && (!recentSearches || recentSearches.length === 0) && (
            <div className={`py-10 text-center text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              Type to search products by name, category, tags, color, SKU, or description
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
