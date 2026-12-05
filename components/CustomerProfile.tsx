import React, { useMemo, useState, useEffect } from 'react';
import { Customer, Order, OrderItem, Product, ViewState, PriceAlert, RestockAlert } from '../types';
import { collection, query, where, getDocs, doc, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, uploadBytesResumable } from 'firebase/storage';
import { db, storage } from '../firebase';
import { priceAlertService } from '../services/priceAlertService';
import { restockAlertService } from '../services/restockAlertService';
import { fetchOrdersByCustomerEmail } from '../services/orderService';
import { OrderTimeline } from './OrderTimeline';
import { PurchaseTrendsSection } from './PurchaseTrendsSection';
import { QRCodeSVG } from 'qrcode.react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
  LineChart,
  Line,
  ComposedChart,
  ReferenceLine,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip,
  Legend
} from 'recharts';
import { TrendingUp, ShoppingBag, CreditCard, DollarSign, Camera, RefreshCw, Check, X, Calendar, ArrowUpRight, BarChart2, Activity, Award, Sparkles, Layers, ChevronDown, Bell, BellRing, Trash2, PackageCheck, RotateCcw, Printer, Link2 } from 'lucide-react';
import { generateSimplifiedInvoicePdf } from '../utils/invoicePdf';
import { buildOrderTrackingUrl, copyOrderTrackingLink } from '../utils/trackingLink';

interface Props {
  customerInfo: { 
    name: string; 
    email: string; 
    phone?: string; 
    address?: string;
    city?: string;
    zip?: string;
    notes?: string;
    profileImage?: string;
  };
  orders: Order[];
  products: Product[];
  onNavigateBack: () => void;
  isDarkMode: boolean;
  onUpdateCustomerInfo?: (updatedData: any) => void;
  onCancelOrder?: (orderId: string) => Promise<void>;
  onOpenSmartPreview?: (order: Order) => void;
  onReorderOrder?: (order: Order) => boolean | void | Promise<boolean | void>;
  onReorderItem?: (item: OrderItem, orderId?: string) => boolean | void | Promise<boolean | void>;
}

