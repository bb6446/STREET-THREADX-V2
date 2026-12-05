import React, { useState } from 'react';
import ReactGA from 'react-ga4';
import { ArrowRightLeft, Bell, Eye, Heart, ShoppingBag, Star } from 'lucide-react';
import { Product } from '../types';
import { LazyImage } from './LazyImage';
import { getSizeStock } from '../services/restockAlertService';
import { EDITORIAL_ASSETS } from '../src/assets/editorialAssets';
import { useTheme } from '../hooks/useTheme';

interface EditorialProductCardProps {
  product: Product;
  compareList: Product[];
  wishlist: Product[];
  toggleCompare: (p: Product) => void;
  toggleWishlist: (p: Product) => void;
  setQuickViewProduct: (p: Product | null) => void;
  setSelectedSize: (s: string) => void;
  addToCart: (p: Product, size: string, color?: string, qty?: number, bypass?: boolean, direct?: boolean) => void;
  getProductRatingDetails: (id: string) => { average: number; count: number; hasRealReviews: boolean };
  onRequestRestockAlert?: (p: Product, size?: string, color?: string) => void;
  fallbackImage?: string;
}

const resolveSwatchColor = (colorName: string): string => {
  const name = colorName.toLowerCase();
  if (name.includes('black') || name.includes('onyx')) return '#111111';
  if (name.includes('white') || name.includes('ivory') || name.includes('cream')) return '#f6f5f2';
  if (name.includes('blush') || name.includes('pink') || name.includes('rose') || name.includes('mauve')) return '#d7a9a5';
  if (name.includes('grey') || name.includes('gray') || name.includes('stealth')) return '#71717a';
  if (name.includes('red') || name.includes('crimson')) return '#dc2626';
  if (name.includes('blue') || name.includes('navy')) return '#1d4ed8';
  if (name.includes('green') || name.includes('olive') || name.includes('forest')) return '#15803d';
  if (name.includes('yellow') || name.includes('amber')) return '#eab308';
  return '#52525b';
};

