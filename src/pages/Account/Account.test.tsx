import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Account from './Account';
import { api } from '../../services/api';

const navigateMock = vi.fn();
const logoutMock = vi.fn();
const addToCartMock = vi.fn();
const removeFromWishlistMock = vi.fn();

let wishlistItems: any[] = [];

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    isLoggedIn: true,
    user: { id: 7, name: 'Asha Roy', email: 'asha@example.com', avatar: '' },
    logout: logoutMock,
  }),
}));

vi.mock('../../context/CartContext', () => ({
  useCart: () => ({ addToCart: addToCartMock }),
}));

vi.mock('../../context/WishlistContext', () => ({
  useWishlist: () => ({
    items: wishlistItems,
    removeFromWishlist: removeFromWishlistMock,
  }),
}));

vi.mock('../../services/api', () => ({
  api: {
    getUser: vi.fn(),
    getOrders: vi.fn(),
    getAddresses: vi.fn(),
    createAddress: vi.fn(),
    updateAddress: vi.fn(),
    deleteAddress: vi.fn(),
    setDefaultAddress: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
  },
}));

function renderAccount() {
  return render(
    <MemoryRouter>
      <Account />
    </MemoryRouter>
  );
}

describe('Account page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    wishlistItems = [
      { id: 11, name: 'Saved Ring', price: 1200, image: '', rating: 4.5, reviewCount: 2, category: 'Rings' },
    ];
    vi.mocked(api.getUser).mockResolvedValue({ id: 7, name: 'Asha Roy', email: 'asha@example.com', avatar: '' } as any);
    vi.mocked(api.getOrders).mockResolvedValue([
      { id: '#1003', date: 'Mar 3, 2026', status: 'Delivered', total: 3000, currency: 'INR', items: [] },
      { id: '#1002', date: 'Mar 2, 2026', status: 'Shipped', total: 2000, currency: 'INR', items: [] },
      { id: '#1001', date: 'Mar 1, 2026', status: 'Ordered', total: 1000, currency: 'INR', items: [] },
      { id: '#1000', date: 'Feb 28, 2026', status: 'Cancelled', total: 500, currency: 'INR', items: [] },
    ] as any);
    vi.mocked(api.getAddresses).mockResolvedValue([
      { id: 'addr1', name: 'Asha Roy', tags: ['Default', 'Home'], line1: '12 Park Street', line2: 'Kolkata, WB, 700016', country: 'IN', phone: '9999999999', is_default_shipping: true, is_default_billing: true },
    ] as any);
  });

  it('renders real profile data and removes fake/duplicate account claims', async () => {
    renderAccount();

    await screen.findAllByText('Customer ID');
    expect(screen.getAllByText('Asha Roy').length).toBeGreaterThan(0);
    expect(screen.getAllByText('asha@example.com').length).toBeGreaterThan(0);
    expect(screen.getAllByText('7').length).toBeGreaterThan(0);

    expect(screen.queryByText(/Member Since/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Premium Member/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Upgrade Plan/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Enable 2FA/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Deactivate Account/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Saved!/i)).not.toBeInTheDocument();
    // Real profile edit + password change (requested) are present; no fake claims.
    expect(screen.getByRole('button', { name: /edit name/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /update password/i })).toBeInTheDocument();
    // No duplicate right-side logout/security card
    expect(screen.queryByText(/Sign out of this account/i)).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /logout/i })).toHaveLength(1);
  });

  it('shows real order count and only latest 3 recent orders', async () => {
    renderAccount();

    await screen.findByText('Recent Orders');
    expect(screen.getByText('4')).toBeInTheDocument(); // total orders stat

    const recentCard = screen.getByText('Recent Orders').closest('.db-card');
    expect(recentCard).toBeTruthy();
    const recent = recentCard as HTMLElement;
    expect(recent.textContent).toContain('#1003');
    expect(recent.textContent).toContain('#1002');
    expect(recent.textContent).toContain('#1001');
    expect(recent.textContent).not.toContain('#1000');
  });

  it('shows wishlist count from wishlist context', async () => {
    renderAccount();
    await screen.findByText('Recent Orders');
    expect(screen.getByText('Wishlist Items')).toBeInTheDocument();
    expect(screen.getAllByText('1').length).toBeGreaterThan(0);
  });

  it('logs out using existing auth flow', async () => {
    renderAccount();
    await screen.findAllByText('Customer ID');
    fireEvent.click(screen.getAllByRole('button', { name: /logout/i })[0]);
    expect(logoutMock).toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledWith('/');
  });

  it('shows empty orders state', async () => {
    vi.mocked(api.getOrders).mockResolvedValue([] as any);
    renderAccount();
    expect((await screen.findAllByText('No orders yet.')).length).toBeGreaterThan(0);
  });

  it('shows orders error state', async () => {
    vi.mocked(api.getOrders).mockRejectedValue(new Error('boom'));
    renderAccount();
    expect((await screen.findAllByText('Could not load orders right now.')).length).toBeGreaterThan(0);
  });

  it('settings shows real account info and no notification toggles', async () => {
    renderAccount();
    await screen.findAllByText('Customer ID');

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));

    expect(await screen.findByText('Account Information')).toBeInTheDocument();
    expect(screen.getByText('Privacy & Security')).toBeInTheDocument();
    expect(screen.getAllByText('Signed in').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Logout').length).toBeGreaterThan(0);

    expect(screen.queryByText('Application Information')).not.toBeInTheDocument();
    expect(screen.queryByText('Storefront platform')).not.toBeInTheDocument();
    expect(screen.queryByText('Password change / 2FA')).not.toBeInTheDocument();
    expect(screen.queryByText(/Email Notifications/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Push Notifications/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/SMS Notifications/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('address actions use intended classes and default flows remain intact', async () => {
    vi.mocked(api.getAddresses).mockResolvedValue([
      { id: 'addr1', name: 'Asha Roy', tags: ['Default', 'Home'], line1: '12 Park Street', line2: 'Kolkata', country: 'IN', phone: '9999999999', is_default_shipping: true, is_default_billing: true },
      { id: 'addr2', name: 'Asha Office', tags: ['Office'], line1: 'Office Road', line2: 'Mumbai', country: 'IN', phone: '8888888888' },
    ] as any);
    vi.mocked(api.setDefaultAddress).mockResolvedValue([] as any);

    renderAccount();
    await screen.findAllByText('Customer ID');
    fireEvent.click(screen.getByRole('button', { name: 'Addresses' }));

    const editButtons = await screen.findAllByRole('button', { name: 'Edit' });
    const setDefaultButtons = screen.getAllByRole('button', { name: 'Set default' });
    expect(editButtons[0]).toHaveClass('db-btn-outline');
    expect(setDefaultButtons[0]).toHaveClass('db-btn-outline');

    fireEvent.click(setDefaultButtons[1]);
    await waitFor(() => {
      expect(api.setDefaultAddress).toHaveBeenCalledWith('addr2', 'both');
    });
  });

  it('handles default-address deletion with one replacement (auto-selected, no selector)', async () => {
    vi.mocked(api.getAddresses).mockResolvedValue([
      { id: 'addr1', name: 'Asha Roy', tags: ['Default', 'Home'], line1: '12 Park Street', line2: 'Kolkata', country: 'IN', phone: '9999999999', is_default_shipping: true, is_default_billing: true },
      { id: 'addr2', name: 'Asha Office', tags: ['Office'], line1: 'Office Road', line2: 'Mumbai', country: 'IN', phone: '8888888888' },
    ] as any);
    vi.mocked(api.deleteAddress).mockResolvedValue([] as any);
    renderAccount();
    await screen.findAllByText('Customer ID');

    fireEvent.click(screen.getByRole('button', { name: 'Addresses' }));
    const removeButtons = await screen.findAllByLabelText('Remove address');
    fireEvent.click(removeButtons[0]);

    expect(await screen.findByText('Remove default address')).toBeInTheDocument();
    expect(screen.getByText(/will become the new default address/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Replacement default')).not.toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: 'Remove address' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);
    await waitFor(() => {
      expect(api.deleteAddress).toHaveBeenCalledWith('addr1', 'addr2');
    });
  });

  it('renders deterministic mock customer id when provided by API', async () => {
    vi.mocked(api.getUser).mockResolvedValue({ id: 1001, name: 'Subrata Haldar', email: 'subrata291291@gmail.com', avatar: '' } as any);
    renderAccount();
    expect((await screen.findAllByText('1001')).length).toBeGreaterThan(0);
  });

  it('handles default-address deletion with multiple replacements and requires selection', async () => {
    vi.mocked(api.getAddresses).mockResolvedValue([
      { id: 'addr1', name: 'Asha Roy', tags: ['Default', 'Home'], line1: '12 Park Street', line2: 'Kolkata', country: 'IN', phone: '9999999999', is_default_shipping: true, is_default_billing: true },
      { id: 'addr2', name: 'Asha Office', tags: ['Office'], line1: 'Office Road', line2: 'Mumbai', country: 'IN', phone: '8888888888' },
      { id: 'addr3', name: 'Asha Parent', tags: ['Home'], line1: 'Home Road', line2: 'Delhi', country: 'IN', phone: '7777777777' },
    ] as any);
    vi.mocked(api.deleteAddress).mockResolvedValue([] as any);
    renderAccount();
    await screen.findAllByText('Customer ID');

    fireEvent.click(screen.getByRole('button', { name: 'Addresses' }));
    const removeButtons = await screen.findAllByLabelText('Remove address');
    expect(removeButtons.length).toBe(3);
    fireEvent.click(removeButtons[0]);

    expect(await screen.findByText('Remove default address')).toBeInTheDocument();
    expect(screen.getByLabelText('Replacement default')).toBeInTheDocument();
    const select = screen.getByLabelText('Replacement default') as HTMLSelectElement;
    expect(select.value).toBe('addr2'); // auto-preselected first

    fireEvent.change(select, { target: { value: '' } });
    const confirmBtn = () => screen.getAllByRole('button', { name: 'Remove address' }).at(-1)!;
    fireEvent.click(confirmBtn());
    expect(api.deleteAddress).not.toHaveBeenCalled();
    expect(screen.getAllByText('Select a replacement default address.').length).toBeGreaterThan(0);

    fireEvent.change(select, { target: { value: 'addr3' } });
    fireEvent.click(confirmBtn());
    await waitFor(() => {
      expect(api.deleteAddress).toHaveBeenCalledWith('addr1', 'addr3');
    });
  });


  it('saves profile name via real API and rejects invalid name', async () => {
    vi.mocked(api.updateProfile).mockResolvedValue({ token: 't2', user: { id: 7, name: 'Asha R', email: 'asha@example.com', avatar: '' } } as any);
    renderAccount();
    await screen.findAllByText('Customer ID');

    fireEvent.click(screen.getByRole('button', { name: /edit name/i }));
    const input = screen.getByDisplayValue('Asha Roy');
    fireEvent.change(input, { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(await screen.findByText(/valid name/i)).toBeInTheDocument();
    expect(api.updateProfile).not.toHaveBeenCalled();

    fireEvent.change(screen.getByDisplayValue('A'), { target: { value: 'Asha R' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledWith('Asha R'));
  });

  it('validates change password inputs and calls API on success', async () => {
    vi.mocked(api.changePassword).mockResolvedValue({ token: 't3', user: { id: 7, name: 'Asha Roy', email: 'asha@example.com', avatar: '' } } as any);
    renderAccount();
    await screen.findAllByText('Customer ID');

    fireEvent.click(screen.getByRole('button', { name: /update password/i }));
    expect(await screen.findByText(/All password fields are required/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Current Password$/i, { selector: 'input' }), { target: { value: 'oldpass123' } });
    fireEvent.change(screen.getByLabelText(/^New Password$/i, { selector: 'input' }), { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText(/^Confirm New Password$/i, { selector: 'input' }), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));
    expect(await screen.findByText(/at least 8 characters/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^New Password$/i, { selector: 'input' }), { target: { value: 'newpass123' } });
    fireEvent.change(screen.getByLabelText(/^Confirm New Password$/i, { selector: 'input' }), { target: { value: 'newpass123' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));
    await waitFor(() => expect(api.changePassword).toHaveBeenCalledWith('oldpass123', 'newpass123', 'newpass123'));
  });


  it('renders full saved address details including street, city, state and postcode', async () => {
    vi.mocked(api.getAddresses).mockResolvedValue([
      {
        id: 'addr1', name: 'Subrata Halder', tags: ['Default', 'Home'],
        line1: 'Kolkata Anandapally 3rd Lane', line2: 'Burdwan, Kolkata, West Bengal, 713103',
        address_1: 'Kolkata Anandapally 3rd Lane', address_2: 'Burdwan',
        city: 'Kolkata', state: 'West Bengal', postcode: '713103',
        country: 'India', phone: '7001906952', is_default_shipping: true, is_default_billing: true,
      },
    ] as any);
    renderAccount();
    await screen.findByText('Subrata Halder');
    expect(screen.getByText(/Kolkata Anandapally 3rd Lane/)).toBeInTheDocument();
    expect(screen.getByText(/Burdwan/)).toBeInTheDocument();
    expect(screen.getByText(/Kolkata/)).toBeInTheDocument();
    expect(screen.getByText(/West Bengal - 713103/)).toBeInTheDocument();
    expect(screen.getByText(/India/)).toBeInTheDocument();
    expect(screen.getByText(/7001906952/)).toBeInTheDocument();
  });

});
