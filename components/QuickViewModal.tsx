
import React, { lazy, Suspense, useEffect, useState } from 'react';
import { X, ShoppingBag, Star, ArrowRightLeft, Heart, Ruler, Share2, Bell, Box, Image as ImageIcon } from 'lucide-react';
import { Product } from '../types';
import { getSizeStock } from '../services/restockAlertService';
import { useTheme } from '../hooks/useTheme';

const QuickView3DPreview = lazy(() => import('../src/components/QuickView3DPreview'));

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
  selectedSize: string;
  setSelectedSize: (s: string) => void;
  selectedColor: string;
  setSelectedColor: (c: string) => void;
  selectedQuantity: number;
  setSelectedQuantity: (q: number) => void;
  addToCart: (p: Product, size: string, color?: string, qty?: number, bypass?: boolean, direct?: boolean) => void;
  toggleWishlist: (p: Product) => void;
  wishlist: Product[];
  toggleCompare: (p: Product) => void;
  compareList: Product[];
  setIsSizeGuideOpen: (open: boolean) => void;
  shareOnSocial: (platform: any) => void;
  getColorHex: (name: string) => string;
  getProductRatingDetails: (id: string) => { average: number, count: number, hasRealReviews: boolean };
  onRequestRestockAlert?: (product: Product, size?: string, color?: string) => void;
}

