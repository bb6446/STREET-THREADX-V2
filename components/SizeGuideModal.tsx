import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Ruler, Image as ImageIcon, Table } from 'lucide-react';
import { Product, SocialSettings } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  product?: Product;
  socialSettings?: SocialSettings;
}

interface MeasurementRow {
  size: string;
  chestIn: number;
  lengthIn: number;
  shoulderIn: number;
  fitRange: string;
}

const TEE_MEASUREMENTS: MeasurementRow[] = [
  { size: 'S', chestIn: 40, lengthIn: 27, shoulderIn: 20.5, fitRange: '5\'3" – 5\'6"' },
  { size: 'M', chestIn: 42, lengthIn: 28, shoulderIn: 21.5, fitRange: '5\'6" – 5\'8"' },
  { size: 'L', chestIn: 44, lengthIn: 29, shoulderIn: 22.5, fitRange: '5\'8" – 5\'10"' },
  { size: 'XL', chestIn: 46, lengthIn: 30, shoulderIn: 23.5, fitRange: '5\'10" – 6\'0"' },
  { size: 'XXL', chestIn: 48, lengthIn: 31, shoulderIn: 24.5, fitRange: '6\'0" – 6\'3"' },
];

const HOODIE_MEASUREMENTS: MeasurementRow[] = [
  { size: 'S', chestIn: 42, lengthIn: 26.5, shoulderIn: 21, fitRange: '5\'3" – 5\'6"' },
  { size: 'M', chestIn: 44, lengthIn: 27.5, shoulderIn: 22, fitRange: '5\'6" – 5\'8"' },
  { size: 'L', chestIn: 46, lengthIn: 28.5, shoulderIn: 23, fitRange: '5\'8" – 5\'10"' },
  { size: 'XL', chestIn: 48, lengthIn: 29.5, shoulderIn: 24, fitRange: '5\'10" – 6\'1"' },
  { size: 'XXL', chestIn: 50, lengthIn: 30.5, shoulderIn: 25, fitRange: '6\'1" – 6\'3"' },
];

function formatMeasure(inches: number, unit: 'in' | 'cm'): string {
  if (unit === 'in') return `${inches}"`;
  return `${Math.round(inches * 2.54)} cm`;
}

