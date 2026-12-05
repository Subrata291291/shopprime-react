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

function money(value: unknown, currency?: string): string {
  return typeof value === 'number' && Number.isFinite(value) ? formatCurrency(value, currency || 'INR') : '—';
}

function statusLabel(rawStatus: string, displayStatus: string): string {
  if (displayStatus) return displayStatus;
  switch (rawStatus) {
    case 'pending': return 'Payment Pending';
    case 'processing': return 'Processing';
    case 'on-hold': return 'On Hold';
    case 'completed': return 'Completed';
    case 'failed': return 'Failed';
    case 'cancelled': return 'Cancelled';
    case 'refunded': return 'Refunded';
    default: return 'Unknown';
  }
}

export default function TrackOrder() {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order');
  const { isLoggedIn } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const load = useCallback(async () => {
    const fallbackOrder = () => {
      const stored = window.sessionStorage.getItem('shopprime_last_order');
      if (!stored) return null;
      try { return JSON.parse(stored) as Order; } catch { return null; }
    };

    setLoading(true);
    setError('');
    const stored = fallbackOrder();
    if (!orderId) {
      if (stored) setOrder(stored);
      else setError('No order selected.');
      setLoading(false);
      return;
    }

    try {
      if (isLoggedIn) {
        const data = await api.getOrder(orderId);
        if (data) { setOrder(data); setLoading(false); return; }
      }

      const token = (stored as any)?.guestOrderToken;
      if (stored && String(stored.id) === String(orderId) && token) {
        const guest = await api.getGuestOrder(orderId, String(token));
        if (guest) { setOrder({ ...stored, ...guest }); setLoading(false); return; }
      }

      if (stored && String(stored.id) === String(orderId)) setOrder(stored);
      else setError('Order not found or access is not available for this order.');
    } catch {
      if (stored && String(stored.id) === String(orderId)) setOrder(stored);
      else setError('Could not load this order right now.');
    } finally {
      setLoading(false);
    }
  }, [orderId, isLoggedIn]);

  useEffect(() => { void load(); }, [load]);

  const handlePayNow = useCallback(async () => {
    if (!order || paying) return;
    const rawStatus = String((order as any).rawStatus || '').toLowerCase();
    const numericOrderId = Number((order as any).orderId ?? 0);
    if (!canPayOrder(rawStatus) || !Number.isFinite(numericOrderId) || numericOrderId <= 0) return;
    setPaymentMessage(null);
    setPaying(true);
    try {
      const paymentToken = (order as any).paymentToken || undefined;
      const razorpayOrder = await api.createRazorpayOrder(numericOrderId, paymentToken);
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
              await api.verifyRazorpayPayment(numericOrderId, paymentToken, payment);
              setPaymentMessage({ type: 'success', message: 'Payment successful. Order status updated.' });
              await load();
              resolve();
            } catch (err: any) { reject(err); }
          },
        });
        rzp.open();
      });
    } catch (err: any) {
      const msg = err?.response?.data?.message || (err?.message && !String(err.message).startsWith('Request failed with status code') ? err.message : '') || 'Payment could not be completed. Please try again.'; setPaymentMessage({ type: 'error', message: msg });
    } finally {
      setPaying(false);
    }
  }, [order, paying, load]);

  if (loading) {
    return <div className="container page-message"><p>Loading order details…</p></div>;
  }

  if (!order) {
    return (
      <div className="container page-message">
        <p>{error || 'Order not found.'}</p>
        <Link to="/my-account" className="db-btn-outline" style={{ display: 'inline-block', marginTop: '1rem' }}>Go to My Account</Link>
      </div>
    );
  }

  const rawStatus = String((order as any).rawStatus || '').toLowerCase();
  const display = statusLabel(rawStatus, String(order.status || ''));
  const isPendingPayment = rawStatus === 'pending';
  const isFailed = rawStatus === 'failed';
  const isCancelled = rawStatus === 'cancelled';
  const isRefunded = rawStatus === 'refunded';
  const isOnHold = rawStatus === 'on-hold';
  const isProcessing = rawStatus === 'processing';
  const isCompleted = rawStatus === 'completed';
  const currency = (order as any).currency || 'INR';

  const statusExplanation = isPendingPayment
    ? 'Payment is still pending for this order. The order has not been confirmed as paid yet. Complete payment to proceed.'
    : isFailed
    ? 'The payment for this order failed. If you were charged, please contact support with your order ID.'
    : isCancelled
    ? 'This order has been cancelled.'
    : isRefunded
    ? 'This order has been refunded.'
    : isOnHold
    ? 'This order is on hold. Please contact support if you need help.'
    : isProcessing
    ? 'Payment received. Your order is being processed.'
    : isCompleted
    ? 'This order is completed.'
    : 'Order status is shown based on the latest store record. Detailed carrier tracking events are not available.';

  return (
    <div className="container to-page">
      <nav className="to-breadcrumb" aria-label="breadcrumb">
        <Link to="/">Home</Link>
        <i className="bi bi-chevron-right" />
        <span>Track Order</span>
      </nav>

      <div className="to-title-row">
        <div>
          <h1>Track Your Order</h1>
          <div className="to-order-meta">
            <span className="to-order-id-badge">Order ID: {String(order.id).startsWith('#') ? order.id : `#${order.id}`}</span>
            <span className="to-order-date">Order Date: {order.date || '—'}</span>
          </div>
        </div>
        <div className="to-est-delivery">
          <div className="to-est-label">Current Status</div>
          <div className="to-est-date">{display}</div>
        </div>
      </div>

      <div className="to-layout">
        <div className="to-map-card">
          <div className="to-map-header">
            <div className="to-map-title">
              <i className="bi bi-box-seam" />
              Order Status
            </div>
            <span className="to-on-schedule">{display}</span>
          </div>

          <div className="to-activity" style={{ padding: '2rem' }}>
            <div className="to-activity-title">Status summary</div>
            {paymentMessage && (
              <div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', borderRadius: 8, background: paymentMessage.type === 'success' ? '#16321d' : '#3a1d1d', color: paymentMessage.type === 'success' ? '#b7f0c2' : '#f7c7c7' }}>
                {paymentMessage.message}
              </div>
            )}
            <div className="db-order-card-status-row" style={{ marginBottom: '1rem' }}>
              <span className={`db-status-badge ${String(display).toLowerCase().replace(/\s+/g, '-')}`}>{display}</span>
            </div>
            <p style={{ color: '#9aa8b8', margin: 0, lineHeight: 1.7 }}>{statusExplanation}</p>
            {isPendingPayment && canPayOrder(rawStatus) && (
              <div style={{ marginTop: '1rem' }}>
                <button className="db-btn-track" type="button" onClick={() => void handlePayNow()} disabled={paying}>
                  {paying ? 'Processing...' : 'Pay Now'}
                </button>
              </div>
            )}
            <p style={{ color: '#9aa8b8', marginTop: '1rem', marginBottom: 0, lineHeight: 1.7 }}>
              Detailed carrier tracking events are not available for this order.
            </p>
            {(order as any).lastSeenTime ? (
              <p style={{ color: '#9aa8b8', marginTop: '1rem', marginBottom: 0 }}>Last updated: {(order as any).lastSeenTime}</p>
            ) : null}
          </div>
        </div>

        <div className="to-sidebar">
          <div className="to-card">
            <div className="to-card-title">In This Order</div>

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
                <div>
                  <div className="to-ship-name">{item.name || 'Product'}</div>
                  <div className="to-ship-meta">Qty: {item.qty ?? 0}{item.variant ? ` • ${item.variant}` : ''}</div>
                  <div className="to-ship-meta to-ship-price-meta">
                    {typeof item.price === 'number' ? money(item.price, currency) : '—'}
                  </div>
                </div>
              </div>
            ))}

            {typeof (order as any).tax === 'number' && (
              <div className="to-price-line">
                <span className="to-price-label">Tax</span>
                <span className="to-price-val">{money((order as any).tax, currency)}</span>
              </div>
            )}
            {typeof order.shipping === 'number' && (
              <div className="to-price-line">
                <span className="to-price-label">Shipping</span>
                <span className="to-price-val">{money(order.shipping, currency)}</span>
              </div>
            )}

            <div className="to-total-row">
              <span className="to-total-label">Total</span>
              <span className="to-total-val">{money(order.total, currency)}</span>
            </div>
          </div>

          <div className="to-help-card">
            <div className="to-help-title">
              <i className="bi bi-question-circle-fill" />
              Need Help?
            </div>
            <p className="to-help-text">
              If you need help with this order, contact store support with your order ID.
            </p>
            <Link to="/my-account" className="to-help-btn">Back to My Account</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
