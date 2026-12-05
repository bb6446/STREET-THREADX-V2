import React, { useEffect, useRef } from 'react';
import { Minus, Plus, ShoppingBag, X } from 'lucide-react';
import { CartItem } from '../types';
import { useTheme } from '../hooks/useTheme';
import { useOverlayAccessibility } from '../hooks/useOverlayAccessibility';

interface CartDrawerProps {
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  cart: CartItem[];
  removeFromCart: (productId: string, size: string, color?: string) => void;
  updateCartQuantity?: (productId: string, size: string, color: string | undefined, delta: number) => void;
  cartTotal: number;
  setIsCheckoutOpen: (open: boolean) => void;
  setCheckoutErrors: (errors: any) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isCartOpen,
  setIsCartOpen,
  cart,
  removeFromCart,
  updateCartQuantity,
  cartTotal,
  setIsCheckoutOpen,
  setCheckoutErrors
}) => {
  const { isDark } = useTheme();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useOverlayAccessibility({
    isOpen: isCartOpen,
    onClose: () => setIsCartOpen(false),
  });

  useEffect(() => {
    if (isCartOpen) {
      const t = window.setTimeout(() => closeButtonRef.current?.focus({ preventScroll: true }), 40);
      return () => window.clearTimeout(t);
    }
  }, [isCartOpen]);

  if (!isCartOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      <div
        className={`absolute inset-0 backdrop-blur-sm animate-in fade-in duration-300 ${
          isDark ? 'bg-black/80' : 'bg-black/50'
        }`}
        onClick={() => setIsCartOpen(false)}
      />
      <div
        className={`relative w-full max-w-md h-[100dvh] max-h-[100dvh] shadow-2xl border-l flex flex-col p-4 sm:p-7 pb-safe gap-4 sm:gap-5 animate-in slide-in-from-right duration-300 ${
          isDark
            ? 'bg-[#0a0a0a] text-white border-zinc-800'
            : 'bg-white text-zinc-900 border-zinc-200'
        }`}
      >
        <div
          className={`flex justify-between items-center z-10 pb-3.5 border-b shrink-0 ${
            isDark ? 'border-zinc-800' : 'border-zinc-200'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShoppingBag size={18} className={isDark ? 'text-white shrink-0' : 'text-zinc-900 shrink-0'} />
            <h2 id="cart-drawer-title" className="text-lg sm:text-xl font-bold tracking-tight truncate">
              Shopping Bag
            </h2>
            {cart.length > 0 && (
              <span
                className={`text-xs font-mono tabular-nums px-2 py-0.5 border ${
                  isDark ? 'border-zinc-800 bg-zinc-900 text-zinc-300' : 'border-zinc-200 bg-zinc-100 text-zinc-700'
                }`}
              >
                {cart.reduce((sum, item) => sum + item.quantity, 0)}
              </span>
            )}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Close"
            title="Close shopping bag"
            className={`min-w-[44px] min-h-[44px] w-11 h-11 flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:text-white hover:border-zinc-600'
                : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:text-zinc-950 hover:border-zinc-400'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-3.5 pr-0.5">
          {cart.map(item => (
            <div
              key={`${item.id}-${item.selectedSize}-${item.selectedColor}`}
              className={`flex gap-3.5 p-3 border ${
                isDark
                  ? 'border-zinc-800 bg-zinc-900/60'
                  : 'border-zinc-200 bg-zinc-50/90'
              }`}
            >
              <div
                className={`w-20 h-24 border shrink-0 overflow-hidden ${
                  isDark ? 'bg-black border-zinc-800' : 'bg-[#F7F7F7] border-zinc-200'
                }`}
              >
                <img
                  loading="lazy"
                  src={item.images[0]}
                  className="w-full h-full object-cover"
                  alt={item.name}
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="flex-1 flex flex-col justify-between min-w-0">
                <div>
                  <h4 className={`text-sm font-semibold truncate ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                    {item.name}
                  </h4>
                  <p className={`text-xs mt-1 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                    Size: {item.selectedSize}{item.selectedColor ? ` · ${item.selectedColor}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap justify-between items-center gap-2 pt-2">
                  <div className="flex items-center gap-2.5">
                    {updateCartQuantity ? (
                      <div
                        className={`inline-flex items-center border ${
                          isDark ? 'border-zinc-700 bg-zinc-950' : 'border-zinc-300 bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (item.quantity <= 1) {
                              removeFromCart(item.id, item.selectedSize, item.selectedColor);
                            } else {
                              updateCartQuantity(item.id, item.selectedSize, item.selectedColor, -1);
                            }
                          }}
                          aria-label={`Decrease quantity of ${item.name}`}
                          className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors cursor-pointer ${
                            isDark
                              ? 'text-zinc-200 hover:text-white hover:bg-zinc-900'
                              : 'text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100'
                          }`}
                        >
                          <Minus size={14} />
                        </button>
                        <span className="min-w-[28px] text-center text-xs font-mono font-semibold tabular-nums px-1">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.selectedSize, item.selectedColor, 1)}
                          aria-label={`Increase quantity of ${item.name}`}
                          className={`min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors cursor-pointer ${
                            isDark
                              ? 'text-zinc-200 hover:text-white hover:bg-zinc-900'
                              : 'text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100'
                          }`}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    ) : (
                      <span className={`text-xs font-mono ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        Qty: {item.quantity}
                      </span>
                    )}
                    <span className={`text-sm font-bold tabular-nums ${isDark ? 'text-white' : 'text-zinc-900'}`}>
                      ৳{(item.price * item.quantity).toLocaleString()}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id, item.selectedSize, item.selectedColor)}
                    className={`min-h-[44px] min-w-[44px] px-2 text-xs font-semibold hover:underline cursor-pointer ${
                      isDark ? 'text-rose-400 hover:text-rose-300' : 'text-rose-600 hover:text-rose-700'
                    }`}
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}

          {cart.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full space-y-5 py-10">
              <div
                className={`w-20 h-20 border flex items-center justify-center ${
                  isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-[#FAEDEB] border-zinc-200'
                }`}
              >
                <ShoppingBag className={`w-8 h-8 ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`} strokeWidth={1.5} />
              </div>
              <div className="text-center space-y-1.5">
                <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>Your bag is empty</h3>
                <p className={`text-xs max-w-[230px] mx-auto leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
                  Explore our latest T-shirts, hoodies, and essentials to start building your look.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className={`min-h-[44px] text-xs font-semibold px-7 py-3 transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-white text-black hover:bg-zinc-200'
                    : 'bg-[#111111] text-white hover:bg-zinc-800'
                }`}
              >
                Continue Shopping
              </button>
            </div>
          )}
        </div>

        <div className={`border-t pt-4 pb-2 space-y-3.5 shrink-0 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <div className="flex justify-between items-baseline">
            <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-600'}`}>
              Subtotal
            </span>
            <span className={`text-2xl font-bold tabular-nums ${isDark ? 'text-white' : 'text-zinc-900'}`}>
              ৳{cartTotal.toLocaleString()}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (cart.length > 0) {
                setCheckoutErrors({});
                setIsCheckoutOpen(true);
              }
            }}
            className={`w-full min-h-[48px] py-3.5 text-white text-xs font-semibold uppercase tracking-wider transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer motion-reduce:transform-none ${
              isDark
                ? 'bg-[#0055ff] hover:bg-[#0044cc] shadow-[0_3px_0_0_#002d8a] active:translate-y-[2px] active:shadow-[0_1px_0_0_#002d8a]'
                : 'bg-[#111111] hover:bg-zinc-800 shadow-[0_3px_0_0_#000000] active:translate-y-[2px] active:shadow-[0_1px_0_0_#000000]'
            }`}
            disabled={cart.length === 0}
          >
            Proceed to Checkout
          </button>
        </div>
      </div>
    </div>
  );
};
