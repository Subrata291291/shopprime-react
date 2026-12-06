import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PrivacyPolicyPage, RefundPolicyPage, ReturnPolicyPage, ShippingPolicyPage } from './PolicyPages';
import NotFound from '../NotFound/NotFound';
import Footer from '../../components/common/Footer';

function renderPath(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/refund-policy" element={<RefundPolicyPage />} />
        <Route path="/return-policy" element={<ReturnPolicyPage />} />
        <Route path="/shipping-policy" element={<ShippingPolicyPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Policy pages routing/content', () => {
  it('renders Privacy Policy route', () => {
    renderPath('/privacy-policy');
    expect(screen.getByRole('heading', { name: 'Privacy Policy', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/How Zyra Luxe collects, uses, shares, and protects/i)).toBeInTheDocument();
  });

  it('renders Refund Policy route', () => {
    renderPath('/refund-policy');
    expect(screen.getByRole('heading', { name: 'Refund Policy', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/when a refund may be approved/i)).toBeInTheDocument();
  });

  it('renders Return Policy route', () => {
    renderPath('/return-policy');
    expect(screen.getByRole('heading', { name: 'Return Policy', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/Review the conditions and steps/i)).toBeInTheDocument();
  });

  it('renders Shipping Policy route', () => {
    renderPath('/shipping-policy');
    expect(screen.getByRole('heading', { name: 'Shipping Policy', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/processes orders, shares delivery updates/i)).toBeInTheDocument();
  });

  it('keeps unknown routes on genuine 404 page', () => {
    renderPath('/refund-policy-old');
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});

describe('Footer policy links', () => {
  it('links to the existing policy routes', () => {
    render(<MemoryRouter><Footer /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy-policy');
    expect(screen.getByRole('link', { name: 'Return Policy' })).toHaveAttribute('href', '/return-policy');
    expect(screen.getByRole('link', { name: 'Refund Policy' })).toHaveAttribute('href', '/refund-policy');
    expect(screen.getByRole('link', { name: 'Shipping Policy' })).toHaveAttribute('href', '/shipping-policy');
  });
});
