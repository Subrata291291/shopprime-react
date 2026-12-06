import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';
import { canPayOrder } from '../../services/wp';
import { formatCurrency } from '../../utils/currency';
import { useAuth } from '../../context/AuthContext';
import type { Order } from '../../services/api';
import './TrackOrder.css';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const loadRazorpayCheckout = (): Promise<void> => new Promise((resolve, reject) => {
  if (window.Razorpay) { resolve(); return; }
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

const statusLabel = (status: unknown): string => {
  const normalized = String(status || '').trim().toLowerCase();
  switch (normalized) {
    case 'pending': return 'Pending payment';
    case 'processing': return 'Processing';
    case 'on-hold': return 'On hold';
    case 'completed': return 'Completed';
    case 'cancelled': return 'Cancelled';
    case 'refunded': return 'Refunded';
    case 'failed': return 'Failed';
    default:
      if (!normalized) return 'Pending';
      return normalized.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
};

const getStatusTone = (status: unknown): string => {
  const s = String(status || '').toLowerCase();
  if (s === 'completed' || s === 'delivered') return 'is-success';
  if (s === 'processing') return 'is-info';
  if (s === 'on-hold' || s === 'pending') return 'is-warning';
  if (s === 'cancelled' || s === 'failed' || s === 'refunded') return 'is-danger';
  return 'is-neutral';
};

const statusExplanation = (status: unknown): string => {
  const s = String(status || '').toLowerCase();
  if (s === 'pending' || s === 'failed') return 'This order is awaiting payment or payment confirmation.';
  if (s === 'processing') return 'Payment has been received and the order is being processed.';
  if (s === 'on-hold') return 'This order is currently on hold. Please contact support if you need help.';
  if (s === 'completed') return 'This order has been completed.';
  if (s === 'cancelled') return 'This order was cancelled.';
  if (s === 'refunded') return 'This order has been refunded.';
  return 'Order status is shown based on the latest store update.';
};

function money(value: unknown, currency?: string) {
  return formatCurrency(Number(value) || 0, currency || 'INR');
}

function normalizeOrderId(value: string): string {
  return String(value || '').trim().replace(/^#/, '');
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function TrackOrder() {
  const [searchParams, setSearchParams] = useSearchParams();
  const orderIdParam = normalizeOrderId(searchParams.get('order') || '');
  const guestTokenFromUrl = String(searchParams.get('token') || searchParams.get('guest_token') || '').trim();
  const { isLoggedIn } = useAuth();

  const [orderNumberInput, setOrderNumberInput] = useState(orderIdParam);
  const [billingEmail, setBillingEmail] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ orderNumber?: string; billingEmail?: string }>({});
  const [paying, setPaying] = useState(false);
  const [payMessage, setPayMessage] = useState('');

  const loadByToken = useCallback(async (id: string, token: string) => {
    setLoading(true);
    setLookupError('');
    try {
      const result = await api.getGuestOrder(id, token);
      if (result) {
        setOrder(result);
      } else {
        setLookupError('We could not find an order matching those details. Please check your order number and try again.');
      }
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 403) {
        setLookupError('We could not find an order matching those details. Please check your order number and try again.');
      } else {
        setLookupError('Unable to load order details right now. Please check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const loadByAuth = useCallback(async (id: string) => {
    setLoading(true);
    setLookupError('');
    try {
      const result = await api.getOrder(id);
      if (result) {
        setOrder(result);
      } else {
        setLookupError('We could not find an order matching those details. Please check your order number and try again.');
      }
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 403) {
        setLookupError('We could not find an order matching those details. Please check your order number and try again.');
      } else {
        setLookupError('Unable to load order details right now. Please check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!orderIdParam) return;

    if (guestTokenFromUrl) {
      sessionStorage.setItem(`zyra_guest_order_token_${normalizeOrderId(orderIdParam)}`, guestTokenFromUrl);
      void loadByToken(orderIdParam, guestTokenFromUrl);
      return;
    }

    const storedToken = sessionStorage.getItem(`zyra_guest_order_token_${normalizeOrderId(orderIdParam)}`) || '';
    if (storedToken) {
      void loadByToken(orderIdParam, storedToken);
      return;
    }

    if (isLoggedIn) {
      void loadByAuth(orderIdParam);
      return;
    }
  }, [guestTokenFromUrl, isLoggedIn, loadByAuth, loadByToken, orderIdParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setPayMessage('');

    const normalizedOrder = normalizeOrderId(orderNumberInput);
    const normalizedEmail = billingEmail.trim();
    const nextErrors: { orderNumber?: string; billingEmail?: string } = {};
    if (!normalizedOrder) nextErrors.orderNumber = 'Enter your order number.';
    if (!normalizedEmail) nextErrors.billingEmail = 'Enter your billing email address.';
    else if (!isValidEmail(normalizedEmail)) nextErrors.billingEmail = 'Enter a valid email address.';
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setLoading(true);
    try {
      let result: Order | undefined;
      if (isLoggedIn) {
        result = await api.getOrder(normalizedOrder);
        // If logged-in lookup fails (not owner / not found), do not fall back to guest email lookup.
      } else {
        result = await api.lookupGuestOrder(normalizedOrder, normalizedEmail);
      }

      if (result) {
        setOrder(result);
        setSearchParams({ order: normalizedOrder });
      } else {
        setOrder(null);
        setLookupError('We could not find an order matching those details. Please check your order number and billing email address.');
      }
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 403 || status === 400) {
        setLookupError('We could not find an order matching those details. Please check your order number and billing email address.');
      } else {
        setLookupError('Unable to track your order right now. Please check your connection and try again.');
      }
      setOrder(null);
    } finally {
      setLoading(false);
    }
  };

  const handleTrackAnother = () => {
    setOrder(null);
    setLookupError('');
    setPayMessage('');
    setFieldErrors({});
    setOrderNumberInput('');
    setBillingEmail('');
    setSearchParams({});
  };

  const handlePayNow = async () => {
    if (!order || !canPayOrder(order.rawStatus || order.status)) return;
    setPaying(true);
    setPayMessage('');
    try {
      const paymentOrderId = Number((order as any).paymentOrderId || (order as any).numericId || normalizeOrderId(order.id));
      const paymentToken = (order as any).paymentToken || undefined;
      const rpOrder = await api.createRazorpayOrder(paymentOrderId, paymentToken);
      await loadRazorpayCheckout();
      await new Promise<void>((resolve, reject) => {
        const rzp = new window.Razorpay!({
          key: rpOrder.key_id,
          amount: rpOrder.amount,
          currency: rpOrder.currency || 'INR',
          name: 'Zyra Luxe',
          description: `Order ${order.id}`,
          order_id: rpOrder.razorpay_order_id,
          prefill: rpOrder.prefill || {},
          notes: rpOrder.notes || {},
          theme: { color: '#3d7cff' },
          handler: async (response: any) => {
            try {
              const verify = await api.verifyRazorpayPayment(paymentOrderId, paymentToken, response);
              if (verify?.paid) {
                setPayMessage('Payment successful. Order status updated.');
                const refreshed = await api.getOrder(String(paymentOrderId));
                if (refreshed) setOrder(refreshed);
                resolve();
              } else {
                reject(new Error('Payment verification did not confirm the order.'));
              }
            } catch (error) {
              reject(error);
            }
          },
          modal: { ondismiss: () => reject(new Error('Payment window was closed before completion.')) },
        });
        rzp.open();
      });
    } catch (error: any) {
      setPayMessage(error?.response?.data?.message || error?.message || 'Unable to start payment right now.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="to-page">
      <div className="container">
        <div className="to-breadcrumb">
          <Link to="/">Home</Link>
          <i className="bi bi-chevron-right" />
          <span>Track Your Order</span>
        </div>

        {!order && (
          <div className="to-lookup-shell">
            <div className="to-lookup-card">
              <div className="to-lookup-icon"><i className="bi bi-box-seam" aria-hidden="true" /></div>
              <p className="to-eyebrow">Order tracking</p>
              <h1 className="to-lookup-title">Track Your Order</h1>
              <p className="to-lookup-desc">
                Enter your order details below to check the latest status of your purchase.
              </p>

              <form className="to-lookup-form" onSubmit={handleSubmit} noValidate>
                <div className="to-field">
                  <label className="to-label" htmlFor="track-order-number">Order Number</label>
                  <div className={`to-input-wrap ${fieldErrors.orderNumber ? 'has-error' : ''}`}>
                    <span className="to-input-icon"><i className="bi bi-hash" aria-hidden="true" /></span>
                    <input
                      id="track-order-number"
                      className="to-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="e.g. 1234"
                      value={orderNumberInput}
                      onChange={(e) => setOrderNumberInput(e.target.value)}
                      aria-invalid={!!fieldErrors.orderNumber}
                      aria-describedby={fieldErrors.orderNumber ? 'track-order-number-error' : undefined}
                    />
                  </div>
                  {fieldErrors.orderNumber && <p id="track-order-number-error" className="to-field-error">{fieldErrors.orderNumber}</p>}
                </div>

                <div className="to-field">
                  <label className="to-label" htmlFor="track-order-email">Billing Email Address</label>
                  <div className={`to-input-wrap ${fieldErrors.billingEmail ? 'has-error' : ''}`}>
                    <span className="to-input-icon"><i className="bi bi-envelope" aria-hidden="true" /></span>
                    <input
                      id="track-order-email"
                      className="to-input"
                      type="email"
                      autoComplete="email"
                      placeholder="Email used at checkout"
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      aria-invalid={!!fieldErrors.billingEmail}
                      aria-describedby={fieldErrors.billingEmail ? 'track-order-email-error' : undefined}
                    />
                  </div>
                  {fieldErrors.billingEmail && <p id="track-order-email-error" className="to-field-error">{fieldErrors.billingEmail}</p>}
                </div>

                {lookupError && (
                  <div className="to-alert to-alert-error" role="alert">
                    <i className="bi bi-exclamation-circle" aria-hidden="true" />
                    <span>{lookupError}</span>
                  </div>
                )}

                <button type="submit" className="btn btn-primary btn-shop to-submit-btn" disabled={loading}>
                  {loading ? (
                    <>
                      <span className="to-spinner" aria-hidden="true" />
                      Tracking order...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-search" aria-hidden="true" />
                      Track My Order
                    </>
                  )}
                </button>
              </form>

              <p className="to-lookup-note">
                <i className="bi bi-shield-check" aria-hidden="true" />
                For your security, order details are shown only when the order information matches.
              </p>

              {isLoggedIn && (
                <p className="to-lookup-alt">
                  Signed in? You can also view your orders from <Link to="/my-account">My Account</Link>.
                </p>
              )}
            </div>
          </div>
        )}

        {loading && order && (
          <div className="to-inline-loading" aria-live="polite">
            <span className="to-spinner" aria-hidden="true" /> Updating order details...
          </div>
        )}

        {order && (
          <>
            <div className="to-title-row">
              <div>
                <p className="to-eyebrow">Order details</p>
                <h1 className="to-result-title">Track Your Order</h1>
                <div className="to-order-meta">
                  <span className="to-order-id-badge">{order.id}</span>
                  <span className="to-order-date">Placed on {order.date || '—'}</span>
                </div>
              </div>
              <button type="button" className="btn btn-soft to-track-another-btn" onClick={handleTrackAnother}>
                <i className="bi bi-arrow-left" aria-hidden="true" /> Track Another Order
              </button>
            </div>

            {payMessage && (
              <div className={`to-alert ${/success/i.test(payMessage) ? 'to-alert-success' : 'to-alert-error'}`} role="status" style={{ marginBottom: '2rem' }}>
                <i className={`bi ${/success/i.test(payMessage) ? 'bi-check-circle' : 'bi-exclamation-circle'}`} aria-hidden="true" />
                <span>{payMessage}</span>
              </div>
            )}

            <div className="to-layout">
              <div className="to-main">
                <div className="to-card">
                  <div className="to-card-title">Order Status</div>
                  <div className="to-status-row">
                    <span className={`to-status-badge ${getStatusTone(order.rawStatus || order.status)}`}>
                      {statusLabel(order.rawStatus || order.status)}
                    </span>
                    {order.paymentMethod ? <span className="to-meta-pill">Payment: {String(order.paymentMethod)}</span> : null}
                  </div>
                  <p className="to-status-copy">{statusExplanation(order.rawStatus || order.status)}</p>

                  {canPayOrder(order.rawStatus || order.status) && (
                    <div className="to-pay-box">
                      <div>
                        <div className="to-pay-title">Payment required</div>
                        <p className="to-pay-copy">This order is awaiting payment. You can complete payment securely now.</p>
                      </div>
                      <button className="btn btn-primary btn-shop" type="button" onClick={() => void handlePayNow()} disabled={paying}>
                        {paying ? 'Processing...' : 'Pay Now'}
                      </button>
                    </div>
                  )}

                  <p className="to-muted-note">
                    Detailed carrier tracking events are not available for this order.
                  </p>
                </div>

                <div className="to-card">
                  <div className="to-card-title">Delivery &amp; Payment</div>
                  <div className="to-detail-grid">
                    <div className="to-detail-item">
                      <span className="to-detail-label">Order date</span>
                      <span className="to-detail-value">{order.date || '—'}</span>
                    </div>
                    <div className="to-detail-item">
                      <span className="to-detail-label">Payment method</span>
                      <span className="to-detail-value">{order.paymentMethod || '—'}</span>
                    </div>
                    <div className="to-detail-item">
                      <span className="to-detail-label">Payment status</span>
                      <span className="to-detail-value">{statusLabel(order.rawStatus || order.status)}</span>
                    </div>
                    <div className="to-detail-item">
                      <span className="to-detail-label">Shipping</span>
                      <span className="to-detail-value">
                        {typeof order.shipping === 'number' ? money(order.shipping, order.currency) : (order.shipping || '—')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="to-sidebar">
                <div className="to-card">
                  <div className="to-card-title">Items in this order</div>
                  <div className="to-items">
                    {(order.items || []).map((item: any, idx: number) => (
                      <div key={`${item.id}-${idx}`} className="to-ship-item">
                        <div className="to-ship-img">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name || 'Product'}
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                const fallback = e.currentTarget.nextElementSibling as HTMLElement | null;
                                if (fallback) fallback.hidden = false;
                              }}
                            />
                          ) : null}
                          <div className="to-ship-img-fallback" hidden={!!item.image}>No image</div>
                        </div>
                        <div className="to-ship-info">
                          <div className="to-ship-name">{item.name || 'Product'}</div>
                          <div className="to-ship-meta">Qty: {item.qty ?? 0}{item.variant ? ` • ${item.variant}` : ''}</div>
                          <div className="to-ship-meta to-ship-price-meta">
                            {typeof item.price === 'number' ? money(item.price, order.currency) : '—'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {typeof (order as any).subtotal === 'number' && (
                    <div className="to-price-line">
                      <span className="to-price-label">Subtotal</span>
                      <span className="to-price-val">{money((order as any).subtotal, order.currency)}</span>
                    </div>
                  )}
                  {typeof (order as any).tax === 'number' && (order as any).tax > 0 && (
                    <div className="to-price-line">
                      <span className="to-price-label">Tax</span>
                      <span className="to-price-val">{money((order as any).tax, order.currency)}</span>
                    </div>
                  )}
                  {typeof order.shipping === 'number' && (
                    <div className="to-price-line">
                      <span className="to-price-label">Shipping</span>
                      <span className="to-price-val">{money(order.shipping, order.currency)}</span>
                    </div>
                  )}

                  <div className="to-total-row">
                    <span className="to-total-label">Total</span>
                    <span className="to-total-val">{money(order.total, order.currency)}</span>
                  </div>
                </div>

                <div className="to-help-card">
                  <div className="to-help-title">
                    <i className="bi bi-question-circle-fill" aria-hidden="true" />
                    Need Help?
                  </div>
                  <p className="to-help-text">
                    If you need help with this order, contact support with your order number.
                  </p>
                  <a href="mailto:zyraluxeofficial@gmail.com" className="to-help-btn">Contact Support</a>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
