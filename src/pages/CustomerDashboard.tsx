import { useEffect, useState } from 'react';
import { Award, ClipboardList, HelpCircle, LogOut, MessageSquare, RefreshCw, ShieldCheck, Store } from 'lucide-react';
import type { OrderRecord, PaymentTransaction } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  daysUntil,
  formatDate,
  formatDateTime,
  formatUgx,
  UGANDA_CITIES,
} from '../lib/format.ts';
import { ProductCard } from '../components/ProductCard.tsx';
import { CustomerOrdersPanel } from '../components/CustomerOrdersPanel.tsx';
import { SsentezoPaymentModal } from '../components/SsentezoPaymentModal.tsx';
import { NotificationSettingsPanel } from '../components/NotificationSettingsPanel.tsx';

type CustomerTab = 'overview' | 'orders' | 'wishlist' | 'payments' | 'notifications' | 'security' | 'profile';

export function CustomerDashboard({ initialTab = 'overview' }: { initialTab?: CustomerTab }) {
  const { user, products, sellers, plans, logout, navigate, refreshUser, showToast } = useApp();
  const [tab, setTab] = useState<CustomerTab>(initialTab);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  const [payModalOrder, setPayModalOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.city || 'Kampala');
  const [address, setAddress] = useState(user?.address || '');
  const [saving, setSaving] = useState(false);

  // Security PIN & 2FA state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [toggling2fa, setToggling2fa] = useState(false);

  const loadData = async () => {
    if (!user) return;
    try {
      const [ordRes, payRes] = await Promise.all([
        apiRequest<{ orders: OrderRecord[] }>('/api/orders/mine'),
        apiRequest<{ payments: PaymentTransaction[] }>('/api/payments/history'),
      ]);
      setOrders(ordRes.orders);
      setPayments(payRes.payments);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load account history.', 'error');
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-neutral-900">Sign in to view your account</h1>
        <button
          type="button"
          onClick={() => navigate('/auth')}
          className="mt-5 h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white"
        >
          Sign In
        </button>
      </div>
    );
  }

  const wishlistProducts = products.filter((p) => user.wishlist.includes(p.id));
  const subDaysLeft = daysUntil(user.subscription?.expiresAt);
  const renewalSoon = user.subscription?.status === 'active' && subDaysLeft !== null && subDaysLeft <= 5;
  const customerPlan = plans.find((p) => p.targetRole === 'customer');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, phone, city, address }),
      });
      await refreshUser();
      showToast('Profile updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPin(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/pin/change', {
        method: 'POST',
        body: JSON.stringify({ currentPin, newPin }),
      });
      setCurrentPin('');
      setNewPin('');
      await refreshUser();
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update PIN.', 'error');
    } finally {
      setSavingPin(false);
    }
  };

  const handleToggle2fa = async () => {
    setToggling2fa(true);
    try {
      await apiRequest('/api/auth/two-factor', {
        method: 'POST',
        body: JSON.stringify({ enabled: !user.twoFactorEnabled }),
      });
      await refreshUser();
      showToast(`Two-factor authentication ${!user.twoFactorEnabled ? 'enabled' : 'disabled'}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update 2FA setting.', 'error');
    } finally {
      setToggling2fa(false);
    }
  };

  const followedShopList = sellers.filter((s) => user.followedSellers?.includes(s.id));

  return (
    <div className="kdm-fade-in mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900">{user.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {user.email} · {user.city || 'Uganda'} · Account role: {user.role}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user.role === 'seller' ? (
            <button
              type="button"
              onClick={() => navigate('/seller')}
              className="h-10 rounded-lg border border-orange-200 bg-orange-50 px-4 text-xs font-semibold text-orange-700"
            >
              Seller Dashboard
            </button>
          ) : null}
          {user.role === 'admin' ? (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="h-10 rounded-lg border border-orange-200 bg-orange-50 px-4 text-xs font-semibold text-orange-700"
            >
              Admin Console
            </button>
          ) : null}
          <button
            type="button"
            onClick={logout}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Expiry Reminder */}
      {renewalSoon ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-sm text-amber-950">
          <span>
            Reminder: Your <strong>{user.subscription.planName}</strong> subscription expires in{' '}
            <strong>{subDaysLeft} day(s)</strong>. Renew via Mobile Money to keep member benefits active.
          </span>
          <button
            type="button"
            onClick={() => navigate('/plans')}
            className="h-9 rounded-lg bg-amber-700 px-4 text-xs font-semibold text-white"
          >
            Renew Now
          </button>
        </div>
      ) : null}

      <div className="mt-6 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 w-fit max-w-full">
        {(
          [
            ['overview', 'Overview'],
            ['orders', `Orders (${orders.length})`],
            ['wishlist', `Wishlist (${wishlistProducts.length})`],
            ['payments', 'Payments'],
            ['notifications', 'Notifications'],
            ['security', 'Security'],
            ['profile', 'Profile Settings'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === key ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600 hover:text-neutral-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-8">
        {tab === 'overview' ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <p className="text-xs font-semibold text-slate-500">Total Orders</p>
              <p className="mt-2 font-mono text-3xl font-bold text-neutral-900 tabular-nums">
                {orders.length}
              </p>
              <button
                type="button"
                onClick={() => setTab('orders')}
                className="mt-4 text-xs font-semibold text-orange-600 hover:underline"
              >
                View order history
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <p className="text-xs font-semibold text-slate-500">Saved Wishlist</p>
              <p className="mt-2 font-mono text-3xl font-bold text-neutral-900 tabular-nums">
                {wishlistProducts.length}
              </p>
              <button
                type="button"
                onClick={() => setTab('wishlist')}
                className="mt-4 text-xs font-semibold text-orange-600 hover:underline"
              >
                Open wishlist
              </button>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <p className="text-xs font-semibold text-slate-500">Subscription Status</p>
              <p className="mt-2 text-lg font-bold text-neutral-900">
                {user.subscription?.status === 'active'
                  ? user.subscription.planName
                  : user.subscription?.status === 'expired'
                    ? 'Expired'
                    : 'No active plan'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {user.subscription?.expiresAt
                  ? `Expires ${formatDate(user.subscription.expiresAt)}`
                  : customerPlan
                    ? `Customer Plus: ${formatUgx(customerPlan.priceUgx)}/month`
                    : 'View plans to unlock delivery discounts'}
              </p>
              <button
                type="button"
                onClick={() => navigate('/plans')}
                className="mt-4 text-xs font-semibold text-orange-600 hover:underline"
              >
                Manage subscription
              </button>
            </div>

            {user.sellerStatus === 'pending' ? (
              <div className="rounded-2xl border border-orange-200 bg-orange-50 p-6 md:col-span-3 text-sm text-neutral-950">
                Your seller application for <strong>{user.shopName}</strong> is awaiting admin approval.
              </div>
            ) : null}

            <div className="rounded-2xl border border-green-200 bg-green-50/70 p-6">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-green-800">
                <Award className="h-4 w-4" />
                Loyalty Points
              </p>
              <p className="mt-2 font-mono text-3xl font-bold text-neutral-900 tabular-nums">
                {user.loyaltyPoints || 0}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Account type: <strong className="capitalize">{user.accountType || 'individual'}</strong>
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 md:col-span-2">
              <p className="text-xs font-bold text-neutral-900">Quick Marketplace Tools</p>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => navigate('/rfq')}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-800 hover:border-orange-300 hover:bg-orange-50"
                >
                  <ClipboardList className="h-4 w-4 text-orange-600" />
                  Wholesale RFQs
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/messages')}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-800 hover:border-orange-300 hover:bg-orange-50"
                >
                  <MessageSquare className="h-4 w-4 text-orange-600" />
                  Messages Inbox
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/help')}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-800 hover:border-orange-300 hover:bg-orange-50"
                >
                  <HelpCircle className="h-4 w-4 text-green-700" />
                  Help & Disputes
                </button>
              </div>
              {followedShopList.length > 0 ? (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-[11px] font-semibold text-slate-500">Followed Shops</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {followedShopList.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => navigate(`/shop/${encodeURIComponent(s.id)}`)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                      >
                        <Store className="h-3.5 w-3.5" />
                        {s.shopName}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {tab === 'orders' ? (
          <CustomerOrdersPanel
            orders={orders}
            onRefresh={loadData}
            onPayOrder={(order) => setPayModalOrder(order)}
          />
        ) : null}

        {tab === 'wishlist' ? (
          wishlistProducts.length === 0 ? (
            <p className="text-sm text-slate-500">No saved items yet. Tap the heart icon on any product to save it.</p>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {wishlistProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )
        ) : null}

        {tab === 'payments' ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Network</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      No Mobile Money transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-3 font-mono text-xs">{tx.externalReference}</td>
                      <td className="px-4 py-3">{tx.reason}</td>
                      <td className="px-4 py-3 text-xs">{tx.network}</td>
                      <td className="px-4 py-3 font-mono tabular-nums">{formatUgx(tx.amountUgx)}</td>
                      <td className="px-4 py-3 text-xs font-semibold">{tx.status}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(tx.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : null}

        {tab === 'security' ? (
          <div className="grid max-w-3xl grid-cols-1 gap-6 md:grid-cols-2">
            <form onSubmit={handleChangePin} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-orange-600" />
                <h2 className="text-base font-bold text-neutral-900">
                  {user.hasPin ? 'Change Security PIN' : 'Create Security PIN'}
                </h2>
              </div>
              <p className="text-xs text-slate-500">
                Your PIN is hashed securely and never shown to anyone, including administrators.
              </p>
              {user.hasPin ? (
                <div>
                  <label className="text-xs font-semibold text-slate-600">Current PIN</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
              ) : null}
              <div>
                <label className="text-xs font-semibold text-slate-600">New 4–6 Digit PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 4–6 digits"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingPin}
                className="h-10 w-full rounded-lg bg-orange-600 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {savingPin ? 'Saving PIN...' : user.hasPin ? 'Update Security PIN' : 'Set Security PIN'}
              </button>
            </form>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="text-base font-bold text-neutral-900">Two-Factor Protection</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Add an extra security flag to your account and receive instant notifications whenever a password or PIN recovery code is requested.
              </p>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <span className="text-xs font-bold text-neutral-900">
                  2FA Status: {user.twoFactorEnabled ? 'Enabled' : 'Disabled'}
                </span>
                <button
                  type="button"
                  disabled={toggling2fa}
                  onClick={handleToggle2fa}
                  className={`h-8 rounded-lg px-3 text-xs font-bold ${
                    user.twoFactorEnabled
                      ? 'border border-slate-300 bg-white text-slate-700'
                      : 'bg-orange-600 text-white'
                  }`}
                >
                  {user.twoFactorEnabled ? 'Disable' : 'Enable'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="text-xs font-semibold text-orange-600 hover:underline"
              >
                Forgot password or PIN? Open OTP recovery
              </button>
            </div>
          </div>
        ) : null}

        {tab === 'notifications' ? <NotificationSettingsPanel /> : null}

        {tab === 'profile' ? (
          <form onSubmit={handleSaveProfile} className="max-w-xl rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-neutral-900">Account Profile</h2>
            <div>
              <label className="text-xs font-semibold text-slate-600">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-600">Phone (Uganda)</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">City</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                >
                  {UGANDA_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Default Delivery Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700"
            >
              {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : null}
              Save Changes
            </button>
          </form>
        ) : null}
      </div>

      <SsentezoPaymentModal
        open={Boolean(payModalOrder)}
        onClose={() => setPayModalOrder(null)}
        purpose="order"
        targetId={payModalOrder?.id || ''}
        label={payModalOrder ? `Order ${payModalOrder.orderNumber}` : ''}
        amountUgx={payModalOrder?.totalUgx || 0}
        initialPhone={payModalOrder?.customerPhone || user.phone}
        onVerified={() => {
          loadData();
        }}
      />
    </div>
  );
}
