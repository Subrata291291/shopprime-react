import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { toast } from 'react-toastify';
import { api } from '../services/api';
import { clearAuthToken, setAuthToken } from '../config';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  isLoggedIn: boolean;
  loading: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  register: (username: string, email: string, password: string) => Promise<boolean>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const USER_KEY = 'shopprime_user';

function errorMessage(error: unknown, fallback: string): string {
  const responseMessage = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return responseMessage || (error instanceof Error ? error.message : fallback);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem(USER_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(false);

  const clearSession = useCallback(() => {
    clearAuthToken();
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('shopprime_token');
    if (!token) return;

    let cancelled = false;
    void api.getUser()
      .then((freshUser) => {
        if (cancelled || !freshUser) return;
        localStorage.setItem(USER_KEY, JSON.stringify(freshUser));
        setUser(freshUser);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const status = (error as { response?: { status?: number } })?.response?.status;
        // Only clear session on confirmed auth failures. Transient network/server errors keep local session.
        if (status === 401) {
          clearSession();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clearSession]);

  useEffect(() => {
    const onExpired = () => clearSession();
    window.addEventListener('shopprime:auth-expired', onExpired as EventListener);
    return () => window.removeEventListener('shopprime:auth-expired', onExpired as EventListener);
  }, [clearSession]);

  const login = useCallback(async (username: string, password: string) => {
    setLoading(true);
    try {
      const result = await api.login(username, password);
      if (result) {
        localStorage.setItem(USER_KEY, JSON.stringify(result.user));
        setAuthToken(result.token);
        setUser(result.user);
        toast.success('Logged in successfully');
        return true;
      }
      toast.error('Login failed. Please check your credentials.');
      return false;
    } catch (error) {
      toast.error(errorMessage(error, 'Login failed. Please try again later.'));
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (username: string, email: string, password: string) => {
    setLoading(true);
    try {
      const result = await api.register(username, email, password);
      if (result) {
        localStorage.setItem(USER_KEY, JSON.stringify(result.user));
        setAuthToken(result.token);
        setUser(result.user);
        toast.success('Account created successfully');
        return true;
      }
      toast.error('Registration failed. Please try again.');
      return false;
    } catch (error) {
      toast.error(errorMessage(error, 'Registration failed. Please try again later.'));
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    void api.logout().catch(() => undefined);
    clearSession();
  }, [clearSession]);

  return (
    <AuthContext.Provider value={{ user, isLoggedIn: !!user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
