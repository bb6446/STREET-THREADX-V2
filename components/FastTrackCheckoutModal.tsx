import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  CheckCircle2,
  Copy,
  Check,
  ShieldCheck,
  Smartphone,
  MapPin,
  CreditCard,
  Tag,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Share2,
  Navigation,
  FileText,
  Upload,
  Loader2,
  UserCheck,
  MessageCircle,
} from 'lucide-react';
import { CartItem, Customer, DiscountCode, Order, SocialSettings } from '../types';
import {
  signInWithGoogle,
  getFriendlyAuthError,
  isInAppBrowser,
} from '../src/lib/firebase';
import { api } from '../src/services/api';
import { compressImageToWebP } from '../src/utils/imageOptimizer';
import {
  normalizeBdPhone,
  isValidBdPhone,
  getBdPhoneValidationError,
  saveLocalTrackedOrder,
  saveGuestProfileDraft,
  getGuestProfileDraft,
} from '../utils/guestOrderStorage';
import { copyOrderTrackingLink } from '../utils/trackingLink';

interface FastTrackCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  customers: Customer[];
  socialSettings: SocialSettings;
  discountCodes: DiscountCode[];
  appliedDiscount: DiscountCode | null;
  setAppliedDiscount: React.Dispatch<React.SetStateAction<DiscountCode | null>>;
  loggedInUser: { name: string; email: string; phone?: string; address?: string } | null;
  onGoogleLoginFill: (user: { name: string; email: string; uid?: string }) => void;
  onOrderSuccess: (order: Order, discountUsed: DiscountCode | null) => void;
  onTrackOrder: (orderId: string) => void;
  onViewSmartPreview: (order: Order) => void;
  showToast: (msg: string) => void;
}

type PaymentMethodType = 'bKash' | 'Nagad' | 'Rocket' | 'COD';

