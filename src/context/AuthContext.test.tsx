import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    login: vi.fn(),
    register: vi.fn(),
  },
}));

vi.mock('react-toastify', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

function AuthHarness() {
  const { user, isLoggedIn, login, logout } = useAuth();

  return (
    <div>
      <span data-testid="user">{user?.name ?? 'none'}</span>
      <span data-testid="logged-in">{String(isLoggedIn)}</span>
      <button type="button" onClick={() => void login('jane', 'password123')}>Login</button>
      <button type="button" onClick={logout}>Logout</button>
    </div>
  );
}

describe('AuthProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(api.login).mockReset();
  });

  it('stores the user and token after a successful login, then clears them on logout', async () => {
    vi.mocked(api.login).mockResolvedValue({
      token: 'test-token',
      user: { id: 1, name: 'Jane Doe', email: 'jane@example.com' },
    });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    fireEvent.click(screen.getByText('Login'));

    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('Jane Doe');
    });

    expect(screen.getByTestId('logged-in')).toHaveTextContent('true');
    expect(localStorage.getItem('shopprime_token')).toBe('test-token');
    expect(localStorage.getItem('shopprime_user')).toContain('jane@example.com');

    fireEvent.click(screen.getByText('Logout'));

    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('none');
    });

    expect(screen.getByTestId('logged-in')).toHaveTextContent('false');
    expect(localStorage.getItem('shopprime_token')).toBeNull();
    expect(localStorage.getItem('shopprime_user')).toBeNull();
  });

  it('keeps the user logged out when login fails', async () => {
    vi.mocked(api.login).mockResolvedValue(null);

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    fireEvent.click(screen.getByText('Login'));

    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('none');
    });

    expect(screen.getByTestId('logged-in')).toHaveTextContent('false');
    expect(localStorage.getItem('shopprime_token')).toBeNull();
  });
});
