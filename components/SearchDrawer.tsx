import React, { useRef, useEffect } from 'react';
import { X, ArrowRightLeft, Heart, Search, Trash2, Clock } from 'lucide-react';
import { Product } from '../types';
import { LazyImage } from './LazyImage';
import { EDITORIAL_ASSETS } from '../src/assets/editorialAssets';
import { useTheme } from '../hooks/useTheme';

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

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isSearchOpen]);

  if (!isSearchOpen) return null;

  // Unified search handler: triggers the exact same search logic whether from manual input or clicking a recent search term
  const handleExecuteSearch = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchQuery(trimmed);
    if (trimmed.length >= 2) {
      addRecentSearch(trimmed);
    }
  };

  const handleClearAll = (e: React.MouseEvent) => {
    e.stopPropagation();
    clearAllRecentSearches();
  };

  const filteredProducts = searchQuery.trim().length > 0
    ? products.filter(p => {
        const q = searchQuery.toLowerCase().trim();
        return (
          p.name.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q) ||
          p.tags?.some(t => t.toLowerCase().includes(q))
        );
      })
    : [];

  return (
    <div className="fixed inset-0 z-[100] flex justify-center items-start pt-14 sm:pt-20" role="dialog" aria-modal="true" aria-label="Search Catalog Drawer">
      <div
        className="absolute inset-0 bg-black/50 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-300"
        onClick={() => setIsSearchOpen(false)}
      ></div>
      <div className={`relative w-full max-w-2xl border flex flex-col p-4 sm:p-6 animate-in slide-in-from-top-4 duration-300 shadow-2xl mx-3 sm:mx-4 max-h-[calc(100dvh-4.5rem)] overflow-y-auto ${isDark ? 'bg-[#0a0a0a] text-white border-zinc-800' : 'bg-white text-zinc-900 border-zinc-200'}`}>
        {/* Search Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleExecuteSearch(searchQuery);
          }}
          className="relative flex items-center"
        >
          <input
            ref={inputRef}
            type="text"
            placeholder="Search T-shirts, hoodies, categories..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleExecuteSearch(searchQuery);
              }
            }}
            className={`w-full min-h-[48px] border pl-4 pr-24 py-3 text-base sm:text-sm font-medium outline-none transition-all ${isDark ? 'bg-zinc-900/80 border-zinc-800 text-white focus:border-[#0055ff] placeholder:text-zinc-500' : 'bg-zinc-50 border-zinc-300 text-zinc-900 focus:border-zinc-900 placeholder:text-zinc-400'}`}
            data-testid="search-catalog-input"
            id="search-catalog-input"
            autoComplete="off"
          />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  inputRef.current?.focus();
                }}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                title="Clear input"
                aria-label="Clear input"
                data-testid="clear-search-input-btn"
              >
                <X size={16} />
              </button>
            )}
            <button
              type="submit"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-[#0055ff] transition-colors cursor-pointer"
              title="Execute search"
              aria-label="Search"
              data-testid="search-submit-btn"
            >
              <Search size={18} />
            </button>
          </div>
        </form>

        {/* Recent Search History Section */}
        {recentSearches && recentSearches.length > 0 && (
          <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800" data-testid="recent-searches-container">
            <div className="flex justify-between items-center mb-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                <Clock size={12} className="text-zinc-400" />
                <span>Recent Searches</span>
              </div>
              <button
                type="button"
                id="clear-all-recent-searches"
                data-testid="clear-all-recent-searches"
                aria-label="Clear All Recent Searches"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 font-semibold transition-colors cursor-pointer py-1 px-2 hover:bg-rose-500/10"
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
                    onClick={() => handleExecuteSearch(term)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleExecuteSearch(term);
                      }
                    }}
                    data-testid={`recent-search-item-${idx}`}
                    aria-label={`Search for ${term}`}
                    className={`group min-h-[40px] flex items-center gap-2 px-3 py-1.5 cursor-pointer transition-all border ${
                      isActive
                        ? (isDark ? 'bg-[#0055ff]/15 border-[#0055ff] text-[#4da6ff]' : 'bg-[#FAEDEB] border-zinc-900 text-zinc-900')
                        : (isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-[#0055ff]' : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:border-zinc-900')
                    }`}
                  >
                    <span className="text-xs font-semibold">
                      {term}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        clearRecentSearch(term);
                      }}
                      className="text-zinc-400 hover:text-rose-500 p-1.5 -mr-1 transition-colors cursor-pointer"
                      title={`Remove ${term}`}
                      aria-label={`Remove ${term}`}
                      data-testid={`remove-recent-search-${idx}`}
                    >
                      <X size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Search Results Section */}
        {searchQuery.trim().length > 0 && (
          <div className="mt-4 max-h-[52dvh] overflow-y-auto no-scrollbar space-y-2 pt-4 border-t border-zinc-200 dark:border-zinc-800">
            {filteredProducts.length > 0 ? (
              filteredProducts.map(product => (
                <div
                  key={product.id}
                  className="flex items-center gap-3 sm:gap-4 cursor-pointer hover:bg-zinc-50 dark:hover:bg-white/5 p-2.5 transition-colors border border-transparent hover:border-zinc-200 dark:hover:border-zinc-800"
                  onClick={() => {
                    handleExecuteSearch(searchQuery);
                    setSelectedProduct(product);
                    setIsSearchOpen(false);
                  }}
                  data-testid={`product-result-${product.id}`}
                >
                  <div className="relative w-14 h-16 shrink-0 bg-[#F7F7F7] dark:bg-zinc-900 overflow-hidden">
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
                    <h4 className={`text-sm font-semibold truncate ${product.stock <= 0 ? 'text-zinc-400' : 'text-zinc-900 dark:text-white'}`}>{product.name}</h4>
                    <div className="flex flex-wrap items-center gap-2 mt-1">
                      <p className="text-xs text-zinc-900 dark:text-[#4da6ff] font-bold tabular-nums">৳{product.price.toLocaleString()}</p>
                      {product.originalPrice && product.originalPrice > product.price && (
                        <p className="text-[11px] text-zinc-400 line-through tabular-nums">৳{product.originalPrice.toLocaleString()}</p>
                      )}
                      {product.stock <= 0 && <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">Out of Stock</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); toggleCompare(product); }}
                    className={`min-w-[44px] min-h-[44px] transition-all flex items-center justify-center border cursor-pointer shrink-0 ${
                      compareList.find(p => p.id === product.id)
                        ? 'bg-[#111111] dark:bg-[#0055ff] border-[#111111] dark:border-[#0055ff] text-white'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                    title="Compare Product"
                    aria-label={`Compare ${product.name}`}
                  >
                    <ArrowRightLeft size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); toggleWishlist(product); }}
                    className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-all border cursor-pointer shrink-0 ${
                      wishlist.some(p => p.id === product.id)
                        ? 'bg-rose-500 text-white border-rose-500'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-500'
                    }`}
                    title={wishlist.some(p => p.id === product.id) ? "Remove from Wishlist" : "Add to Wishlist"}
                    aria-label={wishlist.some(p => p.id === product.id) ? `Remove ${product.name} from Wishlist` : `Add ${product.name} to Wishlist`}
                  >
                    <Heart size={15} className={wishlist.some(p => p.id === product.id) ? "fill-current" : ""} />
                  </button>
                </div>
              ))
            ) : (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-10">No matches found for &ldquo;{searchQuery}&rdquo;.</p>
            )}
          </div>
        )}

        {searchQuery.trim().length === 0 && (!recentSearches || recentSearches.length === 0) && (
          <div className="py-10 text-center text-zinc-500 dark:text-zinc-400 text-xs">
            Type to search products by name, tag, or category
          </div>
        )}
      </div>
    </div>
  );
};
