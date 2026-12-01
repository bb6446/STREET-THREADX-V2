import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { deductStockFirebase } from '../services/inventoryService';
import { Product, Order } from '../types';
import { Search, ScanBarcode, User, CreditCard, Banknote, Smartphone, Plus, Minus, Trash2, Tag, QrCode, CheckCircle2, Keyboard, ShoppingCart, X } from 'lucide-react';
import { PosQrScannerModal, ScanAttemptOutcome } from './PosQrScannerModal';
import { PosQrLabelsModal } from './PosQrLabelsModal';
import { resolveProductFromScan, playScanBeep } from '../utils/posQrUtils';

interface PosCartItem {
  product: Product;
  size: string;
  quantity: number;
}

interface PosSystemProps {
  products: Product[];
  onTransactionSuccess: (logMsg: string) => void;
  onOrderComplete: (order: Order) => Promise<void> | void;
  isDarkMode: boolean;
  suspendShortcuts?: boolean;
}

const PosSystem: React.FC<PosSystemProps> = ({
  products,
  onTransactionSuccess,
  onOrderComplete,
  isDarkMode,
  suspendShortcuts = false
}) => {
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Search and Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [barcodeMode, setBarcodeMode] = useState(false);
  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const cartSectionRef = useRef<HTMLDivElement>(null);
  const paymentSectionRef = useRef<HTMLDivElement>(null);
  const discountInputRef = useRef<HTMLInputElement>(null);
  const amountReceivedInputRef = useRef<HTMLInputElement>(null);
  const completeSaleBtnRef = useRef<HTMLButtonElement>(null);

  // QR Scanner, Label & Shortcuts Modal State
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [activeShortcutHighlight, setActiveShortcutHighlight] = useState<'search' | 'cart' | 'payment' | null>(null);
  const [qrLabelModalState, setQrLabelModalState] = useState<{ open: boolean; product: Product | null }>({
    open: false,
    product: null
  });
  const [scanFeedback, setScanFeedback] = useState<string | null>(null);
  const cartRef = useRef<PosCartItem[]>(cart);
  cartRef.current = cart;
  const highlightTimeoutRef = useRef<number | null>(null);

  const triggerHighlight = useCallback((target: 'search' | 'cart' | 'payment') => {
    setActiveShortcutHighlight(target);
    if (highlightTimeoutRef.current) {
      window.clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = window.setTimeout(() => {
      setActiveShortcutHighlight(null);
    }, 1200);
  }, []);

  // Local Customer Details
  const [customerInfo, setCustomerInfo] = useState({ name: 'Walk-in Customer', email: 'guest@pos.local', phone: '' });

  // Payment & Discount Details
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'BKASH'>('CASH');
  const [discountInput, setDiscountInput] = useState<string>('');
  const [amountReceived, setAmountReceived] = useState<string>('');

  const activeProducts = useMemo(
    () => products.filter(p => p.status !== 'Draft'),
    [products]
  );

  const categories = useMemo(() => {
    const cats = new Set(activeProducts.map(p => p.category).filter(Boolean));
    return Array.from(cats);
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    let filtered = activeProducts;
    if (selectedCategory) {
      filtered = filtered.filter(p => p.category === selectedCategory);
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(
        p =>
          p.name.toLowerCase().includes(q) ||
          p.id.toLowerCase().includes(q) ||
          (p.sku && p.sku.toLowerCase().includes(q)) ||
          p.tags?.some(t => t.toLowerCase().includes(q))
      );
    }
    return filtered;
  }, [activeProducts, selectedCategory, searchQuery]);

  useEffect(() => {
    if (barcodeMode && barcodeInputRef.current) {
      barcodeInputRef.current.focus();
    }
  }, [barcodeMode]);

  const getProductTotalCartQty = (items: PosCartItem[], productId: string) =>
    items.filter(i => i.product.id === productId).reduce((sum, i) => sum + i.quantity, 0);

  const addToCart = useCallback((product: Product, preferredSize?: string): ScanAttemptOutcome => {
    const matchedCanonicalSize = preferredSize && product.sizes?.length
      ? product.sizes.find(s => s.toLowerCase() === preferredSize.toLowerCase())
      : undefined;
    const targetSize =
      matchedCanonicalSize ||
      (product.sizes && product.sizes.length > 0 ? product.sizes[0] : preferredSize || 'OS');

    const currentCart = cartRef.current;
    const totalInCart = getProductTotalCartQty(currentCart, product.id);
    if (product.stock <= 0) {
      const msg = `Out of stock: ${product.name}`;
      setError(msg);
      setTimeout(() => setError(null), 3000);
      return { ok: false, message: msg, product, size: targetSize };
    }
    if (totalInCart >= product.stock) {
      const msg = `Cannot add more ${product.name}. Only ${product.stock} in stock.`;
      setError(msg);
      setTimeout(() => setError(null), 3000);
      return { ok: false, message: msg, product, size: targetSize };
    }

    const existing = currentCart.find(item => item.product.id === product.id && item.size === targetSize);
    const updatedCart = existing
      ? currentCart.map(item =>
          item.product.id === product.id && item.size === targetSize
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      : [...currentCart, { product, size: targetSize, quantity: 1 }];

    cartRef.current = updatedCart;
    setCart(updatedCart);

    const newTotalForProduct = totalInCart + 1;
    const successMsg = `Added ${product.name} (${targetSize}) · ${newTotalForProduct} in cart`;
    setScanFeedback(successMsg);
    setTimeout(() => {
      setScanFeedback(prev => (prev === successMsg ? null : prev));
    }, 2800);

    return { ok: true, message: successMsg, product, size: targetSize };
  }, []);

  const handleQrCodeScanned = useCallback(
    (rawCode: string): ScanAttemptOutcome => {
      const resolved = resolveProductFromScan(rawCode, activeProducts, { allowNameFallback: false });
      if (!resolved) {
        const msg = `No matching product found for code: ${rawCode.slice(0, 48)}`;
        setError(msg);
        setTimeout(() => setError(null), 3000);
        return { ok: false, message: msg };
      }
      return addToCart(resolved.product, resolved.size);
    },
    [activeProducts, addToCart]
  );

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    const resolved = resolveProductFromScan(searchQuery, activeProducts, { allowNameFallback: true });
    if (resolved) {
      const outcome = addToCart(resolved.product, resolved.size);
      playScanBeep(outcome.ok);
      if (outcome.ok) {
        setSearchQuery('');
      }
    } else {
      playScanBeep(false);
      setError(`Product not found for code: ${searchQuery}`);
      setTimeout(() => setError(null), 3000);
    }
  };

  const updateCartQuantity = (productId: string, size: string, delta: number) => {
    setCart(prev => {
      const totalOtherSizes = prev
        .filter(item => !(item.product.id === productId && item.size === size) && item.product.id === productId)
        .reduce((sum, i) => sum + i.quantity, 0);

      const mapped = prev.map(item => {
        if (item.product.id === productId && item.size === size) {
          const newQ = item.quantity + delta;
          if (newQ + totalOtherSizes > item.product.stock) {
            setError(`Only ${item.product.stock} in stock.`);
            setTimeout(() => setError(null), 3000);
            return item;
          }
          return { ...item, quantity: newQ };
        }
        return item;
      });
      return mapped.filter(item => item.quantity > 0);
    });
  };

  const updateCartSize = (productId: string, oldSize: string, newSize: string) => {
    if (oldSize === newSize) return;
    setCart(prev => {
      const movingItem = prev.find(i => i.product.id === productId && i.size === oldSize);
      if (!movingItem) return prev;
      const existingTarget = prev.find(i => i.product.id === productId && i.size === newSize);
      if (existingTarget) {
        return prev
          .filter(i => !(i.product.id === productId && i.size === oldSize))
          .map(i =>
            i.product.id === productId && i.size === newSize
              ? { ...i, quantity: i.quantity + movingItem.quantity }
              : i
          );
      }
      return prev.map(i =>
        i.product.id === productId && i.size === oldSize ? { ...i, size: newSize } : i
      );
    });
  };

  const subtotal = cart.reduce((acc, item) => acc + item.product.price * item.quantity, 0);
  const parsedDiscount = Math.max(0, Math.min(subtotal, Number(discountInput) || 0));
  const taxableAmount = Math.max(0, subtotal - parsedDiscount);
  const tax = taxableAmount * 0.05;
  const totalPrice = taxableAmount + tax;
  const roundedTotal = Math.round(totalPrice);
  const change = amountReceived ? Math.max(0, Number(amountReceived || '0') - roundedTotal) : 0;

  const handleCompleteSale = async () => {
    if (cart.length === 0) return;

    setIsProcessing(true);
    setError(null);

    const aggregatedByProduct = new Map<string, number>();
    cart.forEach(item => {
      aggregatedByProduct.set(item.product.id, (aggregatedByProduct.get(item.product.id) || 0) + item.quantity);
    });

    const transactionItems = Array.from(aggregatedByProduct.entries()).map(([productId, quantity]) => ({
      productId,
      quantity,
    }));

    try {
      await deductStockFirebase(transactionItems);

      const cleanPhone = customerInfo.phone.trim();
      const newOrder: Order = {
        id: `POS-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString().slice(-4)}`,
        customerName: customerInfo.name.trim() || 'Walk-in Customer',
        customerEmail: customerInfo.email.trim() || 'guest@pos.local',
        date: new Date().toISOString().split('T')[0],
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        total: roundedTotal,
        subtotal,
        discount: parsedDiscount,
        status: 'DELIVERED',
        isPaid: true,
        paymentStatus: 'FULLY_PAID',
        paymentMethod: paymentMethod === 'CARD' ? 'Credit Card' : paymentMethod === 'BKASH' ? 'bKash' : 'CASH',
        amountReceived: paymentMethod === 'CASH' && amountReceived ? Number(amountReceived) : roundedTotal,
        advancePaid: roundedTotal,
        dueAmount: 0,
        changeAmount: paymentMethod === 'CASH' ? change : 0,
        items: cart.reduce((acc, item) => acc + item.quantity, 0),
        orderItems: cart.map(item => ({
          productId: item.product.id,
          name: item.product.name,
          quantity: item.quantity,
          price: item.product.price,
          variant: { size: item.size || 'OS', color: 'Default' },
        })),
        shippingAddress: cleanPhone ? `LOCAL WALK-IN · ${cleanPhone}` : 'LOCAL_STORE_COUNTER',
        billingAddress: 'POS_TERMINAL',
        notes: cleanPhone ? `Local customer phone: ${cleanPhone}` : 'Local walk-in POS sale',
      };

      await onOrderComplete(newOrder);

      const summary = cart.map(i => `${i.quantity}x ${i.product.name} (${i.size})`).join(', ');
      onTransactionSuccess(`POS SALE: ${summary} | ৳${roundedTotal.toLocaleString()} | ${paymentMethod}`);

      setCart([]);
      setAmountReceived('');
      setDiscountInput('');
      setCustomerInfo({ name: 'Walk-in Customer', email: 'guest@pos.local', phone: '' });
    } catch (err: any) {
      setError(err.message || 'Transaction failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const latestSaleStateRef = useRef({
    handleCompleteSale,
    canCompleteSale:
      !isProcessing &&
      cart.length > 0 &&
      !(paymentMethod === 'CASH' && Boolean(amountReceived) && Number(amountReceived) < roundedTotal)
  });
  latestSaleStateRef.current = {
    handleCompleteSale,
    canCompleteSale:
      !isProcessing &&
      cart.length > 0 &&
      !(paymentMethod === 'CASH' && Boolean(amountReceived) && Number(amountReceived) < roundedTotal)
  };

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (suspendShortcuts) return;

      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      const targetEl = e.target as HTMLElement | null;
      const isTextInput =
        targetEl?.tagName === 'INPUT' ||
        targetEl?.tagName === 'TEXTAREA' ||
        targetEl?.tagName === 'SELECT' ||
        Boolean(targetEl?.isContentEditable);

      // Escape closes overlays or clears active search
      if (e.key === 'Escape') {
        if (isShortcutsModalOpen) {
          e.preventDefault();
          setIsShortcutsModalOpen(false);
          return;
        }
        if (isQrScannerOpen) {
          e.preventDefault();
          setIsQrScannerOpen(false);
          return;
        }
        if (qrLabelModalState.open) {
          e.preventDefault();
          setQrLabelModalState({ open: false, product: null });
          return;
        }
        if (searchQuery) {
          e.preventDefault();
          setSearchQuery('');
          return;
        }
        if (isTextInput && targetEl) {
          targetEl.blur();
        }
        return;
      }

      // '?' opens Shortcuts Help when not typing in an input
      if (e.key === '?' && !mod && !e.altKey && !isTextInput) {
        e.preventDefault();
        setIsShortcutsModalOpen(prev => !prev);
        return;
      }

      // Ctrl/Cmd shortcuts
      if (mod && !e.altKey && !e.shiftKey) {
        if (key === 's') {
          e.preventDefault();
          setIsQrScannerOpen(false);
          setQrLabelModalState({ open: false, product: null });
          setIsShortcutsModalOpen(false);
          setBarcodeMode(false);
          triggerHighlight('search');
          requestAnimationFrame(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          });
          return;
        }

        if (key === 'b') {
          e.preventDefault();
          setBarcodeMode(prev => !prev);
          triggerHighlight('search');
          requestAnimationFrame(() => {
            barcodeInputRef.current?.focus();
            searchInputRef.current?.focus();
          });
          return;
        }

        if (key === 'c') {
          const activeInput = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
          const hasInputSelection =
            activeInput &&
            (activeInput.tagName === 'INPUT' || activeInput.tagName === 'TEXTAREA') &&
            activeInput.selectionStart !== null &&
            activeInput.selectionEnd !== null &&
            activeInput.selectionStart !== activeInput.selectionEnd;
          const hasWindowSelection = (window.getSelection()?.toString().length || 0) > 0;
          if (hasInputSelection || hasWindowSelection) return;

          e.preventDefault();
          setIsQrScannerOpen(false);
          setQrLabelModalState({ open: false, product: null });
          setIsShortcutsModalOpen(false);
          triggerHighlight('cart');
          cartSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          cartSectionRef.current?.focus({ preventScroll: true });
          const count = cartRef.current.reduce((sum, i) => sum + i.quantity, 0);
          const msg = count > 0 ? `Cart opened · ${count} item${count === 1 ? '' : 's'} ready` : 'Cart opened · Empty';
          setScanFeedback(msg);
          setTimeout(() => {
            setScanFeedback(prev => (prev === msg ? null : prev));
          }, 2200);
          return;
        }

        if (key === 'p') {
          e.preventDefault();
          setIsQrScannerOpen(false);
          setQrLabelModalState({ open: false, product: null });
          setIsShortcutsModalOpen(false);
          triggerHighlight('payment');
          paymentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

          if (cartRef.current.length === 0) {
            const msg = 'Add at least one product to cart before initiating payment.';
            setError(msg);
            setTimeout(() => setError(null), 2800);
            requestAnimationFrame(() => searchInputRef.current?.focus());
            return;
          }

          requestAnimationFrame(() => {
            if (
              paymentMethod === 'CASH' &&
              amountReceivedInputRef.current &&
              document.activeElement !== amountReceivedInputRef.current
            ) {
              amountReceivedInputRef.current.focus();
              amountReceivedInputRef.current.select();
            } else {
              completeSaleBtnRef.current?.focus();
            }
          });
          return;
        }

        if (key === '/') {
          e.preventDefault();
          setIsShortcutsModalOpen(prev => !prev);
          return;
        }

        if (e.key === 'Enter') {
          if (latestSaleStateRef.current.canCompleteSale) {
            e.preventDefault();
            latestSaleStateRef.current.handleCompleteSale();
          }
          return;
        }
      }

      // Alt shortcuts for quick payment method, discount, & QR scanner
      if (e.altKey && !mod) {
        if (key === 'q') {
          e.preventDefault();
          setIsQrScannerOpen(prev => !prev);
          return;
        }
        if (key === '1') {
          e.preventDefault();
          setPaymentMethod('CASH');
          triggerHighlight('payment');
          return;
        }
        if (key === '2') {
          e.preventDefault();
          setPaymentMethod('CARD');
          triggerHighlight('payment');
          return;
        }
        if (key === '3') {
          e.preventDefault();
          setPaymentMethod('BKASH');
          triggerHighlight('payment');
          return;
        }
        if (key === 'd') {
          e.preventDefault();
          triggerHighlight('payment');
          requestAnimationFrame(() => {
            discountInputRef.current?.focus();
            discountInputRef.current?.select();
          });
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    suspendShortcuts,
    isShortcutsModalOpen,
    isQrScannerOpen,
    qrLabelModalState.open,
    searchQuery,
    paymentMethod,
    isProcessing,
    triggerHighlight
  ]);

  return (
    <div className="flex flex-col lg:flex-row gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500 min-h-[calc(100vh-140px)] lg:h-[calc(100vh-120px)] mt-4">
      {/* Product Selection Area (Left) */}
      <div className="flex-1 flex flex-col space-y-4 min-h-0">
        {/* Top Bar: Search, Hardware Scanner & Camera QR Scanner */}
        <div className={`p-4 border flex flex-col sm:flex-row gap-3 items-stretch sm:items-center ${isDarkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200 shadow-sm'}`}>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBarcodeMode(!barcodeMode)}
              className={`min-h-[44px] px-3 rounded-lg flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                barcodeMode
                  ? 'bg-[#0055ff] text-white'
                  : isDarkMode
                  ? 'bg-zinc-800 text-zinc-300 hover:text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
              title="Toggle Hardware Barcode / QR Input Mode"
            >
              <ScanBarcode className="w-4 h-4" />
              <span className="hidden xl:inline">{barcodeMode ? 'Input On' : 'Gun Input'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsQrScannerOpen(true)}
              data-testid="pos-open-qr-scanner"
              className="min-h-[44px] px-4 rounded-lg bg-[#0055ff] hover:bg-[#0044cc] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Scan Product QR Label with Camera or Image"
            >
              <QrCode className="w-4 h-4" />
              <span>Scan QR</span>
            </button>

            <button
              type="button"
              onClick={() => setQrLabelModalState({ open: true, product: null })}
              data-testid="pos-open-qr-labels"
              className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isDarkMode
                  ? 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:border-[#0055ff]'
                  : 'border-zinc-300 bg-zinc-50 text-zinc-800 hover:border-[#0055ff]'
              }`}
              title="View & Print Product QR Labels"
            >
              <Tag className="w-3.5 h-3.5" />
              <span className="hidden md:inline">QR Labels</span>
            </button>

            <button
              type="button"
              onClick={() => setIsShortcutsModalOpen(true)}
              data-testid="pos-open-shortcuts"
              className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isDarkMode
                  ? 'border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-[#0055ff] hover:text-white'
                  : 'border-zinc-300 bg-zinc-50 text-zinc-700 hover:border-[#0055ff] hover:text-zinc-900'
              }`}
              title="View POS Keyboard Shortcuts (Ctrl+/)"
              aria-label="Keyboard Shortcuts"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Shortcuts</span>
            </button>
          </div>

          {barcodeMode ? (
            <form onSubmit={handleBarcodeSubmit} className="flex-1 w-full">
              <input
                ref={barcodeInputRef}
                type="text"
                placeholder="Scan QR / Barcode label or type SKU & press Enter..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className={`w-full min-h-[44px] px-3.5 font-mono text-sm border-2 rounded-lg outline-none transition-all ${
                  activeShortcutHighlight === 'search' ? 'ring-2 ring-[#0055ff]/40' : ''
                } ${isDarkMode ? 'bg-zinc-950 border-[#0055ff] text-white' : 'bg-blue-50 border-[#0055ff] text-black'} focus:ring-4 focus:ring-[#0055ff]/20`}
                autoFocus
              />
            </form>
          ) : (
            <div className="relative flex-1 w-full">
              <Search className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 ${isDarkMode ? 'text-zinc-500' : 'text-zinc-400'}`} />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search products by name, SKU, tag, or ID..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className={`w-full min-h-[44px] pl-9 pr-16 py-2.5 text-sm rounded-lg border outline-none transition-all ${
                  activeShortcutHighlight === 'search'
                    ? 'border-[#0055ff] ring-2 ring-[#0055ff]/30'
                    : isDarkMode
                    ? 'bg-zinc-950 border-zinc-800 text-white focus:border-[#0055ff]'
                    : 'bg-white border-zinc-300 text-black focus:border-[#0055ff]'
                } ${isDarkMode ? 'bg-zinc-950 text-white' : 'bg-white text-black'}`}
              />
              <kbd
                className={`hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono border rounded absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isDarkMode ? 'border-zinc-700 bg-zinc-900 text-zinc-400' : 'border-zinc-300 bg-zinc-100 text-zinc-500'
                }`}
              >
                Ctrl+S
              </kbd>
            </div>
          )}
        </div>

        {scanFeedback && (
          <div className="px-3.5 py-2.5 border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {scanFeedback}
            </span>
            <span className="font-mono text-[11px] tabular-nums opacity-80">
              {cart.reduce((sum, i) => sum + i.quantity, 0)} in cart
            </span>
          </div>
        )}

        {/* Categories */}
        {!barcodeMode && (
          <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar shrink-0">
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className={`px-4 py-2 text-[10px] font-black uppercase tracking-widest whitespace-nowrap rounded-full border transition-all cursor-pointer ${!selectedCategory ? 'bg-[#0055ff] text-white border-[#0055ff]' : isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-400' : 'bg-white border-zinc-200 text-zinc-600'}`}
            >
              All Products
            </button>
            {categories.map(cat => (
              <button
                type="button"
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 text-[10px] font-black uppercase tracking-widest whitespace-nowrap rounded-full border transition-all cursor-pointer ${selectedCategory === cat ? 'bg-[#0055ff] text-white border-[#0055ff]' : isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-400' : 'bg-white border-zinc-200 text-zinc-600'}`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto no-scrollbar pb-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredProducts.map(p => {
              const inCartQty = getProductTotalCartQty(cart, p.id);
              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={p.stock <= 0 ? -1 : 0}
                  aria-disabled={p.stock <= 0}
                  onClick={() => {
                    if (p.stock > 0) addToCart(p);
                  }}
                  onKeyDown={e => {
                    if ((e.key === 'Enter' || e.key === ' ') && p.stock > 0) {
                      e.preventDefault();
                      addToCart(p);
                    }
                  }}
                  className={`p-3 relative border text-left transition-all overflow-hidden flex flex-col ${
                    p.stock <= 0
                      ? 'opacity-35 cursor-not-allowed'
                      : 'cursor-pointer'
                  } ${
                    isDarkMode
                      ? 'bg-zinc-900 border-zinc-800 hover:border-[#0055ff]'
                      : 'bg-white border-zinc-200 hover:border-[#0055ff] shadow-sm'
                  }`}
                >
                  {inCartQty > 0 && (
                    <div className="absolute top-0 right-0 bg-[#0055ff] text-white text-[10px] font-bold px-2 py-1 rounded-bl-lg z-10 font-mono tabular-nums">
                      IN CART ({inCartQty})
                    </div>
                  )}

                  <div className={`w-full aspect-square mb-3 flex items-center justify-center p-2 ${isDarkMode ? 'bg-zinc-950' : 'bg-zinc-100'}`}>
                    {p.images && p.images[0] ? (
                      <img src={p.images[0]} alt={p.name} className="object-cover w-full h-full" />
                    ) : (
                      <div className="text-[8px] font-black uppercase opacity-30 text-center">NO IMAGE</div>
                    )}
                  </div>

                  <div className="text-[11px] font-bold mb-1 line-clamp-2 mt-auto" title={p.name}>{p.name}</div>
                  <div className="text-xs font-bold text-[#0055ff] font-mono tabular-nums mb-2">৳{p.price.toLocaleString()}</div>

                  <div className="flex justify-between items-center w-full mt-auto gap-2">
                    <span className={`text-[10px] font-mono tabular-nums font-semibold ${p.stock <= 5 ? 'text-rose-500' : 'text-emerald-500'}`}>
                      Stock: {p.stock}
                    </span>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setQrLabelModalState({ open: true, product: p });
                      }}
                      className={`p-1.5 border transition-colors cursor-pointer ${
                        isDarkMode
                          ? 'border-zinc-800 text-zinc-400 hover:text-white hover:border-[#0055ff]'
                          : 'border-zinc-200 text-zinc-500 hover:text-[#0055ff] hover:border-[#0055ff]'
                      }`}
                      title={`View QR label for ${p.name}`}
                      aria-label={`View QR label for ${p.name}`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredProducts.length === 0 && (
              <div className="col-span-full py-10 flex flex-col items-center justify-center opacity-50">
                <Search className="w-8 h-8 mb-3" />
                <p className="text-xs font-black uppercase tracking-widest">No products found</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cart & Checkout Area (Right sidebar) */}
      <div
        ref={cartSectionRef}
        tabIndex={-1}
        className={`w-full lg:w-[400px] xl:w-[450px] flex flex-col border outline-none transition-shadow ${
          activeShortcutHighlight === 'cart' ? 'ring-2 ring-[#0055ff]' : ''
        } ${isDarkMode ? 'bg-zinc-950/50 border-zinc-800' : 'bg-zinc-50 border-zinc-200'}`}
      >
        {/* Local Customer Info */}
        <div className={`p-4 border-b ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-[#0055ff]">
              <User className="w-3.5 h-3.5" />
              <span>Local Customer</span>
            </div>
            <span className={`text-[9px] font-black uppercase px-2 py-0.5 ${isDarkMode ? 'bg-emerald-500/10 text-emerald-400' : 'bg-emerald-100 text-emerald-700'}`}>
              In-Store Counter
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Customer Name"
              value={customerInfo.name}
              onChange={e => setCustomerInfo(prev => ({ ...prev, name: e.target.value }))}
              className={`w-full p-2 text-xs border rounded outline-none ${isDarkMode ? 'bg-zinc-900 border-zinc-800 text-white' : 'bg-white border-zinc-200 focus:border-[#0055ff]'}`}
            />
            <input
              type="tel"
              placeholder="Phone (e.g. 017...)"
              value={customerInfo.phone}
              onChange={e => setCustomerInfo(prev => ({ ...prev, phone: e.target.value }))}
              className={`w-full p-2 text-xs border rounded outline-none ${isDarkMode ? 'bg-zinc-900 border-zinc-800 text-white' : 'bg-white border-zinc-200 focus:border-[#0055ff]'}`}
            />
          </div>
        </div>

        {/* Cart Header */}
        <div className={`px-4 py-2.5 border-b flex items-center justify-between ${isDarkMode ? 'border-zinc-800/80 bg-zinc-900/30' : 'border-zinc-200 bg-white/80'}`}>
          <div className="flex items-center gap-2 text-xs font-bold">
            <ShoppingCart className="w-3.5 h-3.5 text-[#0055ff]" />
            <span>Cart</span>
            <span className="font-mono tabular-nums text-zinc-500">
              ({cart.reduce((sum, i) => sum + i.quantity, 0)})
            </span>
          </div>
          <kbd
            className={`hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono border rounded ${
              isDarkMode ? 'border-zinc-700 bg-zinc-900 text-zinc-400' : 'border-zinc-300 bg-zinc-100 text-zinc-500'
            }`}
          >
            Ctrl+C
          </kbd>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3">
          {cart.length === 0 ? (
            <div className="h-full min-h-[180px] flex flex-col items-center justify-center opacity-40">
              <div className="text-[10px] uppercase font-black tracking-widest mb-2">Cart is Empty</div>
              <div className="text-[10px] uppercase font-medium">Scan or click products to add</div>
            </div>
          ) : (
            cart.map(item => (
              <div
                key={`${item.product.id}-${item.size}`}
                className={`p-3 border rounded-lg flex flex-col gap-2 ${isDarkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'}`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-black uppercase leading-tight truncate">{item.product.name}</div>
                    <div className="text-[10px] text-[#0055ff] font-bold mt-1">৳{item.product.price.toLocaleString()}</div>
                  </div>
                  {item.product.sizes && item.product.sizes.length > 0 && (
                    <select
                      value={item.size}
                      onChange={e => updateCartSize(item.product.id, item.size, e.target.value)}
                      className={`text-[10px] font-black uppercase px-2 py-1 border rounded outline-none ${
                        isDarkMode ? 'bg-zinc-950 border-zinc-700 text-zinc-200' : 'bg-zinc-50 border-zinc-300 text-zinc-900'
                      }`}
                    >
                      {item.product.sizes.map(sz => (
                        <option key={sz} value={sz}>{sz}</option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() => updateCartQuantity(item.product.id, item.size, -item.quantity)}
                    className="p-1.5 text-zinc-400 hover:text-rose-500 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center justify-between mt-1">
                  <div className={`flex items-center gap-1 rounded p-1 ${isDarkMode ? 'bg-zinc-950' : 'bg-zinc-100'}`}>
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(item.product.id, item.size, -1)}
                      className={`p-1 rounded transition-colors cursor-pointer ${isDarkMode ? 'hover:bg-zinc-800' : 'hover:bg-zinc-200'}`}
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-[10px] font-black w-6 text-center">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(item.product.id, item.size, 1)}
                      className={`p-1 rounded transition-colors cursor-pointer ${isDarkMode ? 'hover:bg-zinc-800' : 'hover:bg-zinc-200'}`}
                      disabled={getProductTotalCartQty(cart, item.product.id) >= item.product.stock}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="font-black text-xs">
                    ৳{(item.product.price * item.quantity).toLocaleString()}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Errors */}
        {error && (
          <div className="mx-4 mb-2 bg-rose-500/10 border border-rose-500/30 p-2 text-[9px] font-black uppercase text-rose-500 animate-in shake duration-300">
            {error}
          </div>
        )}

        {/* Totals & Payment */}
        <div
          ref={paymentSectionRef}
          className={`p-4 border-t transition-shadow ${
            activeShortcutHighlight === 'payment' ? 'ring-2 ring-inset ring-[#0055ff]' : ''
          } ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}
        >
          <div className="space-y-1.5 mb-4">
            <div className="flex justify-between items-center text-[10px] font-black uppercase text-zinc-500">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">৳{subtotal.toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center text-[10px] font-black uppercase text-zinc-500 gap-2">
              <span className="flex items-center gap-1">
                <Tag className="w-3 h-3" /> Discount (৳)
              </span>
              <input
                ref={discountInputRef}
                type="number"
                min={0}
                max={subtotal}
                value={discountInput}
                onChange={e => setDiscountInput(e.target.value)}
                placeholder="0"
                className={`w-24 px-2 py-1 text-right text-xs font-bold font-mono tabular-nums border rounded outline-none ${
                  isDarkMode ? 'bg-zinc-900 border-zinc-800 text-white focus:border-[#0055ff]' : 'bg-white border-zinc-300 text-black focus:border-[#0055ff]'
                }`}
              />
            </div>
            <div className="flex justify-between items-center text-[10px] font-black uppercase text-zinc-500">
              <span>VAT (5%)</span>
              <span className="font-mono tabular-nums">৳{Math.round(tax).toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center pt-2">
              <span className="text-[11px] font-black uppercase tracking-tighter text-[#0055ff]">Total Payable</span>
              <span className="text-xl font-black text-[#0055ff] font-mono tabular-nums">৳{roundedTotal.toLocaleString()}</span>
            </div>
          </div>

          {/* Payment Method */}
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Payment</span>
            <kbd
              className={`hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono border rounded ${
                isDarkMode ? 'border-zinc-700 bg-zinc-900 text-zinc-400' : 'border-zinc-300 bg-zinc-100 text-zinc-500'
              }`}
            >
              Ctrl+P
            </kbd>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-4">
            <button
              type="button"
              onClick={() => setPaymentMethod('CASH')}
              className={`flex flex-col items-center justify-center p-2 rounded border gap-1 transition-all cursor-pointer ${paymentMethod === 'CASH' ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600 dark:text-emerald-400' : isDarkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'}`}
            >
              <Banknote className="w-4 h-4" />
              <span className="text-[8px] font-black uppercase">Cash</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('CARD')}
              className={`flex flex-col items-center justify-center p-2 rounded border gap-1 transition-all cursor-pointer ${paymentMethod === 'CARD' ? 'bg-[#0055ff]/10 border-[#0055ff] text-[#0055ff]' : isDarkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'}`}
            >
              <CreditCard className="w-4 h-4" />
              <span className="text-[8px] font-black uppercase">Card</span>
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('BKASH')}
              className={`flex flex-col items-center justify-center p-2 rounded border gap-1 transition-all cursor-pointer ${paymentMethod === 'BKASH' ? 'bg-pink-500/10 border-pink-500 text-pink-600 dark:text-pink-400' : isDarkMode ? 'bg-zinc-900 border-zinc-800' : 'bg-white border-zinc-200'}`}
            >
              <Smartphone className="w-4 h-4" />
              <span className="text-[8px] font-black uppercase">bKash / MFS</span>
            </button>
          </div>

          {/* Cash Amount & Change */}
          {paymentMethod === 'CASH' && cart.length > 0 && (
            <div className="mb-4 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {[roundedTotal, 500, 1000, 2000, 5000].map((amt, i) => (
                  <button
                    type="button"
                    key={`${amt}-${i}`}
                    onClick={() => setAmountReceived(String(amt))}
                    className={`px-2 py-1 text-[9px] font-black uppercase border rounded transition-colors cursor-pointer ${
                      isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-emerald-500' : 'bg-white border-zinc-300 text-zinc-700 hover:border-emerald-500'
                    }`}
                  >
                    {i === 0 ? 'Exact' : `৳${amt}`}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <span className="text-[8px] font-black uppercase text-zinc-500 mb-1 block">Amount Received</span>
                  <input
                    ref={amountReceivedInputRef}
                    type="number"
                    value={amountReceived}
                    onChange={e => setAmountReceived(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && latestSaleStateRef.current.canCompleteSale) {
                        e.preventDefault();
                        handleCompleteSale();
                      }
                    }}
                    placeholder={roundedTotal.toString()}
                    className={`w-full p-2 text-sm font-bold font-mono tabular-nums border rounded outline-none ${isDarkMode ? 'bg-zinc-900 border-zinc-800 text-emerald-400 focus:border-[#0055ff]' : 'bg-white border-zinc-200 focus:border-emerald-500 text-emerald-600'}`}
                  />
                </div>
                <div className={`flex-1 p-2 rounded border border-transparent ${isDarkMode ? 'bg-zinc-900' : 'bg-zinc-100'}`}>
                  <span className="text-[8px] font-black uppercase text-zinc-500 mb-1 block">Change</span>
                  <div className={`text-sm font-bold font-mono tabular-nums ${change > 0 ? 'text-rose-500' : 'text-zinc-400'}`}>৳{change.toLocaleString()}</div>
                </div>
              </div>
            </div>
          )}

          <button
            ref={completeSaleBtnRef}
            type="button"
            onClick={handleCompleteSale}
            disabled={isProcessing || cart.length === 0 || (paymentMethod === 'CASH' && Boolean(amountReceived) && Number(amountReceived) < roundedTotal)}
            className={`w-full py-4 text-xs flex items-center justify-center gap-2 font-black uppercase tracking-widest transition-all cursor-pointer ${
              isProcessing
                ? 'bg-zinc-800 text-zinc-500 cursor-wait'
                : cart.length === 0
                ? 'bg-zinc-300 dark:bg-zinc-800 text-zinc-500 cursor-not-allowed'
                : 'bg-[#0055ff] hover:bg-[#0044cc] text-white shadow-[0_0_20px_rgba(0,85,255,0.2)]'
            }`}
          >
            <span>{isProcessing ? 'PROCESSING...' : 'COMPLETE SALE & PRINT RECEIPT'}</span>
            {cart.length > 0 && !isProcessing && (
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono bg-white/15 border border-white/25 rounded font-normal normal-case">
                Ctrl+Enter
              </kbd>
            )}
          </button>
        </div>
      </div>

      <PosQrScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        onScanCode={handleQrCodeScanned}
        cartItemCount={cart.reduce((sum, i) => sum + i.quantity, 0)}
        cartTotal={roundedTotal}
        isDarkMode={isDarkMode}
      />

      <PosQrLabelsModal
        isOpen={qrLabelModalState.open}
        initialProduct={qrLabelModalState.product}
        products={activeProducts}
        onClose={() => setQrLabelModalState({ open: false, product: null })}
        isDarkMode={isDarkMode}
      />

      {isShortcutsModalOpen && (
        <div
          className="fixed inset-0 z-[135] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pos-shortcuts-title"
        >
          <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setIsShortcutsModalOpen(false)} />
          <div
            className={`relative w-full max-w-md border shadow-2xl overflow-hidden ${
              isDarkMode ? 'bg-zinc-950 border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-900'
            }`}
          >
            <div className={`px-5 py-4 border-b flex items-center justify-between ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}>
              <div className="flex items-center gap-2.5">
                <Keyboard className="w-4 h-4 text-[#0055ff]" />
                <h3 id="pos-shortcuts-title" className="text-sm font-bold tracking-tight">
                  POS Keyboard Shortcuts
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsShortcutsModalOpen(false)}
                className={`min-h-[36px] min-w-[36px] flex items-center justify-center border cursor-pointer ${
                  isDarkMode ? 'border-zinc-800 hover:bg-zinc-900' : 'border-zinc-200 hover:bg-zinc-100'
                }`}
                aria-label="Close Shortcuts"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 text-xs">
              {[
                { keys: 'Ctrl + S', label: 'Focus product search bar' },
                { keys: 'Ctrl + C', label: 'Open & focus cart (when no text selected)' },
                { keys: 'Ctrl + P', label: 'Initiate payment & focus cash/checkout' },
                { keys: 'Ctrl + Enter', label: 'Complete sale & open receipt voucher' },
                { keys: 'Ctrl + B', label: 'Toggle hardware barcode/QR gun input' },
                { keys: 'Alt + Q', label: 'Open live camera QR label scanner' },
                { keys: 'Alt + 1 / 2 / 3', label: 'Switch payment: Cash / Card / bKash' },
                { keys: 'Alt + D', label: 'Focus discount amount field' },
                { keys: 'Ctrl + / or ?', label: 'Toggle this shortcuts reference' },
                { keys: 'Esc', label: 'Close open modal or clear search' }
              ].map(item => (
                <div
                  key={item.keys}
                  className={`flex items-center justify-between gap-4 py-1.5 border-b last:border-b-0 ${
                    isDarkMode ? 'border-zinc-900' : 'border-zinc-100'
                  }`}
                >
                  <span className={isDarkMode ? 'text-zinc-300' : 'text-zinc-700'}>{item.label}</span>
                  <kbd
                    className={`px-2 py-0.5 text-[11px] font-mono border rounded whitespace-nowrap shrink-0 ${
                      isDarkMode ? 'border-zinc-700 bg-zinc-900 text-zinc-200' : 'border-zinc-300 bg-zinc-100 text-zinc-800'
                    }`}
                  >
                    {item.keys}
                  </kbd>
                </div>
              ))}
              <p className="text-[11px] text-zinc-500 pt-2">
                Tip: On macOS, you can use either Cmd or Ctrl with letter shortcuts.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PosSystem;