export const EditorialProductCard: React.FC<EditorialProductCardProps> = ({
  product,
  compareList,
  wishlist,
  toggleCompare,
  toggleWishlist,
  setQuickViewProduct,
  setSelectedSize,
  addToCart,
  getProductRatingDetails,
  onRequestRestockAlert,
  fallbackImage = EDITORIAL_ASSETS.heroModel
}) => {
  const availableColors = product.colors && product.colors.length > 0 ? product.colors : ['Black'];
  const availableSizes = product.sizes && product.sizes.length > 0 ? product.sizes : ['S', 'M', 'L', 'XL'];

  const { isDark } = useTheme();
  const [activeColor, setActiveColor] = useState<string>(availableColors[0]);
  const [activeSize, setActiveSize] = useState<string>(availableSizes[0]);
  const [imageIndex, setImageIndex] = useState<number>(0);

  const isWishlisted = wishlist.some((p) => p.id === product.id);
  const isCompared = compareList.some((p) => p.id === product.id);
  const ratingDetails = getProductRatingDetails(product.id);

  const discountPercent =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  const selectedVariantStock = getSizeStock(product, activeSize, activeColor);
  const isSoldOut = product.stock <= 0 || selectedVariantStock <= 0;

  const openQuickView = () => {
    setSelectedSize(activeSize);
    setQuickViewProduct(product);
    try {
      ReactGA.event({
        category: 'Ecommerce',
        action: 'view_item',
        label: product.name,
        value: product.price
      });
    } catch {
      // Ignore analytics error in headless mode
    }
  };

  const handleDirectAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSoldOut) {
      onRequestRestockAlert?.(product, activeSize, activeColor);
      return;
    }
    addToCart(product, activeSize, activeColor, 1, false, true);
  };

  return (
    <article
      className={`group flex flex-col transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transform-none motion-reduce:transition-none ${
        isDark ? 'bg-zinc-950' : 'bg-white'
      }`}
    >
      {/* Portrait Product Image Frame */}
      <div
        onClick={openQuickView}
        className={`relative w-full aspect-[3/4] overflow-hidden border cursor-pointer ${
          isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-[#f5f5f5] border-zinc-200/80'
        }`}
      >
        <LazyImage
          src={product.images?.[imageIndex] || product.images?.[0] || fallbackImage}
          fallbackSrc={fallbackImage}
          alt={product.name}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover transition-transform duration-500 motion-reduce:transition-none group-hover:scale-[1.04] motion-reduce:group-hover:scale-100 ${
            product.stock <= 0 ? 'opacity-60 grayscale-[40%]' : ''
          }`}
        />
        {product.images && product.images.length > 1 && imageIndex === 0 && (
          <img
            src={product.images[1]}
            alt=""
            aria-hidden="true"
            loading="lazy"
            referrerPolicy="no-referrer"
            className="hidden lg:block absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300 motion-reduce:transition-none pointer-events-none"
          />
        )}

        {/* Top-left subtle corner indicator (-XX%, Sold Out) */}
        <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-10 flex flex-col gap-1">
          {discountPercent > 0 && (
            <span
              className={`px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold tabular-nums text-white ${
                isDark ? 'bg-[#0055ff]' : 'bg-zinc-900'
              }`}
            >
              -{discountPercent}%
            </span>
          )}
          {product.stock <= 0 && (
            <span className="bg-zinc-900/90 text-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
              Sold Out
            </span>
          )}
        </div>

        {/* Top-right floating action controls */}
        <div className="absolute top-2 right-2 sm:top-3 sm:right-3 z-20 flex flex-col gap-1.5 sm:gap-2 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity duration-200">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleWishlist(product);
            }}
            aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            title={isWishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
            className={`w-11 h-11 sm:w-9 sm:h-9 flex items-center justify-center border transition-colors cursor-pointer ${
              isWishlisted
                ? 'bg-rose-600 border-rose-600 text-white'
                : isDark
                ? 'bg-zinc-900/95 border-zinc-700 text-zinc-200 hover:border-white'
                : 'bg-white/95 border-zinc-200 text-zinc-700 hover:border-zinc-900'
            }`}
          >
            <Heart size={15} className={isWishlisted ? 'fill-current' : ''} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleCompare(product);
            }}
            aria-label={`Compare ${product.name}`}
            title="Compare Product"
            className={`hidden sm:flex w-9 h-9 items-center justify-center border transition-colors cursor-pointer ${
              isCompared
                ? isDark
                  ? 'bg-[#0055ff] border-[#0055ff] text-white'
                  : 'bg-zinc-900 border-zinc-900 text-white'
                : isDark
                ? 'bg-zinc-900/95 border-zinc-700 text-zinc-200 hover:border-white'
                : 'bg-white/95 border-zinc-200 text-zinc-700 hover:border-zinc-900'
            }`}
          >
            <ArrowRightLeft size={14} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openQuickView();
            }}
            aria-label={`Quick view ${product.name}`}
            title="Quick View"
            className={`hidden sm:flex w-9 h-9 items-center justify-center border transition-colors cursor-pointer ${
              isDark
                ? 'bg-zinc-900/95 border-zinc-700 text-zinc-200 hover:border-white'
                : 'bg-white/95 border-zinc-200 text-zinc-700 hover:border-zinc-900'
            }`}
          >
            <Eye size={14} />
          </button>
        </div>

        {/* Multi-image dot switcher */}
        {product.images && product.images.length > 1 && (
          <div
            className={`absolute bottom-3 left-3 z-20 flex items-center gap-1.5 px-2 py-1 border ${
              isDark
                ? 'bg-zinc-950/90 border-zinc-800'
                : 'bg-white/90 border-zinc-200/80'
            }`}
          >
            {product.images.slice(0, 4).map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`View image ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setImageIndex(idx);
                }}
                className={`h-2 transition-all cursor-pointer ${
                  idx === imageIndex
                    ? isDark
                      ? 'w-4 bg-white'
                      : 'w-4 bg-zinc-900'
                    : isDark
                    ? 'w-2 bg-zinc-600'
                    : 'w-2 bg-zinc-400'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Product Info Block */}
      <div className="pt-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div
            className={`flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider ${
              isDark ? 'text-zinc-400' : 'text-zinc-600'
            }`}
          >
            <span className="truncate">{product.category}</span>
            {ratingDetails.count > 0 && (
              <span
                className={`inline-flex items-center gap-1 font-mono tabular-nums shrink-0 ${
                  isDark ? 'text-zinc-300' : 'text-zinc-700'
                }`}
              >
                <Star size={11} className="fill-amber-400 text-amber-400" />
                {ratingDetails.average.toFixed(1)}
              </span>
            )}
          </div>

          <h4
            onClick={openQuickView}
            className={`text-[15px] font-semibold leading-snug cursor-pointer hover:underline underline-offset-4 line-clamp-1 ${
              isDark ? 'text-white' : 'text-zinc-900'
            }`}
          >
            {product.name}
          </h4>

          <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
            <span className={`text-[15px] font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
              ৳{product.price.toLocaleString()}
            </span>
            {product.originalPrice && product.originalPrice > product.price && (
              <span className={`text-xs line-through ${isDark ? 'text-zinc-500' : 'text-zinc-500'}`}>
                ৳{product.originalPrice.toLocaleString()}
              </span>
            )}
          </div>
        </div>

        {/* Swatches & Size Chips */}
        <div className="space-y-2.5 pt-1">
          {/* Color Swatches */}
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Color options">
            {availableColors.slice(0, 5).map((color) => {
              const selected = activeColor === color;
              const hex = resolveSwatchColor(color);
              return (
                <button
                  key={color}
                  type="button"
                  title={color}
                  aria-label={`Select color ${color}`}
                  aria-pressed={selected}
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveColor(color);
                  }}
                  className="min-w-[44px] min-h-[44px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center cursor-pointer"
                >
                  <span
                    className={`w-6 h-6 sm:w-5 sm:h-5 border transition-transform block ${
                      selected
                        ? isDark
                          ? 'ring-2 ring-offset-2 ring-white ring-offset-zinc-950 border-white scale-105'
                          : 'ring-2 ring-offset-2 ring-zinc-900 ring-offset-white border-zinc-900 scale-105'
                        : isDark
                        ? 'border-zinc-700 hover:scale-105'
                        : 'border-zinc-300 hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                </button>
              );
            })}
          </div>

          {/* Interactive Size Selector Pills */}
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Size options">
            {availableSizes.map((size) => {
              const selected = activeSize === size;
              const sizeStock = getSizeStock(product, size, activeColor);
              const outOfSize = product.stock <= 0 || sizeStock <= 0;
              return (
                <button
                  key={size}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveSize(size);
                  }}
                  aria-label={`Size ${size}${outOfSize ? ' (out of stock)' : ''}`}
                  aria-pressed={selected}
                  className={`min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[34px] px-2 text-xs sm:text-[11px] font-semibold border transition-colors cursor-pointer active:scale-95 motion-reduce:transform-none ${
                    selected
                      ? isDark
                        ? 'bg-white text-black border-white'
                        : 'bg-zinc-900 text-white border-zinc-900'
                      : outOfSize
                      ? isDark
                        ? 'border-zinc-800 text-zinc-600 line-through'
                        : 'border-zinc-200 text-zinc-400 line-through'
                      : isDark
                      ? 'border-zinc-700 text-zinc-200 hover:border-white'
                      : 'border-zinc-300 text-zinc-800 hover:border-zinc-900'
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>

          {/* Primary Action Button */}
          <button
            type="button"
            onClick={handleDirectAdd}
            className={`w-full min-h-[44px] px-3 py-2.5 text-xs font-semibold tracking-wide flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap motion-reduce:transform-none ${
              isSoldOut
                ? isDark
                  ? 'bg-zinc-900 text-zinc-100 border border-zinc-700 hover:bg-zinc-800'
                  : 'bg-zinc-100 text-zinc-900 border border-zinc-300 hover:bg-zinc-200'
                : isDark
                ? 'bg-[#0055ff] text-white hover:bg-[#0044cc] shadow-[0_3px_0_0_#002d8a] hover:-translate-y-[0.5px] active:translate-y-[2px] active:shadow-[0_1px_0_0_#002d8a]'
                : 'bg-zinc-900 text-white hover:bg-zinc-800 shadow-[0_3px_0_0_#000000] hover:-translate-y-[0.5px] active:translate-y-[2px] active:shadow-[0_1px_0_0_#000000]'
            }`}
          >
            {isSoldOut ? (
              <>
                <Bell size={14} />
                <span>Notify Me</span>
              </>
            ) : (
              <>
                <ShoppingBag size={14} />
                <span>Add to Cart</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};
