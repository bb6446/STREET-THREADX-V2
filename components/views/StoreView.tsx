import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, SlidersHorizontal, Star } from 'lucide-react';
import { Product, Review, SocialSettings } from '../../types';
import { EditorialProductCard } from '../EditorialProductCard';
import { CountdownTimer } from '../CountdownTimer';
import { LazyImage } from '../LazyImage';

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
  videoLoadError: boolean;
  setVideoLoadError: (e: boolean) => void;
  videoSrc: string;
  setVideoSrc: (s: string) => void;
  videoErrorCount: number;
  setVideoErrorCount: React.Dispatch<React.SetStateAction<number>>;
  fallbackVideos: string[];
  onRequestRestockAlert?: (p: Product, size?: string, color?: string) => void;
  reviews?: Review[];
  isProductsLoading?: boolean;
}

const ProductCardSkeleton: React.FC = () => (
  <div className="flex flex-col space-y-3 animate-pulse" aria-hidden="true">
    <div className="w-full aspect-[4/5] bg-zinc-200/80 dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800" />
    <div className="space-y-2 pt-1">
      <div className="h-3 w-20 bg-zinc-200/80 dark:bg-zinc-800" />
      <div className="h-4 w-3/4 bg-zinc-200/90 dark:bg-zinc-800" />
      <div className="flex items-center justify-between pt-1">
        <div className="h-4 w-16 bg-zinc-200/90 dark:bg-zinc-800" />
        <div className="flex gap-1.5">
          <div className="w-3.5 h-3.5 rounded-full bg-zinc-200 dark:bg-zinc-800" />
          <div className="w-3.5 h-3.5 rounded-full bg-zinc-200 dark:bg-zinc-800" />
        </div>
      </div>
    </div>
  </div>
);

