import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: {
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    getUser: vi.fn(),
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
    vi.mocked(api.logout).mockReset();
    vi.mocked(api.getUser).mockReset();
    vi.mocked(api.logout).mockResolvedValue(undefined);
    vi.mocked(api.getUser).mockResolvedValue(undefined as any);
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

  it('keeps an existing session when bootstrap validation fails due to a transient network error', async () => {
    localStorage.setItem('shopprime_token', 'existing-token');
    localStorage.setItem('shopprime_user', JSON.stringify({ id: 7, name: 'Existing User', email: 'existing@example.com' }));
    vi.mocked(api.getUser).mockRejectedValue(new Error('Network Error'));

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(api.getUser).toHaveBeenCalled();
    });

    expect(screen.getByTestId('user')).toHaveTextContent('Existing User');
    expect(screen.getByTestId('logged-in')).toHaveTextContent('true');
    expect(localStorage.getItem('shopprime_token')).toBe('existing-token');
  });

  it('clears an existing session when bootstrap validation confirms auth failure', async () => {
    localStorage.setItem('shopprime_token', 'expired-token');
    localStorage.setItem('shopprime_user', JSON.stringify({ id: 7, name: 'Expired User', email: 'expired@example.com' }));
    vi.mocked(api.getUser).mockRejectedValue({ response: { status: 401 } });

    render(
      <AuthProvider>
        <AuthHarness />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('none');
    });

    expect(screen.getByTestId('logged-in')).toHaveTextContent('false');
    expect(localStorage.getItem('shopprime_token')).toBeNull();
    expect(localStorage.getItem('shopprime_user')).toBeNull();
  });

  it('calls server logout and clears local session on logout', async () => {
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
    await waitFor(() => expect(screen.getByTestId('logged-in')).toHaveTextContent('true'));

    fireEvent.click(screen.getByText('Logout'));

    await waitFor(() => expect(screen.getByTestId('logged-in')).toHaveTextContent('false'));
    expect(api.logout).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('shopprime_token')).toBeNull();
  });
});
