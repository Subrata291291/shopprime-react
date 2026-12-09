import { isMockMode, isStoreConfigured, isWpConfigured } from '../config';
import { mockUser, mockOrders, mockAddresses, mockPayments } from '../data/mock';
import type { MockUser, MockOrder, MockOrderItem, MockWishlistItem, MockAddress, MockPayment } from '../data/mock';
import { wpService } from './wp';
import type { ShopFilters } from '../types';

export type User = MockUser;
export type Order = MockOrder;
export type WishlistItem = MockWishlistItem;
export type Address = MockAddress;
export type Payment = MockPayment;

function delay<T>(data: T): Promise<T> {
  return new Promise((res) => setTimeout(() => res(data), 200));
}

export const api = {
  // ─── Products ──────────────────────────────────────────────────────
  getProducts: async (filters?: Partial<ShopFilters>) => {
    if (!isStoreConfigured()) return [];
    return wpService.getProducts(filters);
  },

  getCategories: async () => {
    if (!isStoreConfigured()) return [];
    return wpService.getCategories();
  },

  getBrands: async () => {
    if (!isStoreConfigured()) return [];
    return wpService.getBrands();
  },

  getProduct: async (id: number) => {
    if (!isStoreConfigured()) return null;
    return wpService.getProduct(id);
  },

  getRelatedProducts: async (id: number, limit = 5) => {
    if (!isStoreConfigured()) return [];
    return wpService.getRelatedProducts(id, limit);
  },

  // ─── Auth / User ────────────────────────────────────────────────────
  login: async (username: string, password: string) => {
    if (isMockMode()) return delay({ token: 'mock-token', user: mockUser });
    if (!isWpConfigured()) throw new Error('Zyraluxe authentication API is not configured.');
    return wpService.login(username, password);
  },

  register: async (username: string, email: string, password: string) => {
    if (isMockMode()) return delay({ token: 'mock-token', user: { ...mockUser, name: username, email } });
    if (!isWpConfigured()) throw new Error('Zyraluxe authentication API is not configured.');
    return wpService.register(username, email, password);
  },

  getUser: async (): Promise<User> => {
    if (isMockMode()) return delay(mockUser);
    if (!isWpConfigured()) throw new Error('Zyraluxe authentication API is not configured.');
    return wpService.getCurrentUser();
  },

  updateProfile: async (name: string) => {
    if (isMockMode()) return { token: 'mock-token', user: mockUser };
    return wpService.updateProfile(name);
  },

  changePassword: async (currentPassword: string, newPassword: string, confirmPassword: string) => {
    if (isMockMode()) return { token: 'mock-token', user: mockUser };
    return wpService.changePassword(currentPassword, newPassword, confirmPassword);
  },

  forgotPassword: async (email: string) => {
    if (isMockMode()) return { success: true, message: 'If the account exists, a password reset email has been sent.' };
    if (!isWpConfigured()) throw new Error('Zyraluxe authentication API is not configured.');
    return wpService.forgotPassword(email);
  },

  resetPassword: async (key: string, login: string, password: string, confirmPassword: string) => {
    if (isMockMode()) return { success: true, message: 'Password has been reset successfully. You can now sign in.' };
    if (!isWpConfigured()) throw new Error('Zyraluxe authentication API is not configured.');
    return wpService.resetPassword(key, login, password, confirmPassword);
  },

  logout: async (): Promise<void> => {
    if (isMockMode()) return delay(undefined);
    await wpService.logout();
  },

  // ─── Orders ─────────────────────────────────────────────────────────
  getOrders: async (): Promise<Order[]> => {
    if (isMockMode()) return delay(mockOrders);
    if (!isWpConfigured()) return [];
    return wpService.getOrders();
  },

  getOrder: async (orderId: string): Promise<Order | undefined> => {
    if (isMockMode()) return delay(mockOrders.find((o) => o.id === orderId));
    if (!isWpConfigured()) return undefined;
    return wpService.getOrder(orderId);
  },

  getGuestOrder: async (orderId: string, accessToken: string): Promise<Order | undefined> => {
    if (isMockMode()) return delay(mockOrders.find((o) => o.id === orderId));
    if (!isWpConfigured()) return undefined;
    return wpService.getGuestOrder(orderId, accessToken);
  },

  lookupGuestOrder: async (orderId: string, billingEmail: string): Promise<Order | undefined> => {
    if (isMockMode()) {
      const id = String(orderId).replace('#', '').trim();
      return delay(mockOrders.find((o) => String(o.id).replace('#', '').trim() === id));
    }
    if (!isWpConfigured()) return undefined;
    return wpService.lookupGuestOrder(orderId, billingEmail);
  },

  validateCoupon: async (payload: { couponCode: string; items: any[]; email?: string }) => {
    if (isMockMode()) {
      const code = String(payload.couponCode || '').trim().toUpperCase();
      if (!code) throw new Error('Please enter a coupon code.');
      if (code === 'WELCOME10' || code === 'PRIME10') {
        const subtotal = (payload.items || []).reduce((sum: number, item: any) => {
          const price = (typeof item?.variationPrice === 'number' && item.variationPrice > 0) ? item.variationPrice : (item?.product?.price || 0);
          return sum + (price * (Number(item?.quantity) || 1));
        }, 0);
        const discount = Math.round(subtotal * 0.10 * 100) / 100;
        return delay({
          valid: true,
          message: 'Coupon applied successfully.',
          coupon: { code, discount_type: 'percent', amount: 10 },
          discount_total: discount.toFixed(2),
          total: (subtotal - discount).toFixed(2),
        });
      }
      throw new Error('Coupon code is not valid.');
    }
    if (!isWpConfigured()) throw new Error('Zyraluxe coupon API is not configured.');
    return wpService.validateCoupon(payload);
  },

  createOrder: async (orderData: any) => {
    if (isMockMode()) {
      const normalizeItem = (item: any): MockOrderItem => ({
        id: typeof item.id === 'number' ? item.id : item.product?.id ?? Date.now(),
        name: item.name ?? item.product?.name ?? 'Product',
        image: item.image ?? item.product?.image ?? '',
        qty: item.qty ?? item.quantity ?? 1,
        variant: item.variant ?? item.selectedColor ?? 'Standard',
        price: item.price ?? item.product?.price ?? 0,
      });

      const newOrder: MockOrder = {
        id: `SP-${Math.floor(100000 + Math.random() * 900000)}`,
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        estimatedDelivery: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        total: orderData.total ?? 0,
        subtotal: orderData.subtotal ?? 0,
        shipping: orderData.shipping ?? orderData.shippingCost ?? 'FREE',
        shippingMethod: orderData.shippingMethod ?? ((orderData.shippingCost ?? 0) > 0 ? 'Express Delivery' : 'Standard Shipping'),
        tax: orderData.tax ?? 0,
        paymentMethod: orderData.paymentMethod ?? 'Credit / Debit Card',
        paymentBrand: orderData.paymentBrand ?? 'Card',
        billingNote: orderData.billingNote ?? `Paid via ${orderData.paymentBrand ?? 'Card'}`,
        shippingAddress: orderData.shippingAddress ?? {
          name: orderData.name ?? 'Guest User',
          address: orderData.address ?? 'Guest Address',
          city: orderData.city ?? 'City',
          country: orderData.country ?? 'United States',
        },
        status: orderData.status ?? 'Payment Pending',
        items: Array.isArray(orderData.items) ? orderData.items.map(normalizeItem) : [],
        lastSeenPlace: 'Order received at warehouse',
        lastSeenTime: 'Just now',
        activity: [
          { time: 'Just now', desc: 'Order confirmed and received', type: 'primary', icon: 'bi-check-lg' },
          { time: 'Packing', desc: 'Your order is being packed', type: 'secondary', icon: 'bi-box-seam' },
          { time: 'Ready for dispatch', desc: 'Shipment will leave soon', type: 'secondary', icon: 'bi-truck' },
        ],
      };

      mockOrders.unshift(newOrder);
      return delay(newOrder);
    }

    if (!isWpConfigured()) throw new Error('Zyraluxe order API is not configured.');
    return wpService.createOrder(orderData);
  },

  createRazorpayOrder: async (orderId: number, paymentToken?: string) => {
    if (isMockMode() || !isWpConfigured()) throw new Error('Razorpay is unavailable without the live Zyraluxe API.');
    return wpService.createRazorpayOrder(orderId, paymentToken);
  },

  verifyRazorpayPayment: async (orderId: number, paymentToken: string | undefined, payment: any) => {
    if (isMockMode() || !isWpConfigured()) throw new Error('Razorpay is unavailable without the live Zyraluxe API.');
    return wpService.verifyRazorpayPayment(orderId, paymentToken, payment);
  },

  // ─── Customer Data ──────────────────────────────────────────────────
  getWishlist: async (): Promise<WishlistItem[]> => {
    if (isMockMode()) return delay([]);
    if (!isWpConfigured()) return [];
    return wpService.getWishlist();
  },

  getAddresses: async (): Promise<Address[]> => {
    if (isMockMode()) return delay(mockAddresses);
    if (!isWpConfigured()) return [];
    return wpService.getAddresses();
  },

  createAddress: async (payload: any): Promise<Address[]> => {
    if (isMockMode()) return delay(mockAddresses);
    if (!isWpConfigured()) throw new Error('Address API is not configured.');
    return wpService.createAddress(payload);
  },

  updateAddress: async (id: string | number, payload: any): Promise<Address[]> => {
    if (isMockMode()) return delay(mockAddresses);
    if (!isWpConfigured()) throw new Error('Address API is not configured.');
    return wpService.updateAddress(id, payload);
  },

  deleteAddress: async (id: string | number, replacementId?: string | number): Promise<Address[]> => {
    if (isMockMode()) return delay(mockAddresses);
    if (!isWpConfigured()) throw new Error('Address API is not configured.');
    return wpService.deleteAddress(id, replacementId);
  },

  setDefaultAddress: async (id: string | number, type: 'billing' | 'shipping' | 'both' = 'shipping'): Promise<Address[]> => {
    if (isMockMode()) return delay(mockAddresses);
    if (!isWpConfigured()) throw new Error('Address API is not configured.');
    return wpService.setDefaultAddress(id, type);
  },

  getPayments: async (): Promise<Payment[]> => {
    if (isMockMode()) return delay(mockPayments);
    if (!isWpConfigured()) return [];
    return wpService.getPayments();
  },
};
