export interface AddressFormInput {
  name: string;
  phone: string;
  pincode: string;
  locality: string;
  street: string;
  city: string;
  state: string;
  type: 'HOME' | 'WORK/OFFICE';
  isDefault: boolean;
}

export function validateAddressForm(form: AddressFormInput): string | null {
  if (!form.name.trim() || !form.phone.trim() || !form.street.trim() || !form.city.trim() || !form.state.trim() || !form.pincode.trim()) {
    return 'Please complete all required address fields.';
  }
  if (!/^[A-Za-z0-9 -]{3,10}$/.test(form.pincode.trim())) {
    return 'Invalid PIN/postcode.';
  }
  return null;
}

export function buildAddressPayload(form: AddressFormInput, email = '') {
  const country = ['California', 'New York', 'Texas'].includes(form.state) ? 'United States' : 'India';
  return {
    name: form.name.trim(),
    phone: form.phone.trim(),
    email,
    address_1: form.street.trim(),
    address_2: form.locality.trim(),
    city: form.city.trim(),
    state: form.state.trim(),
    postcode: form.pincode.trim(),
    country,
    label: form.type === 'HOME' ? 'Home' : 'Office',
    is_default_shipping: form.isDefault,
    is_default_billing: form.isDefault,
  };
}