const EDITORIAL_ASSETS = {
  heroModel: '/src/assets/images/hero_blush_model_1795415099897.jpg',
  baseTee: '/src/assets/images/base_collection_tee_1795415099535.jpg',
  duoBanner: '/src/assets/images/duo_streetwear_banner_1795415100300.jpg',
  springSummer: '/src/assets/images/spring_summer_lookbook_1795415100088.jpg',
  categoryMen: '/src/assets/images/category_men_minimal_1795415100964.jpg',
  categoryWomen: '/src/assets/images/category_women_minimal_1795415099710.jpg'
};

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
  videoLoadError,
  setVideoLoadError,
  videoSrc,
  setVideoSrc,
  videoErrorCount,
  setVideoErrorCount,
  fallbackVideos,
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

  const heroAssets = useMemo(() => {
    const custom =
      socialSettings.heroImages && socialSettings.heroImages.length > 0
        ? socialSettings.heroImages.filter((url) => Boolean(url && !url.includes('unsplash.com')))
        : [];
    return custom.length > 0 ? custom : [EDITORIAL_ASSETS.heroModel];
  }, [socialSettings.heroImages]);

  const currentHeroAsset = heroAssets[heroImageIndex % heroAssets.length] || EDITORIAL_ASSETS.heroModel;
  const isHeroVideo = Boolean(
    currentHeroAsset.match(/\.(mp4|webm|mov|m4v)$/i) ||
      currentHeroAsset.includes('lookbook_videos') ||
      currentHeroAsset.includes('video')
  );

  const customHeroTitle = socialSettings.siteContent?.heroTitle?.trim();
  const customHeroSubtitle = socialSettings.siteContent?.heroSubtitle?.trim();

  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  const activeFilterCount =
    (sizeFilter ? 1 : 0) +
    (colorFilter ? 1 : 0) +
    (priceRange < 50000 ? 1 : 0) +
    (sortType !== 'Newest' ? 1 : 0);

  const categories = ['ALL', 'T-Shirts', 'Hoodies', 'Sweaters', 'Accessories'];

  return (
    <div
      className={`animate-in fade-in duration-500 ${
        socialSettings.announcementBanner?.enabled ? 'pt-24 sm:pt-28' : 'pt-16 sm:pt-20'
      }`}
    >
      {/* 1. Editorial Blush Hero Section */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10 pt-4 sm:pt-6">
        <div className="relative bg-[#FAEDEB] dark:bg-zinc-950 border border-transparent dark:border-zinc-800 overflow-hidden px-6 sm:px-12 lg:px-20 py-10 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-8">
            {/* Hero Copy Column */}
            <div className="lg:col-span-6 space-y-6 relative z-10 text-center lg:text-left">
              <span className="inline-block text-xs uppercase tracking-[0.22em] font-medium text-zinc-600 dark:text-zinc-400">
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
                  className="heading-font font-bold text-zinc-900 dark:text-white leading-[1.08] tracking-tight whitespace-pre-wrap"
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
                  className="text-[15px] sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-[65ch]"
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
                  className="min-h-[46px] px-8 py-3.5 bg-zinc-900 dark:bg-[#0055ff] hover:bg-zinc-800 dark:hover:bg-[#0044cc] text-white text-sm font-semibold tracking-wide transition-colors cursor-pointer"
                >
                  Shop Collection
                </button>
                <button
                  type="button"
                  onClick={() => handleStoreNavigate('T-Shirts', true)}
                  className="min-h-[46px] px-7 py-3.5 border border-zinc-900/25 dark:border-zinc-700 text-zinc-900 dark:text-white hover:border-zinc-900 dark:hover:border-white text-sm font-medium transition-colors cursor-pointer"
                >
                  Explore T-Shirts
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-x-3 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                <span>240+ GSM Combed Cotton</span>
                <span aria-hidden="true">·</span>
                <span>24h Inside Dhaka Delivery</span>
                <span aria-hidden="true">·</span>
                <span>bKash / Nagad / COD</span>
              </div>
            </div>

            {/* Hero Portrait Column with Circular Spotlight */}
            <div className="lg:col-span-6 relative flex items-center justify-center">
              <div className="relative w-full max-w-[440px] aspect-[4/5] flex items-center justify-center">
                <div
                  aria-hidden="true"
                  className="absolute w-[84%] aspect-square rounded-full bg-white/90 dark:bg-zinc-900/80 shadow-sm"
                />
                <div
                  onClick={() => {
                    if (isLiveEditMode) setSelectedLiveElement('heroImage');
                  }}
                  className={`relative z-10 w-[82%] h-[92%] overflow-hidden ${
                    isLiveEditMode
                      ? `cursor-pointer ring-4 ${
                          selectedLiveElement === 'heroImage'
                            ? 'ring-[#0055ff]'
                            : 'ring-transparent hover:ring-[#0055ff]/50'
                        }`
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
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <LazyImage
                      src={currentHeroAsset}
                      fallbackSrc={EDITORIAL_ASSETS.heroModel}
                      alt="STREET THREADX minimalist apparel hero portrait"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  )}
                </div>

                {heroAssets.length > 1 && (
                  <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setHeroImageIndex((prev) => (prev === 0 ? heroAssets.length - 1 : prev - 1))
                      }
                      aria-label="Previous hero look"
                      className="w-11 h-11 md:w-9 md:h-9 bg-white/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900 hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronLeft size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroImageIndex((prev) => (prev + 1) % heroAssets.length)}
                      aria-label="Next hero look"
                      className="w-11 h-11 md:w-9 md:h-9 bg-white/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900 hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Popular T-Shirts / Drops 4-Column Grid */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-16 lg:py-20">
        <div className="text-center max-w-xl mx-auto mb-8 sm:mb-12 space-y-2">
          <p className="text-xs uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
            Summer Collection
          </p>
          <h2 className="heading-font text-2xl sm:text-4xl font-bold text-zinc-900 dark:text-white tracking-tight">
            Popular T-Shirts
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6 lg:gap-8">
          {isProductsLoading && popularProducts.length === 0
            ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={`pop-skel-${i}`} />)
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
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 pb-16 sm:pb-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 items-stretch">
          {/* Left Column: Portrait + Centered Statement & CTA */}
          <div className="flex flex-col justify-between gap-8">
            <div className="w-full aspect-[4/5] overflow-hidden bg-zinc-100 dark:bg-zinc-900">
              <LazyImage
                src={EDITORIAL_ASSETS.baseTee}
                fallbackSrc={EDITORIAL_ASSETS.heroModel}
                alt="The Base Collection minimalist graphic t-shirt"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="text-center max-w-md mx-auto py-4 space-y-4">
              <p className="text-xs uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
                Core Rotation
              </p>
              <h3 className="heading-font text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white tracking-tight leading-snug">
                The base collection - Ideal every day.
              </h3>
              <button
                type="button"
                onClick={() => handleStoreNavigate('T-Shirts', true)}
                className="min-h-[44px] px-8 py-3 bg-zinc-900 dark:bg-[#0055ff] hover:bg-zinc-800 dark:hover:bg-[#0044cc] text-white text-xs sm:text-sm font-semibold tracking-wide transition-colors cursor-pointer"
              >
                Shop Now
              </button>
            </div>
          </div>

          {/* Right Column: Full-Height Editorial Lookbook Media */}
          <div
            id="lookbook"
            className="relative min-h-[420px] md:min-h-full overflow-hidden bg-zinc-100 dark:bg-zinc-900 group cursor-pointer"
            onClick={(e) => {
              if (videoLoadError) {
                handleStoreNavigate('ALL', true);
                return;
              }
              const video = e.currentTarget.querySelector('video');
              if (video) {
                if (video.paused) video.play().catch(() => {});
                else video.pause();
              }
            }}
          >
            {videoLoadError ? (
              <LazyImage
                src={EDITORIAL_ASSETS.springSummer}
                fallbackSrc={EDITORIAL_ASSETS.springSummer}
                alt="Street Threadx lookbook editorial"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
              />
            ) : (
              <video
                key={videoSrc || 'default'}
                ref={(el) => {
                  if (lookbookVideoRef) {
                    (lookbookVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current =
                      el;
                  }
                }}
                onCanPlay={(e) => {
                  e.currentTarget.play().catch(() => {});
                }}
                onError={() => {
                  if (videoErrorCount < fallbackVideos.length) {
                    const nextSrc = fallbackVideos[videoErrorCount];
                    setVideoSrc(nextSrc);
                    setVideoErrorCount((prev) => prev + 1);
                  } else {
                    setVideoLoadError(true);
                  }
                }}
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                src={videoSrc}
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none" />
            <div className="absolute bottom-6 left-6 right-6 flex items-center justify-between text-white pointer-events-none">
              <span className="text-xs uppercase tracking-[0.2em] font-medium">
                {videoLoadError ? 'Campaign Lookbook' : 'Tap to Play / Pause'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Full-Bleed Editorial Mid-Banner */}
      <section className="relative w-full overflow-hidden my-4">
        <div className="relative h-[380px] sm:h-[460px] lg:h-[520px] w-full">
          <LazyImage
            src={EDITORIAL_ASSETS.duoBanner}
            fallbackSrc={EDITORIAL_ASSETS.duoBanner}
            alt="Be different in your own way editorial duo campaign"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center grayscale-[25%]"
          />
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
                className="min-h-[44px] px-8 py-3 bg-zinc-900 dark:bg-[#0055ff] hover:bg-black dark:hover:bg-[#0044cc] text-white text-xs sm:text-sm font-semibold tracking-wide transition-colors cursor-pointer"
              >
                Shop Collection
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Asymmetric Collection Spotlight ("Spring Summer Collection") */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-16 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-14">
          {/* Overlapping Blush Box + Portrait */}
          <div className="lg:col-span-6 relative pb-6 pl-4 sm:pl-10">
            <div
              aria-hidden="true"
              className="absolute right-0 top-8 bottom-0 left-0 sm:left-16 bg-[#FAEDEB] dark:bg-zinc-900 border border-transparent dark:border-zinc-800"
            />
            <div className="relative z-10 aspect-[3/4] max-w-[460px] mx-auto lg:mx-0 overflow-hidden shadow-md">
              <LazyImage
                src={EDITORIAL_ASSETS.springSummer}
                fallbackSrc={EDITORIAL_ASSETS.springSummer}
                alt="Spring Summer Collection editorial spotlight"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Right Narrative Column */}
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left lg:pl-6">
            <p className="text-xs uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
              Featured Drop
            </p>
            <h2
              className="heading-font text-2xl sm:text-4xl font-bold text-zinc-900 dark:text-white tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Spring Summer Collection
            </h2>
            <p className="text-[15px] sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-[65ch] mx-auto lg:mx-0">
              Breathable single-jersey tees, relaxed boxy hoodies, and technical utility pieces designed for effortless layering from sunlit afternoons into late nights.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleStoreNavigate('NEW_ARRIVALS', true)}
                className="min-h-[44px] px-8 py-3.5 bg-zinc-900 dark:bg-[#0055ff] hover:bg-zinc-800 dark:hover:bg-[#0044cc] text-white text-xs sm:text-sm font-semibold tracking-wide transition-colors cursor-pointer"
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
          <p className="text-xs uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
            Seasonal Offers
          </p>
          <h2 className="heading-font text-2xl sm:text-4xl font-bold text-zinc-900 dark:text-white tracking-tight">
            On Sale T-Shirts &amp; Apparel
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6 lg:gap-8">
          {isProductsLoading && onSaleProducts.length === 0
            ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={`sale-skel-${i}`} />)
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
        className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-16 scroll-mt-24 border-t border-zinc-200 dark:border-zinc-800"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 sm:pb-8 mb-8 sm:mb-10 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.22em] text-zinc-500 dark:text-zinc-400">
                Full Catalog
              </p>
              <h2 className="heading-font text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white tracking-tight">
                {shopFilter === 'ALL' ? 'All Essentials' : shopFilter.replace(/_/g, ' ')}
              </h2>
              <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'} available
              </p>
            </div>

            {/* Mobile Collapsible Filter Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileFiltersOpen((prev) => !prev)}
              aria-expanded={isMobileFiltersOpen}
              className="md:hidden min-h-[44px] px-3.5 border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white text-xs font-semibold flex items-center gap-2 shrink-0 cursor-pointer"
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
                    onClick={() => handleStoreNavigate(cat, false)}
                    className={`min-h-[44px] sm:min-h-[38px] px-4 sm:px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-[#0055ff] dark:border-[#0055ff]'
                        : 'bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-300 dark:border-zinc-800 hover:border-zinc-900 dark:hover:border-white'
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
              <select
                value={sortType}
                onChange={(e) => setSortType(e.target.value)}
                aria-label="Sort products"
                className="min-h-[44px] md:min-h-[38px] bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 text-zinc-900 dark:text-white px-3 py-2 md:py-1.5 text-base sm:text-xs outline-none focus:border-zinc-900 dark:focus:border-[#0055ff] cursor-pointer"
              >
                <option value="Newest">Sort: Newest</option>
                <option value="Popularity">Sort: Popularity</option>
                <option value="Price (Low to High)">Price: Low to High</option>
                <option value="Price (High to Low)">Price: High to Low</option>
                <option value="Best Selling">Best Selling</option>
              </select>

              <select
                value={sizeFilter}
                onChange={(e) => setSizeFilter(e.target.value)}
                aria-label="Filter by size"
                className="min-h-[44px] md:min-h-[38px] bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 text-zinc-900 dark:text-white px-3 py-2 md:py-1.5 text-base sm:text-xs outline-none focus:border-zinc-900 dark:focus:border-[#0055ff] cursor-pointer"
              >
                <option value="">Size: All</option>
                <option value="XS">XS</option>
                <option value="S">S</option>
                <option value="M">M</option>
                <option value="L">L</option>
                <option value="XL">XL</option>
              </select>

              <select
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value)}
                aria-label="Filter by color"
                className="min-h-[44px] md:min-h-[38px] bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 text-zinc-900 dark:text-white px-3 py-2 md:py-1.5 text-base sm:text-xs outline-none focus:border-zinc-900 dark:focus:border-[#0055ff] cursor-pointer"
              >
                <option value="">Color: All</option>
                <option value="Black">Black</option>
                <option value="White">White</option>
                <option value="Grey">Grey</option>
                <option value="Red">Red</option>
                <option value="Blue">Blue</option>
              </select>

              <div className="min-h-[44px] md:min-h-[38px] flex items-center justify-between md:justify-start gap-2.5 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800 px-3 py-2 md:py-1.5 text-zinc-700 dark:text-zinc-200 font-mono tabular-nums">
                <span>Max: ৳{priceRange.toLocaleString()}</span>
                <input
                  type="range"
                  min="1000"
                  max="50000"
                  step="500"
                  value={priceRange}
                  onChange={(e) => setPriceRange(Number(e.target.value))}
                  aria-label="Maximum price"
                  className="w-28 md:w-20 accent-zinc-900 dark:accent-[#0055ff] cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>

        {isProductsLoading && filteredProducts.length === 0 ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 sm:gap-6 lg:gap-8">
            {Array.from({ length: 8 }).map((_, i) => (
              <ProductCardSkeleton key={`matrix-skel-${i}`} />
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
          <div className="py-16 text-center space-y-4 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No products matched your current filter selection.
            </p>
            <button
              type="button"
              onClick={() => handleStoreNavigate('ALL', false)}
              className="min-h-[40px] px-6 py-2 bg-zinc-900 dark:bg-[#0055ff] text-white text-xs font-semibold tracking-wide cursor-pointer"
            >
              Reset All Filters
            </button>
          </div>
        )}
      </section>

      {/* 8. Reviews Spotlight */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-16 text-center space-y-5">
        <h2 className="heading-font text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-white tracking-tight">
          Reviews
        </h2>
        <blockquote className="text-base sm:text-lg font-medium text-zinc-800 dark:text-zinc-200 underline decoration-zinc-400 dark:decoration-zinc-600 underline-offset-4 leading-relaxed">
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
                    : 'text-zinc-300 dark:text-zinc-700'
                }
              />
            ))}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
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
            className="group relative aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-900 text-left cursor-pointer border border-zinc-200 dark:border-zinc-800"
          >
            <LazyImage
              src={EDITORIAL_ASSETS.categoryMen}
              fallbackSrc={EDITORIAL_ASSETS.categoryMen}
              alt="T-Shirts category showcase"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-x-4 bottom-4 bg-white/92 dark:bg-zinc-950/92 backdrop-blur-sm py-3.5 px-4 text-center border border-zinc-200/70 dark:border-zinc-800">
              <div className="heading-font text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                T-Shirts
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                {tShirtsCount} Product{tShirtsCount === 1 ? '' : 's'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleStoreNavigate('Hoodies', true)}
            className="group relative aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-900 text-left cursor-pointer border border-zinc-200 dark:border-zinc-800"
          >
            <LazyImage
              src={EDITORIAL_ASSETS.categoryWomen}
              fallbackSrc={EDITORIAL_ASSETS.categoryWomen}
              alt="Hoodies & Sweaters category showcase"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-x-4 bottom-4 bg-white/92 dark:bg-zinc-950/92 backdrop-blur-sm py-3.5 px-4 text-center border border-zinc-200/70 dark:border-zinc-800">
              <div className="heading-font text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-white">
                Hoodies &amp; Sweaters
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                {outerwearCount} Product{outerwearCount === 1 ? '' : 's'}
              </div>
            </div>
          </button>
        </div>
      </section>
    </div>
  );
};
