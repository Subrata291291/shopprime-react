import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/currency';
import { useAuth } from '../../context/AuthContext';
import type { Order } from '../../services/api';
import './TrackOrder.css';

const STEP_DEFS = [
  { label: 'Ordered', icon: 'bi-check-lg', status: 'Ordered' },
  { label: 'Shipped', icon: 'bi-truck', status: 'Shipped' },
  { label: 'In Transit', icon: 'bi-box-seam', status: 'In Transit' },
  { label: 'Delivered', icon: 'bi-house-door', status: 'Delivered' },
] as const;

const STATUS_RANK: Record<string, number> = {
  Ordered: 0,
  Shipped: 1,
  'In Transit': 2,
  Delivered: 3,
};

function money(value: unknown, currency?: string): string {
  return typeof value === 'number' && Number.isFinite(value) ? formatCurrency(value, currency || 'INR') : '—';
}

export default function TrackOrder() {
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order');
  const { isLoggedIn } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const fallbackOrder = () => {
      const stored = window.sessionStorage.getItem('shopprime_last_order');
      if (!stored) return null;
      try {
        return JSON.parse(stored) as Order;
      } catch {
        return null;
      }
    };

    const load = async () => {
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
          if (cancelled) return;
          if (data) {
            setOrder(data);
            setLoading(false);
            return;
          }
        }

        // Guest access requires secure token (stored only in the current session after checkout).
        const token = (stored as any)?.guestOrderToken;
        if (stored && String(stored.id) === String(orderId) && token) {
          const guest = await api.getGuestOrder(orderId, String(token));
          if (cancelled) return;
          if (guest) {
            setOrder({ ...stored, ...guest });
            setLoading(false);
            return;
          }
        }

        if (!cancelled) {
          if (stored && String(stored.id) === String(orderId)) setOrder(stored);
          else setError('Order not found or access is not available for this order.');
        }
      } catch {
        if (!cancelled) {
          if (stored && String(stored.id) === String(orderId)) setOrder(stored);
          else setError('Could not load this order right now.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => { cancelled = true; };
  }, [orderId, isLoggedIn]);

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

  const status = String(order.status || 'Ordered');
  const currentRank = STATUS_RANK[status] ?? 0;
  const isCancelled = status.toLowerCase() === 'cancelled';
  const currency = (order as any).currency || 'INR';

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
          <div className="to-est-date">{status}</div>
        </div>
      </div>

      {!isCancelled && (
        <div className="to-tracker-card">
          <div className="to-steps" style={{ '--progress-width': `${currentRank * 25 + 12.5}%`, '--progress-height': `calc(${currentRank * 25 + 12.5}% - 1.2rem)` } as React.CSSProperties}>
            {STEP_DEFS.map((step, idx) => {
              const rank = STATUS_RANK[step.status] ?? idx;
              let iconClass = 'pending';
              if (rank < currentRank) iconClass = 'done';
              else if (rank === currentRank) iconClass = 'active';
              const labelPending = rank > currentRank;
              return (
                <div key={step.label} className="to-step">
                  <div className={`to-step-icon ${iconClass}`}>
                    <i className={`bi ${step.icon}`} />
                  </div>
                  <div className={`to-step-label${labelPending ? ' pending-text' : ''}`}>{step.label}</div>
                  <div className={`to-step-date${rank === currentRank ? ' highlight' : ''}`}>
                    {rank === currentRank ? 'Current' : rank < currentRank ? 'Completed' : 'Pending'}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="to-layout">
        <div className="to-map-card">
          <div className="to-map-header">
            <div className="to-map-title">
              <i className="bi bi-box-seam" />
              Order Status
            </div>
            <span className="to-on-schedule">{status}</span>
          </div>

          <div className="to-activity" style={{ padding: '2rem' }}>
            <div className="to-activity-title">Status summary</div>
            <div className="db-order-card-status-row" style={{ marginBottom: '1rem' }}>
              <span className={`db-status-badge ${String(status).toLowerCase().replace(/\s+/g, '-')}`}>{status.toLowerCase()}</span>
            </div>
            <p style={{ color: '#9aa8b8', margin: 0, lineHeight: 1.7 }}>
              {isCancelled
                ? 'This order has been cancelled.'
                : 'Detailed carrier tracking events are not available for this order yet. The status shown above reflects the current order status from the store.'}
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
                    <img src={item.image} alt={item.name || 'Product'} onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                  ) : (
                    <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', background: '#1f2a37', color: '#9aa8b8', fontSize: '1.1rem' }}>No image</div>
                  )}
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
