

import ReactGA from 'react-ga4';
import { Facebook, Instagram, Linkedin, Twitter, Youtube, ArrowRightLeft, X, Share2, Link, Ruler, ArrowUp, Heart, Camera, Upload, Trash2, Maximize2, Star, Eye, ShoppingBag, AlertTriangle, CheckCircle2, Tag, Bell, BellRing, Box, Image as ImageIcon } from 'lucide-react';
import { motion, AnimatePresence, useMotionValue, useTransform, useSpring } from 'motion/react';
import { ViewState, Product, CartItem, Review, AdminRole, AdminUser, LogEntry, SocialSettings, SocialReferral, Order, OrderItem, DiscountCode, Customer, ChatSession, ChatMessage, ChatAgentContext, Expense, PriceAlert, RestockAlert, LookbookCategory, LookbookTrackConfig } from './types';
import { MOCK_PRODUCTS, ACCENT_COLOR } from './constants';
import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense, lazy } from 'react';
import { useOrderStatusNotifications } from './hooks/useOrderStatusNotifications';
import { useCustomerChat } from './hooks/useCustomerChat';
import { useOverlayAccessibility } from './hooks/useOverlayAccessibility';
const AdminDashboard = lazy(() => import('./components/AdminDashboard'));
const AdminDashboardApp = lazy(() => import('./src/components/admin/AdminDashboardApp'));
const LiveEditorPanel = lazy(() => import('./components/LiveEditorPanel').then(m => ({ default: m.LiveEditorPanel })));
const CustomerProfile = lazy(() => import('./components/CustomerProfile'));
const OrderTracking = lazy(() => import('./components/OrderTracking').then(m => ({ default: m.OrderTracking })));
const SmartOrderPreview = lazy(() => import('./components/SmartOrderPreview').then(m => ({ default: m.SmartOrderPreview })));
const ChatWidget = lazy(() => import('./components/ChatWidget').then(m => ({ default: m.ChatWidget })));
const ProductComparisonModal = lazy(() => import('./components/ProductComparisonModal').then(m => ({ default: m.ProductComparisonModal })));
const SizeGuideModal = lazy(() => import('./components/SizeGuideModal').then(m => ({ default: m.SizeGuideModal })));
const PriceDropAlertModal = lazy(() => import('./components/PriceDropAlertModal').then(m => ({ default: m.PriceDropAlertModal })));
const RestockAlertModal = lazy(() => import('./components/RestockAlertModal').then(m => ({ default: m.RestockAlertModal })));
const RecentSalesFeed = lazy(() => import('./components/RecentSalesFeed').then(m => ({ default: m.RecentSalesFeed })));
const NewsletterPopup = lazy(() => import('./components/NewsletterPopup').then(m => ({ default: m.NewsletterPopup })));
const WishlistView = lazy(() => import('./components/views/WishlistView').then(m => ({ default: m.WishlistView })));
const SupportView = lazy(() => import('./components/views/SupportView').then(m => ({ default: m.SupportView })));
const CustomerLoginView = lazy(() => import('./components/views/CustomerLoginView').then(m => ({ default: m.CustomerLoginView })));
const CartDrawer = lazy(() => import('./components/CartDrawer').then(m => ({ default: m.CartDrawer })));
const SearchDrawer = lazy(() => import('./components/SearchDrawer').then(m => ({ default: m.SearchDrawer })));
const FastTrackCheckoutModal = lazy(() => import('./components/FastTrackCheckoutModal'));
const QuickView3DPreview = lazy(() => import('./src/components/QuickView3DPreview'));
import { generateChatAgentResponse } from './services/geminiService';
import { chatService } from './services/chatService';
import { expenseService } from './services/expenseService';
import { priceAlertService } from './services/priceAlertService';
import { restockAlertService, getSizeStock } from './services/restockAlertService';
import {
  auth,
  signInWithGoogle,
  completeRedirectSignIn,
  getFriendlyAuthError,
  isAuthorizedAppDomain,
  logOut,
  setupRecaptcha,
  signInWithPhone,
  firebaseConfig,
} from './src/lib/firebase';
import { onAuthStateChanged, ConfirmationResult } from 'firebase/auth';
import { api, getCachedEdgeProducts } from './src/services/api';
import { updateOrderStatus } from './services/orderService';
import { saveCustomerToFirestore, updateCustomer } from './services/customerService';
import { settingsService } from './services/settingsService';
import { adminService } from './services/adminService';
import { StoreSettingsProvider, useStoreSettings } from './hooks/useStoreSettings';
import { ThemeProvider, useTheme } from './hooks/useTheme';
import { AdminProtectedRoute } from './components/AdminProtectedRoute';
import { AdminGuard, isAuthorizedAdminUser } from './src/components/admin/AdminGuard';
import { useDocumentMetadata } from './hooks/useDocumentMetadata';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { StoreView } from './components/views/StoreView';
import { LazyImage } from './components/LazyImage';
import { StockProgressBar } from './components/StockProgressBar';
import { ProductReviewsSection } from './components/ProductReviewsSection';
import { EDITORIAL_ASSETS } from './src/assets/editorialAssets';

// --- Color Mapping Helper ---
const COLOR_MAP: Record<string, string> = {
  'Jet Black': '#0a0a0a',
  'Electric Blue': '#0055ff',
  'Vintage White': '#f5f5f5',
  'Onyx': '#353839',
  'Stealth Grey': '#555555',
  'Black': '#000000',
};

// --- Custom Icons, Timers, and Progress Bars moved to components/ ---

// --- Subcomponents ---

// --- UI Components moved to components/ ---

// --- Progress Bars and Motion Cards moved to components/ ---

// --- Main App ---

export default function App() {
  return (
    <ThemeProvider>
      <StoreSettingsProvider>
        <AppContent />
      </StoreSettingsProvider>
    </ThemeProvider>
  );
}

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  return p === '/admin' || p.startsWith('/admin/') || window.location.hash === '#admin';
}

function isTrackPath(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  return p === '/track' || p.startsWith('/track/') || window.location.hash.startsWith('#track=');
}

