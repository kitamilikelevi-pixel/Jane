import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, Search, Truck } from 'lucide-react';
import type { OrderRecord } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatDateTime,
  formatUgx,
  orderStatusLabel,
  paymentStatusLabel,
} from '../lib/format.ts';

export function OrderTrackingPage() {
  const { queryParams, showToast } = useApp();
  const [orderNumber, setOrderNumber] = useState(queryParams.get('orderNumber') || '');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookup = async (targetNumber: string, targetPhone: string) => {
    if (!targetNumber.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ order: OrderRecord }>(
        `/api/orders/track?orderNumber=${encodeURIComponent(targetNumber.trim())}&phone=${encodeURIComponent(targetPhone.trim())}`,
      );
      setOrder(res.order);
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const initial = queryParams.get('orderNumber');
    if (initial) {
      setOrderNumber(initial);
      lookup(initial, '');
    }
  }, [queryParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    lookup(orderNumber, phone);
  };

  const handleReverify = async () => {
    if (!order?.externalReference) return;
    setVerifying(true);
    try {
      const res = await apiRequest<{
        message: string;
        order?: OrderRecord;
      }>(`/api/payments/verify/${encodeURIComponent(order.externalReference)}`, {
        method: 'POST',
      });
      showToast(res.message, 'info');
      if (res.order) setOrder(res.order);
      else lookup(order.orderNumber, phone);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to verify payment.', 'error');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="kdm-fade-in mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900">Track Your Order</h1>
      <p className="mt-2 text-sm text-slate-600">
        Enter your Kisakye order number to check live fulfillment progress and Ssentezo payment status.
      </p>

      <form
        onSubmit={handleSubmit}
        className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-12"
      >
        <input
          type="text"
          required
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          placeholder="Order Number (e.g. KDM-123456)"
          className="h-11 rounded-lg border border-slate-300 px-3.5 font-mono text-sm sm:col-span-5"
        />
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Phone (optional, shows full address)"
          className="h-11 rounded-lg border border-slate-300 px-3.5 font-mono text-sm sm:col-span-4"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700 sm:col-span-3"
        >
          <Search className="h-4 w-4" />
          {loading ? 'Searching...' : 'Track'}
        </button>
      </form>

      {error ? (
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </p>
      ) : null}

      {order ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <p className="font-mono text-lg font-bold text-neutral-900">{order.orderNumber}</p>
              <p className="mt-1 text-sm text-slate-600">
                {order.deliveryCity} · Placed {formatDateTime(order.createdAt)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-bold text-orange-600">{orderStatusLabel(order.status)}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Payment: {paymentStatusLabel(order.paymentStatus)}
              </p>
            </div>
          </div>

          {order.externalReference && order.paymentStatus === 'PENDING' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-neutral-950">
              <span>Pending Ssentezo verification ({order.externalReference})</span>
              <button
                type="button"
                disabled={verifying}
                onClick={handleReverify}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${verifying ? 'animate-spin' : ''}`} />
                Verify Payment Now
              </button>
            </div>
          ) : null}

          <div>
            <h2 className="text-sm font-bold text-neutral-900">Fulfillment Timeline</h2>
            <ol className="mt-4 space-y-4">
              {order.statusHistory.map((step, idx) => (
                <li key={`${step.status}-${idx}`} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600">
                    {step.status === 'delivered' || step.status === 'confirmed' ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : step.status === 'shipped' ? (
                      <Truck className="h-4 w-4" />
                    ) : (
                      <Clock className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-neutral-900">{step.label}</p>
                    <p className="text-xs text-slate-500">{formatDateTime(step.at)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="border-t border-slate-100 pt-5">
            <h2 className="text-sm font-bold text-neutral-900">Items</h2>
            <div className="mt-3 divide-y divide-slate-100 text-sm">
              {order.items.map((item) => (
                <div key={item.productId} className="flex justify-between py-2.5">
                  <span className="text-slate-700">
                    {item.name} × {item.quantity}
                  </span>
                  <span className="font-mono font-semibold text-neutral-900 tabular-nums">
                    {formatUgx(item.lineTotalUgx)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between pt-3 font-bold">
                <span>Total</span>
                <span className="font-mono text-orange-600 tabular-nums">{formatUgx(order.totalUgx)}</span>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
