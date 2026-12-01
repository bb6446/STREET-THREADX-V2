import React from 'react';
import { Heart } from 'lucide-react';
import { Product, ViewState } from '../../types';
import { EditorialProductCard } from '../EditorialProductCard';

interface WishlistViewProps {
  wishlist: Product[];
  setCurrentView: (view: ViewState) => void;
  compareList: Product[];
  toggleCompare: (p: Product) => void;
  toggleWishlist: (p: Product) => void;
  setQuickViewProduct: (p: Product | null) => void;
  setSelectedSize: (s: string) => void;
  addToCart: (p: Product, size: string, color?: string, qty?: number, bypass?: boolean, direct?: boolean) => void;
  getProductRatingDetails: (id: string) => { average: number; count: number; hasRealReviews: boolean };
  onRequestRestockAlert?: (p: Product, size?: string, color?: string) => void;
}

export const WishlistView: React.FC<WishlistViewProps> = ({
  wishlist,
  setCurrentView,
  compareList,
  toggleCompare,
  toggleWishlist,
  setQuickViewProduct,
  setSelectedSize,
  addToCart,
  getProductRatingDetails,
  onRequestRestockAlert,
}) => {
  return (
    <div className="pt-32 md:pt-36 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24 min-h-[80vh]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 mb-10 border-b border-zinc-200 dark:border-zinc-800">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">Saved Collection</p>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-zinc-900 dark:text-white mt-1">My Wishlist</h1>
        </div>
        <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
          {wishlist.length} {wishlist.length === 1 ? 'item' : 'items'} saved
        </span>
      </div>

      {wishlist.length === 0 ? (
        <div className="text-center py-20 border border-zinc-200 dark:border-zinc-800 bg-[#FAEDEB]/40 dark:bg-zinc-950/60 px-6">
          <div className="w-12 h-12 mx-auto mb-4 flex items-center justify-center border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500">
            <Heart size={20} strokeWidth={1.6} />
          </div>
          <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300 mb-6">Your wishlist is currently empty.</p>
          <button
            type="button"
            onClick={() => setCurrentView(ViewState.STORE)}
            className="px-7 py-3 bg-[#111111] dark:bg-white text-white dark:text-black text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors cursor-pointer"
          >
            Explore Collection
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-7">
          {wishlist.map((product) => (
            <div key={`wishlist-${product.id}`} className="flex flex-col">
              <EditorialProductCard
                product={product}
                compareList={compareList}
                wishlist={wishlist}
                toggleCompare={toggleCompare}
                toggleWishlist={toggleWishlist}
                setQuickViewProduct={setQuickViewProduct}
                setSelectedSize={setSelectedSize}
                addToCart={addToCart}
                getProductRatingDetails={getProductRatingDetails}
                onRequestRestockAlert={onRequestRestockAlert}
              />
              <button
                type="button"
                onClick={() => toggleWishlist(product)}
                className="w-full mt-3 py-2 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
              >
                Remove from Wishlist
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
