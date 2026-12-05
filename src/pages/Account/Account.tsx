import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { canPayOrder } from '../../services/wp';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const loadRazorpayCheckout = (): Promise<void> => new Promise((resolve, reject) => {
  if (window.Razorpay) {
    resolve();
    return;
  }
  const existingScript = document.getElementById('razorpay-checkout') as HTMLScriptElement | null;
  if (existingScript) {
    existingScript.addEventListener('load', () => resolve(), { once: true });
    existingScript.addEventListener('error', () => reject(new Error('Razorpay failed to load.')), { once: true });
    return;
  }
  const script = document.createElement('script');
  script.id = 'razorpay-checkout';
  script.src = 'https://checkout.razorpay.com/v1/checkout.js';
  script.async = true;
  script.onload = () => resolve();
  script.onerror = () => reject(new Error('Razorpay failed to load.'));
  document.body.appendChild(script);
});
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import StatCard from '../../components/ui/StatCard';
import ProductCard from '../../components/product/ProductCard';
import { formatCurrency } from '../../utils/currency';
import { buildAddressPayload, validateAddressForm } from '../../utils/address';
import type { User as ApiUser, Order, Address } from '../../services/api';

type AddressForm = {
  name: string;
  phone: string;
  pincode: string;
  locality: string;
  street: string;
  city: string;
  state: string;
  type: 'HOME' | 'WORK/OFFICE';
  isDefault: boolean;
};

const EMPTY_ADDRESS: AddressForm = {
  name: '',
  phone: '',
  pincode: '',
  locality: '',
  street: '',
  city: '',
  state: '',
  type: 'HOME',
  isDefault: false,
};

function statusClass(status: string): string {
  return String(status || '').toLowerCase().replace(/\s+/g, '-');
}

function displayDate(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : '—';
}

function orderTotal(order: Order): string {
  return typeof order.total === 'number' ? formatCurrency(order.total, (order as any).currency || 'INR') : String(order.total ?? '—');
}