const CustomSpendingTooltip: React.FC<any> = ({ active, payload, isDarkMode }) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className={`p-3 border shadow-2xl font-mono text-[10px] space-y-1.5 min-w-[200px] ${
        isDarkMode ? 'bg-zinc-950/95 border-[#0055ff]/40 text-white shadow-black/80' : 'bg-white border-zinc-300 text-zinc-900'
      }`}>
        <div className={`font-bold border-b pb-1 flex items-center justify-between gap-4 ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <span className="uppercase text-[#0055ff]">{data.month}</span>
          <span className={`text-[8.5px] ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>{data.yearMonth}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className={isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}>Monthly Spending:</span>
          <span className={`font-bold ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>৳{Number(data.spending).toLocaleString()}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className={isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}>Cumulative Total:</span>
          <span className={`font-bold ${isDarkMode ? 'text-emerald-400' : 'text-emerald-700'}`}>৳{Number(data.cumulative).toLocaleString()}</span>
        </div>
        <div className={`flex justify-between gap-4 pt-1 border-t text-[9px] ${isDarkMode ? 'border-zinc-800/60' : 'border-zinc-200'}`}>
          <span className={isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}>Orders:</span>
          <span className="font-bold text-[#0055ff]">{data.count} order{data.count !== 1 ? 's' : ''}</span>
        </div>
      </div>
    );
  }
  return null;
};

const CustomerProfile: React.FC<Props> = ({ 
  customerInfo, 
  orders, 
  products, 
  onNavigateBack, 
  isDarkMode, 
  onUpdateCustomerInfo, 
  onCancelOrder,
  onOpenSmartPreview,
  onReorderOrder,
  onReorderItem
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(customerInfo.name || '');
  const [editEmail, setEditEmail] = useState(customerInfo.email || '');
  const [editPhone, setEditPhone] = useState(customerInfo.phone || '');
  const [editAddress, setEditAddress] = useState(customerInfo.address || '');
  const [editCity, setEditCity] = useState(customerInfo.city || 'Dhaka');
  const [editZip, setEditZip] = useState(customerInfo.zip || '');
  const [editNotes, setEditNotes] = useState(customerInfo.notes || '');
  const [editProfileImage, setEditProfileImage] = useState(customerInfo.profileImage || '');

  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [nameValidationError, setNameValidationError] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [editingNotesOrderId, setEditingNotesOrderId] = useState<string | null>(null);
  const [editingNotesText, setEditingNotesText] = useState('');
  const [savingNotesOrderId, setSavingNotesOrderId] = useState<string | null>(null);

  // Historical Spending Trend Controls
  const [spendingTimeframe, setSpendingTimeframe] = useState<'3M' | '6M' | '1Y' | 'ALL'>('6M');
  const [spendingChartType, setSpendingChartType] = useState<'cumulative' | 'monthly' | 'dual'>('cumulative');

  // Price Drop Alerts & Size Restock Alerts Subscriptions
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>([]);
  const [removingAlertId, setRemovingAlertId] = useState<string | null>(null);
  const [restockAlerts, setRestockAlerts] = useState<RestockAlert[]>([]);
  const [removingRestockAlertId, setRemovingRestockAlertId] = useState<string | null>(null);

  // Recent Orders Firestore Sync & Re-Order Feedback
  const [syncedFirestoreOrders, setSyncedFirestoreOrders] = useState<Order[]>([]);
  const [isSyncingOrders, setIsSyncingOrders] = useState(false);
  const [reorderedOrderId, setReorderedOrderId] = useState<string | null>(null);
  const [reorderedItemKey, setReorderedItemKey] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    if (!customerInfo?.email) {
      setPriceAlerts([]);
      setRestockAlerts([]);
      setSyncedFirestoreOrders([]);
      return;
    }
    const unsubPrice = priceAlertService.subscribeToUserPriceAlerts(customerInfo.email, setPriceAlerts);
    const unsubRestock = restockAlertService.subscribeToUserRestockAlerts(customerInfo.email, setRestockAlerts);

    fetchOrdersByCustomerEmail(customerInfo.email)
      .then((fetched) => {
        if (!isCancelled) {
          setSyncedFirestoreOrders(fetched);
        }
      })
      .catch((err) => {
        console.warn('Direct Firestore order sync skipped or failed:', err);
      });

    return () => {
      isCancelled = true;
      unsubPrice();
      unsubRestock();
    };
  }, [customerInfo?.email]);

  const handleRefreshOrders = async () => {
    if (!customerInfo?.email || isSyncingOrders) return;
    setIsSyncingOrders(true);
    try {
      const fetched = await fetchOrdersByCustomerEmail(customerInfo.email);
      setSyncedFirestoreOrders(fetched);
      setSuccessMsg('Recent orders synced with Firestore.');
      setTimeout(() => setSuccessMsg(''), 2500);
    } catch (err: any) {
      setErrorMsg('Unable to refresh Firestore orders right now.');
      setTimeout(() => setErrorMsg(''), 3500);
    } finally {
      setIsSyncingOrders(false);
    }
  };

  const handleOneClickReorder = async (order: Order) => {
    if (!onReorderOrder) return;
    const result = await onReorderOrder(order);
    if (result !== false) {
      setReorderedOrderId(order.id);
      setTimeout(() => {
        setReorderedOrderId((prev) => (prev === order.id ? null : prev));
      }, 1800);
    }
  };

  const handleSingleItemReorder = async (item: OrderItem, orderId: string, itemKey: string) => {
    if (!onReorderItem) return;
    const result = await onReorderItem(item, orderId);
    if (result !== false) {
      setReorderedItemKey(itemKey);
      setTimeout(() => {
        setReorderedItemKey((prev) => (prev === itemKey ? null : prev));
      }, 1600);
    }
  };

  const handleRemovePriceAlert = async (alertId: string) => {
    try {
      setRemovingAlertId(alertId);
      await priceAlertService.removePriceAlert(alertId);
      setSuccessMsg('Price drop alert removed.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to remove price drop alert.');
    } finally {
      setRemovingAlertId(null);
    }
  };

  const handleRemoveRestockAlert = async (alertId: string) => {
    try {
      setRemovingRestockAlertId(alertId);
      await restockAlertService.removeRestockAlert(alertId);
      setSuccessMsg('Size restock alert removed.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to remove size restock alert.');
    } finally {
      setRemovingRestockAlertId(null);
    }
  };

  const toggleOrderExpand = (orderId: string) => {
    if (expandedOrderId === orderId) {
      setExpandedOrderId(null);
    } else {
      setExpandedOrderId(orderId);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!onCancelOrder) return;
    try {
      setCancellingOrderId(orderId);
      await onCancelOrder(orderId);
      setSuccessMsg('Order cancelled successfully.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to cancel order.');
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleShareOrder = async (order: Order) => {
    try {
      const trackingUrl = buildOrderTrackingUrl(order.id);
      const shareData = {
        title: `Order Request: ${order.id}`,
        text: `My order ${order.id} is currently ${order.status}. Total: ৳${order.total.toLocaleString()}.`,
        url: trackingUrl
      };
      if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
        await navigator.share(shareData);
        setSuccessMsg('Order info shared');
      } else {
        await navigator.clipboard.writeText(`${shareData.text} \nTrack at: ${shareData.url}`);
        setSuccessMsg('Order info copied to clipboard');
      }
    } catch (err) {
      console.error('Error sharing order:', err);
    } finally {
      setTimeout(() => setSuccessMsg(''), 3000);
    }
  };

  const handleSaveNotes = async (orderId: string) => {
    try {
      setSavingNotesOrderId(orderId);
      await updateDoc(doc(db, 'orders', orderId), { notes: editingNotesText });
      setSuccessMsg('Order notes updated successfully.');
      setEditingNotesOrderId(null);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update order notes.');
    } finally {
      setSavingNotesOrderId(null);
    }
  };

  const [printingInvoiceOrderId, setPrintingInvoiceOrderId] = useState<string | null>(null);
  const [copiedTrackingOrderId, setCopiedTrackingOrderId] = useState<string | null>(null);

  const handleCopyTrackingLink = async (order: Order) => {
    try {
      await copyOrderTrackingLink(order.id);
      setCopiedTrackingOrderId(order.id);
      setSuccessMsg(`Tracking link copied for #${order.id}`);
      setTimeout(() => {
        setCopiedTrackingOrderId((prev) => (prev === order.id ? null : prev));
        setSuccessMsg('');
      }, 2500);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to copy tracking link.');
      setTimeout(() => setErrorMsg(''), 3000);
    }
  };

  const handlePrintInvoice = async (order: Order) => {
    try {
      setPrintingInvoiceOrderId(order.id);
      await generateSimplifiedInvoicePdf(order, products);
      setSuccessMsg(`Printer-friendly invoice PDF generated for #${order.id}`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to generate simplified invoice PDF.');
      setTimeout(() => setErrorMsg(''), 4000);
    } finally {
      setPrintingInvoiceOrderId(null);
    }
  };

  const handleDownloadReceipt = async (order: Order) => {
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      // Margins & Dimensions
      const marginX = 20;
      const pageWidth = 210;
      
      // Outer layout border
      doc.setDrawColor(24, 24, 27); // Dark gray
      doc.setLineWidth(0.5);
      doc.rect(10, 10, 190, 277);

      // Inner elegant layout accents
      doc.setDrawColor(228, 228, 231); // light gray
      doc.setLineWidth(0.15);
      doc.line(10, 50, 200, 50);
      doc.line(10, 115, 200, 115);
      
      // Brand Header Title: STREETTHREADX with letter spacing simulated
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      doc.setTextColor(0, 0, 0);
      doc.text('STREETTHREADX', marginX, 28);
      
      // Brand Subtitle
      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(0, 85, 255); // Brand Blue #0055ff
      doc.text('OFFICIAL TRANSACTION RECEIPT // DIGITAL RECORD', marginX, 34);
      
      // Company Details (Mono text, aligned right)
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(113, 113, 122);
      doc.text([
        'STREETTHREADX APPAREL LTD.',
        'DHAKA, BANGLADESH',
        'SYSTEM: TERMINAL-X1',
        'IN STREETWEAR WE TRUST'
      ], 190, 22, { align: 'right' });

      // Left metadata block: Order specifications
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text('I. TRANSACTION IDENTIFIERS', marginX, 58);

      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(113, 113, 122);
      doc.text('ORDER ID:', marginX, 66);
      doc.text('TIMESTAMP:', marginX, 72);
      doc.text('ORDER STATUS:', marginX, 78);
      doc.text('PAYMENT METHD:', marginX, 84);
      doc.text('TXN REFERNCE:', marginX, 90);
      doc.text('PAYMENT STATS:', marginX, 96);
      
      doc.setFont('courier', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text(order.id, marginX + 32, 66);
      doc.text(`${order.date} @ ${order.time || 'N/A'}`, marginX + 32, 72);
      
      // Status Color Indicators
      const statusColorMap = {
        DELIVERED: [16, 185, 129], // green
        PENDING: [245, 158, 11], // amber
        SHIPPED: [59, 130, 246], // blue
        CANCELLED: [239, 68, 68] // red
      };
      const [sr, sg, sb] = (statusColorMap[order.status] || [113, 113, 122]);
      doc.setTextColor(sr, sg, sb);
      doc.text(order.status, marginX + 32, 78);
      
      doc.setTextColor(0, 0, 0);
      doc.text(order.paymentMethod || 'CASH ON DELIVERY (COD)', marginX + 32, 84);
      doc.text(order.transactionId || 'SYS-STREET-DB-CONFIRMED', marginX + 32, 90);
      
      const paymentStatus = order.paymentStatus || (order.isPaid ? 'FULLY_PAID' : 'UNPAID');
      const paidColorMap = {
        FULLY_PAID: [16, 185, 129],
        ADVANCE_VERIFIED: [59, 130, 246],
        PENDING_ADVANCE: [245, 158, 11],
        UNPAID: [239, 68, 68]
      };
      const [pr, pg, pb] = (paidColorMap[paymentStatus] || [113, 113, 122]);
      doc.setTextColor(pr, pg, pb);
      doc.text(paymentStatus.replace('_', ' '), marginX + 32, 96);

      // Right metadata block: Client records
      const clientX = 110;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text('II. RECIPIENT RECORDS', clientX, 58);

      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(113, 113, 122);
      doc.text('CLIENT NAME:', clientX, 66);
      doc.text('EMAIL ADDR:', clientX, 72);
      doc.text('SHIPPING TO:', clientX, 78);
      
      doc.setFont('courier', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text(order.customerName || 'N/A', clientX + 26, 66);
      doc.text(order.customerEmail || 'N/A', clientX + 26, 72);
      
      const lines = doc.splitTextToSize(order.shippingAddress || 'NOT ESTABLISHED', 52);
      doc.text(lines, clientX + 26, 78);

      // Items Section Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text('III. SPECIFIED MERCHANDISE ITEMS', marginX, 123);

      // Table Header Bounding Box
      doc.setFillColor(24, 24, 27); // Zinc 900
      doc.rect(marginX, 128, 170, 7.5, 'F');
      
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(255, 255, 255);
      doc.text('QTY', marginX + 2, 133);
      doc.text('ITEM NAME & SPECIFICATION', marginX + 12, 133);
      doc.text('OPTIONS (SIZE/COLOR)', marginX + 90, 133);
      doc.text('UNIT PRICE', marginX + 135, 133, { align: 'right' });
      doc.text('AMOUNT', marginX + 168, 133, { align: 'right' });

      // Draw horizontal separating line below headers
      doc.setDrawColor(24, 24, 27);
      doc.setLineWidth(0.3);
      doc.line(marginX, 128, marginX + 170, 128);

      // Render order items iteratively
      let currentY = 141;
      order.orderItems.forEach((item, idx) => {
        // Soft zebra stripes background
        if (idx % 2 === 1) {
          doc.setFillColor(244, 244, 245); // Zinc 100 soft gray
          doc.rect(marginX, currentY - 5.5, 170, 8, 'F');
        }

        doc.setFont('courier', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(0, 0, 0);
        
        // Qty
        doc.text(`${item.quantity}x`, marginX + 2, currentY);
        
        // Item Name
        const nameText = item.name.length > 36 ? item.name.substring(0, 34) + '..' : item.name;
        doc.text(nameText.toUpperCase(), marginX + 12, currentY);
        
        // Size / Color options
        const optText = item.variant 
          ? `S: ${item.variant.size.toUpperCase()} | C: ${item.variant.color.toUpperCase()}`
          : 'N/A';
        doc.text(optText, marginX + 90, currentY);
        
        // Prices
        doc.text(`৳${item.price.toLocaleString()}`, marginX + 135, currentY, { align: 'right' });
        doc.text(`৳${(item.price * item.quantity).toLocaleString()}`, marginX + 168, currentY, { align: 'right' });
        
        currentY += 8;
      });

      // Bottom separator boundary
      doc.setDrawColor(24, 24, 27);
      doc.setLineWidth(0.3);
      doc.line(marginX, currentY - 3, marginX + 170, currentY - 3);

      // Totals Panel positioned directly underneath currentY
      const totalPanelY = currentY + 3;
      
      doc.setFont('courier', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(113, 113, 122);
      
      doc.text('MERCHANDISE SUB-TOTAL:', marginX + 110, totalPanelY, { align: 'right' });
      doc.text('SHIPPING FEE:', marginX + 110, totalPanelY + 6, { align: 'right' });
      
      const discount = order.discount || 0;
      let hasDiscount = discount > 0;
      if (hasDiscount) {
        doc.text('CAMPAIGN DISCOUNT:', marginX + 110, totalPanelY + 12, { align: 'right' });
      }

      const offsetDiscountY = hasDiscount ? 6 : 0;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0, 0, 0);
      doc.text('TOTAL INVOICED:', marginX + 110, totalPanelY + 12 + offsetDiscountY, { align: 'right' });

      // Values output panel right-aligned
      doc.setFont('courier', 'bold');
      doc.setTextColor(0, 0, 0);
      const computedSubtotal = order.orderItems.reduce((acc, item) => acc + (item.price * item.quantity), 0);
      doc.text(`৳${computedSubtotal.toLocaleString()}`, marginX + 168, totalPanelY, { align: 'right' });
      doc.text('৳60', marginX + 168, totalPanelY + 6, { align: 'right' });
      
      if (hasDiscount) {
        doc.setTextColor(239, 68, 68);
        doc.text(`-৳${discount.toLocaleString()}`, marginX + 168, totalPanelY + 12, { align: 'right' });
      }

      doc.setFont('helvetica', 'bold');
      // Highlight total with a beautiful blue accent color #0055ff
      doc.setTextColor(0, 85, 255);
      doc.text(`৳${order.total.toLocaleString()}`, marginX + 168, totalPanelY + 12 + offsetDiscountY, { align: 'right' });

      // Advance paid handling (if any of bKash partial was processed)
      let advancePaid = order.advancePaid || 0;
      let showDueAmount = order.dueAmount !== undefined && order.dueAmount > 0;
      let offsetDueY = totalPanelY + 12 + offsetDiscountY;

      if (advancePaid > 0) {
        offsetDueY += 6;
        doc.setFont('courier', 'bold');
        doc.setTextColor(113, 113, 122);
        doc.text('ADVANCE PRE-PAID AMOUNT:', marginX + 110, offsetDueY, { align: 'right' });
        doc.setTextColor(16, 185, 129);
        doc.text(`৳${advancePaid.toLocaleString()}`, marginX + 168, offsetDueY, { align: 'right' });

        if (showDueAmount) {
          offsetDueY += 6;
          doc.setTextColor(113, 113, 122);
          doc.text('OUTSTANDING DUE BALANCE:', marginX + 110, offsetDueY, { align: 'right' });
          doc.setTextColor(239, 68, 68);
          doc.text(`৳${order.dueAmount!.toLocaleString()}`, marginX + 168, offsetDueY, { align: 'right' });
        }
      }

      // Security verification footer layout
      const footerY = 248;
      
      // Divider above footer
      doc.setDrawColor(228, 228, 231);
      doc.line(marginX, footerY - 5, marginX + 170, footerY - 5);
      
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 85, 255); // Blue color tag
      doc.text('SYSTEM CLOUD DATA STAMP', marginX, footerY);

      doc.setFont('courier', 'normal');
      doc.setTextColor(113, 113, 122);
      doc.text([
        'VERIFIED TRANSACTION BY STREETTHREADX CORE ENGINE',
        'THIS CONSTITUTES A LEGALLY BINDING RECORD AND DIGITAL TRANSACTION COMPLETED.',
        'TERMS: SALES OF SPECIAL EDITION LABELS ARE INDIVIDUALLY IDENTIFIED AND AUTHENTICATED.'
      ], marginX, footerY + 5);

      // Barcode simulation lines
      doc.setDrawColor(24, 24, 27);
      doc.setLineWidth(1.5);
      doc.line(marginX, footerY + 17, marginX + 25, footerY + 17);
      doc.setLineWidth(0.4);
      doc.line(marginX + 27, footerY + 17, marginX + 35, footerY + 17);
      doc.setLineWidth(1.2);
      doc.line(marginX + 37, footerY + 17, marginX + 50, footerY + 17);
      doc.setLineWidth(0.5);
      doc.line(marginX + 52, footerY + 17, marginX + 68, footerY + 17);
      doc.setLineWidth(1.8);
      doc.line(marginX + 70, footerY + 17, marginX + 90, footerY + 17);
      doc.setLineWidth(0.8);
      doc.line(marginX + 92, footerY + 17, marginX + 110, footerY + 17);
      doc.setLineWidth(1.4);
      doc.line(marginX + 112, footerY + 17, marginX + 130, footerY + 17);
      
      // Save order receipt filename cleanly
      const cleanId = order.id.replace(/[^a-zA-Z0-9-]/g, '_');
      doc.save(`receipt-${cleanId}.pdf`);
      setSuccessMsg('RECEIPT PDF GENERATED SUCCESSFULLY.');
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (err: any) {
      console.error('Error in PDF generation:', err);
      setErrorMsg('Failed to generate PDF invoice receipt.');
    }
  };

  useEffect(() => {
    if (customerInfo) {
      setEditName(customerInfo.name || '');
      setEditEmail(customerInfo.email || '');
      setEditPhone(customerInfo.phone || '');
      setEditAddress(customerInfo.address || '');
      setEditCity(customerInfo.city || 'Dhaka');
      setEditZip(customerInfo.zip || '');
      setEditNotes(customerInfo.notes || '');
      setEditProfileImage(customerInfo.profileImage || '');
    }
  }, [customerInfo, isEditing]);

  const compressImage = (fileOrBlob: Blob | File, maxWidth = 600, maxHeight = 600, quality = 0.75): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(fileOrBlob);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas context not available'));
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              if (blob) {
                resolve(blob);
              } else {
                reject(new Error('Image compression failed'));
              }
            },
            'image/jpeg',
            quality
          );
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };

  const uploadFileWithProgress = (storageRef: any, fileOrBlob: Blob | File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const uploadTask = uploadBytesResumable(storageRef, fileOrBlob);
      uploadTask.on(
        'state_changed',
        (snapshot) => {
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          setUploadProgress(Math.round(progress));
        },
        (error) => {
          setUploadProgress(null);
          reject(error);
        },
        async () => {
          try {
            const url = await getDownloadURL(uploadTask.snapshot.ref);
            setUploadProgress(null);
            resolve(url);
          } catch (err) {
            setUploadProgress(null);
            reject(err);
          }
        }
      );
    });
  };

  const handleProfileImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please upload a valid image file');
      return;
    }

    setIsUploadingImage(true);
    setErrorMsg('');
    setUploadProgress(0);
    try {
      // Compress image locally before uploading
      const compressedBlob = await compressImage(file, 600, 600, 0.75);
      const storageRef = ref(storage, `profiles/${customerInfo.email}_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9]/g, '_')}`);
      const url = await uploadFileWithProgress(storageRef, compressedBlob);
      setEditProfileImage(url);
    } catch (err: any) {
      console.error('Error uploading profile image:', err);
      setErrorMsg('Failed to upload image. Please try again.');
    } finally {
      setIsUploadingImage(false);
      setUploadProgress(null);
    }
  };



  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      setNameValidationError('Entity Name is required.');
      setErrorMsg('Please enter your name before saving.');
      return;
    }
    if (!editEmail.trim()) {
      setErrorMsg('Email Address is required.');
      return;
    }

    setNameValidationError('');
    setIsSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const updatedFields = {
        name: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        address: editAddress.trim(),
        city: editCity.trim(),
        zip: editZip.trim(),
        notes: editNotes.trim(),
        profileImage: editProfileImage,
      };

      // 1. Locate/Update customer doc in Firestore by email identifier
      const customersRef = collection(db, 'customers');
      const q = query(customersRef, where('email', '==', customerInfo.email));
      const querySnapshot = await getDocs(q);

      let customerId = '';
      if (!querySnapshot.empty) {
        const firstDoc = querySnapshot.docs[0];
        customerId = firstDoc.id;
        await setDoc(doc(db, 'customers', customerId), updatedFields, { merge: true });
      } else {
        customerId = Math.random().toString(36).substr(2, 9);
        const newCustomerData = {
          id: customerId,
          totalSpent: 0,
          orders: 0,
          lastSeen: new Date().toISOString(),
          ...updatedFields
        };
        await setDoc(doc(db, 'customers', customerId), newCustomerData);
      }

      // 2. Propagate state back to the root component
      if (onUpdateCustomerInfo) {
        onUpdateCustomerInfo(updatedFields);
      }

      setSuccessMsg('IDENTITY RECORDS SAVED SUCCESSFULLY.');
      setIsEditing(false);
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: any) {
      console.error('Error saving customer changes:', err);
      setErrorMsg(err.message || 'FAILED TO ESTABLISH SECURITY RECORD UPDATE.');
    } finally {
      setIsSaving(false);
    }
  };

  const customerOrders = useMemo(() => {
    const mergedMap = new Map<string, Order>();
    syncedFirestoreOrders.forEach((o) => {
      if (o?.id) mergedMap.set(o.id, o);
    });
    orders.forEach((o) => {
      if (o?.id) mergedMap.set(o.id, o);
    });

    return Array.from(mergedMap.values())
      .filter(o => o.customerEmail?.toLowerCase() === customerInfo.email.toLowerCase())
      .sort((a, b) => {
        const dateA = new Date(`${a.date} ${a.time || '00:00'}`).getTime();
        const dateB = new Date(`${b.date} ${b.time || '00:00'}`).getTime();
        return (isNaN(dateB) ? 0 : dateB) - (isNaN(dateA) ? 0 : dateA);
      });
  }, [orders, syncedFirestoreOrders, customerInfo.email]);

  const recentOrders = useMemo(() => customerOrders.slice(0, 5), [customerOrders]);

  const getOrderAvailabilitySummary = (order: Order) => {
    const lineItems = order.orderItems || [];
    const itemsMeta = lineItems.map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product || product.status === 'Draft') {
        return { item, product: undefined, availableStock: 0, isAvailable: false, currentPrice: item.price };
      }
      const size = item.variant?.size || product.sizes?.[0] || 'M';
      const color = item.variant?.color || product.colors?.[0];
      const variant = product.variants?.find((v) => v.size === size && (color ? v.color === color : true));
      const availableStock = variant ? variant.stock : product.stock;
      return {
        item,
        product,
        availableStock,
        isAvailable: availableStock > 0,
        currentPrice: product.price,
      };
    });
    const availableItems = itemsMeta.filter((m) => m.isAvailable).length;
    const totalUnits = lineItems.reduce((sum, li) => sum + (li.quantity || 1), 0);
    return {
      totalItems: lineItems.length,
      availableItems,
      totalUnits,
      itemsMeta,
    };
  };

  const { 
    chartData, 
    totalSpent, 
    activeOrderCount, 
    averageOrderValue,
    highestSpendingMonth,
    latestMonthGrowth,
    averageMonthlySpending,
    tierInfo
  } = useMemo(() => {
    // Determine how many months to generate based on spendingTimeframe
    const numMonths = spendingTimeframe === '3M' ? 3 : spendingTimeframe === '6M' ? 6 : spendingTimeframe === '1Y' ? 12 : 24;
    const now = new Date();
    const monthsMap = new Map<string, { month: string; yearMonth: string; spending: number; count: number; cumulative: number }>();
    
    // Build chronological slots from past to present
    for (let i = numMonths - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const label = d.toLocaleString('en-US', { month: 'short', year: numMonths > 6 ? '2-digit' : undefined });
      const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthsMap.set(yearMonth, {
        month: label,
        yearMonth,
        spending: 0,
        count: 0,
        cumulative: 0
      });
    }

    let spent = 0;
    let count = 0;

    // Process all non-cancelled orders for this customer
    customerOrders.forEach(order => {
      if (order.status === 'CANCELLED') return;
      spent += order.total;
      count += 1;

      try {
        const d = new Date(order.date);
        if (!isNaN(d.getTime())) {
          const yearMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          if (monthsMap.has(yearMonth)) {
            const slot = monthsMap.get(yearMonth)!;
            slot.spending += order.total;
            slot.count += 1;
          } else if (spendingTimeframe === 'ALL') {
            const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
            monthsMap.set(yearMonth, {
              month: label,
              yearMonth,
              spending: order.total,
              count: 1,
              cumulative: 0
            });
          }
        }
      } catch (err) {
        console.error("Failed to parse order date for stats:", err);
      }
    });

    // Convert map to sorted array and compute cumulative sum
    const sortedTimeline = Array.from(monthsMap.values()).sort((a, b) => a.yearMonth.localeCompare(b.yearMonth));
    let runningTotal = 0;
    let maxSpending = { month: 'N/A', amount: 0 };

    const enrichedData = sortedTimeline.map(item => {
      runningTotal += item.spending;
      if (item.spending > maxSpending.amount) {
        maxSpending = { month: item.month, amount: item.spending };
      }
      return {
        ...item,
        cumulative: runningTotal,
        averageOrderValue: item.count > 0 ? Math.round(item.spending / item.count) : 0
      };
    });

    const aov = count > 0 ? Math.round(spent / count) : 0;
    const avgMonthly = enrichedData.length > 0 ? Math.round(spent / enrichedData.length) : 0;

    // Growth calculation between last two periods
    let growthRate: number | null = null;
    if (enrichedData.length >= 2) {
      const prev = enrichedData[enrichedData.length - 2].spending;
      const curr = enrichedData[enrichedData.length - 1].spending;
      if (prev > 0) {
        growthRate = Math.round(((curr - prev) / prev) * 100);
      } else if (curr > 0) {
        growthRate = 100;
      }
    }

    // Determine customer VIP tier based on total spent
    let tier = {
      name: 'Standard Customer',
      color: 'text-zinc-400',
      border: 'border-zinc-800',
      badge: 'bg-zinc-800/60 text-zinc-300',
      perk: 'Standard Benefits'
    };
    if (spent >= 75000) {
      tier = {
        name: 'Black Nexus VIP',
        color: 'text-[#0055ff]',
        border: 'border-[#0055ff]/50',
        badge: 'bg-[#0055ff]/15 text-[#0055ff] border border-[#0055ff]/40',
        perk: '15% Off VIP Priority Dispatch'
      };
    } else if (spent >= 30000) {
      tier = {
        name: 'Platinum Vanguard',
        color: 'text-emerald-400',
        border: 'border-emerald-500/50',
        badge: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40',
        perk: '10% Off Private Drop Access'
      };
    } else if (spent >= 10000) {
      tier = {
        name: 'Gold Enthusiast',
        color: 'text-amber-400',
        border: 'border-amber-500/50',
        badge: 'bg-amber-500/15 text-amber-400 border border-amber-500/40',
        perk: '5% Off Streetwear Perks'
      };
    }

    return {
      chartData: enrichedData,
      totalSpent: spent,
      activeOrderCount: count,
      averageOrderValue: aov,
      highestSpendingMonth: maxSpending,
      latestMonthGrowth: growthRate,
      averageMonthlySpending: avgMonthly,
      tierInfo: tier
    };
  }, [customerOrders, spendingTimeframe]);

  return (
    <div className={`min-h-screen overflow-x-clip pb-24 md:pb-12 ${isDarkMode ? 'bg-[#020202] text-white' : 'bg-white text-black'}`}>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 md:py-20 animate-in fade-in duration-500">
        <button 
          type="button"
          onClick={onNavigateBack}
          className="flex items-center gap-2 min-h-[44px] text-[10px] font-black uppercase tracking-[0.2em] mb-10 hover:text-[#0055ff] transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back_To_Store
        </button>

        <h1 className="text-4xl md:text-5xl font-black heading-font italic uppercase tracking-tighter mb-4">
          Identity_Records
        </h1>
        <p className={`font-mono text-xs mb-12 uppercase ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
          Welcome back, {customerInfo.name ? customerInfo.name.split(' ')[0] : 'User'}
        </p>

        {successMsg && (
          <div role="status" className={`mb-6 bg-emerald-500/10 border border-emerald-500/30 p-4 text-[10px] font-black uppercase tracking-widest text-center ${isDarkMode ? 'text-emerald-400' : 'text-emerald-700'}`}>
            {successMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-12">
          {/* Profile Sidebar */}
          <div className="lg:col-span-1 space-y-6">
            <div className={`p-5 sm:p-6 border ${isDarkMode ? 'bg-zinc-900/30 border-zinc-800' : 'bg-zinc-50 border-zinc-200'}`}>
              <h2 className={`text-sm font-black uppercase tracking-widest border-b pb-4 mb-4 ${isDarkMode ? 'border-zinc-800 text-white' : 'border-zinc-200 text-zinc-900'}`}>
                Profile_Data
              </h2>
              
              {!isEditing ? (
                <>
                  <div className="flex justify-center mb-6">
                    {customerInfo.profileImage ? (
                      <img 
                        loading="lazy"
                        src={customerInfo.profileImage} 
                        alt="Profile" 
                        className={`w-24 h-24 rounded-full object-cover border-2 ${isDarkMode ? 'border-zinc-800' : 'border-zinc-300'}`}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className={`w-24 h-24 rounded-full border-2 flex items-center justify-center text-2xl font-bold uppercase ${isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-400' : 'bg-zinc-200 border-zinc-300 text-zinc-700'}`}>
                        {customerInfo.name ? customerInfo.name.charAt(0) : 'U'}
                      </div>
                    )}
                  </div>
                  <div className="space-y-4">
                    <div>
                      <div className="text-[9px] font-black uppercase text-zinc-500">Name</div>
                      <div className="text-xs font-bold mt-1 uppercase">{customerInfo.name || 'UNESTABLISHED'}</div>
                    </div>
                    <div>
                      <div className="text-[9px] font-black uppercase text-zinc-500">Email Address</div>
                      <div className="text-xs font-bold mt-1 max-w-full break-all uppercase">{customerInfo.email}</div>
                    </div>
                    <div>
                      <div className="text-[9px] font-black uppercase text-zinc-500">Phone Contact</div>
                      <div className="text-xs font-bold mt-1 uppercase">{customerInfo.phone || 'NOT SET'}</div>
                    </div>
                    <div>
                      <div className="text-[9px] font-black uppercase text-zinc-500">Shipping Address</div>
                      <div className="text-xs font-bold mt-1 leading-relaxed uppercase">{customerInfo.address || 'NOT SET'}</div>
                    </div>
                    <div>
                      <div className="text-[9px] font-black uppercase text-zinc-500">City / District</div>
                      <div className="text-xs font-bold mt-1 uppercase">{customerInfo.city || 'Dhaka'}</div>
                    </div>
                    <div>
                      <div className="text-[9px] font-black uppercase text-zinc-500">ZIP / Postal Code</div>
                      <div className="text-xs font-bold mt-1 uppercase">{customerInfo.zip || 'NOT SET'}</div>
                    </div>
                    {customerInfo.notes && (
                      <div>
                        <div className="text-[9px] font-black uppercase text-zinc-500">Other Details / Prefs</div>
                        <div className="text-xs font-bold mt-1 leading-relaxed uppercase">{customerInfo.notes}</div>
                      </div>
                    )}
                  </div>
                  
                  <div className={`pt-6 mt-6 border-t ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}>
                    <button 
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setNameValidationError('');
                        setIsEditing(true);
                      }}
                      className={`w-full min-h-[46px] bg-[#0055ff] text-white text-[10px] font-black uppercase tracking-[0.2em] py-3.5 transition-all cursor-pointer ${
                        isDarkMode ? 'hover:bg-white hover:text-black' : 'hover:bg-zinc-900 hover:text-white'
                      }`}
                    >
                      Edit_Identity_Details
                    </button>
                  </div>
                </>
              ) : (
                <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
                  {errorMsg && (
                    <div role="alert" className={`bg-rose-500/10 border border-rose-500/30 p-3 text-[10px] font-black uppercase tracking-wider text-center ${isDarkMode ? 'text-rose-400' : 'text-rose-700'}`}>
                      {errorMsg}
                    </div>
                  )}

                  <div className={`flex flex-col items-center justify-center space-y-4 mb-4 pb-4 border-b ${isDarkMode ? 'border-zinc-800/60' : 'border-zinc-200'}`}>
                    <div className="relative group">
                      {editProfileImage ? (
                        <img 
                          loading="lazy"
                          src={editProfileImage} 
                          alt="Profile Preview" 
                          className={`w-24 h-24 rounded-full object-cover border-2 transition-all duration-300 group-hover:border-[#0055ff] ${isDarkMode ? 'border-zinc-800' : 'border-zinc-300'}`}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className={`w-24 h-24 rounded-full border-2 flex items-center justify-center text-2xl font-bold uppercase transition-all duration-300 group-hover:border-[#0055ff] ${isDarkMode ? 'bg-zinc-900 border-zinc-800 text-zinc-400' : 'bg-zinc-200 border-zinc-300 text-zinc-700'}`}>
                          {editName ? editName.charAt(0) : 'U'}
                        </div>
                      )}
                    </div>

                    {uploadProgress !== null && (
                      <div className="w-full max-w-[200px] my-3 space-y-1.5 align-middle text-center mx-auto">
                        <div className="flex justify-between items-center text-[9px] font-black tracking-widest text-[#0055ff]">
                          <span>UPLOADING TO STORAGE</span>
                          <span>{uploadProgress}%</span>
                        </div>
                        <div className={`w-full h-1.5 border rounded-full overflow-hidden ${isDarkMode ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-200 border-zinc-300'}`}>
                          <div 
                            className="h-full bg-[#0055ff] transition-all duration-300 ease-out shadow-[0_0_8px_rgba(0,85,255,0.5)]"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Interaction Actions */}
                    <div className="flex flex-col gap-2 w-full text-center">
                      <div className="flex flex-wrap justify-center gap-2">
                        <label className={`cursor-pointer min-h-[44px] text-[10px] font-black uppercase tracking-widest transition-colors inline-flex items-center justify-center gap-1.5 border px-4 py-2 ${
                          isDarkMode
                            ? 'text-zinc-300 hover:text-white border-zinc-800 hover:border-zinc-600 bg-zinc-900/40'
                            : 'text-zinc-800 hover:text-black border-zinc-300 hover:border-zinc-900 bg-white'
                        }`}>
                          <span>{isUploadingImage ? 'Uploading...' : 'Upload Image'}</span>
                          <input 
                            type="file" 
                            accept="image/*" 
                            className="sr-only" 
                            onChange={handleProfileImageUpload}
                            disabled={isUploadingImage}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-profile-name" className={`block text-[10px] font-black uppercase tracking-wider ${isDarkMode ? 'text-zinc-400' : 'text-zinc-700'}`}>
                      Legal Entity Name <span className="text-rose-500">*</span>
                    </label>
                    <input 
                      id="edit-profile-name"
                      type="text"
                      aria-invalid={!!nameValidationError}
                      aria-describedby={nameValidationError ? 'edit-profile-name-error' : undefined}
                      className={`w-full min-h-[46px] border px-3 py-2.5 text-base sm:text-sm font-bold outline-none transition-all uppercase ${
                        nameValidationError
                          ? 'border-rose-500 focus:border-rose-500'
                          : isDarkMode
                          ? 'bg-zinc-900/60 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                          : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-[#0055ff]'
                      }`}
                      value={editName}
                      onChange={(e) => {
                        setEditName(e.target.value);
                        if (nameValidationError) setNameValidationError('');
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="FULL NAME"
                    />
                    {nameValidationError && (
                      <p id="edit-profile-name-error" role="alert" className={`text-[11px] font-medium ${isDarkMode ? 'text-rose-400' : 'text-rose-700'}`}>
                        {nameValidationError}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-profile-email" className={`block text-[10px] font-black uppercase tracking-wider ${isDarkMode ? 'text-zinc-400' : 'text-zinc-700'}`}>
                      Network Email (Gmail)
                    </label>
                    <input 
                      id="edit-profile-email"
                      type="email"
                      className={`w-full min-h-[46px] border px-3 py-2.5 text-base sm:text-sm font-bold outline-none transition-all uppercase opacity-65 cursor-not-allowed ${
                        isDarkMode
                          ? 'bg-zinc-900/40 border-zinc-800 text-zinc-300'
                          : 'bg-zinc-100 border-zinc-300 text-zinc-600'
                      }`}
                      value={editEmail}
                      disabled
                      placeholder="EMAIL@DOMAIN.COM"
                    />
                    <span className={`text-[9px] block lowercase ${isDarkMode ? 'text-zinc-500' : 'text-zinc-600'}`}>authenticated email is readonly</span>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-profile-phone" className={`block text-[10px] font-black uppercase tracking-wider ${isDarkMode ? 'text-zinc-400' : 'text-zinc-700'}`}>
                      Phone Contact
                    </label>
                    <input 
                      id="edit-profile-phone"
                      type="tel"
                      className={`w-full min-h-[46px] border px-3 py-2.5 text-base sm:text-sm font-bold outline-none transition-all uppercase ${
                        isDarkMode
                          ? 'bg-zinc-900/60 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                          : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-[#0055ff]'
                      }`}
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+8801XXXXXXXXX"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-profile-address" className={`block text-[10px] font-black uppercase tracking-wider ${isDarkMode ? 'text-zinc-400' : 'text-zinc-700'}`}>
                      Shipping Address
                    </label>
                    <textarea 
                      id="edit-profile-address"
                      rows={2}
                      className={`w-full border px-3 py-2.5 text-base sm:text-sm font-bold outline-none transition-all uppercase resize-none ${
                        isDarkMode
                          ? 'bg-zinc-900/60 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                          : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-[#0055ff]'
                      }`}
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      placeholder="STREET, SECTOR, AREA DETAILS"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <label htmlFor="edit-profile-city" className={`block text-[10px] font-black uppercase tracking-wider ${isDarkMode ? 'text-zinc-400' : 'text-zinc-700'}`}>
                        City / District
                      </label>
                      <input 
                        id="edit-profile-city"
                        type="text"
                        className={`w-full min-h-[46px] border px-3 py-2.5 text-base sm:text-sm font-bold outline-none transition-all uppercase ${
                          isDarkMode
                            ? 'bg-zinc-900/60 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                            : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-[#0055ff]'
                        }`}
                        value={editCity}
                        onChange={(e) => setEditCity(e.target.value)}
                        placeholder="DHAKA"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="edit-profile-zip" className={`block text-[10px] font-black uppercase tracking-wider ${isDarkMode ? 'text-zinc-400' : 'text-zinc-700'}`}>
                        ZIP / Postal
                      </label>
                      <input 
                        id="edit-profile-zip"
                        type="text"
                        className={`w-full min-h-[46px] border px-3 py-2.5 text-base sm:text-sm font-bold outline-none transition-all uppercase ${
                          isDarkMode
                            ? 'bg-zinc-900/60 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                            : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-[#0055ff]'
                        }`}
                        value={editZip}
                        onChange={(e) => setEditZip(e.target.value)}
                        placeholder="1200"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="edit-profile-notes" className={`block text-[10px] font-black uppercase tracking-wider ${isDarkMode ? 'text-zinc-400' : 'text-zinc-700'}`}>
                      Other Details / Notes
                    </label>
                    <textarea 
                      id="edit-profile-notes"
                      rows={2}
                      className={`w-full border px-3 py-2.5 text-base sm:text-sm font-bold outline-none transition-all uppercase resize-none ${
                        isDarkMode
                          ? 'bg-zinc-900/60 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]'
                          : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-[#0055ff]'
                      }`}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="STYLE PREFERENCES, SIZING OR INSTR."
                    />
                  </div>

                  <div className="pt-2 grid grid-cols-2 gap-2.5">
                    <button 
                      type="button"
                      onClick={() => {
                        setIsEditing(false);
                        setErrorMsg('');
                        setNameValidationError('');
                      }}
                      className={`w-full min-h-[46px] border py-3 text-[10px] font-black uppercase tracking-[0.1em] transition-colors cursor-pointer disabled:opacity-50 ${
                        isDarkMode
                          ? 'border-zinc-800 text-zinc-400 hover:bg-zinc-900 hover:text-white'
                          : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
                      }`}
                      disabled={isSaving || isUploadingImage}
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit"
                      className="w-full min-h-[46px] bg-emerald-600 hover:bg-emerald-700 text-white py-3 text-[10px] font-black uppercase tracking-[0.1em] transition-colors cursor-pointer disabled:opacity-50"
                      disabled={isSaving || isUploadingImage}
                    >
                      {isSaving ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Orders Hub */}
          <div className="lg:col-span-2 space-y-8">
            {/* Recent Orders Quick Re-Order Panel */}
            <section
              id="customer-recent-orders-panel"
              data-testid="customer-recent-orders-panel"
              className={`p-6 sm:p-8 border rounded-none transition-all ${
                isDarkMode
                  ? 'bg-gradient-to-b from-zinc-900/40 via-zinc-900/20 to-zinc-950/60 border-zinc-800/80 shadow-[0_4px_24px_rgba(0,0,0,0.3)]'
                  : 'bg-white border-zinc-200/90 shadow-[0_4px_24px_rgba(0,0,0,0.03)]'
              } space-y-6`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-zinc-800/60 pb-5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-[#0055ff]/10 text-[#4da6ff] rounded-sm">
                      <RotateCcw className="w-4 h-4" />
                    </div>
                    <h2 className={`text-base sm:text-lg font-black uppercase tracking-tight ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                      Recent Orders Hub
                    </h2>
                    {customerOrders.length > 0 && (
                      <span className="text-[11px] font-mono text-zinc-400 tabular-nums px-2 py-0.5 bg-zinc-800/40 border border-zinc-700/50">
                        {recentOrders.length} of {customerOrders.length}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 max-w-xl">
                    Inspect past purchases, track live delivery journeys, and reorder items instantly with real-time stock verification.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleRefreshOrders}
                    disabled={isSyncingOrders}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 border text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                      isDarkMode
                        ? 'border-zinc-700 text-zinc-200 hover:border-[#0055ff] hover:text-white bg-zinc-900'
                        : 'border-zinc-300 text-zinc-800 hover:bg-zinc-100 bg-white'
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingOrders ? 'animate-spin text-[#0055ff]' : ''}`} />
                    <span>{isSyncingOrders ? 'Syncing...' : 'Refresh Orders'}</span>
                  </button>
                  {customerOrders.length > 5 && (
                    <button
                      type="button"
                      onClick={() => {
                        document.getElementById('customer-order-history-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#0055ff]/50 text-[#4da6ff] hover:bg-[#0055ff] hover:text-white text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>View All Orders ({customerOrders.length})</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {recentOrders.length === 0 ? (
                <div className={`text-center py-12 px-6 border border-dashed ${isDarkMode ? 'border-zinc-800 bg-zinc-950/40' : 'border-zinc-300 bg-zinc-50'}`}>
                  <ShoppingBag className="w-8 h-8 text-zinc-500 mx-auto mb-3" />
                  <p className={`text-xs font-bold uppercase tracking-wider mb-1 ${isDarkMode ? 'text-zinc-200' : 'text-zinc-800'}`}>
                    No Recent Orders Placed
                  </p>
                  <p className="text-xs text-zinc-500 max-w-sm mx-auto mb-5 leading-relaxed">
                    Once you check out items from the catalog, your live order history and tracking tools will populate here.
                  </p>
                  <button
                    type="button"
                    onClick={onNavigateBack}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0055ff] hover:bg-blue-600 text-white text-[10px] font-black uppercase tracking-widest transition-colors whitespace-nowrap cursor-pointer shadow-md shadow-[#0055ff]/20"
                  >
                    <span>Browse Store Catalog</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {recentOrders.map((order) => {
                    const summary = getOrderAvailabilitySummary(order);
                    const hasLineItems = summary.totalItems > 0;
                    const canReorderAny = hasLineItems && summary.availableItems > 0 && Boolean(onReorderOrder);
                    const isRecentlyAdded = reorderedOrderId === order.id;

                    return (
                      <div
                        key={`recent-${order.id}`}
                        data-testid={`recent-order-card-${order.id}`}
                        className={`border transition-colors ${
                          isDarkMode
                            ? 'bg-black/40 border-zinc-800 hover:border-zinc-700'
                            : 'bg-white border-zinc-200 hover:border-zinc-300'
                        }`}
                      >
                        {/* Order Metadata Header */}
                        <div className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${isDarkMode ? 'border-zinc-800/80 bg-zinc-950/50' : 'border-zinc-200 bg-zinc-50/70'}`}>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <span className={`text-xs font-mono font-bold tracking-wider tabular-nums ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                              #{order.id}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 font-mono tabular-nums">
                              <Calendar className="w-3 h-3 text-zinc-500" />
                              {order.date}{order.time ? ` · ${order.time}` : ''}
                            </span>
                            <span
                              className={`text-[10px] font-black uppercase px-2 py-0.5 whitespace-nowrap ${
                                order.status === 'DELIVERED'
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                  : order.status === 'SHIPPED'
                                  ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                                  : order.status === 'CANCELLED'
                                  ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              }`}
                            >
                              {order.status}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 tabular-nums">
                            {hasLineItems && (
                              <span
                                className={`text-[10px] font-mono ${
                                  summary.availableItems === summary.totalItems
                                    ? 'text-emerald-400'
                                    : summary.availableItems > 0
                                    ? 'text-amber-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                {summary.availableItems}/{summary.totalItems} in stock
                              </span>
                            )}
                            <span className={`text-sm font-black tabular-nums ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                              ৳{order.total.toLocaleString()}
                            </span>
                          </div>
                        </div>

                        {/* Purchased Items Preview */}
                        <div className="p-4 space-y-2.5">
                          {hasLineItems ? (
                            <div className="space-y-2">
                              {summary.itemsMeta.slice(0, 3).map((meta, idx) => {
                                const { item, product, isAvailable, availableStock, currentPrice } = meta;
                                const itemKey = `${order.id}-${item.productId}-${idx}`;
                                const isItemAdded = reorderedItemKey === itemKey;
                                const thumb = product?.images?.[0];

                                return (
                                  <div
                                    key={itemKey}
                                    className={`flex items-center justify-between gap-3 p-2.5 border ${
                                      isDarkMode ? 'bg-zinc-950/60 border-zinc-800/80' : 'bg-zinc-50 border-zinc-200/80'
                                    }`}
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      {thumb ? (
                                        <img
                                          loading="lazy"
                                          src={thumb}
                                          alt={item.name}
                                          referrerPolicy="no-referrer"
                                          className="w-10 h-10 object-cover border border-zinc-800 shrink-0"
                                        />
                                      ) : (
                                        <div className="w-10 h-10 bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 text-zinc-600">
                                          <ShoppingBag className="w-4 h-4" />
                                        </div>
                                      )}
                                      <div className="min-w-0">
                                        <p className={`text-xs font-bold uppercase truncate ${isDarkMode ? 'text-zinc-100' : 'text-zinc-900'}`}>
                                          {product?.name || item.name}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono text-zinc-400 tabular-nums mt-0.5">
                                          <span>Qty: {item.quantity}</span>
                                          {item.variant?.size && <span>Size: {item.variant.size}</span>}
                                          {item.variant?.color && <span>Color: {item.variant.color}</span>}
                                          <span className={isDarkMode ? 'text-zinc-300' : 'text-zinc-700'}>
                                            ৳{currentPrice.toLocaleString()}
                                          </span>
                                          <span className={isAvailable ? 'text-emerald-400' : 'text-rose-400'}>
                                            {isAvailable ? `${availableStock} left` : product ? 'Out of stock' : 'Unavailable'}
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    {summary.totalItems > 1 && onReorderItem && (
                                      <button
                                        type="button"
                                        disabled={!isAvailable}
                                        onClick={() => handleSingleItemReorder(item, order.id, itemKey)}
                                        className={`px-2.5 py-1 text-[9px] font-black uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 ${
                                          isItemAdded
                                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                                            : isAvailable
                                            ? 'border-zinc-700 text-zinc-300 hover:border-[#0055ff] hover:text-white hover:bg-[#0055ff]'
                                            : 'border-zinc-800 text-zinc-600 cursor-not-allowed'
                                        }`}
                                      >
                                        {isItemAdded ? 'Added' : 'Buy Item'}
                                      </button>
                                    )}
                                  </div>
                                );
                              })}

                              {summary.totalItems > 3 && (
                                <p className="text-[10px] font-mono text-zinc-400 pl-1">
                                  + {summary.totalItems - 3} more item{summary.totalItems - 3 === 1 ? '' : 's'} in this order
                                </p>
                              )}
                            </div>
                          ) : (
                            <p className="text-[11px] font-mono text-zinc-500 py-1">
                              {order.items || 0} item{(order.items || 0) === 1 ? '' : 's'} recorded in summary (line-item details unavailable for one-click reorder).
                            </p>
                          )}

                          {/* Action Bar */}
                          <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {onOpenSmartPreview && (
                                <button
                                  type="button"
                                  onClick={() => onOpenSmartPreview(order)}
                                  className={`px-3 py-1.5 border text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap ${
                                    isDarkMode
                                      ? 'border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-600'
                                      : 'border-zinc-300 text-zinc-600 hover:text-zinc-900'
                                  }`}
                                >
                                  Inspect Order
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedOrderId(order.id);
                                  document.getElementById(`order-history-card-${order.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                }}
                                className={`px-3 py-1.5 border text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap ${
                                  isDarkMode
                                    ? 'border-zinc-800 text-zinc-400 hover:text-white hover:border-zinc-600'
                                    : 'border-zinc-300 text-zinc-600 hover:text-zinc-900'
                                }`}
                              >
                                Full Timeline
                              </button>
                              <button
                                type="button"
                                disabled={printingInvoiceOrderId === order.id}
                                onClick={() => handlePrintInvoice(order)}
                                data-testid={`recent-print-invoice-${order.id}`}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                                  isDarkMode
                                    ? 'border-zinc-800 text-zinc-300 hover:text-white hover:border-[#0055ff]'
                                    : 'border-zinc-300 text-zinc-700 hover:text-zinc-900 hover:border-zinc-900'
                                }`}
                                title="Generate simplified, printer-friendly PDF invoice"
                              >
                                <Printer className="w-3 h-3" />
                                <span>{printingInvoiceOrderId === order.id ? 'Generating...' : 'Print Invoice'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyTrackingLink(order)}
                                data-testid={`recent-copy-tracking-link-${order.id}`}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer ${
                                  copiedTrackingOrderId === order.id
                                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                                    : isDarkMode
                                    ? 'border-zinc-800 text-zinc-300 hover:text-white hover:border-[#0055ff]'
                                    : 'border-zinc-300 text-zinc-700 hover:text-zinc-900 hover:border-zinc-900'
                                }`}
                                title="Copy shareable order tracking link"
                              >
                                {copiedTrackingOrderId === order.id ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
                                <span>{copiedTrackingOrderId === order.id ? 'Link Copied' : 'Copy Tracking Link'}</span>
                              </button>
                            </div>

                            <button
                              type="button"
                              disabled={!canReorderAny}
                              onClick={() => handleOneClickReorder(order)}
                              data-testid={`reorder-button-${order.id}`}
                              className={`inline-flex items-center gap-2 px-4 py-2 text-[10px] font-black uppercase tracking-widest transition-colors whitespace-nowrap ${
                                isRecentlyAdded
                                  ? 'bg-emerald-500 text-black'
                                  : canReorderAny
                                  ? 'bg-[#0055ff] hover:bg-blue-600 text-white cursor-pointer'
                                  : 'bg-zinc-800/80 text-zinc-500 cursor-not-allowed'
                              }`}
                            >
                              {isRecentlyAdded ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Added to Cart</span>
                                </>
                              ) : (
                                <>
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>
                                    {!hasLineItems
                                      ? 'Unavailable'
                                      : summary.availableItems === 0
                                      ? 'Out of Stock'
                                      : summary.totalUnits > 1
                                      ? `Re-Order (${summary.totalUnits} Items)`
                                      : 'Re-Order'}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Historical Spending Trends & Analytics Dashboard Section */}
            <div 
              id="customer-spending-trends-dashboard"
              data-testid="customer-spending-trends-dashboard"
              className={`p-6 border ${isDarkMode ? 'bg-zinc-900/30 border-zinc-800' : 'bg-zinc-50 border-zinc-200'} space-y-6 relative overflow-hidden`}
            >
              {/* Header Title, Tier Badge and Timeframe Selectors */}
              <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4 ${isDarkMode ? 'border-zinc-800/80' : 'border-zinc-200'}`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Activity className="w-4 h-4 text-[#0055ff]" />
                    <h2 className={`text-xs font-black uppercase tracking-widest ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                      Historical Spending Trends Over Time
                    </h2>
                    <span className={`px-2 py-0.5 text-[8.5px] font-mono font-bold uppercase tracking-wider ${tierInfo.badge}`}>
                      {tierInfo.name}
                    </span>
                  </div>
                  <p className={`text-[10px] font-mono ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Visual historical audit of your cumulative lifestyle orders and purchasing momentum.
                  </p>
                </div>

                {/* Timeframe Buttons */}
                <div className={`flex flex-wrap items-center gap-1 p-1 border self-start md:self-auto ${isDarkMode ? 'bg-black/60 border-zinc-800' : 'bg-white border-zinc-300'}`}>
                  {(['3M', '6M', '1Y', 'ALL'] as const).map(tf => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setSpendingTimeframe(tf)}
                      aria-pressed={spendingTimeframe === tf}
                      className={`min-h-[38px] px-3 py-1 text-[9px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer ${
                        spendingTimeframe === tf
                          ? 'bg-[#0055ff] text-white shadow-[0_0_10px_rgba(0,85,255,0.4)]'
                          : isDarkMode
                          ? 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                          : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100'
                      }`}
                      data-testid={`timeframe-${tf}`}
                    >
                      {tf === 'ALL' ? 'All-Time' : tf}
                    </button>
                  ))}
                </div>
              </div>

              {/* Key Spending Metrics Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className={`p-4 border ${isDarkMode ? 'bg-black/50 border-zinc-800' : 'bg-white border-zinc-200'} space-y-1`}>
                  <div className="flex items-center justify-between text-zinc-500">
                    <span className="text-[8.5px] font-black uppercase tracking-wider">Total Spent</span>
                    <DollarSign className="w-3.5 h-3.5 text-[#0055ff]" />
                  </div>
                  <div className={`text-lg font-black tracking-tight tabular-nums ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>৳{totalSpent.toLocaleString()}</div>
                  <div className="text-[8px] text-zinc-500 font-mono">Lifetime expenditure</div>
                </div>

                <div className={`p-4 border ${isDarkMode ? 'bg-black/50 border-zinc-800' : 'bg-white border-zinc-200'} space-y-1`}>
                  <div className="flex items-center justify-between text-zinc-500">
                    <span className="text-[8.5px] font-black uppercase tracking-wider">Peak Month</span>
                    <Award className="w-3.5 h-3.5 text-amber-500" />
                  </div>
                  <div className={`text-lg font-black tracking-tight tabular-nums ${isDarkMode ? 'text-amber-400' : 'text-amber-600'}`}>
                    ৳{highestSpendingMonth.amount.toLocaleString()}
                  </div>
                  <div className={`text-[8px] font-mono truncate ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>{highestSpendingMonth.month || 'None recorded'}</div>
                </div>

                <div className={`p-4 border ${isDarkMode ? 'bg-black/50 border-zinc-800' : 'bg-white border-zinc-200'} space-y-1`}>
                  <div className="flex items-center justify-between text-zinc-500">
                    <span className="text-[8.5px] font-black uppercase tracking-wider">Avg Order Value</span>
                    <TrendingUp className="w-3.5 h-3.5 text-purple-500" />
                  </div>
                  <div className={`text-lg font-black tracking-tight tabular-nums ${isDarkMode ? 'text-purple-400' : 'text-purple-700'}`}>৳{averageOrderValue.toLocaleString()}</div>
                  <div className="text-[8px] text-zinc-500 font-mono">{activeOrderCount} total orders</div>
                </div>

                <div className={`p-4 border ${isDarkMode ? 'bg-black/50 border-zinc-800' : 'bg-white border-zinc-200'} space-y-1`}>
                  <div className="flex items-center justify-between text-zinc-500">
                    <span className="text-[8.5px] font-black uppercase tracking-wider">Growth Velocity</span>
                    <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                  </div>
                  <div className={`text-lg font-black tracking-tight tabular-nums ${
                    latestMonthGrowth === null ? 'text-zinc-500' :
                    latestMonthGrowth >= 0 ? (isDarkMode ? 'text-emerald-400' : 'text-emerald-700') : (isDarkMode ? 'text-rose-400' : 'text-rose-700')
                  }`}>
                    {latestMonthGrowth === null ? '0%' : (latestMonthGrowth > 0 ? `+${latestMonthGrowth}%` : `${latestMonthGrowth}%`)}
                  </div>
                  <div className="text-[8px] text-zinc-500 font-mono">Vs. previous period</div>
                </div>
              </div>

              {/* Main Spending Trends Visualization Component */}
              <div className={`p-4 sm:p-5 border ${isDarkMode ? 'bg-black/40 border-zinc-800' : 'bg-white border-zinc-200'} space-y-4`}>
                <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b ${isDarkMode ? 'border-zinc-800/60' : 'border-zinc-200'}`}>
                  <div>
                    <h3 className={`text-[10px] font-black uppercase tracking-widest flex items-center gap-2 ${isDarkMode ? 'text-zinc-300' : 'text-zinc-800'}`}>
                      <BarChart2 className="w-3.5 h-3.5 text-[#0055ff]" />
                      <span>Historical Expenditure Trajectory ({spendingTimeframe})</span>
                    </h3>
                    <span className="text-[8px] font-mono text-zinc-500">
                      Hover points for periodic spending, cumulative progression, and orders count.
                    </span>
                  </div>

                  {/* Chart Style Switcher */}
                  <div className={`flex flex-wrap items-center gap-1 p-0.5 border ${isDarkMode ? 'bg-zinc-950 border-zinc-800' : 'bg-zinc-50 border-zinc-300'}`}>
                    <button
                      type="button"
                      onClick={() => setSpendingChartType('cumulative')}
                      aria-pressed={spendingChartType === 'cumulative'}
                      className={`min-h-[36px] px-2.5 py-1 text-[8.5px] font-mono font-bold uppercase transition-all cursor-pointer ${
                        spendingChartType === 'cumulative'
                          ? 'bg-[#0055ff] text-white'
                          : isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                      data-testid="chart-type-cumulative"
                    >
                      Cumulative Area
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpendingChartType('monthly')}
                      aria-pressed={spendingChartType === 'monthly'}
                      className={`min-h-[36px] px-2.5 py-1 text-[8.5px] font-mono font-bold uppercase transition-all cursor-pointer ${
                        spendingChartType === 'monthly'
                          ? 'bg-[#0055ff] text-white'
                          : isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                      data-testid="chart-type-monthly"
                    >
                      Monthly Bars
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpendingChartType('dual')}
                      aria-pressed={spendingChartType === 'dual'}
                      className={`min-h-[36px] px-2.5 py-1 text-[8.5px] font-mono font-bold uppercase transition-all cursor-pointer ${
                        spendingChartType === 'dual'
                          ? 'bg-[#0055ff] text-white'
                          : isDarkMode ? 'text-zinc-400 hover:text-white' : 'text-zinc-600 hover:text-zinc-900'
                      }`}
                      data-testid="chart-type-dual"
                    >
                      Dual Velocity
                    </button>
                  </div>
                </div>

                {/* Recharts Visualization Container */}
                <div className="h-72 w-full pt-2">
                  <ResponsiveContainer width="100%" height="100%" minHeight={280} debounce={1}>
                    {spendingChartType === 'cumulative' ? (
                      <AreaChart data={chartData} margin={{ top: 15, right: 15, left: -10, bottom: 0 }}>
                        <defs>
                          <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0055ff" stopOpacity={0.45} />
                            <stop offset="95%" stopColor="#0055ff" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#1f1f23' : '#e4e4e7'} vertical={false} />
                        <XAxis 
                          dataKey="month" 
                          stroke={isDarkMode ? '#71717a' : '#71717a'} 
                          fontSize={9} 
                          tickLine={false} 
                          axisLine={{ stroke: isDarkMode ? '#27272a' : '#e4e4e7' }} 
                        />
                        <YAxis 
                          stroke={isDarkMode ? '#71717a' : '#71717a'} 
                          fontSize={9} 
                          tickLine={false} 
                          axisLine={false} 
                          tickFormatter={(val) => `৳${val >= 1000 ? Math.round(val / 1000) + 'k' : val}`}
                        />
                        <Tooltip content={<CustomSpendingTooltip isDarkMode={isDarkMode} />} />
                        {averageMonthlySpending > 0 && (
                          <ReferenceLine 
                            y={averageMonthlySpending} 
                            stroke="#10b981" 
                            strokeDasharray="3 3" 
                            label={{ 
                              value: `Avg ৳${averageMonthlySpending.toLocaleString()}`, 
                              fill: '#10b981', 
                              fontSize: 8.5, 
                              position: 'insideTopRight' 
                            }} 
                          />
                        )}
                        <Area 
                          type="monotone" 
                          dataKey="cumulative" 
                          name="Cumulative Spending" 
                          stroke="#0055ff" 
                          strokeWidth={2.5} 
                          fillOpacity={1} 
                          fill="url(#spendGrad)" 
                          activeDot={{ r: 6, fill: '#0055ff', stroke: '#ffffff', strokeWidth: 2 }} 
                        />
                      </AreaChart>
                    ) : spendingChartType === 'monthly' ? (
                      <BarChart data={chartData} margin={{ top: 15, right: 15, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#1f1f23' : '#e4e4e7'} vertical={false} />
                        <XAxis 
                          dataKey="month" 
                          stroke={isDarkMode ? '#71717a' : '#71717a'} 
                          fontSize={9} 
                          tickLine={false} 
                          axisLine={{ stroke: isDarkMode ? '#27272a' : '#e4e4e7' }} 
                        />
                        <YAxis 
                          stroke={isDarkMode ? '#71717a' : '#71717a'} 
                          fontSize={9} 
                          tickLine={false} 
                          axisLine={false} 
                          tickFormatter={(val) => `৳${val >= 1000 ? Math.round(val / 1000) + 'k' : val}`}
                        />
                        <Tooltip content={<CustomSpendingTooltip isDarkMode={isDarkMode} />} />
                        <Bar dataKey="spending" name="Monthly Spending" fill="#0055ff" radius={[2, 2, 0, 0]} maxBarSize={32} />
                      </BarChart>
                    ) : (
                      <ComposedChart data={chartData} margin={{ top: 15, right: 15, left: -10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#1f1f23' : '#e4e4e7'} vertical={false} />
                        <XAxis 
                          dataKey="month" 
                          stroke={isDarkMode ? '#71717a' : '#71717a'} 
                          fontSize={9} 
                          tickLine={false} 
                          axisLine={{ stroke: isDarkMode ? '#27272a' : '#e4e4e7' }} 
                        />
                        <YAxis 
                          yAxisId="left" 
                          stroke={isDarkMode ? '#71717a' : '#71717a'} 
                          fontSize={9} 
                          tickLine={false} 
                          axisLine={false} 
                          tickFormatter={(val) => `৳${val >= 1000 ? Math.round(val / 1000) + 'k' : val}`} 
                        />
                        <YAxis 
                          yAxisId="right" 
                          orientation="right" 
                          stroke="#10b981" 
                          fontSize={9} 
                          tickLine={false} 
                          axisLine={false} 
                          tickFormatter={(val) => `৳${val >= 1000 ? Math.round(val / 1000) + 'k' : val}`} 
                        />
                        <Tooltip content={<CustomSpendingTooltip isDarkMode={isDarkMode} />} />
                        <Legend wrapperStyle={{ fontSize: '9px', paddingTop: '8px' }} />
                        <Bar yAxisId="left" dataKey="spending" name="Periodic Spending" fill="#0055ff" radius={[2, 2, 0, 0]} maxBarSize={28} />
                        <Line yAxisId="right" type="monotone" dataKey="cumulative" name="Cumulative Growth" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                      </ComposedChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Order Frequency Secondary Analytical Companion Card */}
              <div className={`p-4 border ${isDarkMode ? 'bg-black/30 border-zinc-800' : 'bg-white border-zinc-200'}`}>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-[10px] font-black uppercase text-zinc-400 tracking-widest flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Monthly Order Frequency Distribution</span>
                  </h4>
                  <span className="text-[8.5px] font-mono text-zinc-500">Orders placed per period</span>
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%" minHeight={160} debounce={1}>
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#1f1f23' : '#e4e4e7'} vertical={false} />
                      <XAxis 
                        dataKey="month" 
                        stroke={isDarkMode ? '#71717a' : '#71717a'} 
                        fontSize={9} 
                        tickLine={false} 
                        axisLine={false} 
                      />
                      <YAxis 
                        stroke={isDarkMode ? '#71717a' : '#71717a'} 
                        fontSize={9} 
                        tickLine={false} 
                        axisLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: isDarkMode ? '#09090b' : '#ffffff', 
                          borderColor: isDarkMode ? '#27272a' : '#e4e4e7',
                          color: isDarkMode ? '#ffffff' : '#000000',
                          fontSize: '11px',
                          fontFamily: 'monospace'
                        }}
                        formatter={(value: any) => [`${value} Orders`, 'Order Count']}
                        labelStyle={{ fontWeight: 'bold' }}
                      />
                      <Bar dataKey="count" fill="#10b981" radius={[1, 1, 0, 0]} maxBarSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Year-over-Year Purchase Trends Section */}
            <PurchaseTrendsSection orders={customerOrders} isDarkMode={isDarkMode} />

            {/* Price Drop Alerts Subscriptions Section */}
            <div
              id="customer-price-alerts-section"
              className={`p-5 sm:p-6 border ${isDarkMode ? 'bg-zinc-900/30 border-zinc-800' : 'bg-zinc-50 border-zinc-200'} space-y-4`}
            >
              <div className={`flex items-center justify-between border-b pb-3 ${isDarkMode ? 'border-zinc-800/80' : 'border-zinc-200'}`}>
                <div className="flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-[#0055ff]" />
                  <h2 className="text-sm font-black uppercase tracking-widest">
                    Price_Drop_Alerts
                  </h2>
                </div>
                <span className={`text-[10px] font-mono ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  {priceAlerts.filter(a => a.status === 'ACTIVE').length} active
                </span>
              </div>

              {priceAlerts.length === 0 ? (
                <div className={`text-center py-8 px-4 border border-dashed ${isDarkMode ? 'border-zinc-800' : 'border-zinc-300 bg-white'}`}>
                  <Bell className="w-5 h-5 text-zinc-500 mx-auto mb-2" />
                  <p className={`text-xs ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    No price drop alerts configured yet. Click "Notify Me" next to any product price to watch for drops.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {priceAlerts.map((alert) => {
                    const liveProduct = products.find(p => p.id === alert.productId);
                    const livePrice = liveProduct ? liveProduct.price : alert.currentPrice;
                    const isTriggered = alert.status === 'TRIGGERED';
                    return (
                      <div
                        key={alert.id}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 border ${
                          isDarkMode ? 'bg-black/30 border-zinc-800' : 'bg-white border-zinc-200'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {(liveProduct?.images?.[0] || alert.productImage) && (
                            <img
                              loading="lazy"
                              src={liveProduct?.images?.[0] || alert.productImage}
                              alt={alert.productName}
                              referrerPolicy="no-referrer"
                              className={`w-12 h-12 object-cover border shrink-0 ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}
                            />
                          )}
                          <div className="min-w-0">
                            <p className={`text-xs font-bold uppercase truncate ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                              {liveProduct?.name || alert.productName}
                            </p>
                            <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono mt-1 tabular-nums ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                              <span>Current: <strong className={isDarkMode ? 'text-white' : 'text-zinc-900'}>৳{livePrice.toLocaleString()}</strong></span>
                              <span>Target: <strong className={isDarkMode ? 'text-[#4da6ff]' : 'text-[#0055ff]'}>≤ ৳{alert.targetPrice.toLocaleString()}</strong></span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <span
                            className={`text-[10px] font-black uppercase px-2.5 py-1 whitespace-nowrap ${
                              isTriggered
                                ? (isDarkMode ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-200')
                                : (isDarkMode ? 'bg-[#0055ff]/15 text-[#4da6ff] border border-[#0055ff]/30' : 'bg-blue-50 text-[#0055ff] border border-blue-200')
                            }`}
                          >
                            {isTriggered ? 'Email Sent' : 'Watching'}
                          </span>
                          <button
                            type="button"
                            disabled={removingAlertId === alert.id}
                            onClick={() => handleRemovePriceAlert(alert.id)}
                            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 border border-rose-500/40 hover:bg-rose-600 hover:text-white text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer ${
                              isDarkMode ? 'text-rose-400' : 'text-rose-700 bg-rose-50/60'
                            }`}
                            title="Remove price drop alert"
                          >
                            <Trash2 size={12} />
                            <span>{removingAlertId === alert.id ? 'Removing...' : 'Remove'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Size Restock Alerts Subscriptions Section */}
            <div
              id="customer-restock-alerts-section"
              className={`p-5 sm:p-6 border ${isDarkMode ? 'bg-zinc-900/30 border-zinc-800' : 'bg-zinc-50 border-zinc-200'} space-y-4`}
            >
              <div className={`flex items-center justify-between border-b pb-3 ${isDarkMode ? 'border-zinc-800/80' : 'border-zinc-200'}`}>
                <div className="flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-[#0055ff]" />
                  <h2 className="text-sm font-black uppercase tracking-widest">
                    Size_Restock_Alerts
                  </h2>
                </div>
                <span className={`text-[10px] font-mono ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  {restockAlerts.filter(a => a.status === 'ACTIVE').length} active
                </span>
              </div>

              {restockAlerts.length === 0 ? (
                <div className={`text-center py-8 px-4 border border-dashed ${isDarkMode ? 'border-zinc-800' : 'border-zinc-300 bg-white'}`}>
                  <Bell className="w-5 h-5 text-zinc-500 mx-auto mb-2" />
                  <p className={`text-xs ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    No size restock alerts configured yet. Click "Notify Me When Back in Stock" on any sold-out size.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {restockAlerts.map((alert) => {
                    const liveProduct = products.find(p => p.id === alert.productId);
                    const isNotified = alert.status === 'NOTIFIED';
                    const liveSizeStock = liveProduct
                      ? restockAlertService.getSizeStock(liveProduct, alert.size, alert.color)
                      : 0;
                    return (
                      <div
                        key={alert.id}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 border ${
                          isDarkMode ? 'bg-black/30 border-zinc-800' : 'bg-white border-zinc-200'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {(liveProduct?.images?.[0] || alert.productImage) && (
                            <img
                              loading="lazy"
                              src={liveProduct?.images?.[0] || alert.productImage}
                              alt={alert.productName}
                              referrerPolicy="no-referrer"
                              className={`w-12 h-12 object-cover border shrink-0 ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}
                            />
                          )}
                          <div className="min-w-0">
                            <p className={`text-xs font-bold uppercase truncate ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>
                              {liveProduct?.name || alert.productName}
                            </p>
                            <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono mt-1 tabular-nums ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                              <span>
                                Size: <strong className={isDarkMode ? 'text-[#4da6ff]' : 'text-[#0055ff]'}>{alert.size}</strong>
                              </span>
                              {alert.color && (
                                <span>
                                  Color: <strong className={isDarkMode ? 'text-white' : 'text-zinc-900'}>{alert.color}</strong>
                                </span>
                              )}
                              <span>
                                Availability:{' '}
                                <strong className={liveSizeStock > 0 ? (isDarkMode ? 'text-emerald-400' : 'text-emerald-700') : (isDarkMode ? 'text-rose-400' : 'text-rose-700')}>
                                  {liveSizeStock > 0 ? `${liveSizeStock} in stock` : 'Sold out'}
                                </strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                          <span
                            className={`text-[10px] font-black uppercase px-2.5 py-1 whitespace-nowrap ${
                              isNotified
                                ? (isDarkMode ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border border-emerald-200')
                                : (isDarkMode ? 'bg-[#0055ff]/15 text-[#4da6ff] border border-[#0055ff]/30' : 'bg-blue-50 text-[#0055ff] border border-blue-200')
                            }`}
                          >
                            {isNotified ? 'Restocked · Email Sent' : 'Watching'}
                          </span>
                          <button
                            type="button"
                            disabled={removingRestockAlertId === alert.id}
                            onClick={() => handleRemoveRestockAlert(alert.id)}
                            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 border border-rose-500/40 hover:bg-rose-600 hover:text-white text-[10px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer ${
                              isDarkMode ? 'text-rose-400' : 'text-rose-700 bg-rose-50/60'
                            }`}
                            title="Remove size restock alert"
                          >
                            <Trash2 size={12} />
                            <span>{removingRestockAlertId === alert.id ? 'Removing...' : 'Remove'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <h2
              id="customer-order-history-section"
              className={`text-sm font-black uppercase tracking-widest border-b pb-4 ${isDarkMode ? 'border-zinc-800 text-white' : 'border-zinc-200 text-zinc-900'}`}
            >
              Order_History
            </h2>
            
            {customerOrders.length === 0 ? (
              <div className={`text-center py-20 border border-dashed ${isDarkMode ? 'border-zinc-800' : 'border-zinc-300 bg-zinc-50'}`}>
                <p className="text-[10px] font-black uppercase opacity-60">No_Orders_Found</p>
              </div>
            ) : (
              <div className="space-y-6">
                {customerOrders.map(order => (
                  <div key={order.id} id={`order-history-card-${order.id}`} className={`border ${isDarkMode ? 'bg-zinc-900/10 border-zinc-800' : 'bg-white border-zinc-200'}`}>
                    <div 
                      onClick={() => toggleOrderExpand(order.id)}
                      className={`p-4 border-b flex flex-wrap items-center justify-between gap-4 cursor-pointer transition-colors ${isDarkMode ? 'border-zinc-800 bg-zinc-900/30 hover:bg-zinc-900/50' : 'border-zinc-200 bg-zinc-50 hover:bg-zinc-100'}`}
                    >
                      <div>
                        <div className="text-[10px] font-black uppercase text-zinc-500 mb-1">Order_ID</div>
                        <div className="text-sm font-bold tracking-widest">{order.id}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-black uppercase text-zinc-500 mb-1">Date</div>
                        <div className="text-sm font-bold">{order.date}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-black uppercase text-zinc-500 mb-1">Total</div>
                        <div className="text-sm font-bold">৳{order.total.toLocaleString()}</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-black uppercase text-zinc-500 mb-1">Status</div>
                        <div className={`text-[10px] font-black uppercase px-2 py-1 inline-block ${
                          order.status === 'DELIVERED' ? 'bg-emerald-500/10 text-emerald-500' :
                          order.status === 'SHIPPED' ? 'bg-blue-500/10 text-blue-500' :
                          order.status === 'CANCELLED' ? 'bg-rose-500/10 text-rose-500' :
                          'bg-amber-500/10 text-amber-500'
                        }`}>
                          {order.status}
                        </div>
                      </div>
                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyTrackingLink(order);
                          }}
                          data-testid={`history-header-copy-tracking-link-${order.id}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-[10px] font-black uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer ${
                            copiedTrackingOrderId === order.id
                              ? 'border-emerald-500 bg-emerald-500 text-black'
                              : isDarkMode
                              ? 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:border-[#0055ff] hover:text-white'
                              : 'border-zinc-300 bg-white text-zinc-800 hover:border-zinc-900 hover:bg-zinc-900 hover:text-white'
                          }`}
                          title="Copy shareable order tracking link"
                        >
                          {copiedTrackingOrderId === order.id ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                          <span>{copiedTrackingOrderId === order.id ? 'Link Copied' : 'Copy Tracking Link'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={printingInvoiceOrderId === order.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            handlePrintInvoice(order);
                          }}
                          data-testid={`history-header-print-invoice-${order.id}`}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-[10px] font-black uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                            isDarkMode
                              ? 'border-zinc-700 bg-zinc-950 text-zinc-200 hover:border-[#0055ff] hover:text-white'
                              : 'border-zinc-300 bg-white text-zinc-800 hover:border-zinc-900 hover:bg-zinc-900 hover:text-white'
                          }`}
                          title="Generate simplified, printer-friendly PDF invoice"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>{printingInvoiceOrderId === order.id ? 'Generating...' : 'Print Invoice'}</span>
                        </button>
                        <div className="flex items-center justify-center w-8 h-8 rounded-full bg-zinc-800/50 text-zinc-400">
                          <svg className={`w-4 h-4 transform transition-transform ${expandedOrderId === order.id ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </div>
                      </div>
                    </div>
                    
                    {expandedOrderId === order.id && (
                      <div className="p-4 space-y-4 animate-in slide-in-from-top-2 duration-300">
                        <OrderTimeline status={order.status} isDarkMode={isDarkMode} orderId={order.id} />
                        
                        <div className="py-2">
                          {order.orderItems.map((item, idx) => {
                            const product = products.find(p => p.id === item.productId);
                            const normStatus = (order.status || 'PENDING').toUpperCase();
                            const isDelivered = normStatus === 'DELIVERED';
                            const isShipped = normStatus === 'SHIPPED';
                            const isCancelled = normStatus === 'CANCELLED';
                            const progressPercent = isDelivered ? 100 : isShipped ? 66 : isCancelled ? 0 : 33;
                            const progressColor = isDelivered
                              ? 'bg-emerald-500'
                              : isShipped
                              ? 'bg-[#0055ff]'
                              : isCancelled
                              ? 'bg-rose-500'
                              : 'bg-amber-500';
                            const steps = [
                              { key: 'PENDING', label: 'Pending' },
                              { key: 'SHIPPED', label: 'Shipped' },
                              { key: 'DELIVERED', label: 'Delivered' }
                            ];
                            const currentStepIdx = isDelivered ? 2 : isShipped ? 1 : isCancelled ? -1 : 0;

                            return (
                              <div key={idx} className={`flex flex-col gap-2 mb-4 p-3 border last:mb-0 ${isDarkMode ? 'border-zinc-800/60 bg-black/20' : 'border-zinc-200 bg-zinc-50/70'}`}>
                                <div className="flex justify-between items-center text-xs">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold">{item.quantity}x</span>
                                    <span className="font-black uppercase tracking-tight">{item.name} {item.variant && <span className="text-[10px] opacity-60 font-medium">({item.variant.size} / {item.variant.color})</span>}</span>
                                  </div>
                                  <div className="font-bold opacity-80 font-mono">
                                    ৳{(item.price * item.quantity).toLocaleString()}
                                  </div>
                                </div>

                                {/* Item Status Journey Progress Bar */}
                                <div className="mt-1 space-y-1 w-full">
                                  <div className={`flex items-center justify-between text-[8.5px] font-bold uppercase tracking-wider ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                                    <span className="flex items-center gap-1">
                                      <span>Item Status:</span>
                                      <span className={isDelivered ? (isDarkMode ? 'text-emerald-400' : 'text-emerald-700') : isShipped ? 'text-[#0055ff]' : isCancelled ? (isDarkMode ? 'text-rose-400' : 'text-rose-700') : (isDarkMode ? 'text-amber-400' : 'text-amber-700')}>
                                        {normStatus}
                                      </span>
                                    </span>
                                    <span className="font-mono">{progressPercent}%</span>
                                  </div>

                                  <div className={`relative w-full h-1.5 rounded-full overflow-hidden ${isDarkMode ? 'bg-zinc-800/80' : 'bg-zinc-200'}`}>
                                    <div
                                      className={`absolute top-0 left-0 h-full transition-all duration-500 rounded-full ${progressColor}`}
                                      style={{ width: `${progressPercent}%` }}
                                    />
                                  </div>

                                  <div className="flex justify-between items-center text-[8px] font-medium text-zinc-500 pt-0.5">
                                    {steps.map((step, sIdx) => {
                                      const reached = currentStepIdx >= sIdx;
                                      return (
                                        <span
                                          key={step.key}
                                          className={`flex items-center gap-1 uppercase tracking-tighter ${
                                            reached ? (isDarkMode ? 'text-zinc-200 font-bold' : 'text-zinc-950 font-bold') : 'opacity-40'
                                          }`}
                                        >
                                          <span className={`w-1.5 h-1.5 rounded-full ${reached ? progressColor : (isDarkMode ? 'bg-zinc-700' : 'bg-zinc-300')}`} />
                                          {step.label}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>

                                {product?.description && (
                                  <p className={`text-[10px] italic leading-relaxed border-l pl-3 ml-1 mt-1 ${isDarkMode ? 'text-zinc-400 border-zinc-800' : 'text-zinc-600 border-zinc-300'}`}>
                                    {product.description.length > 120 ? product.description.substring(0, 120) + '...' : product.description}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        
                        {/* Order Notes */}
                        <div className={`mt-2 pt-4 border-t ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}>
                          <div className="flex items-center justify-between mb-2">
                            <label htmlFor={`order-notes-${order.id}`} className={`text-[10px] font-black uppercase tracking-widest ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>
                              Order Notes
                            </label>
                            {editingNotesOrderId !== order.id && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingNotesOrderId(order.id);
                                  setEditingNotesText(order.notes || '');
                                }}
                                className={`min-h-[40px] px-2 text-[10px] font-bold uppercase tracking-widest text-[#0055ff] transition-colors cursor-pointer ${isDarkMode ? 'hover:text-white' : 'hover:text-zinc-900'}`}
                              >
                                {order.notes ? 'Edit Notes' : '+ Add Notes'}
                              </button>
                            )}
                          </div>
                          
                          {editingNotesOrderId === order.id ? (
                            <div className="space-y-2.5">
                              <textarea
                                id={`order-notes-${order.id}`}
                                value={editingNotesText}
                                onChange={(e) => setEditingNotesText(e.target.value)}
                                placeholder="Special delivery instructions..."
                                className={`w-full p-3 text-base sm:text-sm border resize-none h-24 outline-none transition-colors ${
                                  isDarkMode 
                                    ? 'bg-zinc-950 border-zinc-800 text-white placeholder-zinc-500 focus:border-[#0055ff]' 
                                    : 'bg-white border-zinc-300 text-zinc-900 placeholder-zinc-400 focus:border-[#0055ff]'
                                }`}
                                onClick={(e) => e.stopPropagation()}
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingNotesOrderId(null);
                                  }}
                                  className={`min-h-[44px] text-[10px] uppercase tracking-widest font-black px-4 py-2 border transition-colors cursor-pointer ${
                                    isDarkMode
                                      ? 'border-zinc-700 text-zinc-300 hover:text-white hover:bg-zinc-900'
                                      : 'border-zinc-300 text-zinc-700 bg-white hover:bg-zinc-100 hover:text-zinc-900'
                                  }`}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSaveNotes(order.id);
                                  }}
                                  disabled={savingNotesOrderId === order.id}
                                  className="min-h-[44px] text-[10px] uppercase tracking-widest font-black px-4 py-2 bg-[#0055ff] text-white hover:bg-blue-600 transition-colors disabled:opacity-50 cursor-pointer"
                                >
                                  {savingNotesOrderId === order.id ? 'Saving...' : 'Save Notes'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            order.notes && (
                              <p className={`text-xs italic ${isDarkMode ? 'text-zinc-400' : 'text-zinc-600'}`}>"{order.notes}"</p>
                            )
                          )}
                        </div>

                        {/* Subtotal Breakdown */}
                        <div className={`mt-2 pt-4 border-t ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'} space-y-2 text-xs`}>
                          <div className="flex justify-between items-center">
                            <span className="text-zinc-500 uppercase font-black text-[10px] tracking-widest">Subtotal</span>
                            <span className={`font-bold ${isDarkMode ? 'text-zinc-400' : 'text-zinc-700'}`}>৳{order.orderItems.reduce((acc, item) => acc + (item.price * item.quantity), 0).toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-zinc-500 uppercase font-black text-[10px] tracking-widest">Shipping</span>
                            <span className={`font-bold ${isDarkMode ? 'text-zinc-400' : 'text-zinc-700'}`}>৳60</span>
                          </div>
                          <div className={`flex justify-between items-center pt-2 mt-2 border-t ${isDarkMode ? 'border-zinc-800/50' : 'border-zinc-200'}`}>
                            <span className={`uppercase font-black text-[10px] tracking-widest ${isDarkMode ? 'text-zinc-300' : 'text-zinc-900'}`}>Total</span>
                            <span className="font-bold text-sm text-[#0055ff]">৳{order.total.toLocaleString()}</span>
                          </div>
                        </div>

                        {/* Addresses */}
                        {order.shippingAddress && (
                          <div className={`mt-4 pt-4 border-t ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'} grid grid-cols-1 md:grid-cols-2 gap-4`}>
                            <div>
                              <div className="text-[10px] font-black uppercase text-zinc-500 mb-2 tracking-widest">Shipping_Address</div>
                              <div className={`text-xs ${isDarkMode ? 'text-zinc-300' : 'text-zinc-700'}`}>{order.shippingAddress}</div>
                            </div>
                            {order.billingAddress && (
                              <div>
                                <div className="text-[10px] font-black uppercase text-zinc-500 mb-2 tracking-widest">Billing_Address</div>
                                <div className={`text-xs ${isDarkMode ? 'text-zinc-300' : 'text-zinc-700'}`}>{order.billingAddress}</div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Tracking Information Section */}
                        {(order.trackingNumber || order.trackingProvider) && (
                          <div className={`mt-4 pt-4 border-t ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}>
                            <div className="text-[10px] font-black uppercase text-[#0055ff] mb-2 tracking-widest">
                              Tracking_Information
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              {order.trackingProvider && (
                                <div>
                                  <div className="text-[9px] font-black uppercase text-zinc-500">Provider</div>
                                  <div className="text-xs font-bold">{order.trackingProvider}</div>
                                </div>
                              )}
                              {order.trackingNumber && (
                                <div>
                                  <div className="text-[9px] font-black uppercase text-zinc-500">Tracking_Number</div>
                                  <div className="text-xs font-bold tracking-widest">{order.trackingNumber}</div>
                                </div>
                              )}
                            </div>
                            {order.trackingUrl && (
                              <div className="mt-3">
                                <a 
                                  href={order.trackingUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-[#0055ff] hover:text-white bg-[#0055ff]/10 hover:bg-[#0055ff] px-4 py-2 transition-colors border border-[#0055ff]/30"
                                >
                                  Track_Shipment
                                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                  </svg>
                                </a>
                              </div>
                            )}
                          </div>
                        )}

                        {/* QR Code and Actions */}
                        <div className={`mt-4 pt-4 border-t ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'} flex flex-col sm:flex-row items-center justify-between gap-4`}>
                          <div className="flex items-center gap-4">
                            <div className="p-2 bg-white rounded-lg shadow-sm border border-zinc-200/50 flex-shrink-0">
                              <QRCodeSVG 
                                value={buildOrderTrackingUrl(order.id)}
                                size={80}
                                level="M"
                                includeMargin={false}
                              />
                            </div>
                            <div className="flex flex-col">
                              <span className="text-[10px] font-black uppercase text-zinc-500 tracking-widest mb-1">Scan_To_Track</span>
                              <span className="text-xs text-zinc-400 max-w-[200px] leading-tight">Scan this QR code from any device to quickly check the real-time status of this order.</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap justify-end gap-2.5 w-full sm:w-auto">
                            {onReorderOrder && (order.orderItems?.length || 0) > 0 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOneClickReorder(order);
                                }}
                                className={`min-h-[44px] text-[10px] flex items-center gap-2 font-black uppercase tracking-widest px-4 py-2 transition-colors whitespace-nowrap cursor-pointer ${
                                  reorderedOrderId === order.id
                                    ? 'bg-emerald-500 text-black border border-emerald-500'
                                    : isDarkMode
                                    ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500 hover:text-black'
                                    : 'bg-emerald-50 border border-emerald-300 text-emerald-700 hover:bg-emerald-600 hover:text-white'
                                }`}
                              >
                                {reorderedOrderId === order.id ? <Check className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                                <span>{reorderedOrderId === order.id ? 'Added to Cart' : 'Re-Order'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCopyTrackingLink(order);
                              }}
                              data-testid={`history-copy-tracking-link-${order.id}`}
                              className={`min-h-[44px] text-[10px] flex items-center gap-2 font-black uppercase tracking-widest px-4 py-2 border transition-colors cursor-pointer ${
                                copiedTrackingOrderId === order.id
                                  ? 'border-emerald-500 bg-emerald-500 text-black'
                                  : isDarkMode
                                  ? 'border-zinc-700 text-zinc-300 hover:border-[#0055ff] hover:text-white'
                                  : 'border-zinc-300 bg-white text-zinc-800 hover:border-zinc-900 hover:text-black'
                              }`}
                              title="Copy shareable order tracking link"
                            >
                              {copiedTrackingOrderId === order.id ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                              <span>{copiedTrackingOrderId === order.id ? 'Link Copied' : 'Copy Tracking Link'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleShareOrder(order);
                              }}
                              className={`min-h-[44px] text-[10px] flex items-center gap-2 font-black uppercase tracking-widest px-4 py-2 border border-blue-500/30 bg-blue-500/10 hover:bg-blue-600 hover:text-white transition-colors cursor-pointer ${
                                isDarkMode ? 'text-blue-400' : 'text-blue-700'
                              }`}
                            >
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-5.368m0 5.368l5.662 3.775m-5.662-3.775L13.34 8.66m5.662 3.775a3 3 0 11-5.662-3.775m5.662 3.775a3 3 0 11-5.662 3.775" />
                              </svg>
                              Share
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onOpenSmartPreview) {
                                  onOpenSmartPreview(order);
                                }
                              }}
                              className="min-h-[44px] text-[10px] flex items-center gap-2 font-black uppercase tracking-widest px-4 py-2 bg-[#0055ff] border border-[#0055ff] text-white hover:bg-blue-600 transition-colors cursor-pointer"
                            >
                              👁️ Smart Preview
                            </button>
                            <button
                              type="button"
                              disabled={printingInvoiceOrderId === order.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePrintInvoice(order);
                              }}
                              data-testid={`history-print-invoice-${order.id}`}
                              className={`min-h-[44px] text-[10px] flex items-center gap-2 font-black uppercase tracking-widest px-4 py-2 border transition-colors cursor-pointer disabled:opacity-50 ${
                                isDarkMode
                                  ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500 hover:text-black'
                                  : 'border-zinc-900 text-zinc-900 bg-white hover:bg-zinc-900 hover:text-white'
                              }`}
                              title="Generate simplified, printer-friendly PDF invoice"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>{printingInvoiceOrderId === order.id ? 'Generating...' : 'Print Invoice'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDownloadReceipt(order);
                              }}
                              className={`min-h-[44px] text-[10px] flex items-center gap-2 font-black uppercase tracking-widest px-4 py-2 border transition-colors cursor-pointer ${
                                isDarkMode
                                  ? 'border-zinc-700 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                                  : 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-900 hover:text-white'
                              }`}
                            >
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                              </svg>
                              Receipt PDF
                            </button>
                            {order.status === 'PENDING' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCancelOrder(order.id);
                                }}
                                disabled={cancellingOrderId === order.id}
                                className={`min-h-[44px] text-[10px] items-center flex font-black uppercase tracking-widest px-4 py-2 border transition-colors cursor-pointer ${
                                  cancellingOrderId === order.id
                                    ? 'border-zinc-800 text-zinc-600 bg-zinc-900 cursor-not-allowed'
                                    : isDarkMode
                                    ? 'border-rose-500/30 text-rose-400 bg-rose-500/10 hover:bg-rose-500 hover:text-white'
                                    : 'border-rose-300 text-rose-700 bg-rose-50 hover:bg-rose-600 hover:text-white'
                                }`}
                              >
                                {cancellingOrderId === order.id ? 'Cancelling...' : 'Cancel Order'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerProfile;
