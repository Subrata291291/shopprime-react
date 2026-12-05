const isPlaceholderValue = (value: string): boolean => {
  const normalized = value.trim().toLowerCase();
  return !normalized || normalized.includes('dummy') || normalized.includes('example') || normalized.includes('your_') || normalized.includes('changeme');
};

const TOKEN_KEY = 'shopprime_token';

const config = {
  wpUrl: (import.meta.env.VITE_WP_URL || 'https://zyraluxe.in').replace(/\/$/, ''),
  jwtToken: localStorage.getItem(TOKEN_KEY) || '',
};

export const setAuthToken = (token: string): void => {
  config.jwtToken = token;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
};

export const clearAuthToken = (): void => {
  setAuthToken('');
};

/**
 * Mock mode is opt-in and development-only. Production builds must always use
 * the live Zyraluxe Store API and zyra/v1 endpoints.
 */
export const isMockMode = (): boolean => {
  return import.meta.env.DEV && import.meta.env.VITE_ENABLE_MOCK === 'true';
};

export const isWpConfigured = (): boolean => {
  return !!config.wpUrl && !isPlaceholderValue(config.wpUrl);
};

export const isStoreConfigured = (): boolean => {
  return !!config.wpUrl && !isPlaceholderValue(config.wpUrl);
};

export default config;
