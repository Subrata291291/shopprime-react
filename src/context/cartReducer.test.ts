import { describe, expect, it } from 'vitest';
import { cartReducer, initialCartState, parseStoredCart } from './cartReducer';
import type { Product } from '../types';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 1,
    name: 'Party wear Earrings',
    price: 150,
    image: 'earrings.jpg',
    rating: 4.5,
    reviewCount: 12,
    category: 'Earrings',
    inStock: true,
    currencyCode: 'INR',
    currencyMinorUnit: 2,
    ...overrides,
  };
}

describe('cartReducer', () => {
  it('adds a new item to an empty cart', () => {
    const state = cartReducer(initialCartState, {
      type: 'ADD_ITEM',
      payload: { product: makeProduct(), quantity: 2, color: 'Red' },
    });

    expect(state.items).toHaveLength(1);
    expect(state.items[0]).toMatchObject({ quantity: 2, selectedColor: 'Red' });
  });

  it('merges quantities for the same product variant', () => {
    const product = makeProduct();
    const first = cartReducer(initialCartState, {
      type: 'ADD_ITEM',
      payload: { product, quantity: 1, color: 'Red' },
    });
    const second = cartReducer(first, {
      type: 'ADD_ITEM',
      payload: { product, quantity: 3, color: 'Red' },
    });

    expect(second.items).toHaveLength(1);
    expect(second.items[0].quantity).toBe(4);
  });

  it('keeps different variants of the same product as separate lines', () => {
    const product = makeProduct();
    const first = cartReducer(initialCartState, {
      type: 'ADD_ITEM',
      payload: { product, quantity: 1, color: 'Red' },
    });
    const second = cartReducer(first, {
      type: 'ADD_ITEM',
      payload: { product, quantity: 1, color: 'Blue' },
    });

    expect(second.items).toHaveLength(2);
    expect(second.items.map((item) => item.selectedColor)).toEqual(['Red', 'Blue']);
  });

  it('updates the quantity of an item', () => {
    const product = makeProduct();
    const state = cartReducer(initialCartState, {
      type: 'ADD_ITEM',
      payload: { product, quantity: 1 },
    });
    const updated = cartReducer(state, {
      type: 'UPDATE_QTY',
      payload: { id: product.id, quantity: 5 },
    });

    expect(updated.items[0].quantity).toBe(5);
  });

  it('removes a single item from the cart', () => {
    const state = cartReducer(initialCartState, {
      type: 'ADD_ITEM',
      payload: { product: makeProduct(), quantity: 1 },
    });
    const removed = cartReducer(state, { type: 'REMOVE_ITEM', payload: 1 });

    expect(removed.items).toHaveLength(0);
  });

  it('clears the cart and loads a stored cart', () => {
    const product = makeProduct();
    const loaded = cartReducer(initialCartState, {
      type: 'LOAD',
      payload: [{ product, quantity: 2 }],
    });

    expect(loaded.items).toHaveLength(1);
    expect(cartReducer(loaded, { type: 'CLEAR_CART' }).items).toHaveLength(0);
  });
});

describe('parseStoredCart', () => {
  it('returns an empty cart for missing, invalid, or non-array data', () => {
    expect(parseStoredCart(null)).toEqual(initialCartState);
    expect(parseStoredCart('not json')).toEqual(initialCartState);
    expect(parseStoredCart('{"items":[]}')).toEqual(initialCartState);
  });

  it('returns stored items when the payload is an array', () => {
    const product = makeProduct();
    const parsed = parseStoredCart(JSON.stringify([{ product, quantity: 2 }]));

    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].quantity).toBe(2);
  });
});
