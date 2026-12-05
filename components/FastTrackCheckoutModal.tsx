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
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';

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

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const { isDark } = useTheme();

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

  const handleCloseModal = () => {
    setConfirmedOrder(null);
    setFieldErrors({});
    setSubmitError('');
    setDiscountError('');
    setAuthBannerError(null);
    onClose();
  };

  useOverlayAccessibility({
    isOpen,
    onClose: handleCloseModal,
  });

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
    if (
      lower.includes('dhaka') ||
      lower.includes('uttara') ||
      lower.includes('dhanmondi') ||
      lower.includes('mirpur') ||
      lower.includes('gulshan') ||
      lower.includes('banani') ||
      lower.includes('mohammadpur')
    ) {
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
          // Silent background lead capture
        });
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [isOpen, confirmedOrder, phone, name, address, cart, cartTotal]);

  if (!isOpen) return null;

  const phoneValid = isValidBdPhone(phone);

  const validateSingleField = (field: 'name' | 'phone' | 'address' | 'trxId' | 'email') => {
    let message = '';
    if (field === 'name' && (!name.trim() || name.trim().length < 2)) {
      message = 'Enter your full name (min 2 characters).';
    } else if (field === 'phone') {
      message = getBdPhoneValidationError(phone);
    } else if (field === 'address' && (!address.trim() || address.trim().length < 6)) {
      message = 'Enter your full delivery address (House/Road, Area, District).';
    } else if (field === 'trxId' && (!trxId.trim() || trxId.trim().length < 4)) {
      message = 'Enter your payment / advance Transaction ID (TrxID).';
    } else if (field === 'email' && email.trim() && !EMAIL_PATTERN.test(email.trim())) {
      message = 'Enter a valid email address or leave blank.';
    }
    setFieldErrors((prev) => ({ ...prev, [field]: message }));
  };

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
    if (email.trim() && !EMAIL_PATTERN.test(email.trim())) {
      errors.email = 'Enter a valid email address or leave blank.';
      setShowOptionalExtras(true);
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstKey = Object.keys(errors)[0];
      window.setTimeout(() => {
        const el = document.getElementById(`ft-checkout-${firstKey}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
        }
      }, 30);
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

      saveGuestProfileDraft({
        name: name.trim(),
        phone: normalizedPhone,
        address: address.trim(),
        email: cleanEmail || undefined,
        deliveryZone,
      });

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

  const inputSurfaceClass = (hasError?: boolean, isValidHighlight?: boolean) =>
    hasError
      ? isDark
        ? 'bg-zinc-900 border-rose-500 text-white placeholder-zinc-500'
        : 'bg-zinc-50 border-rose-500 text-zinc-900 placeholder-zinc-500'
      : isValidHighlight
      ? isDark
        ? 'bg-zinc-900 border-emerald-500 text-white placeholder-zinc-500'
        : 'bg-zinc-50 border-emerald-600 text-zinc-900 placeholder-zinc-500'
      : isDark
      ? 'bg-zinc-900 border-zinc-700 focus:border-[#0055ff] text-white placeholder-zinc-500'
      : 'bg-zinc-50 border-zinc-300 focus:border-zinc-900 text-zinc-900 placeholder-zinc-500';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ft-checkout-title"
    >
      <div
        className={`absolute inset-0 backdrop-blur-sm animate-in fade-in duration-200 ${
          isDark ? 'bg-black/85' : 'bg-black/65'
        }`}
        onClick={handleCloseModal}
      />

      <div
        className={`relative w-full max-w-2xl border-t sm:border shadow-2xl max-h-[90dvh] sm:max-h-[92dvh] flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200 pb-safe ${
          isDark
            ? 'bg-[#0a0a0a] text-white border-zinc-800'
            : 'bg-white text-zinc-900 border-zinc-200'
        }`}
      >
        {/* Top Header */}
        <div
          className={`flex items-center justify-between gap-3 px-4 sm:px-7 py-3.5 sm:py-4 border-b shrink-0 ${
            isDark ? 'bg-[#0a0a0a] border-zinc-800' : 'bg-white border-zinc-200'
          }`}
        >
          <div className="min-w-0">
            <p
              className={`text-[11px] uppercase tracking-[0.2em] font-semibold ${
                isDark ? 'text-zinc-400' : 'text-zinc-600'
              }`}
            >
              {confirmedOrder ? 'Order Confirmed' : 'Fast-Track Guest Checkout'}
            </p>
            <h2 id="ft-checkout-title" className="heading-font text-lg sm:text-xl font-bold tracking-tight truncate">
              {confirmedOrder ? `Tracking ID: ${confirmedOrder.id}` : 'Complete Your Order'}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Close"
            title="Close checkout"
            className={`min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:text-white hover:border-zinc-600'
                : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:text-zinc-950 hover:border-zinc-400'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-7 py-5 space-y-5">
          {confirmedOrder ? (
            /* ================= INSTANT ORDER CONFIRMATION & TRACKING SCREEN ================= */
            <div className="py-4 space-y-6 text-center animate-in fade-in duration-300">
              <div
                className={`w-16 h-16 mx-auto bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center ${
                  isDark ? 'text-emerald-400' : 'text-emerald-600'
                }`}
              >
                <CheckCircle2 size={32} />
              </div>

              <div className="space-y-1.5">
                <h3 className={`heading-font text-2xl font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                  Order Placed Successfully!
                </h3>
                <p className={`text-xs sm:text-sm max-w-md mx-auto ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Saved to your device automatically. Use your Tracking ID anytime to follow live delivery status — no password required.
                </p>
              </div>

              {/* Shareable STX-XXXX Tracking ID Card */}
              <div
                className={`max-w-md mx-auto border p-5 space-y-4 ${
                  isDark ? 'border-zinc-800 bg-zinc-900/70' : 'border-zinc-200 bg-[#FAEDEB]/70'
                }`}
              >
                <div>
                  <p
                    className={`text-[11px] uppercase tracking-[0.2em] font-semibold ${
                      isDark ? 'text-zinc-400' : 'text-zinc-600'
                    }`}
                  >
                    Order Tracking ID
                  </p>
                  <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
                    <span
                      className={`font-mono text-2xl sm:text-3xl font-bold tracking-wider select-all ${
                        isDark ? 'text-white' : 'text-zinc-900'
                      }`}
                    >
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
                      className={`min-h-[44px] px-3.5 py-2 border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                        isDark
                          ? 'bg-zinc-950 border-zinc-700 text-white hover:border-white'
                          : 'bg-white border-zinc-300 text-zinc-900 hover:border-zinc-900'
                      }`}
                    >
                      {copiedTrackingId ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                      <span>{copiedTrackingId ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                <div
                  className={`grid grid-cols-2 gap-3 pt-3 border-t text-left text-xs ${
                    isDark ? 'border-zinc-800' : 'border-zinc-300/60'
                  }`}
                >
                  <div>
                    <span className={`block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>Total Payable</span>
                    <strong className={`font-mono text-sm ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                      ৳{confirmedOrder.total.toLocaleString()}
                    </strong>
                  </div>
                  <div>
                    <span className={`block ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>Due on Delivery</span>
                    <strong className={`font-mono text-sm ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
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
                        className={`min-h-[46px] px-5 py-3 text-white text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-[#111111] hover:bg-zinc-800'
                        }`}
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
                        className={`min-h-[46px] px-5 py-3 border text-xs font-semibold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                          isDark
                            ? 'bg-zinc-900 border-zinc-700 text-white hover:border-white'
                            : 'bg-white border-zinc-300 text-zinc-900 hover:border-zinc-900'
                        }`}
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
                  className={`min-h-[44px] px-2 text-xs font-semibold hover:underline flex items-center gap-1.5 cursor-pointer ${
                    isDark ? 'text-[#4da6ff]' : 'text-zinc-800'
                  }`}
                >
                  <FileText size={14} />
                  <span>View Smart Invoice</span>
                </button>
                <span className={isDark ? 'text-zinc-700' : 'text-zinc-300'}>•</span>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className={`min-h-[44px] px-2 text-xs font-medium cursor-pointer ${
                    isDark ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Continue Shopping
                </button>
              </div>
            </div>
          ) : (
            /* ================= FAST-TRACK GUEST + 1-CLICK GOOGLE FORM ================= */
            <form onSubmit={handleSubmitOrder} noValidate className="space-y-5">
              {/* 1. Optional 1-Click Google Login Banner */}
              <div
                className={`p-3.5 sm:p-4 border space-y-2.5 ${
                  isDark ? 'bg-zinc-900/70 border-zinc-800' : 'bg-[#FAEDEB]/75 border-zinc-200'
                }`}
              >
                {loggedInUser?.email ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 ${
                          isDark ? 'text-emerald-400' : 'text-emerald-700'
                        }`}
                      >
                        <UserCheck size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className={`text-xs font-semibold truncate ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                          Signed in as {loggedInUser.name || loggedInUser.email}
                        </p>
                        <p className={`text-[11px] truncate ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                          {loggedInUser.email} · Order saved to your history
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className={`text-xs font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                        No account needed — checkout in 30 seconds
                      </p>
                      <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Returning customer? Auto-fill your details &amp; sync order history.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOneClickGoogle}
                      disabled={isGoogleLoading}
                      className={`min-h-[44px] px-4 py-2 border text-xs font-semibold flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer disabled:opacity-60 ${
                        isDark
                          ? 'bg-zinc-950 border-zinc-700 hover:border-white text-white'
                          : 'bg-white border-zinc-300 hover:border-zinc-900 text-zinc-900'
                      }`}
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
                  <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Browsing inside Facebook/Instagram/WhatsApp? Guest Checkout below is the fastest 1-step way to order.
                  </p>
                )}

                {authBannerError && (
                  <div
                    role="alert"
                    className={`p-3 border text-xs flex items-start justify-between gap-2 ${
                      isDark
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                        : 'bg-amber-50 border-amber-300 text-amber-900'
                    }`}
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
                      aria-label="Close"
                      className={`shrink-0 min-w-[44px] min-h-[44px] -my-2 -mr-2 flex items-center justify-center font-bold cursor-pointer ${
                        isDark ? 'text-amber-300 hover:text-white' : 'text-amber-800 hover:text-black'
                      }`}
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Essential Delivery Details */}
              <div className="space-y-4">
                <div
                  className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
                    isDark ? 'text-zinc-200' : 'text-zinc-800'
                  }`}
                >
                  <MapPin size={14} className={isDark ? 'text-[#4da6ff]' : 'text-zinc-900'} />
                  <span>1. Delivery Information</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="ft-checkout-name"
                      className={`text-xs font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}
                    >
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
                      onBlur={() => {
                        if (name.trim()) validateSingleField('name');
                      }}
                      aria-invalid={Boolean(fieldErrors.name)}
                      aria-describedby={fieldErrors.name ? 'ft-checkout-name-error' : undefined}
                      placeholder="e.g. Rafiqul Islam"
                      className={`w-full min-h-[46px] px-3.5 py-2.5 text-base sm:text-sm border outline-none transition-colors ${inputSurfaceClass(
                        Boolean(fieldErrors.name)
                      )}`}
                    />
                    {fieldErrors.name && (
                      <p
                        id="ft-checkout-name-error"
                        role="alert"
                        className={`text-[11px] font-medium ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
                      >
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="ft-checkout-phone"
                        className={`text-xs font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}
                      >
                        BD Phone Number <span className="text-rose-500">*</span>
                      </label>
                      {phoneValid && (
                        <span
                          className={`text-[11px] font-semibold flex items-center gap-1 ${
                            isDark ? 'text-emerald-400' : 'text-emerald-700'
                          }`}
                        >
                          <Check size={12} /> Valid BD
                        </span>
                      )}
                    </div>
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
                      onBlur={() => {
                        if (phone.trim()) validateSingleField('phone');
                      }}
                      aria-invalid={Boolean(fieldErrors.phone)}
                      aria-describedby={fieldErrors.phone ? 'ft-checkout-phone-error' : 'ft-checkout-phone-hint'}
                      placeholder="017XXXXXXXX"
                      className={`w-full min-h-[46px] px-3.5 py-2.5 font-mono text-base sm:text-sm border outline-none transition-colors ${inputSurfaceClass(
                        Boolean(fieldErrors.phone),
                        phoneValid
                      )}`}
                    />
                    {fieldErrors.phone ? (
                      <p
                        id="ft-checkout-phone-error"
                        role="alert"
                        className={`text-[11px] font-medium ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
                      >
                        {fieldErrors.phone}
                      </p>
                    ) : (
                      <p
                        id="ft-checkout-phone-hint"
                        className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}
                      >
                        Format: 01XXXXXXXXX (11 digits)
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="ft-checkout-address"
                    className={`text-xs font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}
                  >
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
                    onBlur={() => {
                      if (address.trim()) validateSingleField('address');
                    }}
                    aria-invalid={Boolean(fieldErrors.address)}
                    aria-describedby={fieldErrors.address ? 'ft-checkout-address-error' : undefined}
                    placeholder="House / Road / Area / Thana / District"
                    className={`w-full px-3.5 py-2.5 text-base sm:text-sm border outline-none transition-colors ${inputSurfaceClass(
                      Boolean(fieldErrors.address)
                    )}`}
                  />
                  {fieldErrors.address && (
                    <p
                      id="ft-checkout-address-error"
                      role="alert"
                      className={`text-[11px] font-medium ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
                    >
                      {fieldErrors.address}
                    </p>
                  )}
                </div>

                {/* Delivery Zone 1-Tap Toggle */}
                <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Delivery zone">
                  <button
                    type="button"
                    aria-pressed={deliveryZone === 'DHAKA'}
                    onClick={() => setDeliveryZone('DHAKA')}
                    className={`min-h-[44px] px-3 py-2 border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      deliveryZone === 'DHAKA'
                        ? isDark
                          ? 'border-[#0055ff] bg-[#0055ff] text-white'
                          : 'border-zinc-900 bg-zinc-900 text-white'
                        : isDark
                        ? 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
                        : 'border-zinc-300 bg-zinc-50 text-zinc-700 hover:border-zinc-600'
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
                    aria-pressed={deliveryZone === 'OUTSIDE_DHAKA'}
                    onClick={() => setDeliveryZone('OUTSIDE_DHAKA')}
                    className={`min-h-[44px] px-3 py-2 border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      deliveryZone === 'OUTSIDE_DHAKA'
                        ? isDark
                          ? 'border-[#0055ff] bg-[#0055ff] text-white'
                          : 'border-zinc-900 bg-zinc-900 text-white'
                        : isDark
                        ? 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
                        : 'border-zinc-300 bg-zinc-50 text-zinc-700 hover:border-zinc-600'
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
              <div className={`space-y-3.5 pt-4 border-t ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                <div
                  className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${
                    isDark ? 'text-zinc-200' : 'text-zinc-800'
                  }`}
                >
                  <CreditCard size={14} className={isDark ? 'text-[#4da6ff]' : 'text-zinc-900'} />
                  <span>2. Payment &amp; Advance Verification</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Payment method">
                  {(['bKash', 'Nagad', 'Rocket', 'COD'] as PaymentMethodType[]).map((method) => {
                    const active = paymentMethod === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPaymentMethod(method)}
                        className={`min-h-[44px] px-3 py-2 border text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? isDark
                              ? 'border-[#0055ff] bg-[#0055ff] text-white'
                              : 'border-zinc-900 bg-zinc-900 text-white'
                            : isDark
                            ? 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-600'
                            : 'border-zinc-300 bg-zinc-50 text-zinc-800 hover:border-zinc-600'
                        }`}
                      >
                        {method === 'COD' ? 'COD (৳150 Adv)' : method}
                      </button>
                    );
                  })}
                </div>

                {/* Clear Merchant Number + Copy Card */}
                <div
                  className={`p-4 border space-y-2.5 text-xs ${
                    isDark ? 'bg-zinc-900/80 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="space-y-0.5">
                      <p className={`font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                        Send{' '}
                        <strong className={`font-mono tabular-nums ${isDark ? 'text-white' : 'text-zinc-950'}`}>
                          ৳{advanceAmount.toLocaleString()}
                        </strong>{' '}
                        via {paymentMethod === 'COD' ? 'bKash (Delivery Advance)' : `${paymentMethod} Send Money`}
                      </p>
                      <p className={`text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Copy the merchant number below, complete Send Money, then enter your TrxID.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyMerchant}
                      className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 border font-mono font-bold transition-colors cursor-pointer ${
                        isDark
                          ? 'bg-zinc-950 border-zinc-700 text-white hover:border-[#4da6ff]'
                          : 'bg-white border-zinc-300 text-zinc-900 hover:border-zinc-900'
                      }`}
                    >
                      <Smartphone size={13} />
                      <span>{merchantNumber}</span>
                      <span
                        className={`text-[11px] font-sans font-semibold border-l pl-2 flex items-center gap-1 ${
                          isDark ? 'text-zinc-300 border-zinc-800' : 'text-zinc-700 border-zinc-200'
                        }`}
                      >
                        {copiedMerchant ? (
                          <>
                            <Check size={12} className="text-emerald-500" />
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
                  <label
                    htmlFor="ft-checkout-trxId"
                    className={`text-xs font-medium ${isDark ? 'text-zinc-200' : 'text-zinc-700'}`}
                  >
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
                    onBlur={() => {
                      if (trxId.trim()) validateSingleField('trxId');
                    }}
                    aria-invalid={Boolean(fieldErrors.trxId)}
                    aria-describedby={fieldErrors.trxId ? 'ft-checkout-trxId-error' : undefined}
                    placeholder="e.g. BHG74X9K2P"
                    className={`w-full min-h-[46px] px-3.5 py-2.5 font-mono uppercase text-base sm:text-sm border outline-none transition-colors ${inputSurfaceClass(
                      Boolean(fieldErrors.trxId)
                    )}`}
                  />
                  {fieldErrors.trxId && (
                    <p
                      id="ft-checkout-trxId-error"
                      role="alert"
                      className={`text-[11px] font-medium ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
                    >
                      {fieldErrors.trxId}
                    </p>
                  )}
                </div>
              </div>

              {/* 3.5 Direct Promo Code / Coupon Box */}
              <div
                className={`p-4 border space-y-2 ${
                  isDark ? 'border-zinc-800 bg-zinc-950/60' : 'border-zinc-200 bg-zinc-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="ft-checkout-promo"
                    className={`text-xs font-semibold flex items-center gap-1.5 ${
                      isDark ? 'text-zinc-200' : 'text-zinc-800'
                    }`}
                  >
                    <Tag size={13} />
                    <span>Promo Code / Coupon</span>
                  </label>
                  <span className={`text-[11px] font-mono ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Try: STREET10
                  </span>
                </div>
                {appliedDiscount ? (
                  <div
                    className={`flex items-center justify-between px-3 py-2 border text-xs ${
                      isDark
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-700'
                    }`}
                  >
                    <span className="font-mono font-bold">
                      {appliedDiscount.code} applied (-৳{discountAmount.toLocaleString()})
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedDiscount(null)}
                      className="min-h-[36px] px-2 text-[11px] font-semibold underline cursor-pointer"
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
                      aria-invalid={Boolean(discountError)}
                      aria-describedby={discountError ? 'ft-checkout-promo-error' : undefined}
                      placeholder="Enter promo code (e.g. STREET10)"
                      className={`flex-1 min-w-0 min-h-[44px] px-3 py-2 text-base sm:text-xs font-mono uppercase border outline-none ${
                        discountError
                          ? 'border-rose-500'
                          : isDark
                          ? 'bg-zinc-900 border-zinc-700 text-white focus:border-white placeholder-zinc-500'
                          : 'bg-white border-zinc-300 text-zinc-900 focus:border-zinc-900 placeholder-zinc-500'
                      }`}
                    />
                    <button
                      type="button"
                      disabled={isApplyingPromo || !discountInput.trim()}
                      onClick={handleApplyPromo}
                      className={`px-4 min-h-[44px] text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                        isDark
                          ? 'bg-white text-zinc-900 hover:bg-zinc-200'
                          : 'bg-zinc-900 text-white hover:bg-zinc-800'
                      }`}
                    >
                      {isApplyingPromo && <Loader2 size={13} className="animate-spin" />}
                      <span>Apply</span>
                    </button>
                  </div>
                )}
                {discountError && (
                  <p
                    id="ft-checkout-promo-error"
                    role="alert"
                    className={`text-[11px] font-medium ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
                  >
                    {discountError}
                  </p>
                )}
              </div>

              {/* 4. Optional Extras Accordion */}
              <div className={`border ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                <button
                  type="button"
                  aria-expanded={showOptionalExtras}
                  onClick={() => setShowOptionalExtras((prev) => !prev)}
                  className={`w-full min-h-[46px] px-4 py-3 flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer text-left ${
                    isDark ? 'text-zinc-300 hover:text-white' : 'text-zinc-700 hover:text-zinc-950'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileText size={13} className="shrink-0" />
                    <span className="truncate">Receipt email, payment screenshot, or delivery notes (optional)</span>
                  </span>
                  {showOptionalExtras ? <ChevronUp size={15} className="shrink-0" /> : <ChevronDown size={15} className="shrink-0" />}
                </button>

                {showOptionalExtras && (
                  <div
                    className={`px-4 pb-4 pt-3 border-t space-y-3.5 ${
                      isDark ? 'border-zinc-800 bg-zinc-950/50' : 'border-zinc-200 bg-zinc-50/50'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="ft-checkout-email"
                          className={`text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                        >
                          Email (for digital receipt)
                        </label>
                        <input
                          id="ft-checkout-email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                          }}
                          onBlur={() => validateSingleField('email')}
                          aria-invalid={Boolean(fieldErrors.email)}
                          aria-describedby={fieldErrors.email ? 'ft-checkout-email-error' : undefined}
                          placeholder="optional@email.com"
                          className={`w-full min-h-[44px] px-3 py-2 text-base sm:text-xs border outline-none ${
                            fieldErrors.email
                              ? 'border-rose-500'
                              : isDark
                              ? 'bg-zinc-900 border-zinc-700 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                              : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-500 focus:border-zinc-900'
                          }`}
                        />
                        {fieldErrors.email && (
                          <p
                            id="ft-checkout-email-error"
                            role="alert"
                            className={`text-[11px] font-medium ${isDark ? 'text-rose-400' : 'text-rose-600'}`}
                          >
                            {fieldErrors.email}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="ft-checkout-sender"
                          className={`text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                        >
                          Sender Number (if different)
                        </label>
                        <input
                          id="ft-checkout-sender"
                          type="tel"
                          inputMode="numeric"
                          value={senderNumber}
                          onChange={(e) => setSenderNumber(normalizeBdPhone(e.target.value))}
                          placeholder="Defaults to your phone"
                          className={`w-full min-h-[44px] px-3 py-2 font-mono text-base sm:text-xs border outline-none ${
                            isDark
                              ? 'bg-zinc-900 border-zinc-700 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                              : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-500 focus:border-zinc-900'
                          }`}
                        />
                      </div>
                    </div>

                    {/* Screenshot Upload */}
                    <div className="space-y-1">
                      <label
                        htmlFor="ft-checkout-screenshot"
                        className={`text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                      >
                        Payment Screenshot (Optional)
                      </label>
                      <div className="relative">
                        <input
                          id="ft-checkout-screenshot"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleScreenshotUpload}
                          className="absolute inset-0 opacity-0 cursor-pointer z-10"
                        />
                        <div
                          className={`min-h-[44px] px-3 py-2 border border-dashed text-xs flex items-center justify-between ${
                            isDark
                              ? 'bg-zinc-900 border-zinc-700 text-zinc-300'
                              : 'bg-white border-zinc-300 text-zinc-700'
                          }`}
                        >
                          <span className="truncate">
                            {isUploadingScreenshot
                              ? 'Uploading screenshot...'
                              : transactionScreenshot
                                ? 'Screenshot attached ✓ (tap to change)'
                                : 'Tap to attach bKash/Nagad screenshot'}
                          </span>
                          <Upload size={14} className="shrink-0" />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="ft-checkout-notes"
                        className={`text-xs font-medium ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
                      >
                        Delivery Note
                      </label>
                      <input
                        id="ft-checkout-notes"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="e.g. Call before arriving"
                        className={`w-full min-h-[44px] px-3 py-2 text-base sm:text-xs border outline-none ${
                          isDark
                            ? 'bg-zinc-900 border-zinc-700 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                            : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-500 focus:border-zinc-900'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Compact Order Summary */}
              <div
                className={`p-4 border space-y-2 text-xs ${
                  isDark ? 'bg-zinc-900/60 border-zinc-800' : 'bg-zinc-50 border-zinc-200'
                }`}
              >
                <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                  {cart.map((item) => (
                    <div
                      key={`${item.id}-${item.selectedSize}-${item.selectedColor}`}
                      className={`flex justify-between ${isDark ? 'text-zinc-300' : 'text-zinc-700'}`}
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

                <div className={`pt-2 border-t space-y-1 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                  <div className={`flex justify-between ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    <span>Shipping ({deliveryZone === 'DHAKA' ? 'Inside Dhaka' : 'Outside Dhaka'})</span>
                    <span className="font-mono">{shippingCost === 0 ? 'FREE' : `৳${shippingCost}`}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className={`flex justify-between ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                      <span>Discount ({appliedDiscount?.code})</span>
                      <span className="font-mono">-৳{discountAmount.toLocaleString()}</span>
                    </div>
                  )}
                  <div
                    className={`flex justify-between items-baseline pt-1 text-sm font-bold ${
                      isDark ? 'text-white' : 'text-zinc-900'
                    }`}
                  >
                    <span>Total Payable</span>
                    <span className="font-mono text-lg">৳{cartTotal.toLocaleString()}</span>
                  </div>
                  <div className={`flex flex-wrap justify-between gap-2 text-[11px] ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    <span>
                      Advance now:{' '}
                      <strong className={`font-mono ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        ৳{advanceAmount.toLocaleString()}
                      </strong>
                    </span>
                    <span>
                      Due on delivery:{' '}
                      <strong className={`font-mono ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                        ৳{dueOnDelivery.toLocaleString()}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className={`p-3 border text-xs font-medium flex items-center gap-2 ${
                    isDark
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                      : 'bg-rose-50 border-rose-300 text-rose-700'
                  }`}
                >
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting || cart.length === 0}
                className={`w-full min-h-[52px] py-3.5 text-white text-xs sm:text-sm font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer ${
                  isDark ? 'bg-[#0055ff] hover:bg-[#0044cc]' : 'bg-[#111111] hover:bg-zinc-800'
                }`}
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