export default function Account() {
  const { isLoggedIn, user: authUser, logout } = useAuth();
  const { addToCart } = useCart();
  const { items: wishlistItems, removeFromWishlist } = useWishlist();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('profile');
  const [user, setUser] = useState<ApiUser | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [profileError, setProfileError] = useState('');
  const [ordersError, setOrdersError] = useState('');
  const [addressesError, setAddressesError] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [showOrderDetail, setShowOrderDetail] = useState(false);
  const [orderPage, setOrderPage] = useState(1);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<string | number | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressStatus, setAddressStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Address | null>(null);
  const [replacementDefaultId, setReplacementDefaultId] = useState<string>('');
  const [addressForm, setAddressForm] = useState<AddressForm>(EMPTY_ADDRESS);
  const [payingOrderId, setPayingOrderId] = useState<number | string | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showPwCurrent, setShowPwCurrent] = useState(false);
  const [showPwNew, setShowPwNew] = useState(false);
  const [showPwConfirm, setShowPwConfirm] = useState(false);
  const ORDERS_PER_PAGE = 5;
  const RECENT_ORDERS_COUNT = 3;

  const loadAccount = useCallback(async () => {
    setLoading(true);
    setOrdersLoading(true);
    setProfileError('');
    setOrdersError('');
    setAddressesError('');

    const [userResult, ordersResult, addressesResult] = await Promise.allSettled([
      api.getUser(),
      api.getOrders(),
      api.getAddresses(),
    ]);

    if (userResult.status === 'fulfilled' && userResult.value) {
      setUser(userResult.value);
    } else if (authUser) {
      setUser({ ...authUser, avatar: authUser.avatar ?? '' } as ApiUser);
      setProfileError('Some profile details could not be refreshed. Showing your signed-in session.');
    } else {
      setProfileError('Could not load your profile. Please try again.');
    }

    if (ordersResult.status === 'fulfilled') {
      setOrders(Array.isArray(ordersResult.value) ? ordersResult.value : []);
    } else {
      setOrders([]);
      setOrdersError('Could not load orders right now.');
    }

    if (addressesResult.status === 'fulfilled') {
      setAddresses(Array.isArray(addressesResult.value) ? addressesResult.value : []);
    } else {
      setAddresses([]);
      setAddressesError('Could not load addresses right now.');
    }

    setLoading(false);
    setOrdersLoading(false);
  }, [authUser]);

  const handlePayNow = useCallback(async (order: Order) => {
    const rawStatus = String((order as any).rawStatus || '').toLowerCase();
    const orderId = Number((order as any).orderId ?? 0);
    if (!canPayOrder(rawStatus) || !Number.isFinite(orderId) || orderId <= 0) return;
    if (payingOrderId !== null) return;
    setPaymentMessage(null);
    setPayingOrderId(orderId);
    try {
      const paymentToken = (order as any).paymentToken || undefined;
      const razorpayOrder = await api.createRazorpayOrder(orderId, paymentToken);
      await loadRazorpayCheckout();
      if (!window.Razorpay) throw new Error('Razorpay failed to load.');
      await new Promise<void>((resolve, reject) => {
        const rzp = new window.Razorpay!({
          key: razorpayOrder.key,
          amount: razorpayOrder.amount,
          currency: razorpayOrder.currency,
          name: razorpayOrder.name,
          description: razorpayOrder.description,
          order_id: razorpayOrder.order_id,
          prefill: razorpayOrder.prefill,
          theme: { color: '#d4a853' },
          modal: { ondismiss: () => reject(new Error('Payment was cancelled.')) },
          handler: async (payment: any) => {
            try {
              await api.verifyRazorpayPayment(orderId, paymentToken, payment);
              setPaymentMessage({ type: 'success', message: 'Payment successful. Order status updated.' });
              await loadAccount();
              resolve();
            } catch (err: any) {
              reject(err);
            }
          },
        });
        rzp.open();
      });
    } catch (err: any) {
      const msg = err?.response?.data?.message || (err?.message && !String(err.message).startsWith('Request failed with status code') ? err.message : '') || 'Payment could not be completed. Please try again.'; setPaymentMessage({ type: 'error', message: msg });
    } finally {
      setPayingOrderId(null);
    }
  }, [loadAccount, payingOrderId]);

  useEffect(() => {
    if (!isLoggedIn) { navigate('/auth'); return; }
    void loadAccount();
  }, [isLoggedIn, loadAccount, navigate]);

  const switchTab = useCallback((tab: string) => setActiveTab(tab), []);

  const handleLogout = useCallback(() => {
    logout();
    navigate('/');
  }, [logout, navigate]);

  const closeAddressModal = useCallback(() => {
    setShowAddressModal(false);
    setEditingAddressId(null);
    setAddressStatus(null);
    setAddressForm(EMPTY_ADDRESS);
  }, []);

  const openAddressModal = useCallback((address?: any) => {
    setAddressStatus(null);
    if (address) {
      setEditingAddressId(address.id ?? null);
      setAddressForm({
        name: address.name || '',
        phone: address.phone || '',
        pincode: address.postcode || '',
        locality: address.address_2 || '',
        street: address.address_1 || address.line1 || '',
        city: address.city || '',
        state: address.state || '',
        type: (address.label === 'Office' ? 'WORK/OFFICE' : 'HOME'),
        isDefault: !!(address.is_default_shipping || address.is_default_billing || (address.tags || []).includes('Default')),
      });
    } else {
      setEditingAddressId(null);
      setAddressForm(EMPTY_ADDRESS);
    }
    setShowAddressModal(true);
  }, []);

  const handleAddressInputChange = useCallback((field: keyof AddressForm, value: string | boolean) => {
    setAddressForm(prev => ({ ...prev, [field]: value }));
  }, []);

  const handleSaveAddress = useCallback(async () => {
    const validationError = validateAddressForm(addressForm);
    if (validationError) {
      setAddressStatus({ type: 'error', message: validationError });
      return;
    }

    const payload = buildAddressPayload(addressForm, user?.email || '');
    setAddressSaving(true);
    setAddressStatus(null);
    try {
      const next = editingAddressId
        ? await api.updateAddress(editingAddressId, payload)
        : await api.createAddress(payload);
      setAddresses(next as any);
      setAddressStatus({ type: 'success', message: editingAddressId ? 'Address updated.' : 'Address added.' });
      closeAddressModal();
    } catch (e: any) {
      setAddressStatus({ type: 'error', message: e?.response?.data?.message || e?.message || 'Could not save address.' });
    } finally {
      setAddressSaving(false);
    }
  }, [addressForm, closeAddressModal, editingAddressId, user?.email]);

  const handleRemoveAddress = useCallback(async (address: Address) => {
    const target = address as any;
    const isDefault = !!(target.is_default_shipping || target.is_default_billing || (target.tags || []).includes('Default'));
    const others = addresses.filter((a: any) => String(a.id) !== String(target.id));
    if (isDefault && others.length > 0) {
      setDeleteTarget(target);
      setReplacementDefaultId(String((others[0] as any).id ?? ''));
      return;
    }
    if (!window.confirm('Remove this address?')) return;
    try {
      const next = await api.deleteAddress(target.id as any);
      setAddresses(next as any);
      setAddressStatus({ type: 'success', message: 'Address removed.' });
    } catch (e: any) {
      setAddressStatus({ type: 'error', message: e?.response?.data?.message || e?.message || 'Could not delete address.' });
    }
  }, [addresses]);

  const confirmDeleteDefaultAddress = useCallback(async () => {
    if (!deleteTarget) return;
    const target = deleteTarget as any;
    const others = addresses.filter((a: any) => String(a.id) !== String(target.id));
    const replacementId = replacementDefaultId || (others.length === 1 ? String((others[0] as any).id ?? '') : '');
    if (others.length > 0 && !replacementId) {
      setAddressStatus({ type: 'error', message: 'Select a replacement default address.' });
      return;
    }
    try {
      const next = await api.deleteAddress(target.id, replacementId || undefined);
      setAddresses(next as any);
      setAddressStatus({ type: 'success', message: 'Address removed.' });
      setDeleteTarget(null);
      setReplacementDefaultId('');
    } catch (e: any) {
      setAddressStatus({ type: 'error', message: e?.response?.data?.message || e?.message || 'Could not delete address.' });
    }
  }, [addresses, deleteTarget, replacementDefaultId]);

  const handleSetDefaultAddress = useCallback(async (id: string | number) => {
    setAddressStatus(null);
    try {
      const next = await api.setDefaultAddress(id, 'both');
      setAddresses(next as any);
      setAddressStatus({ type: 'success', message: 'Default address updated.' });
    } catch (e: any) {
      setAddressStatus({ type: 'error', message: e?.response?.data?.message || e?.message || 'Could not set default address.' });
    }
  }, []);

  const handleSaveName = useCallback(async () => {
    const name = nameDraft.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 60) { setProfileMsg({ type: 'error', message: 'Please enter a valid name (2-60 characters).' }); return; }
    setProfileSaving(true); setProfileMsg(null);
    try {
      const res = await api.updateProfile(name);
      if (res?.user) setUser(res.user);
      if ((res as any)?.token) localStorage.setItem('auth_token', (res as any).token);
      setEditingName(false);
      setProfileMsg({ type: 'success', message: 'Name updated successfully.' });
      await loadAccount();
    } catch (err: any) {
      setProfileMsg({ type: 'error', message: err?.response?.data?.message || err?.message || 'Could not update name.' });
    } finally { setProfileSaving(false); }
  }, [nameDraft, loadAccount]);

  const handleChangePassword = useCallback(async () => {
    setPwMsg(null);
    if (!pwCurrent || !pwNew || !pwConfirm) { setPwMsg({ type: 'error', message: 'All password fields are required.' }); return; }
    if (pwNew.length < 8) { setPwMsg({ type: 'error', message: 'New password must be at least 8 characters.' }); return; }
    if (pwNew !== pwConfirm) { setPwMsg({ type: 'error', message: 'New password and confirmation do not match.' }); return; }
    setPwSaving(true);
    try {
      const res = await api.changePassword(pwCurrent, pwNew, pwConfirm);
      if ((res as any)?.token) localStorage.setItem('auth_token', (res as any).token);
      setPwCurrent(''); setPwNew(''); setPwConfirm('');
      setPwMsg({ type: 'success', message: 'Password changed successfully.' });
    } catch (err: any) {
      setPwMsg({ type: 'error', message: err?.response?.data?.message || err?.message || 'Could not change password.' });
    } finally { setPwSaving(false); }
  }, [pwCurrent, pwNew, pwConfirm]);

  const openOrder = useCallback((order: Order) => {
    setSelectedOrder(order);
    setShowOrderDetail(true);
  }, []);

  const handleWishlistAddAll = useCallback(() => {
    wishlistItems.forEach(item => addToCart(item as any, 1));
  }, [wishlistItems, addToCart]);

  if (!isLoggedIn) return null;

  if (loading && !user) {
    return (
      <div className="db-section">
        <div className="container">
          <div className="db-layout">
            <aside className="db-sidebar">
              <div className="db-user-block"><div className="db-user-info"><div className="db-name">Loading account...</div></div></div>
            </aside>
            <main className="db-main">
              <div className="db-card"><p style={{ color: '#9aa8b8', margin: 0 }}>Loading your profile, orders, and addresses...</p></div>
            </main>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container page-message">
        <p>{profileError || 'Unable to load account.'}</p>
        <button className="db-btn-outline" onClick={() => void loadAccount()}>Retry</button>
      </div>
    );
  }

  const recentOrders = orders.slice(0, RECENT_ORDERS_COUNT);
  const pagedOrders = orders.slice((orderPage - 1) * ORDERS_PER_PAGE, orderPage * ORDERS_PER_PAGE);
  const totalOrderPages = Math.max(1, Math.ceil(orders.length / ORDERS_PER_PAGE));

  return (
    <>
      <div className="db-section">
        <div className="container">
          <div className="db-layout">
          <aside className="db-sidebar">
            <div className="db-user-block">
              <div className="db-avatar">
                {user.avatar ? <img src={user.avatar} alt={user.name || 'Customer'} /> : <div style={{width:'100%',height:'100%',display:'grid',placeItems:'center',background:'#1f2a37',color:'#fff'}}>{(user.name || user.email || 'U').slice(0,1).toUpperCase()}</div>}
              </div>
              <div className="db-user-info">
                <div className="db-hello">Hello,</div>
                <div className="db-name">{user.name || 'Customer'}</div>
              </div>
            </div>
            <div className="db-nav-card">
              <nav className="db-nav" aria-label="Account sections">
                {['profile','orders','wishlist','addresses','payments','settings'].map(tab => (
                  <button
                    key={tab}
                    className={`db-nav-item ${activeTab===tab?'active':''}`}
                    data-tab={tab}
                    onClick={() => switchTab(tab)}
                    type="button"
                  >
                    <i className={`bi bi-${tab === 'profile' ? 'person' : tab === 'orders' ? 'box-seam' : tab === 'wishlist' ? 'heart' : tab === 'addresses' ? 'geo-alt' : tab === 'payments' ? 'credit-card-2-front' : 'gear'}`} />
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </nav>
            </div>
            <div className="db-premium-sidebar">
              <div className="db-premium-sidebar-title">Signed in</div>
              <div className="db-premium-sidebar-text">{user.email}</div>
              <button className="db-premium-sidebar-btn" onClick={handleLogout} type="button">
                <i className="bi bi-box-arrow-right"></i> Logout
              </button>
            </div>
          </aside>

          <main className="db-main">
            {profileError && <div className="db-card" role="status" style={{ marginBottom: '1rem', color: '#f7c7c7' }}>{profileError}</div>}

            <section className={`db-tab ${activeTab==='profile'?'active':''}`} id="tab-profile">
              <div className="db-greeting-row">
                <div className="db-greeting">
                  <h1>Hello, {(user.name || 'Customer').split(' ')[0]}!</h1>
                  <p>Manage your profile, orders, wishlist, and saved addresses.</p>
                </div>
              </div>
              <div className="db-stats-row">
                <StatCard icon="bi-truck" iconColor="blue" label="Total Orders" value={ordersLoading ? '…' : orders.length} />
                <StatCard icon="bi-heart-fill" iconColor="yellow" label="Wishlist Items" value={wishlistItems.length} />
              </div>
              <div className="db-profile-stack">
                <div className="db-card">
                  <div className="db-card-header">
                    <div className="db-card-title">Personal Information</div>
                    {!editingName && <button className="db-btn-outline" type="button" onClick={() => { setNameDraft(user.name || ''); setProfileMsg(null); setEditingName(true); }}>Edit Name</button>}
                  </div>
                  {profileMsg && <div style={{ marginBottom: '0.75rem', color: profileMsg.type === 'success' ? '#b7f0c2' : '#f7c7c7' }}>{profileMsg.message}</div>}
                  <div className="db-fields-grid">
                    <div className="db-field">
                      <label>Full Name</label>
                      {editingName ? (
                        <input className="db-field-input" style={{ color: '#fff', background: '#111827', border: '1px solid #2d3748', borderRadius: 8, padding: '0.9rem 1rem' }} value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} maxLength={60} />
                      ) : (
                        <div className="db-field-input"><span>{user.name || '—'}</span></div>
                      )}
                    </div>
                    <div className="db-field">
                      <label>Email Address</label>
                      <div className="db-field-input"><span>{user.email || '—'}</span></div>
                    </div>
                    <div className="db-field">
                      <label>Customer ID</label>
                      <div className="db-field-input"><span>{user.id ?? '—'}</span></div>
                    </div>
                  </div>
                  {editingName && (
                    <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem', flexWrap: 'wrap' }}>
                      <button className="db-btn-track" type="button" disabled={profileSaving} onClick={() => void handleSaveName()}>{profileSaving ? 'Saving...' : 'Save'}</button>
                      <button className="db-btn-outline" type="button" disabled={profileSaving} onClick={() => { setEditingName(false); setProfileMsg(null); }}>Cancel</button>
                    </div>
                  )}
                </div>

                <div className="db-card">
                  <div className="db-card-header"><div className="db-card-title">Change Password</div></div>
                  <p className="db-password-subtitle">Use your current password to set a new one.</p>
                  {pwMsg && <div className={`db-password-msg ${pwMsg.type === 'success' ? 'is-success' : 'is-error'}`} role="status">{pwMsg.message}</div>}
                  <div className="db-password-form">
                    <div className="db-password-field">
                      <label htmlFor="pw-current">Current Password</label>
                      <div className="db-password-input-wrap">
                        <input id="pw-current" type={showPwCurrent ? 'text' : 'password'} className="db-password-input" value={pwCurrent} onChange={(e) => setPwCurrent(e.target.value)} autoComplete="current-password" placeholder="Enter current password" />
                        <button type="button" className="db-password-toggle" onClick={() => setShowPwCurrent(v => !v)} aria-label={showPwCurrent ? 'Hide current password' : 'Show current password'} aria-pressed={showPwCurrent}>
                          <i className={`bi ${showPwCurrent ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                        </button>
                      </div>
                    </div>
                    <div className="db-password-field">
                      <label htmlFor="pw-new">New Password</label>
                      <div className="db-password-input-wrap">
                        <input id="pw-new" type={showPwNew ? 'text' : 'password'} className="db-password-input" value={pwNew} onChange={(e) => setPwNew(e.target.value)} autoComplete="new-password" placeholder="Enter new password" />
                        <button type="button" className="db-password-toggle" onClick={() => setShowPwNew(v => !v)} aria-label={showPwNew ? 'Hide new password' : 'Show new password'} aria-pressed={showPwNew}>
                          <i className={`bi ${showPwNew ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                        </button>
                      </div>
                    </div>
                    <div className="db-password-field">
                      <label htmlFor="pw-confirm">Confirm New Password</label>
                      <div className="db-password-input-wrap">
                        <input id="pw-confirm" type={showPwConfirm ? 'text' : 'password'} className="db-password-input" value={pwConfirm} onChange={(e) => setPwConfirm(e.target.value)} autoComplete="new-password" placeholder="Confirm new password" />
                        <button type="button" className="db-password-toggle" onClick={() => setShowPwConfirm(v => !v)} aria-label={showPwConfirm ? 'Hide confirm password' : 'Show confirm password'} aria-pressed={showPwConfirm}>
                          <i className={`bi ${showPwConfirm ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                        </button>
                      </div>
                    </div>
                    <div className="db-password-actions">
                      <button className="db-btn-track db-password-submit" type="button" disabled={pwSaving} onClick={() => void handleChangePassword()}>{pwSaving ? 'Updating...' : 'Update Password'}</button>
                    </div>
                  </div>
                </div>

                <div className="db-card">
                  <div className="db-card-header">
                    <div className="db-card-title">Recent Orders</div>
                    {orders.length > 0 && <button className="db-edit-all" onClick={() => switchTab('orders')} type="button">View All</button>}
                  </div>
                  {paymentMessage && (
                    <div style={{ marginBottom: '0.75rem', padding: '0.75rem 1rem', borderRadius: 8, background: paymentMessage.type === 'success' ? '#16321d' : '#3a1d1d', color: paymentMessage.type === 'success' ? '#b7f0c2' : '#f7c7c7' }}>
                      {paymentMessage.message}
                    </div>
                  )}
                  {ordersLoading ? (
                    <p style={{ color: '#9aa8b8', padding: '1rem' }}>Loading orders...</p>
                  ) : ordersError ? (
                    <div style={{ padding: '1rem' }}>
                      <p style={{ color: '#f7c7c7', marginBottom: '0.75rem' }}>{ordersError}</p>
                      <button className="db-btn-outline" type="button" onClick={() => void loadAccount()}>Retry</button>
                    </div>
                  ) : recentOrders.length > 0 ? (
                    <table className="db-orders-table">
                      <thead><tr><th>Order ID</th><th>Date</th><th>Status</th><th>Total</th><th></th></tr></thead>
                      <tbody>
                        {recentOrders.map(o => {
                          const raw = String((o as any).rawStatus || '').toLowerCase();
                          const isPaying = payingOrderId === (o as any).orderId;
                          return (
                          <tr key={o.id}>
                            <td>{o.id}</td>
                            <td>{displayDate(o.date)}</td>
                            <td><span className={`db-status-badge ${statusClass(o.status)}`}>{String(o.status || '')}</span></td>
                            <td>{orderTotal(o)}</td>
                            <td style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                              {canPayOrder(raw) && (
                                <button className="db-btn-track" onClick={() => void handlePayNow(o)} type="button" disabled={payingOrderId !== null}>
                                  {isPaying ? 'Processing...' : 'Pay Now'}
                                </button>
                              )}
                              <button className="db-btn-track" onClick={() => navigate(`/track-order?order=${encodeURIComponent(String(o.id))}`)} type="button">View / Track</button>
                            </td>
                          </tr>
                        );})}
                      </tbody>
                    </table>
                  ) : (
                    <p style={{ color: '#9aa8b8', padding: '1rem' }}>No orders yet.</p>
                  )}
                </div>
              </div>
            </section>

            <section className={`db-tab ${activeTab==='orders'?'active':''}`} id="tab-orders">
              <h2 className="db-tab-heading"><span>All Orders ({orders.length})</span></h2>
              {paymentMessage && (
                <div style={{ marginBottom: '0.75rem', padding: '0.75rem 1rem', borderRadius: 8, background: paymentMessage.type === 'success' ? '#16321d' : '#3a1d1d', color: paymentMessage.type === 'success' ? '#b7f0c2' : '#f7c7c7' }}>
                  {paymentMessage.message}
                </div>
              )}
              {ordersLoading ? (
                <div className="db-card"><p style={{ color: '#9aa8b8', margin: 0 }}>Loading orders...</p></div>
              ) : ordersError ? (
                <div className="db-card">
                  <p style={{ color: '#f7c7c7', marginBottom: '0.75rem' }}>{ordersError}</p>
                  <button className="db-btn-outline" type="button" onClick={() => void loadAccount()}>Retry</button>
                </div>
              ) : orders.length > 0 ? (
                <>
                  <div className="db-orders-list">
                    {pagedOrders.map(order => {
                      const normalizedStatus = String(order.status || '');
                      const rawStatus = String((order as any).rawStatus || '').toLowerCase();
                      const statusIcon = rawStatus === 'completed' ? 'bi-check-circle-fill'
                        : rawStatus === 'cancelled' || rawStatus === 'failed' || rawStatus === 'refunded' ? 'bi-x-circle-fill'
                        : rawStatus === 'processing' ? 'bi-gear-fill'
                        : rawStatus === 'on-hold' ? 'bi-pause-circle-fill'
                        : rawStatus === 'pending' ? 'bi-clock-fill'
                        : 'bi-hourglass-split';
                      const isPaying = payingOrderId === (order as any).orderId;
                      return (
                        <article key={order.id} className="db-order-card">
                          <div className="db-order-card-header">
                            <div className="db-order-meta-group">
                              <span className="db-order-meta-label">Order ID</span>
                              <span className="db-order-meta-value">{order.id}</span>
                            </div>
                            <div className="db-order-meta-group">
                              <span className="db-order-meta-label">Placed On</span>
                              <span className="db-order-meta-value">{displayDate(order.date)}</span>
                            </div>
                            <div className="db-order-meta-group">
                              <span className="db-order-meta-label">Total Amount</span>
                              <span className="db-order-meta-value amount">{orderTotal(order)}</span>
                            </div>
                            <div className={`db-order-card-status ${statusClass(order.status)}`}>
                              <i className={`bi ${statusIcon}`}></i> {normalizedStatus}
                            </div>
                          </div>

                          <div className="db-order-card-body">
                            <div className="db-order-thumb-wrap">
                              {order.items.slice(0, 2).map((item, idx) => (
                                <div key={`${order.id}-${item.id}-${idx}`} className="db-order-thumb">
                                  {item.image ? <img src={item.image} alt={item.name} /> : <div style={{width:'100%',height:'100%',background:'#1f2a37'}} />}
                                </div>
                              ))}
                              {order.items.length > 2 && <div className="db-order-thumb db-order-thumb-more">+{order.items.length - 2}</div>}
                            </div>
                            <div className="db-order-product-info">
                              <div className="db-order-product-name">
                                {order.items.length > 1 ? `Multiple Items (${order.items.length})` : (order.items[0]?.name || 'Order')}
                              </div>
                              <div className="db-order-product-sub">
                                {order.items.length > 1
                                  ? order.items.slice(0, 3).map(item => item.name).join(' • ')
                                  : order.items[0]?.variant || 'Item details available in order view'}
                              </div>
                            </div>
                            <div className="db-order-actions">
                              {canPayOrder(String((order as any).rawStatus || '').toLowerCase()) && (
                                <button className="db-btn-track" onClick={() => void handlePayNow(order)} type="button" disabled={payingOrderId !== null}>
                                  {isPaying ? 'Processing...' : 'Pay Now'}
                                </button>
                              )}
                              <button className="db-btn-ghost" onClick={() => openOrder(order)} type="button">View Order Details</button>
                              <button className="db-btn-track" onClick={() => navigate(`/track-order?order=${encodeURIComponent(String(order.id))}`)} type="button">
                                Track / View
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {totalOrderPages > 1 && (
                    <div className="db-pagination">
                      <button className="db-page-btn" onClick={() => setOrderPage(prev => Math.max(1, prev - 1))} type="button" aria-label="Previous page">
                        <i className="bi bi-chevron-left"></i>
                      </button>
                      {Array.from({ length: totalOrderPages }, (_, index) => (
                        <button key={index + 1} className={`db-page-btn${orderPage === index + 1 ? ' active' : ''}`} onClick={() => setOrderPage(index + 1)} type="button">
                          {index + 1}
                        </button>
                      ))}
                      <button className="db-page-btn" onClick={() => setOrderPage(prev => Math.min(totalOrderPages, prev + 1))} type="button" aria-label="Next page">
                        <i className="bi bi-chevron-right"></i>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="db-card"><p style={{ color: '#9aa8b8', margin: 0 }}>No orders found.</p></div>
              )}
            </section>

            <section className={`db-tab ${activeTab==='wishlist'?'active':''}`} id="tab-wishlist">
              <div className="db-wishlist-header">
                <div><h2>My Wishlist ({wishlistItems.length})</h2><p>Products you saved on this device.</p></div>
                {wishlistItems.length > 0 && (
                  <div className="db-wishlist-header-actions">
                    <button className="db-wishlist-add-all-btn" onClick={handleWishlistAddAll} type="button">Add All to Cart</button>
                  </div>
                )}
              </div>
              {wishlistItems.length > 0 ? (
                <div className="db-wishlist-grid">
                  {wishlistItems.map(item => (
                    <ProductCard
                      key={item.id}
                      product={item as any}
                      showWishlistControls
                      onRemove={() => removeFromWishlist(item.id)}
                    />
                  ))}
                </div>
              ) : (
                <div className="db-card"><p style={{ color: '#9aa8b8', margin: 0 }}>Your wishlist is empty.</p></div>
              )}
            </section>

            <section className={`db-tab ${activeTab==='addresses'?'active':''}`} id="tab-addresses">
              <div className="db-addr-header">
                <div><h2>Manage Addresses ({addresses.length})</h2><p>Add, edit, or remove your saved delivery addresses.</p></div>
                <button className="db-addr-add-btn" onClick={() => openAddressModal()} type="button"><i className="bi bi-plus-lg"></i> Add New Address</button>
              </div>
              {addressStatus && (
                <div className="db-card" role="status" style={{ marginBottom: '1rem', color: addressStatus.type === 'error' ? '#f7c7c7' : '#b7f0c2' }}>
                  {addressStatus.message}
                </div>
              )}
              {addressesError ? (
                <div className="db-card">
                  <p style={{ color: '#f7c7c7', marginBottom: '0.75rem' }}>{addressesError}</p>
                  <button className="db-btn-outline" type="button" onClick={() => void loadAccount()}>Retry</button>
                </div>
              ) : addresses.length > 0 ? (
                <div className="db-address-grid">
                  {addresses.map((addr: any) => (
                    <div key={String(addr.id)} className="db-address-card">
                      <div className="db-addr-tags">
                        {(addr.tags || []).map((tag: string) => (<span key={tag} className={`db-addr-tag tag-${tag.toLowerCase()}`}>{tag}</span>))}
                      </div>
                      <button className="remove-btn db-address-remove" onClick={() => void handleRemoveAddress(addr)} aria-label="Remove address" type="button"><i className="bi bi-trash3"></i></button>
                      <div className="db-addr-name">{addr.name}</div>
                      <div className="db-addr-text">
                        {(addr.address_1 || addr.line1) && <>{addr.address_1 || addr.line1}<br /></>}
                        {addr.address_2 ? <>{addr.address_2}<br /></> : null}
                        {addr.city ? <>{addr.city}{addr.state && !addr.postcode ? `, ${addr.state}` : ''}<br /></> : null}
                        {(addr.state || addr.postcode) ? <>{[addr.state, addr.postcode].filter(Boolean).join(' - ')}<br /></> : null}
                        {!addr.address_2 && !addr.city && !addr.state && !addr.postcode && addr.line2 ? <>{addr.line2}<br /></> : null}
                        {addr.country ? <>{addr.country}</> : null}
                      </div>
                      {addr.phone && <div className="db-addr-phone"><i className="bi bi-telephone" /> {addr.phone}</div>}
                      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
                        <button className="db-btn-outline" onClick={() => openAddressModal(addr)} type="button">Edit</button>
                        <button className="db-btn-outline" onClick={() => void handleSetDefaultAddress(addr.id)} type="button">Set default</button>
                      </div>
                    </div>
                  ))}
                  <button className="db-add-addr-card" onClick={() => openAddressModal()} type="button"><i className="bi bi-geo-alt" /><span>Add another address</span></button>
                </div>
              ) : (
                <div className="db-card"><p style={{ color: '#9aa8b8', margin: 0 }}>No saved addresses.</p></div>
              )}
            </section>

            <section className={`db-tab ${activeTab==='payments'?'active':''}`} id="tab-payments">
              <div className="db-tab-heading"><h2>Payment History</h2><p>Order payment records from your account.</p></div>
              <div className="db-card">
                {ordersLoading ? (
                  <p style={{ color: '#9aa8b8', margin: 0 }}>Loading payment history...</p>
                ) : ordersError ? (
                  <div>
                    <p style={{ color: '#f7c7c7', marginBottom: '0.75rem' }}>Could not load payment history right now.</p>
                    <button className="db-btn-outline" type="button" onClick={() => void loadAccount()}>Retry</button>
                  </div>
                ) : orders.length > 0 ? (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="db-orders-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Date</th>
                          <th>Method</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Reference</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.map((o) => {
                          const raw = String((o as any).rawStatus || '').toLowerCase();
                          const paid = raw === 'completed' || raw === 'processing';
                          const paymentStatus = paid ? 'Paid' : raw === 'pending' ? 'Pending payment' : raw === 'failed' ? 'Failed' : raw === 'refunded' ? 'Refunded' : raw === 'cancelled' ? 'Cancelled' : raw === 'on-hold' ? 'On hold' : 'Unknown';
                          const badgeClass = paid ? 'completed' : raw === 'pending' ? 'payment-pending' : raw === 'failed' ? 'failed' : raw === 'refunded' ? 'refunded' : raw === 'cancelled' ? 'cancelled' : raw === 'on-hold' ? 'on-hold' : 'unknown';
                          const method = String((o as any).paymentMethodTitle || '').trim() || '—';
                          const txn = String((o as any).transactionId || '').trim();
                          return (
                            <tr key={String(o.id)}>
                              <td>{o.id}</td>
                              <td>{displayDate(o.date)}</td>
                              <td>{method}</td>
                              <td>{orderTotal(o)}</td>
                              <td><span className={`db-status-badge ${badgeClass}`}>{paymentStatus}</span></td>
                              <td style={{ fontFamily: 'monospace', fontSize: '1.2rem' }}>{txn || '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p style={{ color: '#9aa8b8', margin: 0 }}>No payment history available yet.</p>
                )}
              </div>
            </section>

            <section className={`db-tab ${activeTab==='settings'?'active':''}`} id="tab-settings">
              <div className="db-tab-heading"><h2>Settings</h2><p>Account and application information</p></div>
              <div className="db-card">
                <div className="db-card-heading db-card-heading-spaced">
                  <div className="db-settings-group-title">Account Information</div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Customer name</div><div className="db-settings-row-sub">Signed-in account profile</div></div>
                  <div style={{ color: '#e6e9ef', fontSize: '1.3rem' }}>{user.name || '—'}</div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Email</div><div className="db-settings-row-sub">Used for account access and order updates</div></div>
                  <div style={{ color: '#e6e9ef', fontSize: '1.3rem' }}>{user.email || '—'}</div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Customer ID</div><div className="db-settings-row-sub">WordPress/WooCommerce customer identifier</div></div>
                  <div style={{ color: '#e6e9ef', fontSize: '1.3rem' }}>{user.id ?? '—'}</div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Login status</div><div className="db-settings-row-sub">Current storefront session</div></div>
                  <div style={{ color: '#b7f0c2', fontSize: '1.3rem' }}>Signed in</div>
                </div>

                <div className="db-card-heading db-card-heading-offset">
                  <div className="db-settings-group-title">Privacy &amp; Security</div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Authentication</div><div className="db-settings-row-sub">Authentication is managed by the WordPress backend.</div></div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Logout</div><div className="db-settings-row-sub">Logging out revokes the existing authentication token for this session.</div></div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Password change / 2FA</div><div className="db-settings-row-sub">Password change and two-factor authentication are currently unavailable.</div></div>
                </div>

                <div className="db-card-heading db-card-heading-offset">
                  <div className="db-settings-group-title">Application Information</div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Application name</div></div>
                  <div style={{ color: '#e6e9ef', fontSize: '1.3rem' }}>ShopPrime</div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Store currency</div></div>
                  <div style={{ color: '#e6e9ef', fontSize: '1.3rem' }}>INR</div>
                </div>
                <div className="db-settings-row">
                  <div><div className="db-settings-row-label">Storefront platform</div></div>
                  <div style={{ color: '#e6e9ef', fontSize: '1.3rem' }}>WordPress + WooCommerce</div>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>

      {showOrderDetail && selectedOrder && (
      <div className="modal-overlay" onClick={() => setShowOrderDetail(false)}>
        <div className="modal-container" onClick={e => e.stopPropagation()}>
          <div className="modal-header">
            <h3>Order Details</h3>
            <button className="modal-close" onClick={() => setShowOrderDetail(false)} type="button" aria-label="Close">
              <i className="bi bi-x-lg" />
            </button>
          </div>
          <div className="modal-body">
            <div className="order-detail-section">
              <h4>Order Summary</h4>
              <div className="order-summary-grid">
                <div className="order-summary-item"><span className="order-summary-label">Order ID</span><span className="order-summary-value">{selectedOrder.id}</span></div>
                <div className="order-summary-item"><span className="order-summary-label">Date</span><span className="order-summary-value">{displayDate(selectedOrder.date)}</span></div>
                <div className="order-summary-item"><span className="order-summary-label">Status</span><span className={`order-summary-value db-status-badge ${statusClass(selectedOrder.status)}`}>{String(selectedOrder.status || '').toLowerCase()}</span></div>
                <div className="order-summary-item"><span className="order-summary-label">Total</span><span className="order-summary-value">{orderTotal(selectedOrder)}</span></div>
              </div>
            </div>

            <div className="order-detail-section">
              <h4>Items ({selectedOrder.items?.length || 0})</h4>
              <div className="order-items-list">
                {(selectedOrder.items || []).map((item: any, idx: number) => (
                  <div key={`${item.id}-${idx}`} className="order-item-row">
                    {item.image ? <img src={item.image} alt={item.name} className="order-item-img" /> : <div className="order-item-img" style={{background:'#1f2a37'}} />}
                    <div className="order-item-info">
                      <div className="order-item-name">{item.name}</div>
                      <div className="order-item-meta">{item.variant ? `${item.variant} • ` : ''}Qty: {item.qty}</div>
                    </div>
                    <div className="order-item-price">{formatCurrency(Number(item.price || 0) * Number(item.qty || 0), (selectedOrder as any).currency || 'INR')}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="order-detail-section order-totals">
              <div className="order-total-row"><span>Subtotal</span><span>{typeof selectedOrder.subtotal === 'number' ? formatCurrency(selectedOrder.subtotal, (selectedOrder as any).currency || 'INR') : '—'}</span></div>
              <div className="order-total-row"><span>Shipping</span><span>{selectedOrder.shipping === 'FREE' ? 'FREE' : (typeof selectedOrder.shipping === 'number' ? formatCurrency(selectedOrder.shipping, (selectedOrder as any).currency || 'INR') : '—')}</span></div>
              <div className="order-total-row"><span>Tax</span><span>{typeof selectedOrder.tax === 'number' ? formatCurrency(selectedOrder.tax, (selectedOrder as any).currency || 'INR') : '—'}</span></div>
              <div className="order-total-row order-total-final"><span>Total</span><span>{orderTotal(selectedOrder)}</span></div>
            </div>

            {(selectedOrder as any).lastSeenTime ? (
              <div className="order-detail-section">
                <h4>Status update</h4>
                <p style={{ color: '#9aa8b8', margin: 0 }}>Last updated: {(selectedOrder as any).lastSeenTime}</p>
              </div>
            ) : null}
          </div>
          <div className="modal-footer">
            <button className="modal-btn-secondary" onClick={() => setShowOrderDetail(false)} type="button">Close</button>
            <button className="modal-btn-primary" onClick={() => { setShowOrderDetail(false); navigate(`/track-order?order=${encodeURIComponent(String(selectedOrder.id))}`); }} type="button">
              <i className="bi bi-truck me-1" />Track / View Order
            </button>
          </div>
        </div>
      </div>
    )}

      {deleteTarget && (() => {
        const replacementOptions = addresses.filter((a: any) => String(a.id) !== String((deleteTarget as any).id));
        const onlyReplacement = replacementOptions.length === 1 ? replacementOptions[0] as any : null;
        return (
        <div className="modal-overlay" onClick={() => { setDeleteTarget(null); setReplacementDefaultId(''); }}>
          <div className="modal-container" onClick={e => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-header">
              <h3>Remove default address</h3>
              <button className="modal-close" onClick={() => { setDeleteTarget(null); setReplacementDefaultId(''); }} type="button" aria-label="Close"><i className="bi bi-x-lg" /></button>
            </div>
            <div className="modal-body">
              <p style={{ color: '#cbd5e1' }}>
                {onlyReplacement
                  ? `This address is set as default. "${onlyReplacement.name} — ${onlyReplacement.line1}" will become the new default address.`
                  : 'This address is set as default. Choose a replacement default address before removing it.'}
              </p>
              {replacementOptions.length > 1 && (
                <label style={{ display: 'block', color: '#cbd5e1' }}>
                  Replacement default
                  <select className="form-select addr-input" value={replacementDefaultId} onChange={(e) => setReplacementDefaultId(e.target.value)} style={{ marginTop: '0.5rem' }}>
                    <option value="">Select a replacement address</option>
                    {replacementOptions.map((a: any) => (
                      <option key={String(a.id)} value={String(a.id)}>{a.name} — {a.line1}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="modal-footer">
              <button className="modal-btn-secondary" onClick={() => { setDeleteTarget(null); setReplacementDefaultId(''); }} type="button">Cancel</button>
              <button className="modal-btn-danger" onClick={() => void confirmDeleteDefaultAddress()} type="button">Remove address</button>
            </div>
          </div>
        </div>
        );
      })()}

      {showAddressModal && (
        <div className="modal fade show modal-overlay" id="addAddressModal" tabIndex={-1} aria-labelledby="addAddressModalLabel" aria-modal="true" role="dialog" style={{ display: 'block', paddingLeft: 0 }} onClick={closeAddressModal}>
          <div className="modal-dialog modal-dialog-centered modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-content address-modal-content">
              <div className="modal-header address-modal-header">
                <h5 className="modal-title address-modal-title" id="addAddressModalLabel">{editingAddressId ? 'Edit Address' : 'Add New Address'}</h5>
                <button type="button" className="btn-close btn-close-white" aria-label="Close" onClick={closeAddressModal}></button>
              </div>
              <div className="modal-body address-modal-body">
                {addressStatus && (
                  <div className={`alert ${addressStatus.type === 'error' ? 'alert-danger' : 'alert-success'}`} role="status" style={{ marginBottom: '1rem' }}>
                    {addressStatus.message}
                  </div>
                )}
                <form id="addAddressForm" noValidate onSubmit={e => { e.preventDefault(); void handleSaveAddress(); }}>
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="addr-label">FULL NAME</label>
                      <input type="text" className="form-control addr-input" placeholder="e.g. Alex Rivers" value={addressForm.name} onChange={e => handleAddressInputChange('name', e.target.value)} />
                    </div>
                    <div className="col-md-6">
                      <label className="addr-label">PHONE NUMBER</label>
                      <input type="tel" className="form-control addr-input" placeholder="10-digit mobile number" value={addressForm.phone} onChange={e => handleAddressInputChange('phone', e.target.value)} />
                    </div>
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="addr-label">PIN CODE (ZIP CODE)</label>
                      <input type="text" className="form-control addr-input" placeholder="6-digit code" value={addressForm.pincode} onChange={e => handleAddressInputChange('pincode', e.target.value)} />
                    </div>
                    <div className="col-md-6">
                      <label className="addr-label">LOCALITY</label>
                      <input type="text" className="form-control addr-input" placeholder="e.g. Sector 12, Area" value={addressForm.locality} onChange={e => handleAddressInputChange('locality', e.target.value)} />
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="addr-label">ADDRESS (AREA AND STREET)</label>
                    <textarea className="form-control addr-input addr-textarea" rows={3} placeholder="Flat, House no., Building, Company, Apartment" value={addressForm.street} onChange={e => handleAddressInputChange('street', e.target.value)} />
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="addr-label">CITY / DISTRICT / TOWN</label>
                      <input type="text" className="form-control addr-input" placeholder="Enter City" value={addressForm.city} onChange={e => handleAddressInputChange('city', e.target.value)} />
                    </div>
                    <div className="col-md-6">
                      <label className="addr-label">STATE</label>
                      <select className="form-select addr-input" value={addressForm.state} onChange={e => handleAddressInputChange('state', e.target.value)}>
                        <option value="">Select State</option>
                        <option>Andhra Pradesh</option>
                        <option>California</option>
                        <option>Delhi</option>
                        <option>Gujarat</option>
                        <option>Karnataka</option>
                        <option>Maharashtra</option>
                        <option>New York</option>
                        <option>Rajasthan</option>
                        <option>Tamil Nadu</option>
                        <option>Texas</option>
                        <option>Uttar Pradesh</option>
                        <option>West Bengal</option>
                      </select>
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="addr-label">ADDRESS TYPE</label>
                    <div className="d-flex gap-3 mt-2">
                      <button type="button" className={`addr-type-btn ${addressForm.type === 'HOME' ? 'active' : ''}`} onClick={() => handleAddressInputChange('type', 'HOME')}>
                        <i className="bi bi-house-door" /> Home
                      </button>
                      <button type="button" className={`addr-type-btn ${addressForm.type === 'WORK/OFFICE' ? 'active' : ''}`} onClick={() => handleAddressInputChange('type', 'WORK/OFFICE')}>
                        <i className="bi bi-briefcase" /> Work/Office
                      </button>
                    </div>
                  </div>
                  <div className="form-check">
                    <input className="form-check-input" type="checkbox" id="addr-default" checked={addressForm.isDefault} onChange={e => handleAddressInputChange('isDefault', e.target.checked)} />
                    <label className="form-check-label" htmlFor="addr-default" style={{ color: '#aaa', fontSize: '1.3rem' }}>
                      Set as Default Address
                    </label>
                  </div>
                </form>
              </div>
              <div className="modal-footer address-modal-footer">
                <button type="button" className="btn addr-cancel-btn" onClick={closeAddressModal} disabled={addressSaving}>Cancel</button>
                <button type="button" className="btn addr-save-btn" onClick={() => void handleSaveAddress()} disabled={addressSaving}>
                  {addressSaving ? 'Saving...' : (editingAddressId ? 'Update Address' : 'Save Address')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
