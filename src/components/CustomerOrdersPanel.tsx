import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  MessageSquare,
  RotateCcw,
  ShoppingCart,
  Smartphone,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import type { OrderRecord } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  buildWhatsAppUrl,
  formatDateTime,
  formatUgx,
  orderStatusBadgeClass,
  orderStatusLabel,
  paymentStatusLabel,
} from '../lib/format.ts';
import { downloadOrderReceipt } from '../lib/orderPrint.ts';
import { VisualAsset } from './VisualAsset.tsx';

type CustomerOrderFilter =
  | 'all'
  | 'pending'
  | 'awaiting_payment'
  | 'processing'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refund_requested';

const FILTER_TABS: [CustomerOrderFilter, string][] = [
  ['all', 'All Orders'],
  ['pending', 'Pending Orders'],
  ['awaiting_payment', 'Awaiting Payment'],
  ['processing', 'Processing'],
  ['shipped', 'Shipped'],
  ['out_for_delivery', 'Out for Delivery'],
  ['delivered', 'Delivered'],
  ['cancelled', 'Cancelled'],
  ['refund_requested', 'Refund Requests'],
];

interface CustomerOrdersPanelProps {
  orders: OrderRecord[];
  onRefresh: () => Promise<void>;
  onPayOrder: (order: OrderRecord) => void;
}

