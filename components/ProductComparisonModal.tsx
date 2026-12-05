import React from 'react';
import { Product } from '../types';
import { X, Check, ArrowRightLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { LazyImage } from './LazyImage';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  onRemove: (product: Product) => void;
}

export const ProductComparisonModal: React.FC<Props> = ({ isOpen, onClose, products, onRemove }) => {
  const { isDark } = useTheme();

  useOverlayAccessibility({
    isOpen,
    onClose,
  });

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="compare-modal-title"
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/75 backdrop-blur-md"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 16 }}
          transition={{ duration: 0.2 }}
          className={`relative w-full max-w-5xl max-h-[90dvh] flex flex-col border shadow-2xl overflow-hidden pb-safe ${
            isDark
              ? 'bg-[#0a0a0a] border-zinc-800 text-white'
              : 'bg-white border-zinc-200 text-zinc-900'
          }`}
        >
          <div
            className={`flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b shrink-0 ${
              isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-zinc-50'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ArrowRightLeft className={`w-5 h-5 shrink-0 ${isDark ? 'text-[#4da6ff]' : 'text-zinc-900'}`} />
              <h2
                id="compare-modal-title"
                className="text-xs sm:text-sm font-bold uppercase tracking-[0.18em] truncate"
              >
                Compare Products
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              title="Close comparison"
              className={`min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                isDark
                  ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:text-white hover:border-zinc-600'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:text-zinc-950 hover:border-zinc-400'
              }`}
            >
              <X size={18} />
            </button>
          </div>

          <div className="p-4 sm:p-6 md:p-8 overflow-auto flex-1 min-h-0 overscroll-contain">
            <div className="min-w-[600px] grid grid-cols-4 gap-4 md:gap-8">
              {/* Feature Labels Column */}
              <div className={`space-y-10 py-10 border-r pr-3 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
                <div className="h-56 sm:h-64 invisible">Spacer</div>
                <div className={`text-[11px] font-bold uppercase tracking-widest ${isDark ? 'text-[#4da6ff]' : 'text-zinc-700'}`}>
                  Price
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-widest ${isDark ? 'text-[#4da6ff]' : 'text-zinc-700'}`}>
                  Category
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-widest ${isDark ? 'text-[#4da6ff]' : 'text-zinc-700'}`}>
                  Sizes
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-widest ${isDark ? 'text-[#4da6ff]' : 'text-zinc-700'}`}>
                  Colors
                </div>
                <div className={`text-[11px] font-bold uppercase tracking-widest ${isDark ? 'text-[#4da6ff]' : 'text-zinc-700'}`}>
                  Availability
                </div>
              </div>

              {/* Product Columns */}
              {products.map(product => (
                <div key={product.id} className="space-y-10 text-center relative group">
                  <button
                    type="button"
                    onClick={() => onRemove(product)}
                    aria-label={`Remove ${product.name} from comparison`}
                    className="absolute -top-2 -right-2 min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center bg-rose-600 hover:bg-rose-500 text-white rounded-full opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity z-10 cursor-pointer shadow-md"
                  >
                    <X size={16} />
                  </button>

                  <div className="flex flex-col items-center gap-3">
                    <div
                      className={`w-full aspect-[4/5] overflow-hidden border ${
                        isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-zinc-100 border-zinc-200'
                      }`}
                    >
                      <LazyImage
                        src={product.images?.[0]}
                        fallbackSrc="https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&q=80&w=800"
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <h3 className={`text-xs font-bold uppercase tracking-tight line-clamp-2 min-h-[32px] ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                      {product.name}
                    </h3>
                  </div>

                  <div className={`text-xl font-bold font-mono tabular-nums ${isDark ? 'text-[#4da6ff]' : 'text-zinc-900'}`}>
                    ৳{product.price.toLocaleString()}
                  </div>
                  <div className={`text-[11px] font-mono uppercase ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    {product.category}
                  </div>
                  <div className="flex flex-wrap justify-center gap-1">
                    {product.sizes.map(size => (
                      <span
                        key={size}
                        className={`text-[10px] font-bold px-2 py-0.5 border uppercase ${
                          isDark ? 'border-zinc-700 text-zinc-300' : 'border-zinc-300 text-zinc-700'
                        }`}
                      >
                        {size}
                      </span>
                    ))}
                  </div>
                  <div className="flex justify-center gap-2">
                    {product.colors.map(color => (
                      <div
                        key={color}
                        className={`w-4 h-4 rounded-full border ${isDark ? 'border-white/30' : 'border-zinc-400'}`}
                        style={{ backgroundColor: color }}
                        title={color}
                      />
                    ))}
                  </div>
                  <div className="flex justify-center">
                    {product.stock > 0 ? (
                      <div className={`flex items-center gap-1.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        <Check size={13} strokeWidth={3} />
                        <span className="text-[10px] font-bold uppercase tracking-widest">In Stock</span>
                      </div>
                    ) : (
                      <div className={`flex items-center gap-1.5 ${isDark ? 'text-rose-400' : 'text-rose-600'}`}>
                        <X size={13} strokeWidth={3} />
                        <span className="text-[10px] font-bold uppercase tracking-widest">Sold Out</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Empty Slots */}
              {Array.from({ length: Math.max(0, 3 - products.length) }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className={`border-2 border-dashed flex flex-col items-center justify-center p-8 ${
                    isDark ? 'border-zinc-800 bg-zinc-900/20' : 'border-zinc-300 bg-zinc-50/70'
                  }`}
                >
                  <ArrowRightLeft className={`w-8 h-8 mb-4 ${isDark ? 'text-zinc-600' : 'text-zinc-400'}`} />
                  <p className={`text-[10px] font-semibold uppercase tracking-[0.18em] text-center ${isDark ? 'text-zinc-500' : 'text-zinc-500'}`}>
                    Select product to compare
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div
            className={`px-4 py-3.5 border-t shrink-0 ${
              isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-zinc-50'
            }`}
          >
            <p className={`text-[11px] font-mono uppercase tracking-widest text-center ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              Comparing {products.length} of 3 maximum items
            </p>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
