import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiMock, authState } = vi.hoisted(() => ({
  apiMock: {
    getOrder: vi.fn(),
    getGuestOrder: vi.fn(),
    lookupGuestOrder: vi.fn(),
    createRazorpayOrder: vi.fn(),
    verifyRazorpayPayment: vi.fn(),
  },
  authState: { isLoggedIn: false },
}));

vi.mock('../../services/api', () => ({ api: apiMock }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => authState }));

import TrackOrder from './TrackOrder';

describe('TrackOrder lookup form', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.isLoggedIn = false;
    sessionStorage.clear();
  });

  it('renders tracking form on initial /track-order (no placeholder)', async () => {
    render(<MemoryRouter initialEntries={['/track-order']}><TrackOrder /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Track Your Order' })).toBeInTheDocument();
    expect(screen.getByLabelText('Order Number')).toBeInTheDocument();
    expect(screen.getByLabelText('Billing Email Address')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Track My Order/i })).toBeInTheDocument();
    expect(screen.queryByText('No order selected.')).not.toBeInTheDocument();
  });

  it('validates empty and invalid email', async () => {
    render(<MemoryRouter initialEntries={['/track-order']}><TrackOrder /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Track My Order/i }));
    expect(await screen.findByText('Enter your order number.')).toBeInTheDocument();
    expect(screen.getByText('Enter your billing email address.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Order Number'), { target: { value: '1234' } });
    fireEvent.change(screen.getByLabelText('Billing Email Address'), { target: { value: 'bad-email' } });
    fireEvent.click(screen.getByRole('button', { name: /Track My Order/i }));
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(apiMock.lookupGuestOrder).not.toHaveBeenCalled();
  });

  it('looks up guest order by order number + billing email', async () => {
    apiMock.lookupGuestOrder.mockResolvedValue({
      id: '#1234',
      rawStatus: 'processing',
      status: 'Processing',
      date: 'Mar 1, 2026',
      total: 1400,
      currency: 'INR',
      shipping: 0,
      paymentMethod: 'Razorpay',
      items: [{ id: 1, name: 'Ring', image: '', qty: 1, variant: 'Gold', price: 1400, lineTotal: 1400 }],
    });

    render(<MemoryRouter initialEntries={['/track-order']}><TrackOrder /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Order Number'), { target: { value: '1234' } });
    fireEvent.change(screen.getByLabelText('Billing Email Address'), { target: { value: 'customer@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Track My Order/i }));

    await waitFor(() => expect(apiMock.lookupGuestOrder).toHaveBeenCalledWith('1234', 'customer@example.com'));
    expect(await screen.findByText('Order details')).toBeInTheDocument();
    expect(screen.getByText('#1234')).toBeInTheDocument();
    expect(screen.getByText('Ring')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Track Another Order/i })).toBeInTheDocument();
  });

  it('shows generic not-found message for unknown order', async () => {
    apiMock.lookupGuestOrder.mockRejectedValue({ response: { status: 404, data: { message: 'Order not found.' } } });
    render(<MemoryRouter initialEntries={['/track-order']}><TrackOrder /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText('Order Number'), { target: { value: '9999' } });
    fireEvent.change(screen.getByLabelText('Billing Email Address'), { target: { value: 'nope@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Track My Order/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not find an order matching those details.');
  });
});