export const FastTrackCheckoutModal: React.FC<FastTrackCheckoutModalProps> = ({
  isOpen,
  onClose,
  cart,
  customers,
  socialSettings,
  discountCodes,
  appliedDiscount,
  setAppliedDiscount,
  loggedInUser,
  onGoogleLoginFill,
  onOrderSuccess,
  onTrackOrder,
  onViewSmartPreview,
  showToast,
}) => {
  // Core 4 fast-track guest fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [deliveryZone, setDeliveryZone] = useState<'DHAKA' | 'OUTSIDE_DHAKA'>('DHAKA');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('bKash');
  const [trxId, setTrxId] = useState('');

  // Optional fields (collapsed by default for zero friction)
  const [showOptionalExtras, setShowOptionalExtras] = useState(false);
  const [email, setEmail] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [transactionScreenshot, setTransactionScreenshot] = useState('');
  const [isUploadingScreenshot, setIsUploadingScreenshot] = useState(false);

  // Promo code state
  const [discountInput, setDiscountInput] = useState('');
  const [discountError, setDiscountError] = useState('');
  const [isApplyingPromo, setIsApplyingPromo] = useState(false);

  // Auth & submission states
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [authBannerError, setAuthBannerError] = useState<{ title: string; message: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedMerchant, setCopiedMerchant] = useState(false);

  // Confirmed order state
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [copiedTrackingId, setCopiedTrackingId] = useState(false);
  const [copiedTrackingLink, setCopiedTrackingLink] = useState(false);

  // Pre-fill from logged-in Google user or saved guest draft on open
  useEffect(() => {
    if (!isOpen) return;
    if (confirmedOrder) return;

    const draft = getGuestProfileDraft();
    const matchedCustomer = loggedInUser?.email
      ? customers.find((c) => c.email?.toLowerCase() === loggedInUser.email.toLowerCase())
      : undefined;

    if (loggedInUser) {
      setName((prev) => prev || matchedCustomer?.name || loggedInUser.name || draft?.name || '');
      setEmail((prev) => prev || loggedInUser.email || draft?.email || '');
      setPhone((prev) => prev || normalizeBdPhone(matchedCustomer?.phone || loggedInUser.phone || draft?.phone || ''));
      setAddress((prev) => prev || matchedCustomer?.address || loggedInUser.address || draft?.address || '');
    } else if (draft) {
      setName((prev) => prev || draft.name || '');
      setPhone((prev) => prev || normalizeBdPhone(draft.phone || ''));
      setAddress((prev) => prev || draft.address || '');
      setEmail((prev) => prev || draft.email || '');
      if (draft.deliveryZone) setDeliveryZone(draft.deliveryZone);
    }
  }, [isOpen, loggedInUser, customers, confirmedOrder]);

  // Auto-detect Dhaka from address text as user types
  useEffect(() => {
    const lower = address.toLowerCase();
    if (lower.includes('dhaka') || lower.includes('uttara') || lower.includes('dhanmondi') || lower.includes('mirpur') || lower.includes('gulshan') || lower.includes('banani') || lower.includes('mohammadpur')) {
      setDeliveryZone('DHAKA');
    }
  }, [address]);

  const cartSubtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.price * item.quantity, 0),
    [cart]
  );

  const discountAmount = useMemo(() => {
    if (!appliedDiscount) return 0;
    if (appliedDiscount.type === 'PERCENTAGE') {
      return Math.round((cartSubtotal * appliedDiscount.value) / 100);
    }
    return appliedDiscount.value;
  }, [appliedDiscount, cartSubtotal]);

  const insideDhakaFee = socialSettings.deliveryCharges?.insideDhaka ?? 80;
  const outsideDhakaFee = socialSettings.deliveryCharges?.outsideDhaka ?? 150;
  const freeDeliveryThreshold = socialSettings.deliveryCharges?.freeDeliveryThreshold ?? 2000;

  const shippingCost = useMemo(() => {
    if (cartSubtotal === 0) return 0;
    if (freeDeliveryThreshold > 0 && cartSubtotal >= freeDeliveryThreshold) return 0;
    return deliveryZone === 'DHAKA' ? insideDhakaFee : outsideDhakaFee;
  }, [cartSubtotal, deliveryZone, insideDhakaFee, outsideDhakaFee, freeDeliveryThreshold]);

  const cartTotal = Math.max(0, cartSubtotal - discountAmount + shippingCost);
  const advanceAmount = paymentMethod === 'COD' ? Math.min(150, cartTotal) : Math.ceil(cartTotal * 0.5);
  const dueOnDelivery = Math.max(0, cartTotal - advanceAmount);

  const merchantNumber = useMemo(() => {
    if (paymentMethod === 'bKash') return socialSettings.merchantNumbers?.bKash || '01929667716';
    if (paymentMethod === 'Nagad') return socialSettings.merchantNumbers?.Nagad || '01929667716';
    if (paymentMethod === 'Rocket') return socialSettings.merchantNumbers?.Rocket || '01929667716';
    return socialSettings.merchantNumbers?.bKash || '01929667716';
  }, [paymentMethod, socialSettings.merchantNumbers]);

  // Abandoned Checkout Capture: debounce-save draft lead once a valid BD phone (01XXXXXXXXX) is entered
  useEffect(() => {
    if (!isOpen || confirmedOrder || cart.length === 0) return;
    if (!isValidBdPhone(phone)) return;

    const timer = window.setTimeout(() => {
      api
        .saveIncompleteOrder({
          customer_name: name.trim(),
          phone: normalizeBdPhone(phone),
          address: address.trim(),
          cart_items: cart.map((item) => ({
            productId: item.id,
            name: item.name,
            size: item.selectedSize,
            color: item.selectedColor || 'Default',
            quantity: item.quantity,
            price: item.price,
          })),
          total_amount: cartTotal,
        })
        .catch(() => {
          // Silent background lead capture — never interrupt checkout UX
        });
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [isOpen, confirmedOrder, phone, name, address, cart, cartTotal]);

  if (!isOpen) return null;

  const phoneValid = isValidBdPhone(phone);

  const handleCopyMerchant = async () => {
    try {
      await navigator.clipboard.writeText(merchantNumber);
      setCopiedMerchant(true);
      showToast(`Copied ${paymentMethod === 'COD' ? 'bKash' : paymentMethod} number: ${merchantNumber}`);
      setTimeout(() => setCopiedMerchant(false), 2000);
    } catch {
      showToast(`Merchant number: ${merchantNumber}`);
    }
  };

  const handleOneClickGoogle = async () => {
    if (isGoogleLoading) return;
    setAuthBannerError(null);
    setIsGoogleLoading(true);
    try {
      const user = await signInWithGoogle({ context: 'checkout', allowRedirectFallback: true });
      if (user) {
        const matched = customers.find(
          (c) => c.email?.toLowerCase() === (user.email || '').toLowerCase()
        );
        const resolvedName = matched?.name || user.displayName || '';
        const resolvedEmail = user.email || '';
        const resolvedPhone = normalizeBdPhone(matched?.phone || '');
        const resolvedAddress = matched?.address || '';

        if (resolvedName) setName(resolvedName);
        if (resolvedEmail) setEmail(resolvedEmail);
        if (resolvedPhone) setPhone(resolvedPhone);
        if (resolvedAddress) setAddress(resolvedAddress);

        onGoogleLoginFill({
          name: resolvedName || resolvedEmail.split('@')[0],
          email: resolvedEmail,
          uid: user.uid,
        });
        showToast(`Signed in as ${resolvedName || resolvedEmail}. Details auto-filled!`);
      } else {
        // Redirect initiated for mobile in-app browser
        showToast('Redirecting to Google Sign-In...');
      }
    } catch (err: any) {
      const friendly = getFriendlyAuthError(err);
      setAuthBannerError({ title: friendly.title, message: friendly.message });
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleApplyPromo = async () => {
    setDiscountError('');
    const raw = discountInput.trim().toUpperCase();
    if (!raw) {
      setDiscountError('Enter a promo code first.');
      return;
    }

    setIsApplyingPromo(true);
    try {
      const { coupon } = await api.validateCoupon(raw, cartSubtotal);
      setAppliedDiscount(coupon);
      setDiscountInput('');
      showToast(`Promo ${coupon.code} applied!`);
    } catch (err) {
      // Fall back to local prop discountCodes only if API rejected unexpectedly in offline mode
      const localFound = discountCodes.find((c) => c.code.toUpperCase() === raw && c.isActive);
      if (localFound && (!localFound.minPurchase || cartSubtotal >= localFound.minPurchase)) {
        setAppliedDiscount(localFound);
        setDiscountInput('');
        showToast(`Promo ${localFound.code} applied!`);
      } else {
        setDiscountError(
          err instanceof Error ? err.message : `Promo code "${raw}" is invalid or inactive.`
        );
      }
    } finally {
      setIsApplyingPromo(false);
    }
  };

  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Please choose an image smaller than 5MB.');
      return;
    }
    setIsUploadingScreenshot(true);
    try {
      const compressed = await compressImageToWebP(file, 90, 900);
      setTransactionScreenshot(compressed.dataUrl);
      showToast(`Payment screenshot attached (${compressed.sizeKB}KB WebP).`);
    } catch {
      showToast('Could not process payment screenshot.');
    } finally {
      setIsUploadingScreenshot(false);
    }
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!name.trim() || name.trim().length < 2) {
      errors.name = 'Enter your full name (min 2 characters).';
    }
    const phoneErr = getBdPhoneValidationError(phone);
    if (phoneErr) {
      errors.phone = phoneErr;
    }
    if (!address.trim() || address.trim().length < 6) {
      errors.address = 'Enter your full delivery address (House/Road, Area, District).';
    }
    if (!trxId.trim() || trxId.trim().length < 4) {
      errors.trxId = 'Enter your payment / advance Transaction ID (TrxID).';
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Enter a valid email address or leave blank.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstKey = Object.keys(errors)[0];
      const el = document.getElementById(`ft-checkout-${firstKey}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
      }
      return false;
    }
    return true;
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (cart.length === 0) {
      setSubmitError('Your shopping bag is empty.');
      return;
    }

    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const normalizedPhone = normalizeBdPhone(phone);
      const zoneLabel = deliveryZone === 'DHAKA' ? 'Inside Dhaka' : 'Outside Dhaka';
      const fullShippingAddress = `${address.trim()} (${zoneLabel})`;

      // Commit order & decrement stock atomically via Cloudflare Pages Function (`POST /api/orders`)
      const now = new Date();
      const cleanEmail = email.trim();
      const savedOrder = await api.createOrder({
        customer_name: name.trim(),
        phone: normalizedPhone,
        address: fullShippingAddress,
        delivery_zone: deliveryZone,
        items: cart.map((item) => ({
          productId: item.id,
          quantity: item.quantity,
          selectedSize: item.selectedSize,
          selectedColor: item.selectedColor || 'Default',
        })),
        payment_method: paymentMethod,
        transaction_id: trxId.trim().toUpperCase(),
        advance_paid: advanceAmount,
        coupon_code: appliedDiscount?.code || undefined,
      });

      // Persist Order Tracking ID & phone in localStorage for instant 1-click tracking
      saveLocalTrackedOrder({
        id: savedOrder.id,
        customerName: savedOrder.customerName,
        phone: normalizedPhone,
        total: savedOrder.total,
        advancePaid: advanceAmount,
        paymentMethod,
        status: savedOrder.status,
        createdAt: now.toISOString(),
        itemsCount: savedOrder.items,
      });

      // Save non-sensitive guest contact draft for faster repeat orders
      saveGuestProfileDraft({
        name: name.trim(),
        phone: normalizedPhone,
        address: address.trim(),
        email: cleanEmail || undefined,
        deliveryZone,
      });

      // Trigger async email confirmation if email is provided (non-blocking)
      if (cleanEmail) {
        fetch('/api/send-order-confirmation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order: savedOrder }),
        }).catch(() => {});
      }

      setConfirmedOrder(savedOrder);
      onOrderSuccess(savedOrder, appliedDiscount);
    } catch (err: any) {
      console.error('Fast-Track Checkout Error:', err);
      const rawMessage = err?.message || 'Could not place your order. Please try again.';
      setSubmitError(
        rawMessage.startsWith('{')
          ? 'Unable to save order to database right now. Check your internet connection and retry.'
          : rawMessage
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseModal = () => {
    setConfirmedOrder(null);
    setFieldErrors({});
    setSubmitError('');
    setAuthBannerError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="absolute inset-0 bg-black/65 dark:bg-black/85 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={handleCloseModal}
      />

      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0a0a0a] text-zinc-900 dark:text-white border-t sm:border border-zinc-200 dark:border-zinc-800 shadow-2xl max-h-[94dvh] flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200 pb-safe">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 sm:px-7 py-4 border-b border-zinc-200 dark:border-zinc-800 shrink-0 bg-white dark:bg-[#0a0a0a]">
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400 font-semibold">
              {confirmedOrder ? 'Order Confirmed' : 'Fast-Track Guest Checkout'}
            </p>
            <h2 className="heading-font text-lg sm:text-xl font-bold tracking-tight">
              {confirmedOrder ? `Tracking ID: ${confirmedOrder.id}` : 'Complete Your Order'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Close checkout"
            className="w-10 h-10 flex items-center justify-center border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
          {confirmedOrder ? (
            /* ================= INSTANT ORDER CONFIRMATION & TRACKING SCREEN ================= */
            <div className="py-4 space-y-6 text-center animate-in fade-in duration-300">
              <div className="w-16 h-16 mx-auto bg-emerald-500/15 border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 size={32} />
              </div>

              <div className="space-y-1.5">
                <h3 className="heading-font text-2xl font-bold text-zinc-900 dark:text-white">
                  Order Placed Successfully!
                </h3>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
                  Saved to your device automatically. Use your Tracking ID anytime to follow live delivery status — no password required.
                </p>
              </div>

              {/* Shareable STX-XXXX Tracking ID Card */}
              <div className="max-w-md mx-auto border border-zinc-200 dark:border-zinc-800 bg-[#FAEDEB]/70 dark:bg-zinc-900/70 p-5 space-y-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400 font-semibold">
                    Order Tracking ID
                  </p>
                  <div className="mt-1 flex items-center justify-center gap-3">
                    <span className="font-mono text-2xl sm:text-3xl font-bold tracking-wider text-zinc-900 dark:text-white select-all">
                      {confirmedOrder.id}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(confirmedOrder.id);
                          setCopiedTrackingId(true);
                          showToast(`Copied ${confirmedOrder.id}`);
                          setTimeout(() => setCopiedTrackingId(false), 2000);
                        } catch {
                          showToast(`Tracking ID: ${confirmedOrder.id}`);
                        }
                      }}
                      className="px-3 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1.5 hover:border-zinc-900 dark:hover:border-white transition-colors cursor-pointer"
                    >
                      {copiedTrackingId ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                      <span>{copiedTrackingId ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-zinc-300/60 dark:border-zinc-800 text-left text-xs">
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">Total Payable</span>
                    <strong className="font-mono text-sm text-zinc-900 dark:text-white">
                      ৳{confirmedOrder.total.toLocaleString()}
                    </strong>
                  </div>
                  <div>
                    <span className="text-zinc-500 dark:text-zinc-400 block">Due on Delivery</span>
                    <strong className="font-mono text-sm text-emerald-700 dark:text-emerald-400">
                      ৳{(confirmedOrder.dueAmount ?? 0).toLocaleString()}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Primary 1-Click Confirm on WhatsApp CTA */}
              {(() => {
                const rawWa = (socialSettings.merchantNumbers?.bKash || '01929667716').replace(/\D/g, '');
                const waDigits = rawWa.startsWith('880')
                  ? rawWa
                  : rawWa.startsWith('0')
                    ? `88${rawWa}`
                    : `880${rawWa}`;
                const itemLines = (confirmedOrder.orderItems || [])
                  .map(
                    (it) =>
                      `- ${it.quantity}x ${it.name}${it.variant?.size ? ` (Size ${it.variant.size})` : ''} — ৳${(
                        it.price * it.quantity
                      ).toLocaleString()}`
                  )
                  .join('\n');
                const waSummary = [
                  `Hello Street ThreadX! I just placed an order.`,
                  ``,
                  `Order ID: ${confirmedOrder.id}`,
                  `Name: ${confirmedOrder.customerName}`,
                  `Phone: ${confirmedOrder.customerPhone || phone}`,
                  `Address: ${confirmedOrder.shippingAddress}`,
                  ``,
                  `Items:`,
                  itemLines || `- ${confirmedOrder.items} item(s)`,
                  ``,
                  `Total: ৳${confirmedOrder.total.toLocaleString()}`,
                  `Advance (${confirmedOrder.paymentMethod}): ৳${(confirmedOrder.advancePaid ?? 0).toLocaleString()}`,
                  `Due on Delivery: ৳${(confirmedOrder.dueAmount ?? 0).toLocaleString()}`,
                  confirmedOrder.transactionId ? `TrxID: ${confirmedOrder.transactionId}` : '',
                ]
                  .filter(Boolean)
                  .join('\n');
                const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(waSummary)}`;

                return (
                  <div className="max-w-md mx-auto space-y-3">
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[48px] px-5 py-3 bg-[#15803d] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold tracking-wide flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageCircle size={17} />
                      <span>Confirm on WhatsApp</span>
                    </a>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const id = confirmedOrder.id;
                          handleCloseModal();
                          onTrackOrder(id);
                        }}
                        className="min-h-[46px] px-5 py-3 bg-[#111111] dark:bg-[#0055ff] hover:bg-zinc-800 dark:hover:bg-[#0044cc] text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Navigation size={15} />
                        <span>Track Order Live</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await copyOrderTrackingLink(confirmedOrder.id);
                            setCopiedTrackingLink(true);
                            showToast('Shareable tracking link copied!');
                            setTimeout(() => setCopiedTrackingLink(false), 2500);
                          } catch {
                            showToast(`Track at #track=${confirmedOrder.id}`);
                          }
                        }}
                        className="min-h-[46px] px-5 py-3 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white hover:border-zinc-900 dark:hover:border-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        {copiedTrackingLink ? <Check size={15} className="text-emerald-500" /> : <Share2 size={15} />}
                        <span>{copiedTrackingLink ? 'Link Copied!' : 'Share Track Link'}</span>
                      </button>
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const orderToView = confirmedOrder;
                    handleCloseModal();
                    onViewSmartPreview(orderToView);
                  }}
                  className="text-xs font-semibold text-zinc-700 dark:text-[#4da6ff] hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText size={14} />
                  <span>View Smart Invoice</span>
                </button>
                <span className="text-zinc-300 dark:text-zinc-700">•</span>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            </div>
          ) : (
            /* ================= FAST-TRACK GUEST + 1-CLICK GOOGLE FORM ================= */
            <form onSubmit={handleSubmitOrder} noValidate className="space-y-5">
              {/* 1. Optional 1-Click Google Login Banner (Never blocks guest checkout) */}
              <div className="p-3.5 sm:p-4 bg-[#FAEDEB]/75 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                {loggedInUser?.email ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <UserCheck size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                          Signed in as {loggedInUser.name || loggedInUser.email}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {loggedInUser.email} · Order saved to your history
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                        No account needed — checkout in 30 seconds
                      </p>
                      <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                        Returning customer? Auto-fill your details &amp; sync order history.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOneClickGoogle}
                      disabled={isGoogleLoading}
                      className="min-h-[42px] px-4 py-2 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-white text-zinc-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isGoogleLoading ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <svg viewBox="0 0 24 24" className="w-4 h-4" xmlns="http://www.w3.org/2000/svg">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                        </svg>
                      )}
                      <span>{isGoogleLoading ? 'Connecting...' : 'Continue with Google'}</span>
                    </button>
                  </div>
                )}

                {isInAppBrowser() && !loggedInUser?.email && (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Browsing inside Facebook/Instagram/WhatsApp? Guest Checkout below is the fastest 1-step way to order.
                  </p>
                )}

                {authBannerError && (
                  <div
                    role="alert"
                    className="p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-amber-900 dark:text-amber-300 text-xs flex items-start justify-between gap-2"
                  >
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">{authBannerError.title}</p>
                        <p className="mt-0.5 opacity-90">{authBannerError.message}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAuthBannerError(null)}
                      aria-label="Dismiss alert"
                      className="shrink-0 text-amber-700 dark:text-amber-300 hover:opacity-75 font-bold leading-none px-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Essential Delivery Details (Name, BD Phone 01XXXXXXXXX, Address) */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  <MapPin size={14} className="text-zinc-900 dark:text-[#0055ff]" />
                  <span>1. Delivery Information</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor="ft-checkout-name" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="ft-checkout-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
                      }}
                      placeholder="e.g. Rafiqul Islam"
                      className={`w-full min-h-[46px] px-3.5 py-2.5 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border outline-none transition-colors ${
                        fieldErrors.name
                          ? 'border-rose-500'
                          : 'border-zinc-300 dark:border-zinc-700 focus:border-zinc-900 dark:focus:border-[#0055ff]'
                      }`}
                    />
                    {fieldErrors.name && (
                      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{fieldErrors.name}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="ft-checkout-phone" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        BD Phone Number <span className="text-rose-500">*</span>
                      </label>
                      {phoneValid && (
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <Check size={12} /> Valid BD
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="ft-checkout-phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel"
                        maxLength={14}
                        value={phone}
                        onChange={(e) => {
                          const normalized = normalizeBdPhone(e.target.value);
                          setPhone(normalized);
                          if (fieldErrors.phone) {
                            setFieldErrors((p) => ({ ...p, phone: getBdPhoneValidationError(normalized) }));
                          }
                        }}
                        placeholder="017XXXXXXXX"
                        className={`w-full min-h-[46px] px-3.5 py-2.5 font-mono text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border outline-none transition-colors ${
                          fieldErrors.phone
                            ? 'border-rose-500'
                            : phoneValid
                              ? 'border-emerald-500'
                              : 'border-zinc-300 dark:border-zinc-700 focus:border-zinc-900 dark:focus:border-[#0055ff]'
                        }`}
                      />
                    </div>
                    {fieldErrors.phone ? (
                      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{fieldErrors.phone}</p>
                    ) : (
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Format: 01XXXXXXXXX (11 digits)</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="ft-checkout-address" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Delivery Address <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="ft-checkout-address"
                    rows={2}
                    autoComplete="street-address"
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      if (fieldErrors.address) setFieldErrors((p) => ({ ...p, address: '' }));
                    }}
                    placeholder="House / Road / Area / Thana / District"
                    className={`w-full px-3.5 py-2.5 text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border outline-none transition-colors ${
                      fieldErrors.address
                        ? 'border-rose-500'
                        : 'border-zinc-300 dark:border-zinc-700 focus:border-zinc-900 dark:focus:border-[#0055ff]'
                    }`}
                  />
                  {fieldErrors.address && (
                    <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{fieldErrors.address}</p>
                  )}
                </div>

                {/* Delivery Zone 1-Tap Toggle */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDeliveryZone('DHAKA')}
                    className={`min-h-[44px] px-3 py-2 border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      deliveryZone === 'DHAKA'
                        ? 'border-zinc-900 dark:border-[#0055ff] bg-zinc-900 text-white dark:bg-[#0055ff]'
                        : 'border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <span>Inside Dhaka</span>
                    <span className="font-mono">
                      {freeDeliveryThreshold > 0 && cartSubtotal >= freeDeliveryThreshold
                        ? 'FREE'
                        : `৳${insideDhakaFee}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryZone('OUTSIDE_DHAKA')}
                    className={`min-h-[44px] px-3 py-2 border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      deliveryZone === 'OUTSIDE_DHAKA'
                        ? 'border-zinc-900 dark:border-[#0055ff] bg-zinc-900 text-white dark:bg-[#0055ff]'
                        : 'border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <span>Outside Dhaka</span>
                    <span className="font-mono">
                      {freeDeliveryThreshold > 0 && cartSubtotal >= freeDeliveryThreshold
                        ? 'FREE'
                        : `৳${outsideDhakaFee}`}
                    </span>
                  </button>
                </div>
              </div>

              {/* 3. Payment Method & Advance Transaction ID */}
              <div className="space-y-3.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  <CreditCard size={14} className="text-zinc-900 dark:text-[#0055ff]" />
                  <span>2. Payment &amp; Advance Verification</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['bKash', 'Nagad', 'Rocket', 'COD'] as PaymentMethodType[]).map((method) => {
                    const active = paymentMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        onClick={() => setPaymentMethod(method)}
                        className={`min-h-[44px] px-3 py-2 border text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'border-zinc-900 dark:border-[#0055ff] bg-zinc-900 text-white dark:bg-[#0055ff]'
                            : 'border-zinc-300 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:border-zinc-500'
                        }`}
                      >
                        {method === 'COD' ? 'COD (৳150 Adv)' : method}
                      </button>
                    );
                  })}
                </div>

                {/* Clear Merchant Number + Copy Card */}
                <div className="p-4 bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-zinc-700 dark:text-zinc-200 font-medium">
                        Send{' '}
                        <strong className="text-zinc-900 dark:text-white font-mono tabular-nums">
                          ৳{advanceAmount.toLocaleString()}
                        </strong>{' '}
                        via {paymentMethod === 'COD' ? 'bKash (Delivery Advance)' : `${paymentMethod} Send Money`}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Copy the merchant number below, complete Send Money, then enter your TrxID.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyMerchant}
                      className="min-h-[40px] inline-flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 font-mono font-bold text-zinc-900 dark:text-white hover:border-zinc-900 dark:hover:border-[#0055ff] transition-colors cursor-pointer"
                    >
                      <Smartphone size={13} />
                      <span>{merchantNumber}</span>
                      <span className="text-[11px] font-sans font-semibold text-zinc-600 dark:text-zinc-300 border-l border-zinc-200 dark:border-zinc-800 pl-2 flex items-center gap-1">
                        {copiedMerchant ? (
                          <>
                            <Check size={12} className="text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={12} />
                            <span>Copy</span>
                          </>
                        )}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Transaction ID Input */}
                <div className="space-y-1.5">
                  <label htmlFor="ft-checkout-trxId" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Payment / Advance Transaction ID (TrxID) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="ft-checkout-trxId"
                    type="text"
                    value={trxId}
                    onChange={(e) => {
                      setTrxId(e.target.value.toUpperCase());
                      if (fieldErrors.trxId) setFieldErrors((p) => ({ ...p, trxId: '' }));
                    }}
                    placeholder="e.g. BHG74X9K2P"
                    className={`w-full min-h-[46px] px-3.5 py-2.5 font-mono uppercase text-base sm:text-sm bg-zinc-50 dark:bg-zinc-900 border outline-none transition-colors ${
                      fieldErrors.trxId
                        ? 'border-rose-500'
                        : 'border-zinc-300 dark:border-zinc-700 focus:border-zinc-900 dark:focus:border-[#0055ff]'
                    }`}
                  />
                  {fieldErrors.trxId && (
                    <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{fieldErrors.trxId}</p>
                  )}
                </div>
              </div>

              {/* 3.5 Direct Promo Code / Coupon Box */}
              <div className="p-4 border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ft-checkout-promo"
                    className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5"
                  >
                    <Tag size={13} />
                    <span>Promo Code / Coupon</span>
                  </label>
                  <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                    Try: STREET10
                  </span>
                </div>
                {appliedDiscount ? (
                  <div className="flex items-center justify-between px-3 py-2 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-300 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-400">
                    <span className="font-mono font-bold">
                      {appliedDiscount.code} applied (-৳{discountAmount.toLocaleString()})
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedDiscount(null)}
                      className="text-[11px] font-semibold underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input
                      id="ft-checkout-promo"
                      type="text"
                      value={discountInput}
                      onChange={(e) => {
                        setDiscountInput(e.target.value.toUpperCase());
                        if (discountError) setDiscountError('');
                      }}
                      placeholder="Enter promo code (e.g. STREET10)"
                      className="flex-1 min-h-[42px] px-3 py-2 text-xs font-mono uppercase bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-white outline-none focus:border-zinc-900 dark:focus:border-white"
                    />
                    <button
                      type="button"
                      disabled={isApplyingPromo}
                      onClick={handleApplyPromo}
                      className="px-4 min-h-[42px] bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold uppercase tracking-wider hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isApplyingPromo && <Loader2 size={13} className="animate-spin" />}
                      Apply
                    </button>
                  </div>
                )}
                {discountError && <p className="text-[11px] text-rose-500">{discountError}</p>}
              </div>

              {/* 4. Optional Extras Accordion (Email, Screenshot, Notes) */}
              <div className="border border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowOptionalExtras((prev) => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <FileText size={13} />
                    <span>Receipt email, payment screenshot, or delivery notes (optional)</span>
                  </span>
                  {showOptionalExtras ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>

                {showOptionalExtras && (
                  <div className="px-4 pb-4 pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-3.5 bg-zinc-50/50 dark:bg-zinc-950/50">

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="ft-checkout-email" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Email (for digital receipt)
                        </label>
                        <input
                          id="ft-checkout-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="optional@email.com"
                          className="w-full min-h-[42px] px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 outline-none"
                        />
                        {fieldErrors.email && <p className="text-[11px] text-rose-500">{fieldErrors.email}</p>}
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Sender Number (if different)
                        </label>
                        <input
                          type="tel"
                          inputMode="numeric"
                          value={senderNumber}
                          onChange={(e) => setSenderNumber(normalizeBdPhone(e.target.value))}
                          placeholder="Defaults to your phone"
                          className="w-full min-h-[42px] px-3 py-2 font-mono text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 outline-none"
                        />
                      </div>
                    </div>

                    {/* Screenshot Upload */}
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Payment Screenshot (Optional)
                      </label>
                      <div className="relative">
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleScreenshotUpload}
                          className="absolute inset-0 opacity-0 cursor-pointer z-10"
                        />
                        <div className="min-h-[42px] px-3 py-2 bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-400 flex items-center justify-between">
                          <span className="truncate">
                            {isUploadingScreenshot
                              ? 'Uploading screenshot...'
                              : transactionScreenshot
                                ? 'Screenshot attached ✓ (tap to change)'
                                : 'Tap to attach bKash/Nagad screenshot'}
                          </span>
                          <Upload size={14} />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Delivery Note
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="e.g. Call before arriving"
                        className="w-full min-h-[42px] px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Compact Order Summary */}
              <div className="p-4 bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {cart.map((item) => (
                    <div
                      key={`${item.id}-${item.selectedSize}-${item.selectedColor}`}
                      className="flex justify-between text-zinc-600 dark:text-zinc-300"
                    >
                      <span className="truncate pr-3">
                        {item.quantity}x {item.name} ({item.selectedSize})
                      </span>
                      <span className="font-mono font-semibold shrink-0">
                        ৳{(item.price * item.quantity).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 space-y-1">
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Shipping ({deliveryZone === 'DHAKA' ? 'Inside Dhaka' : 'Outside Dhaka'})</span>
                    <span className="font-mono">{shippingCost === 0 ? 'FREE' : `৳${shippingCost}`}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>Discount ({appliedDiscount?.code})</span>
                      <span className="font-mono">-৳{discountAmount.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline pt-1 text-sm font-bold text-zinc-900 dark:text-white">
                    <span>Total Payable</span>
                    <span className="font-mono text-lg">৳{cartTotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span>Advance now: <strong className="text-emerald-600 dark:text-emerald-400 font-mono">৳{advanceAmount.toLocaleString()}</strong></span>
                    <span>Due on delivery: <strong className="font-mono text-zinc-900 dark:text-white">৳{dueOnDelivery.toLocaleString()}</strong></span>
                  </div>
                </div>
              </div>

              {submitError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 text-rose-700 dark:text-rose-400 text-xs font-medium flex items-center gap-2">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting || cart.length === 0}
                className="w-full min-h-[52px] py-3.5 bg-[#111111] dark:bg-[#0055ff] hover:bg-zinc-800 dark:hover:bg-[#0044cc] text-white text-xs sm:text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Confirming Order...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={16} />
                    <span>Place Order · ৳{cartTotal.toLocaleString()}</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default FastTrackCheckoutModal;
