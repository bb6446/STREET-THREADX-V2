import React, { useState, useEffect, useMemo, useRef } from 'react';
import { User } from 'firebase/auth';
import {
  ShoppingBag,
  Package,
  Settings,
  Search,
  Phone,
  MessageCircle,
  Copy,
  Check,
  Plus,
  Edit3,
  Trash2,
  X,
  Upload,
  Link2,
  Loader2,
  AlertTriangle,
  ExternalLink,
  LogOut,
  Sun,
  Moon,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Save,
  Eye,
  EyeOff,
  Activity,
  Tag,
  Star,
  UserX,
  Printer,
  Percent,
  Globe,
  RotateCcw,
} from 'lucide-react';
import { DiscountCode, Order, Product, Review } from '../../../types';
import {
  StoreConfig,
  DEFAULT_STORE_CONFIG,
  DEFAULT_GLOBAL_SEO_DESCRIPTION,
  DEFAULT_GLOBAL_OG_IMAGE_URL,
  DEFAULT_GLOBAL_SEO_KEYWORDS,
  WhatsAppTemplate,
  WhatsAppTemplateCategory,
  isValidFacebookPixelId,
  isValidSeoOgImageUrl,
  normalizeSeoKeywords,
} from '../../services/storeConfigService';
import {
  BootstrapSummary,
  ensureAdminBootstrap,
} from '../../services/firebaseSyncService';
import { api, IncompleteLead, productToD1Payload } from '../../services/api';
import { FirebaseDiagnosticsPanel } from './FirebaseDiagnosticsPanel';
import { AdminCouponsTab } from './AdminCouponsTab';
import { AdminReviewsTab } from './AdminReviewsTab';
import { AdminLeadsTab } from './AdminLeadsTab';
import { PrintableInvoiceModal } from './PrintableInvoiceModal';
import { WhatsAppTemplatesManager } from './WhatsAppTemplatesManager';
import { WhatsAppQuickReplyModal, WhatsAppReplyTarget } from './WhatsAppQuickReplyModal';
import {
  BulkPriceAdjustmentModal,
  getProductRegularPrice,
} from './BulkPriceAdjustmentModal';
import { useStoreSettings } from '../../../hooks/useStoreSettings';
import { useTheme } from '../../../hooks/useTheme';
import { logOut } from '../../lib/firebase';
import {
  validateExternalImageUrl,
  compressImageToWebP,
  isSafeImageUrl,
} from '../../utils/imageOptimizer';
import { normalizeBdPhone } from '../../../utils/guestOrderStorage';

interface AdminDashboardAppProps {
  adminUser: User;
  onExitToStorefront: () => void;
  onOpenSmartPreview: (order: Order) => void;
  onOpenLegacySuite?: () => void;
  showToast: (msg: string) => void;
}

type AdminTab =
  | 'orders'
  | 'products'
  | 'coupons'
  | 'reviews'
  | 'leads'
  | 'settings'
  | 'sync';
type OrderStatusKey =
  | 'PENDING'
  | 'PAYMENT_VERIFIED'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

const ORDER_STATUS_OPTIONS: Array<{
  key: OrderStatusKey;
  label: string;
  textClass: string;
}> = [
  { key: 'PENDING', label: 'Pending', textClass: 'text-amber-600 dark:text-amber-400' },
  {
    key: 'PAYMENT_VERIFIED',
    label: 'Payment Verified',
    textClass: 'text-blue-600 dark:text-blue-400',
  },
  { key: 'PROCESSING', label: 'Processing', textClass: 'text-indigo-600 dark:text-indigo-400' },
  { key: 'SHIPPED', label: 'Shipped', textClass: 'text-sky-600 dark:text-sky-400' },
  { key: 'DELIVERED', label: 'Delivered', textClass: 'text-emerald-600 dark:text-emerald-400' },
  { key: 'CANCELLED', label: 'Cancelled', textClass: 'text-rose-600 dark:text-rose-400' },
];

const NEXT_STATUS_ACTION: Record<
  string,
  { next: OrderStatusKey; label: string } | null
> = {
  PENDING: { next: 'PAYMENT_VERIFIED', label: 'Verify Payment' },
  PAYMENT_VERIFIED: { next: 'PROCESSING', label: 'Start Processing' },
  PROCESSING: { next: 'SHIPPED', label: 'Mark Shipped' },
  SHIPPED: { next: 'DELIVERED', label: 'Mark Delivered' },
  DELIVERED: null,
  CANCELLED: null,
};

const ALL_SIZES = ['S', 'M', 'L', 'XL', 'XXL'] as const;
const PRODUCT_CATEGORIES: Product['category'][] = [
  'T-Shirts',
  'Hoodies',
  'Sweaters',
  'Accessories',
];

function formatWhatsAppNumber(rawPhone?: string): string | null {
  if (!rawPhone) return null;
  const normalized = normalizeBdPhone(rawPhone);
  if (/^01[3-9]\d{8}$/.test(normalized)) {
    return `88${normalized}`; // 8801XXXXXXXXX
  }
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.startsWith('880') ? digits : digits.startsWith('0') ? `88${digits}` : digits;
  }
  return null;
}

function getStatusMeta(rawStatus?: string) {
  const key = (rawStatus || 'PENDING').toUpperCase();
  return (
    ORDER_STATUS_OPTIONS.find((opt) => opt.key === key) || {
      key: 'PENDING' as OrderStatusKey,
      label: rawStatus || 'Pending',
      textClass: 'text-zinc-600 dark:text-zinc-400',
    }
  );
}

interface ProductFormState {
  id: string;
  name: string;
  category: Product['category'];
  regularPrice: string;
  discountPrice: string;
  sizes: string[];
  stock: string;
  featured: boolean;
  trending: boolean;
  description: string;
  images: string[];
  colors: string;
  status: 'Published' | 'Draft';
}

const EMPTY_PRODUCT_FORM: ProductFormState = {
  id: '',
  name: '',
  category: 'T-Shirts',
  regularPrice: '',
  discountPrice: '',
  sizes: ['M', 'L', 'XL'],
  stock: '20',
  featured: false,
  trending: false,
  description: '',
  images: [],
  colors: 'Jet Black, Vintage White',
  status: 'Published',
};

