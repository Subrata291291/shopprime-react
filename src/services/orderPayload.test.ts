import { describe, expect, it } from 'vitest';
import { buildCheckoutOrderPayload } from './orderPayload';
import type { CartItem } from '../types';

const item: CartItem = {
  product: {
    id: 101,
    name: 'Party wear Earrings',
    price: 150,
    image: 'earrings.jpg',
    rating: 4.5,
    reviewCount: 12,
    category: 'Earrings',
    currencyCode: 'INR',
    currencyMinorUnit: 2,
  },
  quantity: 2,
  selectedColor: 'Red',
};

describe('buildCheckoutOrderPayload', () => {
  it('builds the zyra/v1 order payload from cart and checkout data', () => {
    const payload = buildCheckoutOrderPayload({
      items: [item],
      shippingMethod: 'Xpressbees Surface',
      shippingCost: 118.36,
      shippingAddress: {
        name: 'Jane Doe',
        address: '1 Main Street',
        city: 'Mumbai',
        postcode: '400001',
        country: 'India',
      },
      total: 418.36,
      subtotal: 300,
      tax: 0,
      email: 'jane@example.com',
      phone: '9999999999',
      paymentMethod: 'Razorpay',
      paymentBrand: 'Razorpay',
    });

    expect(payload).toMatchObject({
      shippingMethod: 'Xpressbees Surface',
      shippingCost: 118.36,
      total: 418.36,
      subtotal: 300,
      tax: 0,
      email: 'jane@example.com',
      phone: '9999999999',
      paymentMethod: 'Razorpay',
      paymentBrand: 'Razorpay',
      paymentGateway: 'razorpay',
      billingNote: 'Paid via Razorpay',
      shippingAddress: {
        name: 'Jane Doe',
        address: '1 Main Street',
        city: 'Mumbai',
        postcode: '400001',
        country: 'India',
      },
    });

    expect(payload.items).toEqual([
      {
        product: item.product,
        product_id: 101,
        quantity: 2,
        selectedColor: 'Red',
        selectedSize: undefined,
        variation_id: undefined,
        variationId: undefined,
        selectedAttributes: undefined,
        variation: undefined,
        variationLabel: undefined,
        variationPrice: undefined,
      },
    ]);
  });

  it('applies safe defaults for optional payment and tax fields', () => {
    const payload = buildCheckoutOrderPayload({
      items: [item],
      shippingMethod: 'Standard',
      shippingCost: 0,
      shippingAddress: { name: 'Guest', address: 'Address', city: 'City' },
      total: 150,
      subtotal: 150,
    });

    expect(payload.tax).toBe(0);
    expect(payload.paymentMethod).toBe('Razorpay');
    expect(payload.paymentBrand).toBe('Razorpay');
    expect(payload.paymentGateway).toBe('razorpay');
    expect(payload.billingNote).toBe('Paid via Razorpay');
  });
});
