import React from 'react';
import { Minus, Plus, ShoppingBag } from 'lucide-react';
import { CartItem } from '../types';
import { useTheme } from '../hooks/useTheme';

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
  if (!isCartOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex justify-end">
      <div className="absolute inset-0 bg-black/50 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-300" onClick={() => setIsCartOpen(false)}></div>
      <div
        className={`relative w-full max-w-md h-[100dvh] shadow-2xl border-l flex flex-col p-5 sm:p-8 pb-safe space-y-5 sm:space-y-6 animate-in slide-in-from-right duration-300 ${
          isDark
            ? 'bg-[#0a0a0a] text-white border-zinc-800'
            : 'bg-white text-zinc-900 border-zinc-200'
        }`}
      >
        <div className={`flex justify-between items-center z-10 pb-4 border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <div className="flex items-center gap-2.5">
            <ShoppingBag size={18} className={isDark ? 'text-white' : 'text-zinc-900'} />
            <h2 className="text-xl font-bold tracking-tight">Shopping Bag</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Close bag"
            className={`w-11 h-11 flex items-center justify-center rounded-sm transition-colors cursor-pointer ${
              isDark
                ? 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                : 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4">
          {cart.map(item => (
            <div
              key={`${item.id}-${item.selectedSize}-${item.selectedColor}`}
              className={`flex gap-4 p-3.5 border ${
                isDark
                  ? 'border-zinc-800 bg-zinc-900/60'
                  : 'border-zinc-200 bg-zinc-50/80'
              }`}
            >
              <div className={`w-20 h-24 border shrink-0 overflow-hidden ${isDark ? 'bg-black border-zinc-800' : 'bg-[#F7F7F7] border-zinc-200'}`}>
                <img loading="lazy" src={item.images[0]} className="w-full h-full object-cover" alt={item.name} referrerPolicy="no-referrer" />
              </div>
              <div className="flex-1 flex flex-col justify-between min-w-0">
                <div>
                  <h4 className={`text-sm font-semibold truncate ${isDark ? 'text-white' : 'text-zinc-900'}`}>{item.name}</h4>
                  <p className={`text-xs mt-1 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    Size: {item.selectedSize}{item.selectedColor ? ` · ${item.selectedColor}` : ''}
                  </p>
                </div>
                <div className="flex justify-between items-center gap-2 pt-2">
                  <div className="flex items-center gap-2">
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
                          className={`w-8 h-8 flex items-center justify-center transition-colors cursor-pointer ${
                            isDark ? 'text-zinc-300 hover:text-white hover:bg-zinc-900' : 'text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100'
                          }`}
                        >
                          <Minus size={12} />
                        </button>
                        <span className="w-7 text-center text-xs font-mono font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.selectedSize, item.selectedColor, 1)}
                          aria-label={`Increase quantity of ${item.name}`}
                          className={`w-8 h-8 flex items-center justify-center transition-colors cursor-pointer ${
                            isDark ? 'text-zinc-300 hover:text-white hover:bg-zinc-900' : 'text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100'
                          }`}
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    ) : (
                      <span className={`text-xs font-mono ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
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
                    className={`min-h-[36px] px-2 -mr-2 text-xs font-semibold hover:underline cursor-pointer ${
                      isDark ? 'text-rose-400' : 'text-rose-600'
                    }`}
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}

          {cart.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full space-y-5 py-12">
              <div
                className={`w-20 h-20 border flex items-center justify-center ${
                  isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-[#FAEDEB] border-zinc-200'
                }`}
              >
                <ShoppingBag className={`w-8 h-8 ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`} strokeWidth={1.5} />
              </div>
              <div className="text-center space-y-1.5">
                <h3 className={`text-base font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>Your bag is empty</h3>
                <p className={`text-xs max-w-[220px] mx-auto leading-relaxed ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>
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

        <div className={`border-t pt-5 pb-2 space-y-4 ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <div className="flex justify-between items-baseline">
            <span className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>Subtotal</span>
            <span className={`text-2xl font-bold tabular-nums ${isDark ? 'text-white' : 'text-zinc-900'}`}>৳{cartTotal.toLocaleString()}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (cart.length > 0) {
                setCheckoutErrors({});
                setIsCheckoutOpen(true);
              }
            }}
            className={`w-full min-h-[48px] py-4 text-white text-xs font-semibold uppercase tracking-wider transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer motion-reduce:transform-none ${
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
