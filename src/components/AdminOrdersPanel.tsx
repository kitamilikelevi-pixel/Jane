import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react';
import type { DeliveryCourier, OrderRecord, OrderStatus } from '../../shared/types.ts';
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

type AdminOrderFilter =
  | 'all'
  | 'wholesale'
  | 'retail'
  | 'awaiting_payment'
  | 'pending'
  | 'processing'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'refund_requested'
  | 'disputed'
  | 'suspended'
  | 'cancelled';

interface AdminOrdersPanelProps {
  orders: OrderRecord[];
  couriers: DeliveryCourier[];
  onRefresh: () => Promise<void>;
  onExportCsv: () => void;
  onVerifyPayment: (externalRef: string) => Promise<void>;
}

export function AdminOrdersPanel({
  orders,
  couriers,
  onRefresh,
  onExportCsv,
  onVerifyPayment,
}: AdminOrdersPanelProps) {
  const { showToast } = useApp();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AdminOrderFilter>('all');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [deliveryInputs, setDeliveryInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter === 'wholesale' && o.orderType !== 'wholesale' && o.orderType !== 'mixed') return false;
      if (filter === 'retail' && o.orderType && o.orderType !== 'retail') return false;
      if (
        !['all', 'wholesale', 'retail'].includes(filter) &&
        o.status !== filter
      ) {
        return false;
      }
      if (!term) return true;
      return (
        o.orderNumber.toLowerCase().includes(term) ||
        o.customerName.toLowerCase().includes(term) ||
        o.customerPhone.toLowerCase().includes(term) ||
        o.deliveryCity.toLowerCase().includes(term) ||
        o.items.some((i) => i.sellerName.toLowerCase().includes(term))
      );
    });
  }, [filter, orders, search]);

  // Seller order performance rollup
  const sellerPerformance = useMemo(() => {
    const map = new Map<
      string,
      { sellerName: string; orders: number; delivered: number; cancelled: number; revenueUgx: number }
    >();
    for (const o of orders) {
      const seenSellers = new Set<string>();
      for (const item of o.items) {
        const curr = map.get(item.sellerId) || {
          sellerName: item.sellerName,
          orders: 0,
          delivered: 0,
          cancelled: 0,
          revenueUgx: 0,
        };
        if (!seenSellers.has(item.sellerId)) {
          curr.orders += 1;
          if (o.status === 'delivered') curr.delivered += 1;
          if (o.status === 'cancelled' || o.status === 'refunded') curr.cancelled += 1;
          seenSellers.add(item.sellerId);
        }
        if (o.status !== 'cancelled' && o.status !== 'refunded') {
          curr.revenueUgx += item.lineTotalUgx;
        }
        map.set(item.sellerId, curr);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.revenueUgx - a.revenueUgx);
  }, [orders]);

  const runAdminUpdate = async (
    orderId: string,
    body: Record<string, unknown>,
    successMsg: string,
  ) => {
    setBusyId(orderId);
    try {
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      showToast(successMsg, 'success');
      setSelectedOrder(null);
      await onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: 'All Orders', value: orders.length },
          {
            label: 'Wholesale',
            value: orders.filter((o) => o.orderType === 'wholesale' || o.orderType === 'mixed').length,
          },
          {
            label: 'Retail',
            value: orders.filter((o) => !o.orderType || o.orderType === 'retail').length,
          },
          {
            label: 'Refund / Dispute',
            value: orders.filter((o) =>
              ['refund_requested', 'disputed'].includes(o.status),
            ).length,
          },
          {
            label: 'Delivered',
            value: orders.filter((o) => o.status === 'delivered').length,
          },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-[11px] font-semibold text-neutral-500">{k.label}</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-neutral-950 tabular-nums">
              {k.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filter & Export Controls */}
      <div className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order #, customer, seller, city..."
              className="h-9 w-full rounded-lg border border-neutral-200 bg-neutral-50 pl-9 pr-3 text-xs focus:border-orange-600 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-green-700 px-3.5 text-xs font-bold text-white hover:bg-green-600"
          >
            <Download className="h-3.5 w-3.5" />
            Export Orders
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['all', 'All Orders'],
              ['wholesale', 'Wholesale Orders'],
              ['retail', 'Retail Orders'],
              ['awaiting_payment', 'Awaiting Payment'],
              ['pending', 'Pending'],
              ['processing', 'Processing'],
              ['shipped', 'Shipped'],
              ['out_for_delivery', 'Out for Delivery'],
              ['delivered', 'Delivered'],
              ['refund_requested', 'Refund Requests'],
              ['disputed', 'Disputed'],
              ['suspended', 'Suspended'],
              ['cancelled', 'Cancelled'],
            ] as [AdminOrderFilter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
                filter === key
                  ? 'border-orange-600 bg-orange-600 text-white'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-orange-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Orders Control Cards */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500">
            No orders match your filter.
          </div>
        ) : (
          filtered.map((order) => {
            const courierDraft =
              deliveryInputs[order.id] !== undefined
                ? deliveryInputs[order.id]
                : order.deliveryAssignedTo || order.courierName || '';

            return (
              <div
                key={order.id}
                className="overflow-hidden rounded-xl border border-neutral-200 bg-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-5 py-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-neutral-950">
                        {order.orderNumber}
                      </span>
                      <span className="rounded border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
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
                      {order.customerName} ({order.customerPhone}) · {order.deliveryCity} ·{' '}
                      {formatDateTime(order.createdAt)} · Sellers:{' '}
                      <strong>{Array.from(new Set(order.items.map((i) => i.sellerName))).join(', ')}</strong>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-base font-extrabold text-orange-600 tabular-nums">
                      {formatUgx(order.totalUgx)}
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      {order.deliveryAssignedTo ? `Courier: ${order.deliveryAssignedTo}` : 'No courier assigned'}
                    </p>
                  </div>
                </div>

                {/* Delivery assignment + Status selector */}
                <div className="flex flex-wrap items-center gap-2 border-b border-neutral-100 bg-neutral-50/50 px-5 py-2.5">
                  <select
                    value={courierDraft}
                    onChange={(e) =>
                      setDeliveryInputs((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    className="h-8 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs"
                  >
                    <option value="">Select delivery courier...</option>
                    {couriers.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} ({c.coverageArea})
                      </option>
                    ))}
                    <option value="Kisakye Express Rider">Kisakye Express Rider</option>
                    <option value="SafeBoda Dispatch">SafeBoda Dispatch</option>
                  </select>
                  <button
                    type="button"
                    disabled={busyId === order.id || !courierDraft}
                    onClick={() =>
                      runAdminUpdate(
                        order.id,
                        {
                          courierName: courierDraft,
                          deliveryAssignedTo: courierDraft,
                          note: `Delivery assigned to ${courierDraft}`,
                        },
                        `Assigned delivery to ${courierDraft}.`,
                      )
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-blue-700 px-3 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Assign Delivery
                  </button>

                  <select
                    value={order.status}
                    onChange={(e) =>
                      runAdminUpdate(
                        order.id,
                        { status: e.target.value as OrderStatus },
                        'Order status updated.',
                      )
                    }
                    className="ml-auto h-8 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-semibold"
                  >
                    {(
                      [
                        'awaiting_payment',
                        'pending',
                        'confirmed',
                        'processing',
                        'ready_for_shipping',
                        'shipped',
                        'out_for_delivery',
                        'delivered',
                        'cancelled',
                        'refund_requested',
                        'refunded',
                        'suspended',
                        'disputed',
                      ] as OrderStatus[]
                    ).map((st) => (
                      <option key={st} value={st}>
                        {orderStatusLabel(st)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Admin action buttons */}
                <div className="flex flex-wrap items-center gap-2 px-5 py-3">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(order)}
                    className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg bg-blue-700 px-3 text-xs font-bold text-white hover:bg-blue-800"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    View Order
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() => {
                      if (order.externalReference) {
                        onVerifyPayment(order.externalReference);
                      } else {
                        runAdminUpdate(
                          order.id,
                          { action: 'confirm_payment', status: 'confirmed', note: 'Payment manually verified by admin' },
                          'Payment verified.',
                        );
                      }
                    }}
                    className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg bg-green-700 px-3 text-xs font-bold text-white hover:bg-green-600"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Verify Payment
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id || order.status === 'refunded'}
                    onClick={() =>
                      runAdminUpdate(
                        order.id,
                        { action: 'approve_refund', note: 'Refund approved by administrator' },
                        'Refund approved & stock restored.',
                      )
                    }
                    className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Approve Refund
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() =>
                      runAdminUpdate(
                        order.id,
                        { action: 'resolve_dispute', status: 'confirmed', note: 'Dispute resolved by admin' },
                        'Dispute marked resolved.',
                      )
                    }
                    className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-green-300 bg-green-50 px-3 text-xs font-bold text-green-800 hover:bg-green-100"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Resolve Dispute
                  </button>
                  <button
                    type="button"
                    disabled={busyId === order.id}
                    onClick={() =>
                      runAdminUpdate(
                        order.id,
                        { action: 'suspend', note: 'Suspended by admin for security review' },
                        'Order suspended for review.',
                      )
                    }
                    className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-rose-300 bg-rose-50 px-3 text-xs font-bold text-rose-800 hover:bg-rose-100"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Suspend Suspicious Order
                  </button>
                  <button
                    type="button"
                    onClick={() => printOrderInvoice(order)}
                    className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print Invoice
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Seller Order Performance Table */}
      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <div className="border-b border-neutral-200 px-5 py-3.5">
          <h3 className="text-sm font-extrabold text-neutral-950">Seller Order Performance</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200 bg-neutral-50 font-semibold text-neutral-600">
              <tr>
                <th className="px-4 py-2.5">Seller</th>
                <th className="px-4 py-2.5 text-center">Orders</th>
                <th className="px-4 py-2.5 text-center">Delivered</th>
                <th className="px-4 py-2.5 text-center">Cancelled/Refunded</th>
                <th className="px-4 py-2.5 text-right">Order Volume</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {sellerPerformance.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-neutral-500">
                    Seller performance will populate once orders arrive.
                  </td>
                </tr>
              ) : (
                sellerPerformance.map((row) => (
                  <tr key={row.sellerName}>
                    <td className="px-4 py-2.5 font-bold text-neutral-900">{row.sellerName}</td>
                    <td className="px-4 py-2.5 text-center font-mono tabular-nums">{row.orders}</td>
                    <td className="px-4 py-2.5 text-center font-mono text-green-700 tabular-nums">
                      {row.delivered}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono text-rose-700 tabular-nums">
                      {row.cancelled}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-orange-600 tabular-nums">
                      {formatUgx(row.revenueUgx)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Order Modal */}
      {selectedOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-blue-900/40 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-neutral-200 pb-3">
              <div>
                <h3 className="font-mono text-lg font-extrabold text-neutral-950">
                  {selectedOrder.orderNumber}
                </h3>
                <p className="text-xs text-neutral-500">
                  {selectedOrder.customerName} · {selectedOrder.deliveryAddress}, {selectedOrder.deliveryCity}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {selectedOrder.refundReason || selectedOrder.disputeReason ? (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  {selectedOrder.refundReason ? <p><strong>Refund:</strong> {selectedOrder.refundReason}</p> : null}
                  {selectedOrder.disputeReason ? <p><strong>Dispute:</strong> {selectedOrder.disputeReason}</p> : null}
                </div>
              </div>
            ) : null}
            <div className="mt-4 divide-y divide-neutral-100 text-xs">
              {selectedOrder.items.map((item, i) => (
                <div key={`${item.productId}-${i}`} className="flex justify-between py-2">
                  <span>
                    <strong>{item.name}</strong> × {item.quantity} ({item.sellerName})
                  </span>
                  <span className="font-mono font-bold">{formatUgx(item.lineTotalUgx)}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-1.5 border-t border-neutral-100 pt-3 text-xs">
              <p className="font-bold text-neutral-900">Audit Timeline</p>
              {selectedOrder.statusHistory.map((h, i) => (
                <p key={`${h.status}-${i}`} className="text-neutral-600">
                  <strong>{formatDateTime(h.at)}:</strong> {h.label}
                </p>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => printOrderInvoice(selectedOrder)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 text-xs font-bold text-neutral-800"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Invoice
              </button>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="h-9 rounded-lg bg-orange-600 px-4 text-xs font-bold text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
