import type { CartItem } from '../types';

export interface CheckoutShippingAddress {
  name: string;
  address: string;
  city: string;
  postcode?: string;
  country?: string;
}

export interface CheckoutOrderPayloadInput {
  items: CartItem[];
  shippingMethod: string;
  shippingCost: number;
  shippingAddress: CheckoutShippingAddress;
  total: number;
  subtotal: number;
  tax?: number;
  email?: string;
  phone?: string;
  paymentMethod?: string;
  paymentBrand?: string;
  billingNote?: string;
  couponCode?: string;
  discountTotal?: number;
}

/**
 * Builds the payload sent to `zyra/v1/orders`.
 *
 * The server recalculates product, shipping, and tax totals; the client values are
 * kept in the payload for the order summary and backwards compatibility.
 */
export function buildCheckoutOrderPayload(input: CheckoutOrderPayloadInput): Record<string, unknown> {
  return {
    items: input.items.map((item) => ({
      product: item.product,
      product_id: item.product.id,
      quantity: item.quantity,
      selectedColor: item.selectedColor,
      selectedSize: item.selectedSize,
      variation_id: item.variationId,
      variationId: item.variationId,
      selectedAttributes: item.selectedAttributes,
      variation: item.selectedAttributes,
      variationLabel: item.variationLabel,
      variationPrice: item.variationPrice,
    })),
    shippingMethod: input.shippingMethod,
    shippingCost: input.shippingCost,
    shippingAddress: input.shippingAddress,
    total: input.total,
    subtotal: input.subtotal,
    tax: input.tax ?? 0,
    email: input.email,
    phone: input.phone,
    paymentMethod: input.paymentMethod ?? 'Razorpay',
    paymentBrand: input.paymentBrand ?? 'Razorpay',
    paymentGateway: 'razorpay',
    billingNote: input.billingNote ?? `Paid via ${input.paymentBrand ?? 'Razorpay'}`,
    coupon_code: input.couponCode || '',
    couponCode: input.couponCode || '',
    discount_total: input.discountTotal ?? 0,
  };
}
