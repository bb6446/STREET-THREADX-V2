
import React from 'react';
import { ShoppingBag } from 'lucide-react';
import { CartItem } from '../types';

interface CartDrawerProps {
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  cart: CartItem[];
  removeFromCart: (productId: string, size: string, color?: string) => void;
  cartTotal: number;
  setIsCheckoutOpen: (open: boolean) => void;
  setCheckoutErrors: (errors: any) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isCartOpen,
  setIsCartOpen,
  cart,
  removeFromCart,
  cartTotal,
  setIsCheckoutOpen,
  setCheckoutErrors
}) => {
  if (!isCartOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex justify-end">
      <div className="absolute inset-0 bg-black/50 dark:bg-black/80 backdrop-blur-sm animate-in fade-in duration-300" onClick={() => setIsCartOpen(false)}></div>
      <div className="relative w-full max-w-md bg-white dark:bg-[#0a0a0a] text-zinc-900 dark:text-white h-[100dvh] shadow-2xl border-l border-zinc-200 dark:border-zinc-800 flex flex-col p-5 sm:p-8 pb-safe space-y-5 sm:space-y-6 animate-in slide-in-from-right duration-300">
        <div className="flex justify-between items-center z-10 pb-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <ShoppingBag size={18} className="text-zinc-900 dark:text-white" />
            <h2 className="text-xl font-bold tracking-tight">Shopping Bag</h2>
          </div>
          <button
            type="button"
            onClick={() => setIsCartOpen(false)}
            aria-label="Close bag"
            className="w-11 h-11 flex items-center justify-center rounded-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4">
          {cart.map(item => (
            <div key={`${item.id}-${item.selectedSize}-${item.selectedColor}`} className="flex gap-4 p-3.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50">
              <div className="w-20 h-24 bg-[#F7F7F7] dark:bg-black border border-zinc-200 dark:border-zinc-800 shrink-0 overflow-hidden">
                <img loading="lazy" src={item.images[0]} className="w-full h-full object-cover" alt={item.name} referrerPolicy="no-referrer" />
              </div>
              <div className="flex-1 flex flex-col justify-between min-w-0">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-900 dark:text-white truncate">{item.name}</h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Size: {item.selectedSize}{item.selectedColor ? ` · ${item.selectedColor}` : ''} · Qty: {item.quantity}
                  </p>
                </div>
                <div className="flex justify-between items-center pt-2">
                  <span className="text-sm font-bold tabular-nums text-zinc-900 dark:text-white">৳{(item.price * item.quantity).toLocaleString()}</span>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id, item.selectedSize, item.selectedColor)}
                    className="min-h-[40px] px-2 -mr-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}

          {cart.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full space-y-5 py-12">
              <div className="w-20 h-20 bg-[#FAEDEB] dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                <ShoppingBag className="w-8 h-8 text-zinc-500 dark:text-zinc-400" strokeWidth={1.5} />
              </div>
              <div className="text-center space-y-1.5">
                <h3 className="text-base font-bold text-zinc-900 dark:text-white">Your bag is empty</h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-[220px] mx-auto leading-relaxed">
                  Explore our latest T-shirts, hoodies, and essentials to start building your look.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                className="min-h-[44px] bg-[#111111] dark:bg-white text-white dark:text-black text-xs font-semibold px-7 py-3 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-zinc-200 dark:border-zinc-800 pt-5 pb-2 space-y-4">
          <div className="flex justify-between items-baseline">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Subtotal</span>
            <span className="text-2xl font-bold tabular-nums text-zinc-900 dark:text-white">৳{cartTotal.toLocaleString()}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (cart.length > 0) {
                setCheckoutErrors({});
                setIsCheckoutOpen(true);
              }
            }}
            className="w-full min-h-[48px] py-4 bg-[#111111] dark:bg-[#0055ff] text-white text-xs font-semibold uppercase tracking-wider hover:bg-zinc-800 dark:hover:bg-[#0044cc] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            disabled={cart.length === 0}
          >
            Proceed to Checkout
          </button>
        </div>
      </div>
    </div>
  );
};
