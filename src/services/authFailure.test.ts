import { describe, expect, it } from 'vitest';
import { isConfirmedAuthFailure } from './wp';

describe('isConfirmedAuthFailure', () => {
  it('treats explicit zyra auth failures as session-invalidating', () => {
    expect(isConfirmedAuthFailure({ response: { status: 401, data: { code: 'zyra_auth_required' } }, config: { url: '/orders' } })).toBe(true);
  });

  it('treats /auth/me 401 as session-invalidating', () => {
    expect(isConfirmedAuthFailure({ response: { status: 401, data: { code: 'zyra_api_error' } }, config: { url: '/auth/me' } })).toBe(true);
  });

  it('does not clear session for endpoint-specific 401 authorization errors', () => {
    expect(isConfirmedAuthFailure({ response: { status: 401, data: { code: 'rest_forbidden' } }, config: { url: '/orders/123' } })).toBe(false);
  });

  it('does not clear session for bad login credentials', () => {
    expect(isConfirmedAuthFailure({ response: { status: 401, data: { code: 'zyra_api_error' } }, config: { url: '/auth/login' } })).toBe(false);
  });
});
