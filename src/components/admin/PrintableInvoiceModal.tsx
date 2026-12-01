import React, { useState, useEffect } from 'react';
import { Printer, X, FileText, Receipt } from 'lucide-react';
import { Order } from '../../../types';
import { StoreConfig } from '../../services/storeConfigService';

interface PrintableInvoiceModalProps {
  order: Order | null;
  storeConfig: StoreConfig;
  onClose: () => void;
}

export const PrintableInvoiceModal: React.FC<PrintableInvoiceModalProps> = ({
  order,
  storeConfig,
  onClose,
}) => {
  const [format, setFormat] = useState<'thermal' | 'a4'>('thermal');

  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, onClose]);

  if (!order) return null;

  const subtotal = Number(order.subtotal || 0);
  const discount = Number(order.discount || 0);
  const total = Number(order.total || 0);
  const deliveryFee = Math.max(0, total - (subtotal - discount));
  const advancePaid = Number(order.advancePaid || 0);
  const dueCod = Math.max(0, order.dueAmount ?? total - advancePaid);
  const supportPhone =
    storeConfig.merchantNumbers?.bKash || storeConfig.merchantNumbers?.Nagad || '01929667716';
  const customerPhone = order.customerPhone || order.senderNumber || 'N/A';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-6 stx-print-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Printable Packing Slip for ${order.id}`}
    >
      {/* Screen-only backdrop */}
      <div
        className="absolute inset-0 bg-black/75 print:hidden"
        onClick={onClose}
      />

      <div className="relative w-full max-w-3xl max-h-[92dvh] flex flex-col bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden print:max-h-none print:max-w-none print:border-0 print:shadow-none print:bg-white">
        {/* Screen-only Controls Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800 print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-zinc-900 dark:text-white">
              Packing Slip &amp; Invoice
            </span>
            <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
              · {order.id}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex bg-zinc-100 dark:bg-zinc-900 p-1 gap-1">
              <button
                type="button"
                onClick={() => setFormat('thermal')}
                className={`min-h-[34px] px-3 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  format === 'thermal'
                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                Thermal 80mm
              </button>
              <button
                type="button"
                onClick={() => setFormat('a4')}
                className={`min-h-[34px] px-3 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  format === 'a4'
                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                A4 Sheet
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[38px] px-4 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Now
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice preview"
              className="min-w-[38px] min-h-[38px] flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex justify-center print:overflow-visible print:p-0">
          <div
            id="stx-printable-slip"
            className={`bg-white text-black border border-zinc-300 print:border-0 ${
              format === 'thermal'
                ? 'w-[320px] p-4 text-[12px] leading-snug'
                : 'w-full max-w-[760px] p-8 text-sm leading-relaxed'
            }`}
          >
            {/* Brand Header */}
            <div className="flex items-start justify-between gap-3 pb-3 border-b-2 border-black">
              <div>
                <h1 className={format === 'thermal' ? 'text-lg font-black tracking-tight' : 'text-2xl font-black tracking-tight'}>
                  STREET THREADX
                </h1>
                <p className="text-[11px] text-zinc-700">
                  Dhaka, Bangladesh · Hotline: {supportPhone}
                </p>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                  {format === 'thermal' ? 'SHIPPING LABEL' : 'PACKING SLIP / INVOICE'}
                </div>
                <div className="font-mono font-black text-base tracking-tight">
                  {order.id}
                </div>
                <div className="font-mono text-[11px] text-zinc-700">
                  {order.date} {order.time ? `· ${order.time}` : ''}
                </div>
              </div>
            </div>

            {/* Recipient & Parcel Box */}
            <div className="py-3 border-b border-dashed border-black space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-600">
                Deliver To
              </div>
              <div className="font-bold text-base leading-tight">{order.customerName}</div>
              <div className="font-mono font-bold text-sm">Phone: {customerPhone}</div>
              <div className="text-xs text-zinc-800">{order.shippingAddress || 'Address not provided'}</div>
            </div>

            {/* Prominent COD Collection Banner */}
            <div className="my-3 p-3 border-2 border-black flex items-center justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider">
                  {dueCod > 0 ? 'CASH TO COLLECT (DUE COD)' : 'PAYMENT STATUS'}
                </div>
                <div className="text-[11px] text-zinc-700">
                  Method: {order.paymentMethod || 'COD'}
                  {order.transactionId ? ` · TrxID: ${order.transactionId}` : ''}
                </div>
              </div>
              <div className="font-mono font-black text-xl tabular-nums whitespace-nowrap">
                {dueCod > 0 ? `৳${dueCod.toLocaleString()}` : 'PAID'}
              </div>
            </div>

            {/* Items Table */}
            <div className="py-2">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-black text-[11px] uppercase">
                    <th className="py-1.5 pr-2 font-bold">Item / Size</th>
                    <th className="py-1.5 px-1 text-center font-bold">Qty</th>
                    <th className="py-1.5 pl-2 text-right font-bold">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {(order.orderItems || []).map((item, idx) => (
                    <tr key={`${order.id}-slip-item-${idx}`}>
                      <td className="py-2 pr-2">
                        <div className="font-semibold">{item.name}</div>
                        <div className="text-[11px] text-zinc-700">
                          Size: {item.variant?.size || 'Std'}
                          {item.variant?.color ? ` · ${item.variant.color}` : ''}
                        </div>
                      </td>
                      <td className="py-2 px-1 text-center font-mono tabular-nums font-bold">
                        {item.quantity}
                      </td>
                      <td className="py-2 pl-2 text-right font-mono tabular-nums">
                        ৳{(Number(item.price) * Number(item.quantity)).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Summary */}
            <div className="pt-3 border-t border-black space-y-1 font-mono tabular-nums text-xs">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>৳{subtotal.toLocaleString()}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between">
                  <span>Promo Discount{order.couponCode ? ` (${order.couponCode})` : ''}</span>
                  <span>-৳{discount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Delivery Fee</span>
                <span>{deliveryFee === 0 ? 'FREE' : `৳${deliveryFee.toLocaleString()}`}</span>
              </div>
              <div className="flex justify-between font-bold text-sm pt-1.5 border-t border-dashed border-black">
                <span>Order Total</span>
                <span>৳{total.toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span>Advance Paid ({order.paymentMethod || 'MFS'})</span>
                <span>-৳{advancePaid.toLocaleString()}</span>
              </div>
              <div className="flex justify-between font-black text-base pt-1 border-t border-black">
                <span>DUE COD AMOUNT</span>
                <span>৳{dueCod.toLocaleString()}</span>
              </div>
            </div>

            {/* Footer */}
            <div className="mt-4 pt-3 border-t border-dashed border-black text-center text-[10px] text-zinc-700 space-y-0.5">
              <p className="font-bold text-black">Thank you for riding with Street ThreadX.</p>
              <p>Please check parcel &amp; size in front of the delivery rider. Track live at /track</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
