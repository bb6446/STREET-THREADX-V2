import React, { useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Printer, QrCode, Search, X } from 'lucide-react';
import { Product } from '../types';
import { buildProductQrPayload } from '../utils/posQrUtils';

interface PosQrLabelsModalProps {
  isOpen: boolean;
  initialProduct: Product | null;
  products: Product[];
  onClose: () => void;
  isDarkMode: boolean;
}

export const PosQrLabelsModal: React.FC<PosQrLabelsModalProps> = ({
  isOpen,
  initialProduct,
  products,
  onClose,
  isDarkMode
}) => {
  const [search, setSearch] = useState('');
  const [selectedSizes, setSelectedSizes] = useState<Record<string, string>>({});
  const labelSvgRefs = useRef<Record<string, SVGSVGElement | null>>({});

  const displayProducts = useMemo(() => {
    if (initialProduct) return [initialProduct];
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      p =>
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.sku && p.sku.toLowerCase().includes(q))
    );
  }, [initialProduct, products, search]);

  const getProductSize = (product: Product) => {
    if (selectedSizes[product.id]) return selectedSizes[product.id];
    return product.sizes && product.sizes.length > 0 ? product.sizes[0] : 'OS';
  };

  const handleDownloadLabelPng = (product: Product) => {
    const svgEl = labelSvgRefs.current[product.id];
    if (!svgEl) return;

    const size = getProductSize(product);
    const svgData = new XMLSerializer().serializeToString(svgEl);
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const width = 420;
      const height = 500;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 4;
      ctx.strokeRect(12, 12, width - 24, height - 24);

      ctx.drawImage(img, 70, 38, 280, 280);

      ctx.fillStyle = '#09090b';
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(product.name.slice(0, 28), width / 2, 360);

      ctx.fillStyle = '#52525b';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(`${product.sku || product.id} · SIZE ${size}`, width / 2, 395);

      ctx.fillStyle = '#0055ff';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(`BDT ${product.price.toLocaleString()}`, width / 2, 442);

      canvas.toBlob(blob => {
        URL.revokeObjectURL(url);
        if (!blob) return;
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = `QR-${product.id}-${size}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(downloadUrl);
      }, 'image/png');
    };
    img.src = url;
  };

  const handlePrintLabels = () => {
    window.print();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pos-qr-labels-title"
    >
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm print:hidden" onClick={onClose} />

      <div
        className={`relative w-full max-w-4xl border shadow-2xl flex flex-col max-h-[90vh] ${
          isDarkMode
            ? 'bg-zinc-950 border-zinc-800 text-zinc-100'
            : 'bg-white border-zinc-200 text-zinc-900'
        }`}
      >
        <div className={`px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3 print:hidden ${isDarkMode ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#0055ff]/10 text-[#0055ff]">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 id="pos-qr-labels-title" className="text-sm font-bold tracking-tight">
                {initialProduct ? `QR Label · ${initialProduct.name}` : 'Printable Product QR Labels'}
              </h3>
              <p className="text-xs text-zinc-500">
                Download PNG hangtags or print labels to scan with the POS QR Scanner
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintLabels}
              className="px-4 py-2 bg-[#0055ff] hover:bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Sheet
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`min-h-[36px] min-w-[36px] flex items-center justify-center border cursor-pointer ${
                isDarkMode ? 'border-zinc-800 hover:bg-zinc-900' : 'border-zinc-200 hover:bg-zinc-100'
              }`}
              aria-label="Close QR Labels"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!initialProduct && (
          <div className={`px-5 py-3 border-b print:hidden ${isDarkMode ? 'border-zinc-800 bg-zinc-900/40' : 'border-zinc-200 bg-zinc-50'}`}>
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Filter labels by product name, SKU, or ID..."
                className={`w-full pl-9 pr-3 py-2 text-xs border outline-none ${
                  isDarkMode ? 'bg-zinc-950 border-zinc-800 text-white' : 'bg-white border-zinc-300 text-zinc-900'
                }`}
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">
          <div className={`grid gap-4 ${initialProduct ? 'grid-cols-1 max-w-xs mx-auto' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
            {displayProducts.map(product => {
              const currentSize = getProductSize(product);
              const qrPayload = buildProductQrPayload(product.id, currentSize);
              return (
                <div
                  key={product.id}
                  className={`p-4 border flex flex-col items-center text-center gap-3 ${
                    isDarkMode ? 'border-zinc-800 bg-zinc-900/40' : 'border-zinc-200 bg-zinc-50'
                  }`}
                >
                  <div className="p-3 bg-white border border-zinc-200">
                    <QRCodeSVG
                      ref={el => {
                        labelSvgRefs.current[product.id] = el;
                      }}
                      value={qrPayload}
                      size={136}
                      level="M"
                      includeMargin={false}
                    />
                  </div>

                  <div className="w-full space-y-1">
                    <div className="text-xs font-bold truncate" title={product.name}>
                      {product.name}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 tabular-nums truncate">
                      {product.sku || product.id} · Size {currentSize}
                    </div>
                    <div className="text-sm font-bold text-[#0055ff] font-mono tabular-nums">
                      ৳{product.price.toLocaleString()}
                    </div>
                  </div>

                  <div className="w-full flex items-center gap-2 pt-1 print:hidden">
                    {product.sizes && product.sizes.length > 0 && (
                      <select
                        value={currentSize}
                        onChange={e =>
                          setSelectedSizes(prev => ({ ...prev, [product.id]: e.target.value }))
                        }
                        aria-label={`Select size for ${product.name}`}
                        className={`px-2 py-1.5 text-xs font-mono border outline-none ${
                          isDarkMode ? 'bg-zinc-950 border-zinc-700 text-zinc-200' : 'bg-white border-zinc-300 text-zinc-900'
                        }`}
                      >
                        {product.sizes.map(sz => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDownloadLabelPng(product)}
                      className={`flex-1 py-1.5 px-3 border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        isDarkMode
                          ? 'border-zinc-700 hover:bg-[#0055ff] hover:border-[#0055ff] hover:text-white'
                          : 'border-zinc-300 bg-white hover:bg-[#0055ff] hover:border-[#0055ff] hover:text-white'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Save PNG
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
