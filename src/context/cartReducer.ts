import type { CartItem } from '../types';

// ─── State ────────────────────────────────────────────────────────────────────
export interface CartState {
  items: CartItem[];
}

export const initialCartState: CartState = { items: [] };

// ─── Actions ──────────────────────────────────────────────────────────────────
export type CartAction =
  | { type: 'ADD_ITEM'; payload: { product: CartItem['product']; quantity?: number; color?: string; size?: string } }
  | { type: 'REMOVE_ITEM'; payload: number }
  | { type: 'UPDATE_QTY'; payload: { id: number; quantity: number } }
  | { type: 'CLEAR_CART' }
  | { type: 'LOAD'; payload: CartItem[] };

export function parseStoredCart(raw: string | null): CartState {
  if (!raw) return initialCartState;

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? { items: parsed } : initialCartState;
  } catch {
    return initialCartState;
  }
}

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'LOAD':
      return { items: action.payload };

    case 'ADD_ITEM': {
      const { product, quantity = 1, color, size } = action.payload;
      const existing = state.items.find(
        (item) => item.product.id === product.id && item.selectedColor === color && item.selectedSize === size
      );
      if (existing) {
        return {
          items: state.items.map((item) =>
            item.product.id === product.id && item.selectedColor === color && item.selectedSize === size
              ? { ...item, quantity: item.quantity + quantity }
              : item
          ),
        };
      }
      return {
        items: [...state.items, { product, quantity, selectedColor: color, selectedSize: size }],
      };
    }

    case 'REMOVE_ITEM':
      return { items: state.items.filter((item) => item.product.id !== action.payload) };

    case 'UPDATE_QTY':
      return {
        items: state.items.map((item) =>
          item.product.id === action.payload.id ? { ...item, quantity: action.payload.quantity } : item
        ),
      };

    case 'CLEAR_CART':
      return { items: [] };

    default:
      return state;
  }
}
