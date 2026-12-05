import { describe, expect, it } from 'vitest';
import { wpProductToProduct, wpService } from './wp';

describe('wpProductToProduct', () => {
  it('maps Store API minor-unit prices, currency metadata, and media', () => {
    const product = wpProductToProduct({
      id: 101,
      name: 'Party wear Earrings',
      prices: {
        price: '15000',
        regular_price: '20000',
        currency_code: 'INR',
        currency_minor_unit: 2,
      },
      images: [{ src: 'https://example.com/earrings.jpg' }],
      categories: [{ id: 7, name: 'Earrings' }],
      average_rating: '4.5',
      review_count: 12,
      is_in_stock: true,
      short_description: '<p>Handmade party earrings</p>',
      attributes: [{ name: 'Color', terms: [{ name: 'Red' }, { name: 'Blue' }] }],
      meta_data: [
        { key: 'colors', value: '["Red","Blue"]' },
        { key: 'brand', value: 'Zyra Luxe' },
      ],
      sku: 'ZYR-101',
    });

    expect(product.price).toBe(150);
    expect(product.originalPrice).toBe(200);
    expect(product.currencyCode).toBe('INR');
    expect(product.currencyMinorUnit).toBe(2);
    expect(product.category).toBe('Earrings');
    expect(product.categoryId).toBe(7);
    expect(product.image).toBe('https://example.com/earrings.jpg');
    expect(product.inStock).toBe(true);
    expect(product.description).toBe('Handmade party earrings');
    expect(product.colors).toEqual(['Red', 'Blue']);
    expect(product.attributes).toEqual([{ label: 'Color', options: ['Red', 'Blue'] }]);
    expect(product.sku).toBe('ZYR-101');
  });

  it('leaves currency metadata undefined for legacy product payloads', () => {
    const product = wpProductToProduct({
      id: 202,
      name: 'Legacy product',
      price: '499',
      images: [],
      categories: [],
    });

    expect(product.price).toBe(499);
    expect(product.currencyCode).toBeUndefined();
    expect(product.currencyMinorUnit).toBeUndefined();
  });
});

describe('wpService.mapWpOrder', () => {
  it('maps real Woo order fields without fabricating tracking/shipping', () => {
    const order = wpService.mapWpOrder({
      id: 55,
      number: '55',
      status: 'processing',
      total: '1500.00',
      total_tax: '100.00',
      shipping_total: '0.00',
      currency: 'INR',
      date_created: '2026-03-01T10:00:00Z',
      line_items: [
        { product_id: 9, name: 'Ring', quantity: 2, price: '700.00', image: { src: 'https://img.test/ring.jpg' }, meta_data: [{ key: 'Color', value: 'Gold' }] },
      ],
    });

    expect(order.id).toBe('#55');
    expect(order.status).toBe('Ordered');
    expect(order.total).toBe(1500);
    expect(order.tax).toBe(100);
    expect(order.shipping).toBe(0);
    expect(order.currency).toBe('INR');
    expect(order.activity).toEqual([]);
    expect(order.lastSeenPlace).toBe('');
    expect(order.items[0]).toMatchObject({ name: 'Ring', image: 'https://img.test/ring.jpg', qty: 2, variant: 'Gold' });
  });

  it('keeps missing totals/shipping unknown instead of faking them', () => {
    const order = wpService.mapWpOrder({ id: 1, number: '1', status: 'pending', total: '100.00', currency: 'INR', line_items: [] });
    expect(order.shipping).toBeUndefined();
    expect(order.tax).toBeUndefined();
  });
});
