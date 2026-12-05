import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Ruler, Image as ImageIcon, Table } from 'lucide-react';
import { Product, SocialSettings } from '../types';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';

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
  const { isDark } = useTheme();
  const customChartImage = product?.sizeChartImage || socialSettings?.sizeChartImage;
  const isHoodieDefault = product?.category === 'Hoodies' || product?.category === 'Sweaters';

  const [garmentType, setGarmentType] = useState<'tees' | 'hoodies'>(
    isHoodieDefault ? 'hoodies' : 'tees'
  );
  const [unit, setUnit] = useState<'in' | 'cm'>('in');
  const [viewMode, setViewMode] = useState<'table' | 'image'>('table');

  useOverlayAccessibility({
    isOpen,
    onClose,
  });

  useEffect(() => {
    if (!isOpen) return;
    setGarmentType(
      product?.category === 'Hoodies' || product?.category === 'Sweaters' ? 'hoodies' : 'tees'
    );
    setViewMode('table');
  }, [isOpen, product?.category]);

  const rows = garmentType === 'hoodies' ? HOODIE_MEASUREMENTS : TEE_MEASUREMENTS;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stx-size-guide-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className={`relative w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden border-t sm:border shadow-2xl pb-safe ${
              isDark
                ? 'bg-[#111113] border-zinc-800 text-zinc-100'
                : 'bg-white border-zinc-200 text-zinc-900'
            }`}
          >
            {/* Header */}
            <div
              className={`shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b ${
                isDark ? 'bg-[#111113] border-zinc-800' : 'bg-white border-zinc-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Ruler className={`w-4 h-4 shrink-0 ${isDark ? 'text-white' : 'text-zinc-900'}`} />
                <div className="min-w-0">
                  <h2
                    id="stx-size-guide-title"
                    className={`text-base font-bold tracking-tight truncate ${
                      isDark ? 'text-white' : 'text-zinc-900'
                    }`}
                  >
                    Street ThreadX Size Guide
                  </h2>
                  {product?.name && (
                    <p className={`text-xs truncate ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      {product.name}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                title="Close size guide"
                className={`min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                  isDark
                    ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:text-white hover:border-zinc-600'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:text-zinc-950 hover:border-zinc-400'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Garment Selector & Unit Switcher */}
            <div
              className={`shrink-0 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b ${
                isDark ? 'border-zinc-800/80' : 'border-zinc-200'
              }`}
            >
              <div className={`inline-flex flex-wrap p-1 gap-1 ${isDark ? 'bg-zinc-900' : 'bg-zinc-100'}`}>
                <button
                  type="button"
                  onClick={() => {
                    setGarmentType('tees');
                    setViewMode('table');
                  }}
                  className={`min-h-[44px] px-3.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    garmentType === 'tees' && viewMode === 'table'
                      ? isDark
                        ? 'bg-white text-zinc-900'
                        : 'bg-zinc-900 text-white'
                      : isDark
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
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
                  className={`min-h-[44px] px-3.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    garmentType === 'hoodies' && viewMode === 'table'
                      ? isDark
                        ? 'bg-white text-zinc-900'
                        : 'bg-zinc-900 text-white'
                      : isDark
                      ? 'text-zinc-400 hover:text-white'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Heavyweight Hoodies
                </button>
                {customChartImage && (
                  <button
                    type="button"
                    onClick={() => setViewMode('image')}
                    className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      viewMode === 'image'
                        ? isDark
                          ? 'bg-white text-zinc-900'
                          : 'bg-zinc-900 text-white'
                        : isDark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Chart Image
                  </button>
                )}
              </div>

              {viewMode === 'table' && (
                <div className={`inline-flex items-center p-1 gap-1 ${isDark ? 'bg-zinc-900' : 'bg-zinc-100'}`}>
                  <button
                    type="button"
                    onClick={() => setUnit('in')}
                    className={`min-h-[44px] px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                      unit === 'in'
                        ? isDark
                          ? 'bg-zinc-800 text-white shadow-xs'
                          : 'bg-white text-zinc-900 shadow-xs'
                        : isDark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    Inches
                  </button>
                  <button
                    type="button"
                    onClick={() => setUnit('cm')}
                    className={`min-h-[44px] px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                      unit === 'cm'
                        ? isDark
                          ? 'bg-zinc-800 text-white shadow-xs'
                          : 'bg-white text-zinc-900 shadow-xs'
                        : isDark
                        ? 'text-zinc-400 hover:text-white'
                        : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    CM
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
              {viewMode === 'image' && customChartImage ? (
                <div className="space-y-3">
                  <div
                    className={`border p-3 flex items-center justify-center ${
                      isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-zinc-50'
                    }`}
                  >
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
                    className={`min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                      isDark ? 'text-zinc-300 hover:text-white' : 'text-zinc-700 hover:text-zinc-950'
                    }`}
                  >
                    <Table className="w-3.5 h-3.5" />
                    Switch back to measurement table
                  </button>
                </div>
              ) : (
                <>
                  <div
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                      isDark ? 'text-zinc-400' : 'text-zinc-600'
                    }`}
                  >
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
                  <div className={`overflow-x-auto border ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr
                          className={`border-b text-xs font-semibold ${
                            isDark
                              ? 'bg-zinc-900/70 border-zinc-800 text-zinc-300'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-700'
                          }`}
                        >
                          <th className="py-3 px-4">Size</th>
                          <th className="py-3 px-4">Chest (Round)</th>
                          <th className="py-3 px-4">Length</th>
                          <th className="py-3 px-4">Shoulder</th>
                          <th className="py-3 px-4 hidden sm:table-cell">Suggested Height</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y text-sm ${isDark ? 'divide-zinc-800' : 'divide-zinc-200'}`}>
                        {rows.map((row) => (
                          <tr
                            key={row.size}
                            className={`transition-colors ${
                              isDark ? 'hover:bg-zinc-900/40' : 'hover:bg-zinc-50'
                            }`}
                          >
                            <td className={`py-3 px-4 font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                              {row.size}
                            </td>
                            <td className={`py-3 px-4 font-mono tabular-nums ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                              {formatMeasure(row.chestIn, unit)}
                            </td>
                            <td className={`py-3 px-4 font-mono tabular-nums ${isDark ? 'text-zinc-200' : 'text-zinc-800'}`}>
                              {formatMeasure(row.lengthIn, unit)}
                            </td>
                            <td className={`py-3 px-4 font-mono tabular-nums ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                              {formatMeasure(row.shoulderIn, unit)}
                            </td>
                            <td className={`py-3 px-4 font-mono tabular-nums text-xs hidden sm:table-cell ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                              {row.fitRange}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* How to Measure + Diagram */}
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-12 gap-4 pt-4 border-t items-center ${
                      isDark ? 'border-zinc-800' : 'border-zinc-200'
                    }`}
                  >
                    <div className="sm:col-span-4 flex justify-center py-2">
                      <svg
                        viewBox="0 0 180 150"
                        className={`w-36 h-32 ${isDark ? 'text-zinc-200' : 'text-zinc-900'}`}
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M52 24 L72 16 Q90 26 108 16 L128 24 L162 46 L146 72 L130 62 L130 134 L50 134 L50 62 L34 72 L18 46 Z"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          fill={isDark ? '#18181b' : '#fafafa'}
                        />
                        <line x1="52" y1="74" x2="128" y2="74" stroke="#2563eb" strokeWidth="1.5" strokeDasharray="3 3" />
                        <text
                          x="90"
                          y="68"
                          textAnchor="middle"
                          className="text-[9px] font-bold"
                          fill={isDark ? '#60a5fa' : '#2563eb'}
                        >
                          CHEST
                        </text>
                        <line x1="112" y1="22" x2="112" y2="132" stroke="#059669" strokeWidth="1.5" strokeDasharray="3 3" />
                        <text
                          x="122"
                          y="106"
                          textAnchor="start"
                          className="text-[9px] font-bold"
                          fill={isDark ? '#34d399' : '#059669'}
                        >
                          LENGTH
                        </text>
                      </svg>
                    </div>
                    <div className={`sm:col-span-8 space-y-2 text-xs leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      <p className={`font-semibold ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                        How to Measure &amp; Fit Advice
                      </p>
                      <p>
                        <strong className={isDark ? 'text-zinc-200' : 'text-zinc-800'}>Chest:</strong> Measure flat across the garment 1 inch below the armhole and double for full round chest.
                      </p>
                      <p>
                        <strong className={isDark ? 'text-zinc-200' : 'text-zinc-800'}>Length:</strong> Measure straight down from the highest point of the shoulder seam to the bottom hem.
                      </p>
                      <p className={isDark ? 'text-zinc-400' : 'text-zinc-600'}>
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