export const SizeGuideModal: React.FC<Props> = ({ isOpen, onClose, product, socialSettings }) => {
  const customChartImage = product?.sizeChartImage || socialSettings?.sizeChartImage;
  const isHoodieDefault = product?.category === 'Hoodies' || product?.category === 'Sweaters';

  const [garmentType, setGarmentType] = useState<'tees' | 'hoodies'>(
    isHoodieDefault ? 'hoodies' : 'tees'
  );
  const [unit, setUnit] = useState<'in' | 'cm'>('in');
  const [viewMode, setViewMode] = useState<'table' | 'image'>('table');

  useEffect(() => {
    if (!isOpen) return;
    setGarmentType(
      product?.category === 'Hoodies' || product?.category === 'Sweaters' ? 'hoodies' : 'tees'
    );
    setViewMode('table');
  }, [isOpen, product?.category]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const rows = garmentType === 'hoodies' ? HOODIE_MEASUREMENTS : TEE_MEASUREMENTS;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stx-size-guide-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="relative w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 shadow-2xl text-zinc-900 dark:text-zinc-100"
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between px-5 sm:px-6 py-4 bg-white dark:bg-[#111113] border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <Ruler className="w-4 h-4 text-zinc-900 dark:text-white shrink-0" />
                <div className="min-w-0">
                  <h2
                    id="stx-size-guide-title"
                    className="text-base font-bold tracking-tight text-zinc-900 dark:text-white truncate"
                  >
                    Street ThreadX Size Guide
                  </h2>
                  {product?.name && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {product.name}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close size guide"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Garment Selector & Unit Switcher */}
            <div className="px-5 sm:px-6 pt-5 pb-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800/80">
              <div className="inline-flex bg-zinc-100 dark:bg-zinc-900 p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setGarmentType('tees');
                    setViewMode('table');
                  }}
                  className={`min-h-[36px] px-3.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    garmentType === 'tees' && viewMode === 'table'
                      ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Drop-Shoulder Tees
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGarmentType('hoodies');
                    setViewMode('table');
                  }}
                  className={`min-h-[36px] px-3.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    garmentType === 'hoodies' && viewMode === 'table'
                      ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  Heavyweight Hoodies
                </button>
                {customChartImage && (
                  <button
                    type="button"
                    onClick={() => setViewMode('image')}
                    className={`min-h-[36px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      viewMode === 'image'
                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Chart Image
                  </button>
                )}
              </div>

              {viewMode === 'table' && (
                <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-900 p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setUnit('in')}
                    className={`min-h-[32px] px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      unit === 'in'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    Inches
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnit('cm')}
                    className={`min-h-[32px] px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      unit === 'cm'
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    CM
                  </button>
                </div>
              )}
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-5">
              {viewMode === 'image' && customChartImage ? (
                <div className="space-y-3">
                  <div className="border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-3 flex items-center justify-center">
                    <img
                      src={customChartImage}
                      alt="Product Size Chart"
                      referrerPolicy="no-referrer"
                      className="max-h-[420px] w-auto object-contain"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                  >
                    <Table className="w-3.5 h-3.5" />
                    Switch back to measurement table
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span>
                      {garmentType === 'hoodies'
                        ? '420–450 GSM Boxy Drop-Shoulder Hoodie Fit'
                        : '240+ GSM Oversized Drop-Shoulder Tee Fit'}
                    </span>
                    <span className="font-mono">
                      Measurements in {unit === 'in' ? 'Inches (in)' : 'Centimeters (cm)'}
                    </span>
                  </div>

                  {/* Clean Measurement Table */}
                  <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-zinc-50 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                          <th className="py-3 px-4">Size</th>
                          <th className="py-3 px-4">Chest (Round)</th>
                          <th className="py-3 px-4">Length</th>
                          <th className="py-3 px-4">Shoulder</th>
                          <th className="py-3 px-4 hidden sm:table-cell">Suggested Height</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800 text-sm">
                        {rows.map((row) => (
                          <tr
                            key={row.size}
                            className="hover:bg-zinc-50 dark:hover:bg-zinc-900/40 transition-colors"
                          >
                            <td className="py-3 px-4 font-bold text-zinc-900 dark:text-white">
                              {row.size}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                              {formatMeasure(row.chestIn, unit)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                              {formatMeasure(row.lengthIn, unit)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                              {formatMeasure(row.shoulderIn, unit)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-xs text-zinc-500 dark:text-zinc-400 hidden sm:table-cell">
                              {row.fitRange}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* How to Measure + Diagram */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-2 border-t border-zinc-200 dark:border-zinc-800 items-center">
                    <div className="sm:col-span-4 flex justify-center py-2">
                      <svg
                        viewBox="0 0 180 150"
                        className="w-36 h-32 text-zinc-900 dark:text-zinc-200"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M52 24 L72 16 Q90 26 108 16 L128 24 L162 46 L146 72 L130 62 L130 134 L50 134 L50 62 L34 72 L18 46 Z"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          className="fill-zinc-50 dark:fill-zinc-900"
                        />
                        {/* Chest line */}
                        <line x1="52" y1="74" x2="128" y2="74" stroke="#2563eb" strokeWidth="1.5" strokeDasharray="3 3" />
                        <text x="90" y="68" textAnchor="middle" className="fill-blue-600 dark:fill-blue-400 text-[9px] font-bold">
                          CHEST
                        </text>
                        {/* Length line */}
                        <line x1="112" y1="22" x2="112" y2="132" stroke="#059669" strokeWidth="1.5" strokeDasharray="3 3" />
                        <text x="122" y="106" textAnchor="start" className="fill-emerald-600 dark:fill-emerald-400 text-[9px] font-bold">
                          LENGTH
                        </text>
                      </svg>
                    </div>
                    <div className="sm:col-span-8 space-y-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      <p className="font-semibold text-zinc-900 dark:text-white">
                        How to Measure &amp; Fit Advice
                      </p>
                      <p>
                        <strong className="text-zinc-800 dark:text-zinc-200">Chest:</strong> Measure flat across the garment 1 inch below the armhole and double for full round chest.
                      </p>
                      <p>
                        <strong className="text-zinc-800 dark:text-zinc-200">Length:</strong> Measure straight down from the highest point of the shoulder seam to the bottom hem.
                      </p>
                      <p className="text-zinc-500 dark:text-zinc-400">
                        Relaxed streetwear drop-shoulder cut (±0.5" tolerance). Order your normal size for a boxy fit, or one size down for a standard fit.
                      </p>
                    </div>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
