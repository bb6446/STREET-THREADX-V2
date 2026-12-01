
import React, { useState, useRef } from 'react';
import ReactGA from 'react-ga4';
import { ShoppingBag, Maximize2, ArrowRightLeft, Heart, Eye, Bell } from 'lucide-react';
import { Product } from '../types';
import { LazyImage } from './LazyImage';

export const ProductImageSwiper: React.FC<{
  product: Product;
  compareList: Product[];
  wishlist: Product[];
  toggleCompare: (p: Product) => void;
  toggleWishlist: (p: Product) => void;
  setQuickViewProduct: (p: Product) => void;
  setSelectedSize: (size: string) => void;
  addToCart: (p: Product, size: string, color?: string, qty?: number, bypass?: boolean, direct?: boolean) => void;
  onRequestRestockAlert?: (p: Product) => void;
}> = ({ product, compareList, wishlist, toggleCompare, toggleWishlist, setQuickViewProduct, setSelectedSize, addToCart, onRequestRestockAlert }) => {
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    
    const diffX = touchStartX.current - touchEndX;
    const diffY = touchStartY.current - touchEndY;
    
    // Validate horizontal swipe vs vertical scroll
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 40) {
      if (diffX > 0) {
        // Swiped left - show next image
        setActiveImgIdx((prev) => (prev + 1) % product.images.length);
      } else {
        // Swiped right - show previous image
        setActiveImgIdx((prev) => (prev - 1 + product.images.length) % product.images.length);
      }
    }
    
    touchStartX.current = null;
    touchStartY.current = null;
  };

  const hasMultipleImages = product.images && product.images.length > 1;

  return (
    <div 
      className="relative w-full aspect-[1/1] sm:aspect-[4/5] md:aspect-[3/4] object-contain overflow-hidden rounded-xl bg-[#001433] border border-[#0044cc]/40 shadow-[inset_0_0_25px_rgba(0,60,255,0.1)] transition-all duration-500 group-hover:border-[#0066ff] cursor-pointer"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onClick={() => {
        setSelectedSize('');
        setQuickViewProduct(product);
        ReactGA.event({
          category: "Ecommerce",
          action: "view_item",
          label: product.name,
          value: product.price
        });
      }}
    >
      <LazyImage
        src={product.images?.[activeImgIdx]}
        fallbackSrc="https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&q=80&w=800"
        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
        alt={product.name}
        referrerPolicy="no-referrer"
      />
      
      {/* Swipe Indicators */}
      {hasMultipleImages && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-20 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
          {product.images.map((_, i) => (
            <button
              key={i}
              onClick={(e) => {
                e.stopPropagation();
                setActiveImgIdx(i);
              }}
              className={`w-1.5 h-1.5 rounded-full transition-all duration-300 ${
                i === activeImgIdx ? 'bg-[#0055ff] w-3' : 'bg-white/40'
              }`}
              aria-label={`Go to image ${i + 1}`}
            />
          ))}
        </div>
      )}

      {/* Swipe Overlay Help Text purely for Mobile */}
      {hasMultipleImages && (
        <span className="absolute bottom-3 right-3 text-[7px] font-black uppercase text-white/70 bg-black/65 backdrop-blur-md px-2 py-0.5 rounded-sm tracking-widest pointer-events-none md:hidden border border-white/5 shadow-[0_2px_10px_rgba(0,0,0,0.5)]">
          Swipe
        </span>
      )}

      <button 
        onClick={(e) => { 
          e.stopPropagation(); 
          setSelectedSize('');
          setQuickViewProduct(product);
        }}
        className="absolute top-24 right-4 z-20 w-8 h-8 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-md text-zinc-400 hover:text-[#0055ff] hover:bg-white border border-white/10 shadow-lg active:scale-95 transition-all"
        title="Quick View"
      >
        <Maximize2 size={13} />
      </button>

      <div className="absolute top-4 left-4 flex flex-col gap-2 z-10">
        {product.isNewArrival && (
          <div className="bg-gradient-to-r from-[#0044cc] to-[#0099ff] border border-[#66bcff] shadow-[0_5px_15px_rgba(0,150,255,0.5)] rounded-md text-white text-[9px] font-black px-3 py-1.5 uppercase tracking-[0.2em] w-fit">New</div>
        )}
        {product.originalPrice && product.originalPrice > product.price && (
          <div className="bg-gradient-to-r from-rose-600 to-rose-400 border border-rose-300 shadow-[0_5px_15px_rgba(225,29,72,0.5)] rounded-md text-white text-[9px] font-black px-3 py-1.5 uppercase tracking-[0.2em] w-fit">Sale</div>
        )}
        {product.stock > 0 && product.stock < 5 && (
          <div className="bg-rose-500/90 backdrop-blur-md border border-rose-400 shadow-[0_5px_15px_rgba(244,63,94,0.5)] rounded-md text-white text-[9px] font-black px-3 py-1.5 uppercase tracking-widest flex items-center gap-1 w-fit animate-pulse">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
            Low Stock
          </div>
        )}
      </div>

      <button 
        onClick={(e) => { e.stopPropagation(); toggleCompare(product); }}
        className={`absolute top-4 right-4 z-20 w-8 h-8 rounded-full flex items-center justify-center transition-all ${compareList.some(p => p.id === product.id) ? 'bg-[#0055ff] text-white shadow-[0_0_15px_rgba(0,85,255,0.6)] border border-blue-400/30' : 'bg-black/40 backdrop-blur-md text-zinc-400 hover:text-white border border-white/10'}`}
        title="Compare Product"
      >
        <ArrowRightLeft size={14} />
      </button>

      <button 
        onClick={(e) => { e.stopPropagation(); toggleWishlist(product); }}
        className={`absolute top-14 right-4 z-20 w-8 h-8 rounded-full flex items-center justify-center transition-all ${wishlist.some(p => p.id === product.id) ? 'bg-rose-500 text-white shadow-[0_0_15px_rgba(244,63,94,0.6)] border border-rose-400/30' : 'bg-black/40 backdrop-blur-md text-zinc-400 hover:text-rose-400 border border-white/10'}`}
        title={wishlist.some(p => p.id === product.id) ? "Remove from Wishlist" : "Add to Wishlist"}
      >
        <Heart size={14} className={wishlist.some(p => p.id === product.id) ? "fill-current" : ""} />
      </button>

      {product.stock <= 0 && (
        <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-3 z-20 backdrop-blur-[2px] p-4">
          <div className="border-2 border-white/20 px-6 py-2 bg-black/50 rotate-[-10deg]">
            <span className="text-white text-xs font-black uppercase tracking-[0.3em]">Sold_Out</span>
          </div>
          {onRequestRestockAlert && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRequestRestockAlert(product);
              }}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0055ff] hover:bg-[#0044cc] text-white text-[10px] font-bold uppercase tracking-wider shadow-lg transition-all"
            >
              <Bell size={12} />
              <span>Notify Me</span>
            </button>
          )}
        </div>
      )}

      {/* Desktop hover actions overlay */}
      <div 
        className="absolute inset-0 bg-[#001133]/60 opacity-0 group-hover:opacity-100 transition-all duration-300 md:flex hidden items-center justify-center backdrop-blur-sm"
        onClick={(e) => {
          e.stopPropagation();
          if (product.stock <= 0) return;
          const defaultSize = product.sizes?.[0] || 'M';
          const defaultColor = product.colors?.[0];
          addToCart(product, defaultSize, defaultColor, 1, true);
        }}
      >
        <div className="flex flex-row gap-2 w-full px-2.5 justify-center items-center">
          <button 
            className={`flex-1 bg-gradient-to-r from-[#0055ff] to-[#0088ff] text-white py-2.5 px-2 text-[9px] font-black uppercase tracking-wider rounded-xl shadow-[0_4px_12px_rgba(0,150,255,0.4)] border border-[#80c0ff] hover:scale-105 active:scale-95 transition-all text-center flex items-center justify-center gap-1.5 ${product.stock <= 0 ? 'opacity-20 grayscale cursor-not-allowed' : ''}`}
            onClick={(e) => {
              if (product.stock <= 0) return;
              e.stopPropagation();
              const defaultSize = product.sizes?.[0] || 'M';
              const defaultColor = product.colors?.[0];
              addToCart(product, defaultSize, defaultColor, 1, false, true);
            }}
            title="Adds one item with default options to your cart"
          >
            <ShoppingBag size={11} className="flex-shrink-0" />
            <span className="truncate">{product.stock <= 0 ? 'Sold Out' : 'Buy'}</span>
          </button>
          
          <button 
            className="flex-1 bg-white/10 backdrop-blur-md text-white py-2.5 px-2 text-[9px] font-black uppercase tracking-wider rounded-xl border border-white/20 hover:bg-white/20 hover:scale-105 active:scale-95 transition-all text-center flex items-center justify-center gap-1.5"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedSize('');
              setQuickViewProduct(product);
            }}
          >
            <Eye size={11} className="flex-shrink-0" />
            <span className="truncate font-black">View</span>
          </button>
        </div>
      </div>
    </div>
  );
};
