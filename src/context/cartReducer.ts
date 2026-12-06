import type { CartItem } from '../types';

// ─── State ────────────────────────────────────────────────────────────────────
export interface CartState {
  items: CartItem[];
}

export const initialCartState: CartState = { items: [] };

const normalizeAttributes = (attrs?: Record<string, string>) => {
  if (!attrs) return '';
  return Object.keys(attrs)
    .sort()
    .map((k) => `${k}:${attrs[k]}`)
    .join('|');
};

export const getCartLineKey = (
  item: Pick<CartItem, 'product' | 'selectedColor' | 'selectedSize' | 'variationId' | 'selectedAttributes'>
) => {
  const variationPart = item.variationId ? `v:${item.variationId}` : 'v:0';
  const attrs = normalizeAttributes(item.selectedAttributes);
  const color = item.selectedColor || '';
  const size = item.selectedSize || '';
  return `${item.product.id}::${variationPart}::${attrs}::${color}::${size}`;
};

// ─── Actions ──────────────────────────────────────────────────────────────────
export type CartAction =
  | {
      type: 'ADD_ITEM';
      payload: {
        product: CartItem['product'];
        quantity?: number;
        color?: string;
        size?: string;
        variationId?: number;
        selectedAttributes?: Record<string, string>;
        variationLabel?: string;
        variationPrice?: number;
        variationImage?: string;
        variationSku?: string;
        maxQuantity?: number | null;
      };
    }
  | { type: 'REMOVE_ITEM'; payload: number | { id: number; variationId?: number; lineKey?: string } }
  | { type: 'UPDATE_QTY'; payload: { id: number; quantity: number; variationId?: number; lineKey?: string } }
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
      const {
        product,
        quantity = 1,
        color,
        size,
        variationId,
        selectedAttributes,
        variationLabel,
        variationPrice,
        variationImage,
        variationSku,
        maxQuantity,
      } = action.payload;
      const nextItem: CartItem = {
        product,
        quantity,
        selectedColor: color,
        selectedSize: size,
        variationId,
        selectedAttributes,
        variationLabel,
        variationPrice,
        variationImage,
        variationSku,
        maxQuantity,
      };
      const key = getCartLineKey(nextItem);
      const existing = state.items.find((item) => getCartLineKey(item) === key);
      if (existing) {
        return {
          items: state.items.map((item) =>
            getCartLineKey(item) === key
              ? {
                  ...item,
                  quantity: item.quantity + quantity,
                  variationPrice: variationPrice ?? item.variationPrice,
                  variationImage: variationImage ?? item.variationImage,
                  variationSku: variationSku ?? item.variationSku,
                  maxQuantity: maxQuantity ?? item.maxQuantity,
                  variationLabel: variationLabel ?? item.variationLabel,
                  selectedAttributes: selectedAttributes ?? item.selectedAttributes,
                }
              : item
          ),
        };
      }
      return {
        items: [...state.items, nextItem],
      };
    }

    case 'REMOVE_ITEM': {
      const payload = typeof action.payload === 'number' ? { id: action.payload } : action.payload;
      return {
        items: state.items.filter((item) => {
          if (payload.lineKey) return getCartLineKey(item) !== payload.lineKey;
          if (payload.variationId) {
            return !(item.product.id === payload.id && item.variationId === payload.variationId);
          }
          return item.product.id !== payload.id;
        }),
      };
    }

    case 'UPDATE_QTY':
      return {
        items: state.items.map((item) => {
          const matches = action.payload.lineKey
            ? getCartLineKey(item) === action.payload.lineKey
            : action.payload.variationId
              ? item.product.id === action.payload.id && item.variationId === action.payload.variationId
              : item.product.id === action.payload.id;
          return matches ? { ...item, quantity: action.payload.quantity } : item;
        }),
      };

    case 'CLEAR_CART':
      return { items: [] };

    default:
      return state;
  }
}
