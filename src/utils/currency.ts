import type { Product } from '../types';

export const DEFAULT_CURRENCY_CODE = 'INR';
export const DEFAULT_CURRENCY_MINOR_UNIT = 2;

type CurrencyMetadata = Pick<Product, 'currencyCode' | 'currencyMinorUnit'>;

export function formatCurrency(
  amount: number,
  currencyCode: string = DEFAULT_CURRENCY_CODE,
  minorUnit: number = DEFAULT_CURRENCY_MINOR_UNIT
): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '—';

  const code = (currencyCode || DEFAULT_CURRENCY_CODE).toUpperCase();
  const fractionDigits = Number.isInteger(minorUnit) && minorUnit >= 0
    ? Math.min(minorUnit, 3)
    : DEFAULT_CURRENCY_MINOR_UNIT;

  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(value);
  } catch {
    return `₹${value.toFixed(fractionDigits)}`;
  }
}

export function formatProductPrice(amount: number, product?: CurrencyMetadata | null): string {
  return formatCurrency(
    amount,
    product?.currencyCode || DEFAULT_CURRENCY_CODE,
    product?.currencyMinorUnit ?? DEFAULT_CURRENCY_MINOR_UNIT
  );
}
