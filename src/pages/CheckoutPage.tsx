import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  MessageCircle,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  Tag,
  Truck,
} from 'lucide-react';
import type { CouponCode, DeliveryCourier, OrderRecord, PaymentTransaction } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppUrl,
  formatUgx,
  UGANDA_CITIES,
} from '../lib/format.ts';
import { SsentezoPaymentModal } from '../components/SsentezoPaymentModal.tsx';

export function CheckoutPage() {
  const {
    cartDetailed,
    cartSubtotalUgx,
    clearCart,
    user,
    settings,
    navigate,
    showToast,
    refreshCatalog,
  } = useApp();

  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [deliveryCity, setDeliveryCity] = useState(user?.city || 'Kampala');
  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'SSENTEZO_MOMO' | 'WHATSAPP_ORDER'>(
    'SSENTEZO_MOMO',
  );

  const [couriers, setCouriers] = useState<DeliveryCourier[]>([]);
  const [courierName, setCourierName] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ coupon: CouponCode; discountUgx: number } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<OrderRecord | null>(null);
  const [notificationStatus, setNotificationStatus] = useState<{
    email: { status: 'sent' | 'not_configured' | 'failed' | 'skipped'; provider: string; error?: string };
    sms: { status: 'sent' | 'not_configured' | 'failed' | 'skipped'; provider: string; error?: string };
  } | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [verifiedTx, setVerifiedTx] = useState<PaymentTransaction | null>(null);

  useEffect(() => {
    apiRequest<{ couriers: DeliveryCourier[] }>('/api/couriers')
      .then((res) => {
        setCouriers(res.couriers);
        if (res.couriers.length > 0) setCourierName(res.couriers[0].name);
      })
      .catch(() => {});
  }, []);

  const hasCustomerPlus =
    user?.subscription?.status === 'active' &&
    user?.subscription?.targetRole === 'customer';
  const freeThreshold = hasCustomerPlus ? 150000 : settings.freeDeliveryThresholdUgx;
  const deliveryFeeUgx =
    deliveryCity.toLowerCase() === 'kampala' && cartSubtotalUgx >= freeThreshold
      ? 0
      : deliveryCity.toLowerCase() === 'kampala'
        ? settings.defaultDeliveryFeeUgx
        : settings.defaultDeliveryFeeUgx + 8000;
  const discountUgx = appliedCoupon ? appliedCoupon.discountUgx : 0;
  const totalUgx = Math.max(0, cartSubtotalUgx - discountUgx) + deliveryFeeUgx;

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setValidatingCoupon(true);
    setCouponError('');
    try {
      const res = await apiRequest<{ coupon: CouponCode; discountUgx: number }>(
        '/api/coupons/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code, subtotalUgx: cartSubtotalUgx }),
        },
      );
      setAppliedCoupon(res);
      showToast(`Coupon ${res.coupon.code} applied (-${formatUgx(res.discountUgx)})`, 'success');
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartDetailed.length === 0) return;
    setSubmitting(true);
    try {
      const clientRequestId = `${customerPhone.replace(/\D/g, '')}-${cartDetailed
        .map((r) => `${r.product.id}x${r.quantity}`)
        .join('_')}-${Math.floor(Date.now() / 30000)}`;
      const res = await apiRequest<{
        order: OrderRecord;
        notifications?: {
          email: { status: 'sent' | 'not_configured' | 'failed' | 'skipped'; provider: string; error?: string };
          sms: { status: 'sent' | 'not_configured' | 'failed' | 'skipped'; provider: string; error?: string };
        } | null;
      }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          clientRequestId,
          customerName,
          customerEmail,
          customerPhone,
          deliveryAddress,
          deliveryCity,
          notes,
          paymentMethod,
          courierName: courierName || undefined,
          couponCode: appliedCoupon?.coupon.code || undefined,
          items: cartDetailed.map((row) => ({
            productId: row.product.id,
            quantity: row.quantity,
            mode: row.isWholesale ? 'wholesale' : 'retail',
          })),
        }),
      });
      setCreatedOrder(res.order);
      setNotificationStatus(res.notifications ?? null);
      clearCart();
      if (paymentMethod === 'SSENTEZO_MOMO') {
        setPaymentModalOpen(true);
      } else {
        showToast('Order saved. Complete confirmation via WhatsApp.', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to place order.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdOrder) {
    const isPaid = createdOrder.paymentStatus === 'SUCCEEDED' || verifiedTx?.status === 'SUCCEEDED';
    return (
      <div className="kdm-fade-in mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 sm:p-9">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-full ${
                isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-orange-600'
              }`}
            >
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-neutral-900">
                {isPaid ? 'Order Confirmed' : 'Order Received'}
              </h1>
              <p className="font-mono text-sm text-slate-500">Order {createdOrder.orderNumber}</p>
            </div>
          </div>

          <div className="mt-6 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 px-4">
            {createdOrder.items.map((item) => (
              <div key={item.productId} className="flex items-center justify-between py-3 text-sm">
                <span className="text-slate-700">
                  {item.name} × {item.quantity}
                </span>
                <span className="font-mono font-semibold text-neutral-900 tabular-nums">
                  {formatUgx(item.lineTotalUgx)}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between py-3 text-sm">
              <span className="text-slate-600">Delivery ({createdOrder.deliveryCity})</span>
              <span className="font-mono text-slate-700 tabular-nums">
                {createdOrder.deliveryFeeUgx === 0 ? 'Free' : formatUgx(createdOrder.deliveryFeeUgx)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3 text-base font-bold">
              <span className="text-neutral-900">Total</span>
              <span className="font-mono text-orange-600 tabular-nums">
                {formatUgx(createdOrder.totalUgx)}
              </span>
            </div>
          </div>

          <div className="mt-4 text-sm text-slate-600">
            <p>
              Payment Status:{' '}
              <strong className={isPaid ? 'text-emerald-700' : 'text-amber-700'}>
                {isPaid ? 'Paid & Verified via Ssentezo' : 'Awaiting Payment'}
              </strong>
            </p>
            {verifiedTx?.externalReference ? (
              <p className="mt-1 font-mono text-xs text-slate-500">
                Reference: {verifiedTx.externalReference}
              </p>
            ) : null}
          </div>

          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-blue-800">
              Order Confirmation Messages
            </h2>
            <div className="mt-2.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-white px-3 py-2">
                <span className="flex items-center gap-2 font-medium text-slate-800">
                  <Mail className="h-4 w-4 text-blue-700" />
                  <span>Email: {createdOrder.customerEmail || 'Not provided'}</span>
                </span>
                {notificationStatus?.email.status === 'sent' ? (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirmation sent
                  </span>
                ) : notificationStatus?.email.status === 'skipped' ? (
                  <span className="font-semibold text-slate-500">No email entered</span>
                ) : notificationStatus?.email.status === 'failed' ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Could not deliver
                  </span>
                ) : (
                  <span className="font-semibold text-orange-700">
                    Awaiting email gateway setup
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-white px-3 py-2">
                <span className="flex items-center gap-2 font-medium text-slate-800">
                  <MessageSquare className="h-4 w-4 text-orange-600" />
                  <span className="font-mono">SMS: {createdOrder.customerPhone}</span>
                </span>
                {notificationStatus?.sms.status === 'sent' ? (
                  <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    SMS sent
                  </span>
                ) : notificationStatus?.sms.status === 'failed' ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Could not deliver
                  </span>
                ) : (
                  <span className="font-semibold text-orange-700">
                    Awaiting SMS gateway setup
                  </span>
                )}
              </div>
            </div>
            {(notificationStatus?.email.status === 'not_configured' ||
              notificationStatus?.sms.status === 'not_configured') ? (
              <p className="mt-2.5 text-[11px] leading-relaxed text-blue-900/80">
                Your order is safely saved. Live email and SMS delivery activates automatically once the store administrator connects an email and SMS provider.
              </p>
            ) : null}
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            {!isPaid && createdOrder.paymentMethod === 'SSENTEZO_MOMO' ? (
              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700"
              >
                <Smartphone className="h-4 w-4" />
                Pay with MTN / Airtel MoMo
              </button>
            ) : null}
            <a
              href={buildWhatsAppUrl(
                settings.whatsappNumber,
                buildOrderWhatsAppMessage(createdOrder),
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <MessageCircle className="h-4 w-4" />
              Confirm on WhatsApp
            </a>
            <button
              type="button"
              onClick={() => navigate(`/track?orderNumber=${encodeURIComponent(createdOrder.orderNumber)}`)}
              className="inline-flex h-11 items-center rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Track Order
            </button>
          </div>
        </div>

        <SsentezoPaymentModal
          open={paymentModalOpen}
          onClose={() => setPaymentModalOpen(false)}
          purpose="order"
          targetId={createdOrder.id}
          label={`Order ${createdOrder.orderNumber}`}
          amountUgx={createdOrder.totalUgx}
          initialPhone={createdOrder.customerPhone}
          onVerified={({ transaction, order }) => {
            setVerifiedTx(transaction);
            if (order) setCreatedOrder(order);
            refreshCatalog();
          }}
        />
      </div>
    );
  }

  if (cartDetailed.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-neutral-900">Your cart is empty</h1>
        <p className="mt-2 text-sm text-slate-500">Add items before checking out.</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white"
        >
          Go to Shop
        </button>
      </div>
    );
  }

  return (
    <div className="kdm-fade-in mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900">Checkout</h1>
      <p className="mt-1 text-sm text-slate-500">
        Fast delivery across Uganda. Pay securely with MTN or Airtel Mobile Money via Ssentezo.
      </p>

      <form onSubmit={handlePlaceOrder} className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-neutral-900">Delivery Details</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-600">Full Name</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Uganda Phone (MTN / Airtel)</label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="0772 123 456"
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-600">Email (for order confirmation)</label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">City / District</label>
                <select
                  value={deliveryCity}
                  onChange={(e) => setDeliveryCity(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm focus:border-orange-600 focus:outline-none"
                >
                  {UGANDA_CITIES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600">Street, Landmark or Estate</label>
              <input
                type="text"
                required
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="e.g. Ntinda Stretcher Road, Plot 12"
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100"
              />
            </div>

            {couriers.length > 0 ? (
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                  <Truck className="h-3.5 w-3.5 text-orange-600" />
                  Preferred Delivery Courier
                </label>
                <select
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm focus:border-orange-600 focus:outline-none"
                >
                  {couriers.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} — {c.coverageArea}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div>
              <label className="text-xs font-semibold text-slate-600">Order Notes (optional)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred delivery window or color note..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold text-neutral-900">Payment Method</h2>
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                paymentMethod === 'SSENTEZO_MOMO'
                  ? 'border-orange-600 bg-orange-50/50'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                checked={paymentMethod === 'SSENTEZO_MOMO'}
                onChange={() => setPaymentMethod('SSENTEZO_MOMO')}
                className="mt-1 accent-orange-600"
              />
              <div>
                <p className="text-sm font-semibold text-neutral-900">
                  MTN Mobile Money & Airtel Money (Ssentezo)
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Instant prompt sent to your handset. Order confirms automatically once Ssentezo verifies payment.
                </p>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                paymentMethod === 'WHATSAPP_ORDER'
                  ? 'border-orange-600 bg-orange-50/50'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <input
                type="radio"
                name="paymentMethod"
                checked={paymentMethod === 'WHATSAPP_ORDER'}
                onChange={() => setPaymentMethod('WHATSAPP_ORDER')}
                className="mt-1 accent-orange-600"
              />
              <div>
                <p className="text-sm font-semibold text-neutral-900">Order & Confirm via WhatsApp</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Reserve your order number now and coordinate delivery or payment directly with our Kampala team.
                </p>
              </div>
            </label>

            {!settings.ssentezoConfigured && paymentMethod === 'SSENTEZO_MOMO' ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                Note: Live Ssentezo credentials are not yet configured on this server. Your order will be saved and you can pay once credentials are added or coordinate via WhatsApp.
              </p>
            ) : null}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-slate-50 p-6">
            <h2 className="text-base font-bold text-neutral-900">Order Summary</h2>
            <ul className="mt-4 divide-y divide-slate-200">
              {cartDetailed.map(({ product, quantity, lineTotalUgx }) => (
                <li key={product.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-neutral-900 truncate">{product.name}</p>
                    <p className="text-xs text-slate-500">Qty {quantity}</p>
                  </div>
                  <span className="shrink-0 font-mono text-xs font-semibold text-neutral-900 tabular-nums">
                    {formatUgx(lineTotalUgx)}
                  </span>
                </li>
              ))}
            </ul>
            {/* Coupon Code Input */}
            <div className="mt-4 border-t border-slate-200 pt-4">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Tag className="h-3.5 w-3.5 text-green-700" />
                Promo / Coupon Code
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Try KISAKYE5"
                  className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs uppercase focus:border-orange-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={validatingCoupon}
                  onClick={handleApplyCoupon}
                  className="h-9 rounded-lg bg-blue-700 px-3.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {validatingCoupon ? '...' : 'Apply'}
                </button>
              </div>
              {couponError ? <p className="mt-1 text-[11px] text-rose-600">{couponError}</p> : null}
              {appliedCoupon ? (
                <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                  {appliedCoupon.coupon.code} applied ({appliedCoupon.coupon.discountPercent}% off)
                </p>
              ) : null}
            </div>

            <dl className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Subtotal</dt>
                <dd className="font-mono tabular-nums">{formatUgx(cartSubtotalUgx)}</dd>
              </div>
              {discountUgx > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <dt>Coupon Discount</dt>
                  <dd className="font-mono tabular-nums">-{formatUgx(discountUgx)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt className="text-slate-600">Delivery ({deliveryCity})</dt>
                <dd className="font-mono tabular-nums">
                  {deliveryFeeUgx === 0 ? 'Free' : formatUgx(deliveryFeeUgx)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
                <dt className="text-neutral-900">Total Due</dt>
                <dd className="font-mono text-orange-600 tabular-nums">{formatUgx(totalUgx)}</dd>
              </div>
            </dl>
            <button
              type="submit"
              disabled={submitting}
              className="mt-6 h-12 w-full rounded-xl bg-orange-600 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:opacity-60"
            >
              {submitting
                ? 'Creating Order...'
                : paymentMethod === 'SSENTEZO_MOMO'
                  ? `Place Order & Pay ${formatUgx(totalUgx)}`
                  : 'Place WhatsApp Order'}
            </button>
            <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-orange-600" />
              <span>All totals calculated and verified server-side.</span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
