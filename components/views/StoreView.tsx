import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Pause, Play, SlidersHorizontal, Star } from 'lucide-react';
import { LookbookCategory, LookbookTrackConfig, Product, Review, SocialSettings } from '../../types';
import { EditorialProductCard } from '../EditorialProductCard';
import { CountdownTimer } from '../CountdownTimer';
import { LazyImage } from '../LazyImage';
import { useTheme } from '../../hooks/useTheme';

interface StoreViewProps {
  socialSettings: SocialSettings;
  showRotateCue: boolean;
  heroImageIndex: number;
  setHeroImageIndex: React.Dispatch<React.SetStateAction<number>>;
  isLiveEditMode: boolean;
  selectedLiveElement: string | null;
  setSelectedLiveElement: (el: any) => void;
  shopFilter: string;
  handleStoreNavigate: (filter: string, scroll?: boolean) => void;
  products: Product[];
  filteredProducts: Product[];
  sortType: string;
  setSortType: (s: string) => void;
  sizeFilter: string;
  setSizeFilter: (s: string) => void;
  colorFilter: string;
  setColorFilter: (s: string) => void;
  priceRange: number;
  setPriceRange: (p: number) => void;
  compareList: Product[];
  wishlist: Product[];
  toggleCompare: (p: Product) => void;
  toggleWishlist: (p: Product) => void;
  setQuickViewProduct: (p: Product | null) => void;
  setSelectedSize: (s: string) => void;
  addToCart: (p: Product, size: string, color?: string, qty?: number, bypass?: boolean, direct?: boolean) => void;
  getProductRatingDetails: (id: string) => { average: number; count: number; hasRealReviews: boolean };
  lookbookVideoRef: React.RefObject<HTMLVideoElement | null>;
  activeLookbookCategory: LookbookCategory;
  onSelectLookbookCategory: (category: LookbookCategory) => void;
  lookbookTracks: Record<LookbookCategory, LookbookTrackConfig>;
  videoLoadError: boolean;
  videoSrc: string;
  shouldLoopLookbookVideo?: boolean;
  lookbookClipPosition?: { current: number; total: number } | null;
  onLookbookVideoEnded?: () => void;
  onLookbookVideoError: () => void;
  onRequestRestockAlert?: (p: Product, size?: string, color?: string) => void;
  reviews?: Review[];
  isProductsLoading?: boolean;
}

