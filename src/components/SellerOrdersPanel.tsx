import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageSquare,
  Package,
  Printer,
  Truck,
  XCircle,
} from 'lucide-react';
import type { OrderRecord, OrderStatus } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  formatDateTime,
  formatUgx,
  orderStatusBadgeClass,
  orderStatusLabel,
  paymentStatusLabel,
} from '../lib/format.ts';
import { printOrderInvoice } from '../lib/orderPrint.ts';

type SellerOrderTab =
  | 'all'
  | 'new'
  | 'pending'
  | 'paid'
  | 'processing'
  | 'ready_for_shipping'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returns'
  | 'wholesale'
  | 'retail';

const SELLER_TABS: [SellerOrderTab, string][] = [
  ['all', 'All Orders'],
  ['new', 'New Orders'],
  ['pending', 'Pending Orders'],
  ['paid', 'Paid Orders'],
  ['processing', 'Processing Orders'],
  ['ready_for_shipping', 'Ready for Shipping'],
  ['shipped', 'Shipped Orders'],
  ['delivered', 'Delivered Orders'],
  ['cancelled', 'Cancelled Orders'],
  ['returns', 'Return Requests'],
  ['wholesale', 'Wholesale Orders'],
  ['retail', 'Retail Orders'],
];

interface SellerOrdersPanelProps {
  orders: OrderRecord[];
  onRefresh: () => Promise<void>;
}