function AppContent() {
  const { isDark } = useTheme();
  const [currentView, setCurrentView] = useState<ViewState>(() => {
    if (isAdminPath()) return ViewState.ADMIN_DASHBOARD;
    if (isTrackPath()) return ViewState.TRACK_ORDER;
    return ViewState.STORE;
  });
  const [showLegacyAdminSuite, setShowLegacyAdminSuite] = useState(false);
  const [previewOrder, setPreviewOrder] = useState<Order | null>(null);
  const [previewOrderBackView, setPreviewOrderBackView] = useState<ViewState>(ViewState.STORE);

  // Sync `/admin` and `/track` URL routes with SPA state and browser Back/Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      if (isAdminPath()) {
        setCurrentView(ViewState.ADMIN_DASHBOARD);
      } else if (isTrackPath()) {
        setCurrentView(ViewState.TRACK_ORDER);
      } else if (
        currentView === ViewState.ADMIN_DASHBOARD ||
        currentView === ViewState.ADMIN_LOGIN ||
        currentView === ViewState.TRACK_ORDER
      ) {
        setCurrentView(ViewState.STORE);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentView]);

  // Keep browser URL synced when navigating to/from `/track`
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const p = window.location.pathname.toLowerCase();
      if (currentView === ViewState.TRACK_ORDER && p !== '/track') {
        window.history.pushState({}, '', '/track' + window.location.search + window.location.hash);
      } else if (currentView === ViewState.STORE && (p === '/track' || p.startsWith('/track/'))) {
        window.history.pushState({}, '', '/');
      }
    } catch {
      // Ignore history restrictions in sandboxed iframes
    }
  }, [currentView]);

  const exitAdminToStorefront = () => {
    setShowLegacyAdminSuite(false);
    setAdminUser(null);
    setCurrentView(ViewState.STORE);
    if (typeof window !== 'undefined' && isAdminPath()) {
      try {
        window.history.pushState({}, '', '/');
      } catch {
        // Ignore history errors in sandboxed iframes
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const {
    socialSettings,
    setSocialSettings,
    isLiveEditMode,
    setIsLiveEditMode,
    selectedLiveElement,
    setSelectedLiveElement,
    saveSettings
  } = useStoreSettings();

  const initialCachedProducts = useMemo(() => getCachedEdgeProducts(), []);
  const [products, setProducts] = useState<Product[]>(initialCachedProducts || []);
  const [isProductsLoading, setIsProductsLoading] = useState<boolean>(!initialCachedProducts);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [quickTrackRequest, setQuickTrackRequest] = useState<{ id: string; seq: number } | null>(null);
  
  const [socialReferrals, setSocialReferrals] = useState<SocialReferral[]>([
    { platform: 'Instagram', visits: 1240, conversions: 45, revenue: 125000 },
    { platform: 'Facebook', visits: 850, conversions: 22, revenue: 48000 },
    { platform: 'X', visits: 420, conversions: 12, revenue: 15000 },
    { platform: 'LinkedIn', visits: 150, conversions: 5, revenue: 8500 },
  ]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [addToCartState, setAddToCartState] = useState<'idle' | 'adding' | 'success'>('idle');
  const [cartBounce, setCartBounce] = useState(false);
  const [showRotateCue, setShowRotateCue] = useState(true);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isNavbarDrawerOpen, setIsNavbarDrawerOpen] = useState(false);
  const [isNewsletterPopupOpen, setIsNewsletterPopupOpen] = useState(false);
  const [heroImageIndex, setHeroImageIndex] = useState(0);

  const lookbookVideoRef = useRef<HTMLVideoElement | null>(null);
  const [activeLookbookCategory, setActiveLookbookCategory] = useState<LookbookCategory>('T-Shirts');
  const [lookbookClipIndex, setLookbookClipIndex] = useState<Record<LookbookCategory, number>>({
    'T-Shirts': 0,
    Hoodies: 0,
  });
  const [failedLookbookUrls, setFailedLookbookUrls] = useState<string[]>([]);

  const lookbookTracks = useMemo<Record<LookbookCategory, LookbookTrackConfig>>(() => {
    const isVideoAsset = (url?: string): url is string =>
      Boolean(
        url &&
          typeof url === 'string' &&
          (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url) || url.includes('lookbook_videos'))
      );

    const legacyBrokenMixkitUrl =
      'mixkit-fashion-model-posing-in-streetwear-outfit-39744-large.mp4';
    const customLookbookUrl =
      socialSettings?.lookbookVideoUrl &&
      !socialSettings.lookbookVideoUrl.includes(legacyBrokenMixkitUrl)
        ? socialSettings.lookbookVideoUrl.trim()
        : '';

    const published = products.filter((p) => p.status !== 'Draft');

    const pickFeaturedProduct = (
      primaryCategory: LookbookCategory,
      secondaryCategory?: Product['category']
    ): Product | null => {
      const primaryMatches = published.filter((p) => p.category === primaryCategory);
      const pool =
        primaryMatches.length > 0
          ? primaryMatches
          : secondaryCategory
            ? published.filter((p) => p.category === secondaryCategory)
            : [];

      if (pool.length === 0) return null;

      return [...pool].sort((a, b) => {
        const aHasVideo = (a.images || []).some(isVideoAsset) ? 1 : 0;
        const bHasVideo = (b.images || []).some(isVideoAsset) ? 1 : 0;
        const aScore =
          ((a.stock || 0) > 0 ? 10 : 0) +
          aHasVideo * 5 +
          (a.isNewArrival || a.isBestSeller ? 3 : 0) +
          Math.min((a.sales || 0) * 0.01, 2);
        const bScore =
          ((b.stock || 0) > 0 ? 10 : 0) +
          bHasVideo * 5 +
          (b.isNewArrival || b.isBestSeller ? 3 : 0) +
          Math.min((b.sales || 0) * 0.01, 2);
        return bScore - aScore;
      })[0];
    };

    const collectCategoryVideos = (
      primaryCategory: LookbookCategory,
      secondaryCategory?: Product['category']
    ): string[] =>
      published
        .filter(
          (p) =>
            p.category === primaryCategory ||
            (secondaryCategory ? p.category === secondaryCategory : false)
        )
        .flatMap((p) => (p.images || []).filter(isVideoAsset));

    const dedupeUrls = (urls: Array<string | undefined>): string[] => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const item of urls) {
        const clean = item?.trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          out.push(clean);
        }
      }
      return out;
    };

    const tshirtFeatured = pickFeaturedProduct('T-Shirts');
    const hoodieFeatured = pickFeaturedProduct('Hoodies', 'Sweaters');

    const tshirtCandidates = dedupeUrls([
      ...collectCategoryVideos('T-Shirts'),
      customLookbookUrl || undefined,
      'https://assets.mixkit.co/videos/41429/41429-720.mp4',
      'https://assets.mixkit.co/videos/50485/50485-720.mp4',
      'https://assets.mixkit.co/videos/41481/41481-720.mp4',
      'https://assets.mixkit.co/videos/13013/13013-720.mp4',
    ]);

    const hoodieCandidates = dedupeUrls([
      ...collectCategoryVideos('Hoodies', 'Sweaters'),
      'https://assets.mixkit.co/videos/13013/13013-720.mp4',
      'https://assets.mixkit.co/videos/50481/50481-720.mp4',
      'https://assets.mixkit.co/videos/43190/43190-720.mp4',
    ]);

    return {
      'T-Shirts': {
        category: 'T-Shirts',
        candidateUrls: tshirtCandidates,
        posterSrc: EDITORIAL_ASSETS.tshirtLookbookPoster,
        featuredProduct: tshirtFeatured,
        cycleClips: true,
      },
      Hoodies: {
        category: 'Hoodies',
        candidateUrls: hoodieCandidates,
        posterSrc: EDITORIAL_ASSETS.hoodieLookbookPoster,
        featuredProduct: hoodieFeatured,
        cycleClips: false,
      },
    };
  }, [products, socialSettings?.lookbookVideoUrl]);

  useEffect(() => {
    setLookbookClipIndex({ 'T-Shirts': 0, Hoodies: 0 });
    setFailedLookbookUrls([]);
  }, [socialSettings?.lookbookVideoUrl]);

  const activeLookbookTrack = lookbookTracks[activeLookbookCategory];
  const playableLookbookUrls = useMemo(
    () =>
      activeLookbookTrack.candidateUrls.filter((url) => !failedLookbookUrls.includes(url)),
    [activeLookbookTrack.candidateUrls, failedLookbookUrls]
  );

  const videoLoadError = playableLookbookUrls.length === 0;
  const rawClipIndex = lookbookClipIndex[activeLookbookCategory] || 0;
  const safeClipIndex =
    playableLookbookUrls.length > 0 ? rawClipIndex % playableLookbookUrls.length : 0;
  const videoSrc = !videoLoadError ? playableLookbookUrls[safeClipIndex] : '';
  const shouldLoopLookbookVideo =
    !activeLookbookTrack.cycleClips || playableLookbookUrls.length <= 1;
  const lookbookClipPosition =
    !videoLoadError && activeLookbookTrack.cycleClips && playableLookbookUrls.length > 1
      ? { current: safeClipIndex + 1, total: playableLookbookUrls.length }
      : null;

  const handleSelectLookbookCategory = useCallback((category: LookbookCategory) => {
    setActiveLookbookCategory(category);
    setLookbookClipIndex((prev) => ({ ...prev, [category]: 0 }));
    setFailedLookbookUrls([]);
  }, []);

  const handleLookbookVideoEnded = useCallback(() => {
    if (!activeLookbookTrack.cycleClips || playableLookbookUrls.length <= 1) return;
    setLookbookClipIndex((prev) => ({
      ...prev,
      [activeLookbookCategory]:
        ((prev[activeLookbookCategory] || 0) + 1) % playableLookbookUrls.length,
    }));
  }, [activeLookbookCategory, activeLookbookTrack.cycleClips, playableLookbookUrls.length]);

  const handleLookbookVideoError = useCallback(() => {
    if (!videoSrc) return;
    setFailedLookbookUrls((prev) => (prev.includes(videoSrc) ? prev : [...prev, videoSrc]));
  }, [videoSrc]);

  useEffect(() => {
    const video = lookbookVideoRef.current;
    if (!video || !videoSrc) return;

    video.muted = true;
    video.playsInline = true;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const playVideo = () => {
      video.play().catch(() => {
        // Autoplay force play blocked by browser policy
      });
    };

    playVideo();

    const handleInteraction = () => {
      if (video.paused) {
        playVideo();
      }
      document.removeEventListener('click', handleInteraction);
      document.removeEventListener('touchstart', handleInteraction);
    };

    document.addEventListener('click', handleInteraction);
    document.addEventListener('touchstart', handleInteraction);

    return () => {
      document.removeEventListener('click', handleInteraction);
      document.removeEventListener('touchstart', handleInteraction);
    };
  }, [videoSrc, activeLookbookCategory]);

  // Auto-hide rotate cue
  useEffect(() => {
    if (showRotateCue) {
      const timer = setTimeout(() => setShowRotateCue(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [showRotateCue]);

  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 400) {
        setShowBackToTop(true);
      } else {
        setShowBackToTop(false);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const [searchQuery, setSearchQuery] = useState('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('recentSearches');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const addRecentSearch = (query: string) => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) return;
    setRecentSearches(prev => {
      const filtered = prev.filter(q => q.toLowerCase() !== trimmed.toLowerCase());
      const updated = [trimmed, ...filtered].slice(0, 5);
      localStorage.setItem('recentSearches', JSON.stringify(updated));
      return updated;
    });
  };

  const clearRecentSearch = (query: string) => {
    setRecentSearches(prev => {
      const updated = prev.filter(q => q.toLowerCase() !== query.toLowerCase());
      localStorage.setItem('recentSearches', JSON.stringify(updated));
      return updated;
    });
  };

  const clearAllRecentSearches = () => {
    setRecentSearches([]);
    localStorage.removeItem('recentSearches');
  };
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [toasts, setToasts] = useState<{id: string, message: React.ReactNode | ((dismiss: () => void) => React.ReactNode), type?: 'default' | 'quickBuy'}[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [quickViewMediaTab, setQuickViewMediaTab] = useState<'photos' | '3d'>('photos');
  const [lastViewedProduct, setLastViewedProduct] = useState<Product | null>(null);

  useEffect(() => {
    setQuickViewMediaTab('photos');
  }, [quickViewProduct?.id]);

  useEffect(() => {
    const current = selectedProduct || quickViewProduct;
    if (current) {
      setLastViewedProduct(current);
    }
  }, [selectedProduct, quickViewProduct]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  const [zoomStyle, setZoomStyle] = useState<React.CSSProperties>({});
  const [supportTopic, setSupportTopic] = useState<string>('Shipping');
  const [openSupportAccordion, setOpenSupportAccordion] = useState<string | null>('Shipping');
  const [customizerProduct, setCustomizerProduct] = useState<string>('');
  const [customizerColor, setCustomizerColor] = useState<string>('#121214');
  const [customizerGraphic, setCustomizerGraphic] = useState<string>('ThreatX Shield');
  const [customizerText, setCustomizerText] = useState<string>('TERM_X');
  const [customizerTextColor, setCustomizerTextColor] = useState<string>('#0055ff');
  const [customizerPrintPosition, setCustomizerPrintPosition] = useState<'Chest' | 'Back'>('Chest');
  const [customizerActiveScale, setCustomizerActiveScale] = useState<number>(1);
  const [shopFilter, setShopFilter] = useState<string>(() => {
    try {
      return localStorage.getItem('shopFilter') || 'ALL';
    } catch {
      return 'ALL';
    }
  });
  const [colorFilter, setColorFilter] = useState<string>(() => {
    try {
      return localStorage.getItem('colorFilter') || '';
    } catch {
      return '';
    }
  });
  const [sizeFilter, setSizeFilter] = useState<string>(() => {
    try {
      return localStorage.getItem('sizeFilter') || '';
    } catch {
      return '';
    }
  });
  const [priceRange, setPriceRange] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('priceRange');
      return saved ? Number(saved) : 50000;
    } catch {
      return 50000;
    }
  });
  const [sortType, setSortType] = useState<string>(() => {
    try {
      return localStorage.getItem('sortType') || 'Newest';
    } catch {
      return 'Newest';
    }
  });
  const [pendingScroll, setPendingScroll] = useState<boolean>(false);
  const [compareList, setCompareList] = useState<Product[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [userPriceAlerts, setUserPriceAlerts] = useState<PriceAlert[]>([]);
  const [priceAlertModalProduct, setPriceAlertModalProduct] = useState<Product | null>(null);
  const [userRestockAlerts, setUserRestockAlerts] = useState<RestockAlert[]>([]);
  const [restockModalContext, setRestockModalContext] = useState<{ product: Product; size?: string; color?: string } | null>(null);
  const [guestRestockEmail, setGuestRestockEmail] = useState<string>(() => {
    try {
      return localStorage.getItem('restock_alert_email') || '';
    } catch {
      return '';
    }
  });
  const [firebaseAuthUser, setFirebaseAuthUser] = useState<{ uid: string; email: string | null; isAnonymous: boolean } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('shopFilter', shopFilter);
      localStorage.setItem('colorFilter', colorFilter);
      localStorage.setItem('sizeFilter', sizeFilter);
      localStorage.setItem('priceRange', String(priceRange));
      localStorage.setItem('sortType', sortType);
    } catch (e) {
      console.warn('Failed to save filters to localStorage', e);
    }
  }, [shopFilter, colorFilter, sizeFilter, priceRange, sortType]);

  const [fbtSelections, setFbtSelections] = useState<Record<string, boolean>>({});
  const [fbtSizes, setFbtSizes] = useState<Record<string, string>>({});

  const frequentlyBoughtTogether = useMemo(() => {
    if (!selectedProduct) return [];
    const selectedTags = selectedProduct.tags || [];
    
    // Find products matching tags
    const matchedByTags = products
      .filter(p => p.id !== selectedProduct.id && p.status === 'Published')
      .map(p => {
        const matchCount = (p.tags || []).filter(t => selectedTags.some(st => st.toLowerCase() === t.toLowerCase())).length;
        return { product: p, matchCount };
      })
      .filter(item => item.matchCount > 0)
      .sort((a, b) => b.matchCount - a.matchCount || Math.abs(a.product.price - selectedProduct.price) - Math.abs(b.product.price - selectedProduct.price));

    let suggested = matchedByTags.map(item => item.product);

    // If we need more to reach 2, fill with same category
    if (suggested.length < 2) {
      const spaceLeft = 2 - suggested.length;
      const fallbackItems = products
        .filter(p => p.id !== selectedProduct.id && p.category === selectedProduct.category && p.status === 'Published' && !suggested.some(s => s.id === p.id))
        .slice(0, spaceLeft);
      suggested = [...suggested, ...fallbackItems];
    }

    // If still under 2, fill with optional overall products
    if (suggested.length < 2) {
      const spaceLeft = 2 - suggested.length;
      const overallFallback = products
        .filter(p => p.id !== selectedProduct.id && p.status === 'Published' && !suggested.some(s => s.id === p.id))
        .slice(0, spaceLeft);
      suggested = [...suggested, ...overallFallback];
    }

    return suggested.slice(0, 2);
  }, [selectedProduct, products]);

  // Combined price calculated dynamically
  const fbtTotalPrice = useMemo(() => {
    if (!selectedProduct) return 0;
    let total = fbtSelections[selectedProduct.id] ? selectedProduct.price : 0;
    frequentlyBoughtTogether.forEach(p => {
      if (fbtSelections[p.id]) {
        total += p.price;
      }
    });
    return total;
  }, [selectedProduct, frequentlyBoughtTogether, fbtSelections]);

  // Effect to reset/set starting states of FBT items
  useEffect(() => {
    if (selectedProduct && frequentlyBoughtTogether.length > 0) {
      const initialSelections: Record<string, boolean> = {
        [selectedProduct.id]: true
      };
      const initialSizes: Record<string, string> = {
        [selectedProduct.id]: selectedSize || selectedProduct.sizes?.[0] || 'M'
      };
      
      frequentlyBoughtTogether.forEach(p => {
        initialSelections[p.id] = true;
        initialSizes[p.id] = p.sizes?.[0] || 'M';
      });
      
      setFbtSelections(initialSelections);
      setFbtSizes(initialSizes);
    } else {
      setFbtSelections({});
      setFbtSizes({});
    }
  }, [selectedProduct, frequentlyBoughtTogether]);

  const handleAddFbtToCart = () => {
    if (!selectedProduct) return;
    let addedCount = 0;
    
    // 1. Selected product
    if (fbtSelections[selectedProduct.id]) {
      const sizeToUse = selectedSize || selectedProduct.sizes?.[0] || 'M';
      const colorToUse = selectedColor || selectedProduct.colors?.[0] || 'Default';
      addToCart(selectedProduct, sizeToUse, colorToUse, selectedQuantity, false);
      addedCount++;
    }
    
    // 2. FBT suggestions
    frequentlyBoughtTogether.forEach(p => {
      if (fbtSelections[p.id]) {
        const sizeToUse = fbtSizes[p.id] || p.sizes?.[0] || 'M';
        const colorToUse = p.colors?.[0] || 'Default';
        addToCart(p, sizeToUse, colorToUse, 1, false);
        addedCount++;
      }
    });

    if (addedCount > 0) {
      showToast(`Group Purchase: Added ${addedCount} optimized items to your tactical rig!`);
    }
  };

  const toggleCompare = (product: Product) => {
    setCompareList(prev => {
      const isAlreadyAdded = prev.find(p => p.id === product.id);
      if (isAlreadyAdded) {
        return prev.filter(p => p.id !== product.id);
      }
      if (prev.length >= 3) {
        showToast('Comparison limit reached (Max 3 items)');
        return prev;
      }
      showToast(`${product.name} added to comparison`);
      return [...prev, product];
    });
  };
  
  // Dynamically update document <title> and meta tags based on current view, product, or category
  useDocumentMetadata(selectedProduct || quickViewProduct, shopFilter, currentView, socialSettings, products);
  
  const getColorHex = (colorName: string) => {
    const name = colorName.toLowerCase();
    if (name.includes('black') || name.includes('onyx')) return '#111111';
    if (name.includes('white')) return '#f8f9fa';
    if (name.includes('grey') || name.includes('gray')) return '#6c757d';
    if (name.includes('red')) return '#dc3545';
    if (name.includes('blue')) return '#0d6efd';
    if (name.includes('green')) return '#198754';
    if (name.includes('yellow')) return '#ffc107';
    return name; // Fallback to the name itself
  };

  // Checkout Form State
  const [checkoutStep, setCheckoutStep] = useState<number>(1);
  const [customerInfo, setCustomerInfo] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    billingAddress: '',
    city: '',
    zip: '',
    paymentMethod: 'bKash' as 'COD' | 'bKash' | 'Nagad' | 'Rocket' | 'Credit Card' | 'Debit Card',
    trxId: '',
    senderNumber: '',
    transactionScreenshot: '',
    isBillingSame: true,
    cardNumber: '',
    cardExpiry: '',
    cardCvc: '',
    notes: '',
    deliveryInstructions: '',
  });
  
  const [isUploadingScreenshot, setIsUploadingScreenshot] = useState(false);
  const [screenshotUploadProgress, setScreenshotUploadProgress] = useState(0);
  const [screenshotSize, setScreenshotSize] = useState('');
  const [screenshotName, setScreenshotName] = useState('');

  // Customer Verification States
  const [isPhoneVerified, setIsPhoneVerified] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [phoneVerifying, setPhoneVerifying] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [verifyingPhoneStr, setVerifyingPhoneStr] = useState<string>('');

  // Google Auth Diagnostics States
  const [isDiagnosticRunning, setIsDiagnosticRunning] = useState(false);
  const [diagnosticReport, setDiagnosticReport] = useState<{
    status: 'IDLE' | 'SUCCESS' | 'ERROR';
    code?: string;
    message?: string;
    stack?: string;
    authDomain?: string;
    currentOrigin?: string;
    checks: {
      authDomainPresent: boolean;
      domainMatch: boolean;
      isInIframe: boolean;
    };
  } | null>(null);
  const [showDiagnosticModal, setShowDiagnosticModal] = useState(false);

  // Chat State
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [activeChatEmail, setActiveChatEmail] = useState<string>('');
  const [isAiTyping, setIsAiTyping] = useState(false);
  const aiResponseTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastAiRequestTimeRef = useRef<number>(0);
  const aiRequestSeqRef = useRef<number>(0);

  // Admin & Security States
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [isTwoFactorStep, setIsTwoFactorStep] = useState(false);
  const [adminLogs, setAdminLogs] = useState<LogEntry[]>([]);
  const [adminUsersList, setAdminUsersList] = useState<AdminUser[]>([]);
  const [isSeedingAdmins, setIsSeedingAdmins] = useState(false);

  // Subscribe to persistent admins (Admin-only)
  useEffect(() => {
    if (!adminUser) {
      setAdminUsersList([]);
      return;
    }
    const unsubscribe = adminService.subscribeToAdmins((admins) => {
      setAdminUsersList(admins);
    }, true);
    return () => unsubscribe();
  }, [adminUser]);
  const [loginError, setLoginError] = useState('');

  // --- Chat Identity Helper ---
  const getOrCreateGuestChatId = () => {
    try {
      const existing = localStorage.getItem('street_threadx_guest_id');
      if (existing && /^guest_[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
        return existing;
      }
      const randomToken =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
          : `${Math.random().toString(36).substring(2, 11)}${Date.now().toString(36).slice(-5)}`;
      const freshId = `guest_${randomToken}`;
      localStorage.setItem('street_threadx_guest_id', freshId);
      return freshId;
    } catch {
      return 'guest_fallback01';
    }
  };

  const activeChatUid = firebaseAuthUser?.uid || auth.currentUser?.uid || null;
  const activeChatAuthEmail = firebaseAuthUser?.email || auth.currentUser?.email || '';

  const chatSessionId = useMemo(() => {
    if (activeChatUid) {
      return `user_${activeChatUid}`;
    }
    return getOrCreateGuestChatId();
  }, [activeChatUid]);

  const chatIdentity = useMemo(() => {
    if (activeChatAuthEmail) return activeChatAuthEmail;
    if (customerInfo.email) return customerInfo.email;
    return chatSessionId;
  }, [activeChatAuthEmail, customerInfo.email, chatSessionId]);

  // Sync Chat Sessions from Firestore (Admin)
  useEffect(() => {
    // ONLY admins should subscribe to the full list of sessions
    if (!adminUser) return;
    
    const unsubscribe = chatService.subscribeToSessions((sessions) => {
      setChatSessions(prev => {
        // We MUST merge the new session metadata with any existing messages we've loaded
        // This prevents the admin UI from "losing" the message history when a session updates
        return sessions.map(newSession => {
          const existing = prev.find(s => s.id === newSession.id);
          return {
            ...newSession,
            messages: (existing?.messages && existing.messages.length > 0) 
              ? existing.messages 
              : (newSession.messages || [])
          };
        });
      });
    });

    return () => {
      unsubscribe();
    };
  }, [adminUser]);

  // --- GOOGLE SIGN-IN & OAUTH DIAGNOSTIC INTROSPECTION ---
  useEffect(() => {
    const authDomain = firebaseConfig.authDomain;
    const currentOrigin = window.location.origin;

    console.group("%c🔒 Google Auth & Identity Verification Setup Check", "color: #0055ff; font-weight: bold; font-size: 13px;");
    console.log("%cThis automated diagnostic checks your Google Identity/Firebase alignment.", "color: #888;");
    
    if (!authDomain) {
      console.error("❌ DIAGNOSTIC FAILURE: 'authDomain' is missing or undeclared in resolved Firebase config!");
    } else {
      console.info(`%c1. Active Firebase authDomain: %c${authDomain}`, "color: #333; font-weight: bold;", "color: #0077ff; font-family: monospace;");
      console.info(`%c2. Host Client Origin: %c${currentOrigin}`, "color: #333; font-weight: bold;", "color: #0077ff; font-family: monospace;");

      const expectedJSOrigin = `https://${authDomain}`;
      const expectedRedirectURI = `https://${authDomain}/__/auth/handler`;

      console.log(
        `%c\n--- REQUIREMENTS FOR GOOGLE CLOUD CONSOLE ---` +
        `\nTo resolve 'Google Verification Failed' issues, your OAuth Web Client Credentials` +
        `\nin Google Cloud Console (https://console.cloud.google.com/) MUST exactly align:` +
        `\n\n📌 1. [Authorized JavaScript Origins] MUST contain:` +
        `\n   👉   ${expectedJSOrigin}` +
        `\n   👉   ${currentOrigin}` +
        `\n\n📌 2. [Authorized Redirect URIs] MUST contain:` +
        `\n   👉   ${expectedRedirectURI}` +
        `\n` +
        `\n💡 Note: Google utilizes internal referrer checks on Authorized Origins.` +
        `\nIf you initiate verification inside an iframe or local workspace environment,` +
        `\nmake sure both the parent container host and the iframe target domain are whitelist additions.`,
        "color: #111; line-height: 1.5; font-family: sans-serif;"
      );
    }
    console.groupEnd();
  }, []);

  // Initialize Firebase Auth & resolve pending mobile/in-app browser redirect logins
  useEffect(() => {
    getOrCreateGuestChatId();

    // Resolve any pending signInWithRedirect (triggered on Facebook/Instagram/WhatsApp WebViews or popup-blocked browsers)
    completeRedirectSignIn().then(({ user, context, error }) => {
      if (error) {
        showToast(`${error.title}: ${error.message}`);
        return;
      }
      if (user && user.email) {
        setCustomerInfo(prev => ({
          ...prev,
          name: prev.name || user.displayName || user.email!.split('@')[0],
          email: user.email!,
        }));
        setIsEmailVerified(true);
        if (context === 'checkout') {
          setIsCheckoutOpen(true);
          showToast(`Signed in as ${user.displayName || user.email}`);
        } else if (context === 'customer_login') {
          setCurrentView(ViewState.CUSTOMER_PROFILE);
          showToast(`Welcome back, ${user.displayName || user.email}`);
        } else if (context === 'admin_login') {
          if (isAuthorizedAdminUser(user)) {
            setAdminUser({
              id: user.uid,
              username: user.email,
              role: AdminRole.SUPER_ADMIN,
              lastLogin: new Date().toISOString(),
            });
            setCurrentView(ViewState.ADMIN_DASHBOARD);
          }
        }
      }
    });

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseAuthUser(user ? { uid: user.uid, email: user.email, isAnonymous: user.isAnonymous } : null);
      if (user && !user.isAnonymous && user.email) {
        setCustomerInfo(prev => ({
          ...prev,
          email: prev.email || user.email || '',
          name: prev.name || user.displayName || '',
        }));
      }
    });
    return () => unsubscribe();
  }, []);

  const loggedInCustomerEmail = customerInfo.email || (!firebaseAuthUser?.isAnonymous ? firebaseAuthUser?.email : '') || '';
  const activeRestockEmail = loggedInCustomerEmail || guestRestockEmail || '';

  useEffect(() => {
    if (!loggedInCustomerEmail) {
      setUserPriceAlerts([]);
      return;
    }
    const unsubscribe = priceAlertService.subscribeToUserPriceAlerts(loggedInCustomerEmail, setUserPriceAlerts);
    return () => unsubscribe();
  }, [loggedInCustomerEmail, firebaseAuthUser?.uid]);

  useEffect(() => {
    if (!activeRestockEmail) {
      setUserRestockAlerts([]);
      return;
    }
    const unsubscribe = restockAlertService.subscribeToUserRestockAlerts(activeRestockEmail, setUserRestockAlerts);
    return () => unsubscribe();
  }, [activeRestockEmail, firebaseAuthUser?.uid]);

  const triggerAiStylistReply = useCallback(
    (
      currentText: string,
      currentImage: string | undefined,
      targetSessionId: string,
      recentHistory: ChatMessage[] = []
    ) => {
      if (aiResponseTimeoutRef.current) {
        clearTimeout(aiResponseTimeoutRef.current);
      }

      const seqId = ++aiRequestSeqRef.current;
      setIsAiTyping(true);
      const currentIdentity = chatIdentity;

      aiResponseTimeoutRef.current = setTimeout(async () => {
        const now = Date.now();
        if (now - lastAiRequestTimeRef.current < 100) {
          if (seqId === aiRequestSeqRef.current) {
            setIsAiTyping(false);
          }
          return;
        }
        lastAiRequestTimeRef.current = now;

        const normalizedPrompt = currentText.trim().toLowerCase();
        const activeEmail = (customerInfo.email || auth.currentUser?.email || '').trim().toLowerCase();

        const matchedOrders = orders
          .filter((o) => {
            const matchesEmail = activeEmail && (o.customerEmail || '').toLowerCase() === activeEmail;
            const matchesMentionedId = o.id && normalizedPrompt.includes(o.id.toLowerCase());
            return matchesEmail || matchesMentionedId;
          })
          .slice(0, 5)
          .map((o) => ({
            id: o.id,
            status: o.status,
            total: o.total,
            trackingNumber: o.trackingNumber,
            carrierCurrentLocation: o.carrierCurrentLocation,
            carrierEta: o.carrierEta,
            itemsSummary: (o.orderItems || []).map((i) => `${i.name} x${i.quantity}`).join(', '),
          }));

        const focusedProductSource = selectedProduct || quickViewProduct || lastViewedProduct;
        const activeProductContext = focusedProductSource
          ? {
              id: focusedProductSource.id,
              name: focusedProductSource.name,
              price: focusedProductSource.price,
              category: focusedProductSource.category,
              stock: focusedProductSource.stock,
              sizes: focusedProductSource.sizes,
              colors: focusedProductSource.colors,
              description: focusedProductSource.description?.slice(0, 220),
            }
          : null;

        const storeConfig = {
          insideDhaka: socialSettings?.deliveryCharges?.insideDhaka ?? 70,
          outsideDhaka: socialSettings?.deliveryCharges?.outsideDhaka ?? 130,
          freeDeliveryThreshold: socialSettings?.deliveryCharges?.freeDeliveryThreshold ?? 3000,
          bkash: socialSettings?.merchantNumbers?.bKash || '01929667716',
          nagad: socialSettings?.merchantNumbers?.Nagad || socialSettings?.merchantNumbers?.bKash || '01929667716',
          rocket: socialSettings?.merchantNumbers?.Rocket || '',
        };

        try {
          if (normalizedPrompt === 'track order' || normalizedPrompt === 'track my order') {
            let reply = '';
            if (matchedOrders.length > 0) {
              const latest = matchedOrders[0];
              const trackingLine = latest.trackingNumber ? ` · Tracking ID: \`${latest.trackingNumber}\`` : '';
              const locLine = latest.carrierCurrentLocation ? ` · Location: **${latest.carrierCurrentLocation}**` : '';
              reply = `Latest order **#${latest.id}** is **${latest.status}**${locLine}${trackingLine}. You can also inspect live courier checkpoints in the **Track Order** tab!`;
            } else if (activeEmail) {
              reply = `I checked orders for **${activeEmail}**. Share your **Order ID** (e.g. \`ORD-...\`) or open the **Track Order** tab to pull up live shipment checkpoints!`;
            } else {
              reply = 'Please share your **Order ID** (e.g. `ORD-...`) or checkout email, and I will pull up your live tracking status right away!';
            }
            if (seqId !== aiRequestSeqRef.current) return;
            await handleSendMessage(reply, undefined, true, currentIdentity, targetSessionId, true);
            return;
          }

          if (normalizedPrompt === 'dhaka delivery time') {
            await handleSendMessage(
              `**Dhaka & Nationwide Delivery:**\n• **Inside Dhaka:** 24–48 hours (৳${storeConfig.insideDhaka})\n• **Outside Dhaka:** 2–4 business days via Steadfast / RedX (৳${storeConfig.outsideDhaka})\n• **Free Delivery:** Orders over ৳${storeConfig.freeDeliveryThreshold.toLocaleString()} ship free nationwide.`,
              undefined,
              true,
              currentIdentity,
              targetSessionId,
              true
            );
            return;
          }

          if (normalizedPrompt === 'size guide') {
            await handleSendMessage(
              `**STREET THREADX Oversized Fit Guide:**\n• **M:** Chest 42" · Length 27.5" (Relaxed)\n• **L:** Chest 44" · Length 28.5" (Drop-shoulder)\n• **XL:** Chest 46" · Length 29.5" (Boxy oversized)\n\nShare your height and preferred fit and I'll recommend your exact size!`,
              undefined,
              true,
              currentIdentity,
              targetSessionId,
              true
            );
            return;
          }

          if (normalizedPrompt === 'bkash / nagad help') {
            await handleSendMessage(
              `**bKash / Nagad Payment Help:**\n• **bKash:** \`${storeConfig.bkash}\`\n• **Nagad:** \`${storeConfig.nagad}\`\n\n1. Select **Send Money** or **Payment** to the number above.\n2. Enter your **TrxID** and sender phone number at checkout.\n3. Orders verify within minutes — share your Order ID or TrxID here if you need instant help.`,
              undefined,
              true,
              currentIdentity,
              targetSessionId,
              true
            );
            return;
          }

          if (normalizedPrompt === 'check availability') {
            const inStockCount = products.filter(p => p.stock > 0).length;
            const totalItems = products.reduce((acc, p) => acc + p.stock, 0);
            await handleSendMessage(
              `**Live Stock Update:**\nWe currently have **${inStockCount} unique styles** in stock, with **${totalItems} units** ready to ship immediately. Let me know which piece or size you're eyeing!`,
              undefined,
              true,
              currentIdentity,
              targetSessionId,
              true
            );
            return;
          }

          if (normalizedPrompt === 'quick returns') {
            await handleSendMessage(
              `**7-Day Return & Exchange Policy:**\n• **Window:** 7 days from delivery date.\n• **Condition:** Unworn, unwashed, original tags intact.\n• **Process:** Share your Order ID here and our team will arrange pickup or size swap.`,
              undefined,
              true,
              currentIdentity,
              targetSessionId,
              true
            );
            return;
          }

          const activeUserContext = {
            ...customerInfo,
            email: customerInfo.email || auth.currentUser?.email || '',
            name: customerInfo.name || auth.currentUser?.displayName || '',
          };

          const leanProducts = products.map(p => ({
            id: p.id,
            name: p.name,
            price: p.price,
            category: p.category,
            stock: p.stock,
            sizes: p.sizes,
            status: p.status,
            description: p.description?.substring(0, 200) || '',
            images: []
          })) as Product[];

          const agentContext: ChatAgentContext = {
            history: recentHistory.slice(-8).map((m) => ({
              text: m.text,
              isAdmin: m.isAdmin,
              timestamp: m.timestamp,
            })),
            activeProduct: activeProductContext,
            recentOrders: matchedOrders,
            storeConfig,
          };

          const aiResponse = await generateChatAgentResponse(
            currentText,
            leanProducts,
            activeUserContext,
            cart,
            currentImage,
            agentContext
          );
          if (seqId !== aiRequestSeqRef.current) return;
          await handleSendMessage(aiResponse, undefined, true, currentIdentity, targetSessionId, true);
        } catch (error: any) {
          console.warn("CORE_AI_NOTICE:", error);
          if (seqId !== aiRequestSeqRef.current) return;
          await handleSendMessage(
            "Thanks for reaching out! Ask about sizing, limited-edition drops, bKash/Nagad checkout, or order tracking anytime.",
            undefined,
            true,
            currentIdentity,
            targetSessionId,
            true
          );
        } finally {
          if (seqId === aiRequestSeqRef.current) {
            setIsAiTyping(false);
          }
          aiResponseTimeoutRef.current = null;
        }
      }, 200);
    },
    [chatIdentity, customerInfo, products, cart, orders, socialSettings, selectedProduct, quickViewProduct, lastViewedProduct]
  );

  useEffect(() => {
    return () => {
      if (aiResponseTimeoutRef.current) {
        clearTimeout(aiResponseTimeoutRef.current);
        aiResponseTimeoutRef.current = null;
      }
    };
  }, []);

  // Unified customer chat hook: preserves guest_{token} / user_{uid} scoping,
  // manages optimistic message delivery + retry queue, and tracks unread badges.
  const customerChat = useCustomerChat({
    sessionId: chatSessionId,
    identity: chatIdentity,
    customerName: customerInfo.name || auth.currentUser?.displayName || 'GUEST',
    senderId: auth.currentUser?.uid || chatSessionId || 'customer-1',
    isOpen: isChatOpen,
    isDisabled: Boolean(adminUser),
    onCustomerMessageSent: (text, image, targetSessionId, recentHistory) => {
      triggerAiStylistReply(text, image, targetSessionId, recentHistory);
    },
  });

  // Admin & automated bot message dispatcher
  const handleSendMessage = async (
    text: string,
    image?: string,
    isAdmin: boolean = false,
    targetEmail?: string,
    targetSessionId?: string,
    isBotReply: boolean = false
  ) => {
    if (!isAdmin) {
      await customerChat.sendMessage(text, image);
      return;
    }

    let sessionId = targetSessionId;
    const emailToUse = targetEmail;

    if (!sessionId) {
      if (emailToUse) {
        sessionId = emailToUse.replace(/[^a-zA-Z0-9_-]/g, '_');
      } else {
        console.error("SEND_SIGNAL_ABORTED: Cannot determine sessionId for admin message.");
        return;
      }
    }

    const newMessage: Omit<ChatMessage, 'id' | 'timestamp'> = {
      senderId: isBotReply ? 'ai-stylist' : 'admin-1',
      senderName: isBotReply ? 'Support Agent' : 'ADMIN',
      text,
      image,
      isAdmin: true
    };

    await chatService.sendMessage(sessionId, newMessage);
  };

  const handleRatingSubmit = async (rating: number, comment?: string) => {
    try {
      await chatService.submitRating(chatSessionId, rating, comment || '');
      
      // Satisfaction Agent automatic response after exactly 0.2 seconds (200 ms)
      setIsAiTyping(true);
      setTimeout(async () => {
        let csatReplyText = '';
        if (rating >= 4) {
          csatReplyText = `⭐ **CSAT Feedbacks Registered: ${rating}/5**\n\n**Satisfaction Stylist Desk:**\nThank you so much, **${customerInfo.name || 'GUEST'}**! We are deeply committed to absolute customer satisfaction. Your perfect score has been registered in our database! Wear your premium streetwear with pride! 💎🔥`;
        } else {
          csatReplyText = `⭐ **CSAT Feedbacks Registered: ${rating}/5**\n\n**Satisfaction Stylist Desk:**\nWe note your ${rating}/5 rating and apologize that your experience was less than perfect. Your concerns and comments: "${comment || 'N/A'}" have been logged to Firestore and escalated directly to our stylist support lead. We will reach out to you shortly to resolve this!`;
        }
        await handleSendMessage(csatReplyText, undefined, true, chatIdentity, chatSessionId, true);
        setIsAiTyping(false);
      }, 200); // 0.2 seconds instant follow-up!
    } catch (err) {
      console.error("CSAT_SUBMIT_ERROR:", err);
    }
  };

  const [orderComplete, setOrderComplete] = useState(false);
  const [lastEmailPreviewUrl, setLastEmailPreviewUrl] = useState<string>('');
  const [checkoutErrors, setCheckoutErrors] = useState<Record<string, string>>({});

  // Discount Code States
  const [discountCodes, setDiscountCodes] = useState<DiscountCode[]>([
    { id: '1', code: 'STREET20', type: 'PERCENTAGE', value: 20, usageCount: 0, isActive: true },
    { id: '2', code: 'WELCOME100', type: 'FIXED', value: 100, usageCount: 0, isActive: true },
    { id: '3', code: 'STREETMIN5000', type: 'PERCENTAGE', value: 15, usageCount: 0, isActive: true, minPurchase: 5000 },
    { id: '4', code: 'DRIFT30', type: 'PERCENTAGE', value: 30, usageCount: 0, isActive: true, expiryDate: '2023-01-01' },
    { id: '5', code: 'LIMITED5', type: 'PERCENTAGE', value: 25, usageCount: 5, usageLimit: 5, isActive: true },
    { id: '6', code: 'INACTIVE10', type: 'PERCENTAGE', value: 10, usageCount: 0, isActive: false },
  ]);
  const [appliedDiscount, setAppliedDiscount] = useState<DiscountCode | null>(null);
  const [discountInput, setDiscountInput] = useState('');
  const [discountError, setDiscountError] = useState('');

  // Review States
  const [reviews, setReviews] = useState<Review[]>([
    { id: '101', productId: '1', rating: 5, comment: "The quality of the fleece is insane. Best hoodie I own.", author: "ALEX_K", date: "2024-03-10", status: 'APPROVED' },
    { id: '102', productId: '1', rating: 4, comment: "Fit is perfect, definitely oversized.", author: "MARCUS_J", date: "2024-03-12", status: 'APPROVED' },
    { id: '103', productId: '2', rating: 5, comment: "Graphic is super sharp and the tee feels premium.", author: "ELENA_V", date: "2024-03-14", status: 'PENDING' },
  ]);
  const [newReviewAuthor, setNewReviewAuthor] = useState('');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewComment, setNewReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewSortType, setReviewSortType] = useState<'Recent' | 'Highest' | 'WithPhotos'>('Recent');
  const COMMENT_LIMIT = 500;
  const [expandedReviewImage, setExpandedReviewImage] = useState<string | null>(null);

  const handleCloseProductModal = useCallback(() => {
    setSelectedProduct(null);
    setSelectedImageIndex(0);
    setZoomStyle({});
  }, []);

  const handleCloseQuickView = useCallback(() => {
    setQuickViewProduct(null);
  }, []);

  const handleCloseDiagnosticModal = useCallback(() => {
    setShowDiagnosticModal(false);
  }, []);

  const handleCloseReviewImage = useCallback(() => {
    setExpandedReviewImage(null);
  }, []);

  useOverlayAccessibility({
    isOpen: Boolean(selectedProduct),
    onClose: handleCloseProductModal,
  });

  useOverlayAccessibility({
    isOpen: Boolean(quickViewProduct),
    onClose: handleCloseQuickView,
  });

  useOverlayAccessibility({
    isOpen: Boolean(showDiagnosticModal && diagnosticReport),
    onClose: handleCloseDiagnosticModal,
  });

  useOverlayAccessibility({
    isOpen: Boolean(expandedReviewImage),
    onClose: handleCloseReviewImage,
  });

  const [attachedImages, setAttachedImages] = useState<string[]>([]);
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const reviewVideoRef = useRef<HTMLVideoElement | null>(null);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      setCameraStream(stream);
      setIsWebcamActive(true);
      setTimeout(() => {
        if (reviewVideoRef.current) {
          reviewVideoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (err) {
      console.error("Failed to access camera:", err);
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    setIsWebcamActive(false);
  };

  const capturePhoto = () => {
    if (reviewVideoRef.current) {
      const video = reviewVideoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setAttachedImages(prev => [...prev, dataUrl]);
      }
    }
  };

  const handleReviewFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      Array.from(e.target.files).forEach(file => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setAttachedImages(prev => [...prev, reader.result as string]);
          }
        };
        reader.readAsDataURL(file);
      });
    }
  };

  const removeAttachedImage = (idxToRemove: number) => {
    setAttachedImages(prev => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const getRatingLabel = (rating: number) => {
    switch (rating) {
      case 1: return { text: 'Poor', color: 'text-red-500' };
      case 2: return { text: 'Fair', color: 'text-orange-500' };
      case 3: return { text: 'Good', color: 'text-yellow-600' };
      case 4: return { text: 'Very Good', color: 'text-blue-600' };
      case 5: return { text: 'Excellent', color: 'text-green-600' };
      default: return { text: '', color: '' };
    }
  };

  // Admin & Security States
  // currentView is defined at top

  // Deep linking logic for shared products and order tracking
  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#product=')) {
        const productId = hash.split('=')[1];
        const product = products.find(p => p.id === productId);
        if (product) {
          setSelectedProduct(product);
        }
      } else if (hash.startsWith('#track=') || hash.startsWith('#summary=')) {
        setCurrentView(ViewState.TRACK_ORDER);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [products]);

  // Google Analytics Initialization & Pageview Tracking
  useEffect(() => {
    const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID;
    if (measurementId) {
      ReactGA.initialize(measurementId);
    }
  }, []);

  useEffect(() => {
    ReactGA.send({ hitType: "pageview", page: `/${currentView.toLowerCase()}`, title: currentView });
  }, [currentView]);

  // Edge-Cached Inventory Sync via Cloudflare D1 (/api/products)
  useEffect(() => {
    let active = true;

    const loadCatalog = async () => {
      try {
        const result = await api.getProducts({ limit: 60 });
        if (!active) return;
        setProducts(result.products.length > 0 ? result.products : MOCK_PRODUCTS);
      } catch (err) {
        console.warn('Edge catalog fetch fallback:', err);
        if (!active) return;
        setProducts((prev) => (prev.length > 0 ? prev : MOCK_PRODUCTS));
      } finally {
        if (active) setIsProductsLoading(false);
      }
    };

    loadCatalog();

    return () => {
      active = false;
    };
  }, []);

  useOrderStatusNotifications({
    customerEmail: loggedInCustomerEmail,
    isEnabled: Boolean(loggedInCustomerEmail.trim()) && Boolean(firebaseAuthUser && !firebaseAuthUser.isAnonymous) && !adminUser,
    isDark,
    onTrackOrder: (orderId: string) => {
      const cleanId = orderId.replace(/^#/, '').trim();
      if (!cleanId) return;
      setQuickTrackRequest((prev) => ({ id: cleanId, seq: (prev?.seq || 0) + 1 }));
      window.location.hash = `track=${encodeURIComponent(cleanId)}`;
      setCurrentView(ViewState.TRACK_ORDER);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 100;
    const y = ((e.clientY - top) / height) * 100;
    setZoomStyle({
      transformOrigin: `${x}% ${y}%`,
      transform: 'scale(2.5)',
    });
  };

  const handleMouseLeaveZoom = () => {
    setZoomStyle({
      transformOrigin: 'center',
      transform: 'scale(1)',
    });
  };

  // Consolidated Navigation Logic
  const handleStoreNavigate = (filter: string, scroll: boolean = true) => {
    setShopFilter(filter);
    setColorFilter('');
    setCurrentView(ViewState.STORE);
    if (scroll) {
      setPendingScroll(true);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSupportNavigate = (topic: string) => {
    setSupportTopic(topic);
    setCurrentView(ViewState.SUPPORT);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminNavigate = () => {
    setShowLegacyAdminSuite(false);
    setCurrentView(ViewState.ADMIN_DASHBOARD);
    if (typeof window !== 'undefined' && !isAdminPath()) {
      try {
        window.history.pushState({}, '', '/admin');
      } catch {
        // Ignore history errors in sandboxed iframes
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Scroll Sync Effect
  useEffect(() => {
    if (pendingScroll && currentView === ViewState.STORE) {
      const el = document.getElementById('product-matrix');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setPendingScroll(false);
      }
    }
  }, [pendingScroll, currentView]);

  // Cart total calc
  const cartSubtotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const discountAmount = useMemo(() => {
    if (!appliedDiscount) return 0;
    if (appliedDiscount.type === 'PERCENTAGE') {
      return (cartSubtotal * appliedDiscount.value) / 100;
    }
    return appliedDiscount.value;
  }, [appliedDiscount, cartSubtotal]);
  const [shippingCost, setShippingCost] = useState(0);

  // Auto-calculate shipping
  useEffect(() => {
    if (cartSubtotal === 0) {
      setShippingCost(0);
      return;
    }
    
    // Logic: Free shipping over 5000
    if (cartSubtotal >= 5000) {
      setShippingCost(0);
    } else {
      // Basic rule: Dhaka = 80, Outside Dhaka = 150
      const city = (customerInfo.city || '').toLowerCase().trim();
      if (city === 'dhaka') {
        setShippingCost(80);
      } else if (city) {
        setShippingCost(150);
      } else {
        setShippingCost(0);
      }
    }
  }, [customerInfo.city, cartSubtotal]);

  const cartTax = (cartSubtotal - discountAmount) * 0.05;
  const cartTotal = Math.max(0, cartSubtotal - discountAmount + shippingCost + cartTax);

  const showToast = (message: React.ReactNode | ((dismiss: () => void) => React.ReactNode), type: 'default' | 'quickBuy' = 'default') => {
    const id = Math.random().toString(36).substr(2, 9);
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 5000);
  };

  const addToCart = (product: Product, size: string, color?: string, quantity: number = 1, shouldOpenCart: boolean = false, isSilentQuickBuy: boolean = false) => {
    if (!size) {
      showToast('Please select a size first.');
      return;
    }

    const variant = product.variants?.find(v => v.size === size && (color ? v.color === color : true));
    const maxStock = variant ? variant.stock : product.stock;

    const existingInCart = cart.find(item => item.id === product.id && item.selectedSize === size && item.selectedColor === color);
    const requestedQty = (existingInCart ? existingInCart.quantity : 0) + quantity;

    if (requestedQty > maxStock) {
      showToast(`Cannot add to cart. Only ${maxStock} items available in stock.`);
      return;
    }
    
    ReactGA.event({
      category: "Ecommerce",
      action: "add_to_cart",
      label: product.name,
      value: product.price
    });

    setAddToCartState('adding');
    
    setTimeout(() => {
      setCart(prev => {
        const existing = prev.find(item => item.id === product.id && item.selectedSize === size && item.selectedColor === color);
        if (existing) {
          return prev.map(item => item.id === product.id && item.selectedSize === size && item.selectedColor === color ? { ...item, quantity: item.quantity + quantity } : item);
        }
        return [...prev, { ...product, selectedSize: size, selectedColor: color, quantity }];
      });
      
      setAddToCartState('success');
      setCartBounce(true);
      setTimeout(() => setCartBounce(false), 500);

      setTimeout(() => {
        setAddToCartState('idle');
        if (isSilentQuickBuy) {
          showToast(
            (dismiss) => (
              <div className="flex flex-col gap-3 relative z-50">
                {/* Header with status & close trigger */}
                <div className="flex items-center justify-between">
                  <div className="font-black text-[10px] uppercase tracking-[0.2em] flex items-center gap-1.5 text-emerald-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    Asset Secured to Vault
                  </div>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      dismiss();
                    }}
                    className="text-zinc-500 hover:text-white transition-colors p-1 hover:bg-zinc-800/60 rounded"
                    title="Dismiss Notification"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {/* Product spec block */}
                <div className="text-xs text-zinc-300 font-normal flex items-center gap-3 bg-black/60 p-2.5 border border-emerald-500/10 rounded-lg">
                  <img loading="lazy" src={product.images?.[0] || 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&q=80&w=150'} className="w-12 h-12 object-cover rounded bg-zinc-900 border border-zinc-800 shrink-0" alt="" />
                  <div className="min-w-0 flex-1">
                    <div className="text-white font-black uppercase text-[10px] tracking-wider truncate block">{product.name}</div>
                    <div className="text-[9px] text-zinc-400 font-mono mt-1 flex flex-wrap items-center gap-1.5 uppercase tracking-wide">
                      <span>QTY: <strong className="text-zinc-200">{quantity}</strong></span>
                      <span className="text-zinc-600">&middot;</span>
                      <span>SIZE: <strong className="text-zinc-200">{size}</strong></span>
                      {color && (
                        <>
                          <span className="text-zinc-600">&middot;</span>
                          <span>COLOR: <strong className="text-zinc-200">{color}</strong></span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Interactive slide drawer toggle */}
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsCartOpen(true);
                    dismiss();
                  }}
                  className="py-2.5 px-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-black font-black uppercase tracking-[0.2em] text-[9px] rounded-lg transition-all flex justify-center items-center gap-2 cursor-pointer shadow-[0_4px_15px_rgba(16,185,129,0.2)] hover:shadow-[0_6px_20px_rgba(16,185,129,0.4)] transform active:scale-[0.98]"
                >
                  View Cart / Your Vault
                  <svg className="w-3.5 h-3.5 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </button>
              </div>
            ),
            'quickBuy'
          );
        } else if (shouldOpenCart) {
          setIsCartOpen(true);
          setSelectedProduct(null);
          setSelectedSize('');
          setSelectedColor('');
          setSelectedQuantity(1);
        }
      }, 1000);
    }, 600); // Simulate processing time for micro-interaction
  };

  const handleReorderItemsBatch = (items: OrderItem[], sourceLabel: string): boolean => {
    if (!items || items.length === 0) {
      showToast('No items found in this order to re-order.');
      return false;
    }

    const queuedQuantities = new Map<string, number>();
    cart.forEach((ci) => {
      const key = `${ci.id}::${ci.selectedSize}::${ci.selectedColor || ''}`;
      queuedQuantities.set(key, (queuedQuantities.get(key) || 0) + ci.quantity);
    });

    const additions: Array<{ product: Product; size: string; color?: string; quantity: number }> = [];
    const skippedItems: string[] = [];
    let cappedAnyQuantity = false;
    let totalAddedUnits = 0;
    let totalAddedValue = 0;

    for (const orderItem of items) {
      const product = products.find((p) => p.id === orderItem.productId);
      if (!product || product.status === 'Draft') {
        skippedItems.push(orderItem.name);
        continue;
      }

      const desiredSize = orderItem.variant?.size || product.sizes?.[0] || 'M';
      const desiredColor = orderItem.variant?.color || product.colors?.[0];

      const variant = product.variants?.find(
        (v) => v.size === desiredSize && (desiredColor ? v.color === desiredColor : true)
      );
      const maxStock = variant ? variant.stock : product.stock;

      const cartKey = `${product.id}::${desiredSize}::${desiredColor || ''}`;
      const alreadyInCartOrQueued = queuedQuantities.get(cartKey) || 0;
      const remainingStock = Math.max(0, maxStock - alreadyInCartOrQueued);

      if (remainingStock <= 0) {
        skippedItems.push(`${orderItem.name}${desiredSize ? ` (${desiredSize})` : ''}`);
        continue;
      }

      const desiredQty = Math.max(1, orderItem.quantity || 1);
      const qtyToAdd = Math.min(desiredQty, remainingStock);
      if (qtyToAdd < desiredQty) {
        cappedAnyQuantity = true;
      }

      queuedQuantities.set(cartKey, alreadyInCartOrQueued + qtyToAdd);
      additions.push({
        product,
        size: desiredSize,
        color: desiredColor,
        quantity: qtyToAdd,
      });
      totalAddedUnits += qtyToAdd;
      totalAddedValue += product.price * qtyToAdd;
    }

    if (additions.length === 0) {
      showToast(
        skippedItems.length > 0
          ? `Cannot re-order: ${skippedItems.slice(0, 3).join(', ')} currently out of stock or unavailable.`
          : 'No purchasable items available to re-order.'
      );
      return false;
    }

    setCart((prev) => {
      const next = [...prev];
      for (const entry of additions) {
        const idx = next.findIndex(
          (ci) =>
            ci.id === entry.product.id &&
            ci.selectedSize === entry.size &&
            ci.selectedColor === entry.color
        );
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: next[idx].quantity + entry.quantity,
          };
        } else {
          next.push({
            ...entry.product,
            selectedSize: entry.size,
            selectedColor: entry.color,
            quantity: entry.quantity,
          });
        }
      }
      return next;
    });

    setCartBounce(true);
    setTimeout(() => setCartBounce(false), 500);
    setIsCartOpen(true);

    ReactGA.event({
      category: 'Ecommerce',
      action: 'reorder_order',
      label: sourceLabel,
      value: totalAddedValue,
    });

    if (skippedItems.length > 0 || cappedAnyQuantity) {
      const skippedSummary =
        skippedItems.length > 0
          ? ` Unavailable/sold out: ${skippedItems.slice(0, 2).join(', ')}${skippedItems.length > 2 ? ` +${skippedItems.length - 2} more` : ''}.`
          : ' Quantities adjusted to live stock.';
      showToast(
        `Added ${totalAddedUnits} item${totalAddedUnits === 1 ? '' : 's'} from ${sourceLabel} to your cart.${skippedSummary}`
      );
    } else {
      showToast(
        `Added ${totalAddedUnits} item${totalAddedUnits === 1 ? '' : 's'} from ${sourceLabel} to your cart.`
      );
    }

    return true;
  };

  const handleReorderOrder = (order: Order): boolean => {
    return handleReorderItemsBatch(order.orderItems || [], `Order #${order.id}`);
  };

  const handleReorderItem = (item: OrderItem, orderId?: string): boolean => {
    return handleReorderItemsBatch(
      [item],
      orderId ? `Order #${orderId}` : item.name
    );
  };

  const removeFromCart = (id: string, size: string, color?: string) => {
    setCart(prev => prev.filter(item => !(item.id === id && item.selectedSize === size && item.selectedColor === color)));
  };

  const updateCartQuantity = (id: string, size: string, color: string | undefined, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id === id && item.selectedSize === size && item.selectedColor === color) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const validateField = (name: string, value: string) => {
    let error = '';
    switch (name) {
      case 'name':
        if (!value.trim()) error = 'Full name is required for delivery.';
        else if (value.trim().length < 2) error = 'Name must be at least 2 characters.';
        break;
      case 'email':
        if (value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          error = 'Please enter a valid email format (e.g., user@example.com).';
        }
        break;
      case 'phone':
        if (!value.trim()) error = 'Contact number is required.';
        else if (!/^\+?[\d\s-]{10,}$/.test(value)) error = 'Please enter a valid phone number (min 10 digits).';
        break;
      case 'address':
        if (!value.trim()) error = 'Shipping address is required.';
        else if (value.trim().length < 10) error = 'Please provide a more detailed address.';
        break;
      case 'city':
        if (!value.trim()) error = 'City is required.';
        break;
      case 'zip':
        if (!value.trim()) error = 'Zip Code is required.';
        else if (!/^\d{4,5}$/.test(value)) error = 'Invalid Zip Code.';
        break;
      case 'cardNumber':
        if (!value.trim()) error = 'Card Number is required.';
        else if (value.replace(/\s/g, '').length !== 16) error = 'Must be 16 digits.';
        break;
      case 'cardExpiry':
        if (!value.trim()) error = 'Expiry is required.';
        else if (!/^\d{2}\/\d{2}$/.test(value)) error = 'MM/YY format.';
        break;
      case 'cardCvc':
        if (!value.trim()) error = 'CVC is required.';
        else if (value.replace(/\D/g, '').length < 3) error = 'Min 3 digits.';
        break;
    }
    return error;
  };

  const handleCustomerInfoChange = (field: string, value: string | boolean) => {
    let formattedValue = value;
    if (field === 'phone' && typeof value === 'string') {
      const cleaned = ('' + value).replace(/\D/g, '');
      if (cleaned.length > 5) {
        formattedValue = cleaned.substring(0, 5) + '-' + cleaned.substring(5, 11);
      } else {
        formattedValue = cleaned;
      }
    } else if (field === 'cardNumber' && typeof value === 'string') {
      const cleaned = value.replace(/\D/g, '');
      const match = cleaned.match(/.{1,4}/g);
      formattedValue = match ? match.join(' ').substring(0, 19) : cleaned;
    } else if (field === 'cardExpiry' && typeof value === 'string') {
      const cleaned = value.replace(/\D/g, '');
      if (cleaned.length > 2) {
        formattedValue = cleaned.substring(0, 2) + '/' + cleaned.substring(2, 4);
      } else {
        formattedValue = cleaned;
      }
    } else if (field === 'cardCvc' && typeof value === 'string') {
      formattedValue = value.replace(/\D/g, '').substring(0, 4);
    }
    setCustomerInfo(prev => ({ ...prev, [field]: formattedValue }));
    if (typeof formattedValue === 'string') {
      const error = validateField(field, formattedValue);
      setCheckoutErrors(prev => ({
        ...prev,
        [field]: error
      }));
    }
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size (10MB max)
    if (file.size > 10 * 1024 * 1024) {
      alert("File is too large. Please select an image under 10MB.");
      return;
    }

    const formattedSize = file.size >= 1024 * 1024 
      ? (file.size / (1024 * 1024)).toFixed(2) + ' MB' 
      : (file.size / 1024).toFixed(0) + ' KB';
    setScreenshotSize(formattedSize);
    setScreenshotName(file.name);
    setScreenshotUploadProgress(0);
    setIsUploadingScreenshot(true);

    try {
      setScreenshotUploadProgress(35);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      });
      setScreenshotUploadProgress(100);
      setCustomerInfo(prev => ({ ...prev, transactionScreenshot: dataUrl }));
      setCheckoutErrors(prev => {
        const next = { ...prev };
        delete next.transactionScreenshot;
        return next;
      });
      setIsUploadingScreenshot(false);
      if (e.target) e.target.value = '';
    } catch (error) {
      console.warn('Screenshot processing error:', error);
      setIsUploadingScreenshot(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleNextCheckoutStep = () => {
    const errors: Record<string, string> = {};
    
    if (checkoutStep === 1) {
      const nameError = validateField('name', customerInfo.name);
      if (nameError) errors.name = nameError;
      
      const emailError = validateField('email', customerInfo.email);
      if (emailError) errors.email = emailError;
      
      const phoneError = validateField('phone', customerInfo.phone);
      if (phoneError) errors.phone = phoneError;
      
      const addressError = validateField('address', customerInfo.address);
      if (addressError) errors.address = addressError;
      
      const cityError = validateField('city', customerInfo.city);
      if (cityError) errors.city = cityError;
    }

    if (checkoutStep === 2) {
      if (['bKash', 'Nagad', 'Rocket', 'COD'].includes(customerInfo.paymentMethod)) {
        if (!customerInfo.senderNumber.trim()) errors.senderNumber = 'Sender number is required for verification.';
        if (!customerInfo.trxId.trim()) errors.trxId = 'Transaction ID is required for verification.';
      }

      if (['Credit Card', 'Debit Card'].includes(customerInfo.paymentMethod)) {
        const cnError = validateField('cardNumber', customerInfo.cardNumber);
        if (cnError) errors.cardNumber = cnError;
        const ceError = validateField('cardExpiry', customerInfo.cardExpiry);
        if (ceError) errors.cardExpiry = ceError;
        const cvcError = validateField('cardCvc', customerInfo.cardCvc);
        if (cvcError) errors.cardCvc = cvcError;
      }
    }

    if (Object.keys(errors).length > 0) {
      setCheckoutErrors(errors);
      // Focus first error
      const firstError = Object.keys(errors)[0];
      const el = document.getElementById(`checkout-${firstError}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
      return;
    }

    setCheckoutErrors({});
    setCheckoutStep(prev => prev + 1);
  };

  const handleApplyDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    setDiscountError('');
    if (!discountInput.trim()) {
      setDiscountError('EMPTY');
      return;
    }

    const code = discountCodes.find(c => c.code.toUpperCase() === discountInput.toUpperCase());
    
    if (!code) {
      setDiscountError(`INVALID:${discountInput.toUpperCase()}`);
      return;
    }

    if (!code.isActive) {
      setDiscountError(`INACTIVE:${code.code}`);
      return;
    }

    if (code.minPurchase && cartSubtotal < code.minPurchase) {
      setDiscountError(`MIN_PURCHASE:${code.code}:${code.minPurchase}:${cartSubtotal}`);
      return;
    }

    if (code.usageLimit && code.usageCount >= code.usageLimit) {
      setDiscountError(`USAGE_LIMIT:${code.code}`);
      return;
    }

    if (code.expiryDate && new Date(code.expiryDate) < new Date()) {
      setDiscountError(`EXPIRED:${code.code}:${code.expiryDate}`);
      return;
    }

    setAppliedDiscount(code);
    setDiscountInput('');
    setDiscountError('');
  };

  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const handleStripeCheckout = async () => {
    setIsProcessingPayment(true);
    
    try {
      const response = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          items: cart,
          customerEmail: customerInfo.email,
          shippingCost,
        }),
      });

      const data = await response.json();
      if (data.url) {
        if (data.url.includes('checkout=success')) {
          // Simulate processing time for a premium gateway feel
          showToast("Initiating Secure Payment Gateway...");
          setTimeout(() => {
            showToast("Verifying Transaction Integrity...");
            setTimeout(() => {
              showToast("Payment Authorized Successfully.");
              executeOrderLogic(true); // true means advance already paid via gateway
              setIsProcessingPayment(false);
            }, 1200);
          }, 800);
        } else {
          window.location.href = data.url;
        }
      } else {
        showToast(data.message || "Gateway connection failed. Please retry.");
        setIsProcessingPayment(false);
      }
    } catch (error) {
      console.error("Payment error:", error);
      showToast("An error occurred during gateway communication.");
      setIsProcessingPayment(false);
    }
  };

  const resetCheckoutAndCart = () => {
    setCart([]);
    setIsCheckoutOpen(false);
    setOrderComplete(false);
    setIsCartOpen(false);
    setCheckoutStep(1);
    setLastEmailPreviewUrl('');
    setCustomerInfo({
      name: '',
      email: '',
      phone: '',
      address: '',
      billingAddress: '',
      city: '',
      zip: '',
      paymentMethod: 'bKash',
      trxId: '',
      senderNumber: '',
      transactionScreenshot: '',
      isBillingSame: true,
      cardNumber: '',
      cardExpiry: '',
      cardCvc: '',
      notes: '',
      deliveryInstructions: '',
    });
  };

  const handleFinalCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (customerInfo.paymentMethod === 'Credit Card' || customerInfo.paymentMethod === 'Debit Card') {
      handleStripeCheckout();
      return;
    }

    executeOrderLogic(false);
  };

  const executeOrderLogic = (isAdvanceAlreadyPaid: boolean = false) => {
    // Decision logic for advance payment
    const isCOD = customerInfo.paymentMethod === 'COD';
    
    // bKash/Nagad/Rocket/Cards: 50% Advance
    // COD: 150 BDT Advance (Delivery Charge)
    const advancePaid = isCOD ? 150 : Math.ceil(cartTotal * 0.5);
    const dueAmount = Math.max(0, cartTotal - advancePaid);
    
    // If paid via Card Gateway, it's already verified.
    // If MFS or COD, it needs manual verification.
    const finalPaymentStatus = isAdvanceAlreadyPaid ? 'ADVANCE_VERIFIED' : 'PENDING_ADVANCE';
    
    // Create new order
    const newOrder: Order = {
      id: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
      customerName: customerInfo.name,
      customerEmail: customerInfo.email,
      date: new Date().toISOString().split('T')[0],
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      total: cartTotal,
      subtotal: cartSubtotal,
      discount: discountAmount,
      status: 'PENDING',
      paymentStatus: finalPaymentStatus,
      paymentMethod: customerInfo.paymentMethod,
      ...(['bKash', 'Nagad', 'Rocket', 'COD'].includes(customerInfo.paymentMethod) && {
        transactionId: customerInfo.trxId,
        senderNumber: customerInfo.senderNumber,
        transactionScreenshot: customerInfo.transactionScreenshot
      }),
      ...(['Credit Card', 'Debit Card'].includes(customerInfo.paymentMethod) && {
        transactionId: `TXN-STR-${Math.floor(100000 + Math.random() * 900000)}`
      }),
      advancePaid: advancePaid,
      dueAmount: dueAmount,
      notes: customerInfo.notes,
      deliveryInstructions: customerInfo.deliveryInstructions,
      isEmailVerified: isEmailVerified,
      isPhoneVerified: isPhoneVerified,
      items: cart.reduce((acc, item) => acc + item.quantity, 0),
      orderItems: cart.map(item => ({
        productId: item.id,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        variant: { size: item.selectedSize, color: 'Default' }
      })),
      shippingAddress: `${customerInfo.address}, ${customerInfo.city}`,
      billingAddress: customerInfo.isBillingSame ? `${customerInfo.address}, ${customerInfo.city}` : `${customerInfo.billingAddress}, ${customerInfo.city}`
    };

    // Order Processing Unit
    const processOrder = async () => {
      try {
        setLoginError('UPLINK_STABLE: SUBMITTING ORDER...'); // Reusing login error as a status indicator briefly
        
        // Submit order atomically to Cloudflare D1 (/api/orders)
        const paymentMethodSafe: 'bKash' | 'Nagad' | 'Rocket' | 'COD' =
          customerInfo.paymentMethod === 'Nagad' ||
          customerInfo.paymentMethod === 'Rocket' ||
          customerInfo.paymentMethod === 'COD'
            ? customerInfo.paymentMethod
            : 'bKash';

        const edgeRes = await api.createOrder({
          customer_name: customerInfo.name,
          phone: customerInfo.phone,
          address: `${customerInfo.address}, ${customerInfo.city}`,
          delivery_zone: customerInfo.city.toLowerCase().includes('dhaka') ? 'DHAKA' : 'OUTSIDE_DHAKA',
          payment_method: paymentMethodSafe,
          transaction_id: (customerInfo.trxId || '').trim().toUpperCase(),
          advance_paid: advancePaid,
          items: cart.map((item) => ({
            productId: item.id,
            quantity: item.quantity,
            selectedSize: item.selectedSize || 'L',
            selectedColor: item.selectedColor || 'Default',
          })),
        });
        newOrder.id = edgeRes.id;

        // Send order confirmation email asynchronously only if email is provided
        if (newOrder.customerEmail && newOrder.customerEmail.trim()) {
          fetch('/api/send-order-confirmation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ order: newOrder })
          })
          .then(res => res.json())
          .then(data => {
            if (data && data.previewUrl) {
              setLastEmailPreviewUrl(data.previewUrl);
              console.log("Automated confirmation email triggered successfully! Preview URL:", data.previewUrl);
            }
          })
          .catch(err => console.error('Failed to trigger confirmation email', err));
        }

        // Update customer records if email is provided
        if (customerInfo.email && customerInfo.email.trim()) {
          const existing = customers.find(c => c.email.toLowerCase() === customerInfo.email.toLowerCase());
          if (existing) {
            await updateCustomer(existing.id, {
              totalSpent: existing.totalSpent + cartTotal,
              orders: existing.orders + 1,
              lastSeen: new Date().toISOString(),
              isEmailVerified: isEmailVerified || existing.isEmailVerified,
              isPhoneVerified: isPhoneVerified || existing.isPhoneVerified,
              phone: customerInfo.phone || existing.phone
            });
          } else {
            const newCustomer: Customer = {
              id: Math.random().toString(36).substr(2, 9),
              name: customerInfo.name,
              email: customerInfo.email,
              phone: customerInfo.phone,
              address: customerInfo.address,
              city: customerInfo.city,
              zip: customerInfo.zip,
              totalSpent: cartTotal,
              orders: 1,
              lastSeen: new Date().toISOString(),
              isEmailVerified: isEmailVerified,
              isPhoneVerified: isPhoneVerified
            };
            await saveCustomerToFirestore(newCustomer);
          }
        }

        if (appliedDiscount) {
          setDiscountCodes(prev => prev.map(c => c.id === appliedDiscount.id ? { ...c, usageCount: c.usageCount + 1 } : c));
        }

        setOrderComplete(true);
        setAppliedDiscount(null);
        setLoginError('');
        
        ReactGA.event({
          category: "Ecommerce",
          action: "purchase",
          value: cartTotal,
          label: newOrder.id
        });
        
        setTimeout(() => {
          // Fallback auto-reset if the customer hasn't exited manually
          resetCheckoutAndCart();
        }, 15000);
      } catch (err: any) {
        console.error("CRITICAL_ORDER_FAILURE:", err);
        setLoginError(`ORDER_ERROR: ${err.message || 'DATABASE_SYNC_FAILED'}`);
        // Keep checkout open so they can try again or see error
      }
    };

    processOrder();
  };

  const handleGoogleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginError === 'Connecting to Google...') return;
    setLoginError('Connecting to Google...');
    try {
      const user = await signInWithGoogle({ context: 'admin_login', allowRedirectFallback: true });
      if (!user) {
        setLoginError('Redirecting to Google Sign-In...');
        return;
      }
      
      // Look up logged in Google user's email against the Admins list in Firestore or strict AdminGuard policy
      const mappedAdmin = user.emailVerified
        ? adminUsersList.find(u => u.username.toLowerCase() === user.email?.toLowerCase())
        : undefined;

      if (mappedAdmin || isAuthorizedAdminUser(user)) {
        const finalUser: AdminUser = {
          id: user.uid,
          username: mappedAdmin ? mappedAdmin.username : (user.email || 'Admin'),
          role: mappedAdmin ? mappedAdmin.role : AdminRole.SUPER_ADMIN,
          lastLogin: new Date().toISOString()
        };
        setAdminUser(finalUser);
        setCurrentView(ViewState.ADMIN_DASHBOARD);
        setLoginError('');
        setAdminLogs(p => [{ 
          id: Math.random().toString(36).substr(2, 9), 
          timestamp: new Date().toLocaleTimeString(), 
          user: finalUser.username, 
          action: 'SESSION_INIT', 
          role: finalUser.role 
        }, ...p]);
      } else {
        setLoginError('Access denied: This Google account is not authorized for admin access.');
        await logOut();
      }
    } catch (err: any) {
      console.error(err);
      const friendly = getFriendlyAuthError(err);
      setLoginError(`${friendly.title}: ${friendly.message}`);
    }
  };

  // Customer Verifications
  const handleVerifyEmailWithGoogle = async () => {
    try {
      const user = await signInWithGoogle({
        context: 'checkout',
        allowRedirectFallback: true,
      });

      if (!user) {
        showToast('Redirecting to Google Sign-In...');
        return;
      }

      if (user.email) {
        setCustomerInfo(prev => ({ ...prev, email: user.email!, name: user.displayName || prev.name }));
        setIsEmailVerified(true);
        showToast('Email Verified via Google');
      } else {
        showToast('Google verification failed: Missing Email');
      }
    } catch (error: any) {
      const friendly = getFriendlyAuthError(error);
      showToast(`${friendly.title}: ${friendly.message}`);
    }
  };

  const handleGoogleAuthDiagnostics = async () => {
    if (isDiagnosticRunning) return;
    setIsDiagnosticRunning(true);
    setShowDiagnosticModal(true);
    
    const authDomain = firebaseConfig.authDomain;
    const currentOrigin = window.location.origin;
    let isInIframe = false;
    try {
      isInIframe = window.self !== window.top;
    } catch (e) {
      isInIframe = true;
    }

    const initialReport = {
      status: 'IDLE' as const,
      authDomain,
      currentOrigin,
      checks: {
        authDomainPresent: !!authDomain,
        domainMatch: isAuthorizedAppDomain(window.location.hostname),
        isInIframe
      }
    };
    setDiagnosticReport(initialReport);

    console.group("%c⚡ Interactive Google Auth Diagnostic Sequence Started", "color: #ff9900; font-weight: bold; font-size: 13px;");
    console.info("Target Auth Domain: ", authDomain);
    console.info("Host Client Origin: ", currentOrigin);
    console.info("Iframe Sandbox Context: ", isInIframe ? "YES (Sandbox Restricted)" : "NO (Direct Root Context)");

    try {
      const user = await signInWithGoogle();
      console.log("Diagnostic Google Sign-In SUCCESS:", user);
      setDiagnosticReport({
        ...initialReport,
        status: 'SUCCESS',
        message: 'Google Sign-In completed flawlessly. The current origin is properly authorized and secure!'
      });
      console.groupEnd();
    } catch (err: any) {
      console.error("DIAGNOSTIC EXCEPTION CAUGHT:", err);
      console.error("Error Code: ", err?.code);
      console.error("Error Message: ", err?.message);
      console.error("Error Full Stack Trace: ", err?.stack);

      setDiagnosticReport({
        ...initialReport,
        status: 'ERROR',
        code: err?.code || 'UNKNOWN_CODE',
        message: err?.message || 'Verification flow crashed or was blocked.',
        stack: err?.stack || 'No stack trace captured.'
      });
      console.groupEnd();
    } finally {
      setIsDiagnosticRunning(false);
    }
  };

  const handleSendPhoneOtp = async () => {
    if (!customerInfo.phone) {
      const toasts = [{id: Math.random().toString(), message: 'Please enter phone number'}];
      setToasts(toasts);
      return;
    }
    
    // Auto-detect if Bangladesh number is missing +88
    let formattedPhone = customerInfo.phone;
    if (formattedPhone.startsWith('01') && formattedPhone.length === 11) {
      formattedPhone = '+88' + formattedPhone;
    }

    try {
      setVerifyingPhoneStr('Sending OTP...');
      setPhoneVerifying(true);
      const appVerifier = setupRecaptcha('recaptcha-container');
      const confirmation = await signInWithPhone(formattedPhone, appVerifier);
      setConfirmationResult(confirmation);
      const toasts = [{id: Math.random().toString(), message: 'OTP code sent!'}];
      setToasts(toasts);
    } catch (error) {
      console.error(error);
      const toasts = [{id: Math.random().toString(), message: 'Failed to send OTP. Ensure number is correct.'}];
      setToasts(toasts);
    } finally {
      setVerifyingPhoneStr('');
      setPhoneVerifying(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (!confirmationResult || !verificationCode) return;
    try {
      setVerifyingPhoneStr('Verifying Code...');
      setPhoneVerifying(true);
      await confirmationResult.confirm(verificationCode);
      setIsPhoneVerified(true);
      setVerificationCode('');
      setConfirmationResult(null);
      const toasts = [{id: Math.random().toString(), message: 'Phone Number Verified'}];
      setToasts(toasts);
    } catch (error) {
      console.error(error);
      const toasts = [{id: Math.random().toString(), message: 'Invalid OTP Code'}];
      setToasts(toasts);
    } finally {
      setVerifyingPhoneStr('');
      setPhoneVerifying(false);
    }
  };

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('VALIDATING CREDENTIALS...');
    setTimeout(() => {
      let foundUser = adminUsersList.find(u => u.username === adminUsername && u.password === adminPassword);
      
      // Fallback static check if Firestore sync failed
      if (!foundUser) {
        const fallbacks = [
          { id: 'admin-main', username: 'admin', role: AdminRole.SUPER_ADMIN, lastLogin: 'System', password: 'admin7788' },
          { id: 'root-main', username: 'root', role: AdminRole.SUPER_ADMIN, lastLogin: 'System', password: 'root123' },
          { id: 'bb-main', username: 'bb6446', role: AdminRole.SUPER_ADMIN, lastLogin: 'System', password: 'bb6446' }
        ];
        const staticMatch = fallbacks.find(u => u.username === adminUsername && u.password === adminPassword);
        if (staticMatch) foundUser = staticMatch;
      }

      if (foundUser) {
        const userToSet = { ...foundUser, lastLogin: new Date().toISOString() };
        setAdminUser(userToSet);
        setCurrentView(ViewState.ADMIN_DASHBOARD);
        setLoginError('');
        setAdminUsername('');
        setAdminPassword('');
        setAdminLogs(p => [{ id: Math.random().toString(36).substr(2, 9), timestamp: new Date().toLocaleTimeString(), user: userToSet.username, action: 'SESSION_INIT', role: userToSet.role }, ...p]);
      } else {
        setLoginError('ACCESS DENIED: INVALID CREDENTIALS');
      }
    }, 500);
  };



  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct || !customerInfo?.name || !newReviewComment) return;
    
    setIsSubmittingReview(true);
    setTimeout(() => {
      const newReview: Review = {
        id: Math.random().toString(36).substr(2, 9),
        productId: selectedProduct.id,
        rating: newReviewRating,
        comment: newReviewComment,
        author: customerInfo.name.toUpperCase().replace(/\s/g, '_'),
        date: new Date().toISOString().split('T')[0],
        status: 'PENDING',
        images: attachedImages.length > 0 ? attachedImages : undefined
      };
      setReviews(prev => [newReview, ...prev]);
      setNewReviewComment('');
      setNewReviewRating(5);
      setAttachedImages([]);
      stopCamera();
      setIsSubmittingReview(false);
    }, 600);
  };

  const approvedProductReviews = useMemo(() => {
    if (!selectedProduct) return [];
    return reviews.filter(r => r.productId === selectedProduct.id && r.status === 'APPROVED');
  }, [reviews, selectedProduct]);

  const photoReviewsCount = useMemo(() => {
    return approvedProductReviews.filter(r => Array.isArray(r.images) && r.images.length > 0).length;
  }, [approvedProductReviews]);

  const filteredReviews = useMemo(() => {
    return [...approvedProductReviews].sort((a, b) => {
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (reviewSortType === 'WithPhotos') {
        const aHasPhotos = Array.isArray(a.images) && a.images.length > 0 ? 1 : 0;
        const bHasPhotos = Array.isArray(b.images) && b.images.length > 0 ? 1 : 0;
        if (bHasPhotos !== aHasPhotos) return bHasPhotos - aHasPhotos;
        if (bHasPhotos && aHasPhotos) {
          const photoCountDiff = (b.images?.length || 0) - (a.images?.length || 0);
          if (photoCountDiff !== 0) return photoCountDiff;
        }
        return dateDiff !== 0 ? dateDiff : b.rating - a.rating;
      }
      if (reviewSortType === 'Highest') {
        return b.rating !== a.rating ? b.rating - a.rating : dateDiff;
      }
      return dateDiff !== 0 ? dateDiff : b.rating - a.rating;
    });
  }, [approvedProductReviews, reviewSortType]);

  const averageRating = useMemo(() => {
    if (approvedProductReviews.length === 0) return 0;
    return approvedProductReviews.reduce((acc, r) => acc + r.rating, 0) / approvedProductReviews.length;
  }, [approvedProductReviews]);

  const getProductRatingDetails = (productId: string) => {
    const prodReviews = reviews.filter(r => r.productId === productId && r.status === 'APPROVED');
    if (prodReviews.length > 0) {
      const totalRating = prodReviews.reduce((sum, r) => sum + r.rating, 0);
      const avg = totalRating / prodReviews.length;
      return {
        average: avg,
        count: prodReviews.length,
        hasRealReviews: true
      };
    } else {
      let seed = 0;
      for (let i = 0; i < productId.length; i++) {
        seed += productId.charCodeAt(i);
      }
      const average = 4.2 + (seed % 8) * 0.1;
      const count = 8 + (seed % 35);
      return {
        average,
        count,
        hasRealReviews: false
      };
    }
  };

  const filteredProducts = useMemo(() => {
    let result = products;
    
    // 1. Navigation / Category Filter
    if (shopFilter === 'NEW_ARRIVALS') {
      result = result.filter(p => p.isNewArrival);
    } else if (shopFilter === 'BEST_SELLERS') {
      // Basic mock logic for best sellers (e.g. mock sales)
      result = result.filter(p => (p.sales || 0) > 10 || p.isNewArrival); 
    } else if (shopFilter === 'LIMITED_EDITION') {
      result = result.filter(p => p.stock < 20);
    } else if (shopFilter === 'ESSENTIALS') {
      result = result.filter(p => p.tags?.includes('essential'));
    } else if (['Hoodies', 'T-Shirts', 'Accessories', 'Sweaters'].includes(shopFilter)) {
      result = result.filter(p => p.category === shopFilter);
    }
    
    // 2. Attribute Filters
    if (colorFilter) result = result.filter(p => p.colors.includes(colorFilter));
    if (sizeFilter) result = result.filter(p => p.sizes.includes(sizeFilter));
    
    // 3. Price Filter
    result = result.filter(p => p.price <= priceRange);
    
    // 4. Status Filter
    result = result.filter(p => p.status === 'Published');
    
    // 5. Sorting
    switch (sortType) {
      case 'Price (Low to High)':
        result.sort((a, b) => a.price - b.price);
        break;
      case 'Price (High to Low)':
        result.sort((a, b) => b.price - a.price);
        break;
      case 'Best Selling':
      case 'Popularity':
        result.sort((a, b) => (b.sales || 0) - (a.sales || 0));
        break;
      case 'Newest':
      default:
        // Sort by date if available, otherwise by new arrival status
        result.sort((a, b) => {
          if (a.createdAt && b.createdAt) {
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
          }
          return (b.isNewArrival ? 1 : 0) - (a.isNewArrival ? 1 : 0);
        });
        break;
    }
    
    return result;
  }, [products, shopFilter, colorFilter, sizeFilter, priceRange, sortType]);

  // Support content is rendered via components/views/SupportView.tsx

  const toggleWishlist = (product: Product) => {
    setWishlist(prev => {
      const exists = prev.find(p => p.id === product.id);
      if (exists) {
        showToast('Removed from Wishlist');
        return prev.filter(p => p.id !== product.id);
      } else {
        showToast('Added to Wishlist');
        return [...prev, product];
      }
    });
  };

  const shareOnSocial = (platform: 'facebook' | 'twitter' | 'pinterest') => {
    if (!selectedProduct) return;
    const baseUrl = window.location.origin + window.location.pathname;
    const deepLinkUrl = `${baseUrl}#product=${selectedProduct.id}`;
    const text = `Check out the ${selectedProduct.name} from STREET THREADX.`;
    const image = selectedProduct.images[0];
    let shareUrl = '';
    switch (platform) {
      case 'facebook': shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(deepLinkUrl)}`; break;
      case 'twitter': shareUrl = `https://twitter.com/intent/tweet?url=${encodeURIComponent(deepLinkUrl)}&text=${encodeURIComponent(text)}`; break;
      case 'pinterest': shareUrl = `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(deepLinkUrl)}&media=${encodeURIComponent(image)}&description=${encodeURIComponent(text)}`; break;
    }
    window.open(shareUrl, 'share-dialog', 'width=600,height=450');
  };

  const hasCustomDarkBg =
    isDark &&
    socialSettings.appearance?.middleColor &&
    socialSettings.appearance.middleColor.toLowerCase() !== '#000000' &&
    socialSettings.appearance.middleColor.toLowerCase() !== '#ffffff';

  return (
    <div 
      className={`min-h-screen overflow-x-clip flex flex-col transition-colors duration-200 ${
        isDark
          ? 'bg-black text-white selection:bg-[#0055ff] selection:text-white'
          : 'bg-white text-zinc-900 selection:bg-zinc-900 selection:text-white'
      }`}
      style={
        hasCustomDarkBg
          ? ({ backgroundColor: socialSettings.appearance?.middleColor } as React.CSSProperties)
          : undefined
      }
    >
      {isLiveEditMode && currentView === ViewState.STORE && (
        <Suspense fallback={null}>
          <LiveEditorPanel />
        </Suspense>
      )}
      {socialSettings.announcementBanner?.enabled && currentView === ViewState.STORE && (
        <div 
          onClick={() => {
            if (isLiveEditMode) {
              setSelectedLiveElement('banner');
            }
          }}
          className={`fixed top-0 w-full h-8 px-3 z-[60] flex items-center justify-center text-center text-[10px] font-black uppercase tracking-widest pointer-events-auto transition-all ${
            isLiveEditMode 
              ? `cursor-pointer ring-2 ${selectedLiveElement === 'banner' ? 'ring-yellow-400' : 'ring-transparent hover:ring-[#0055ff]'}` 
              : ''
          }`}
          style={{
            backgroundColor: socialSettings.siteContent?.announcementBgColor || '#0055ff',
            color: socialSettings.siteContent?.announcementColor || '#ffffff'
          }}
        >
          {socialSettings.announcementBanner.text}
        </div>
      )}
      {currentView !== ViewState.ADMIN_DASHBOARD && currentView !== ViewState.ADMIN_LOGIN && (
        <Navbar 
          cartCount={cart.reduce((a, b) => a + b.quantity, 0)} 
          cartTotal={cartTotal}
          setView={setCurrentView} 
          toggleCart={() => setIsCartOpen(!isCartOpen)} 
          toggleSearch={() => setIsSearchOpen(!isSearchOpen)} 
          openSearchWithQuery={(query?: string) => {
            if (query !== undefined) {
              setSearchQuery(query);
            }
            setIsSearchOpen(true);
          }}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          products={products}
          recentSearches={recentSearches}
          addRecentSearch={addRecentSearch}
          clearRecentSearch={clearRecentSearch}
          clearAllRecentSearches={clearAllRecentSearches}
          onSelectProduct={(product) => setSelectedProduct(product)}
          currentView={currentView} 
          onNavigate={handleStoreNavigate}
          activeFilter={shopFilter} 
          socialSettings={socialSettings}
          isBannerEnabled={socialSettings.announcementBanner?.enabled}
          cartBounce={cartBounce}
          customerInfo={customerInfo}
          loggedInCustomerEmail={loggedInCustomerEmail}
          orders={orders}
          onQuickTrackOrder={(orderId: string) => {
            const cleanId = orderId.replace(/^#/, '').trim();
            if (!cleanId) return;
            setQuickTrackRequest((prev) => ({ id: cleanId, seq: (prev?.seq || 0) + 1 }));
            window.location.hash = `track=${encodeURIComponent(cleanId)}`;
            setCurrentView(ViewState.TRACK_ORDER);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onQuickTrackEmpty={() => showToast('Enter an Order ID to track your shipment.')}
          onMobileDrawerChange={setIsNavbarDrawerOpen}
          onLogoutCustomer={async () => {
            try {
              const { logOut } = await import('./firebase');
              await logOut();
            } catch(e) {}
            setCustomerInfo({ 
              name: '', 
              email: '', 
              phone: '', 
              address: '',
              billingAddress: '',
              city: '',
              zip: '',
              paymentMethod: 'COD',
              trxId: '',
              senderNumber: '',
              transactionScreenshot: '',
              isBillingSame: true,
              cardNumber: '',
              cardExpiry: '',
              cardCvc: '',
              notes: '',
              deliveryInstructions: '',
            });
          }}
        />
      )}

      <main className={`flex-1 ${currentView === ViewState.ADMIN_DASHBOARD ? "" : "pb-24 md:pb-0"}`}>
        {currentView === ViewState.STORE && (
          <StoreView 
            socialSettings={socialSettings}
            showRotateCue={showRotateCue}
            heroImageIndex={heroImageIndex}
            setHeroImageIndex={setHeroImageIndex}
            isLiveEditMode={isLiveEditMode}
            selectedLiveElement={selectedLiveElement}
            setSelectedLiveElement={setSelectedLiveElement}
            shopFilter={shopFilter}
            handleStoreNavigate={handleStoreNavigate}
            products={products}
            isProductsLoading={isProductsLoading}
            filteredProducts={filteredProducts}
            sortType={sortType}
            setSortType={setSortType}
            sizeFilter={sizeFilter}
            setSizeFilter={setSizeFilter}
            colorFilter={colorFilter}
            setColorFilter={setColorFilter}
            priceRange={priceRange}
            setPriceRange={setPriceRange}
            compareList={compareList}
            wishlist={wishlist}
            toggleCompare={toggleCompare}
            toggleWishlist={toggleWishlist}
            setQuickViewProduct={setQuickViewProduct}
            setSelectedSize={setSelectedSize}
            addToCart={addToCart}
            getProductRatingDetails={getProductRatingDetails}
            lookbookVideoRef={lookbookVideoRef}
            activeLookbookCategory={activeLookbookCategory}
            onSelectLookbookCategory={handleSelectLookbookCategory}
            lookbookTracks={lookbookTracks}
            videoLoadError={videoLoadError}
            videoSrc={videoSrc}
            shouldLoopLookbookVideo={shouldLoopLookbookVideo}
            lookbookClipPosition={lookbookClipPosition}
            onLookbookVideoEnded={handleLookbookVideoEnded}
            onLookbookVideoError={handleLookbookVideoError}
            reviews={reviews}
            onRequestRestockAlert={(product, size, color) => setRestockModalContext({ product, size, color })}
          />
        )}


        {currentView === ViewState.WISHLIST && (
          <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-xs font-semibold uppercase tracking-widest text-zinc-500">Loading Wishlist...</div>}>
            <WishlistView
              wishlist={wishlist}
              setCurrentView={setCurrentView}
              compareList={compareList}
              toggleCompare={toggleCompare}
              toggleWishlist={toggleWishlist}
              setQuickViewProduct={setQuickViewProduct}
              setSelectedSize={setSelectedSize}
              addToCart={addToCart}
              getProductRatingDetails={getProductRatingDetails}
              onRequestRestockAlert={(product, size, color) => setRestockModalContext({ product, size, color })}
            />
          </Suspense>
        )}

        {currentView === ViewState.SUPPORT && (
          <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-xs font-semibold uppercase tracking-widest text-zinc-500">Loading Support...</div>}>
            <SupportView
              openSupportAccordion={openSupportAccordion}
              setOpenSupportAccordion={setOpenSupportAccordion}
              products={products}
              customizerProduct={customizerProduct}
              setCustomizerProduct={setCustomizerProduct}
              customizerColor={customizerColor}
              setCustomizerColor={setCustomizerColor}
              customizerGraphic={customizerGraphic}
              setCustomizerGraphic={setCustomizerGraphic}
              customizerText={customizerText}
              setCustomizerText={setCustomizerText}
              customizerTextColor={customizerTextColor}
              setCustomizerTextColor={setCustomizerTextColor}
              customizerPrintPosition={customizerPrintPosition}
              setCustomizerPrintPosition={setCustomizerPrintPosition}
              customizerActiveScale={customizerActiveScale}
              setCustomizerActiveScale={setCustomizerActiveScale}
              showToast={showToast}
              customerInfo={customerInfo}
              setCurrentView={setCurrentView}
              setIsChatOpen={setIsChatOpen}
              onQuickTrackOrder={(orderId: string) => {
                const cleanId = orderId.replace(/^#/, '').trim();
                if (!cleanId) return;
                setQuickTrackRequest((prev) => ({ id: cleanId, seq: (prev?.seq || 0) + 1 }));
                window.location.hash = `track=${encodeURIComponent(cleanId)}`;
                setCurrentView(ViewState.TRACK_ORDER);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </Suspense>
        )}

        {currentView === ViewState.CUSTOMER_LOGIN && (
          <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-xs font-semibold uppercase tracking-widest text-zinc-500">Loading Sign In...</div>}>
            <CustomerLoginView 
              customers={customers}
              setCustomers={setCustomers}
              setCustomerInfo={setCustomerInfo}
              setCurrentView={setCurrentView}
            />
          </Suspense>
        )}

        {currentView === ViewState.CUSTOMER_PROFILE && customerInfo?.email && (
          <div className="pt-[108px] sm:pt-[124px] lg:pt-20">
            <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-zinc-900 dark:text-white font-semibold uppercase text-xs tracking-widest">Loading Profile...</div>}>
              <CustomerProfile 
                customerInfo={customerInfo}
                orders={orders}
                products={products}
                onNavigateBack={() => { setCurrentView(ViewState.STORE); window.scrollTo(0, 0); }}
                isDarkMode={isDark}
                onUpdateCustomerInfo={(updatedData: any) => {
                  setCustomerInfo(prev => ({ ...prev, ...updatedData }));
                }}
                onCancelOrder={async (orderId: string) => {
                  await updateOrderStatus(orderId, 'CANCELLED');
                  setAdminLogs(p => [{ id: Math.random().toString(36).substr(2, 9), timestamp: new Date().toLocaleTimeString(), user: customerInfo.name, action: `Customer Cancelled Order: #${orderId}`, role: AdminRole.CUSTOMER }, ...p]);
                }}
                onOpenSmartPreview={(order: Order) => {
                  setPreviewOrder(order);
                  setPreviewOrderBackView(ViewState.CUSTOMER_PROFILE);
                  setCurrentView(ViewState.ORDER_PREVIEW);
                  window.scrollTo(0, 0);
                }}
                onReorderOrder={handleReorderOrder}
                onReorderItem={handleReorderItem}
              />
            </Suspense>
          </div>
        )}

        {currentView === ViewState.TRACK_ORDER && (
          <div className="pt-[108px] sm:pt-[124px] lg:pt-20">
            <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-xs font-semibold uppercase tracking-widest text-zinc-500">Loading Order Tracker...</div>}>
              <OrderTracking 
                orders={orders}
                quickTrackRequest={quickTrackRequest}
                onNavigateBack={() => { setCurrentView(ViewState.STORE); window.scrollTo(0, 0); }} 
                onOpenSmartPreview={(order: Order) => {
                  setPreviewOrder(order);
                  setPreviewOrderBackView(ViewState.TRACK_ORDER);
                  setCurrentView(ViewState.ORDER_PREVIEW);
                  window.scrollTo(0, 0);
                }}
              />
            </Suspense>
          </div>
        )}

        {(currentView === ViewState.ADMIN_LOGIN || currentView === ViewState.ADMIN_DASHBOARD) && (
          <AdminGuard onExitToStorefront={exitAdminToStorefront}>
            {(verifiedFirebaseAdmin) =>
              showLegacyAdminSuite ? (
                <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 text-xs font-semibold uppercase tracking-widest">Loading Full Suite...</div>}>
                  <AdminDashboard 
                    user={
                      adminUser || {
                        id: verifiedFirebaseAdmin.uid,
                        username: verifiedFirebaseAdmin.email || 'Admin',
                        role: AdminRole.SUPER_ADMIN,
                        lastLogin: new Date().toISOString(),
                      }
                    }
                    products={products}
                    setProducts={setProducts}
                    orders={orders}
                    setOrders={setOrders}
                    customers={customers}
                    setCustomers={setCustomers}
                    socialSettings={socialSettings}
                    setSocialSettings={setSocialSettings}
                    socialReferrals={socialReferrals}
                    onLogout={() => { setShowLegacyAdminSuite(false); }} 
                    logs={adminLogs} 
                    addLog={(a) => setAdminLogs(p => [{ id: Math.random().toString(36).substr(2, 9), timestamp: new Date().toLocaleTimeString(), user: verifiedFirebaseAdmin.email || 'Admin', action: a, role: AdminRole.SUPER_ADMIN }, ...p])} 
                    discountCodes={discountCodes}
                    setDiscountCodes={setDiscountCodes}
                    reviews={reviews}
                    setReviews={setReviews}
                    chatSessions={chatSessions}
                    setChatSessions={setChatSessions}
                    expenses={expenses}
                    setExpenses={setExpenses}
                    onEnableLiveEditMode={() => {
                      setShowLegacyAdminSuite(false);
                      setCurrentView(ViewState.STORE);
                      setIsLiveEditMode(true);
                      window.scrollTo(0, 0);
                    }}
                    onSendMessage={handleSendMessage}
                    adminUsersList={adminUsersList}
                    setAdminUsersList={setAdminUsersList}
                    onOpenSmartPreview={(order: Order) => {
                      setPreviewOrder(order);
                      setPreviewOrderBackView(ViewState.ADMIN_DASHBOARD);
                      setCurrentView(ViewState.ORDER_PREVIEW);
                      window.scrollTo(0, 0);
                    }}
                  />
                </Suspense>
              ) : (
                <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 text-xs font-semibold uppercase tracking-widest">Loading Admin Dashboard...</div>}>
                  <AdminDashboardApp
                    adminUser={verifiedFirebaseAdmin}
                    onExitToStorefront={exitAdminToStorefront}
                    onOpenSmartPreview={(order: Order) => {
                      setPreviewOrder(order);
                      setPreviewOrderBackView(ViewState.ADMIN_DASHBOARD);
                      setCurrentView(ViewState.ORDER_PREVIEW);
                      window.scrollTo(0, 0);
                    }}
                    onOpenLegacySuite={() => setShowLegacyAdminSuite(true)}
                    showToast={(msg) => showToast(msg)}
                  />
                </Suspense>
              )
            }
          </AdminGuard>
        )}

        {currentView === ViewState.ORDER_PREVIEW && previewOrder && (
          <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-xs font-semibold uppercase tracking-widest text-zinc-500">Loading Smart Invoice...</div>}>
            <SmartOrderPreview 
              order={orders.find(o => o.id === previewOrder.id) || previewOrder}
              products={products}
              isDarkMode={isDark}
              isAdmin={Boolean(adminUser)}
              adminUsername={adminUser?.username || firebaseAuthUser?.email || 'Admin'}
              onNavigateBack={() => {
                setCurrentView(previewOrderBackView);
                window.scrollTo(0, 0);
              }}
              onCopySuccess={() => showToast('Trace ID Copied')}
              onToast={showToast}
              onInternalNotesSaved={(orderId, internalNotes, updatedAt, updatedBy) => {
                setOrders(prev =>
                  prev.map(o =>
                    o.id === orderId
                      ? {
                          ...o,
                          internalNotes,
                          internalNotesUpdatedAt: updatedAt,
                          internalNotesUpdatedBy: updatedBy
                        }
                      : o
                  )
                );
                setPreviewOrder(prev =>
                  prev && prev.id === orderId
                    ? {
                        ...prev,
                        internalNotes,
                        internalNotesUpdatedAt: updatedAt,
                        internalNotesUpdatedBy: updatedBy
                      }
                    : prev
                );
                if (adminUser) {
                  setAdminLogs(p => [
                    {
                      id: Math.random().toString(36).substr(2, 9),
                      timestamp: new Date().toLocaleTimeString(),
                      user: adminUser.username,
                      action: `ORDER_INTERNAL_NOTES_UPDATE: #${orderId}`,
                      role: adminUser.role,
                      details: {
                        field: 'internalNotes',
                        newValue: internalNotes.slice(0, 120),
                        entityId: orderId
                      }
                    },
                    ...p
                  ]);
                }
              }}
            />
          </Suspense>
        )}
      </main>

      {/* Search Drawer (Lazy-loaded on open for instant mobile paint) */}
      {isSearchOpen && (
        <Suspense fallback={null}>
          <SearchDrawer 
            isSearchOpen={isSearchOpen}
            setIsSearchOpen={setIsSearchOpen}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            addRecentSearch={addRecentSearch}
            recentSearches={recentSearches}
            clearAllRecentSearches={clearAllRecentSearches}
            clearRecentSearch={clearRecentSearch}
            products={products}
            setSelectedProduct={setSelectedProduct}
            compareList={compareList}
            toggleCompare={toggleCompare}
            wishlist={wishlist}
            toggleWishlist={toggleWishlist}
          />
        </Suspense>
      )}

      {/* Cart Drawer (Lazy-loaded on open for instant mobile paint) */}
      {isCartOpen && (
        <Suspense fallback={null}>
          <CartDrawer 
            isCartOpen={isCartOpen}
            setIsCartOpen={setIsCartOpen}
            cart={cart}
            removeFromCart={removeFromCart}
            updateCartQuantity={updateCartQuantity}
            cartTotal={cartTotal}
            setIsCheckoutOpen={setIsCheckoutOpen}
            setCheckoutErrors={setCheckoutErrors}
          />
        </Suspense>
      )}

      {/* Fast-Track Guest + 1-Click Google Checkout Modal */}
      {isCheckoutOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-center justify-center text-white text-xs font-semibold uppercase tracking-widest">
              Loading Fast-Track Checkout...
            </div>
          }
        >
          <FastTrackCheckoutModal
            isOpen={isCheckoutOpen}
            onClose={() => {
              setIsCheckoutOpen(false);
              setCheckoutErrors({});
            }}
            cart={cart}
            customers={customers}
            socialSettings={socialSettings}
            discountCodes={discountCodes}
            appliedDiscount={appliedDiscount}
            setAppliedDiscount={setAppliedDiscount}
            loggedInUser={
              loggedInCustomerEmail
                ? {
                    name: customerInfo.name || auth.currentUser?.displayName || "",
                    email: loggedInCustomerEmail,
                    phone: customerInfo.phone,
                    address: customerInfo.address,
                  }
                : null
            }
            onGoogleLoginFill={({ name, email }) => {
              setCustomerInfo((prev) => ({
                ...prev,
                name: name || prev.name,
                email,
              }));
              setIsEmailVerified(true);
            }}
            onOrderSuccess={(savedOrder, discountUsed) => {
              setOrders((prev) => [savedOrder, ...prev.filter((o) => o.id !== savedOrder.id)]);
              setCart([]);
              setIsCartOpen(false);
              if (discountUsed) {
                setDiscountCodes((prev) =>
                  prev.map((c) =>
                    c.id === discountUsed.id ? { ...c, usageCount: c.usageCount + 1 } : c
                  )
                );
                setAppliedDiscount(null);
              }
              ReactGA.event({
                category: "Ecommerce",
                action: "purchase",
                value: savedOrder.total,
                label: savedOrder.id,
              });
            }}
            onTrackOrder={(orderId) => {
              setQuickTrackRequest((prev) => ({ id: orderId, seq: (prev?.seq || 0) + 1 }));
              window.location.hash = `track=${encodeURIComponent(orderId)}`;
              setCurrentView(ViewState.TRACK_ORDER);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onViewSmartPreview={(order) => {
              setPreviewOrder(order);
              setPreviewOrderBackView(ViewState.STORE);
              setCurrentView(ViewState.ORDER_PREVIEW);
              window.scrollTo(0, 0);
            }}
            showToast={(msg) => showToast(msg)}
          />
        </Suspense>
      )}

      {/* Product Modal (Amazon-style Layout) */}
      {selectedProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedProduct.name}
          className="fixed inset-0 z-[100] flex items-center justify-center p-0 md:p-6 lg:p-10"
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={handleCloseProductModal}></div>
          <div className="relative w-full max-w-[1500px] h-[100dvh] md:h-auto md:max-h-[92dvh] bg-[#0A192F] text-gray-100 overflow-hidden flex flex-col md:rounded-xl shadow-2xl font-sans border border-[#1C3A6E]/30 pb-safe md:pb-0">
            
            {/* Header with close button */}
            <div className="flex justify-between items-center p-3 md:p-4 border-b border-[#1C3A6E] bg-[#071324] shrink-0">
              <div className="font-bold text-xl tracking-tighter uppercase text-white">STREET<span className="text-[#4da6ff]">THREADX</span></div>
              <button type="button" onClick={handleCloseProductModal} aria-label="Close" className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-gray-300 hover:text-white transition-colors rounded-full hover:bg-[#152B4E] cursor-pointer">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex flex-col min-h-0 flex-1 overflow-y-auto overscroll-contain overflow-x-clip no-scrollbar bg-[#0A192F] pb-28 lg:pb-0">
              
              {/* TOP LAYOUT container for Amazon style columns */}
              <div className="flex flex-col lg:flex-row p-4 md:p-6 lg:p-8 gap-6 md:gap-10 w-full max-w-[1400px] mx-auto">
                
                {/* Left Column: Images */}
                <div className="w-full lg:w-[45%] flex flex-col-reverse md:flex-row gap-4 lg:sticky lg:top-0 h-fit">
                {/* Thumbnails */}
                <div className="flex flex-row md:flex-col gap-3 w-full md:w-16 shrink-0 md:pt-2 overflow-x-auto overflow-y-hidden md:overflow-visible no-scrollbar">
                  {(selectedProduct.images || []).map((img, idx) => (
                    <button 
                      key={idx} 
                      onMouseEnter={() => setSelectedImageIndex(idx)}
                      onClick={() => setSelectedImageIndex(idx)}
                      className={`w-14 h-14 md:w-full md:h-auto flex-shrink-0 rounded-lg overflow-hidden transition-all bg-[#0d0d0d] box-border ${selectedImageIndex === idx ? 'ring-2 ring-white shadow-[0_0_8px_rgba(255,255,255,0.5)]' : 'ring-1 ring-zinc-800 hover:ring-white/50'}`}
                    >
                      <img loading="lazy" src={img} className="w-full aspect-[3/4] object-contain bg-[#0d0d0d]" alt="" referrerPolicy="no-referrer" />
                    </button>
                  ))}
                </div>
                {/* Main Image */}
                <div 
                  className="flex-1 flex items-center justify-center overflow-hidden cursor-zoom-in group/zoom bg-[#0d0d0d] rounded relative min-h-[300px] sm:min-h-[400px] lg:min-h-[500px]"
                  onMouseMove={handleMouseMove}
                  onMouseLeave={handleMouseLeaveZoom}
                >
                  <img loading="lazy" 
                    src={selectedProduct.images?.[selectedImageIndex] || selectedProduct.images?.[0] || 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&q=80&w=800'} 
                    className="w-full max-w-[80vw] sm:max-w-[400px] md:max-w-[500px] lg:max-w-[650px] max-h-[50vh] sm:max-h-[400px] md:max-h-[500px] lg:max-h-[650px] object-contain flex-shrink transition-transform duration-300 ease-out p-2 sm:p-4" 
                    style={zoomStyle}
                    alt="" 
                    referrerPolicy="no-referrer" 
                  />
                  {selectedProduct.stock <= 0 && (
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center z-20 backdrop-blur-[2px] pointer-events-none">
                      <div className="border-4 border-white/10 px-10 py-4 bg-black/60 rotate-[-12deg] shadow-2xl">
                        <span className="text-white text-2xl font-black uppercase tracking-[0.5em]">Sold_Out</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Middle Column: Details */}
              <div className="w-full lg:w-[35%] flex flex-col space-y-4">
                <div>
                  <a href="#" className="text-[#4da6ff] hover:text-[#99ccff] hover:underline text-sm tracking-wide">Visit the STREET THREADX Store</a>
                  <h1 className="text-2xl sm:text-[28px] font-normal text-white leading-tight mt-1">{selectedProduct.name}</h1>
                  
                  {/* Ratings */}
                  <div className="flex items-center gap-4 mt-2 border-b border-[#1C3A6E] pb-2">
                    <div className="flex items-center text-[#FFA41C]">
                      {[1,2,3,4,5].map(star => (
                        <svg key={star} className={`w-4 h-4 ${star <= Math.round(averageRating) ? 'fill-current' : 'text-[#2D4A80] fill-current'}`} viewBox="0 0 20 20">
                          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                      ))}
                      <span className="text-[#4da6ff] hover:text-[#99ccff] hover:underline text-sm ml-2 cursor-pointer">{filteredReviews.length} ratings</span>
                    </div>
                  </div>
                </div>

                {/* Price & Notify Me Trigger */}
                <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                  <div className="flex items-baseline gap-3">
                    <div className="flex items-start gap-1">
                      <span className="text-sm mt-1.5 text-gray-300 font-medium">৳</span>
                      <span className="text-3xl font-medium text-white tabular-nums">{selectedProduct.price.toLocaleString()}</span>
                    </div>
                    {selectedProduct.originalPrice && selectedProduct.originalPrice > selectedProduct.price && (
                      <span className="text-lg text-zinc-500 line-through font-bold tabular-nums">৳{selectedProduct.originalPrice.toLocaleString()}</span>
                    )}
                  </div>
                  {(() => {
                    const activeAlert = userPriceAlerts.find(a => a.productId === selectedProduct.id && a.status === 'ACTIVE');
                    return (
                      <button
                        type="button"
                        onClick={() => setPriceAlertModalProduct(selectedProduct)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                          activeAlert
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                            : 'bg-[#0B1A2F] border-[#1C3A6E] text-[#4da6ff] hover:bg-[#112A4A] hover:border-[#4da6ff] hover:text-white'
                        }`}
                        title={activeAlert ? `Alert active below ৳${activeAlert.targetPrice.toLocaleString()}` : 'Get notified when this price drops'}
                      >
                        {activeAlert ? <BellRing size={14} /> : <Bell size={14} />}
                        <span>{activeAlert ? `Alert: < ৳${activeAlert.targetPrice.toLocaleString()}` : 'Notify Me'}</span>
                      </button>
                    );
                  })()}
                </div>

                {/* Variations */}
                <div className="space-y-4 pt-2">
                  {selectedProduct.colors && selectedProduct.colors.length > 0 && (
                    <div>
                      <p className="text-sm text-gray-400 mb-2">Color: <span className="font-bold text-white">{selectedColor || selectedProduct.colors[0]}</span></p>
                      <div className="flex flex-wrap gap-3">
                        {selectedProduct.colors.map(color => (
                          <button 
                            key={color} 
                            onClick={() => setSelectedColor(color)}
                            className={`w-12 h-12 rounded border transition-all overflow-hidden ${selectedColor === color ? 'ring-2 ring-offset-1 ring-offset-[#0A192F] ring-[#e77600] border-transparent' : 'border-[#1C3A6E] hover:border-[#4da6ff]'}`} 
                            title={color}
                          >
                            <div className="w-full h-full" style={{ backgroundColor: getColorHex(color) }}></div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <p className="text-sm text-gray-400 font-bold">Size:</p>
                      <button 
                        type="button"
                        onClick={() => setIsSizeGuideOpen(true)}
                        className="text-xs font-semibold text-[#4da6ff] hover:text-[#99ccff] hover:underline flex items-center gap-1.5 cursor-pointer"
                      >
                        <Ruler size={14} /> Size Guide
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedProduct.sizes.map(size => {
                        const sizeQty = getSizeStock(selectedProduct, size, selectedColor);
                        const isSizeOut = sizeQty <= 0;
                        const isWatched = userRestockAlerts.some(
                          a => a.productId === selectedProduct.id && a.size === size && a.status === 'ACTIVE'
                        );
                        return (
                          <button 
                            type="button"
                            key={size} 
                            onClick={() => setSelectedSize(size)} 
                            className={`min-w-[48px] min-h-[44px] px-3 py-2 text-sm border bg-[#08172D] rounded transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                              selectedSize === size
                                ? 'border-[#e77600] bg-[#1a110a] ring-1 ring-[#e77600] text-white'
                                : isSizeOut
                                  ? 'border-rose-500/40 text-gray-400 hover:border-rose-400 hover:bg-[#112A4A]'
                                  : 'border-[#1C3A6E] text-gray-100 hover:bg-[#112A4A]'
                            }`}
                            title={isSizeOut ? `Size ${size} is out of stock - click to set restock alert` : `Size ${size}`}
                          >
                            <span className={isSizeOut ? 'line-through decoration-rose-400/70' : ''}>{size}</span>
                            {isWatched && (
                              <BellRing size={12} className="text-emerald-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {(() => {
                      const chosenSizeOut = selectedSize
                        ? getSizeStock(selectedProduct, selectedSize, selectedColor) <= 0
                        : false;
                      const anyOutOfStock = selectedProduct.stock <= 0 || chosenSizeOut;
                      if (!anyOutOfStock) return null;
                      const activeSizeAlert = userRestockAlerts.find(
                        a =>
                          a.productId === selectedProduct.id &&
                          a.status === 'ACTIVE' &&
                          (!selectedSize || a.size === selectedSize)
                      );
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setRestockModalContext({
                              product: selectedProduct,
                              size: selectedSize || undefined,
                              color: selectedColor || undefined
                            })
                          }
                          className={`mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border transition-colors ${
                            activeSizeAlert
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                              : 'bg-[#0B1A2F] border-[#1C3A6E] text-[#4da6ff] hover:border-[#4da6ff] hover:text-white'
                          }`}
                        >
                          {activeSizeAlert ? <BellRing size={13} /> : <Bell size={13} />}
                          <span>
                            {activeSizeAlert
                              ? `Restock alert active for Size ${activeSizeAlert.size}`
                              : selectedSize
                                ? `Size ${selectedSize} sold out — Notify me when restocked`
                                : 'Out of stock — Notify me when back in stock'}
                          </span>
                        </button>
                      );
                    })()}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#1C3A6E] mt-4">
                  <h3 className="font-bold text-base mb-3 text-white">Product Details</h3>
                  <div className="space-y-4">
                    <p className="text-sm text-gray-300 leading-relaxed">{selectedProduct.description}</p>
                    
                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-gray-300">
                      {selectedProduct.materialComposition && (
                        <li className="flex items-start gap-2">
                          <span className="font-bold text-white min-w-[90px]">Material:</span> 
                          <span className="flex-1">{selectedProduct.materialComposition}</span>
                        </li>
                      )}
                      {selectedProduct.careInstructions && (
                        <li className="flex items-start gap-2">
                          <span className="font-bold text-white min-w-[90px]">Care:</span> 
                          <span className="flex-1">{selectedProduct.careInstructions}</span>
                        </li>
                      )}
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-white min-w-[90px]">Category:</span> 
                        <span className="flex-1">{selectedProduct.category}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-white min-w-[90px]">Brand:</span> 
                        <span className="flex-1">{selectedProduct.brand || 'STREET THREADX'}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-white min-w-[90px]">Quality:</span> 
                        <span className="flex-1">100% Authentic Premium Grade</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="font-bold text-white min-w-[90px]">Origin:</span> 
                        <span className="flex-1">Exclusive Original Design</span>
                      </li>
                    </ul>
                  </div>
                  
                  <div className="mt-6 pt-4 border-t border-[#1C3A6E] grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-[#0B1A2F] rounded-lg text-[#4da6ff]">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                        </svg>
                      </div>
                      <div>
                        <h4 className="text-white text-sm font-bold">Secure Delivery</h4>
                        <p className="text-xs text-gray-400 mt-0.5">Nationwide shipping with tracking</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-[#0B1A2F] rounded-lg text-[#4da6ff]">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                      </div>
                      <div>
                        <h4 className="text-white text-sm font-bold">Quality Guarantee</h4>
                        <p className="text-xs text-gray-400 mt-0.5">Premium materials & craftsmanship</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Street ThreadX Editorial Buy Box */}
              <div className="w-full lg:w-[24%] mt-6 lg:mt-0">
                <div className={`lg:sticky lg:top-24 border p-5 space-y-4 ${isDark ? 'border-zinc-800 bg-zinc-950 text-white' : 'border-zinc-200 bg-white text-zinc-900'}`}>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                      <span className={`text-3xl font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                        ৳{selectedProduct.price.toLocaleString()}
                      </span>
                      {selectedProduct.originalPrice && selectedProduct.originalPrice > selectedProduct.price && (
                        <span className="text-sm text-zinc-400 line-through">
                          ৳{selectedProduct.originalPrice.toLocaleString()}
                        </span>
                      )}
                    </div>
                    {selectedProduct.originalPrice && selectedProduct.originalPrice > selectedProduct.price && (
                      <p className={`text-xs font-semibold tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        Save {Math.round(((selectedProduct.originalPrice - selectedProduct.price) / selectedProduct.originalPrice) * 100)}% (৳{(selectedProduct.originalPrice - selectedProduct.price).toLocaleString()} off)
                      </p>
                    )}
                  </div>

                  <div className={`text-xs leading-relaxed pt-2 border-t ${isDark ? 'text-zinc-400 border-zinc-800' : 'text-zinc-600 border-zinc-200'}`}>
                    Inside Dhaka 24h express delivery · Nationwide courier with live tracking.
                  </div>

                  <div className="text-sm font-semibold">
                    {(() => {
                      const maxStock = selectedProduct.variants && selectedSize ? (selectedProduct.variants.find(v => v.size === selectedSize && (selectedColor ? v.color === selectedColor : true))?.stock ?? selectedProduct.stock) : selectedProduct.stock;
                      return maxStock > 0
                        ? maxStock < 5
                          ? <span className={isDark ? 'text-amber-400' : 'text-amber-700'}>Only {maxStock} left in stock</span>
                          : <span className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>In Stock · Ready to Ship</span>
                        : <span className={isDark ? 'text-rose-400' : 'text-rose-700'}>Out of Stock</span>;
                    })()}
                  </div>

                  <div className="flex items-center gap-2">
                    <label htmlFor="product-modal-qty" className={`text-xs font-semibold border flex items-center relative w-full ${isDark ? 'text-zinc-100 border-zinc-700 bg-zinc-900' : 'text-zinc-900 border-zinc-300 bg-zinc-50'} ${((selectedProduct.variants && selectedSize ? (selectedProduct.variants.find(v => v.size === selectedSize && (selectedColor ? v.color === selectedColor : true))?.stock ?? selectedProduct.stock) : selectedProduct.stock) === 0) ? 'opacity-50 pointer-events-none' : ''}`}>
                      <span className={`px-3 py-2.5 border-r ${isDark ? 'text-zinc-400 border-zinc-700' : 'text-zinc-600 border-zinc-300'}`}>Qty</span>
                      <select
                        id="product-modal-qty"
                        aria-label="Quantity"
                        value={selectedQuantity}
                        onChange={(e) => setSelectedQuantity(parseInt(e.target.value))}
                        className={`w-full min-h-[44px] pl-3 pr-8 py-2.5 bg-transparent outline-none text-base sm:text-sm font-mono cursor-pointer appearance-none ${isDark ? 'text-white' : 'text-zinc-900'}`}
                        disabled={(selectedProduct.variants && selectedSize ? (selectedProduct.variants.find(v => v.size === selectedSize && (selectedColor ? v.color === selectedColor : true))?.stock ?? selectedProduct.stock) : selectedProduct.stock) === 0}
                      >
                        {Array.from({ length: Math.min(10, Math.max(1, (selectedProduct.variants && selectedSize ? (selectedProduct.variants.find(v => v.size === selectedSize && (selectedColor ? v.color === selectedColor : true))?.stock ?? selectedProduct.stock) : selectedProduct.stock))) }, (_, i) => i + 1).map(n => (
                          <option key={n} value={n} className={isDark ? 'bg-zinc-900 text-white' : 'bg-white text-zinc-900'}>{n}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <button
                      type="button"
                      disabled={addToCartState !== 'idle' || ((selectedProduct.variants && selectedSize ? (selectedProduct.variants.find(v => v.size === selectedSize && (selectedColor ? v.color === selectedColor : true))?.stock ?? selectedProduct.stock) : selectedProduct.stock) === 0)}
                      onClick={() => {
                        const resolvedSize = selectedSize || selectedProduct.sizes?.[0] || 'L';
                        if (!selectedSize) setSelectedSize(resolvedSize);
                        addToCart(selectedProduct, resolvedSize, selectedColor || selectedProduct.colors?.[0], selectedQuantity, false);
                      }}
                      className={`w-full min-h-[46px] py-3 text-xs font-semibold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        addToCartState === 'success'
                          ? 'bg-emerald-600 text-white'
                          : isDark
                          ? 'bg-zinc-900 text-white border border-zinc-600 hover:bg-zinc-800'
                          : 'bg-white text-zinc-900 border border-zinc-900 hover:bg-zinc-100'
                      }`}
                    >
                      <ShoppingBag size={15} />
                      <span>
                        {addToCartState === 'idle' && 'Add to Cart'}
                        {addToCartState === 'adding' && 'Adding...'}
                        {addToCartState === 'success' && 'Added to Cart'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={((selectedProduct.variants && selectedSize ? (selectedProduct.variants.find(v => v.size === selectedSize && (selectedColor ? v.color === selectedColor : true))?.stock ?? selectedProduct.stock) : selectedProduct.stock) === 0)}
                      onClick={() => {
                        const resolvedSize = selectedSize || selectedProduct.sizes?.[0] || 'L';
                        if (!selectedSize) setSelectedSize(resolvedSize);
                        addToCart(selectedProduct, resolvedSize, selectedColor || selectedProduct.colors?.[0], selectedQuantity, true);
                        setSelectedProduct(null);
                        setSelectedImageIndex(0);
                        setIsCartOpen(false);
                        setIsCheckoutOpen(true);
                      }}
                      className={`w-full min-h-[46px] py-3 text-white text-xs font-semibold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-zinc-900 hover:bg-zinc-800'
                      }`}
                    >
                      Buy Now · Fast-Track
                    </button>
                    {(() => {
                      const activeBuyBoxStock = selectedSize
                        ? getSizeStock(selectedProduct, selectedSize, selectedColor)
                        : selectedProduct.stock;
                      if (activeBuyBoxStock > 0 && selectedProduct.stock > 0) return null;
                      const matchingAlert = userRestockAlerts.find(
                        a =>
                          a.productId === selectedProduct.id &&
                          a.status === 'ACTIVE' &&
                          (!selectedSize || a.size === selectedSize)
                      );
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setRestockModalContext({
                              product: selectedProduct,
                              size: selectedSize || undefined,
                              color: selectedColor || undefined
                            })
                          }
                          className={`w-full min-h-[44px] py-2.5 px-3 text-xs font-semibold transition-colors flex items-center justify-center gap-2 border cursor-pointer ${
                            matchingAlert
                              ? (isDark ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-emerald-50 border-emerald-300 text-emerald-800')
                              : (isDark ? 'bg-[#0055ff] border-transparent text-white' : 'bg-zinc-900 border-transparent text-white')
                          }`}
                        >
                          {matchingAlert ? <BellRing size={14} /> : <Bell size={14} />}
                          <span>
                            {matchingAlert
                              ? `Alert Active (Size ${matchingAlert.size})`
                              : 'Notify Me on Restock'}
                          </span>
                        </button>
                      );
                    })()}
                  </div>

                  <div className={`text-xs space-y-1.5 pt-3 border-t text-left ${isDark ? 'text-zinc-400 border-zinc-800' : 'text-zinc-600 border-zinc-200'}`}>
                    <div className="flex justify-between">
                      <span>Payment</span>
                      <span className={`font-medium ${isDark ? 'text-white' : 'text-zinc-900'}`}>bKash · Nagad · Rocket · COD</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Returns</span>
                      <span className={`font-medium ${isDark ? 'text-white' : 'text-zinc-900'}`}>7-day size exchange</span>
                    </div>
                  </div>

                  <div className={`pt-2 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(selectedProduct)}
                      aria-pressed={wishlist.some(p => p.id === selectedProduct.id)}
                      className={`w-full min-h-[44px] border text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                        isDark
                          ? 'bg-zinc-900 border-zinc-700 hover:border-white text-white'
                          : 'bg-zinc-50 border-zinc-300 hover:border-zinc-900 text-zinc-800'
                      }`}
                    >
                      <Heart
                        size={14}
                        className={wishlist.some(p => p.id === selectedProduct.id) ? 'fill-rose-500 text-rose-500' : ''}
                      />
                      {wishlist.some(p => p.id === selectedProduct.id) ? 'Saved to Wishlist' : 'Save to Wishlist'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Sticky Mobile Buy Bar (Compact height <= 15% mobile viewport) */}
              <div className={`lg:hidden fixed bottom-0 inset-x-0 z-[80] backdrop-blur-md border-t px-3.5 py-2.5 pb-safe flex items-center justify-between gap-2.5 shadow-lg ${
                isDark ? 'bg-zinc-950/95 border-zinc-800' : 'bg-white/95 border-zinc-200'
              }`}>
                <div className="min-w-0">
                  <div className={`font-mono text-base font-bold tabular-nums leading-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                    ৳{selectedProduct.price.toLocaleString()}
                  </div>
                  <div className={`text-[11px] truncate ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Size {selectedSize || selectedProduct.sizes?.[0] || 'L'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={selectedProduct.stock <= 0}
                    onClick={() => {
                      const resolvedSize = selectedSize || selectedProduct.sizes?.[0] || 'L';
                      if (!selectedSize) setSelectedSize(resolvedSize);
                      addToCart(selectedProduct, resolvedSize, selectedColor || selectedProduct.colors?.[0], selectedQuantity, false);
                    }}
                    className={`min-h-[44px] px-3.5 border text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40 ${
                      isDark ? 'border-zinc-600 text-white' : 'border-zinc-900 text-zinc-900'
                    }`}
                  >
                    Add to Cart
                  </button>
                  <button
                    type="button"
                    disabled={selectedProduct.stock <= 0}
                    onClick={() => {
                      const resolvedSize = selectedSize || selectedProduct.sizes?.[0] || 'L';
                      if (!selectedSize) setSelectedSize(resolvedSize);
                      addToCart(selectedProduct, resolvedSize, selectedColor || selectedProduct.colors?.[0], selectedQuantity, true);
                      setSelectedProduct(null);
                      setSelectedImageIndex(0);
                      setIsCartOpen(false);
                      setIsCheckoutOpen(true);
                    }}
                    className={`min-h-[44px] px-4 text-white text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40 ${
                      isDark ? 'bg-[#0055ff]' : 'bg-zinc-900'
                    }`}
                  >
                    Buy Now
                  </button>
                </div>
              </div>
            </div>

              {/* BOTTOM LAYOUT container for Related and Reviews */}
              <div className="w-full max-w-[1400px] mx-auto p-4 md:p-6 lg:p-8 space-y-12">
                
                {/* Frequently Bought Together Section */}
                {frequentlyBoughtTogether.length > 0 && (
                  <div className="w-full border-t border-[#1C3A6E] pt-8">
                    <h2 className="text-xl font-bold mb-2 text-white">Frequently Bought Together</h2>
                    <p className="text-xs text-gray-400 mb-6">Build your setup with matching tags & complementary styles</p>
                    
                    <div className="flex flex-col lg:flex-row items-stretch gap-6 bg-[#061122]/55 border border-[#1C3A6E] p-4 sm:p-6 rounded-2xl sm:rounded-[2rem]">
                      {/* Products visual row */}
                      <div className="flex-1 flex flex-wrap items-center gap-4 sm:gap-6">
                        {/* 1. Base selected product */}
                        <div className="flex items-center gap-3 w-full sm:w-auto sm:min-w-[240px]">
                          <label className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer select-none shrink-0">
                            <input 
                              type="checkbox"
                              aria-label={`Include ${selectedProduct.name} in bundle`}
                              checked={!!fbtSelections[selectedProduct.id]}
                              onChange={() => {
                                setFbtSelections(prev => ({
                                  ...prev,
                                  [selectedProduct.id]: !prev[selectedProduct.id]
                                }));
                              }}
                              className="w-4 h-4 rounded border-[#1C3A6E] text-[#0055ff] focus:ring-[#0055ff] bg-[#0c192d]"
                            />
                          </label>
                          <div className="w-16 h-16 bg-[#0a1628] border border-zinc-800 rounded-lg overflow-hidden p-1 flex-shrink-0">
                            <img src={selectedProduct.images?.[0]} alt={selectedProduct.name} className="w-full h-full object-contain" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-black text-white line-clamp-1">{selectedProduct.name}</p>
                            <p className="text-xs text-[#4da6ff] font-bold">This item</p>
                            <p className="text-sm font-black text-emerald-400">৳{selectedProduct.price.toLocaleString()}</p>
                            <span className="inline-block mt-1 px-1.5 py-0.5 bg-zinc-800 text-[9px] text-zinc-400 rounded">
                              Size: {selectedSize || selectedProduct.sizes?.[0] || 'M'}
                            </span>
                          </div>
                        </div>

                        {/* Plus sign */}
                        {frequentlyBoughtTogether.map((item) => (
                          <React.Fragment key={item.id}>
                            <div className="text-zinc-500 font-light text-xl select-none hidden sm:block">+</div>
                            
                            {/* Suggested Item */}
                            <div className="flex items-center gap-3 w-full sm:w-auto sm:min-w-[260px]">
                              <label className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer select-none shrink-0">
                                <input 
                                  type="checkbox"
                                  aria-label={`Include ${item.name} in bundle`}
                                  checked={!!fbtSelections[item.id]}
                                  onChange={() => {
                                    setFbtSelections(prev => ({
                                      ...prev,
                                      [item.id]: !prev[item.id]
                                    }));
                                  }}
                                  className="w-4 h-4 rounded border-[#1C3A6E] text-[#0055ff] focus:ring-[#0055ff] bg-[#0c192d]"
                                />
                              </label>
                              <div 
                                className="w-16 h-16 bg-[#0a1628] border border-zinc-800 rounded-lg overflow-hidden p-1 flex-shrink-0 cursor-pointer"
                                onClick={() => {
                                  setSelectedProduct(item);
                                  setSelectedImageIndex(0);
                                  const modalEl = document.querySelector('.overflow-y-auto.no-scrollbar');
                                  if (modalEl) modalEl.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                              >
                                <img src={item.images?.[0]} alt={item.name} className="w-full h-full object-contain" />
                              </div>
                              <div className="min-w-0">
                                <p 
                                  className="text-xs font-black text-white hover:text-[#4da6ff] transition-colors line-clamp-1 cursor-pointer"
                                  onClick={() => {
                                    setSelectedProduct(item);
                                    setSelectedImageIndex(0);
                                    const modalEl = document.querySelector('.overflow-y-auto.no-scrollbar');
                                    if (modalEl) modalEl.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}
                                >
                                  {item.name}
                                </p>
                                <div className="flex items-center gap-2 mt-1">
                                  <label htmlFor={`fbt-size-${item.id}`} className="text-xs text-zinc-400">Size:</label>
                                  <select 
                                    id={`fbt-size-${item.id}`}
                                    aria-label={`Size for ${item.name}`}
                                    value={fbtSizes[item.id] || item.sizes?.[0] || 'M'}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setFbtSizes(prev => ({
                                        ...prev,
                                        [item.id]: val
                                      }));
                                    }}
                                    className="min-h-[36px] bg-[#0c192d] border border-[#1cb96e]/30 hover:border-[#4da6ff] text-white text-xs font-bold py-1 px-2 rounded outline-none cursor-pointer"
                                  >
                                    {item.sizes.map(size => (
                                      <option key={size} value={size}>{size}</option>
                                    ))}
                                  </select>
                                </div>
                                <p className="text-sm font-black text-emerald-400 mt-1">৳{item.price.toLocaleString()}</p>
                              </div>
                            </div>
                          </React.Fragment>
                        ))}
                      </div>

                      {/* Action block with price and CTA */}
                      <div className="border-t lg:border-t-0 lg:border-l border-[#1C3A6E] pt-4 lg:pt-0 lg:pl-8 flex flex-col justify-center w-full lg:w-auto lg:min-w-[240px]">
                        <p className="text-xs text-zinc-400 uppercase tracking-widest font-black">Total Bundle Price</p>
                        <p className="text-2xl font-black text-emerald-400 mt-1">৳{fbtTotalPrice.toLocaleString()}</p>
                        
                        <button 
                          type="button"
                          onClick={handleAddFbtToCart}
                          disabled={Object.values(fbtSelections).filter(Boolean).length === 0}
                          className="w-full min-h-[44px] mt-4 px-6 py-3 rounded-full bg-gradient-to-r from-teal-500 to-[#0055ff] text-white font-black uppercase text-[10px] tracking-widest shadow-[0_5px_15px_rgba(0,85,255,0.3)] hover:shadow-[0_8px_25px_rgba(0,85,255,0.5)] transition-all transform hover:-translate-y-0.5 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                        >
                          Add Checked to Cart ({Object.values(fbtSelections).filter(Boolean).length})
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Related Products Section */}
                <div className="w-full border-t border-[#1C3A6E] pt-8">
                  <h2 className="text-xl font-bold mb-6 text-[#4da6ff]">Customers also viewed</h2>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {products
                      .filter(p => p.category === selectedProduct.category && p.id !== selectedProduct.id)
                      .slice(0, 5)
                      .map(relProduct => (
                        <div 
                          key={relProduct.id} 
                          className="group relative flex flex-col cursor-pointer p-3 bg-[#061122] hover:shadow-lg transition-shadow duration-200 border border-transparent hover:border-[#1C3A6E] rounded-lg"
                          onClick={() => {
                            setSelectedProduct(relProduct);
                            setSelectedImageIndex(0);
                            const modalEl = document.querySelector('.overflow-y-auto.no-scrollbar');
                            if (modalEl) modalEl.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          <div className="relative w-full aspect-[3/4] object-contain overflow-hidden bg-[#0d0d0d] mb-3 border border-zinc-800 p-2">
                            <LazyImage
                              src={relProduct.images?.[0]}
                              fallbackSrc="https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&q=80&w=800"
                              alt={relProduct.name}
                              rootMargin="150px 0px"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="space-y-1">
                            <a className="text-sm text-[#4da6ff] group-hover:text-[#99ccff] group-hover:underline line-clamp-2 leading-tight">{relProduct.name}</a>
                            <div className="flex items-center text-[#FFA41C]">
                              {[1,2,3,4,5].map(star => (
                                <svg key={star} className={`w-3 h-3 ${star <= 4 ? 'fill-current' : 'text-[#2D4A80] fill-current'}`} viewBox="0 0 20 20">
                                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                </svg>
                              ))}
                              <span className="text-[#4da6ff] text-xs ml-1 font-normal">{(Math.random() * 1000).toFixed(0)}</span>
                            </div>
                            <p className="text-base font-medium text-emerald-400 mt-1">৳{relProduct.price.toLocaleString()}</p>
                          </div>
                          <StockProgressBar stock={relProduct.stock} />
                        </div>
                      ))
                    }
                  </div>
                </div>

                {/* Verified Customer Reviews Section (D1 + Fallback Moderated) */}
                <ProductReviewsSection
                  productId={selectedProduct.id}
                  productName={selectedProduct.name}
                  defaultAuthorName={customerInfo?.name || ''}
                  defaultPhone={customerInfo?.phone || ''}
                  onReviewCountChange={(pid, approvedList) => {
                    setReviews((prev) => [
                      ...prev.filter((r) => r.productId !== pid),
                      ...approvedList,
                    ]);
                  }}
                  showToast={showToast}
                />

                {/* AI-Powered Recommendations Section */}
                <div className="w-full border-t border-[#1C3A6E] pt-8 pb-12">
                  <h2 className="text-xl font-bold mb-6 text-white flex items-center gap-2">
                    <svg className="w-5 h-5 text-[#4da6ff]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                    </svg>
                    AI-Powered Recommendations
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {products
                      .filter(p => p.id !== selectedProduct.id && p.category === selectedProduct.category)
                      .sort((a, b) => Math.abs(a.price - selectedProduct.price) - Math.abs(b.price - selectedProduct.price))
                      .slice(0, 5)
                      .map(aiProduct => (
                        <div 
                          key={`ai-${aiProduct.id}`} 
                          className="group relative flex flex-col cursor-pointer p-3 bg-[#061122] hover:shadow-lg hover:shadow-[#0055ff]/10 transition-shadow duration-200 border border-[#1C3A6E]/50 hover:border-[#4da6ff] rounded-lg"
                          onClick={() => {
                            setSelectedProduct(aiProduct);
                            setSelectedImageIndex(0);
                            const modalEl = document.querySelector('.overflow-y-auto.no-scrollbar');
                            if (modalEl) modalEl.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          <div className="relative w-full aspect-[3/4] object-contain overflow-hidden bg-[#0d0d0d] mb-3 border border-zinc-800 p-2">
                            <LazyImage
                              src={aiProduct.images?.[0]}
                              fallbackSrc="https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&q=80&w=800"
                              alt={aiProduct.name}
                              rootMargin="150px 0px"
                              className="w-full h-full object-contain"
                            />
                            <div className="absolute top-2 right-2 bg-black/80 p-1 rounded-full border border-[#4da6ff]/30 text-[#4da6ff]">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                              </svg>
                            </div>
                          </div>
                          <div className="space-y-1">
                            <a className="text-sm text-[#4da6ff] group-hover:text-[#99ccff] group-hover:underline line-clamp-2 leading-tight">{aiProduct.name}</a>
                            <div className="flex items-center gap-2 mt-1">
                              <p className="text-base font-medium text-emerald-400">৳{aiProduct.price.toLocaleString()}</p>
                              {aiProduct.originalPrice && aiProduct.originalPrice > aiProduct.price && (
                                <p className="text-[10px] text-zinc-500 line-through font-bold">৳{aiProduct.originalPrice.toLocaleString()}</p>
                              )}
                            </div>
                            <p className="text-[9px] text-[#4da6ff]/70 font-mono flex items-center gap-1">
                                <svg className="w-2.5 h-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                Matched by {aiProduct.category.toLowerCase()}
                            </p>
                          </div>
                          <StockProgressBar stock={aiProduct.stock} />
                        </div>
                      ))
                    }
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>
      )}

      {quickViewProduct && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={quickViewProduct.name}
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={handleCloseQuickView}></div>
          <div className={`relative w-full max-w-4xl max-h-[92dvh] border-t sm:border shadow-2xl flex flex-col overflow-hidden pb-safe sm:pb-0 animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200 ${isDark ? 'bg-[#0a0a0a] border-zinc-800 text-white' : 'bg-white border-zinc-200 text-zinc-900'}`}>
            {/* Close button */}
            <button
              type="button"
              onClick={handleCloseQuickView}
              aria-label="Close"
              className={`absolute top-3 right-3 sm:top-4 sm:right-4 z-20 w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center border rounded-full transition-colors cursor-pointer ${isDark ? 'text-zinc-200 hover:text-white bg-zinc-900/95 border-zinc-700' : 'text-zinc-700 hover:text-zinc-900 bg-white/95 border-zinc-300'}`}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain flex flex-col md:flex-row">
              <div className={`w-full md:w-1/2 flex flex-col justify-between p-4 sm:p-6 border-b md:border-b-0 md:border-r relative ${isDark ? 'bg-zinc-950 border-zinc-800' : 'bg-[#FAEDEB]/40 border-zinc-200'}`}>
                <div className="flex items-center justify-between gap-2 mb-3 pr-12 md:pr-0">
                  {quickViewProduct.originalPrice && quickViewProduct.originalPrice > quickViewProduct.price ? (
                    <span className={`px-2.5 py-1 text-xs font-semibold tabular-nums text-white ${isDark ? 'bg-[#0055ff]' : 'bg-zinc-900'}`}>
                      -{Math.round(((quickViewProduct.originalPrice - quickViewProduct.price) / quickViewProduct.originalPrice) * 100)}%
                    </span>
                  ) : <span />}

                  <div
                    role="tablist"
                    aria-label="Quick view media mode"
                    className={`inline-flex items-center p-0.5 border text-[11px] font-semibold uppercase tracking-wider ${isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'}`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={quickViewMediaTab === 'photos'}
                      onClick={() => setQuickViewMediaTab('photos')}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 transition-colors cursor-pointer ${
                        quickViewMediaTab === 'photos'
                          ? (isDark ? 'bg-white text-black' : 'bg-zinc-900 text-white')
                          : (isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900')
                      }`}
                    >
                      <ImageIcon size={12} />
                      <span>Photos</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={quickViewMediaTab === '3d'}
                      onClick={() => setQuickViewMediaTab('3d')}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 transition-colors cursor-pointer ${
                        quickViewMediaTab === '3d'
                          ? (isDark ? 'bg-[#0055ff] text-white' : 'bg-zinc-900 text-white')
                          : (isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900')
                      }`}
                    >
                      <Box size={12} />
                      <span>3D Preview</span>
                    </button>
                  </div>
                </div>

                {quickViewMediaTab === 'photos' ? (
                  <div className="flex-1 flex items-center justify-center min-h-[260px] sm:min-h-[380px]">
                    <img
                      loading="lazy"
                      src={quickViewProduct.images?.[0]}
                      referrerPolicy="no-referrer"
                      className="w-full h-auto max-h-[260px] sm:max-h-[370px] object-contain"
                      alt={quickViewProduct.name}
                    />
                  </div>
                ) : (
                  <Suspense
                    fallback={
                      <div className={`w-full h-[260px] sm:h-[380px] flex flex-col items-center justify-center gap-2 border ${isDark ? 'bg-[#0c0e14] border-zinc-800 text-zinc-400' : 'bg-zinc-100 border-zinc-200 text-zinc-600'}`}>
                        <div className="w-6 h-6 border-2 border-[#0055ff] border-t-transparent rounded-full animate-spin" />
                        <span className="text-[11px] font-semibold uppercase tracking-widest">Loading 3D Turntable…</span>
                      </div>
                    }
                  >
                    <QuickView3DPreview
                      product={quickViewProduct}
                      isDark={isDark}
                      activeColor={quickViewProduct.colors?.[0]}
                    />
                  </Suspense>
                )}
              </div>

              <div className="w-full md:w-1/2 p-5 sm:p-8 flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="space-y-1.5 md:pr-10">
                    <p className={`text-[11px] font-semibold uppercase tracking-[0.2em] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      {quickViewProduct.category} · {quickViewProduct.stock > 0 ? `${quickViewProduct.stock} in stock` : 'Out of stock'}
                    </p>
                    <h2 className={`heading-font text-2xl sm:text-3xl font-bold tracking-tight leading-tight ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                      {quickViewProduct.name}
                    </h2>
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex items-baseline gap-2.5 font-mono tabular-nums">
                        <p className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                          ৳{quickViewProduct.price.toLocaleString()}
                        </p>
                        {quickViewProduct.originalPrice && quickViewProduct.originalPrice > quickViewProduct.price && (
                          <p className="text-sm text-zinc-400 line-through">
                            ৳{quickViewProduct.originalPrice.toLocaleString()}
                          </p>
                        )}
                      </div>
                      {(() => {
                        const activeAlert = userPriceAlerts.find(a => a.productId === quickViewProduct.id && a.status === 'ACTIVE');
                        return (
                          <button
                            type="button"
                            onClick={() => setPriceAlertModalProduct(quickViewProduct)}
                            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors border cursor-pointer ${
                              activeAlert
                                ? (isDark ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-700')
                                : (isDark ? 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-white' : 'bg-zinc-50 border-zinc-300 text-zinc-700 hover:border-zinc-900')
                            }`}
                          >
                            {activeAlert ? <BellRing size={13} /> : <Bell size={13} />}
                            <span>{activeAlert ? `Alert < ৳${activeAlert.targetPrice.toLocaleString()}` : 'Price Alert'}</span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>

                  <p className={`text-sm line-clamp-3 leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    {quickViewProduct.description}
                  </p>

                  {/* Interactive S / M / L / XL Size Selector Buttons */}
                  <div className={`space-y-2 pt-3 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                    <div className="flex items-center justify-between">
                      <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Select Size
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsSizeGuideOpen(true)}
                        className={`min-h-[36px] text-xs font-medium hover:underline inline-flex items-center gap-1 cursor-pointer ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                      >
                        <Ruler size={12} /> Size Guide
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Select size">
                      {(quickViewProduct.sizes && quickViewProduct.sizes.length > 0 ? quickViewProduct.sizes : ['S', 'M', 'L', 'XL']).map(size => {
                        const qty = getSizeStock(quickViewProduct, size, quickViewProduct.colors?.[0]);
                        const isSizeOut = quickViewProduct.stock <= 0 || qty <= 0;
                        const isSelected = (selectedSize || quickViewProduct.sizes?.[0] || 'L') === size;
                        return (
                          <button
                            key={size}
                            type="button"
                            onClick={() => setSelectedSize(size)}
                            aria-pressed={isSelected}
                            className={`min-w-[46px] min-h-[44px] px-3 text-xs font-semibold border transition-colors cursor-pointer ${
                              isSelected
                                ? (isDark ? 'bg-white text-black border-white' : 'bg-zinc-900 text-white border-zinc-900')
                                : isSizeOut
                                  ? (isDark ? 'border-zinc-800 text-zinc-500 line-through' : 'border-zinc-200 text-zinc-400 line-through')
                                  : (isDark ? 'border-zinc-700 text-zinc-200 hover:border-white' : 'border-zinc-300 text-zinc-800 hover:border-zinc-900')
                            }`}
                          >
                            {size}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Sticky Bottom Action Bar on Mobile / Clean CTA Row on Desktop */}
                <div className={`sticky bottom-0 -mx-5 sm:mx-0 px-5 sm:px-0 py-3 sm:py-0 backdrop-blur-sm border-t sm:border-t-0 space-y-2.5 ${isDark ? 'bg-[#0a0a0a]/95 border-zinc-800' : 'bg-white/95 border-zinc-200'}`}>
                  {(() => {
                    const chosenSize = selectedSize || quickViewProduct.sizes?.[0] || 'L';
                    const qvStock = getSizeStock(quickViewProduct, chosenSize, quickViewProduct.colors?.[0]);
                    const isQvSoldOut = quickViewProduct.stock <= 0 || qvStock <= 0;
                    if (isQvSoldOut) {
                      const existingQvAlert = userRestockAlerts.find(
                        a => a.productId === quickViewProduct.id && a.status === 'ACTIVE' && (!chosenSize || a.size === chosenSize)
                      );
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setRestockModalContext({
                              product: quickViewProduct,
                              size: chosenSize,
                              color: quickViewProduct.colors?.[0],
                            })
                          }
                          className={`w-full min-h-[46px] text-white font-semibold uppercase tracking-wider text-xs flex items-center justify-center gap-2 cursor-pointer transition-all duration-150 motion-reduce:transform-none ${
                            isDark
                              ? 'bg-[#0055ff] shadow-[0_3px_0_0_#002d8a] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-none'
                              : 'bg-zinc-900 shadow-[0_3px_0_0_#000000] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-none'
                          }`}
                        >
                          {existingQvAlert ? <BellRing size={14} /> : <Bell size={14} />}
                          <span>{existingQvAlert ? `Alert Active (${existingQvAlert.size})` : 'Notify on Restock'}</span>
                        </button>
                      );
                    }
                    return (
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            addToCart(quickViewProduct, chosenSize, quickViewProduct.colors?.[0], 1, true);
                            setQuickViewProduct(null);
                          }}
                          className={`min-h-[46px] px-4 border font-semibold uppercase tracking-wider text-xs transition-all duration-150 cursor-pointer whitespace-nowrap motion-reduce:transform-none ${
                            isDark
                              ? 'bg-zinc-900 border-zinc-600 text-white hover:bg-zinc-800 shadow-[0_3px_0_0_#27272a] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-none'
                              : 'bg-white border-zinc-900 text-zinc-900 hover:bg-zinc-100 shadow-[0_3px_0_0_#18181b] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-none'
                          }`}
                        >
                          Add to Cart
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            addToCart(quickViewProduct, chosenSize, quickViewProduct.colors?.[0], 1, true);
                            setQuickViewProduct(null);
                            setIsCartOpen(false);
                            setIsCheckoutOpen(true);
                          }}
                          className={`min-h-[46px] px-4 text-white font-semibold uppercase tracking-wider text-xs transition-all duration-150 cursor-pointer whitespace-nowrap motion-reduce:transform-none ${
                            isDark
                              ? 'bg-[#0055ff] hover:bg-[#0044cc] shadow-[0_3px_0_0_#002d8a] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-none'
                              : 'bg-zinc-900 hover:bg-zinc-800 shadow-[0_3px_0_0_#000000] hover:-translate-y-0.5 active:translate-y-[2px] active:shadow-none'
                          }`}
                        >
                          Buy Now
                        </button>
                      </div>
                    );
                  })()}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickViewProduct(null);
                        setSelectedProduct(quickViewProduct);
                      }}
                      className={`min-h-[40px] inline-flex items-center text-xs font-semibold hover:underline cursor-pointer ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                    >
                      View Full Product Details →
                    </button>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`Check out ${quickViewProduct.name} (৳${quickViewProduct.price.toLocaleString()}) at ${window.location.origin}/#product=${quickViewProduct.id}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`min-h-[40px] inline-flex items-center text-xs font-medium hover:underline cursor-pointer ${isDark ? 'text-emerald-400' : 'text-[#15803d]'}`}
                    >
                      Share on WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {currentView !== ViewState.ADMIN_DASHBOARD && currentView !== ViewState.ADMIN_LOGIN && (
        <Footer 
          onSupportNavigate={handleSupportNavigate} 
          onAdminNavigate={handleAdminNavigate} 
          showToast={showToast} 
          socialSettings={socialSettings}
          isLiveEditMode={isLiveEditMode}
          selectedLiveElement={selectedLiveElement}
          setSelectedLiveElement={setSelectedLiveElement}
        />
      )}

      {/* Mobile Bottom Navigation (hidden when blocking modals or full-height drawers are open) */}
      {currentView !== ViewState.ADMIN_DASHBOARD &&
        currentView !== ViewState.ADMIN_LOGIN &&
        !isCheckoutOpen &&
        !selectedProduct &&
        !quickViewProduct &&
        !isCompareOpen &&
        !isSizeGuideOpen &&
        !priceAlertModalProduct &&
        !restockModalContext &&
        !isNavbarDrawerOpen &&
        !isNewsletterPopupOpen &&
        !showDiagnosticModal &&
        !expandedReviewImage && (
        <div className={`md:hidden fixed bottom-0 w-full z-50 backdrop-blur-md border-t pb-safe ${isDark ? 'bg-black/95 border-zinc-800' : 'bg-white/95 border-zinc-200'}`}>
          <div className="flex justify-around items-center h-16 px-2 relative">
            <button 
              type="button"
              onClick={() => { 
                setIsSearchOpen(false);
                setIsCartOpen(false);
                setCurrentView(ViewState.STORE); 
                setShopFilter('ALL'); 
                window.scrollTo(0,0); 
              }}
              className={`relative flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] px-2 transition-colors duration-300 ${
                currentView === ViewState.STORE && !isSearchOpen && !isCartOpen 
                  ? (isDark ? 'text-[#0055ff]' : 'text-zinc-900')
                  : (isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900')
              }`}
            >
              {currentView === ViewState.STORE && !isSearchOpen && !isCartOpen && (
                <>
                  <motion.div 
                    layoutId="mobile-nav-bg"
                    style={{ backgroundColor: 'rgba(0, 85, 255, 0.1)' }} className="absolute inset-0 rounded-lg -z-10"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                  <motion.div 
                    layoutId="mobile-nav-underline"
                    style={{ backgroundColor: '#0055ff' }} className="absolute bottom-0 left-2 right-2 h-1"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                </>
              )}
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span className="text-[8px] font-black uppercase tracking-wider">Home</span>
            </button>

            <button 
              type="button"
              onClick={() => {
                setIsCartOpen(false);
                setIsSearchOpen(!isSearchOpen);
              }}
              className={`relative flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] px-2 transition-colors duration-300 ${
                isSearchOpen 
                  ? (isDark ? 'text-[#0055ff]' : 'text-zinc-900')
                  : (isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900')
              }`}
            >
              {isSearchOpen && (
                <>
                  <motion.div 
                    layoutId="mobile-nav-bg"
                    style={{ backgroundColor: 'rgba(0, 85, 255, 0.1)' }} className="absolute inset-0 rounded-lg -z-10"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                  <motion.div 
                    layoutId="mobile-nav-underline"
                    style={{ backgroundColor: '#0055ff' }} className="absolute bottom-0 left-2 right-2 h-1"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                </>
              )}
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <span className="text-[8px] font-black uppercase tracking-wider">Search</span>
            </button>

            <button 
              type="button"
              onClick={() => {
                setIsSearchOpen(false);
                setIsCartOpen(!isCartOpen);
              }}
              className={`relative flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] px-2 transition-all duration-300 ${
                isCartOpen 
                  ? (isDark ? 'text-[#0055ff]' : 'text-zinc-900')
                  : cartBounce
                  ? `scale-110 ${isDark ? 'text-[#0055ff]' : 'text-zinc-900'}`
                  : (isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900')
              }`}
            >
              {isCartOpen && (
                <>
                  <motion.div 
                    layoutId="mobile-nav-bg"
                    style={{ backgroundColor: 'rgba(0, 85, 255, 0.1)' }} className="absolute inset-0 rounded-lg -z-10"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                  <motion.div 
                    layoutId="mobile-nav-underline"
                    style={{ backgroundColor: '#0055ff' }} className="absolute bottom-0 left-2 right-2 h-1"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                </>
              )}
              <div className="relative">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                </svg>
                {cart.length > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-[#0055ff] text-white text-[7px] font-black rounded-full h-3.5 w-3.5 flex items-center justify-center">
                    {cart.reduce((acc, item) => acc + item.quantity, 0)}
                  </span>
                )}
              </div>
              <span className="text-[8px] font-black uppercase tracking-wider">Cart</span>
            </button>

            <button 
              type="button"
              onClick={() => { 
                setIsSearchOpen(false);
                setIsCartOpen(false);
                setCurrentView(ViewState.TRACK_ORDER); 
                window.scrollTo(0, 0); 
              }}
              className={`relative flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] px-2 transition-colors duration-300 ${
                currentView === ViewState.TRACK_ORDER && !isSearchOpen && !isCartOpen 
                  ? (isDark ? 'text-[#0055ff]' : 'text-zinc-900')
                  : (isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900')
              }`}
            >
              {currentView === ViewState.TRACK_ORDER && !isSearchOpen && !isCartOpen && (
                <>
                  <motion.div 
                    layoutId="mobile-nav-bg"
                    style={{ backgroundColor: 'rgba(0, 85, 255, 0.1)' }} className="absolute inset-0 rounded-lg -z-10"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                  <motion.div 
                    layoutId="mobile-nav-underline"
                    style={{ backgroundColor: '#0055ff' }} className="absolute bottom-0 left-2 right-2 h-1"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                </>
              )}
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <span className="text-[8px] font-black uppercase tracking-wider">Track</span>
            </button>

            <button 
              type="button"
              onClick={() => {
                setIsSearchOpen(false);
                setIsCartOpen(false);
                if (customerInfo?.email) {
                  setCurrentView(ViewState.CUSTOMER_PROFILE);
                } else {
                  setCurrentView(ViewState.CUSTOMER_LOGIN);
                }
                window.scrollTo(0, 0);
              }}
              className={`relative flex flex-col items-center justify-center gap-1 min-w-[56px] min-h-[48px] px-2 transition-colors duration-300 ${
                (currentView === ViewState.CUSTOMER_LOGIN || currentView === ViewState.CUSTOMER_PROFILE) && !isSearchOpen && !isCartOpen 
                  ? (isDark ? 'text-[#0055ff]' : 'text-zinc-900')
                  : (isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900')
              }`}
            >
              {(currentView === ViewState.CUSTOMER_LOGIN || currentView === ViewState.CUSTOMER_PROFILE) && !isSearchOpen && !isCartOpen && (
                <>
                  <motion.div 
                    layoutId="mobile-nav-bg"
                    style={{ backgroundColor: 'rgba(0, 85, 255, 0.1)' }} className="absolute inset-0 rounded-lg -z-10"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                  <motion.div 
                    layoutId="mobile-nav-underline"
                    style={{ backgroundColor: '#0055ff' }} className="absolute bottom-0 left-2 right-2 h-1"
                    transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                  />
                </>
              )}
              <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span className="text-[8px] font-black uppercase tracking-wider">Profile</span>
            </button>
          </div>
        </div>
      )}

      {/* Chat Widget */}
      <Suspense fallback={null}>
        <ChatWidget 
          isOpen={isChatOpen}
          onToggle={() => setIsChatOpen(prev => !prev)}
          onSendMessage={customerChat.sendMessage}
          onRetryMessage={customerChat.retryMessage}
          onRetryAllFailed={customerChat.retryAllFailed}
          onMarkAsRead={customerChat.markAsRead}
          unreadCount={customerChat.unreadCount}
          failedCount={customerChat.failedCount}
          session={customerChat.session}
          messages={customerChat.messages}
          customerName={customerInfo.name || 'Guest'}
          isTyping={isAiTyping}
          onSubmitRating={handleRatingSubmit}
          activeProduct={selectedProduct || quickViewProduct || lastViewedProduct}
          hideFloatingTrigger={
            currentView === ViewState.ADMIN_DASHBOARD ||
            isCartOpen ||
            isSearchOpen ||
            isCheckoutOpen ||
            !!selectedProduct ||
            !!quickViewProduct ||
            isCompareOpen ||
            isSizeGuideOpen ||
            !!priceAlertModalProduct ||
            !!restockModalContext ||
            isNavbarDrawerOpen ||
            isNewsletterPopupOpen ||
            showDiagnosticModal ||
            !!expandedReviewImage
          }
        />
      </Suspense>

      {/* Recent Sales Simulated + Live Feed */}
      {(currentView === ViewState.STORE || currentView === ViewState.WISHLIST) && !isProductsLoading && (
        <Suspense fallback={null}>
          <RecentSalesFeed
            products={products}
            orders={orders}
            isVisible={
              (currentView === ViewState.STORE || currentView === ViewState.WISHLIST) &&
              !isChatOpen &&
              !isCartOpen &&
              !isCheckoutOpen &&
              !isSearchOpen &&
              !selectedProduct &&
              !quickViewProduct &&
              !priceAlertModalProduct &&
              !restockModalContext &&
              !isCompareOpen &&
              !isSizeGuideOpen &&
              !isNavbarDrawerOpen &&
              !isNewsletterPopupOpen &&
              !showDiagnosticModal &&
              !expandedReviewImage &&
              compareList.length === 0
            }
            onProductClick={(product) => {
              setSelectedSize('');
              setSelectedImageIndex(0);
              setSelectedProduct(product);
            }}
          />
        </Suspense>
      )}

      {/* Product Comparison Floating Bar */}
      <AnimatePresence>
        {compareList.length > 0 && (
          <motion.div 
            initial={{ y: 100 }}
            animate={{ y: 0 }}
            exit={{ y: 100 }}
            className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 z-[90] w-full max-w-xl px-4 pointer-events-none"
          >
            <div className={`backdrop-blur-xl border p-3.5 sm:p-4 shadow-xl flex items-center justify-between gap-3 pointer-events-auto rounded-2xl md:rounded-full ${
              isDark ? 'bg-[#010816]/90 border-zinc-800' : 'bg-white/95 border-zinc-200'
            }`}>
              <div className="flex items-center gap-3">
                <div className="flex -space-x-4 overflow-hidden">
                  {compareList.map(product => (
                    <div key={`compare-thumb-${product.id}`} className={`inline-block h-10 w-10 rounded-full ring-2 object-cover border overflow-hidden shrink-0 ${
                      isDark ? 'ring-[#010816] bg-zinc-900 border-zinc-800' : 'ring-white bg-zinc-100 border-zinc-200'
                    }`}>
                      <img loading="lazy" src={product.images[0]} alt="" className="w-full h-full object-cover" />
                    </div>
                  ))}
                </div>
                <div className="hidden sm:block">
                  <p className={`text-[11px] font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>{compareList.length} Items Selected</p>
                  <p className={`text-[10px] font-medium ${isDark ? 'text-[#4da6ff]' : 'text-zinc-600'}`}>{3 - compareList.length} slot(s) left</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button 
                  type="button"
                  onClick={() => setIsCompareOpen(true)}
                  disabled={compareList.length < 2}
                  className={`min-h-[44px] px-5 sm:px-6 py-2.5 text-[11px] font-semibold uppercase tracking-wider transition-all rounded-full ${
                    compareList.length >= 2
                      ? (isDark ? 'bg-[#0055ff] text-white shadow-md hover:scale-105 cursor-pointer' : 'bg-[#111111] text-white shadow-md hover:scale-105 cursor-pointer')
                      : (isDark ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed' : 'bg-zinc-200 text-zinc-500 cursor-not-allowed')
                  }`}
                >
                  {compareList.length < 2 ? 'Select 2+ to Compare' : 'Compare Now'}
                </button>
                <button 
                  type="button"
                  onClick={() => setCompareList([])}
                  aria-label="Clear comparison selection"
                  className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-zinc-500 hover:text-rose-500 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showBackToTop &&
          currentView === ViewState.STORE &&
          !isChatOpen &&
          !isCartOpen &&
          !isSearchOpen &&
          !isCheckoutOpen &&
          !selectedProduct &&
          !quickViewProduct &&
          !isCompareOpen &&
          !isSizeGuideOpen &&
          !priceAlertModalProduct &&
          !restockModalContext &&
          !isNavbarDrawerOpen &&
          !isNewsletterPopupOpen &&
          !showDiagnosticModal &&
          !expandedReviewImage && (
          <motion.button
            type="button"
            key="back-to-top"
            id="btn-back-to-top"
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className={`fixed bottom-36 right-4 md:bottom-24 md:right-6 z-[68] w-11 h-11 min-w-[44px] min-h-[44px] border rounded-full flex items-center justify-center shadow-lg transition-all cursor-pointer group ${
              isDark
                ? 'bg-black border-zinc-800 text-[#0055ff] hover:border-[#0055ff]'
                : 'bg-white border-zinc-300 text-zinc-900 hover:bg-zinc-900 hover:text-white'
            }`}
            title="Back to Top"
            aria-label="Back to Top"
          >
            <ArrowUp size={18} className="transition-transform group-hover:-translate-y-1" />
          </motion.button>
        )}
      </AnimatePresence>

      {isCompareOpen && (
        <Suspense fallback={null}>
          <ProductComparisonModal 
            isOpen={isCompareOpen}
            onClose={() => setIsCompareOpen(false)}
            products={compareList}
            onRemove={(p) => toggleCompare(p)}
          />
        </Suspense>
      )}

      {isSizeGuideOpen && (
        <Suspense fallback={null}>
          <SizeGuideModal 
            isOpen={isSizeGuideOpen}
            onClose={() => setIsSizeGuideOpen(false)}
            product={selectedProduct || undefined}
            socialSettings={socialSettings}
          />
        </Suspense>
      )}

      {!!priceAlertModalProduct && (
        <Suspense fallback={null}>
          <PriceDropAlertModal
            isOpen={!!priceAlertModalProduct}
            onClose={() => setPriceAlertModalProduct(null)}
            product={priceAlertModalProduct}
            loggedInEmail={loggedInCustomerEmail || null}
            loggedInUserId={firebaseAuthUser?.uid || auth.currentUser?.uid}
            existingAlert={
              priceAlertModalProduct
                ? userPriceAlerts.find(a => a.productId === priceAlertModalProduct.id && a.status === 'ACTIVE') || null
                : null
            }
            onLoginRequired={() => {
              setPriceAlertModalProduct(null);
              setSelectedProduct(null);
              setQuickViewProduct(null);
              setCurrentView(ViewState.CUSTOMER_LOGIN);
              window.scrollTo(0, 0);
            }}
            onGoogleSignIn={async () => {
              try {
                const user = await signInWithGoogle({ context: 'general', allowRedirectFallback: true });
                if (user && user.email) {
                  setCustomerInfo(prev => ({
                    ...prev,
                    email: user.email!,
                    name: user.displayName || prev.name
                  }));
                  setIsEmailVerified(true);
                  showToast(`Signed in as ${user.email}`);
                }
              } catch (err: any) {
                const friendly = getFriendlyAuthError(err);
                showToast(friendly.message);
              }
            }}
            onSuccessToast={(msg) => showToast(msg)}
          />
        </Suspense>
      )}

      {!!restockModalContext && (
        <Suspense fallback={null}>
          <RestockAlertModal
            isOpen={!!restockModalContext}
            onClose={() => setRestockModalContext(null)}
            product={restockModalContext?.product || null}
            initialSize={restockModalContext?.size}
            initialColor={restockModalContext?.color}
            loggedInEmail={loggedInCustomerEmail || null}
            loggedInUserId={firebaseAuthUser?.uid || auth.currentUser?.uid}
            existingAlerts={userRestockAlerts}
            onEmailSaved={(email) => setGuestRestockEmail(email)}
            onSuccessToast={(msg) => showToast(msg)}
          />
        </Suspense>
      )}

      {currentView === ViewState.STORE && !adminUser && (
        <Suspense fallback={null}>
          <NewsletterPopup
            isHomepage={currentView === ViewState.STORE && !adminUser}
            isReturningVisitor={
              Boolean(loggedInCustomerEmail) ||
              Boolean(firebaseAuthUser && !firebaseAuthUser.isAnonymous && firebaseAuthUser.email) ||
              Boolean(customerInfo.email?.trim()) ||
              orders.length > 0
            }
            hasBlockingOverlay={
              isCartOpen ||
              isSearchOpen ||
              isCheckoutOpen ||
              Boolean(selectedProduct) ||
              Boolean(quickViewProduct) ||
              isCompareOpen ||
              isSizeGuideOpen ||
              Boolean(priceAlertModalProduct) ||
              Boolean(restockModalContext) ||
              isNavbarDrawerOpen ||
              showDiagnosticModal ||
              Boolean(expandedReviewImage) ||
              isChatOpen ||
              isLiveEditMode
            }
            onVisibilityChange={setIsNewsletterPopupOpen}
            onCopyPromoCode={(code) => showToast(`Welcome code ${code} copied to clipboard.`)}
            onShopNow={() => handleStoreNavigate('ALL', true)}
          />
        </Suspense>
      )}

      {showDiagnosticModal && diagnosticReport && (
        <div
          id="google-diag-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Google OAuth Security Diagnostics"
          className="fixed inset-0 z-[210] flex items-center justify-center p-4 animate-in fade-in duration-300 font-sans"
        >
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={handleCloseDiagnosticModal} />
          <div className="relative bg-zinc-950 border border-zinc-800 w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden rounded-none shadow-[0_0_50px_rgba(0,85,255,0.15)] text-white pb-safe sm:pb-0">
            <header className="flex items-start justify-between gap-4 p-5 sm:p-6 border-b border-zinc-800 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 bg-[#0055ff]/10 border border-[#0055ff]/30 text-[#0055ff] shrink-0">
                  <svg className="w-5 h-5 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black uppercase tracking-widest text-[#0055ff] truncate">Google_OAuth_Security_Diagnostics</h3>
                  <p className="text-[10px] text-zinc-400 uppercase mt-0.5 tracking-wider">Automated Identity Integration Audit Tool</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={handleCloseDiagnosticModal}
                aria-label="Close"
                className="w-11 h-11 min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-900 rounded-full transition-colors cursor-pointer shrink-0"
                title="Close System diagnostics"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
              {/* Configuration Status Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3 bg-zinc-900/40 border border-zinc-900 flex flex-col justify-between">
                  <span className="text-[8px] font-black uppercase tracking-widest text-zinc-400">Iframe Sandbox?</span>
                  <span className={`text-[10px] font-bold mt-1 ${diagnosticReport.checks.isInIframe ? "text-amber-500" : "text-emerald-500"}`}>
                    {diagnosticReport.checks.isInIframe ? "⚠️ Sandbox (Nested)" : "✅ Direct Origin"}
                  </span>
                </div>
                <div className="p-3 bg-zinc-900/40 border border-zinc-900 flex flex-col justify-between">
                  <span className="text-[8px] font-black uppercase tracking-widest text-zinc-400">Auth Domain Set?</span>
                  <span className={`text-[10px] font-bold mt-1 ${diagnosticReport.checks.authDomainPresent ? "text-emerald-500" : "text-rose-500"}`}>
                    {diagnosticReport.checks.authDomainPresent ? "✅ Configured" : "❌ Missing Configuration"}
                  </span>
                </div>
                <div className="p-3 bg-zinc-900/40 border border-zinc-900 flex flex-col justify-between">
                  <span className="text-[8px] font-black uppercase tracking-widest text-zinc-400">Domain Match?</span>
                  <span className={`text-[10px] font-bold mt-1 ${diagnosticReport.checks.domainMatch ? "text-emerald-500" : "text-amber-500"}`}>
                    {diagnosticReport.checks.domainMatch ? "✅ Direct Alignment" : "⚠️ Cross-Origin Proxy"}
                  </span>
                </div>
              </div>

              {/* Host and Target Information */}
              <div className="bg-zinc-900/50 p-4 border border-zinc-900 space-y-2 text-[10px] font-mono">
                <div className="flex flex-wrap justify-between gap-2 border-b border-zinc-800/50 pb-1.5 text-zinc-400">
                  <span>Firebase Auth Domain:</span>
                  <span className="text-white font-bold break-all">{diagnosticReport.authDomain || "NULL"}</span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 pt-1.5 text-zinc-400">
                  <span>Client Host Origin:</span>
                  <span className="text-white font-bold break-all">{diagnosticReport.currentOrigin || "NULL"}</span>
                </div>
              </div>

              {/* Action/Result details */}
              <div className="border border-zinc-900 rounded-none overflow-hidden">
                <div className="bg-zinc-900 px-4 py-2 border-b border-zinc-800 flex justify-between items-center text-[9px] font-black uppercase tracking-widest">
                  <span>Diagnostic Output Log</span>
                  <span className={`px-2 py-0.5 text-[8px] ${
                    isDiagnosticRunning ? 'bg-amber-500 text-black animate-pulse' :
                    diagnosticReport.status === 'SUCCESS' ? 'bg-emerald-600 text-white' :
                    diagnosticReport.status === 'ERROR' ? 'bg-rose-600 text-white' : 'bg-zinc-800 text-zinc-400'
                  }`}>
                    {isDiagnosticRunning ? "RUNNING_SEQUENCE" : `${diagnosticReport.status}_STATE`}
                  </span>
                </div>
                
                <div className="p-4 bg-zinc-950 min-h-[100px] flex flex-col justify-center">
                  {isDiagnosticRunning ? (
                    <div className="flex flex-col items-center justify-center space-y-3 py-4 text-center">
                      <div className="w-8 h-8 border-2 border-[#0055ff]/30 border-t-[#0055ff] rounded-full animate-spin"></div>
                      <div>
                        <p className="text-[10px] font-black uppercase tracking-widest text-white animate-pulse">Awaiting Google Identity Popup...</p>
                        <p className="text-[8px] text-zinc-400 uppercase mt-1 tracking-wider">Please authorize connection when prompted.</p>
                      </div>
                    </div>
                  ) : diagnosticReport.status === 'SUCCESS' ? (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-emerald-400 font-mono">Status: SUCCESS_CONNECTION_GRANTED</p>
                      <p className="text-[10px] text-zinc-300 leading-relaxed">{diagnosticReport.message}</p>
                    </div>
                  ) : diagnosticReport.status === 'ERROR' ? (
                    <div className="space-y-4">
                      <div className="space-y-1">
                        <p className="text-xs font-black text-rose-500 uppercase font-mono tracking-wider flex items-center gap-1.5">
                          <span>❌ Connection Exception:</span>
                          <span className="bg-rose-500/10 px-2 py-0.5 text-[9px] text-rose-400 border border-rose-500/20 font-bold">{diagnosticReport.code || 'UNKNOWN'}</span>
                        </p>
                        <p className="text-[10px] text-zinc-300 font-bold mt-1.5">{diagnosticReport.message}</p>
                      </div>

                      {/* Technical Troubleshooting Advice */}
                      <div className="bg-zinc-900/80 p-4 border border-zinc-800 space-y-3">
                        <h4 className="text-[9px] font-black uppercase tracking-wider text-[#0055ff]">🔧 Actionable Troubleshooting Steps</h4>
                        
                        {diagnosticReport.code === 'auth/popup-closed-by-user' && (
                          <div className="text-[9px] text-zinc-400 leading-relaxed space-y-1">
                            <p>• <span className="text-white font-bold">Closed Window:</span> Ensure you do not close the signing popup before authorisation processes completely.</p>
                            <p>• <span className="text-white font-bold">Pop-up Blockers active:</span> Check your address bar for pop-up blocker shield warnings and configure "Always Allow" for this domain.</p>
                            <p>• <span className="text-white font-bold">Iframe Preview Restrictions:</span> This preview is sandboxed inside an iframe. Click the <span className="text-white font-bold">"Open in New Tab"</span> arrow icon at the top-right of your main viewport to open a direct root context session.</p>
                          </div>
                        )}

                        {diagnosticReport.code === 'auth/operation-not-allowed' && (
                          <div className="text-[9px] text-zinc-400 leading-relaxed space-y-1">
                            <p>• <span className="text-white font-bold">Provider Disabled:</span> Go to the Firebase Console &rarr; Authentication &rarr; Sign-in method.</p>
                            <p>• <span className="text-white font-bold">Google Sign-In:</span> Add or edit the <span className="text-white font-bold">Google</span> provider and click the "Enable" switch.</p>
                            <p>• <span className="text-white font-bold">Save:</span> Save settings and verify your authorization configuration is aligned.</p>
                          </div>
                        )}

                        {diagnosticReport.code !== 'auth/popup-closed-by-user' && diagnosticReport.code !== 'auth/operation-not-allowed' && (
                          <div className="text-[9px] text-zinc-400 leading-relaxed space-y-1 font-sans">
                            <p>• <span className="text-white font-bold">Authorized JavaScript Origin:</span> Ensure your current address (<code className="text-white bg-zinc-950 px-1 py-0.5 font-mono">{diagnosticReport.currentOrigin}</code>) is exactly registered in Google Cloud Project OAuth Client Credentials.</p>
                            <p>• <span className="text-white font-bold">Authorized Redirect URIs:</span> Ensure <code className="text-white bg-zinc-950 px-1 py-0.5 font-mono">{`https://${diagnosticReport.authDomain}/__/auth/handler`}</code> is registered inside Cloud Console credentials.</p>
                            <p>• <span className="text-white font-bold">Network Blocks:</span> Verify third-party cookies are allowed in browser settings, or retry using Google Chrome in Incognito mode with plugins disabled.</p>
                          </div>
                        )}
                      </div>

                      {/* Stack Trace Container */}
                      {diagnosticReport.stack && (
                        <div className="space-y-1">
                          <label className="text-[8px] font-black text-zinc-400 uppercase tracking-widest font-sans">Stack Audit Log</label>
                          <pre className="p-3 bg-zinc-900 border border-zinc-800 text-[8px] text-zinc-400 overflow-x-auto select-all max-h-36 font-mono leading-normal whitespace-pre">
                            {diagnosticReport.stack}
                          </pre>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center text-[10px] text-zinc-400 font-black uppercase tracking-wider font-sans">
                      Diagnostics Idle. Click "Run Connection Test" below.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <footer className="flex items-center gap-3 p-5 sm:p-6 pt-3 border-t border-zinc-800 shrink-0">
              <button
                type="button"
                onClick={handleGoogleAuthDiagnostics}
                disabled={isDiagnosticRunning}
                className="min-h-[44px] flex-1 py-3 bg-[#0055ff] hover:bg-[#0044cc] text-white text-[10px] font-black uppercase tracking-widest transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isDiagnosticRunning ? (
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24M14.83 14.83l4.24 4.24M14.83 9.17l4.24-4.24M9.17 14.83l-4.24 4.24"/></svg>
                )}
                {isDiagnosticRunning ? "Testing Connection..." : "Run Connection Test"}
              </button>
              <button
                type="button"
                onClick={handleCloseDiagnosticModal}
                className="min-h-[44px] px-6 py-3 border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700 text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer"
              >
                Dismiss
              </button>
            </footer>
          </div>
        </div>
      )}

      {expandedReviewImage && (
        <div 
          role="dialog"
          aria-modal="true"
          aria-label="Review image preview"
          className="fixed inset-0 bg-black/95 z-[250] flex items-center justify-center p-4 animate-in fade-in duration-200 cursor-zoom-out"
          onClick={handleCloseReviewImage}
        >
          <button 
            type="button"
            onClick={handleCloseReviewImage}
            aria-label="Close"
            className="absolute top-4 right-4 sm:top-6 sm:right-6 w-11 h-11 min-w-[44px] min-h-[44px] bg-zinc-900/90 hover:bg-zinc-800 text-white border border-zinc-700 rounded-full flex items-center justify-center cursor-pointer z-[260]"
            title="Close Lightbox"
          >
            <X size={20} />
          </button>
          <div className="relative max-w-4xl max-h-[85dvh] flex items-center justify-center" onClick={e => e.stopPropagation()}>
            <img 
              src={expandedReviewImage} 
              alt="Review snapshot zoom" 
              className="max-w-full max-h-[80dvh] object-contain border border-zinc-800" 
            />
          </div>
        </div>
      )}

      {/* Toast Notifications - Moved to Top Right to avoid ChatWidget overlap */}
      <div className="fixed top-24 right-4 z-[200] flex flex-col gap-2 pointer-events-none max-w-[calc(100vw-2rem)]">
        {toasts.map(toast => {
          const dismiss = () => setToasts(prev => prev.filter(t => t.id !== toast.id));
          const content = typeof toast.message === 'function' ? toast.message(dismiss) : toast.message;
          return toast.type === 'quickBuy' ? (
            <div key={toast.id} className="bg-[#020611] text-white p-4 border border-emerald-500 shadow-[0_0_30px_rgba(16,185,129,0.3)] animate-in slide-in-from-right slide-out-to-right fade-in pointer-events-auto min-w-[260px] max-w-full rounded-xl overflow-hidden relative">
              <div className="absolute top-0 left-0 w-2 h-full bg-emerald-500"></div>
              {content}
            </div>
          ) : (
            <div key={toast.id} className="bg-black text-white px-5 py-3.5 border border-[#0055ff] shadow-[0_0_20px_rgba(0,85,255,0.2)] animate-in slide-in-from-right fade-in pointer-events-auto min-w-[200px] max-w-full">
              <div className="flex items-center gap-3">
                <span className="w-1.5 h-1.5 bg-[#0055ff] animate-pulse shrink-0"></span>
                <div className="text-[10px] font-black uppercase tracking-widest">{content}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
