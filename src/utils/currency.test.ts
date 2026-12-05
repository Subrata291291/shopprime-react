import { describe, expect, it } from 'vitest';
import { formatCurrency, formatProductPrice } from './currency';

describe('formatCurrency', () => {
  it('formats INR values with the rupee symbol and two decimals', () => {
    const formatted = formatCurrency(150, 'INR', 2);

    expect(formatted).toContain('₹');
    expect(formatted).toContain('150.00');
  });

  it('supports whole-rupee formatting for filters', () => {
    const formatted = formatCurrency(1500, 'INR', 0);

    expect(formatted).toContain('₹');
    expect(formatted).toContain('1,500');
    expect(formatted).not.toContain('.00');
  });

  it('returns a safe placeholder for invalid amounts', () => {
    expect(formatCurrency(Number.NaN)).toBe('—');
    expect(formatCurrency(Number.POSITIVE_INFINITY)).toBe('—');
  });

  it('uses product currency metadata when available', () => {
    const formatted = formatProductPrice(150, { currencyCode: 'INR', currencyMinorUnit: 2 });

    expect(formatted).toContain('₹');
    expect(formatted).toContain('150.00');
  });

  it('defaults to INR when product metadata is missing', () => {
    expect(formatProductPrice(150, null)).toContain('₹');
  });
});
