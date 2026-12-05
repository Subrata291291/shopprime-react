import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiMock, authState } = vi.hoisted(() => ({
  apiMock: {
    getOrder: vi.fn(),
    getGuestOrder: vi.fn(),
    createRazorpayOrder: vi.fn(),
    verifyRazorpayPayment: vi.fn(),
  },
  authState: { isLoggedIn: true },
}));

vi.mock('../../services/api', () => ({ api: apiMock }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => authState }));

import TrackOrder from './TrackOrder';

describe('TrackOrder product images', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.isLoggedIn = true;
  });

  it('renders actual product image URL and keeps order data unchanged', async () => {
    apiMock.getOrder.mockResolvedValue({
      id: '#1303',
      status: 'Payment Pending',
      rawStatus: 'pending',
      paymentMethod: 'razorpay',
      date: 'Mar 1, 2026',
      total: 1400,
      currency: 'INR',
      items: [
        { id: 9, name: 'Gold Ring', image: 'https://img.test/ring.jpg', qty: 2, variant: 'Gold', price: 700, lineTotal: 1400 },
      ],
    });

    render(<MemoryRouter initialEntries={['/track-order?order=1303']}><TrackOrder /></MemoryRouter>);

    expect(await screen.findByText('Gold Ring')).toBeInTheDocument();
    const img = screen.getByRole('img', { name: 'Gold Ring' }) as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://img.test/ring.jpg');
    expect(screen.getByText(/Qty: 2/)).toBeInTheDocument();
    expect(screen.getAllByText(/₹/).length).toBeGreaterThan(0);
  });

  it('shows fallback when image is missing or invalid', async () => {
    apiMock.getOrder.mockResolvedValue({
      id: '#1304',
      status: 'Processing',
      rawStatus: 'processing',
      paymentMethod: 'cod',
      date: 'Mar 2, 2026',
      total: 500,
      currency: 'INR',
      items: [
        { id: 10, name: 'No Image Product', image: '', qty: 1, variant: '', price: 500, lineTotal: 500 },
        { id: 11, name: 'Broken Image Product', image: 'https://img.test/broken.jpg', qty: 1, variant: '', price: 500, lineTotal: 500 },
      ],
    });

    render(<MemoryRouter initialEntries={['/track-order?order=1304']}><TrackOrder /></MemoryRouter>);

    expect(await screen.findByText('No Image Product')).toBeInTheDocument();
    expect(screen.getByText('Broken Image Product')).toBeInTheDocument();

    // missing image -> fallback visible
    expect(screen.getAllByText('No image').length).toBeGreaterThan(0);

    // broken image -> onError reveals fallback
    const broken = screen.getByRole('img', { name: 'Broken Image Product' });
    fireEvent.error(broken);
    await waitFor(() => {
      expect(screen.getAllByText('No image').length).toBeGreaterThanOrEqual(2);
    });
  });
});
