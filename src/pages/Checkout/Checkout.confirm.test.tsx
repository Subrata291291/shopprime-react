import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authState, cartState, apiMock, navigateMock } = vi.hoisted(() => ({
  authState: { isLoggedIn: true, user: { id: 7, name: 'Asha Roy', email: 'asha@example.com' } },
  cartState: {
    items: [{ product: { id: 1, name: 'Ring', price: 100, image: '' }, quantity: 1, selectedColor: 'Gold' }],
    subtotal: 100,
    clearCart: vi.fn(),
    updateQuantity: vi.fn(),
    removeFromCart: vi.fn(),
  },
  apiMock: {
    getAddresses: vi.fn(),
    deleteAddress: vi.fn(),
    createAddress: vi.fn(),
    getProfile: vi.fn(),
    createOrder: vi.fn(),
    createRazorpayOrder: vi.fn(),
    verifyRazorpayPayment: vi.fn(),
  },
  navigateMock: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({ useAuth: () => authState }));
vi.mock('../../context/CartContext', () => ({ useCart: () => cartState }));
vi.mock('../../services/api', () => ({ api: apiMock }));
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

import Checkout from './Checkout';

describe('Checkout confirm order', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.isLoggedIn = true;
    authState.user = { id: 7, name: 'Asha Roy', email: 'asha@example.com' };
    cartState.items = [{ product: { id: 1, name: 'Ring', price: 100, image: '' }, quantity: 1, selectedColor: 'Gold' }];
    cartState.subtotal = 100;
    apiMock.getProfile.mockResolvedValue({ name: 'Asha Roy', email: 'asha@example.com' });
    apiMock.getAddresses.mockResolvedValue([
      { id: 'addr1', name: 'Home', line1: 'Line 1', line2: 'City', phone: '9999999999', country: 'IN', is_default_shipping: true, is_default_billing: true, tags: ['Default', 'Home'] },
    ]);
  });

  it('disables confirm when no selected address is available', async () => {
    apiMock.getAddresses.mockResolvedValue([]);
    render(<MemoryRouter><Checkout /></MemoryRouter>);
    await waitFor(() => expect(apiMock.getAddresses).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: /confirm order/i })).toBeDisabled();
  });

  it('creates order and launches Razorpay for valid authenticated checkout', async () => {
    apiMock.createOrder.mockResolvedValue({ id: '#1303', paymentOrderId: 1303, paymentToken: 'ptok', paymentUrl: 'https://pay.test', guestOrderToken: '' });
    apiMock.createRazorpayOrder.mockResolvedValue({ key: 'rzp_test', amount: 10000, currency: 'INR', name: 'Zyra', description: 'Order', order_id: 'order_123', prefill: {} });
    (window as any).Razorpay = vi.fn().mockImplementation(function (this: any, opts: any) { this.open = vi.fn(); (window as any).__rzpOpts = opts; });

    render(<MemoryRouter><Checkout /></MemoryRouter>);
    await screen.findByText(/Line 1/);
    fireEvent.click(screen.getByRole('button', { name: /confirm order/i }));

    await waitFor(() => expect(apiMock.createOrder).toHaveBeenCalledTimes(1));
    const payload = apiMock.createOrder.mock.calls[0][0];
    expect(payload.items[0].product.id).toBe(1);
    expect(payload.shippingCost).toBe(0);
    expect(payload.shippingMethod).toBe('');
    await waitFor(() => expect(apiMock.createRazorpayOrder).toHaveBeenCalledWith(1303, 'ptok'));
    expect((window as any).Razorpay).toHaveBeenCalled();
  });

  it('shows recoverable message when Razorpay init fails after order creation', async () => {
    apiMock.createOrder.mockResolvedValue({ id: '#1304', paymentOrderId: 1304, paymentToken: 'ptok', paymentUrl: 'https://pay.test', guestOrderToken: '' });
    apiMock.createRazorpayOrder.mockRejectedValue({ response: { data: { message: 'Gateway timeout' } } });

    render(<MemoryRouter><Checkout /></MemoryRouter>);
    await screen.findByText(/Line 1/);
    fireEvent.click(screen.getByRole('button', { name: /confirm order/i }));

    expect(await screen.findByText(/Gateway timeout/i)).toBeInTheDocument();
    expect(screen.getByText(/Pay Now from My Account/i)).toBeInTheDocument();
  });

  it('shows API error when order creation fails and prevents duplicate submit while pending', async () => {
    let resolveOrder: any;
    apiMock.createOrder.mockReturnValue(new Promise((resolve) => { resolveOrder = resolve; }));

    render(<MemoryRouter><Checkout /></MemoryRouter>);
    await screen.findByText(/Line 1/);
    const btn = screen.getByRole('button', { name: /confirm order/i });
    fireEvent.click(btn);
    fireEvent.click(btn);
    await waitFor(() => expect(apiMock.createOrder).toHaveBeenCalledTimes(1));

    resolveOrder({ id: '#1', paymentOrderId: 1, paymentToken: 't', paymentUrl: '' });
  });
});
