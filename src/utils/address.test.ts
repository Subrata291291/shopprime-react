import { describe, expect, it } from 'vitest';
import { buildAddressPayload, validateAddressForm } from './address';

const base = {
  name: 'Asha Roy',
  phone: '9999999999',
  pincode: '700016',
  locality: 'Park Street',
  street: '12 Park Street',
  city: 'Kolkata',
  state: 'West Bengal',
  type: 'HOME' as const,
  isDefault: true,
};

describe('address form helpers', () => {
  it('validates required fields', () => {
    expect(validateAddressForm({ ...base, name: '' })).toBe('Please complete all required address fields.');
    expect(validateAddressForm({ ...base, pincode: '12' })).toBe('Invalid PIN/postcode.');
    expect(validateAddressForm(base)).toBeNull();
  });

  it('builds API payload preserving default flags and label', () => {
    expect(buildAddressPayload(base, 'asha@example.com')).toMatchObject({
      name: 'Asha Roy',
      address_1: '12 Park Street',
      address_2: 'Park Street',
      postcode: '700016',
      label: 'Home',
      is_default_shipping: true,
      is_default_billing: true,
      email: 'asha@example.com',
    });
  });
});