export function CustomerOrdersPanel({
  orders,
  onRefresh,
  onPayOrder,
}: CustomerOrdersPanelProps) {
  const { navigate, addToCart, showToast, settings } = useApp();
  const [filter, setFilter] = useState<CustomerOrderFilter>('all');
  const [viewOrder, setViewOrder] = useState<OrderRecord | null>(null);
  const [refundOrder, setRefundOrder] = useState<OrderRecord | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return orders;
    if (filter === 'pending') {
      return orders.filter((o) => o.status === 'pending' || o.status === 'confirmed');
    }
    if (filter === 'processing') {
      return orders.filter((o) => o.status === 'processing' || o.status === 'ready_for_shipping');
    }
    if (filter === 'refund_requested') {
      return orders.filter(
        (o) =>
          o.status === 'refund_requested' ||
          o.status === 'refunded' ||
          o.refundStatus === 'requested' ||
          o.refundStatus === 'approved',
      );
    }
    return orders.filter((o) => o.status === filter);
  }, [filter, orders]);

  const runAction = async (
    order: OrderRecord,
    action: 'cancel' | 'request_refund' | 'confirm_delivery',
    reason?: string,
  ) => {
    setBusyId(order.id);
    try {
      await apiRequest(`/api/orders/${order.id}/customer-action`, {
        method: 'POST',
        body: JSON.stringify({ action, reason }),
      });
      const msg =
        action === 'cancel'
          ? `Order ${order.orderNumber} cancelled.`
          : action === 'confirm_delivery'
            ? `Delivery confirmed for ${order.orderNumber}.`
            : `Refund request submitted for ${order.orderNumber}.`;
      showToast(msg, 'success');
      setRefundOrder(null);
      setRefundReason('');
      setViewOrder(null);
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleContactSeller = async (order: OrderRecord) => {
    setBusyId(order.id);
    try {
      await apiRequest(`/api/orders/${order.id}/contact`, {
        method: 'POST',
        body: JSON.stringify({
          text: `Hello, I have a question about order ${order.orderNumber}.`,
        }),
      });
      showToast('Conversation opened with seller.', 'success');
      navigate('/messages');
    } catch {
      const wa = buildWhatsAppUrl(
        settings.whatsappNumber,
        `Hello, I need help with my Kisakye order ${order.orderNumber}.`,
      );
      showToast('Opening support inbox.', 'info');
      navigate('/messages');
      void wa;
    } finally {
      setBusyId(null);
    }
  };

  const handleReorder = (order: OrderRecord) => {
    order.items.forEach((item) => addToCart(item.productId, item.quantity));
    navigate('/cart');
  };

  return (
    <div className="space-y-5">
      {/* Status Filter Strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {FILTER_TABS.map(([key, label]) => {
          const count =
            key === 'all'
              ? orders.length
              : key === 'pending'
                ? orders.filter((o) => o.status === 'pending' || o.status === 'confirmed').length
                : key === 'processing'
                  ? orders.filter((o) => o.status === 'processing' || o.status === 'ready_for_shipping').length
                  : key === 'refund_requested'
                    ? orders.filter(
                        (o) =>
                          o.status === 'refund_requested' ||
                          o.status === 'refunded' ||
                          o.refundStatus === 'requested' ||
                          o.refundStatus === 'approved',
                      ).length
                    : orders.filter((o) => o.status === key).length;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`whitespace-nowrap shrink-0 rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                filter === key
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-orange-300 hover:text-orange-700'
              }`}
            >
              {label} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center">
          <p className="text-base font-bold text-neutral-900">No orders in this section</p>
          <p className="mt-1 text-xs text-neutral-500">
            Browse Kisakye retail and wholesale deals to place your next order.
          </p>
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-orange-600 px-5 text-xs font-bold text-white hover:bg-orange-700"
          >
            <ShoppingCart className="h-4 w-4" />
            Shop Now
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const canCancel = ['awaiting_payment', 'pending', 'confirmed'].includes(order.status);
            const canConfirmDelivery = ['shipped', 'out_for_delivery', 'ready_for_shipping'].includes(
              order.status,
            );
            const canRefund =
              order.refundStatus !== 'requested' &&
              order.refundStatus !== 'approved' &&
              (order.paymentStatus === 'SUCCEEDED' ||
                ['delivered', 'shipped', 'out_for_delivery', 'processing', 'confirmed'].includes(
                  order.status,
                ));

            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-2xl border border-neutral-200 bg-white"
              >
                {/* Header row */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 bg-neutral-50 px-5 py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <span className="font-mono text-sm font-extrabold text-neutral-950">
                      {order.orderNumber}
                    </span>
                    <span className="text-neutral-500">{formatDateTime(order.createdAt)}</span>
                    <span className="rounded border border-neutral-200 bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                      {order.orderType || 'retail'}
                    </span>
                    {order.trackingNumber ? (
                      <span className="font-mono text-[11px] font-semibold text-orange-700">
                        Tracking: {order.trackingNumber}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                        order.paymentStatus === 'SUCCEEDED'
                          ? 'border-green-200 bg-green-50 text-green-800'
                          : order.paymentStatus === 'FAILED'
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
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
                </div>

                {/* Items */}
                <div className="divide-y divide-neutral-100 px-5">
                  {order.items.map((item, idx) => (
                    <div key={`${item.productId}-${idx}`} className="flex flex-wrap items-center gap-4 py-3.5">
                      <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
                        <VisualAsset
                          src={item.image}
                          visualKey={item.visualKey}
                          alt={item.name}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-neutral-900">{item.name}</p>
                        <p className="mt-0.5 text-xs text-neutral-500">
                          Seller: <strong className="text-neutral-700">{item.sellerName}</strong>
                          {item.isWholesale ? ' · Wholesale' : ''}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-neutral-600 tabular-nums">
                          Qty: {item.quantity} × {formatUgx(item.unitPriceUgx)}
                        </p>
                      </div>
                      <div className="text-right font-mono text-sm font-bold text-neutral-950 tabular-nums">
                        {formatUgx(item.lineTotalUgx)}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer & Action Buttons */}
                <div className="flex flex-col gap-3 border-t border-neutral-100 bg-neutral-50/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-neutral-600">
                    Total:{' '}
                    <strong className="font-mono text-base font-extrabold text-orange-600 tabular-nums">
                      {formatUgx(order.totalUgx)}
                    </strong>
                    <span className="ml-2 text-neutral-500">
                      (incl. {formatUgx(order.deliveryFeeUgx)} delivery to {order.deliveryCity})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {order.paymentStatus !== 'SUCCEEDED' && order.status !== 'cancelled' ? (
                      <button
                        type="button"
                        onClick={() => onPayOrder(order)}
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-green-700 px-3 text-xs font-bold text-white hover:bg-green-600"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        Pay Now
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setViewOrder(order)}
                      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-3 text-xs font-bold text-white hover:bg-blue-800"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View Order
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/track?orderNumber=${encodeURIComponent(order.orderNumber)}`)
                      }
                      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-orange-300 bg-orange-50 px-3 text-xs font-bold text-orange-800 hover:bg-orange-100"
                    >
                      <Truck className="h-3.5 w-3.5" />
                      Track Order
                    </button>
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleContactSeller(order)}
                      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:border-orange-400"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Contact Seller
                    </button>
                    {canConfirmDelivery ? (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => runAction(order, 'confirm_delivery')}
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-green-700 px-3 text-xs font-bold text-white hover:bg-green-600"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm Delivery
                      </button>
                    ) : null}
                    {canCancel ? (
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => runAction(order, 'cancel')}
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-800 hover:bg-rose-100"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Order
                      </button>
                    ) : null}
                    {canRefund ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRefundOrder(order);
                          setRefundReason('');
                        }}
                        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Request Refund
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => downloadOrderReceipt(order)}
                      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Receipt
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorder(order)}
                      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-orange-600 px-3 text-xs font-bold text-white hover:bg-orange-700"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      Reorder
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* View Order Detail Modal */}
      {viewOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-blue-900/40 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-neutral-200 pb-4">
              <div>
                <h3 className="font-mono text-lg font-extrabold text-neutral-950">
                  {viewOrder.orderNumber}
                </h3>
                <p className="text-xs text-neutral-500">
                  Placed {formatDateTime(viewOrder.createdAt)} · {orderStatusLabel(viewOrder.status)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewOrder(null)}
                className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5">
                <p className="font-bold text-neutral-900">Delivery Details</p>
                <p className="mt-1 text-neutral-700">{viewOrder.customerName}</p>
                <p className="text-neutral-600">{viewOrder.customerPhone}</p>
                <p className="text-neutral-600">
                  {viewOrder.deliveryAddress}, {viewOrder.deliveryCity}
                </p>
                {viewOrder.courierName ? (
                  <p className="mt-1 font-semibold text-orange-700">Courier: {viewOrder.courierName}</p>
                ) : null}
                {viewOrder.trackingNumber ? (
                  <p className="font-mono font-semibold text-green-700">
                    Tracking #: {viewOrder.trackingNumber}
                  </p>
                ) : null}
              </div>
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5">
                <p className="font-bold text-neutral-900">Payment Summary</p>
                <p className="mt-1 text-neutral-700">
                  Method: {viewOrder.paymentMethod === 'WHATSAPP_ORDER' ? 'WhatsApp / Direct' : 'Ssentezo Mobile Money'}
                </p>
                <p className="text-neutral-700">
                  Status: <strong>{paymentStatusLabel(viewOrder.paymentStatus)}</strong>
                </p>
                <p className="mt-1 font-mono text-sm font-extrabold text-orange-600 tabular-nums">
                  {formatUgx(viewOrder.totalUgx)}
                </p>
              </div>
            </div>

            <div className="mt-5">
              <h4 className="text-xs font-bold uppercase tracking-wide text-neutral-500">Timeline</h4>
              <ol className="mt-2.5 space-y-2.5">
                {viewOrder.statusHistory.map((step, i) => (
                  <li key={`${step.status}-${i}`} className="flex items-start gap-2.5 text-xs">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
                    <div>
                      <p className="font-semibold text-neutral-900">{step.label}</p>
                      <p className="text-neutral-500">{formatDateTime(step.at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-neutral-100 pt-4">
              <button
                type="button"
                onClick={() => downloadOrderReceipt(viewOrder)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 text-xs font-bold text-neutral-800 hover:bg-neutral-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download Receipt
              </button>
              <button
                type="button"
                onClick={() => setViewOrder(null)}
                className="h-9 rounded-lg bg-orange-600 px-4 text-xs font-bold text-white hover:bg-orange-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Refund Request Modal */}
      {refundOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-blue-900/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-neutral-950">
              Request Refund — {refundOrder.orderNumber}
            </h3>
            <p className="mt-1 text-xs text-neutral-600">
              Describe why you are requesting a refund. Our seller and admin team will review it promptly.
            </p>
            <textarea
              rows={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="e.g. Wrong item delivered, damaged package, delayed delivery..."
              className="mt-3 w-full rounded-lg border border-neutral-300 p-3 text-xs focus:border-orange-600 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundOrder(null)}
                className="h-9 rounded-lg border border-neutral-300 px-4 text-xs font-semibold text-neutral-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === refundOrder.id}
                onClick={() => runAction(refundOrder, 'request_refund', refundReason.trim())}
                className="h-9 rounded-lg bg-orange-600 px-4 text-xs font-bold text-white hover:bg-orange-700"
              >
                Submit Refund Request
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
