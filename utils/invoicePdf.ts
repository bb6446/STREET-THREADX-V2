import { Order, Product } from '../types';

function formatPdfCurrency(amount?: number): string {
  const numeric = Number(amount || 0);
  const safeValue = Number.isFinite(numeric) ? Math.round(numeric) : 0;
  return `BDT ${safeValue.toLocaleString('en-US')}`;
}

function sanitizeFilenameSegment(raw: string): string {
  return (raw || 'order').replace(/[^a-zA-Z0-9_-]/g, '-');
}

/**
 * Generates and downloads a simplified, ink-saving, printer-friendly A4 PDF invoice
 * summarizing the order details, line items, and totals.
 */
export async function generateSimplifiedInvoicePdf(
  order: Order,
  products: Product[] = []
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const rightEdge = pageWidth - marginX;

  let y = 20;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 22) {
      doc.addPage();
      y = 20;
    }
  };

  // --- Header ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(17, 17, 17);
  doc.text('STREET THREADX.', marginX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(95, 95, 105);
  doc.text('SIMPLIFIED ORDER INVOICE', marginX, y + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(17, 17, 17);
  doc.text(`Invoice #${order.id}`, rightEdge, y, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text(
    `Date: ${order.date || 'N/A'}${order.time ? ` · ${order.time}` : ''}`,
    rightEdge,
    y + 5,
    { align: 'right' }
  );
  doc.text(`Status: ${(order.status || 'PENDING').toUpperCase()}`, rightEdge, y + 9.5, {
    align: 'right',
  });

  y += 15;
  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.4);
  doc.line(marginX, y, rightEdge, y);
  y += 8;

  // --- Two-Column Order Summary Metadata ---
  const colGap = 10;
  const colWidth = (contentWidth - colGap) / 2;
  const rightColX = marginX + colWidth + colGap;

  let leftY = y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(17, 17, 17);
  doc.text('CUSTOMER & SHIPPING', marginX, leftY);
  leftY += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(order.customerName || 'Customer', marginX, leftY);
  leftY += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(63, 63, 70);
  if (order.customerEmail) {
    const emailLines = doc.splitTextToSize(order.customerEmail, colWidth);
    doc.text(emailLines, marginX, leftY);
    leftY += emailLines.length * 4;
  }
  if (order.senderNumber) {
    doc.text(`Phone: ${order.senderNumber}`, marginX, leftY);
    leftY += 4;
  }
  if (order.shippingAddress) {
    const addrLines = doc.splitTextToSize(`Address: ${order.shippingAddress}`, colWidth);
    doc.text(addrLines, marginX, leftY);
    leftY += addrLines.length * 4;
  }

  let rightY = y;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(17, 17, 17);
  doc.text('PAYMENT & FULFILLMENT', rightColX, rightY);
  rightY += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(63, 63, 70);
  doc.text(`Method: ${order.paymentMethod || 'Standard'}`, rightColX, rightY);
  rightY += 4.2;

  const paymentStatusLabel = (
    order.paymentStatus || (order.isPaid ? 'FULLY PAID' : 'STANDARD')
  ).replace(/_/g, ' ');
  doc.text(`Payment Status: ${paymentStatusLabel}`, rightColX, rightY);
  rightY += 4.2;

  if (order.transactionId) {
    const txnLines = doc.splitTextToSize(`Transaction ID: ${order.transactionId}`, colWidth);
    doc.text(txnLines, rightColX, rightY);
    rightY += txnLines.length * 4;
  }
  if (order.trackingNumber) {
    const trackText = order.trackingProvider
      ? `Tracking (${order.trackingProvider}): ${order.trackingNumber}`
      : `Tracking: ${order.trackingNumber}`;
    const trackLines = doc.splitTextToSize(trackText, colWidth);
    doc.text(trackLines, rightColX, rightY);
    rightY += trackLines.length * 4;
  }

  y = Math.max(leftY, rightY) + 7;

  // --- Order Items Table ---
  const drawTableHeader = () => {
    doc.setFillColor(244, 244, 245);
    doc.rect(marginX, y, contentWidth, 7.5, 'F');
    doc.setDrawColor(212, 212, 216);
    doc.setLineWidth(0.25);
    doc.line(marginX, y, rightEdge, y);
    doc.line(marginX, y + 7.5, rightEdge, y + 7.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(24, 24, 27);
    doc.text('#', marginX + 2, y + 5);
    doc.text('ITEM', marginX + 10, y + 5);
    doc.text('VARIANT', marginX + 94, y + 5);
    doc.text('QTY', marginX + 128, y + 5, { align: 'right' });
    doc.text('PRICE', marginX + 152, y + 5, { align: 'right' });
    doc.text('AMOUNT', rightEdge - 2, y + 5, { align: 'right' });

    y += 10.5;
  };

  ensureSpace(24);
  drawTableHeader();

  const items = Array.isArray(order.orderItems) ? order.orderItems : [];
  if (items.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(39, 39, 42);
    doc.text('1', marginX + 2, y);
    doc.text('Order Items Summary', marginX + 10, y);
    doc.text('-', marginX + 94, y);
    doc.text(String(order.items || 1), marginX + 128, y, { align: 'right' });
    doc.text(formatPdfCurrency(order.subtotal ?? order.total), marginX + 152, y, {
      align: 'right',
    });
    doc.text(formatPdfCurrency(order.subtotal ?? order.total), rightEdge - 2, y, {
      align: 'right',
    });
    y += 7;
    doc.setDrawColor(228, 228, 231);
    doc.line(marginX, y - 2, rightEdge, y - 2);
  } else {
    items.forEach((item, index) => {
      const matchedProduct = products.find((p) => p.id === item.productId);
      const displayName = (item.name || matchedProduct?.name || 'Item').trim();
      const nameLines = doc.splitTextToSize(displayName, 80);
      const variantParts = [
        item.variant?.size ? `Size: ${item.variant.size}` : '',
        item.variant?.color && item.variant.color !== 'Default' ? item.variant.color : '',
      ].filter(Boolean);
      const variantText = variantParts.length > 0 ? variantParts.join(' / ') : 'Standard';
      const variantLines = doc.splitTextToSize(variantText, 30);

      const lineCount = Math.max(nameLines.length, variantLines.length);
      const rowHeight = Math.max(7.5, lineCount * 4 + 3.5);

      if (y + rowHeight > pageHeight - 24) {
        doc.addPage();
        y = 20;
        drawTableHeader();
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(24, 24, 27);

      doc.text(String(index + 1), marginX + 2, y);
      doc.text(nameLines, marginX + 10, y);
      doc.setTextColor(82, 82, 91);
      doc.text(variantLines, marginX + 94, y);
      doc.setTextColor(24, 24, 27);
      doc.text(String(item.quantity || 1), marginX + 128, y, { align: 'right' });
      doc.text(formatPdfCurrency(item.price), marginX + 152, y, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(
        formatPdfCurrency((item.price || 0) * (item.quantity || 1)),
        rightEdge - 2,
        y,
        { align: 'right' }
      );

      y += rowHeight;
      doc.setDrawColor(228, 228, 231);
      doc.setLineWidth(0.2);
      doc.line(marginX, y - 2.5, rightEdge, y - 2.5);
    });
  }

  // --- Totals Summary ---
  y += 4;
  ensureSpace(34);

  const labelX = rightEdge - 42;
  const computedSubtotal =
    typeof order.subtotal === 'number'
      ? order.subtotal
      : items.reduce((sum, i) => sum + (i.price || 0) * (i.quantity || 1), 0) || order.total;
  const discount = Number(order.discount || 0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('Subtotal:', labelX, y, { align: 'right' });
  doc.setTextColor(24, 24, 27);
  doc.text(formatPdfCurrency(computedSubtotal), rightEdge - 2, y, { align: 'right' });
  y += 5;

  if (discount > 0) {
    doc.setTextColor(82, 82, 91);
    doc.text('Discount:', labelX, y, { align: 'right' });
    doc.setTextColor(24, 24, 27);
    doc.text(`-${formatPdfCurrency(discount)}`, rightEdge - 2, y, { align: 'right' });
    y += 5;
  }

  if (typeof order.advancePaid === 'number' && order.advancePaid > 0) {
    doc.setTextColor(82, 82, 91);
    doc.text('Advance Paid:', labelX, y, { align: 'right' });
    doc.setTextColor(24, 24, 27);
    doc.text(formatPdfCurrency(order.advancePaid), rightEdge - 2, y, { align: 'right' });
    y += 5;
  }

  if (typeof order.dueAmount === 'number' && order.dueAmount > 0) {
    doc.setTextColor(82, 82, 91);
    doc.text('Balance Due:', labelX, y, { align: 'right' });
    doc.setTextColor(24, 24, 27);
    doc.text(formatPdfCurrency(order.dueAmount), rightEdge - 2, y, { align: 'right' });
    y += 5;
  }

  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.35);
  doc.line(labelX - 24, y, rightEdge, y);
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(17, 17, 17);
  doc.text('Order Total:', labelX, y, { align: 'right' });
  doc.text(formatPdfCurrency(order.total), rightEdge - 2, y, { align: 'right' });

  if (order.notes) {
    y += 10;
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(82, 82, 91);
    doc.text('ORDER NOTES:', marginX, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    const noteLines = doc.splitTextToSize(order.notes, contentWidth);
    doc.text(noteLines, marginX, y);
  }

  // --- Footers across all pages ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 16, rightEdge, pageHeight - 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text(
      'STREET THREADX. · Simplified Printer-Friendly Invoice',
      marginX,
      pageHeight - 11
    );
    doc.text(`Page ${p} of ${totalPages}`, rightEdge, pageHeight - 11, {
      align: 'right',
    });
  }

  const safeId = sanitizeFilenameSegment(order.id);
  doc.save(`StreetThreadX-Invoice-${safeId}.pdf`);
}