const ProductCardSkeleton: React.FC<{ isDark?: boolean }> = ({ isDark = false }) => (
  <div className="flex flex-col space-y-3 animate-pulse" aria-hidden="true">
    <div className={`w-full aspect-[4/5] border ${isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-200/80 border-zinc-200/60'}`} />
    <div className="space-y-2 pt-1">
      <div className={`h-3 w-20 ${isDark ? 'bg-zinc-800' : 'bg-zinc-200/80'}`} />
      <div className={`h-4 w-3/4 ${isDark ? 'bg-zinc-800' : 'bg-zinc-200/90'}`} />
      <div className="flex items-center justify-between pt-1">
        <div className={`h-4 w-16 ${isDark ? 'bg-zinc-800' : 'bg-zinc-200/90'}`} />
        <div className="flex gap-1.5">
          <div className={`w-3.5 h-3.5 rounded-full ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />
          <div className={`w-3.5 h-3.5 rounded-full ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`} />
        </div>
      </div>
    </div>
  </div>
);

import { EDITORIAL_ASSETS } from '../../src/assets/editorialAssets';

export const StoreView: React.FC<StoreViewProps> = ({
  socialSettings,
  heroImageIndex,
  setHeroImageIndex,
  isLiveEditMode,
  selectedLiveElement,
  setSelectedLiveElement,
  shopFilter,
  handleStoreNavigate,
  products,
  filteredProducts,
  sortType,
  setSortType,
  sizeFilter,
  setSizeFilter,
  colorFilter,
  setColorFilter,
  priceRange,
  setPriceRange,
  compareList,
  wishlist,
  toggleCompare,
  toggleWishlist,
  setQuickViewProduct,
  setSelectedSize,
  addToCart,
  getProductRatingDetails,
  lookbookVideoRef,
  activeLookbookCategory,
  onSelectLookbookCategory,
  lookbookTracks,
  videoLoadError,
  videoSrc,
  shouldLoopLookbookVideo = true,
  lookbookClipPosition = null,
  onLookbookVideoEnded,
  onLookbookVideoError,
  onRequestRestockAlert,
  reviews = [],
  isProductsLoading = false
}) => {
  const publishedProducts = useMemo(
    () => products.filter((p) => p.status !== 'Draft'),
    [products]
  );

  // Popular section: prioritize T-Shirts / new arrivals / best sellers (top 4)
  const popularProducts = useMemo(() => {
    const scored = [...publishedProducts].sort((a, b) => {
      const aScore =
        (a.category === 'T-Shirts' ? 4 : 0) +
        (a.isNewArrival ? 3 : 0) +
        (a.isBestSeller ? 2 : 0) +
        ((a.sales || 0) > 0 ? 1 : 0);
      const bScore =
        (b.category === 'T-Shirts' ? 4 : 0) +
        (b.isNewArrival ? 3 : 0) +
        (b.isBestSeller ? 2 : 0) +
        ((b.sales || 0) > 0 ? 1 : 0);
      return bScore - aScore;
    });
    return scored.slice(0, 4);
  }, [publishedProducts]);

  // On Sale section: live discounted items first, topped up with value picks if < 4
  const onSaleProducts = useMemo(() => {
    const discounted = publishedProducts.filter(
      (p) => p.originalPrice && p.originalPrice > p.price
    );
    if (discounted.length >= 4) return discounted.slice(0, 4);
    const remaining = publishedProducts.filter((p) => !discounted.some((d) => d.id === p.id));
    return [...discounted, ...remaining].slice(0, 4);
  }, [publishedProducts]);

  // Category split counts
  const tShirtsCount = useMemo(
    () => publishedProducts.filter((p) => p.category === 'T-Shirts').length,
    [publishedProducts]
  );
  const outerwearCount = useMemo(
    () =>
      publishedProducts.filter(
        (p) => p.category === 'Hoodies' || p.category === 'Sweaters'
      ).length,
    [publishedProducts]
  );

  // Top approved review highlight
  const featuredReview = useMemo(() => {
    const approved = reviews
      .filter((r) => r.status === 'APPROVED' && r.comment?.trim().length > 10)
      .sort((a, b) => b.rating - a.rating);
    if (approved.length > 0) {
      return {
        comment: approved[0].comment,
        author: approved[0].author,
        rating: approved[0].rating
      };
    }
    return {
      comment:
        'Very good quality T-shirts and heavyweight essentials. The cotton weight, relaxed drape, and stitching hold their shape wash after wash.',
      author: 'Nadia Rahman · Verified Buyer',
      rating: 5
    };
  }, [reviews]);

  const heroSlides = useMemo(() => {
    const productSlides = publishedProducts
      .map((product) => {
        const primaryImage = product.images?.find(
          (url) => typeof url === 'string' && url.trim().length > 0 && !url.includes('unsplash.com')
        ) || product.images?.find((url) => typeof url === 'string' && url.trim().length > 0);

        if (!primaryImage) return null;

        const isVideo = Boolean(
          primaryImage.match(/\.(mp4|webm|mov|m4v)$/i) ||
            primaryImage.includes('lookbook_videos')
        );

        return {
          src: primaryImage,
          product,
          isVideo,
        };
      })
      .filter((slide): slide is { src: string; product: Product; isVideo: boolean } => Boolean(slide));

    if (productSlides.length > 0) {
      return productSlides;
    }

    const custom =
      socialSettings.heroImages && socialSettings.heroImages.length > 0
        ? socialSettings.heroImages.filter((url) => Boolean(url && !url.includes('unsplash.com')))
        : [];

    const fallbackList = custom.length > 0 ? custom : [EDITORIAL_ASSETS.heroModel];
    return fallbackList.map((src) => ({
      src,
      product: null as Product | null,
      isVideo: Boolean(
        src.match(/\.(mp4|webm|mov|m4v)$/i) ||
          src.includes('lookbook_videos') ||
          src.includes('video')
      ),
    }));
  }, [publishedProducts, socialSettings.heroImages]);

  const [isHeroPaused, setIsHeroPaused] = useState(false);

  const safeHeroIndex = heroSlides.length > 0 ? heroImageIndex % heroSlides.length : 0;
  const activeHeroSlide = heroSlides[safeHeroIndex] || {
    src: EDITORIAL_ASSETS.heroModel,
    product: null,
    isVideo: false,
  };
  const currentHeroAsset = activeHeroSlide.src;
  const isHeroVideo = activeHeroSlide.isVideo;

  // Auto-advance hero spotlight through all published product images every 2.5 seconds
  useEffect(() => {
    if (heroSlides.length <= 1 || isHeroPaused || isLiveEditMode) return;

    const timer = window.setInterval(() => {
      setHeroImageIndex((prev) => (prev + 1) % heroSlides.length);
    }, 2500);

    return () => window.clearInterval(timer);
  }, [heroSlides.length, isHeroPaused, isLiveEditMode, setHeroImageIndex]);

  // Preload upcoming product image so 2.5s transitions stay seamless with zero blank frames
  useEffect(() => {
    if (heroSlides.length <= 1 || typeof window === 'undefined') return;
    const nextSlide = heroSlides[(safeHeroIndex + 1) % heroSlides.length];
    if (nextSlide && !nextSlide.isVideo && nextSlide.src) {
      const preloadImg = new window.Image();
      preloadImg.referrerPolicy = 'no-referrer';
      preloadImg.src = nextSlide.src;
    }
  }, [heroSlides, safeHeroIndex]);

  const customHeroTitle = socialSettings.siteContent?.heroTitle?.trim();
  const customHeroSubtitle = socialSettings.siteContent?.heroSubtitle?.trim();

  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  const { isDark } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const [supportsHoverPointer, setSupportsHoverPointer] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const update = () => setSupportsHoverPointer(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const canTiltHeroCard = Boolean(supportsHoverPointer && !prefersReducedMotion && !isLiveEditMode);

  // Hero Spotlight Card 3D tilt (max ±8 deg) + dynamic glare
  const heroPointerX = useMotionValue(0);
  const heroPointerY = useMotionValue(0);
  const heroGlareOpacity = useMotionValue(0);

  const springConfig = { stiffness: 220, damping: 24, mass: 0.55 };
  const heroRotateY = useSpring(useTransform(heroPointerX, [-0.5, 0.5], [-8, 8]), springConfig);
  const heroRotateX = useSpring(useTransform(heroPointerY, [-0.5, 0.5], [8, -8]), springConfig);
  const heroGlareX = useSpring(useTransform(heroPointerX, [-0.5, 0.5], [15, 85]), springConfig);
  const heroGlareY = useSpring(useTransform(heroPointerY, [-0.5, 0.5], [15, 85]), springConfig);
  const heroGlareBg = useMotionTemplate`radial-gradient(circle at ${heroGlareX}% ${heroGlareY}%, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.08) 38%, transparent 65%)`;

  const handleHeroCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canTiltHeroCard || e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - rect.left) / rect.width - 0.5));
    const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / rect.height - 0.5));
    heroPointerX.set(nx);
    heroPointerY.set(ny);
    heroGlareOpacity.set(1);
  };

  const handleHeroCardPointerLeave = () => {
    heroPointerX.set(0);
    heroPointerY.set(0);
    heroGlareOpacity.set(0);
  };

  // Subtle 2.5D layered scroll parallax on Hero & Editorial Lookbook sections
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const lookbookFeatureRef = useRef<HTMLElement | null>(null);
  const midBannerRef = useRef<HTMLElement | null>(null);
  const springSpotlightRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroSectionRef,
    offset: ['start end', 'end start'],
  });
  const { scrollYProgress: lookbookScrollProgress } = useScroll({
    target: lookbookFeatureRef,
    offset: ['start end', 'end start'],
  });
  const { scrollYProgress: midBannerScrollProgress } = useScroll({
    target: midBannerRef,
    offset: ['start end', 'end start'],
  });
  const { scrollYProgress: springScrollProgress } = useScroll({
    target: springSpotlightRef,
    offset: ['start end', 'end start'],
  });

  const parallaxDisabled = Boolean(prefersReducedMotion);
  const heroHaloY = useTransform(heroScrollProgress, [0, 1], parallaxDisabled ? [0, 0] : [-10, 14]);
  const heroPortraitY = useTransform(heroScrollProgress, [0, 1], parallaxDisabled ? [0, 0] : [8, -10]);
  const baseCollectionImgY = useTransform(lookbookScrollProgress, [0, 1], parallaxDisabled ? [0, 0] : [-12, 12]);
  const midBannerImgY = useTransform(midBannerScrollProgress, [0, 1], parallaxDisabled ? [0, 0] : [-16, 16]);
  const springBackdropY = useTransform(springScrollProgress, [0, 1], parallaxDisabled ? [0, 0] : [-10, 12]);
  const springPortraitY = useTransform(springScrollProgress, [0, 1], parallaxDisabled ? [0, 0] : [10, -10]);

  const activeLookbookTrack = lookbookTracks[activeLookbookCategory];
  const [isLookbookPlaying, setIsLookbookPlaying] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setIsLookbookPlaying(!prefersReducedMotion && !videoLoadError);
  }, [activeLookbookCategory, videoSrc, videoLoadError]);

  const handleLookbookQuickView = () => {
    const targetProduct = activeLookbookTrack.featuredProduct;
    if (targetProduct) {
      setSelectedSize(targetProduct.sizes?.[0] || '');
      setQuickViewProduct(targetProduct);
      return;
    }
    handleStoreNavigate(activeLookbookCategory, true);
  };

  const activeFilterCount =
    (sizeFilter ? 1 : 0) +
    (colorFilter ? 1 : 0) +
    (priceRange < 50000 ? 1 : 0) +
    (sortType !== 'Newest' ? 1 : 0);

  const categories = ['ALL', 'T-Shirts', 'Hoodies', 'Sweaters', 'Accessories'];

  return (
    <div
      className={`animate-in fade-in duration-500 ${
        socialSettings.announcementBanner?.enabled
          ? 'pt-[140px] sm:pt-[156px] lg:pt-28'
          : 'pt-[108px] sm:pt-[124px] lg:pt-20'
      }`}
    >
      {/* 1. Editorial Blush Hero Section */}
      <section ref={heroSectionRef} className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 sm:pt-6">
        <div
          className={`relative border overflow-hidden px-6 sm:px-12 lg:px-20 py-10 sm:py-14 lg:py-16 ${
            isDark
              ? 'bg-zinc-950 border-zinc-800'
              : 'bg-[#FAEDEB] border-transparent'
          }`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-8">
            {/* Hero Copy Column */}
            <div className="lg:col-span-6 space-y-6 relative z-10 text-center lg:text-left">
              <span className={`inline-block text-xs uppercase tracking-[0.22em] font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Summer Essentials · Street Threadx
              </span>

              <div
                onClick={() => {
                  if (isLiveEditMode) setSelectedLiveElement('heroTitle');
                }}
                className={`relative transition-all ${
                  isLiveEditMode
                    ? `cursor-pointer ring-2 p-2 -m-2 ${
                        selectedLiveElement === 'heroTitle'
                          ? 'ring-[#0055ff]'
                          : 'ring-transparent hover:ring-[#0055ff]/50'
                      }`
                    : ''
                }`}
              >
                {isLiveEditMode && (
                  <span className="inline-block mb-1 text-[9px] uppercase tracking-wider bg-[#0055ff] text-white px-1.5 py-0.5 font-mono font-bold">
                    Edit Title
                  </span>
                )}
                <h1
                  className={`heading-font font-bold leading-[1.08] tracking-tight whitespace-pre-wrap ${isDark ? 'text-white' : 'text-zinc-900'}`}
                  style={{
                    fontSize: 'clamp(2.25rem, 4.4vw, 4rem)',
                    textWrap: 'balance',
                    color: socialSettings.siteContent?.heroTitleColor || undefined
                  }}
                >
                  {customHeroTitle || 'Slick. Modern.\nAwesome.'}
                </h1>
              </div>

              <div
                onClick={() => {
                  if (isLiveEditMode) setSelectedLiveElement('heroSubtitle');
                }}
                className={`relative transition-all max-w-md mx-auto lg:mx-0 ${
                  isLiveEditMode
                    ? `cursor-pointer ring-2 p-2 -m-2 ${
                        selectedLiveElement === 'heroSubtitle'
                          ? 'ring-[#0055ff]'
                          : 'ring-transparent hover:ring-[#0055ff]/50'
                      }`
                    : ''
                }`}
              >
                {isLiveEditMode && (
                  <span className="inline-block mb-1 text-[9px] uppercase tracking-wider bg-[#0055ff] text-white px-1.5 py-0.5 font-mono font-bold">
                    Edit Subtitle
                  </span>
                )}
                <p
                  className={`text-[15px] sm:text-base leading-relaxed max-w-[65ch] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}
                  style={{ color: socialSettings.siteContent?.heroSubtitleColor || undefined }}
                >
                  {customHeroSubtitle ||
                    'Heavyweight organic cotton tees, structured hoodies, and tailored street staples crafted for daily rotation.'}
                </p>
              </div>

              {socialSettings.sale?.enabled && (
                <div className="flex justify-center lg:justify-start">
                  <CountdownTimer
                    endTime={socialSettings.sale.endTime}
                    title={socialSettings.sale.title}
                  />
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-3">
                <button
                  type="button"
                  onClick={() => handleStoreNavigate('ALL', true)}
                  className={`min-h-[46px] px-8 py-3.5 text-white text-sm font-semibold tracking-wide transition-all cursor-pointer motion-reduce:transform-none ${
                    isDark
                      ? 'bg-[#0055ff] hover:bg-[#0044cc] shadow-[0_3px_0_0_#002d8a] hover:-translate-y-[0.5px] active:translate-y-[2px] active:shadow-[0_1px_0_0_#002d8a]'
                      : 'bg-zinc-900 hover:bg-zinc-800 shadow-[0_3px_0_0_#000000] hover:-translate-y-[0.5px] active:translate-y-[2px] active:shadow-[0_1px_0_0_#000000]'
                  }`}
                >
                  Shop Collection
                </button>
                <button
                  type="button"
                  onClick={() => handleStoreNavigate('T-Shirts', true)}
                  className={`min-h-[46px] px-7 py-3.5 border text-sm font-medium transition-colors cursor-pointer ${
                    isDark
                      ? 'border-zinc-700 text-white hover:border-white hover:bg-zinc-900'
                      : 'border-zinc-900/25 text-zinc-900 hover:border-zinc-900 hover:bg-white/60'
                  }`}
                >
                  Explore T-Shirts
                </button>
              </div>

              <div className={`pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-x-3 gap-y-1 text-xs ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                <span>240+ GSM Combed Cotton</span>
                <span aria-hidden="true">·</span>
                <span>24h Inside Dhaka Delivery</span>
                <span aria-hidden="true">·</span>
                <span>bKash / Nagad / COD</span>
              </div>
            </div>

            {/* Hero Portrait Column with Circular Spotlight (8° 3D tilt + glare on desktop hover only) */}
            <motion.div
              style={{ y: heroPortraitY }}
              className="lg:col-span-6 relative flex items-center justify-center"
            >
              <div
                onMouseEnter={() => setIsHeroPaused(true)}
                onMouseLeave={() => {
                  setIsHeroPaused(false);
                  handleHeroCardPointerLeave();
                }}
                onFocusCapture={() => setIsHeroPaused(true)}
                onBlurCapture={() => setIsHeroPaused(false)}
                onPointerMove={handleHeroCardPointerMove}
                onPointerLeave={handleHeroCardPointerLeave}
                style={{ perspective: '1000px' }}
                className="relative w-full max-w-[440px] aspect-[4/5] flex items-center justify-center"
              >
                <motion.div
                  aria-hidden="true"
                  style={{ y: heroHaloY }}
                  className={`absolute w-[84%] aspect-square rounded-full shadow-sm ${
                    isDark ? 'bg-zinc-900/80' : 'bg-white/90'
                  }`}
                />
                <motion.div
                  role={!isLiveEditMode && activeHeroSlide.product ? 'button' : undefined}
                  tabIndex={!isLiveEditMode && activeHeroSlide.product ? 0 : undefined}
                  aria-label={
                    !isLiveEditMode && activeHeroSlide.product
                      ? `Quick view ${activeHeroSlide.product.name}`
                      : undefined
                  }
                  onClick={() => {
                    if (isLiveEditMode) {
                      setSelectedLiveElement('heroImage');
                      return;
                    }
                    if (activeHeroSlide.product) {
                      setSelectedSize('');
                      setQuickViewProduct(activeHeroSlide.product);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (isLiveEditMode || !activeHeroSlide.product) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedSize('');
                      setQuickViewProduct(activeHeroSlide.product);
                    }
                  }}
                  style={
                    canTiltHeroCard
                      ? {
                          rotateX: heroRotateX,
                          rotateY: heroRotateY,
                          transformStyle: 'preserve-3d',
                        }
                      : undefined
                  }
                  className={`group relative z-10 w-[82%] h-[92%] overflow-hidden will-change-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055ff] focus-visible:ring-offset-2 ${
                    isLiveEditMode
                      ? `cursor-pointer ring-4 ${
                          selectedLiveElement === 'heroImage'
                            ? 'ring-[#0055ff]'
                            : 'ring-transparent hover:ring-[#0055ff]/50'
                        }`
                      : activeHeroSlide.product
                      ? 'cursor-pointer'
                      : ''
                  }`}
                >
                  {isHeroVideo ? (
                    <video
                      key={currentHeroAsset}
                      src={currentHeroAsset}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <LazyImage
                      src={currentHeroAsset}
                      fallbackSrc={EDITORIAL_ASSETS.heroModel}
                      eager
                      keepPreviousOnSrcChange
                      placeholderClassName="bg-[#FAEDEB]/60 dark:bg-zinc-900/70"
                      alt={
                        activeHeroSlide.product
                          ? `${activeHeroSlide.product.name} — STREET THREADX`
                          : 'STREET THREADX minimalist apparel hero portrait'
                      }
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  )}

                  {activeHeroSlide.product && (
                    <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-12 pb-3.5 text-left pointer-events-none">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 mb-0.5">
                        <span className="truncate">
                          {activeHeroSlide.product.category}
                          {heroSlides.length > 1 && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="tabular-nums">
                                {String(safeHeroIndex + 1).padStart(2, '0')}/
                                {String(heroSlides.length).padStart(2, '0')}
                              </span>
                            </>
                          )}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-white/90 font-medium opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0">
                          Quick View
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-sm sm:text-[15px] font-semibold text-white truncate">
                          {activeHeroSlide.product.name}
                        </p>
                        <div className="flex items-baseline gap-1.5 shrink-0 tabular-nums">
                          <span className="text-sm font-semibold text-white">
                            ৳{activeHeroSlide.product.price.toLocaleString()}
                          </span>
                          {activeHeroSlide.product.originalPrice &&
                            activeHeroSlide.product.originalPrice > activeHeroSlide.product.price && (
                              <span className="text-[11px] text-zinc-300/80 line-through">
                                ৳{activeHeroSlide.product.originalPrice.toLocaleString()}
                              </span>
                            )}
                        </div>
                      </div>
                    </div>
                  )}
                  {canTiltHeroCard && (
                    <motion.div
                      aria-hidden="true"
                      style={{
                        background: heroGlareBg,
                        opacity: heroGlareOpacity,
                      }}
                      className="absolute inset-0 z-20 pointer-events-none transition-opacity duration-200"
                    />
                  )}
                </motion.div>

                {heroSlides.length > 1 && (
                  <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHeroImageIndex((prev) => (prev === 0 ? heroSlides.length - 1 : prev - 1));
                      }}
                      aria-label="Previous hero product"
                      className={`w-11 h-11 md:w-10 md:h-10 border flex items-center justify-center hover:bg-zinc-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055ff] transition-colors cursor-pointer ${
                        isDark
                          ? 'bg-zinc-900/95 border-zinc-700 text-zinc-200'
                          : 'bg-white/95 border-zinc-200 text-zinc-800'
                      }`}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setHeroImageIndex((prev) => (prev + 1) % heroSlides.length);
                      }}
                      aria-label="Next hero product"
                      className={`w-11 h-11 md:w-10 md:h-10 border flex items-center justify-center hover:bg-zinc-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055ff] transition-colors cursor-pointer ${
                        isDark
                          ? 'bg-zinc-900/95 border-zinc-700 text-zinc-200'
                          : 'bg-white/95 border-zinc-200 text-zinc-800'
                      }`}
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Popular T-Shirts / Drops 4-Column Grid */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-16 lg:py-20">
        <div className="text-center max-w-xl mx-auto mb-8 sm:mb-12 space-y-2">
          <p className={`text-xs uppercase tracking-[0.22em] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Summer Collection
          </p>
          <h2 className={`heading-font text-2xl sm:text-4xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
            Popular T-Shirts
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6 lg:gap-8">
          {isProductsLoading && popularProducts.length === 0
            ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={`pop-skel-${i}`} isDark={isDark} />)
            : popularProducts.map((product) => (
                <EditorialProductCard
                  key={`popular-${product.id}`}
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
                  fallbackImage={EDITORIAL_ASSETS.heroModel}
                />
              ))}
        </div>
      </section>

      {/* 3. Dual Asymmetric Feature ("The Base Collection") */}
      <section ref={lookbookFeatureRef} className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 pb-16 sm:pb-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 items-stretch">
          {/* Left Column: Portrait + Centered Statement & CTA */}
          <div className="flex flex-col justify-between gap-8">
            <div className={`w-full aspect-[4/5] overflow-hidden ${isDark ? 'bg-zinc-900' : 'bg-zinc-100'}`}>
              <motion.div style={{ y: baseCollectionImgY }} className="w-full h-full scale-[1.06]">
                <LazyImage
                  src={EDITORIAL_ASSETS.baseTee}
                  fallbackSrc={EDITORIAL_ASSETS.heroModel}
                  alt="The Base Collection minimalist graphic t-shirt"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </motion.div>
            </div>

            <div className="text-center max-w-md mx-auto py-4 space-y-4">
              <p className={`text-xs uppercase tracking-[0.2em] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                Core Rotation
              </p>
              <h3 className={`heading-font text-2xl sm:text-3xl font-bold tracking-tight leading-snug ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                The base collection - Ideal every day.
              </h3>
              <button
                type="button"
                onClick={() => handleStoreNavigate('T-Shirts', true)}
                className={`min-h-[44px] px-8 py-3 text-white text-xs sm:text-sm font-semibold tracking-wide transition-colors cursor-pointer ${
                  isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
                }`}
              >
                Shop Now
              </button>
            </div>
          </div>

          {/* Right Column: Interactive T-Shirts & Hoodies Model Lookbook Reel */}
          <div
            id="lookbook"
            role="button"
            tabIndex={0}
            aria-label={
              activeLookbookTrack.featuredProduct
                ? `Quick view ${activeLookbookTrack.featuredProduct.name} (${activeLookbookCategory})`
                : `Explore ${activeLookbookCategory} collection`
            }
            onClick={handleLookbookQuickView}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleLookbookQuickView();
              }
            }}
            className="relative min-h-[440px] sm:min-h-[520px] md:min-h-full overflow-hidden bg-zinc-950 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055ff] focus-visible:ring-offset-2"
          >
            {/* Top-Left Category Tabs (T-Shirts | Hoodies) */}
            <div
              role="tablist"
              aria-label="Lookbook garment category"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              className="absolute top-4 left-4 sm:top-5 sm:left-5 z-20 inline-flex items-center gap-1 p-1 bg-black/60 backdrop-blur-md border border-white/15"
            >
              {(['T-Shirts', 'Hoodies'] as LookbookCategory[]).map((category) => {
                const isActive = activeLookbookCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectLookbookCategory(category);
                    }}
                    className={`min-h-[40px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold tracking-wide whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055ff] ${
                      isActive
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'text-white/85 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {videoLoadError ? (
              <LazyImage
                src={activeLookbookTrack.posterSrc}
                fallbackSrc={EDITORIAL_ASSETS.springSummer}
                alt={`Street Threadx ${activeLookbookCategory} fashion model editorial`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center transition-transform duration-700 motion-reduce:transition-none group-hover:scale-[1.02] motion-reduce:group-hover:scale-100"
              />
            ) : (
              <video
                key={`${activeLookbookCategory}-${videoSrc}`}
                ref={(el) => {
                  if (lookbookVideoRef) {
                    (lookbookVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current =
                      el;
                  }
                }}
                poster={activeLookbookTrack.posterSrc}
                onPlay={() => setIsLookbookPlaying(true)}
                onPause={() => setIsLookbookPlaying(false)}
                onCanPlay={(e) => {
                  const reduced =
                    typeof window !== 'undefined' &&
                    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
                  if (!reduced) {
                    e.currentTarget.play().catch(() => {});
                  }
                }}
                onError={onLookbookVideoError}
                onEnded={onLookbookVideoEnded}
                autoPlay
                loop={shouldLoopLookbookVideo}
                muted
                playsInline
                preload="metadata"
                src={videoSrc}
                className="w-full h-full object-cover object-center transition-transform duration-700 motion-reduce:transition-none group-hover:scale-[1.02] motion-reduce:group-hover:scale-100"
              />
            )}

            <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />

            <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 z-20 flex items-end justify-between gap-4">
              <div className="min-w-0 flex-1 pointer-events-none space-y-1 text-white">
                <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-200 font-medium tabular-nums">
                  {activeLookbookCategory}
                  {lookbookClipPosition
                    ? ` · Look ${lookbookClipPosition.current}/${lookbookClipPosition.total}`
                    : ''}
                  {' · Quick View'}
                </p>
                {activeLookbookTrack.featuredProduct ? (
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                    <span className="text-sm sm:text-base font-semibold tracking-tight text-white truncate">
                      {activeLookbookTrack.featuredProduct.name}
                    </span>
                    <span className="text-xs sm:text-sm font-medium text-zinc-200 tabular-nums shrink-0">
                      ৳{activeLookbookTrack.featuredProduct.price.toLocaleString()}
                    </span>
                  </div>
                ) : (
                  <p className="text-sm sm:text-base font-semibold tracking-tight text-white">
                    Explore {activeLookbookCategory}
                  </p>
                )}
              </div>

              {!videoLoadError ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const video = lookbookVideoRef.current;
                    if (!video) return;
                    if (video.paused) {
                      video.play().catch(() => {});
                    } else {
                      video.pause();
                    }
                  }}
                  aria-label={isLookbookPlaying ? 'Pause lookbook video' : 'Play lookbook video'}
                  className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center bg-black/60 hover:bg-black/85 backdrop-blur-md border border-white/20 text-white transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0055ff]"
                >
                  {isLookbookPlaying ? (
                    <Pause size={16} />
                  ) : (
                    <Play size={16} className="translate-x-0.5" />
                  )}
                </button>
              ) : (
                <span
                  aria-hidden="true"
                  className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center bg-black/60 backdrop-blur-md border border-white/20 text-white shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                >
                  <ArrowUpRight size={16} />
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Full-Bleed Editorial Mid-Banner */}
      <section ref={midBannerRef} className="relative w-full overflow-hidden my-4">
        <div className="relative h-[380px] sm:h-[460px] lg:h-[520px] w-full overflow-hidden">
          <motion.div style={{ y: midBannerImgY }} className="w-full h-full scale-[1.08]">
            <LazyImage
              src={EDITORIAL_ASSETS.duoBanner}
              fallbackSrc={EDITORIAL_ASSETS.duoBanner}
              alt="Be different in your own way editorial duo campaign"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center grayscale-[25%]"
            />
          </motion.div>
          <div className="absolute inset-0 bg-black/45" />
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 text-white space-y-4">
            <span className="text-xs uppercase tracking-[0.25em] text-zinc-200 font-medium">
              New Collection
            </span>
            <h2
              className="heading-font font-bold tracking-tight max-w-2xl leading-tight"
              style={{ fontSize: 'clamp(1.75rem, 3.8vw, 3.25rem)', textWrap: 'balance' }}
            >
              Be different in your own way!
            </h2>
            <p className="text-sm sm:text-base text-zinc-200 max-w-md">
              Find your unique style with heavy-gauge cottons built for everyday resilience.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleStoreNavigate('ALL', true)}
                className={`min-h-[44px] px-8 py-3 text-white text-xs sm:text-sm font-semibold tracking-wide transition-all cursor-pointer motion-reduce:transform-none ${
                  isDark
                    ? 'bg-[#0055ff] hover:bg-[#0044cc] shadow-[0_3px_0_0_#002d8a] hover:-translate-y-[0.5px] active:translate-y-[2px] active:shadow-[0_1px_0_0_#002d8a]'
                    : 'bg-zinc-900 hover:bg-black shadow-[0_3px_0_0_#000000] hover:-translate-y-[0.5px] active:translate-y-[2px] active:shadow-[0_1px_0_0_#000000]'
                }`}
              >
                Shop Collection
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Asymmetric Collection Spotlight ("Spring Summer Collection") */}
      <section ref={springSpotlightRef} className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-16 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-14">
          {/* Overlapping Blush Box + Portrait */}
          <div className="lg:col-span-6 relative pb-6 pl-4 sm:pl-10">
            <motion.div
              aria-hidden="true"
              style={{ y: springBackdropY }}
              className={`absolute right-0 top-8 bottom-0 left-0 sm:left-16 border ${
                isDark
                  ? 'bg-zinc-900 border-zinc-800'
                  : 'bg-[#FAEDEB] border-transparent'
              }`}
            />
            <motion.div
              style={{ y: springPortraitY }}
              className="relative z-10 aspect-[3/4] max-w-[460px] mx-auto lg:mx-0 overflow-hidden shadow-md"
            >
              <LazyImage
                src={EDITORIAL_ASSETS.springSummer}
                fallbackSrc={EDITORIAL_ASSETS.springSummer}
                alt="Spring Summer Collection editorial spotlight"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </motion.div>
          </div>

          {/* Right Narrative Column */}
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left lg:pl-6">
            <p className={`text-xs uppercase tracking-[0.22em] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
              Featured Drop
            </p>
            <h2
              className={`heading-font text-2xl sm:text-4xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}
              style={{ textWrap: 'balance' }}
            >
              Spring Summer Collection
            </h2>
            <p className={`text-[15px] sm:text-base leading-relaxed max-w-[65ch] mx-auto lg:mx-0 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              Breathable single-jersey tees, relaxed boxy hoodies, and technical utility pieces designed for effortless layering from sunlit afternoons into late nights.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleStoreNavigate('NEW_ARRIVALS', true)}
                className={`min-h-[44px] px-8 py-3.5 text-white text-xs sm:text-sm font-semibold tracking-wide transition-colors cursor-pointer ${
                  isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
                }`}
              >
                See Whole Collection
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. On Sale Apparel 4-Column Grid */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-16">
        <div className="text-center max-w-xl mx-auto mb-8 sm:mb-12 space-y-2">
          <p className={`text-xs uppercase tracking-[0.22em] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            Seasonal Offers
          </p>
          <h2 className={`heading-font text-2xl sm:text-4xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
            On Sale T-Shirts &amp; Apparel
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6 lg:gap-8">
          {isProductsLoading && onSaleProducts.length === 0
            ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={`sale-skel-${i}`} isDark={isDark} />)
            : onSaleProducts.map((product) => (
                <EditorialProductCard
                  key={`sale-${product.id}`}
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
                  fallbackImage={EDITORIAL_ASSETS.baseTee}
                />
              ))}
        </div>
      </section>

      {/* 7. Complete Interactive Catalog Matrix (Filterable & Sortable) */}
      <section
        id="product-matrix"
        className={`max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-16 scroll-mt-24 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}
      >
        <div className={`flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 sm:pb-8 mb-8 sm:mb-10 border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className={`text-xs uppercase tracking-[0.22em] ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                Full Catalog
              </p>
              <h2 className={`heading-font text-2xl sm:text-3xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                {shopFilter === 'ALL' ? 'All Essentials' : shopFilter.replace(/_/g, ' ')}
              </h2>
              <p className={`text-xs font-mono tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'} available
              </p>
            </div>

            {/* Mobile Collapsible Filter Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileFiltersOpen((prev) => !prev)}
              aria-expanded={isMobileFiltersOpen}
              className={`md:hidden min-h-[44px] px-3.5 border text-xs font-semibold flex items-center gap-2 shrink-0 cursor-pointer ${
                isDark
                  ? 'border-zinc-700 bg-zinc-900 text-white'
                  : 'border-zinc-300 bg-white text-zinc-900'
              }`}
            >
              <SlidersHorizontal size={14} />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              <ChevronDown
                size={14}
                className={`transition-transform duration-200 ${isMobileFiltersOpen ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          <div className="flex flex-col gap-3 items-stretch lg:items-end min-w-0">
            {/* Swipeable Category Filter Tabs on mobile, wrapped on desktop */}
            <div className="flex flex-nowrap sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 py-0.5" role="group" aria-label="Category filter">
              {categories.map((cat) => {
                const isSelected = shopFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleStoreNavigate(cat, false)}
                    className={`min-h-[44px] sm:min-h-[40px] px-4 sm:px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? (isDark ? 'bg-[#0055ff] text-white border-[#0055ff]' : 'bg-zinc-900 text-white border-zinc-900')
                        : (isDark ? 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-white' : 'bg-white text-zinc-700 border-zinc-300 hover:border-zinc-900')
                    }`}
                  >
                    {cat === 'ALL' ? 'All' : cat}
                  </button>
                );
              })}
            </div>

            {/* Sort, Size, Color & Price Controls (Collapsed accordion on mobile, always visible inline on md+ desktop) */}
            <div
              className={`${
                isMobileFiltersOpen ? 'grid' : 'hidden'
              } md:flex grid-cols-1 sm:grid-cols-2 md:flex-wrap gap-2.5 items-stretch md:items-center text-xs pt-1 md:pt-0`}
            >
              <label htmlFor="store-sort-select" className="sr-only">Sort products</label>
              <select
                id="store-sort-select"
                value={sortType}
                onChange={(e) => setSortType(e.target.value)}
                aria-label="Sort products"
                className={`min-h-[44px] border px-3 py-2 text-base sm:text-xs outline-none cursor-pointer ${
                  isDark
                    ? 'bg-zinc-900 border-zinc-800 text-white focus:border-[#0055ff]'
                    : 'bg-white border-zinc-300 text-zinc-900 focus:border-zinc-900'
                }`}
              >
                <option value="Newest">Sort: Newest</option>
                <option value="Popularity">Sort: Popularity</option>
                <option value="Price (Low to High)">Price: Low to High</option>
                <option value="Price (High to Low)">Price: High to Low</option>
                <option value="Best Selling">Best Selling</option>
              </select>

              <label htmlFor="store-size-select" className="sr-only">Filter by size</label>
              <select
                id="store-size-select"
                value={sizeFilter}
                onChange={(e) => setSizeFilter(e.target.value)}
                aria-label="Filter by size"
                className={`min-h-[44px] border px-3 py-2 text-base sm:text-xs outline-none cursor-pointer ${
                  isDark
                    ? 'bg-zinc-900 border-zinc-800 text-white focus:border-[#0055ff]'
                    : 'bg-white border-zinc-300 text-zinc-900 focus:border-zinc-900'
                }`}
              >
                <option value="">Size: All</option>
                <option value="XS">XS</option>
                <option value="S">S</option>
                <option value="M">M</option>
                <option value="L">L</option>
                <option value="XL">XL</option>
              </select>

              <label htmlFor="store-color-select" className="sr-only">Filter by color</label>
              <select
                id="store-color-select"
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value)}
                aria-label="Filter by color"
                className={`min-h-[44px] border px-3 py-2 text-base sm:text-xs outline-none cursor-pointer ${
                  isDark
                    ? 'bg-zinc-900 border-zinc-800 text-white focus:border-[#0055ff]'
                    : 'bg-white border-zinc-300 text-zinc-900 focus:border-zinc-900'
                }`}
              >
                <option value="">Color: All</option>
                <option value="Black">Black</option>
                <option value="White">White</option>
                <option value="Grey">Grey</option>
                <option value="Red">Red</option>
                <option value="Blue">Blue</option>
              </select>

              <div className={`min-h-[44px] flex items-center justify-between md:justify-start gap-2.5 border px-3 py-2 font-mono tabular-nums ${
                isDark
                  ? 'bg-zinc-900 border-zinc-800 text-zinc-200'
                  : 'bg-white border-zinc-300 text-zinc-700'
              }`}>
                <label htmlFor="store-price-range">Max: ৳{priceRange.toLocaleString()}</label>
                <input
                  id="store-price-range"
                  type="range"
                  min="1000"
                  max="50000"
                  step="500"
                  value={priceRange}
                  onChange={(e) => setPriceRange(Number(e.target.value))}
                  aria-label="Maximum price"
                  className={`w-28 md:w-20 cursor-pointer ${isDark ? 'accent-[#0055ff]' : 'accent-zinc-900'}`}
                />
              </div>
            </div>
          </div>
        </div>

        {isProductsLoading && filteredProducts.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-6 lg:gap-8">
            {Array.from({ length: 8 }).map((_, i) => (
              <ProductCardSkeleton key={`matrix-skel-${i}`} isDark={isDark} />
            ))}
          </div>
        ) : filteredProducts.length > 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-6 lg:gap-8">
            {filteredProducts.map((product) => (
              <EditorialProductCard
                key={product.id}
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
                fallbackImage={EDITORIAL_ASSETS.heroModel}
              />
            ))}
          </div>
        ) : (
          <div className={`py-16 text-center space-y-4 border ${isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-zinc-50'}`}>
            <p className={`text-sm ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
              No products matched your current filter selection.
            </p>
            <button
              type="button"
              onClick={() => handleStoreNavigate('ALL', false)}
              className={`min-h-[44px] px-6 py-2 text-white text-xs font-semibold tracking-wide cursor-pointer ${
                isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
              }`}
            >
              Reset All Filters
            </button>
          </div>
        )}
      </section>

      {/* 8. Reviews Spotlight */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-16 text-center space-y-5">
        <h2 className={`heading-font text-2xl sm:text-3xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
          Reviews
        </h2>
        <blockquote className={`text-base sm:text-lg font-medium underline underline-offset-4 leading-relaxed ${
          isDark ? 'text-zinc-200 decoration-zinc-600' : 'text-zinc-800 decoration-zinc-400'
        }`}>
          &ldquo;{featuredReview.comment}&rdquo;
        </blockquote>
        <div className="flex flex-col items-center gap-2 pt-1">
          <div className="flex items-center gap-1 text-amber-400" aria-label={`${featuredReview.rating} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                size={15}
                className={
                  star <= featuredReview.rating
                    ? 'fill-amber-400 text-amber-400'
                    : (isDark ? 'text-zinc-700' : 'text-zinc-300')
                }
              />
            ))}
          </div>
          <p className={`text-xs font-medium ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
            {featuredReview.author}
          </p>
        </div>
      </section>

      {/* 9. Two-Column Category Split Cards */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
          <button
            type="button"
            onClick={() => handleStoreNavigate('T-Shirts', true)}
            className={`group relative aspect-[4/3] overflow-hidden text-left cursor-pointer border ${isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-100 border-zinc-200'}`}
          >
            <LazyImage
              src={EDITORIAL_ASSETS.categoryMen}
              fallbackSrc={EDITORIAL_ASSETS.categoryMen}
              alt="T-Shirts category showcase"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
            />
            <div
              className={`absolute inset-x-4 bottom-4 backdrop-blur-sm py-3.5 px-4 text-center border ${
                isDark
                  ? 'bg-zinc-950/95 border-zinc-800 text-white'
                  : 'bg-white/95 border-zinc-200/80 text-zinc-900'
              }`}
            >
              <div className="heading-font text-sm font-bold uppercase tracking-wider">
                T-Shirts
              </div>
              <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                {tShirtsCount} Product{tShirtsCount === 1 ? '' : 's'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleStoreNavigate('Hoodies', true)}
            className={`group relative aspect-[4/3] overflow-hidden text-left cursor-pointer border ${isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-100 border-zinc-200'}`}
          >
            <LazyImage
              src={EDITORIAL_ASSETS.categoryWomen}
              fallbackSrc={EDITORIAL_ASSETS.categoryWomen}
              alt="Hoodies & Sweaters category showcase"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none"
            />
            <div
              className={`absolute inset-x-4 bottom-4 backdrop-blur-sm py-3.5 px-4 text-center border ${
                isDark
                  ? 'bg-zinc-950/95 border-zinc-800 text-white'
                  : 'bg-white/95 border-zinc-200/80 text-zinc-900'
              }`}
            >
              <div className="heading-font text-sm font-bold uppercase tracking-wider">
                Hoodies &amp; Sweaters
              </div>
              <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                {outerwearCount} Product{outerwearCount === 1 ? '' : 's'}
              </div>
            </div>
          </button>
        </div>
      </section>
    </div>
  );
};
