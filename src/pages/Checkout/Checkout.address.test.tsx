import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authState, cartState, apiMock } = vi.hoisted(() => ({
  authState: { isLoggedIn: true, user: { id: 7, name: 'Asha Roy', email: 'asha@example.com' } },
  cartState: {
    items: [{ product: { id: 1, name: 'Ring', price: 100, image: '' }, quantity: 1 }],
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
}));

vi.mock('../../context/AuthContext', () => ({ useAuth: () => authState }));
vi.mock('../../context/CartContext', () => ({ useCart: () => cartState }));
vi.mock('../../services/api', () => ({ api: apiMock }));

import Checkout from './Checkout';

describe('Checkout address deletion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.isLoggedIn = true;
    apiMock.getProfile.mockResolvedValue({ name: 'Asha Roy', email: 'asha@example.com' });
    apiMock.getAddresses.mockResolvedValue([
      { id: 'addr1', name: 'Home', line1: 'Line 1', line2: 'City', phone: '9999999999', is_default_shipping: true, is_default_billing: true, tags: ['Default', 'Home'] },
      { id: 'addr2', name: 'Office', line1: 'Line 2', line2: 'City', phone: '8888888888', tags: ['Office'] },
    ]);
    apiMock.deleteAddress.mockResolvedValue([
      { id: 'addr2', name: 'Office', line1: 'Line 2', line2: 'City', phone: '8888888888', is_default_shipping: true, is_default_billing: true, tags: ['Default', 'Office'] },
    ]);
  });

  it('deletes default address with automatic replacement when only one other address exists', async () => {
    render(<MemoryRouter><Checkout /></MemoryRouter>);
    await screen.findByText(/Line 1/);

    const deleteButtons = screen.getAllByTitle('Delete address');
    fireEvent.click(deleteButtons[0]);

    await waitFor(() => {
      expect(apiMock.deleteAddress).toHaveBeenCalledWith('addr1', 'addr2');
    });
  });

  it('asks for replacement when deleting default address with multiple other addresses', async () => {
    apiMock.getAddresses.mockResolvedValue([
      { id: 'addr1', name: 'Home', line1: 'Line 1', line2: 'City', phone: '9999999999', is_default_shipping: true, is_default_billing: true, tags: ['Default', 'Home'] },
      { id: 'addr2', name: 'Office', line1: 'Line 2', line2: 'City', phone: '8888888888', tags: ['Office'] },
      { id: 'addr3', name: 'Other', line1: 'Line 3', line2: 'City', phone: '7777777777', tags: ['Other'] },
    ]);

    render(<MemoryRouter><Checkout /></MemoryRouter>);
    await screen.findByText(/Line 1/);

    const deleteButtons = screen.getAllByTitle('Delete address');
    fireEvent.click(deleteButtons[0]);

    expect(await screen.findByText('Delete default address?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove address' }));

    await waitFor(() => {
      expect(apiMock.deleteAddress).toHaveBeenCalledWith('addr1', 'addr2');
    });
  });

  it('shows inline error when delete fails', async () => {
    apiMock.getAddresses.mockResolvedValue([
      { id: 'addr2', name: 'Office', line1: 'Line 2', line2: 'City', phone: '8888888888', tags: ['Office'] },
    ]);
    apiMock.deleteAddress.mockRejectedValue({ message: 'Network Error' });

    render(<MemoryRouter><Checkout /></MemoryRouter>);
    await screen.findByText(/Line 2/);

    fireEvent.click(screen.getByTitle('Delete address'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Network Error');
  });
});