export const QuickViewModal: React.FC<QuickViewModalProps> = ({
  product,
  onClose,
  selectedSize,
  setSelectedSize,
  selectedColor,
  setSelectedColor,
  selectedQuantity,
  setSelectedQuantity,
  addToCart,
  toggleWishlist,
  wishlist,
  toggleCompare,
  compareList,
  setIsSizeGuideOpen,
  shareOnSocial,
  getColorHex,
  getProductRatingDetails,
  onRequestRestockAlert
}) => {
  const { isDark } = useTheme();
  const [mediaTab, setMediaTab] = useState<'photos' | '3d'>('photos');

  useEffect(() => {
    setMediaTab('photos');
  }, [product?.id]);

  if (!product) return null;

  const activeSizeStock = selectedSize
    ? getSizeStock(product, selectedSize, selectedColor)
    : product.stock;
  const isOutOfStock = product.stock <= 0 || (Boolean(selectedSize) && activeSizeStock <= 0);

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-black/50 dark:bg-black/80 backdrop-blur-md" onClick={onClose}></div>
      <div
        className={`relative w-full max-w-4xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 max-h-[92dvh] overflow-y-auto ${
          isDark ? 'bg-[#0a0a0a] text-white border-zinc-800' : 'bg-white text-zinc-900 border-zinc-200'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className={`absolute top-3 right-3 sm:top-4 sm:right-4 z-10 w-11 h-11 flex items-center justify-center rounded-full border cursor-pointer ${
            isDark
              ? 'text-zinc-300 hover:text-white bg-black/80 border-zinc-800'
              : 'text-zinc-600 hover:text-zinc-900 bg-white/95 border-zinc-200'
          }`}
        >
          <X size={18} />
        </button>
        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className={`space-y-3 p-4 sm:p-6 ${isDark ? 'bg-zinc-950' : 'bg-[#F7F7F7]'}`}>
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Quick view media mode"
                className={`inline-flex items-center p-1 border ${
                  isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaTab === 'photos'}
                  onClick={() => setMediaTab('photos')}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    mediaTab === 'photos'
                      ? isDark
                        ? 'bg-white text-black'
                        : 'bg-zinc-900 text-white'
                      : isDark
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <ImageIcon size={13} />
                  <span>Photos</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaTab === '3d'}
                  onClick={() => setMediaTab('3d')}
                  className={`min-h-[34px] px-3 py-1 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    mediaTab === '3d'
                      ? isDark
                        ? 'bg-[#0055ff] text-white'
                        : 'bg-zinc-900 text-white'
                      : isDark
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <Box size={13} />
                  <span>3D Preview</span>
                </button>
              </div>
            </div>

            {mediaTab === '3d' ? (
              <Suspense
                fallback={
                  <div className="w-full h-[290px] sm:h-[380px] flex items-center justify-center text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Loading 3D Preview...
                  </div>
                }
              >
                <QuickView3DPreview
                  product={product}
                  isDark={isDark}
                  activeColor={selectedColor || product.colors?.[0]}
                />
              </Suspense>
            ) : (
              <>
                <div className="aspect-[3/4] bg-[#F7F7F7] dark:bg-zinc-900 overflow-hidden">
                  <img loading="lazy" src={product.images[0]} className="w-full h-full object-cover" alt={product.name} referrerPolicy="no-referrer" />
                </div>
                {product.images.length > 1 && (
                  <div className="grid grid-cols-4 gap-2">
                    {product.images.slice(1, 5).map((img, i) => (
                      <div key={i} className="aspect-square bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                        <img loading="lazy" src={img} className="w-full h-full object-cover" alt="" referrerPolicy="no-referrer" />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="p-6 sm:p-8 space-y-6 flex flex-col justify-center">
            <div className="space-y-2">
              <span className="text-xs text-zinc-500 dark:text-zinc-400 uppercase tracking-widest font-semibold">{product.category}</span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-zinc-900 dark:text-white">{product.name}</h2>
              {(() => {
                const ratingDetails = getProductRatingDetails(product.id);
                return (
                  <div className="flex items-center gap-2" title={`${ratingDetails.average.toFixed(1)} out of 5 stars`}>
                    <div className="flex items-center text-amber-500">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          size={13}
                          className={`${star <= Math.round(ratingDetails.average) ? 'fill-amber-500 text-amber-500' : 'text-zinc-300 dark:text-zinc-700 fill-none'}`}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                      {ratingDetails.average.toFixed(1)} ({ratingDetails.count} reviews)
                    </span>
                  </div>
                );
              })()}
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-bold tabular-nums text-zinc-900 dark:text-white">৳{product.price.toLocaleString()}</span>
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="text-base text-zinc-400 line-through tabular-nums">৳{product.originalPrice.toLocaleString()}</span>
              )}
            </div>

            <div className="space-y-5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
              <div className="space-y-2.5">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Select Size</label>
                  <button
                    type="button"
                    onClick={() => setIsSizeGuideOpen(true)}
                    className="text-xs font-semibold text-zinc-700 dark:text-[#4da6ff] flex items-center gap-1.5 hover:underline cursor-pointer"
                  >
                    <Ruler size={13} /> Size Guide
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map(size => {
                    const sizeQty = getSizeStock(product, size, selectedColor);
                    const isSizeOut = sizeQty <= 0;
                    return (
                      <button
                        type="button"
                        key={size}
                        onClick={() => setSelectedSize(size)}
                        className={`min-w-[44px] h-11 px-3 text-xs font-semibold border transition-all cursor-pointer ${
                          selectedSize === size
                            ? 'bg-[#111111] dark:bg-white text-white dark:text-black border-[#111111] dark:border-white'
                            : isSizeOut
                              ? 'border-zinc-200 dark:border-zinc-800 text-zinc-400 line-through hover:border-rose-500/60'
                              : 'border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-zinc-900 dark:hover:border-zinc-400'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              {product.colors.length > 0 && (
                <div className="space-y-2.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Color: <span className="text-zinc-900 dark:text-white normal-case">{selectedColor || product.colors[0]}</span>
                  </label>
                  <div className="flex flex-wrap gap-3">
                    {product.colors.map(color => (
                      <button
                        type="button"
                        key={color}
                        onClick={() => setSelectedColor(color)}
                        className={`w-9 h-9 rounded-full border-2 transition-all flex items-center justify-center cursor-pointer ${
                          selectedColor === color
                            ? 'border-zinc-900 dark:border-[#0055ff] scale-110'
                            : 'border-zinc-300 dark:border-zinc-700 hover:scale-105'
                        }`}
                        style={{ backgroundColor: getColorHex(color) }}
                        title={color}
                      >
                        {selectedColor === color && <div className={`w-2 h-2 rounded-full ${color.toLowerCase().includes('white') ? 'bg-black' : 'bg-white'}`}></div>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Quantity</label>
                <div className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-900 w-fit p-1 border border-zinc-300 dark:border-zinc-800">
                  <button type="button" onClick={() => setSelectedQuantity(Math.max(1, selectedQuantity - 1))} aria-label="Decrease quantity" className="w-11 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer">-</button>
                  <span className="w-8 text-center font-semibold text-sm tabular-nums">{selectedQuantity}</span>
                  <button type="button" onClick={() => setSelectedQuantity(selectedQuantity + 1)} aria-label="Increase quantity" className="w-11 h-11 flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white cursor-pointer">+</button>
                </div>
              </div>
            </div>

            <div className="pt-2 space-y-3">
              <button
                type="button"
                onClick={() => {
                  const chosenSize = selectedSize || product.sizes[0] || 'M';
                  if (!selectedSize) setSelectedSize(chosenSize);
                  addToCart(product, chosenSize, selectedColor || product.colors[0], selectedQuantity);
                  onClose();
                }}
                disabled={isOutOfStock}
                className={`w-full min-h-[46px] text-white py-3.5 font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer motion-reduce:transform-none ${
                  isDark
                    ? 'bg-[#0055ff] hover:bg-[#0044cc] shadow-[0_3px_0_0_#002d8a] hover:-translate-y-[0.5px] active:translate-y-[2px] active:shadow-[0_1px_0_0_#002d8a]'
                    : 'bg-[#111111] hover:bg-zinc-800 shadow-[0_3px_0_0_#000000] hover:-translate-y-[0.5px] active:translate-y-[2px] active:shadow-[0_1px_0_0_#000000]'
                }`}
              >
                <ShoppingBag size={15} />
                {isOutOfStock ? 'Out of Stock' : 'Add to Bag'}
              </button>

              {isOutOfStock && onRequestRestockAlert && (
                <button
                  type="button"
                  onClick={() => onRequestRestockAlert(product, selectedSize || undefined, selectedColor || undefined)}
                  className="w-full min-h-[44px] py-3 px-4 border border-zinc-900 dark:border-[#4da6ff]/50 bg-[#FAEDEB] dark:bg-[#0055ff]/15 hover:bg-zinc-900 hover:text-white dark:hover:bg-[#0055ff] text-zinc-900 dark:text-[#4da6ff] text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Bell size={14} />
                  <span>Notify Me When Back in Stock</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => toggleWishlist(product)}
                  className={`min-h-[44px] py-2.5 px-4 border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    wishlist.some(p => p.id === product.id)
                      ? 'bg-rose-500/10 border-rose-500 text-rose-600 dark:text-rose-400'
                      : 'border-zinc-300 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <Heart size={14} className={wishlist.some(p => p.id === product.id) ? "fill-current" : ""} />
                  Wishlist
                </button>
                <button
                  type="button"
                  onClick={() => toggleCompare(product)}
                  className={`min-h-[44px] py-2.5 px-4 border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    compareList.find(p => p.id === product.id)
                      ? 'bg-zinc-900/10 dark:bg-[#0055ff]/10 border-zinc-900 dark:border-[#0055ff] text-zinc-900 dark:text-[#4da6ff]'
                      : 'border-zinc-300 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <ArrowRightLeft size={14} />
                  Compare
                </button>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-3 text-zinc-500 dark:text-zinc-400 text-xs">
              <span className="font-semibold">Share:</span>
              <button type="button" onClick={() => shareOnSocial('facebook')} className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer" aria-label="Share on Facebook">
                <Share2 size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