export function SellerOrdersPanel({ orders, onRefresh }: SellerOrdersPanelProps) {
  const { navigate, showToast } = useApp();
  const [filter, setFilter] = useState<SellerOrderTab>('all');
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const matchFilter = (o: OrderRecord, tab: SellerOrderTab): boolean => {
    if (tab === 'all') return true;
    if (tab === 'new') return !o.sellerAccepted && !['cancelled', 'delivered', 'refunded'].includes(o.status);
    if (tab === 'pending') return ['awaiting_payment', 'pending'].includes(o.status);
    if (tab === 'paid') return o.paymentStatus === 'SUCCEEDED';
    if (tab === 'processing') return o.status === 'processing' || o.status === 'confirmed';
    if (tab === 'ready_for_shipping') return o.status === 'ready_for_shipping';
    if (tab === 'shipped') return o.status === 'shipped' || o.status === 'out_for_delivery';
    if (tab === 'delivered') return o.status === 'delivered';
    if (tab === 'cancelled') return o.status === 'cancelled';
    if (tab === 'returns') {
      return (
        o.status === 'refund_requested' ||
        o.status === 'refunded' ||
        o.status === 'disputed' ||
        o.refundStatus === 'requested'
      );
    }
    if (tab === 'wholesale') return o.orderType === 'wholesale' || o.orderType === 'mixed';
    if (tab === 'retail') return !o.orderType || o.orderType === 'retail';
    return true;
  };

  const filtered = useMemo(
    () => orders.filter((o) => matchFilter(o, filter)),
    [filter, orders],
  );

  const updateOrder = async (
    orderId: string,
    payload: {
      status?: OrderStatus;
      action?: string;
      trackingNumber?: string;
      note?: string;
    },
    successMsg: string,
  ) => {
    setBusyId(orderId);
    try {
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showToast(successMsg, 'success');
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Order update failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleContactBuyer = async (order: OrderRecord) => {
    setBusyId(order.id);
    try {
      await apiRequest(`/api/orders/${order.id}/contact`, {
        method: 'POST',
        body: JSON.stringify({
          text: `Hello ${order.customerName}, updating you on your Kisakye order ${order.orderNumber}.`,
        }),
      });
      showToast('Opened chat with buyer.', 'success');
      navigate('/messages');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Buyer chat unavailable. Use phone/WhatsApp.', 'info');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {SELLER_TABS.map(([key, label]) => {
          const count = orders.filter((o) => matchFilter(o, key)).length;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                filter === key
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-orange-300'
              }`}
            >
              {label} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500">
          No orders in this filter yet.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const trackVal =
              trackingInputs[order.id] !== undefined
                ? trackingInputs[order.id]
                : order.trackingNumber || '';
            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-xl border border-neutral-200 bg-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 bg-neutral-50 px-5 py-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-neutral-950">
                        {order.orderNumber}
                      </span>
                      <span className="rounded border border-neutral-200 bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                        {order.orderType || 'retail'}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                          order.paymentStatus === 'SUCCEEDED'
                            ? 'border-green-200 bg-green-50 text-green-800'
                            : 'border-amber-200 bg-amber-50 text-amber-900'
                        }`}
                      >
                        {paymentStatusLabel(order.paymentStatus)}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-bold ${orderStatusBadgeClass(
                          order.status,
                        )}`}
                      >
                        {orderStatusLabel(order.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-neutral-600">
                      Buyer: <strong>{order.customerName}</strong> · {order.customerPhone} ·{' '}
                      {order.deliveryAddress}, {order.deliveryCity} · {formatDateTime(order.createdAt)}
                    </p>
                  </div>
                  <p className="font-mono text-base font-extrabold text-orange-600 tabular-nums">
                    {formatUgx(order.totalUgx)}
                  </p>
                </div>

                {/* Line items summary */}
                <div className="px-5 py-3 text-xs text-neutral-700 space-y-1">
                  {order.items.map((item, i) => (
                    <div key={`${item.productId}-${i}`} className="flex justify-between gap-4">
                      <span>
                        <strong>{item.name}</strong> × {item.quantity}
                        {item.isWholesale ? ' (Wholesale)' : ''}
                      </span>
                      <span className="font-mono tabular-nums">{formatUgx(item.lineTotalUgx)}</span>
                    </div>
                  ))}
                  {order.refundReason ? (
                    <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
                      Return/Refund Reason: {order.refundReason}
                    </p>
                  ) : null}
                </div>

                {/* Tracking input */}
                <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 px-5 py-3">
                  <input
                    type="text"
                    value={trackVal}
                    onChange={(e) =>
                      setTrackingInputs((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    placeholder="Enter courier tracking number..."
                    className="h-9 min-w-[200px] flex-1 rounded-lg border border-neutral-300 px-3 font-mono text-xs focus:border-orange-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() =>
                      updateOrder(
                        order.id,
                        {
                          trackingNumber: trackVal,
                          note: trackVal ? `Tracking number updated: ${trackVal}` : 'Tracking number cleared',
                        },
                        'Tracking number saved.',
                      )
                    }
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-3 text-xs font-bold text-white hover:bg-blue-800"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Update Tracking Number
                  </button>
                </div>

                {/* Action buttons row */}
                <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 bg-neutral-50/70 px-5 py-3">
                  <button
                    type="button"
                    disabled={busyId === order.id || order.status === 'delivered'}
                    onClick={() =>
                      updateOrder(
                        order.id,
                        { status: 'confirmed', action: 'accept' },
                        'Order accepted.',
                      )
                    }
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-green-700 px-3 text-xs font-bold text-white hover:bg-green-600 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Accept Order
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id || order.status === 'delivered'}
                    onClick={() =>
                      updateOrder(order.id, { status: 'cancelled' }, 'Order rejected/cancelled.')
                    }
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject Order
                  </button>
                  {order.paymentMethod === 'WHATSAPP_ORDER' && order.paymentStatus !== 'SUCCEEDED' ? (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() =>
                        updateOrder(
                          order.id,
                          { status: 'confirmed', action: 'confirm_payment', note: 'WhatsApp payment confirmed by seller' },
                          'Offline WhatsApp payment confirmed.',
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-green-300 bg-green-50 px-3 text-xs font-bold text-green-800 hover:bg-green-100"
                    >
                      Confirm Payment
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() =>
                      updateOrder(order.id, { status: 'processing' }, 'Order marked processing.')
                    }
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-orange-50 border border-orange-200 px-3 text-xs font-bold text-orange-800 hover:bg-orange-100"
                  >
                    <Package className="h-3.5 w-3.5" />
                    Prepare Order
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() =>
                      updateOrder(
                        order.id,
                        { status: 'ready_for_shipping' },
                        'Order marked ready for shipping.',
                      )
                    }
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                  >
                    Ready for Shipping
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() =>
                      updateOrder(
                        order.id,
                        { status: 'shipped', trackingNumber: trackVal || undefined },
                        'Order marked as shipped.',
                      )
                    }
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-orange-600 px-3 text-xs font-bold text-white hover:bg-orange-700"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Mark as Shipped
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() =>
                      updateOrder(order.id, { status: 'delivered' }, 'Order marked delivered.')
                    }
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-3 text-xs font-bold text-white hover:bg-blue-800"
                  >
                    Confirm Delivery
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => handleContactBuyer(order)}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:border-orange-400"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Contact Buyer
                  </button>
                  <button
                    type="button"
                    onClick={() => printOrderInvoice(order)}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print Invoice
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
