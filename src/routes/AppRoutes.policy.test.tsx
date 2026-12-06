import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  api: {
    getCategories: vi.fn().mockResolvedValue([]),
    getProducts: vi.fn().mockResolvedValue([]),
    getBrands: vi.fn().mockResolvedValue([]),
    getWishlist: vi.fn().mockResolvedValue([]),
    getCart: vi.fn().mockResolvedValue([]),
    getProduct: vi.fn().mockResolvedValue(null),
  },
}));

import AppRoutes from './AppRoutes';
import { AuthProvider } from '../context/AuthContext';
import { CartProvider } from '../context/CartContext';
import { WishlistProvider } from '../context/WishlistContext';

function renderApp() {
  return render(
    <AuthProvider>
      <CartProvider>
        <WishlistProvider>
          <AppRoutes />
        </WishlistProvider>
      </CartProvider>
    </AuthProvider>
  );
}

describe('AppRoutes policy routes', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    localStorage.clear();
  });

  it('renders refund policy on the real app route tree', async () => {
    window.history.pushState({}, '', '/refund-policy');
    renderApp();
    expect(await screen.findByRole('heading', { name: 'Refund Policy', level: 1 })).toBeInTheDocument();
  });

  it('renders privacy policy route', async () => {
    window.history.pushState({}, '', '/privacy-policy');
    renderApp();
    expect(await screen.findByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeInTheDocument();
  });

  it('renders return policy route', async () => {
    window.history.pushState({}, '', '/return-policy');
    renderApp();
    expect(await screen.findByRole('heading', { name: 'Return Policy', level: 1 })).toBeInTheDocument();
  });

  it('renders shipping policy route', async () => {
    window.history.pushState({}, '', '/shipping-policy');
    renderApp();
    expect(await screen.findByRole('heading', { name: 'Shipping Policy', level: 1 })).toBeInTheDocument();
  });

  it('keeps unknown routes on NotFound', async () => {
    window.history.pushState({}, '', '/this-route-does-not-exist');
    renderApp();
    expect(await screen.findByRole('heading', { name: 'Page not found', level: 1 })).toBeInTheDocument();
  });
});