export const AdminDashboardApp: React.FC<AdminDashboardAppProps> = ({
  adminUser,
  onExitToStorefront,
  onOpenSmartPreview,
  onOpenLegacySuite,
  showToast,
}) => {
  const { isDark, toggleTheme } = useTheme();
  const { storeConfig, saveStoreConfig } = useStoreSettings();

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');

  // --- Orders State (Paginated D1 query via GET /api/admin/orders) ---
  const [liveOrders, setLiveOrders] = useState<Order[]>([]);
  const [olderOrders, setOlderOrders] = useState<Order[]>([]);
  const [ordersPage, setOrdersPage] = useState(1);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [isOrdersLoading, setIsOrdersLoading] = useState(true);
  const [isLoadingMoreOrders, setIsLoadingMoreOrders] = useState(false);
  const [ordersError, setOrdersError] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewScreenshotUrl, setPreviewScreenshotUrl] = useState<string | null>(null);
  const [printingOrder, setPrintingOrder] = useState<Order | null>(null);
  const [waReplyTarget, setWaReplyTarget] = useState<WhatsAppReplyTarget | null>(null);

  // --- Coupons, Reviews & Abandoned Leads State ---
  const [coupons, setCoupons] = useState<DiscountCode[]>([]);
  const [isCouponsLoading, setIsCouponsLoading] = useState(true);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [isReviewsLoading, setIsReviewsLoading] = useState(true);
  const [leads, setLeads] = useState<IncompleteLead[]>([]);
  const [isLeadsLoading, setIsLeadsLoading] = useState(true);

  // --- Products State ---
  const [products, setProducts] = useState<Product[]>([]);
  const [isProductsLoading, setIsProductsLoading] = useState(true);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [previousStockCache, setPreviousStockCache] = useState<Record<string, number>>({});
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [isBulkPriceModalOpen, setIsBulkPriceModalOpen] = useState(false);
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  // Product Add/Edit Modal State
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [productFormError, setProductFormError] = useState('');
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState<Product | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);

  // Image Optimizer State inside Product Modal
  const [imageInputTab, setImageInputTab] = useState<'url' | 'upload'>('url');
  const [cdnUrlInput, setCdnUrlInput] = useState('');
  const [isValidatingUrl, setIsValidatingUrl] = useState(false);
  const [imageFeedback, setImageFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isCompressingUpload, setIsCompressingUpload] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- Store Settings (`store_settings` in D1) State ---
  const [settingsForm, setSettingsForm] = useState<StoreConfig>(storeConfig || DEFAULT_STORE_CONFIG);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedAdminUid, setCopiedAdminUid] = useState(false);
  const [seoOgPreviewError, setSeoOgPreviewError] = useState(false);
  const [bootstrapSummary, setBootstrapSummary] = useState<BootstrapSummary | null>(null);

  // Sync settings form when storeConfig loads from D1
  useEffect(() => {
    setSettingsForm(storeConfig);
    setSeoOgPreviewError(false);
  }, [storeConfig]);

  const reloadProducts = async () => {
    setIsProductsLoading(true);
    try {
      const list = await api.getAdminProducts();
      setProducts(list);
    } catch (err: any) {
      showToast(err?.message || 'Unable to load products from D1.');
    } finally {
      setIsProductsLoading(false);
    }
  };

  const reloadOrders = async (silent: boolean = false) => {
    if (!silent) {
      setIsOrdersLoading(true);
      setOrdersError('');
    }
    try {
      const res = await api.getAdminOrders({ page: 1, limit: 25 });
      setLiveOrders(res.orders);
      setOrdersPage(1);
      setOlderOrders([]);
      setHasMoreOrders(res.pagination.hasMore);
      setOrdersError('');
    } catch (err: any) {
      if (!silent) {
        setOrdersError(
          err?.message || 'Unable to load orders from Cloudflare D1.'
        );
      }
    } finally {
      if (!silent) setIsOrdersLoading(false);
    }
  };

  const reloadCoupons = async () => {
    setIsCouponsLoading(true);
    try {
      const list = await api.getAdminCoupons();
      setCoupons(list);
    } catch {
      // Fallback already handled inside api.getAdminCoupons
    } finally {
      setIsCouponsLoading(false);
    }
  };

  const reloadReviews = async () => {
    setIsReviewsLoading(true);
    try {
      const list = await api.getAdminReviews();
      setReviews(list);
    } catch {
      // Fallback already handled inside api.getAdminReviews
    } finally {
      setIsReviewsLoading(false);
    }
  };

  const reloadLeads = async () => {
    setIsLeadsLoading(true);
    try {
      const list = await api.getAdminIncompleteLeads();
      setLeads(list);
    } catch {
      // Fallback already handled inside api.getAdminIncompleteLeads
    } finally {
      setIsLeadsLoading(false);
    }
  };

  // Load D1 products, orders, coupons, reviews, leads and verify Firebase Admin ID Token on mount
  useEffect(() => {
    let active = true;
    ensureAdminBootstrap(adminUser)
      .then((summary) => {
        if (active) setBootstrapSummary(summary);
      })
      .catch(() => {});

    reloadOrders(false);
    reloadProducts();
    reloadCoupons();
    reloadReviews();
    reloadLeads();

    // Gentle 25-second background refresh for incoming D1 orders
    const interval = window.setInterval(() => {
      if (active) reloadOrders(true);
    }, 25000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminUser.uid]);

  // Merge live top-25 page with any paginated older orders cleanly
  const allLoadedOrders = useMemo(() => {
    const map = new Map<string, Order>();
    liveOrders.forEach((o) => map.set(o.id, o));
    olderOrders.forEach((o) => {
      if (!map.has(o.id)) map.set(o.id, o);
    });
    return Array.from(map.values()).sort((a, b) => {
      const keyA = `${a.date || ''} ${a.time || ''}`;
      const keyB = `${b.date || ''} ${b.time || ''}`;
      return keyB.localeCompare(keyA);
    });
  }, [liveOrders, olderOrders]);

  // --- Lightweight Overview Analytics (ZERO extra Firestore reads) ---
  const analytics = useMemo(() => {
    const totalOrders = allLoadedOrders.length;
    const pendingVerification = allLoadedOrders.filter(
      (o) => (o.status || 'PENDING').toUpperCase() === 'PENDING'
    ).length;
    const totalRevenue = allLoadedOrders
      .filter((o) => (o.status || '').toUpperCase() !== 'CANCELLED')
      .reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const lowStockProducts = products.filter((p) => (Number(p.stock) || 0) <= 5);
    const outOfStockCount = products.filter((p) => (Number(p.stock) || 0) <= 0).length;

    return {
      totalOrders,
      pendingVerification,
      totalRevenue,
      lowStockCount: lowStockProducts.length,
      outOfStockCount,
    };
  }, [allLoadedOrders, products]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return allLoadedOrders.filter((order) => {
      const statusUpper = (order.status || 'PENDING').toUpperCase();
      if (orderStatusFilter !== 'ALL' && statusUpper !== orderStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.id.toLowerCase().includes(q) ||
        (order.customerName || '').toLowerCase().includes(q) ||
        (order.customerPhone || '').toLowerCase().includes(q) ||
        (order.senderNumber || '').toLowerCase().includes(q) ||
        (order.transactionId || '').toLowerCase().includes(q) ||
        (order.shippingAddress || '').toLowerCase().includes(q)
      );
    });
  }, [allLoadedOrders, orderSearch, orderStatusFilter]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productCategoryFilter !== 'ALL' && p.category !== productCategoryFilter) {
        return false;
      }
      if (lowStockOnly && (Number(p.stock) || 0) > 5) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, productCategoryFilter, lowStockOnly]);

  // Multi-select state derived values for Bulk Price Adjustment
  const selectedProductIdSet = useMemo(
    () => new Set(selectedProductIds),
    [selectedProductIds]
  );

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedProductIdSet.has(p.id)),
    [products, selectedProductIdSet]
  );

  const visibleSelectedCount = useMemo(
    () => filteredProducts.filter((p) => selectedProductIdSet.has(p.id)).length,
    [filteredProducts, selectedProductIdSet]
  );

  const allVisibleSelected =
    filteredProducts.length > 0 && visibleSelectedCount === filteredProducts.length;
  const someVisibleSelected =
    visibleSelectedCount > 0 && visibleSelectedCount < filteredProducts.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  useEffect(() => {
    setSelectedProductIds((prev) => {
      if (prev.length === 0) return prev;
      const validIds = new Set(products.map((p) => p.id));
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [products]);

  const toggleProductSelection = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const toggleSelectAllVisible = () => {
    if (filteredProducts.length === 0) return;
    const visibleIds = filteredProducts.map((p) => p.id);
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedProductIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedProductIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const clearProductSelection = () => {
    setSelectedProductIds([]);
  };

  // --- Handlers ---
  const handleLoadMoreOrders = async () => {
    if (!hasMoreOrders || isLoadingMoreOrders) return;
    setIsLoadingMoreOrders(true);
    try {
      const nextPage = ordersPage + 1;
      const next = await api.getAdminOrders({ page: nextPage, limit: 25 });
      setOlderOrders((prev) => [...prev, ...next.orders]);
      setOrdersPage(nextPage);
      setHasMoreOrders(next.pagination.hasMore);
    } catch {
      showToast('Failed to load additional orders.');
    } finally {
      setIsLoadingMoreOrders(false);
    }
  };

  const handleUpdateOrderStatus = async (order: Order, nextStatus: OrderStatusKey) => {
    if (updatingOrderId === order.id) return;
    setUpdatingOrderId(order.id);
    try {
      const note =
        nextStatus === 'PAYMENT_VERIFIED'
          ? `Payment verified (${order.paymentMethod || 'Advance'}${order.transactionId ? ` · TrxID: ${order.transactionId}` : ''})`
          : undefined;
      const updatedOrder = await api.updateAdminOrderStatus(order.id, nextStatus, note);
      setLiveOrders((prev) => prev.map((o) => (o.id === order.id ? updatedOrder : o)));
      setOlderOrders((prev) => prev.map((o) => (o.id === order.id ? updatedOrder : o)));
      showToast(`Order ${order.id} updated to ${getStatusMeta(nextStatus).label}`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update order status.');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleCopyText = async (value: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      showToast(`${label} copied`);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      showToast(`${label}: ${value}`);
    }
  };

  // --- Product Handlers ---
  const openAddProductModal = () => {
    setEditingProductId(null);
    setProductForm({
      ...EMPTY_PRODUCT_FORM,
      id: `stx-${Date.now().toString(36)}`,
    });
    setProductFormError('');
    setImageFeedback(null);
    setCdnUrlInput('');
    setIsProductModalOpen(true);
  };

  const openEditProductModal = (product: Product) => {
    setEditingProductId(product.id);
    const hasDiscount = Boolean(product.originalPrice && product.originalPrice > product.price);
    setProductForm({
      id: product.id,
      name: product.name,
      category: product.category,
      regularPrice: String(hasDiscount ? product.originalPrice : product.price),
      discountPrice: hasDiscount ? String(product.price) : '',
      sizes: Array.isArray(product.sizes) && product.sizes.length > 0 ? product.sizes : ['M', 'L'],
      stock: String(product.stock ?? 0),
      featured: Boolean(product.isBestSeller),
      trending: Boolean(product.isNewArrival),
      description: product.description || '',
      images: Array.isArray(product.images) ? product.images.filter(Boolean) : [],
      colors: Array.isArray(product.colors) && product.colors.length > 0 ? product.colors.join(', ') : 'Jet Black',
      status: product.status || 'Published',
    });
    setProductFormError('');
    setImageFeedback(null);
    setCdnUrlInput('');
    setIsProductModalOpen(true);
  };

  const handleAddExternalImageUrl = async () => {
    setImageFeedback(null);
    setIsValidatingUrl(true);
    const res = await validateExternalImageUrl(cdnUrlInput);
    setIsValidatingUrl(false);

    if (!res.valid) {
      setImageFeedback({ type: 'error', text: res.error || 'Invalid image URL.' });
      return;
    }

    if (productForm.images.includes(res.url)) {
      setImageFeedback({ type: 'error', text: 'This image is already attached.' });
      return;
    }

    setProductForm((prev) => ({
      ...prev,
      images: [...prev.images, res.url],
    }));
    setCdnUrlInput('');
    setImageFeedback({
      type: 'success',
      text: `Verified via ${res.provider} (${res.width}×${res.height}px)`,
    });
  };

  const handleCompressAndAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFeedback(null);
    setIsCompressingUpload(true);

    try {
      const compressed = await compressImageToWebP(file, 95, 1100);
      let finalUrl = compressed.dataUrl;
      let uploadedToR2 = false;

      // Upload compressed <100KB WebP directly to Cloudflare R2 via POST /api/admin/upload
      try {
        const res = await api.uploadAdminImage(
          compressed.blob,
          `${productForm.id || 'product'}.webp`
        );
        if (res?.url) {
          finalUrl = res.url;
          uploadedToR2 = true;
        }
      } catch {
        // Fallback to compact <100KB WebP dataUrl if R2_PUBLIC_URL isn't configured yet
      }

      setProductForm((prev) => ({
        ...prev,
        images: [...prev.images, finalUrl],
      }));
      setImageFeedback({
        type: 'success',
        text: uploadedToR2
          ? `Uploaded to Cloudflare R2 (${compressed.sizeKB}KB WebP · ${compressed.width}×${compressed.height}px)`
          : `Compressed ${compressed.originalSizeKB}KB → ${compressed.sizeKB}KB WebP (${compressed.width}×${compressed.height}px)`,
      });
    } catch (err: any) {
      setImageFeedback({
        type: 'error',
        text: err?.message || 'Could not process image file.',
      });
    } finally {
      setIsCompressingUpload(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductFormError('');

    const title = productForm.name.trim();
    const regularPriceNum = Number(productForm.regularPrice);
    const discountPriceNum = productForm.discountPrice.trim() ? Number(productForm.discountPrice) : 0;
    const stockNum = Number(productForm.stock);

    if (!title || title.length < 2) {
      setProductFormError('Enter a product title (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(regularPriceNum) || regularPriceNum <= 0) {
      setProductFormError('Enter a valid regular price greater than ৳0.');
      return;
    }
    if (discountPriceNum > 0 && discountPriceNum >= regularPriceNum) {
      setProductFormError('Discount price must be lower than the regular price.');
      return;
    }
    if (!Number.isFinite(stockNum) || stockNum < 0) {
      setProductFormError('Stock quantity must be 0 or greater.');
      return;
    }
    if (productForm.sizes.length === 0) {
      setProductFormError('Select at least one available size.');
      return;
    }

    const safeImages = productForm.images.filter(isSafeImageUrl);
    if (safeImages.length === 0) {
      setProductFormError('Add at least one valid product image URL or upload a compressed WebP image.');
      return;
    }

    const parsedColors = productForm.colors
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);

    const existing = editingProductId ? products.find((p) => p.id === editingProductId) : null;
    const effectivePrice = discountPriceNum > 0 ? Math.round(discountPriceNum) : Math.round(regularPriceNum);
    const originalPrice = discountPriceNum > 0 ? Math.round(regularPriceNum) : undefined;

    const payload: Product = {
      ...(existing || {}),
      id: editingProductId || productForm.id || `stx-${Date.now().toString(36)}`,
      name: title,
      category: productForm.category,
      price: effectivePrice,
      ...(originalPrice ? { originalPrice } : {}),
      stock: Math.round(stockNum),
      sizes: productForm.sizes,
      colors: parsedColors.length > 0 ? parsedColors : ['Jet Black'],
      images: safeImages,
      description: productForm.description.trim() || `${title} — heavyweight streetwear essential by Street ThreadX.`,
      isBestSeller: productForm.featured,
      isNewArrival: productForm.trending,
      status: productForm.status,
      taxCategory: existing?.taxCategory || 'Standard',
      sales: existing?.sales || 0,
      updatedAt: new Date().toISOString(),
    };

    // Explicitly strip originalPrice if discount was cleared
    if (!originalPrice && 'originalPrice' in payload) {
      delete payload.originalPrice;
    }

    setIsSavingProduct(true);
    try {
      if (editingProductId) {
        const d1Body = productToD1Payload(payload);
        await api.updateAdminProduct(editingProductId, d1Body);
      } else {
        await api.createAdminProduct(payload);
      }
      await reloadProducts();
      showToast(editingProductId ? `Updated "${title}"` : `Added "${title}" to catalog`);
      setIsProductModalOpen(false);
    } catch (err: any) {
      setProductFormError(err?.message || 'Failed to save product. Please try again.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleQuickStockToggle = async (product: Product) => {
    setBusyProductId(product.id);
    try {
      if ((product.stock || 0) > 0) {
        setPreviousStockCache((prev) => ({ ...prev, [product.id]: product.stock }));
        await api.updateAdminProduct(product.id, { stock: 0 });
        setProducts((prev) =>
          prev.map((item) => (item.id === product.id ? { ...item, stock: 0 } : item))
        );
        showToast(`Marked "${product.name}" Out of Stock`);
      } else {
        const restored = previousStockCache[product.id] || 15;
        await api.updateAdminProduct(product.id, { stock: restored });
        setProducts((prev) =>
          prev.map((item) => (item.id === product.id ? { ...item, stock: restored } : item))
        );
        showToast(`Restored "${product.name}" stock to ${restored}`);
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not update stock level.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleQuickPublishToggle = async (product: Product) => {
    setBusyProductId(product.id);
    const nextStatus = product.status === 'Published' ? 'Draft' : 'Published';
    try {
      await api.updateAdminProduct(product.id, { is_active: nextStatus === 'Published' });
      setProducts((prev) =>
        prev.map((item) => (item.id === product.id ? { ...item, status: nextStatus } : item))
      );
      showToast(`"${product.name}" is now ${nextStatus}`);
    } catch (err: any) {
      showToast(err?.message || 'Could not change product visibility.');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteConfirmProduct) return;
    setIsDeletingProduct(true);
    try {
      const removedId = deleteConfirmProduct.id;
      const removedName = deleteConfirmProduct.name;
      await api.deleteAdminProduct(removedId);
      setProducts((prev) => prev.filter((item) => item.id !== removedId));
      showToast(`Deleted "${removedName}"`);
      setDeleteConfirmProduct(null);
    } catch (err: any) {
      showToast(err?.message || 'Could not delete product.');
    } finally {
      setIsDeletingProduct(false);
    }
  };

  // --- Settings Save Handler ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsFeedback(null);

    if (!isValidFacebookPixelId(settingsForm.facebookPixelId)) {
      setSettingsFeedback({
        type: 'error',
        text: 'Facebook Pixel ID must contain digits only (5–20 digits) or be left blank.',
      });
      return;
    }

    const trimmedOgUrl = (settingsForm.ogImageUrl || '').trim();
    if (!isValidSeoOgImageUrl(trimmedOgUrl)) {
      setSettingsFeedback({
        type: 'error',
        text: 'OpenGraph Image URL must be a valid https://, http://, or root-relative (/...) URL.',
      });
      return;
    }

    const preparedConfig: StoreConfig = {
      ...settingsForm,
      seoDescription:
        (settingsForm.seoDescription || '').trim().slice(0, 320) ||
        DEFAULT_GLOBAL_SEO_DESCRIPTION,
      ogImageUrl: trimmedOgUrl || DEFAULT_GLOBAL_OG_IMAGE_URL,
      seoKeywords:
        normalizeSeoKeywords(settingsForm.seoKeywords || '') ||
        DEFAULT_GLOBAL_SEO_KEYWORDS,
    };

    setIsSavingSettings(true);
    try {
      const saved = await saveStoreConfig(preparedConfig);
      setSettingsForm(saved);
      setSeoOgPreviewError(false);
      setSettingsFeedback({
        type: 'success',
        text: 'Store settings and Global SEO metadata saved and synced live to the storefront.',
      });
      showToast('Store settings saved live');
    } catch (err: any) {
      setSettingsFeedback({
        type: 'error',
        text: err?.message || 'Failed to save store settings.',
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleSaveWhatsAppTemplates = async (nextTemplates: WhatsAppTemplate[]) => {
    const nextConfig: StoreConfig = {
      ...settingsForm,
      whatsappTemplates: nextTemplates,
    };
    const saved = await saveStoreConfig(nextConfig);
    setSettingsForm(saved);
  };

  const openWhatsAppReplyForOrder = (order: Order) => {
    const phone = order.customerPhone || order.senderNumber || '';
    const waPhone = formatWhatsAppNumber(phone);
    if (!waPhone) return;

    const statusUpper = (order.status || 'PENDING').toUpperCase();
    const preferredCategory: WhatsAppTemplateCategory =
      statusUpper === 'PENDING'
        ? 'PAYMENT'
        : statusUpper === 'SHIPPED'
        ? 'SHIPPING'
        : statusUpper === 'DELIVERED'
        ? 'SUPPORT'
        : 'ORDER';

    const itemsSummary =
      (order.orderItems || [])
        .map((it) => `${it.name} (${it.variant?.size || 'Std'}) ×${it.quantity}`)
        .join(', ') || `${order.items || 1} item(s)`;

    const total = Number(order.total) || 0;
    const dueCod =
      typeof order.dueAmount === 'number'
        ? order.dueAmount
        : Math.max(0, total - Number(order.advancePaid || 0));

    setWaReplyTarget({
      customerName: order.customerName || 'Customer',
      phone,
      waPhone,
      orderId: order.id,
      itemsSummary,
      total,
      dueCod,
      preferredCategory,
    });
  };

  const handleSignOut = async () => {
    await logOut();
    onExitToStorefront();
  };

  const pendingReviewsCount = useMemo(
    () => reviews.filter((r) => r.status === 'PENDING').length,
    [reviews]
  );

  const tabTitles: Record<AdminTab, { title: string; subtitle: string }> = {
    orders: {
      title: 'Orders & Payment Verification',
      subtitle: 'Real-time paginated feed (25 per page) with 1-click status, payment verification & packing slips.',
    },
    products: {
      title: 'Products & Inventory',
      subtitle: 'Add, edit, optimize images to WebP, and toggle stock in one click.',
    },
    coupons: {
      title: 'Promo Codes & Discounts',
      subtitle: 'Create percentage or fixed BDT discount codes validated live at checkout.',
    },
    reviews: {
      title: 'Customer Reviews Moderation',
      subtitle: 'Approve verified buyer ratings before publishing them on product pages.',
    },
    leads: {
      title: 'Abandoned Checkout Leads',
      subtitle: 'Recover incomplete guest checkouts with 1-click WhatsApp follow-up messages.',
    },
    settings: {
      title: 'Storefront Settings & Marketing',
      subtitle: 'Live announcement bar, Dhaka/Outside delivery fees, MFS numbers, and Meta Pixel.',
    },
    sync: {
      title: 'Firebase Sync & Security Rules',
      subtitle: 'Verify live Firestore reachability, automatic admin UID binding, and collection permissions.',
    },
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-900 dark:text-zinc-100 flex flex-col lg:flex-row font-sans">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white dark:bg-[#111113] border-r border-zinc-200 dark:border-zinc-800 z-30">
        <div className="h-16 px-5 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800">
          <span className="text-base font-bold tracking-tight text-zinc-900 dark:text-white whitespace-nowrap">
            STREET THREADX
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`w-full min-h-[42px] px-3 py-2 flex items-center justify-between text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'orders'
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <ShoppingBag className="w-4 h-4 shrink-0" />
              Orders
            </span>
            {analytics.pendingVerification > 0 && (
              <span className="font-mono text-xs tabular-nums opacity-90">
                {analytics.pendingVerification}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`w-full min-h-[42px] px-3 py-2 flex items-center justify-between text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'products'
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <Package className="w-4 h-4 shrink-0" />
              Products
            </span>
            <span className="font-mono text-xs tabular-nums opacity-80">{products.length}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('coupons')}
            className={`w-full min-h-[42px] px-3 py-2 flex items-center justify-between text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'coupons'
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <Tag className="w-4 h-4 shrink-0" />
              Coupons
            </span>
            <span className="font-mono text-xs tabular-nums opacity-80">
              {coupons.filter((c) => c.isActive).length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reviews')}
            className={`w-full min-h-[42px] px-3 py-2 flex items-center justify-between text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'reviews'
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <Star className="w-4 h-4 shrink-0" />
              Reviews
            </span>
            {pendingReviewsCount > 0 && (
              <span className="font-mono text-xs tabular-nums text-amber-500">
                {pendingReviewsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('leads')}
            className={`w-full min-h-[42px] px-3 py-2 flex items-center justify-between text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'leads'
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <UserX className="w-4 h-4 shrink-0" />
              Abandoned Leads
            </span>
            {leads.length > 0 && (
              <span className="font-mono text-xs tabular-nums opacity-90">{leads.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`w-full min-h-[42px] px-3 py-2 flex items-center gap-2.5 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'settings'
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Store Settings</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            className={`w-full min-h-[42px] px-3 py-2 flex items-center gap-2.5 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'sync'
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            <Activity className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Sync &amp; Rules</span>
          </button>
        </nav>

        <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
          <div className="px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400 truncate">
            {adminUser.email || adminUser.uid}
          </div>
          {onOpenLegacySuite && (
            <button
              type="button"
              onClick={onOpenLegacySuite}
              className="w-full min-h-[40px] px-3 py-2 flex items-center justify-between text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <span>POS &amp; Full Suite</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onExitToStorefront}
            className="w-full min-h-[40px] px-3 py-2 flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            View Storefront
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[40px] px-3 py-2 flex items-center gap-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0 pb-20 lg:pb-8">
        {/* Clean Single-Row Top Bar */}
        <header
          className={`sticky top-0 z-20 h-16 backdrop-blur-sm border-b px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 transition-colors ${
            isDark
              ? 'bg-[#111113]/95 border-zinc-800 text-zinc-100'
              : 'bg-white border-zinc-200 text-zinc-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 text-sm">
            <span
              className={`font-bold tracking-tight lg:hidden whitespace-nowrap ${
                isDark ? 'text-white' : 'text-zinc-900'
              }`}
            >
              STREET THREADX
            </span>
            <span
              className={`lg:hidden ${isDark ? 'text-zinc-700' : 'text-zinc-300'}`}
              aria-hidden="true"
            >
              /
            </span>
            <span
              className={`hidden lg:inline whitespace-nowrap ${
                isDark ? 'text-zinc-400' : 'text-zinc-500'
              }`}
            >
              Admin
            </span>
            <span
              className={`hidden lg:inline ${isDark ? 'text-zinc-700' : 'text-zinc-300'}`}
              aria-hidden="true"
            >
              /
            </span>
            <span
              className={`font-semibold truncate ${
                isDark ? 'text-white' : 'text-zinc-900'
              }`}
            >
              {activeTab === 'orders'
                ? 'Orders'
                : activeTab === 'products'
                ? 'Products'
                : activeTab === 'coupons'
                ? 'Coupons'
                : activeTab === 'reviews'
                ? 'Reviews'
                : activeTab === 'leads'
                ? 'Abandoned Leads'
                : activeTab === 'settings'
                ? 'Store Settings'
                : 'Sync & Rules'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={`w-10 h-10 flex items-center justify-center border transition-colors cursor-pointer ${
                isDark
                  ? 'border-zinc-800 bg-[#18181B] text-zinc-200 hover:bg-zinc-800 hover:text-white'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onExitToStorefront}
              className={`lg:hidden min-h-[40px] px-3 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                isDark
                  ? 'border-zinc-800 bg-[#18181B] text-zinc-200 hover:bg-zinc-800 hover:text-white'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
              }`}
            >
              Store
            </button>
            {activeTab === 'products' && (
              <button
                type="button"
                onClick={openAddProductModal}
                className={`min-h-[40px] px-4 py-2 text-xs font-semibold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isDark
                    ? 'bg-white text-zinc-900 hover:bg-zinc-200'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800'
                }`}
              >
                <Plus className="w-4 h-4" />
                Add Product
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Page Title */}
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-white">
              {tabTitles[activeTab].title}
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {tabTitles[activeTab].subtitle}
            </p>
          </div>

          {/* 4 Lightweight Overview Analytics Cards (Zero Extra Firestore Reads) */}
          <section
            aria-label="Store overview metrics"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
          >
            <button
              type="button"
              onClick={() => {
                setActiveTab('orders');
                setOrderStatusFilter('ALL');
              }}
              className="text-left bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 hover:border-zinc-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Total Orders</p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-zinc-900 dark:text-white">
                {analytics.totalOrders}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Loaded in current view
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('orders');
                setOrderStatusFilter('PENDING');
              }}
              className="text-left bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 hover:border-amber-500 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Pending Verification
              </p>
              <p
                className={`mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums ${
                  analytics.pendingVerification > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-zinc-900 dark:text-white'
                }`}
              >
                {analytics.pendingVerification}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Awaiting TrxID check
              </p>
            </button>

            <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Total Revenue (৳)
              </p>
              <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-zinc-900 dark:text-white">
                ৳{analytics.totalRevenue.toLocaleString()}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Excludes cancelled orders
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab('products');
                setLowStockOnly(true);
              }}
              className="text-left bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 hover:border-rose-500 transition-colors cursor-pointer"
            >
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Low Stock Alerts
              </p>
              <p
                className={`mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums ${
                  analytics.lowStockCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {analytics.lowStockCount}
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {analytics.outOfStockCount > 0
                  ? `${analytics.outOfStockCount} out of stock`
                  : 'All active items stocked'}
              </p>
            </button>
          </section>

          {/* ==============================================================
              TAB 1: REAL-TIME ORDER & PAYMENT VERIFICATION MANAGER
             ============================================================== */}
          {activeTab === 'orders' && (
            <section className="space-y-4">
              {/* Search & Status Filter Toolbar */}
              <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search STX ID, customer, phone, or TrxID..."
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                    />
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                    Showing {filteredOrders.length} of {allLoadedOrders.length} loaded
                  </div>
                </div>

                {/* Segmented Interactive Status Filter Tabs */}
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
                  {[
                    { key: 'ALL', label: 'All Orders' },
                    ...ORDER_STATUS_OPTIONS.map((o) => ({ key: o.key, label: o.label })),
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setOrderStatusFilter(tab.key)}
                      className={`min-h-[36px] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        orderStatusFilter === tab.key
                          ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {ordersError && (
                <div className="p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-sm flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{ordersError}</span>
                </div>
              )}

              {/* Loading Skeleton */}
              {isOrdersLoading ? (
                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
                  {[1, 2, 3, 4].map((row) => (
                    <div key={row} className="p-4 flex items-center justify-between gap-4 animate-pulse">
                      <div className="space-y-2 flex-1">
                        <div className="h-4 w-32 bg-zinc-200 dark:bg-zinc-800" />
                        <div className="h-3 w-56 bg-zinc-100 dark:bg-zinc-900" />
                      </div>
                      <div className="h-8 w-28 bg-zinc-200 dark:bg-zinc-800" />
                    </div>
                  ))}
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-10 text-center space-y-2">
                  <p className="text-base font-semibold text-zinc-900 dark:text-white">
                    No matching orders
                  </p>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {orderSearch || orderStatusFilter !== 'ALL'
                      ? 'Clear your search or status filter to view all orders.'
                      : 'New customer orders from Fast-Track Checkout will appear here in real time.'}
                  </p>
                  {(orderSearch || orderStatusFilter !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setOrderSearch('');
                        setOrderStatusFilter('ALL');
                      }}
                      className="mt-2 min-h-[40px] px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Desktop High-Density Orders Table */}
                  <div className="hidden lg:block bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-500 dark:text-zinc-400 bg-zinc-50/70 dark:bg-zinc-900/50">
                          <th className="py-3 px-4">Order</th>
                          <th className="py-3 px-4">Customer &amp; Contact</th>
                          <th className="py-3 px-4">Delivery &amp; Items</th>
                          <th className="py-3 px-4">Payment &amp; TrxID</th>
                          <th className="py-3 px-4 text-right">Total</th>
                          <th className="py-3 px-4">Status &amp; Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                        {filteredOrders.map((order) => {
                          const phone = order.customerPhone || order.senderNumber || '';
                          const waPhone = formatWhatsAppNumber(phone);
                          const waText = encodeURIComponent(
                            `Assalamu Alaikum ${order.customerName}, this is Street ThreadX regarding your order ${order.id}.`
                          );
                          const statusMeta = getStatusMeta(order.status);
                          const nextAction = NEXT_STATUS_ACTION[(order.status || 'PENDING').toUpperCase()];
                          const isBusy = updatingOrderId === order.id;

                          return (
                            <tr
                              key={order.id}
                              className="hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40 align-top transition-colors"
                            >
                              {/* Order ID & Date */}
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-semibold text-zinc-900 dark:text-white">
                                    {order.id}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyText(order.id, `id-${order.id}`, 'Order ID')}
                                    className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                                    title="Copy Order ID"
                                    aria-label={`Copy Order ID ${order.id}`}
                                  >
                                    {copiedId === `id-${order.id}` ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                                <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                                  {order.date} · {order.time}
                                </div>
                                <div className="mt-1.5 flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => setPrintingOrder(order)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                    Print Invoice
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onOpenSmartPreview(order)}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:underline cursor-pointer"
                                  >
                                    <FileText className="w-3 h-3" />
                                    Preview
                                  </button>
                                </div>
                              </td>

                              {/* Customer & Click-to-Call / WhatsApp */}
                              <td className="py-3.5 px-4 min-w-[200px]">
                                <div className="font-semibold text-zinc-900 dark:text-white">
                                  {order.customerName}
                                </div>
                                {phone && (
                                  <div className="font-mono text-xs text-zinc-600 dark:text-zinc-300 tabular-nums mt-0.5">
                                    {phone}
                                  </div>
                                )}
                                <div className="flex items-center gap-2 mt-2">
                                  {phone && (
                                    <a
                                      href={`tel:${phone.replace(/[^+\d]/g, '')}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
                                    >
                                      <Phone className="w-3 h-3" />
                                      Call
                                    </a>
                                  )}
                                  {waPhone && (
                                    <button
                                      type="button"
                                      onClick={() => openWhatsAppReplyForOrder(order)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors whitespace-nowrap cursor-pointer"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      WhatsApp
                                    </button>
                                  )}
                                </div>
                              </td>

                              {/* Delivery Address & Ordered Items */}
                              <td className="py-3.5 px-4 max-w-[280px]">
                                <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                                  {order.shippingAddress || 'No address provided'}
                                </p>
                                <div className="mt-2 space-y-1 border-t border-zinc-100 dark:border-zinc-800/80 pt-1.5">
                                  {(order.orderItems || []).length > 0 ? (
                                    order.orderItems.map((item, idx) => (
                                      <div
                                        key={`${order.id}-item-${idx}`}
                                        className="text-xs text-zinc-600 dark:text-zinc-400"
                                      >
                                        <span className="font-medium text-zinc-900 dark:text-zinc-200">
                                          {item.name}
                                        </span>
                                        {' · '}
                                        {item.variant?.size || 'Std'}
                                        {item.variant?.color ? ` / ${item.variant.color}` : ''}
                                        {' × '}
                                        <span className="font-mono tabular-nums font-semibold">
                                          {item.quantity}
                                        </span>
                                      </div>
                                    ))
                                  ) : (
                                    <span className="text-xs text-zinc-500">
                                      {order.items || 0} item(s)
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* Advance Payment Method & TrxID */}
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                                  {order.paymentMethod || 'COD'}
                                  {order.advancePaid ? (
                                    <span className="text-zinc-500 dark:text-zinc-400 font-normal font-mono tabular-nums">
                                      {' '}
                                      · Adv ৳{order.advancePaid.toLocaleString()}
                                    </span>
                                  ) : null}
                                </div>
                                {order.transactionId ? (
                                  <div className="flex items-center gap-1 mt-1">
                                    <code className="font-mono text-xs text-zinc-800 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-900 px-1.5 py-0.5">
                                      {order.transactionId}
                                    </code>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopyText(
                                          order.transactionId!,
                                          `trx-${order.id}`,
                                          'TrxID'
                                        )
                                      }
                                      className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                                      title="Copy TrxID"
                                    >
                                      {copiedId === `trx-${order.id}` ? (
                                        <Check className="w-3 h-3 text-emerald-600" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-xs text-zinc-400 mt-0.5">No TrxID</div>
                                )}
                                {order.transactionScreenshot && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewScreenshotUrl(order.transactionScreenshot!)
                                    }
                                    className="mt-1 inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                    View Receipt
                                  </button>
                                )}
                              </td>

                              {/* Total */}
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="font-mono font-bold tabular-nums text-zinc-900 dark:text-white">
                                  ৳{(Number(order.total) || 0).toLocaleString()}
                                </div>
                                {typeof order.dueAmount === 'number' && order.dueAmount > 0 && (
                                  <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                                    Due ৳{order.dueAmount.toLocaleString()}
                                  </div>
                                )}
                              </td>

                              {/* Status & 1-Click Progression */}
                              <td className="py-3.5 px-4 min-w-[200px] space-y-2">
                                <div className={`text-xs font-semibold ${statusMeta.textClass}`}>
                                  {statusMeta.label}
                                </div>

                                <div className="flex flex-col gap-1.5">
                                  {nextAction && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        handleUpdateOrderStatus(order, nextAction.next)
                                      }
                                      className="w-full min-h-[34px] px-3 py-1.5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                                    >
                                      {isBusy ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      )}
                                      {nextAction.label}
                                    </button>
                                  )}

                                  <select
                                    aria-label={`Change status for order ${order.id}`}
                                    disabled={isBusy}
                                    value={(order.status || 'PENDING').toUpperCase()}
                                    onChange={(e) =>
                                      handleUpdateOrderStatus(
                                        order,
                                        e.target.value as OrderStatusKey
                                      )
                                    }
                                    className="w-full min-h-[34px] px-2.5 py-1 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-zinc-900 dark:focus:border-white cursor-pointer"
                                  >
                                    {ORDER_STATUS_OPTIONS.map((opt) => (
                                      <option key={opt.key} value={opt.key}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card View (< lg) */}
                  <div className="lg:hidden space-y-3">
                    {filteredOrders.map((order) => {
                      const phone = order.customerPhone || order.senderNumber || '';
                      const waPhone = formatWhatsAppNumber(phone);
                      const waText = encodeURIComponent(
                        `Assalamu Alaikum ${order.customerName}, this is Street ThreadX regarding your order ${order.id}.`
                      );
                      const statusMeta = getStatusMeta(order.status);
                      const nextAction = NEXT_STATUS_ACTION[(order.status || 'PENDING').toUpperCase()];
                      const isBusy = updatingOrderId === order.id;

                      return (
                        <article
                          key={order.id}
                          className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3"
                        >
                          {/* Header row */}
                          <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-sm text-zinc-900 dark:text-white">
                                  {order.id}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(order.id, `m-id-${order.id}`, 'Order ID')}
                                  className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                                  aria-label="Copy Order ID"
                                >
                                  {copiedId === `m-id-${order.id}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                                {order.date} · {order.time}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-mono font-bold text-base tabular-nums text-zinc-900 dark:text-white">
                                ৳{(Number(order.total) || 0).toLocaleString()}
                              </p>
                              <p className={`text-xs font-semibold ${statusMeta.textClass}`}>
                                {statusMeta.label}
                              </p>
                            </div>
                          </div>

                          {/* Customer + Call / WhatsApp */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                                  {order.customerName}
                                </p>
                                {phone && (
                                  <p className="text-xs font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                                    {phone}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                {phone && (
                                  <a
                                    href={`tel:${phone.replace(/[^+\d]/g, '')}`}
                                    className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                    Call
                                  </a>
                                )}
                                {waPhone && (
                                  <button
                                    type="button"
                                    onClick={() => openWhatsAppReplyForOrder(order)}
                                    className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-700 dark:text-emerald-300 cursor-pointer"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    WhatsApp
                                  </button>
                                )}
                              </div>
                            </div>

                            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                              {order.shippingAddress}
                            </p>
                          </div>

                          {/* Ordered Items */}
                          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1">
                            {(order.orderItems || []).map((item, idx) => (
                              <div
                                key={`${order.id}-m-item-${idx}`}
                                className="flex items-center justify-between text-xs gap-2"
                              >
                                <span className="text-zinc-800 dark:text-zinc-200 truncate">
                                  {item.name} ({item.variant?.size || 'Std'}
                                  {item.variant?.color ? ` / ${item.variant.color}` : ''})
                                </span>
                                <span className="font-mono tabular-nums font-semibold text-zinc-600 dark:text-zinc-400 shrink-0">
                                  ×{item.quantity}
                                </span>
                              </div>
                            ))}
                          </div>

                          {/* Payment & TrxID */}
                          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-semibold text-zinc-900 dark:text-white">
                                {order.paymentMethod || 'COD'}
                              </span>
                              {order.transactionId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyText(
                                      order.transactionId!,
                                      `m-trx-${order.id}`,
                                      'TrxID'
                                    )
                                  }
                                  className="ml-2 font-mono text-zinc-700 dark:text-zinc-300 underline decoration-dotted"
                                >
                                  TrxID: {order.transactionId}
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              {order.transactionScreenshot && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewScreenshotUrl(order.transactionScreenshot!)
                                  }
                                  className="text-blue-600 dark:text-blue-400 font-medium"
                                >
                                  Receipt
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPrintingOrder(order)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-white font-semibold"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Print Invoice
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenSmartPreview(order)}
                                className="text-zinc-500 dark:text-zinc-400 font-medium underline"
                              >
                                Preview
                              </button>
                            </div>
                          </div>

                          {/* 1-Click Status Actions */}
                          <div className="pt-2 flex flex-col sm:flex-row gap-2">
                            {nextAction && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateOrderStatus(order, nextAction.next)}
                                className="flex-1 min-h-[44px] px-4 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-4 h-4" />
                                )}
                                {nextAction.label}
                              </button>
                            )}
                            <select
                              aria-label={`Change status for order ${order.id}`}
                              disabled={isBusy}
                              value={(order.status || 'PENDING').toUpperCase()}
                              onChange={(e) =>
                                handleUpdateOrderStatus(order, e.target.value as OrderStatusKey)
                              }
                              className="min-h-[44px] px-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200"
                            >
                              {ORDER_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.key} value={opt.key}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {/* Pagination Footer (protects Firestore free-tier read quota) */}
                  {hasMoreOrders && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        disabled={isLoadingMoreOrders}
                        onClick={handleLoadMoreOrders}
                        className="min-h-[44px] px-6 py-2.5 bg-white dark:bg-[#111113] border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-900 dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors inline-flex items-center gap-2 cursor-pointer"
                      >
                        {isLoadingMoreOrders && <Loader2 className="w-4 h-4 animate-spin" />}
                        Load 25 Older Orders
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* ==============================================================
              TAB 2: PRODUCT & INVENTORY CONTROL (CRUD + IMAGE OPTIMIZATION)
             ============================================================== */}
          {activeTab === 'products' && (
            <section className="space-y-4">
              {/* Filter Bar */}
              <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col md:flex-row gap-3 md:items-center justify-between">
                <div className="flex flex-col sm:flex-row gap-3 flex-1">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search product title or category..."
                      className="w-full min-h-[42px] pl-9 pr-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                    />
                  </div>

                  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {['ALL', ...PRODUCT_CATEGORIES].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setProductCategoryFilter(cat)}
                        className={`min-h-[38px] px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          productCategoryFilter === cat
                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                            : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                        }`}
                      >
                        {cat === 'ALL' ? 'All' : cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setLowStockOnly((prev) => !prev)}
                    className={`min-h-[40px] px-3 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      lowStockOnly
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                    }`}
                  >
                    Low Stock Only ({analytics.lowStockCount})
                  </button>
                  <button
                    type="button"
                    disabled={selectedProducts.length === 0}
                    onClick={() => setIsBulkPriceModalOpen(true)}
                    title={
                      selectedProducts.length === 0
                        ? 'Select products below to bulk adjust regular prices'
                        : `Bulk adjust regular prices for ${selectedProducts.length} selected product(s)`
                    }
                    className={`min-h-[40px] px-3.5 text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                      selectedProducts.length > 0
                        ? isDark
                          ? 'border-white bg-white text-zinc-900 hover:bg-zinc-200 cursor-pointer'
                          : 'border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer'
                        : isDark
                          ? 'border-zinc-800 bg-zinc-950 text-zinc-500 cursor-not-allowed'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-400 cursor-not-allowed'
                    }`}
                  >
                    <Percent className="w-3.5 h-3.5" />
                    Bulk Price{selectedProducts.length > 0 ? ` (${selectedProducts.length})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={openAddProductModal}
                    className="min-h-[40px] px-4 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Product
                  </button>
                </div>
              </div>

              {isProductsLoading ? (
                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="p-4 flex items-center gap-4 animate-pulse">
                      <div className="w-12 h-14 bg-zinc-200 dark:bg-zinc-800" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-48 bg-zinc-200 dark:bg-zinc-800" />
                        <div className="h-3 w-32 bg-zinc-100 dark:bg-zinc-900" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-10 text-center space-y-3">
                  <p className="text-base font-semibold text-zinc-900 dark:text-white">
                    No products found
                  </p>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    Add your first Street ThreadX drop or clear the active filter.
                  </p>
                  <button
                    type="button"
                    onClick={openAddProductModal}
                    className="min-h-[42px] px-5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add Product
                  </button>
                </div>
              ) : (
                <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
                  {/* Bulk Selection Bar */}
                  <div
                    className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                      isDark ? 'bg-zinc-950/80 text-zinc-200' : 'bg-zinc-50 text-zinc-800'
                    }`}
                  >
                    <label className="inline-flex items-center gap-2.5 min-h-[40px] pr-2 text-xs font-medium cursor-pointer select-none">
                      <input
                        ref={selectAllCheckboxRef}
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Select all visible products"
                        className="w-4 h-4 accent-zinc-900 dark:accent-white cursor-pointer"
                      />
                      <span>
                        Select all visible ({filteredProducts.length})
                      </span>
                    </label>

                    {selectedProducts.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono tabular-nums font-semibold">
                          {selectedProducts.length} selected
                        </span>
                        <button
                          type="button"
                          onClick={clearProductSelection}
                          className={`min-h-[36px] px-3 text-xs font-medium border transition-colors cursor-pointer ${
                            isDark
                              ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                              : 'border-zinc-300 text-zinc-700 hover:bg-zinc-200/70'
                          }`}
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsBulkPriceModalOpen(true)}
                          className={`min-h-[36px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                            isDark
                              ? 'bg-white text-zinc-900 hover:bg-zinc-200'
                              : 'bg-zinc-900 text-white hover:bg-zinc-800'
                          }`}
                        >
                          <Percent className="w-3.5 h-3.5" />
                          Bulk Adjust Price ({selectedProducts.length})
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`text-xs ${
                          isDark ? 'text-zinc-400' : 'text-zinc-500'
                        }`}
                      >
                        Select products to bulk update regular prices
                      </span>
                    )}
                  </div>

                  {filteredProducts.map((product) => {
                    const isOut = (product.stock || 0) <= 0;
                    const isLow = !isOut && (product.stock || 0) <= 5;
                    const isBusy = busyProductId === product.id;
                    const isSelected = selectedProductIdSet.has(product.id);
                    const hasDiscount = Boolean(
                      product.originalPrice && product.originalPrice > product.price
                    );
                    const regularPrice = getProductRegularPrice(product);

                    return (
                      <div
                        key={product.id}
                        className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                          isSelected
                            ? isDark
                              ? 'bg-zinc-900/70'
                              : 'bg-zinc-50'
                            : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-900/30'
                        }`}
                      >
                        {/* Selection Checkbox + Thumbnail + Info */}
                        <div className="flex items-center gap-3 min-w-0">
                          <label className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleProductSelection(product.id)}
                              aria-label={`Select ${product.name}`}
                              className="w-4 h-4 accent-zinc-900 dark:accent-white cursor-pointer"
                            />
                          </label>

                          <div className="w-14 h-16 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0 overflow-hidden">
                            {product.images?.[0] ? (
                              <img
                                src={product.images[0]}
                                alt={product.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-zinc-400">
                                <Package className="w-5 h-5" />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                                {product.name}
                              </h3>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                              <span>{product.category}</span>
                              <span aria-hidden="true">·</span>
                              {hasDiscount ? (
                                <>
                                  <span className="font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-200">
                                    Sale ৳{product.price.toLocaleString()}
                                  </span>
                                  <span className="font-mono tabular-nums line-through text-zinc-400">
                                    Reg ৳{regularPrice.toLocaleString()}
                                  </span>
                                </>
                              ) : (
                                <span className="font-mono tabular-nums font-semibold text-zinc-900 dark:text-zinc-200">
                                  Reg ৳{regularPrice.toLocaleString()}
                                </span>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>Sizes: {(product.sizes || []).join(', ') || 'M'}</span>
                              {product.isBestSeller && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-blue-600 dark:text-blue-400 font-medium">
                                    Featured
                                  </span>
                                </>
                              )}
                              {product.isNewArrival && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                    Trending
                                  </span>
                                </>
                              )}
                            </div>
                            <div className="text-xs font-mono tabular-nums">
                              <span
                                className={
                                  isOut
                                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                    : isLow
                                    ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }
                              >
                                {isOut ? 'Out of Stock (0)' : `In Stock: ${product.stock}`}
                              </span>
                              <span className="text-zinc-400 mx-2">·</span>
                              <span className="text-zinc-500 dark:text-zinc-400">
                                {product.status}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Quick Controls: 1-Click Out of Stock, Visibility, Edit, Delete */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickStockToggle(product)}
                            className={`min-h-[38px] px-3 text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                              isOut
                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                                : 'border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            }`}
                          >
                            {isOut ? 'Restock' : 'Mark Out of Stock'}
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickPublishToggle(product)}
                            title={product.status === 'Published' ? 'Hide from store (Draft)' : 'Publish to store'}
                            className="min-h-[38px] px-3 text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            {product.status === 'Published' ? (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                Active
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                Draft
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditProductModal(product)}
                            className="min-h-[38px] px-3 text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteConfirmProduct(product)}
                            aria-label={`Delete ${product.name}`}
                            className="min-h-[38px] w-10 flex items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-900 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ==============================================================
              TAB 2B: PROMO CODES & COUPON MANAGER
             ============================================================== */}
          {activeTab === 'coupons' && (
            <AdminCouponsTab
              coupons={coupons}
              setCoupons={setCoupons}
              isLoading={isCouponsLoading}
              showToast={showToast}
            />
          )}

          {/* ==============================================================
              TAB 2C: VERIFIED CUSTOMER REVIEWS MODERATION
             ============================================================== */}
          {activeTab === 'reviews' && (
            <AdminReviewsTab
              reviews={reviews}
              setReviews={setReviews}
              products={products}
              isLoading={isReviewsLoading}
              showToast={showToast}
            />
          )}

          {/* ==============================================================
              TAB 2D: ABANDONED CHECKOUT LEADS (WHATSAPP RECOVERY)
             ============================================================== */}
          {activeTab === 'leads' && (
            <AdminLeadsTab
              leads={leads}
              setLeads={setLeads}
              isLoading={isLeadsLoading}
              showToast={showToast}
              onOpenWhatsAppReply={(target) => setWaReplyTarget(target)}
            />
          )}

          {/* ==============================================================
              TAB 3: STOREFRONT SETTINGS & MARKETING CONTROLS
             ============================================================== */}
          {activeTab === 'settings' && (
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              <form
                onSubmit={handleSaveSettings}
                className="lg:col-span-2 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-6"
              >
                {settingsFeedback && (
                  <div
                    className={`p-3.5 border text-xs flex items-start gap-2.5 ${
                      settingsFeedback.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {settingsFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{settingsFeedback.text}</span>
                  </div>
                )}

                {/* Announcement Bar */}
                <div className="space-y-3 pb-6 border-b border-zinc-200 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                        Top Announcement Bar
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Displayed across the top of your storefront.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settingsForm.announcementEnabled}
                        onChange={(e) =>
                          setSettingsForm((prev) => ({
                            ...prev,
                            announcementEnabled: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-zinc-900 dark:accent-white"
                      />
                      Enabled
                    </label>
                  </div>

                  <input
                    type="text"
                    maxLength={240}
                    value={settingsForm.announcementText}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        announcementText: e.target.value,
                      }))
                    }
                    placeholder="Free Delivery on Orders Above ৳2000!"
                    className="w-full min-h-[44px] px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                  />

                  {settingsForm.announcementEnabled && settingsForm.announcementText.trim() && (
                    <div className="bg-zinc-900 text-white text-center py-2 px-3 text-xs font-medium">
                      Preview: {settingsForm.announcementText}
                    </div>
                  )}
                </div>

                {/* Delivery Charges */}
                <div className="space-y-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Delivery Charges (BDT)
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Automatically calculated during Fast-Track Guest Checkout.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Inside Dhaka (৳)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={settingsForm.deliveryChargeInsideDhaka}
                        onChange={(e) =>
                          setSettingsForm((prev) => ({
                            ...prev,
                            deliveryChargeInsideDhaka: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Outside Dhaka (৳)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={5000}
                        value={settingsForm.deliveryChargeOutsideDhaka}
                        onChange={(e) =>
                          setSettingsForm((prev) => ({
                            ...prev,
                            deliveryChargeOutsideDhaka: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        Free Delivery Above (৳)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={settingsForm.freeDeliveryThreshold}
                        onChange={(e) =>
                          setSettingsForm((prev) => ({
                            ...prev,
                            freeDeliveryThreshold: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="w-full min-h-[44px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                      />
                    </div>
                  </div>
                </div>

                {/* MFS Merchant / Personal Numbers */}
                <div className="space-y-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Mobile Payment Numbers (Checkout)
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Shown to customers at checkout with 1-tap copy before submitting TrxID.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {(['bKash', 'Nagad', 'Rocket'] as const).map((provider) => (
                      <div key={provider} className="space-y-1.5">
                        <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          {provider} Number
                        </label>
                        <input
                          type="tel"
                          value={settingsForm.merchantNumbers[provider]}
                          onChange={(e) =>
                            setSettingsForm((prev) => ({
                              ...prev,
                              merchantNumbers: {
                                ...prev.merchantNumbers,
                                [provider]: e.target.value,
                              },
                            }))
                          }
                          placeholder="01XXXXXXXXX"
                          className="w-full min-h-[44px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Facebook Pixel ID */}
                <div className="space-y-3 pb-6 border-b border-zinc-200 dark:border-zinc-800">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      Meta / Facebook Pixel ID
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Optional numeric Pixel ID. Automatically injected into the storefront when set.
                    </p>
                  </div>

                  <input
                    type="text"
                    inputMode="numeric"
                    value={settingsForm.facebookPixelId}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        facebookPixelId: e.target.value.replace(/[^\d]/g, '').slice(0, 20),
                      }))
                    }
                    placeholder="e.g. 123456789012345"
                    className="w-full max-w-sm min-h-[44px] px-3.5 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                  />
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {settingsForm.facebookPixelId
                      ? `Pixel ${settingsForm.facebookPixelId} will track PageView events on storefront visits.`
                      : 'Leave blank to disable Meta Pixel tracking.'}
                  </p>
                </div>

                {/* Global SEO & OpenGraph Metadata */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                        <Globe className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                        Global SEO &amp; OpenGraph Metadata
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Dynamically updates default search descriptions, keywords, and social share cards via <code className="font-mono">useDocumentMetadata</code>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSeoOgPreviewError(false);
                        setSettingsForm((prev) => ({
                          ...prev,
                          seoDescription: DEFAULT_GLOBAL_SEO_DESCRIPTION,
                          ogImageUrl: DEFAULT_GLOBAL_OG_IMAGE_URL,
                          seoKeywords: DEFAULT_GLOBAL_SEO_KEYWORDS,
                        }));
                        showToast('Restored default SEO values (save to apply)');
                      }}
                      className="min-h-[36px] px-3 py-1.5 border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset Defaults
                    </button>
                  </div>

                  {/* Site Description */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="admin-seo-description"
                        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Global Site Description
                      </label>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          (settingsForm.seoDescription || '').trim().length > 160
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {(settingsForm.seoDescription || '').trim().length} / 160 optimal (max 320)
                      </span>
                    </div>
                    <textarea
                      id="admin-seo-description"
                      rows={3}
                      maxLength={320}
                      value={settingsForm.seoDescription}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          seoDescription: e.target.value,
                        }))
                      }
                      placeholder={DEFAULT_GLOBAL_SEO_DESCRIPTION}
                      className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white resize-y min-h-[84px]"
                    />
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Recommended 120–160 characters for clean Google &amp; social snippet display. Leave empty to fall back to the built-in brand summary.
                    </p>
                  </div>

                  {/* OpenGraph Image URL */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-seo-og-image"
                      className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                    >
                      OpenGraph Share Image URL
                    </label>
                    <input
                      id="admin-seo-og-image"
                      type="text"
                      maxLength={500}
                      value={settingsForm.ogImageUrl}
                      onChange={(e) => {
                        setSeoOgPreviewError(false);
                        setSettingsForm((prev) => ({
                          ...prev,
                          ogImageUrl: e.target.value,
                        }));
                      }}
                      placeholder={DEFAULT_GLOBAL_OG_IMAGE_URL}
                      className={`w-full min-h-[44px] px-3.5 py-2 bg-zinc-50 dark:bg-zinc-950 border text-sm font-mono text-zinc-900 dark:text-white focus:outline-none ${
                        !isValidSeoOgImageUrl(settingsForm.ogImageUrl)
                          ? 'border-rose-500 focus:border-rose-500'
                          : 'border-zinc-200 dark:border-zinc-800 focus:border-zinc-900 dark:focus:border-white'
                      }`}
                    />
                    {!isValidSeoOgImageUrl(settingsForm.ogImageUrl) ? (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        Enter a valid <code className="font-mono">https://</code>, <code className="font-mono">http://</code>, or root-relative (<code className="font-mono">/path.jpg</code>) image URL.
                      </p>
                    ) : (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Used for <code className="font-mono">og:image</code> and <code className="font-mono">twitter:image</code> when sharing storefront links (recommended 1200×630px).
                      </p>
                    )}
                  </div>

                  {/* Global Keywords */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="admin-seo-keywords"
                        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        Global Keywords (Comma-Separated)
                      </label>
                      <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        {
                          (settingsForm.seoKeywords || '')
                            .split(',')
                            .map((k) => k.trim())
                            .filter(Boolean).length
                        }{' '}
                        / 25 keywords
                      </span>
                    </div>
                    <input
                      id="admin-seo-keywords"
                      type="text"
                      maxLength={320}
                      value={settingsForm.seoKeywords}
                      onChange={(e) =>
                        setSettingsForm((prev) => ({
                          ...prev,
                          seoKeywords: e.target.value,
                        }))
                      }
                      placeholder={DEFAULT_GLOBAL_SEO_KEYWORDS}
                      className="w-full min-h-[44px] px-3.5 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                    />
                  </div>

                  {/* Live Search & Social Card Preview */}
                  <div className="p-4 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Live Search &amp; OpenGraph Preview
                    </p>
                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                      <div className="w-full sm:w-36 aspect-[1.91/1] bg-zinc-200 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                        {isValidSeoOgImageUrl(settingsForm.ogImageUrl) && !seoOgPreviewError ? (
                          <img
                            src={(settingsForm.ogImageUrl || '').trim() || DEFAULT_GLOBAL_OG_IMAGE_URL}
                            alt="OpenGraph share card preview"
                            onError={() => setSeoOgPreviewError(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-1 p-2 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
                            <ImageIcon className="w-4 h-4" />
                            <span>Image unavailable</span>
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 truncate">
                          {typeof window !== 'undefined' ? window.location.origin : 'https://streetthreadx.store'}
                        </p>
                        <p className="text-sm font-semibold text-zinc-900 dark:text-white truncate">
                          STREET THREADX. | Premium Minimalist Streetwear
                        </p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                          {(settingsForm.seoDescription || '').trim() || DEFAULT_GLOBAL_SEO_DESCRIPTION}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    className="min-h-[44px] px-6 py-2.5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-sm font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    {isSavingSettings ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Save Store Settings
                  </button>
                </div>
              </form>

              {/* Right Column: Admin Security & UID Helper */}
              <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                    Admin Security Identity
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Use this Firebase UID in Cloudflare Pages (<code className="font-mono">VITE_ADMIN_UID</code>) and <code className="font-mono">firestore.rules</code> to lock admin access exclusively to your account.
                  </p>
                </div>

                <div className="p-3 bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">Signed-in Admin</span>
                    <span className="font-medium text-zinc-900 dark:text-white break-all">
                      {adminUser.email || 'UID Authenticated'}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
                    <span className="text-zinc-500 dark:text-zinc-400 block mb-1">Firebase UID</span>
                    <div className="flex items-center justify-between gap-2">
                      <code className="font-mono text-[11px] text-zinc-900 dark:text-zinc-100 break-all">
                        {adminUser.uid}
                      </code>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(adminUser.uid);
                            setCopiedAdminUid(true);
                            showToast('Admin UID copied');
                            setTimeout(() => setCopiedAdminUid(false), 2000);
                          } catch {
                            showToast(adminUser.uid);
                          }
                        }}
                        className="p-1.5 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 shrink-0 cursor-pointer"
                        title="Copy Admin UID"
                      >
                        {copiedAdminUid ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {storeConfig.updatedAt && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Last updated {new Date(storeConfig.updatedAt).toLocaleString()}
                  </p>
                )}
              </div>

              {/* WhatsApp Quick-Reply Templates Manager */}
              <div className="lg:col-span-3">
                <WhatsAppTemplatesManager
                  templates={settingsForm.whatsappTemplates || DEFAULT_STORE_CONFIG.whatsappTemplates}
                  onSaveTemplates={handleSaveWhatsAppTemplates}
                  showToast={showToast}
                />
              </div>
            </section>
          )}

          {/* ==============================================================
              TAB 4: FIREBASE SYNC & RULES DIAGNOSTICS
             ============================================================== */}
          {activeTab === 'sync' && (
            <FirebaseDiagnosticsPanel
              adminUser={adminUser}
              bootstrapSummary={bootstrapSummary}
              onBootstrapComplete={(summary) => {
                setBootstrapSummary(summary);
                reloadProducts();
              }}
              showToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="Admin sections"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-[#111113] border-t border-zinc-200 dark:border-zinc-800 flex items-stretch overflow-x-auto no-scrollbar"
      >
        {(
          [
            { key: 'orders', label: 'Orders', icon: ShoppingBag },
            { key: 'products', label: 'Products', icon: Package },
            { key: 'coupons', label: 'Coupons', icon: Tag },
            { key: 'reviews', label: 'Reviews', icon: Star },
            { key: 'leads', label: 'Leads', icon: UserX },
            { key: 'settings', label: 'Settings', icon: Settings },
            { key: 'sync', label: 'Sync', icon: Activity },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`min-h-[56px] min-w-[72px] flex-1 shrink-0 px-2 flex flex-col items-center justify-center gap-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeTab === key
                ? 'text-zinc-900 dark:text-white bg-zinc-100/80 dark:bg-zinc-900'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* ==============================================================
          ADD / EDIT PRODUCT MODAL (With Zero-Cost Image Optimization)
         ============================================================== */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => !isSavingProduct && setIsProductModalOpen(false)}
          />
          <div className="relative w-full max-w-2xl max-h-[92dvh] overflow-y-auto bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-zinc-800">
              <div>
                <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
                  {editingProductId ? 'Edit Product' : 'Add New Product'}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Changes sync immediately to Firestore and the storefront catalog.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsProductModalOpen(false)}
                aria-label="Close product modal"
                className="w-10 h-10 flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {productFormError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{productFormError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="space-y-4">
              {/* Title + Category */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Product Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Heavyweight Drop-Shoulder Tee"
                    className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Category *
                  </label>
                  <select
                    value={productForm.category}
                    onChange={(e) =>
                      setProductForm((p) => ({
                        ...p,
                        category: e.target.value as Product['category'],
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Price, Discount Price, Stock */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Regular Price (৳) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={productForm.regularPrice}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, regularPrice: e.target.value }))
                    }
                    placeholder="1450"
                    className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Discount Price (৳, optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={productForm.discountPrice}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, discountPrice: e.target.value }))
                    }
                    placeholder="1190"
                    className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Stock Quantity *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={productForm.stock}
                    onChange={(e) => setProductForm((p) => ({ ...p, stock: e.target.value }))}
                    placeholder="25"
                    className="w-full min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm font-mono tabular-nums text-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Sizes & Colors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Sizes *
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_SIZES.map((sz) => {
                      const active = productForm.sizes.includes(sz);
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() =>
                            setProductForm((prev) => ({
                              ...prev,
                              sizes: active
                                ? prev.sizes.filter((s) => s !== sz)
                                : [...prev.sizes, sz],
                            }))
                          }
                          className={`min-w-[42px] min-h-[38px] px-3 text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-zinc-900 dark:border-white'
                              : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Colors (comma separated)
                  </label>
                  <input
                    type="text"
                    value={productForm.colors}
                    onChange={(e) => setProductForm((p) => ({ ...p, colors: e.target.value }))}
                    placeholder="Jet Black, Vintage White"
                    className="w-full min-h-[38px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Featured / Trending / Active Toggles */}
              <div className="flex flex-wrap items-center gap-5 py-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.featured}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, featured: e.target.checked }))
                    }
                    className="w-4 h-4 accent-zinc-900 dark:accent-white"
                  />
                  Featured / Best Seller
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.trending}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, trending: e.target.checked }))
                    }
                    className="w-4 h-4 accent-zinc-900 dark:accent-white"
                  />
                  Trending / New Drop
                </label>

                <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.status === 'Published'}
                    onChange={(e) =>
                      setProductForm((p) => ({
                        ...p,
                        status: e.target.checked ? 'Published' : 'Draft',
                      }))
                    }
                    className="w-4 h-4 accent-zinc-900 dark:accent-white"
                  />
                  Published on Storefront
                </label>
              </div>

              {/* Zero-Cost Fast Image Handling */}
              <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Product Images *
                  </label>
                  <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-900 p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setImageInputTab('url');
                        setImageFeedback(null);
                      }}
                      className={`px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                        imageInputTab === 'url'
                          ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      CDN URL
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImageInputTab('upload');
                        setImageFeedback(null);
                      }}
                      className={`px-2.5 py-1 text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                        imageInputTab === 'upload'
                          ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Compress WebP (&lt;100KB)
                    </button>
                  </div>
                </div>

                {imageInputTab === 'url' ? (
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={cdnUrlInput}
                      onChange={(e) => setCdnUrlInput(e.target.value)}
                      placeholder="https://res.cloudinary.com/... or https://pub-xxx.r2.dev/..."
                      className="flex-1 min-h-[42px] px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={isValidatingUrl || !cdnUrlInput.trim()}
                      onClick={handleAddExternalImageUrl}
                      className="min-h-[42px] px-4 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {isValidatingUrl && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      Validate &amp; Add
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 bg-zinc-50 dark:bg-zinc-950 border border-dashed border-zinc-300 dark:border-zinc-700">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleCompressAndAttachFile}
                      className="text-xs text-zinc-600 dark:text-zinc-300 file:mr-3 file:py-2 file:px-3 file:border-0 file:text-xs file:font-semibold file:bg-zinc-900 file:text-white dark:file:bg-white dark:file:text-zinc-900 cursor-pointer"
                    />
                    {isCompressingUpload && (
                      <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Compressing to WebP...
                      </span>
                    )}
                  </div>
                )}

                {imageFeedback && (
                  <p
                    className={`text-xs ${
                      imageFeedback.type === 'success'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {imageFeedback.text}
                  </p>
                )}

                {/* Live Preview Thumbnails */}
                {productForm.images.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {productForm.images.map((imgUrl, index) => (
                      <div
                        key={`preview-${index}`}
                        className="relative aspect-[3/4] bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden group"
                      >
                        <img
                          src={imgUrl}
                          alt={`Product preview ${index + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setProductForm((prev) => ({
                              ...prev,
                              images: prev.images.filter((_, i) => i !== index),
                            }))
                          }
                          aria-label="Remove image"
                          className="absolute top-1 right-1 w-6 h-6 bg-black/75 text-white flex items-center justify-center hover:bg-rose-600 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                        {index === 0 && (
                          <span className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[10px] text-center py-0.5">
                            Primary
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={productForm.description}
                  onChange={(e) => setProductForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="320 GSM combed cotton, boxy drop-shoulder silhouette, pre-shrunk..."
                  className="w-full p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-zinc-900 dark:focus:border-white"
                />
              </div>

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="min-h-[42px] px-4 border border-zinc-300 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingProduct}
                  className="min-h-[42px] px-5 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {isSavingProduct && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingProductId ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Product Confirmation Modal */}
      {deleteConfirmProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !isDeletingProduct && setDeleteConfirmProduct(null)}
          />
          <div className="relative w-full max-w-sm bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-zinc-900 dark:text-white">
              Delete Product?
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Permanently remove <strong className="text-zinc-900 dark:text-white">{deleteConfirmProduct.name}</strong> from your Firestore catalog? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmProduct(null)}
                className="min-h-[40px] px-4 border border-zinc-300 dark:border-zinc-700 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingProduct}
                onClick={handleConfirmDeleteProduct}
                className="min-h-[40px] px-4 bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isDeletingProduct && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Screenshot Lightbox */}
      {previewScreenshotUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/75"
            onClick={() => setPreviewScreenshotUrl(null)}
          />
          <div className="relative max-w-lg w-full bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Payment Receipt Screenshot
              </span>
              <button
                type="button"
                onClick={() => setPreviewScreenshotUrl(null)}
                className="p-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewScreenshotUrl}
              alt="Customer payment screenshot"
              referrerPolicy="no-referrer"
              className="w-full max-h-[75dvh] object-contain bg-zinc-100 dark:bg-zinc-950"
            />
          </div>
        </div>
      )}

      {/* 1-Click Printable Packing Slip / Invoice Modal (Thermal 80mm / A4) */}
      <PrintableInvoiceModal
        order={printingOrder}
        storeConfig={storeConfig}
        onClose={() => setPrintingOrder(null)}
      />

      {/* WhatsApp Quick-Reply Template Picker Modal */}
      <WhatsAppQuickReplyModal
        target={waReplyTarget}
        templates={storeConfig.whatsappTemplates || DEFAULT_STORE_CONFIG.whatsappTemplates}
        onClose={() => setWaReplyTarget(null)}
        onManageTemplates={() => setActiveTab('settings')}
        showToast={showToast}
      />

      {/* Bulk Regular Price Adjustment Modal */}
      <BulkPriceAdjustmentModal
        isOpen={isBulkPriceModalOpen}
        selectedProducts={selectedProducts}
        isDark={isDark}
        onClose={() => setIsBulkPriceModalOpen(false)}
        onRemoveProduct={(productId) =>
          setSelectedProductIds((prev) => prev.filter((id) => id !== productId))
        }
        onSuccess={({ updatedProducts, failedCount }) => {
          const updatedMap = new Map(updatedProducts.map((p) => [p.id, p]));
          setProducts((prev) => prev.map((item) => updatedMap.get(item.id) || item));
          if (failedCount === 0) {
            setSelectedProductIds([]);
          }
          reloadProducts();
        }}
        showToast={showToast}
      />
    </div>
  );
};

export default AdminDashboardApp;
