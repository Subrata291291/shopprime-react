import { describe, expect, it } from 'vitest';
import { wpProductToProduct } from './wp';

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
