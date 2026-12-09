import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import { toast } from 'react-toastify';
import type { Product, CartItem } from '../types';
import { cartReducer, parseStoredCart } from './cartReducer';
import type { CartState } from './cartReducer';

// ─── State ────────────────────────────────────────────────────────────────────
const STORAGE_KEY = 'Zyraluxe_cart';
const initialState: CartState = { items: [] };

function getInitialState(): CartState {
  return parseStoredCart(localStorage.getItem(STORAGE_KEY));
}

export interface AddToCartOptions {
  color?: string;
  size?: string;
  variationId?: number;
  selectedAttributes?: Record<string, string>;
  variationLabel?: string;
  variationPrice?: number;
  variationImage?: string;
  variationSku?: string;
  maxQuantity?: number | null;
}

// ─── Context ──────────────────────────────────────────────────────────────────
interface CartContextValue {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  addToCart: (product: Product, quantity?: number, color?: string, size?: string, options?: AddToCartOptions) => void;
  removeFromCart: (id: number, variationId?: number) => void;
  updateQuantity: (id: number, quantity: number, variationId?: number) => void;
  clearCart: () => void;
  isInCart: (id: number) => boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(cartReducer, initialState, getInitialState);

  // Persist to localStorage whenever cart changes
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
  }, [state.items]);

  const itemCount = state.items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = state.items.reduce((sum, i) => { const unit = (typeof i.variationPrice === 'number' && i.variationPrice > 0) ? i.variationPrice : (i.product.price || 0); return sum + unit * i.quantity; }, 0);

  const addToCart = useCallback((product: Product, quantity = 1, color?: string, size?: string, options?: AddToCartOptions) => {
    dispatch({
      type: 'ADD_ITEM',
      payload: {
        product,
        quantity,
        color: options?.color ?? color,
        size: options?.size ?? size,
        variationId: options?.variationId,
        selectedAttributes: options?.selectedAttributes,
        variationLabel: options?.variationLabel,
        variationPrice: options?.variationPrice,
        variationImage: options?.variationImage,
        variationSku: options?.variationSku,
        maxQuantity: options?.maxQuantity,
      },
    });
    toast.success(`${product.name} added to cart`);
  }, []);

  const removeFromCart = useCallback((id: number, variationId?: number) => {
    dispatch({ type: 'REMOVE_ITEM', payload: { id, variationId } });
    toast.info('Product removed from cart');
  }, []);

  const updateQuantity = useCallback((id: number, quantity: number, variationId?: number) => {
    dispatch({ type: 'UPDATE_QTY', payload: { id, quantity, variationId } });
  }, []);

  const clearCart = useCallback(() => {
    dispatch({ type: 'CLEAR_CART' });
    toast.info('Cart cleared');
  }, []);

  const value: CartContextValue = {
    items: state.items,
    itemCount,
    subtotal,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    isInCart: (id) => state.items.some((i) => i.product.id === id),
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
