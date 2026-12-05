import { describe, expect, it } from 'vitest';
import { wpProductToProduct, wpService, mapStatus, canPayOrder, normalizeAddressEntry } from './wp';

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

describe('order status mapping', () => {
  it('maps real Woo statuses and pay eligibility', () => {
    expect(mapStatus('pending')).toBe('Payment Pending');
    expect(mapStatus('processing')).toBe('Processing');
    expect(mapStatus('on-hold')).toBe('On Hold');
    expect(mapStatus('completed')).toBe('Completed');
    expect(mapStatus('failed')).toBe('Failed');
    expect(mapStatus('cancelled')).toBe('Cancelled');
    expect(mapStatus('refunded')).toBe('Refunded');
    expect(canPayOrder('pending')).toBe(true);
    expect(canPayOrder('processing')).toBe(false);
    expect(canPayOrder('failed')).toBe(false);
    expect(canPayOrder('completed')).toBe(false);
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
    expect(order.status).toBe('Processing');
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


  it('maps string line-item image URL (plugin shape) and preserves order data', () => {
    const order = wpService.mapWpOrder({
      id: 1303,
      number: '1303',
      status: 'pending',
      payment_url: 'https://example.com/pay',
      currency: 'INR',
      date_created: '2026-03-01T00:00:00Z',
      line_items: [
        { product_id: 9, name: 'Ring', quantity: 2, price: '700.00', total: '1400.00', image: 'https://img.test/ring.jpg', meta_data: [{ key: 'Color', value: 'Gold' }] },
      ],
    } as any);
    expect(order.id).toBe('#1303');
    expect(order.status).toBe('Payment Pending');
    expect(order.paymentUrl).toBe('https://example.com/pay');
    expect(order.items[0]).toMatchObject({ id: 9, name: 'Ring', image: 'https://img.test/ring.jpg', qty: 2, variant: 'Gold', price: 700, lineTotal: 1400 });
  });

  it('maps variation/object image shapes and missing image safely', () => {
    const order = wpService.mapWpOrder({
      id: 2, number: '2', status: 'processing', currency: 'INR', total: '100.00', line_items: [
        { product_id: 11, name: 'Variant Ring', quantity: 1, price: '100.00', image: { src: 'https://img.test/variant.jpg' }, meta_data: [] },
        { product_id: 12, name: 'No Image Product', quantity: 1, price: '50.00', image: '', meta_data: [] },
        { product_id: 13, name: 'False Image', quantity: 1, price: '50.00', image: false, meta_data: [] },
      ],
    } as any);
    expect(order.items[0].image).toBe('https://img.test/variant.jpg');
    expect(order.items[0].name).toBe('Variant Ring');
    expect(order.items[1].image).toBe('');
    expect(order.items[2].image).toBe('');
  });

});

describe('address normalization', () => {
  it('maps complete address response and preserves structured fields', () => {
    const addr = normalizeAddressEntry({
      id: 'addr_1',
      name: 'Subrata Halder',
      phone: '7001906952',
      address_1: 'Kolkata Anandapally 3rd Lane',
      address_2: 'Burdwan',
      city: 'Kolkata',
      state: 'West Bengal',
      postcode: '713103',
      country: 'India',
      is_default_shipping: true,
      is_default_billing: false,
      label: 'Home',
    } as any);

    expect(addr.id).toBe('addr_1');
    expect(addr.name).toBe('Subrata Halder');
    expect(addr.phone).toBe('7001906952');
    expect(addr.address_1).toBe('Kolkata Anandapally 3rd Lane');
    expect(addr.address_2).toBe('Burdwan');
    expect(addr.city).toBe('Kolkata');
    expect(addr.state).toBe('West Bengal');
    expect(addr.postcode).toBe('713103');
    expect(addr.country).toBe('India');
    expect(addr.line1).toBe('Kolkata Anandapally 3rd Lane');
    expect(addr.line2).toContain('Burdwan');
    expect(addr.line2).toContain('713103');
    expect(addr.is_default_shipping).toBe(true);
  });

  it('handles optional address line 2 and missing optional fields safely', () => {
    const addr = normalizeAddressEntry({
      id: 'addr_2',
      name: 'Asha Roy',
      phone: '9999999999',
      address_1: '12 Park Street',
      address_2: '',
      city: 'Kolkata',
      state: 'WB',
      postcode: '700016',
      country: 'India',
      is_default_shipping: false,
      is_default_billing: false,
    } as any);

    expect(addr.address_1).toBe('12 Park Street');
    expect(addr.address_2).toBe('');
    expect(addr.city).toBe('Kolkata');
    expect(addr.state).toBe('WB');
    expect(addr.postcode).toBe('700016');
    expect(addr.line1).toBe('12 Park Street');
    expect(addr.line2).not.toContain('undefined');
  });

  it('supports legacy line1/line2-only entries', () => {
    const addr = normalizeAddressEntry({ id: 'legacy', name: 'Legacy', line1: 'Old Street', line2: 'Old City', country: 'IN', phone: '1' } as any);
    expect(addr.line1).toBe('Old Street');
    expect(addr.line2).toBe('Old City');
    expect(addr.country).toBe('IN');
  });
});
