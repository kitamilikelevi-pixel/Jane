import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  BarChart3,
  Bell,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  History,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  Package,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Tag,
  TicketPercent,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import type {
  AuditLogEntry,
  BannerAd,
  Category,
  ContactMessage,
  CouponCode,
  DeliveryCourier,
  OrderRecord,
  OrderStatus,
  PaymentTransaction,
  PlatformSettings,
  Product,
  RfqRequest,
  SalesSummary,
  SubscriptionPlan,
  SupportTicket,
  UserRecord,
} from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, getAuthToken } from '../lib/api.ts';
import { formatDateTime, formatPlanPeriod, formatUgx, orderStatusLabel } from '../lib/format.ts';
import { AdminOrdersPanel } from '../components/AdminOrdersPanel.tsx';
import { AdminNotificationsPanel } from '../components/AdminNotificationsPanel.tsx';

interface AdminDashData {
  summary: SalesSummary;
  users: UserRecord[];
  products: Product[];
  categories: Category[];
  orders: OrderRecord[];
  payments: PaymentTransaction[];
  plans: SubscriptionPlan[];
  banners: BannerAd[];
  contactMessages: ContactMessage[];
  settings: PlatformSettings;
}

interface AdminExtrasData {
  rfqs: RfqRequest[];
  coupons: CouponCode[];
  couriers: DeliveryCourier[];
  tickets: SupportTicket[];
  auditLogs: AuditLogEntry[];
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'sellers'
  | 'catalog'
  | 'payments'
  | 'plans'
  | 'coupons'
  | 'couriers'
  | 'tickets'
  | 'notifications'
  | 'audit'
  | 'content';

export function AdminDashboard() {
  const { user, navigate, refreshCatalog, showToast } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [data, setData] = useState<AdminDashData | null>(null);
  const [extras, setExtras] = useState<AdminExtrasData>({
    rfqs: [],
    coupons: [],
    couriers: [],
    tickets: [],
    auditLogs: [],
  });
  const [loading, setLoading] = useState(true);
  const [walletBalance, setWalletBalance] = useState<string | null>(null);
  const [checkingBalance, setCheckingBalance] = useState(false);
  const [outboundIp, setOutboundIp] = useState<{
    ipv4: string | null;
    ipv6: string | null;
    ip: string | null;
    proxyConfigured?: boolean;
    message: string;
  } | null>(null);
  const [checkingIp, setCheckingIp] = useState(false);

  // Filters & search
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'pending' | 'seller' | 'customer'>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [productSearch, setProductSearch] = useState('');

  const [newCatName, setNewCatName] = useState('');
  const [settingsDraft, setSettingsDraft] = useState<PlatformSettings | null>(null);

  // Coupon & Courier creation forms
  const [couponCode, setCouponCode] = useState('');
  const [couponPct, setCouponPct] = useState('5');
  const [couponMin, setCouponMin] = useState('50000');
  const [courierName, setCourierName] = useState('');
  const [courierPhone, setCourierPhone] = useState('');
  const [courierArea, setCourierArea] = useState('');
  const [courierFee, setCourierFee] = useState('10000');
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});

  // Ssentezo History Sync state
  const [historyDate, setHistoryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [historyType, setHistoryType] = useState<'' | 'COLLECTION' | 'DISBURSEMENT'>('');
  const [historyRecords, setHistoryRecords] = useState<Record<string, unknown>[]>([]);
  const [historyMessage, setHistoryMessage] = useState<string | null>(null);
  const [syncingHistory, setSyncingHistory] = useState(false);

  // Ssentezo Seller Payout state
  const [payoutPhone, setPayoutPhone] = useState('');
  const [payoutName, setPayoutName] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutReason, setPayoutReason] = useState('Kisakye seller payout');
  const [sendingPayout, setSendingPayout] = useState(false);
  const [checkingRecipient, setCheckingRecipient] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [res, extraRes] = await Promise.all([
        apiRequest<AdminDashData>('/api/admin/dashboard'),
        apiRequest<AdminExtrasData>('/api/admin/overview-extras'),
      ]);
      setData(res);
      setExtras(extraRes);
      setSettingsDraft(res.settings);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load admin console.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadDashboard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  const dailySalesBars = useMemo(() => {
    const orders = data?.orders || [];
    const days: { label: string; key: string; total: number; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-UG', { weekday: 'short' });
      days.push({ label, key, total: 0, count: 0 });
    }
    for (const order of orders) {
      if (order.status === 'cancelled') continue;
      const key = order.createdAt.slice(0, 10);
      const bucket = days.find((d) => d.key === key);
      if (bucket) {
        bucket.total += order.totalUgx;
        bucket.count += 1;
      }
    }
    const maxVal = Math.max(...days.map((d) => d.total), 1);
    return { days, maxVal, hasData: days.some((d) => d.total > 0) };
  }, [data?.orders]);

  const filteredUsers = useMemo(() => {
    const list = data?.users || [];
    const term = userSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (userFilter === 'pending' && u.sellerStatus !== 'pending') return false;
      if (userFilter === 'seller' && u.role !== 'seller') return false;
      if (userFilter === 'customer' && u.role !== 'customer') return false;
      if (!term) return true;
      return (
        u.name.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term) ||
        (u.shopName || '').toLowerCase().includes(term) ||
        u.city.toLowerCase().includes(term)
      );
    });
  }, [data?.users, userFilter, userSearch]);

  const filteredOrders = useMemo(() => {
    const list = data?.orders || [];
    const term = orderSearch.trim().toLowerCase();
    return list.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      if (!term) return true;
      return (
        o.orderNumber.toLowerCase().includes(term) ||
        o.customerName.toLowerCase().includes(term) ||
        o.customerPhone.toLowerCase().includes(term) ||
        o.deliveryCity.toLowerCase().includes(term)
      );
    });
  }, [data?.orders, orderFilter, orderSearch]);

  const filteredProducts = useMemo(() => {
    const list = data?.products || [];
    const term = productSearch.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(term) ||
        p.sellerName.toLowerCase().includes(term) ||
        p.categoryName.toLowerCase().includes(term),
    );
  }, [data?.products, productSearch]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-orange-600" />
        <h1 className="mt-4 text-2xl font-bold text-neutral-900">Administrator Access Required</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in with your administrator credentials to manage Kisakye Digital Marketplace.
        </p>
        <button
          type="button"
          onClick={() => navigate('/auth')}
          className="mt-6 h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Go to Sign In
        </button>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-7xl space-y-4">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200" />
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-xl bg-slate-200" />
        </div>
      </div>
    );
  }

  const handleDownloadAuthed = async (url: string, filename: string) => {
    try {
      const token = getAuthToken();
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Download failed.');
      const blob = await res.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to download file.', 'error');
    }
  };

  const handleCheckWalletBalance = async () => {
    setCheckingBalance(true);
    try {
      const res = await apiRequest<{ balanceUgx: number | null; message: string }>(
        '/api/admin/ssentezo/balance',
      );
      setWalletBalance(res.balanceUgx !== null ? formatUgx(res.balanceUgx) : res.message);
      showToast(res.message, 'info');
    } catch (err) {
      setWalletBalance(err instanceof Error ? err.message : 'Balance unavailable.');
    } finally {
      setCheckingBalance(false);
    }
  };

  const handleCheckOutboundIp = async () => {
    setCheckingIp(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        ipv4: string | null;
        ipv6: string | null;
        ip: string | null;
        proxyConfigured?: boolean;
        message: string;
      }>('/api/admin/ssentezo/outbound-ip');
      setOutboundIp({
        ipv4: res.ipv4,
        ipv6: res.ipv6,
        ip: res.ip,
        proxyConfigured: res.proxyConfigured,
        message: res.message,
      });
      showToast(res.ip ? `Server outbound IP: ${res.ip}` : res.message, res.ip ? 'success' : 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to detect server IP.', 'error');
    } finally {
      setCheckingIp(false);
    }
  };

  const handleSyncHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncingHistory(true);
    setHistoryMessage(null);
    try {
      const res = await apiRequest<{
        records: Record<string, unknown>[];
        message: string;
      }>('/api/admin/ssentezo/sync-history', {
        method: 'POST',
        body: JSON.stringify({
          date: historyDate,
          transactionType: historyType || undefined,
        }),
      });
      setHistoryRecords(res.records || []);
      setHistoryMessage(res.message);
      showToast(res.message, 'success');
    } catch (err) {
      setHistoryMessage(err instanceof Error ? err.message : 'Unable to sync history.');
      showToast(err instanceof Error ? err.message : 'Unable to sync history.', 'error');
    } finally {
      setSyncingHistory(false);
    }
  };

  const handleCheckRecipient = async () => {
    setCheckingRecipient(true);
    try {
      const res = await apiRequest<{ accountName: string | null; message: string }>(
        '/api/payments/verify-phone',
        { method: 'POST', body: JSON.stringify({ msisdn: payoutPhone }) },
      );
      if (res.accountName) {
        setPayoutName(res.accountName);
        showToast(`Verified: ${res.accountName}`, 'success');
      } else {
        showToast(res.message, 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not verify recipient.', 'error');
    } finally {
      setCheckingRecipient(false);
    }
  };

  const handleSendPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingPayout(true);
    try {
      const res = await apiRequest<{ message: string; externalReference: string }>(
        '/api/admin/ssentezo/payout',
        {
          method: 'POST',
          body: JSON.stringify({
            msisdn: payoutPhone,
            name: payoutName,
            amountUgx: Number(payoutAmount),
            reason: payoutReason,
          }),
        },
      );
      showToast(`${res.message} (${res.externalReference})`, 'success');
      setPayoutAmount('');
      loadDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payout failed.', 'error');
    } finally {
      setSendingPayout(false);
    }
  };

  const handleSellerDecision = async (sellerId: string, status: 'approved' | 'rejected') => {
    try {
      await apiRequest(`/api/admin/sellers/${sellerId}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      showToast(`Seller ${status}.`, 'success');
      await Promise.all([loadDashboard(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update seller.', 'error');
    }
  };

  const handleVerifyPayment = async (ref: string) => {
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/payments/verify/${encodeURIComponent(ref)}`,
        { method: 'POST' },
      );
      showToast(res.message, 'info');
      loadDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Verification failed.', 'error');
    }
  };

  const handleUpdatePlanPrice = async (plan: SubscriptionPlan, newPrice: number) => {
    try {
      await apiRequest(`/api/admin/plans/${plan.id}`, {
        method: 'PUT',
        body: JSON.stringify({ priceUgx: newPrice }),
      });
      showToast(`Updated ${plan.name} price.`, 'success');
      await Promise.all([loadDashboard(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update plan.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settingsDraft),
      });
      showToast('Platform settings saved.', 'success');
      await Promise.all([loadDashboard(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    }
  };

  const handleUpdateBanner = async (banner: BannerAd) => {
    try {
      await apiRequest(`/api/admin/banners/${banner.id}`, {
        method: 'PUT',
        body: JSON.stringify(banner),
      });
      showToast('Promotional banner updated.', 'success');
      await refreshCatalog();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update banner.', 'error');
    }
  };

  const handleUpdateUserFlags = async (userId: string, body: Record<string, unknown>, label: string) => {
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      showToast(label, 'success');
      await Promise.all([loadDashboard(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update user.', 'error');
    }
  };

  const handleModerateProduct = async (productId: string, body: Record<string, unknown>) => {
    try {
      await apiRequest(`/api/admin/products/${encodeURIComponent(productId)}/moderate`, {
        method: 'PUT',
        body: JSON.stringify(body),
      });
      showToast('Product moderation updated.', 'success');
      await Promise.all([loadDashboard(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to moderate product.', 'error');
    }
  };

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: ShoppingBag, count: data.orders.length },
    {
      id: 'sellers',
      label: 'Sellers & Users',
      icon: Users,
      count: data.summary.pendingSellers > 0 ? data.summary.pendingSellers : data.users.length,
    },
    { id: 'catalog', label: 'Products & Categories', icon: Package, count: data.products.length },
    { id: 'payments', label: 'Ssentezo Payments', icon: CreditCard, count: data.payments.length },
    { id: 'plans', label: 'Subscription Pricing', icon: Tag, count: data.plans.length },
    { id: 'coupons', label: 'Coupons', icon: TicketPercent, count: extras.coupons.length },
    { id: 'couriers', label: 'Couriers', icon: Truck, count: extras.couriers.length },
    { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy, count: extras.tickets.filter((t) => t.status !== 'resolved').length },
    { id: 'notifications', label: 'Email & SMS Alerts', icon: Bell },
    { id: 'audit', label: 'Audit Log', icon: History, count: extras.auditLogs.length },
    { id: 'content', label: 'Banners & Settings', icon: Settings },
  ];

  const tabMeta: Record<AdminTab, { title: string; subtitle: string }> = {
    overview: {
      title: 'Marketplace Overview',
      subtitle: 'Wholesale & retail sales, subscriptions, verified suppliers, and Ssentezo status.',
    },
    orders: {
      title: 'Orders Management',
      subtitle: 'Filter, track, and update fulfillment status for retail and wholesale orders.',
    },
    sellers: {
      title: 'Sellers & Customers',
      subtitle: 'Approve sellers, grant gold verification badges, and suspend or reactivate accounts.',
    },
    catalog: {
      title: 'Products & Categories',
      subtitle: 'Moderate wholesale and retail listings, toggle Flash Sales, and manage departments.',
    },
    payments: {
      title: 'Ssentezo Payments Hub',
      subtitle: 'Live wallet balance, MTN & Airtel Mobile Money collections, payouts, and history sync.',
    },
    plans: {
      title: 'Subscription Pricing',
      subtitle: 'Control Daily, Weekly, Monthly, Yearly seller fees and customer membership rates.',
    },
    coupons: {
      title: 'Promo Codes & Coupons',
      subtitle: 'Create and retire server-verified percentage discount codes.',
    },
    couriers: {
      title: 'Delivery Couriers',
      subtitle: 'Manage shipping partners shown during customer checkout across Uganda.',
    },
    tickets: {
      title: 'Support Tickets & Disputes',
      subtitle: 'Resolve buyer complaints, refund requests, and suspicious listing reports.',
    },
    notifications: {
      title: 'Email & SMS Notification Control',
      subtitle: 'Monitor Resend/SMTP email and Uganda SMS gateways, templates, announcements, usage, and retries.',
    },
    audit: {
      title: 'Security & Audit Log',
      subtitle: 'Track logins, PIN/password resets, product moderations, and administrative actions.',
    },
    content: {
      title: 'Banners & Settings',
      subtitle: 'Update storefront messaging, commission %, flash sales, delivery thresholds, and inbox.',
    },
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-blue-800 to-blue-700 text-blue-50 border-r-2 border-orange-500">
      <div className="flex items-center justify-between border-b border-blue-600 px-5 py-4">
        <div>
          <p className="text-sm font-extrabold tracking-tight text-white">Kisakye Admin</p>
          <p className="text-[11px] text-slate-400">Uganda Marketplace Console</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded p-1 text-slate-400 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Admin sections" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                active
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-300 hover:bg-blue-700 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' ? (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-orange-100' : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="space-y-2 border-t border-blue-600 p-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-blue-500 text-xs font-semibold text-slate-200 hover:bg-blue-700"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          View Storefront
        </button>
        <button
          type="button"
          onClick={() => handleDownloadAuthed('/api/admin/backup', 'kisakye-backup.json')}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-blue-800 text-xs font-semibold text-white hover:bg-blue-600"
        >
          <Download className="h-3.5 w-3.5" />
          Database Backup
        </button>
      </div>
    </div>
  );

  return (
    <div className="kdm-fade-in flex min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-blue-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative h-full w-64 max-w-[80vw] shadow-2xl">{sidebarContent}</div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Contextual Workspace Header */}
        <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open admin menu"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-extrabold tracking-tight text-neutral-900 sm:text-2xl">
                  {tabMeta[tab].title}
                </h1>
                <p className="truncate text-xs text-slate-500">{tabMeta[tab].subtitle}</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={loadDashboard}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
              <button
                type="button"
                onClick={() =>
                  handleDownloadAuthed('/api/admin/reports/orders.csv', 'kisakye-orders.csv')
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700"
              >
                <Download className="h-3.5 w-3.5" />
                Orders CSV
              </button>
            </div>
          </div>
          <nav
            aria-label="Quick admin tabs"
            className="mt-3 flex gap-2 overflow-x-auto pb-1 lg:hidden"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-orange-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-orange-300 hover:text-orange-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {/* OVERVIEW */}
          {tab === 'overview' ? (
            <div className="space-y-6">
              {/* Primary 4-Column KPI Row */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: 'Monthly Sales', value: formatUgx(data.summary.monthlyUgx), note: 'Last 30 days' },
                  { label: 'Weekly Sales', value: formatUgx(data.summary.weeklyUgx), note: 'Last 7 days' },
                  { label: 'Daily Sales', value: formatUgx(data.summary.dailyUgx), note: 'Today (UTC)' },
                  { label: 'Total Orders', value: String(data.summary.totalOrders), note: 'All marketplace orders' },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <p className="text-xs font-semibold text-slate-500">{kpi.label}</p>
                    <p className="mt-2 font-mono text-2xl font-extrabold text-neutral-900 tabular-nums">
                      {kpi.value}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">{kpi.note}</p>
                  </div>
                ))}
              </div>

              {/* Ssentezo Outbound IP Quick Check */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/80 p-4">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-blue-950">Ssentezo Server IP Check</p>
                  <p className="mt-0.5 text-xs text-blue-900/80">
                    {outboundIp?.ip ? (
                      <>
                        Current outbound IP:{' '}
                        <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-neutral-900 ring-1 ring-blue-200">
                          {outboundIp.ipv4 || outboundIp.ip}
                        </code>
                        {outboundIp.proxyConfigured ? ' (Static proxy active)' : ' (Direct cloud IP)'}
                      </>
                    ) : (
                      'Click Check Server IP to get the outbound IP to whitelist in Ssentezo Wallet.'
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={checkingIp}
                    onClick={handleCheckOutboundIp}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingIp ? 'animate-spin' : ''}`} />
                    {checkingIp ? 'Checking...' : 'Check Server IP'}
                  </button>
                  {outboundIp?.ip ? (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(outboundIp.ipv4 || outboundIp.ip || '');
                        showToast('Server IP copied.', 'success');
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-800 hover:text-orange-600"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy IP
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setTab('payments')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-orange-300 bg-white px-3 text-xs font-semibold text-orange-700 hover:bg-orange-50"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    Ssentezo Payments
                  </button>
                </div>
              </div>

              {/* Chart + Marketplace Health Split */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-orange-600" />
                      <h2 className="text-sm font-bold text-neutral-900">7-Day Order Volume (UGX)</h2>
                    </div>
                    <span className="text-[11px] text-slate-500">Live from recorded orders</span>
                  </div>

                  {!dailySalesBars.hasData ? (
                    <div className="flex h-48 flex-col items-center justify-center text-center">
                      <p className="text-sm font-semibold text-slate-700">No orders in the last 7 days</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Daily revenue bars will appear here automatically as customers check out.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-6 flex h-48 items-end gap-3 px-2">
                      {dailySalesBars.days.map((day) => {
                        const pct = Math.max(4, Math.round((day.total / dailySalesBars.maxVal) * 100));
                        return (
                          <div key={day.key} className="flex flex-1 flex-col items-center gap-2 h-full justify-end">
                            <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                              {day.total > 0 ? `${Math.round(day.total / 1000)}k` : '0'}
                            </span>
                            <div
                              title={`${day.label}: ${formatUgx(day.total)} (${day.count} orders)`}
                              style={{ height: `${day.total > 0 ? pct : 3}%` }}
                              className={`w-full max-w-[44px] rounded-t-md transition-colors ${
                                day.total > 0 ? 'bg-orange-600 hover:bg-orange-600' : 'bg-slate-100'
                              }`}
                            />
                            <span className="text-[11px] font-medium text-slate-600">{day.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 xl:col-span-5 space-y-4">
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-sm font-bold text-neutral-900">Marketplace Summary</h2>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {[
                      ['Approved Sellers', String(data.summary.totalSellers), () => setTab('sellers')],
                      ['Verified Suppliers', String(data.summary.verifiedSellers ?? 0), () => setTab('sellers')],
                      ['Pending Seller Approvals', String(data.summary.pendingSellers), () => { setUserFilter('pending'); setTab('sellers'); }],
                      ['Registered Customers', String(data.summary.totalCustomers), () => { setUserFilter('customer'); setTab('sellers'); }],
                      ['Subscription Revenue', formatUgx(data.summary.subscriptionRevenueUgx ?? 0), () => setTab('payments')],
                      ['Wholesale / Retail SKUs', `${data.summary.wholesaleProducts ?? 0} / ${data.summary.retailProducts ?? 0}`, () => setTab('catalog')],
                      ['Open RFQs / Tickets', `${data.summary.totalRfqs ?? extras.rfqs.length} / ${data.summary.openTickets ?? 0}`, () => setTab('tickets')],
                    ].map(([label, val, action]) => (
                      <div key={label as string} className="flex items-center justify-between py-2">
                        <span className="text-slate-600">{label as string}</span>
                        <button
                          type="button"
                          onClick={action as () => void}
                          className="font-mono font-bold text-orange-600 hover:underline tabular-nums"
                        >
                          {val as string}
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                    <p className="font-bold text-neutral-900">Ssentezo Gateway</p>
                    <p className="mt-1 text-slate-600">
                      Mode: <strong className="text-orange-600">{(data.settings.ssentezoEnvironment || 'live').toUpperCase()}</strong> · API:{' '}
                      <strong className={data.settings.ssentezoConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                        {data.settings.ssentezoConfigured ? 'Connected' : 'Missing Keys'}
                      </strong>{' '}
                      · Webhook:{' '}
                      <strong className={data.settings.ssentezoWebhookConfigured ? 'text-emerald-700' : 'text-slate-600'}>
                        {data.settings.ssentezoWebhookConfigured ? 'Active' : 'Optional / Off'}
                      </strong>
                    </p>
                  </div>
                </div>
              </div>

              {/* Recent Orders & Payments */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                    <h2 className="text-sm font-bold text-neutral-900">Recent Orders</h2>
                    <button
                      type="button"
                      onClick={() => setTab('orders')}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      Manage all
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 bg-slate-50 font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5">Order</th>
                          <th className="px-4 py-2.5">Customer</th>
                          <th className="px-4 py-2.5 text-right">Total</th>
                          <th className="px-4 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.orders.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                              No customer orders yet.
                            </td>
                          </tr>
                        ) : (
                          data.orders.slice(0, 5).map((o) => (
                            <tr key={o.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5 font-mono font-semibold text-neutral-900">
                                {o.orderNumber}
                              </td>
                              <td className="px-4 py-2.5 text-slate-700">{o.customerName}</td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                                {formatUgx(o.totalUgx)}
                              </td>
                              <td className="px-4 py-2.5 font-medium text-slate-600">
                                {orderStatusLabel(o.status)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                    <h2 className="text-sm font-bold text-neutral-900">Recent Ssentezo Transactions</h2>
                    <button
                      type="button"
                      onClick={() => setTab('payments')}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      Open hub
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 bg-slate-50 font-semibold text-slate-600">
                        <tr>
                          <th className="px-4 py-2.5">Type / Payer</th>
                          <th className="px-4 py-2.5 text-right">Amount</th>
                          <th className="px-4 py-2.5">Status</th>
                          <th className="px-4 py-2.5 text-right">Check</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.payments.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                              No payment transactions recorded yet.
                            </td>
                          </tr>
                        ) : (
                          data.payments.slice(0, 5).map((tx) => (
                            <tr key={tx.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5">
                                <p className="font-semibold capitalize text-neutral-900">{tx.purpose}</p>
                                <p className="text-[11px] text-slate-500">{tx.payerName}</p>
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                                {formatUgx(tx.amountUgx)}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`font-semibold ${
                                    tx.status === 'SUCCEEDED'
                                      ? 'text-emerald-700'
                                      : tx.status === 'FAILED'
                                        ? 'text-rose-700'
                                        : 'text-amber-700'
                                  }`}
                                >
                                  {tx.status}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                {tx.status !== 'SUCCEEDED' ? (
                                  <button
                                    type="button"
                                    onClick={() => handleVerifyPayment(tx.externalReference)}
                                    className="font-semibold text-orange-600 hover:underline"
                                  >
                                    Verify
                                  </button>
                                ) : (
                                  <span className="text-slate-400">Done</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          ) : null}

          {/* SELLERS & USERS */}
          {tab === 'sellers' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      ['all', 'All Users'],
                      ['pending', `Pending (${data.summary.pendingSellers})`],
                      ['seller', 'Sellers'],
                      ['customer', 'Customers'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setUserFilter(key)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                        userFilter === key ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search user or shop..."
                    className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs focus:border-orange-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">User / Shop</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Seller Status</th>
                      <th className="px-4 py-3">Subscription</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                          No matching users found.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-neutral-900">{u.shopName || u.name}</p>
                            <p className="text-xs text-slate-500">{u.email} · {u.city}</p>
                          </td>
                          <td className="px-4 py-3 text-xs capitalize text-slate-700">{u.role}</td>
                          <td className="px-4 py-3 text-xs font-semibold capitalize">
                            <span
                              className={
                                u.sellerStatus === 'approved'
                                  ? 'text-emerald-700'
                                  : u.sellerStatus === 'pending'
                                    ? 'text-amber-700'
                                    : u.sellerStatus === 'rejected'
                                      ? 'text-rose-700'
                                      : 'text-slate-400'
                              }
                            >
                              {u.sellerStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {u.subscription?.status === 'active'
                              ? `${u.subscription.planName} (Active)`
                              : u.subscription?.status || 'none'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {u.role !== 'admin' ? (
                              <div className="inline-flex flex-wrap justify-end gap-1.5">
                                {u.sellerStatus !== 'none' ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleSellerDecision(u.id, 'approved')}
                                      className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSellerDecision(u.id, 'rejected')}
                                      className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                    >
                                      Reject
                                    </button>
                                  </>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateUserFlags(
                                      u.id,
                                      { verifiedBadge: !u.verifiedBadge },
                                      !u.verifiedBadge ? 'Verified badge granted.' : 'Verified badge removed.',
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold ${
                                    u.verifiedBadge
                                      ? 'border-green-400 bg-green-50 text-green-800'
                                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  <BadgeCheck className="h-3.5 w-3.5" />
                                  {u.verifiedBadge ? 'Verified' : 'Verify'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateUserFlags(
                                      u.id,
                                      { suspended: !u.suspended },
                                      !u.suspended ? 'Account suspended.' : 'Account reactivated.',
                                    )
                                  }
                                  className={`rounded-lg border px-2 py-1 text-xs font-semibold ${
                                    u.suspended
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                      : 'border-amber-300 bg-amber-50 text-amber-800'
                                  }`}
                                >
                                  {u.suspended ? 'Activate' : 'Suspend'}
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">Super Admin</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* SSENTEZO PAYMENTS */}
          {tab === 'payments' ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-neutral-900">Ssentezo Gateway Configuration</p>
                    <span className="text-xs font-bold text-orange-600">
                      Mode: {(data.settings.ssentezoEnvironment || 'live').toUpperCase()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    API Keys:{' '}
                    <strong className={data.settings.ssentezoConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                      {data.settings.ssentezoConfigured ? 'Configured' : 'Missing SSENTEZO_API_USER / SSENTEZO_API_KEY'}
                    </strong>{' '}
                    · Webhook Secret:{' '}
                    <strong className={data.settings.ssentezoWebhookConfigured ? 'text-emerald-700' : 'text-slate-600'}>
                      {data.settings.ssentezoWebhookConfigured ? 'Configured' : 'Not set (optional)'}
                    </strong>
                  </p>
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <code className="flex-1 truncate font-mono text-xs text-slate-700">
                      {`${window.location.origin}/api/webhooks/ssentezo`}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`${window.location.origin}/api/webhooks/ssentezo`);
                        showToast('Webhook URL copied.', 'success');
                      }}
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded bg-white px-2.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:text-orange-600"
                    >
                      <Copy className="h-3 w-3" />
                      Copy
                    </button>
                  </div>
                  <div className="space-y-2 rounded-lg border border-blue-100 bg-blue-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-blue-950">Server Outbound IP (Whitelist Check)</p>
                        <p className="text-[11px] text-blue-900/80">
                          If Ssentezo returns <code className="font-mono">INVALID_IP_ADDRESS</code>, this cloud app&apos;s outbound IP is not whitelisted or rotated after publishing.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={checkingIp}
                        onClick={handleCheckOutboundIp}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                      >
                        <RefreshCw className={`h-3 w-3 ${checkingIp ? 'animate-spin' : ''}`} />
                        {checkingIp ? 'Checking...' : 'Check Server IP'}
                      </button>
                    </div>
                    {outboundIp?.ip ? (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 rounded-md border border-blue-200 bg-white px-3 py-1.5">
                          <code className="flex-1 font-mono text-xs font-bold text-neutral-900">
                            {outboundIp.ipv4 || outboundIp.ip}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(outboundIp.ipv4 || outboundIp.ip || '');
                              showToast('Server IP copied.', 'success');
                            }}
                            className="inline-flex h-6 shrink-0 items-center gap-1 rounded bg-slate-100 px-2 text-[11px] font-semibold text-slate-700 hover:text-orange-600"
                          >
                            <Copy className="h-3 w-3" />
                            Copy IP
                          </button>
                        </div>
                        {outboundIp.ipv6 && outboundIp.ipv6 !== outboundIp.ipv4 ? (
                          <div className="flex flex-wrap items-center gap-2 rounded-md border border-blue-200 bg-white px-3 py-1.5">
                            <code className="flex-1 truncate font-mono text-[11px] text-slate-700">
                              IPv6: {outboundIp.ipv6}
                            </code>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(outboundIp.ipv6 || '');
                                showToast('IPv6 address copied.', 'success');
                              }}
                              className="inline-flex h-6 shrink-0 items-center gap-1 rounded bg-slate-100 px-2 text-[11px] font-semibold text-slate-700 hover:text-orange-600"
                            >
                              <Copy className="h-3 w-3" />
                              Copy
                            </button>
                          </div>
                        ) : null}
                        <p className="text-[11px] text-blue-900/80">
                          {outboundIp.proxyConfigured ? (
                            <span className="font-semibold text-emerald-700">
                              Static IP proxy active. Whitelist this IP once in Ssentezo Wallet (API Access / IP Whitelist).
                            </span>
                          ) : (
                            <>
                              Direct cloud connection (IP can rotate after publish/restart). To lock one permanent IP on your published website, add <code className="font-mono">SSENTEZO_PROXY_URL</code> (e.g. Fixie or QuotaGuard Static) in server secrets and whitelist that static IP in Ssentezo.
                            </>
                          )}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Live Ssentezo Wallet Balance</p>
                    <p className="mt-1 font-mono text-lg font-extrabold text-neutral-900 tabular-nums">
                      {walletBalance || 'Click refresh to query Ssentezo API'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={checkingBalance}
                    onClick={handleCheckWalletBalance}
                    className="mt-4 inline-flex h-9 w-fit items-center gap-2 rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checkingBalance ? 'animate-spin' : ''}`} />
                    Check Wallet Balance
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleSendPayout}
                  className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5"
                >
                  <h3 className="text-sm font-bold text-neutral-900">Send Mobile Money Payout</h3>
                  <p className="text-xs text-slate-500">
                    Disburse seller earnings or settlements via Ssentezo <code className="font-mono">/api/withdraw</code>.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="tel"
                      required
                      value={payoutPhone}
                      onChange={(e) => setPayoutPhone(e.target.value)}
                      placeholder="Recipient phone (0772...)"
                      className="h-10 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-xs"
                    />
                    <button
                      type="button"
                      disabled={checkingRecipient || payoutPhone.replace(/\D/g, '').length < 9}
                      onClick={handleCheckRecipient}
                      className="h-10 shrink-0 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {checkingRecipient ? '...' : 'Verify Name'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={payoutName}
                    onChange={(e) => setPayoutName(e.target.value)}
                    placeholder="Recipient name (optional)"
                    className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      required
                      min={500}
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(e.target.value)}
                      placeholder="Amount (UGX)"
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={payoutReason}
                      onChange={(e) => setPayoutReason(e.target.value)}
                      placeholder="Reason"
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendingPayout}
                    className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {sendingPayout ? 'Submitting payout...' : 'Send Payout via Ssentezo'}
                  </button>
                </form>

                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-neutral-900">Sync Ssentezo Transaction History</h3>
                    <form onSubmit={handleSyncHistory} className="flex flex-wrap items-center gap-2">
                      <input
                        type="date"
                        value={historyDate}
                        onChange={(e) => setHistoryDate(e.target.value)}
                        className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs"
                      />
                      <select
                        value={historyType}
                        onChange={(e) => setHistoryType(e.target.value as typeof historyType)}
                        className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs"
                      >
                        <option value="">All Types</option>
                        <option value="COLLECTION">Collections</option>
                        <option value="DISBURSEMENT">Disbursements</option>
                      </select>
                      <button
                        type="submit"
                        disabled={syncingHistory}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-semibold text-white hover:bg-orange-700"
                      >
                        <RefreshCw className={`h-3 w-3 ${syncingHistory ? 'animate-spin' : ''}`} />
                        Sync
                      </button>
                    </form>
                  </div>
                  {historyMessage ? <p className="text-xs text-slate-600">{historyMessage}</p> : null}
                  {historyRecords.length > 0 ? (
                    <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                          <tr>
                            <th className="px-3 py-2">Reference</th>
                            <th className="px-3 py-2">Phone</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {historyRecords.map((rec, i) => (
                            <tr key={String(rec.externalReference || rec.externalId || i)}>
                              <td className="px-3 py-2 font-mono">{String(rec.externalReference || rec.externalId || '—')}</td>
                              <td className="px-3 py-2 font-mono">{String(rec.msisdn || '—')}</td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums">
                                {rec.amount ? formatUgx(Number(rec.amount)) : '—'}
                              </td>
                              <td className="px-3 py-2 font-semibold">{String(rec.transactionStatus || rec.status || '—')}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Run a sync for any date to compare live Ssentezo wallet records with your marketplace ledger.
                    </p>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Ref</th>
                      <th className="px-4 py-3">Type / Payer</th>
                      <th className="px-4 py-3">Network / Phone</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                          No Ssentezo payment transactions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      data.payments.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono text-xs">{tx.externalReference}</td>
                          <td className="px-4 py-3">
                            <p className="font-medium capitalize text-neutral-900">
                              {tx.purpose} · {tx.payerName}
                            </p>
                            <p className="text-xs text-slate-500">{tx.reason}</p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs">{tx.network} · {tx.msisdn}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatUgx(tx.amountUgx)}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold">
                            <span
                              className={
                                tx.status === 'SUCCEEDED'
                                  ? 'text-emerald-700'
                                  : tx.status === 'FAILED'
                                    ? 'text-rose-700'
                                    : 'text-amber-700'
                              }
                            >
                              {tx.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {tx.status !== 'SUCCEEDED' ? (
                              <button
                                type="button"
                                onClick={() => handleVerifyPayment(tx.externalReference)}
                                className="rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                              >
                                Verify
                              </button>
                            ) : (
                              <span className="text-xs text-emerald-700 font-semibold">Verified</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* ORDERS */}
          {tab === 'orders' ? (
            <AdminOrdersPanel
              orders={data.orders}
              couriers={extras.couriers}
              onRefresh={loadDashboard}
              onExportCsv={() =>
                handleDownloadAuthed('/api/admin/reports/orders.csv', 'kisakye-orders.csv')
              }
              onVerifyPayment={handleVerifyPayment}
            />
          ) : null}

          {tab === 'notifications' ? <AdminNotificationsPanel /> : null}

          {/* PRODUCTS & CATEGORIES */}
          {tab === 'catalog' ? (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="space-y-4 xl:col-span-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newCatName.trim()) return;
                    await apiRequest('/api/categories', {
                      method: 'POST',
                      body: JSON.stringify({ name: newCatName.trim() }),
                    });
                    setNewCatName('');
                    showToast('Category created.', 'success');
                    await Promise.all([loadDashboard(), refreshCatalog()]);
                  }}
                  className="flex gap-2 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="New category name"
                    className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                  />
                  <button
                    type="submit"
                    className="h-9 rounded-lg bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    Add
                  </button>
                </form>
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {data.categories.map((cat) => {
                    const count = data.products.filter((p) => p.categoryId === cat.id).length;
                    return (
                      <li key={cat.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                        <div>
                          <p className="font-semibold text-neutral-900">{cat.name}</p>
                          <p className="text-[11px] text-slate-400 tabular-nums">{count} products</p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiRequest(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
                            showToast('Category removed.', 'info');
                            await Promise.all([loadDashboard(), refreshCatalog()]);
                          }}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="space-y-4 xl:col-span-8">
                <div className="relative w-full sm:w-80">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products, sellers, categories..."
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3 text-right">Price</th>
                        <th className="px-4 py-3 text-center">Status</th>
                        <th className="px-4 py-3 text-center">Flash / Featured</th>
                        <th className="px-4 py-3 text-right">Delete</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <p className="text-xs font-semibold text-neutral-900">{p.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {p.categoryName} · {p.sellerName} · {p.sellingMode || 'both'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatUgx(p.priceUgx)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            <select
                              value={p.approvalStatus || 'approved'}
                              onChange={(e) =>
                                handleModerateProduct(p.id, { approvalStatus: e.target.value })
                              }
                              className="h-8 rounded border border-slate-300 bg-white px-2 text-[11px] font-semibold"
                            >
                              <option value="approved">Approved</option>
                              <option value="pending">Pending</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="inline-flex items-center gap-3 text-[11px]">
                              <label className="inline-flex items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={Boolean(p.isFlashSale)}
                                  onChange={(e) =>
                                    handleModerateProduct(p.id, { isFlashSale: e.target.checked })
                                  }
                                  className="h-3.5 w-3.5 accent-amber-500"
                                />
                                Flash
                              </label>
                              <label className="inline-flex items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={p.featured}
                                  onChange={(e) =>
                                    handleModerateProduct(p.id, { featured: e.target.checked })
                                  }
                                  className="h-3.5 w-3.5 accent-orange-600"
                                />
                                Feat.
                              </label>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiRequest(`/api/seller/products/${p.id}`, { method: 'DELETE' });
                                showToast('Product deleted.', 'info');
                                await Promise.all([loadDashboard(), refreshCatalog()]);
                              }}
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          {/* SUBSCRIPTION PRICING */}
          {tab === 'plans' ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {data.plans.map((plan) => {
                const period = formatPlanPeriod(plan.durationDays);
                return (
                  <div
                    key={plan.id}
                    className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
                  >
                    <div>
                      <p className="text-xs font-semibold text-orange-600">
                        {plan.targetRole === 'seller' ? 'Seller plan' : 'Customer plan'} · {period.label} ({plan.durationDays}{' '}
                        {plan.durationDays === 1 ? 'day' : 'days'})
                      </p>
                      <h3 className="mt-1 text-lg font-extrabold text-neutral-900">{plan.name}</h3>
                      <p className="mt-1 text-xs text-slate-500">{plan.description}</p>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600">
                        {period.label} Price (UGX)
                      </label>
                      <div className="mt-1.5 flex gap-2">
                        <input
                          type="number"
                          min={500}
                          defaultValue={plan.priceUgx}
                          id={`plan-price-${plan.id}`}
                          className="h-10 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const input = document.getElementById(`plan-price-${plan.id}`) as HTMLInputElement | null;
                            if (input) handleUpdatePlanPrice(plan, Number(input.value));
                          }}
                          className="h-10 rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-700"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {/* COUPONS */}
          {tab === 'coupons' ? (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/admin/coupons', {
                      method: 'POST',
                      body: JSON.stringify({
                        code: couponCode,
                        discountPercent: Number(couponPct),
                        minOrderUgx: Number(couponMin),
                      }),
                    });
                    setCouponCode('');
                    showToast('Coupon created.', 'success');
                    loadDashboard();
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Unable to create coupon.', 'error');
                  }
                }}
                className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-4"
              >
                <input
                  type="text"
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Code (e.g. SAVE10)"
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs uppercase"
                />
                <input
                  type="number"
                  min={1}
                  max={80}
                  value={couponPct}
                  onChange={(e) => setCouponPct(e.target.value)}
                  placeholder="Discount %"
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={couponMin}
                  onChange={(e) => setCouponMin(e.target.value)}
                  placeholder="Min order UGX"
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs"
                />
                <button type="submit" className="h-10 rounded-lg bg-orange-600 text-xs font-bold text-white hover:bg-orange-700">
                  Create Coupon
                </button>
              </form>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Discount</th>
                      <th className="px-4 py-3">Min Order</th>
                      <th className="px-4 py-3">Used</th>
                      <th className="px-4 py-3 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {extras.coupons.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-3 font-mono font-bold text-orange-700">{c.code}</td>
                        <td className="px-4 py-3 font-mono">{c.discountPercent}%</td>
                        <td className="px-4 py-3 font-mono">{formatUgx(c.minOrderUgx)}</td>
                        <td className="px-4 py-3 font-mono">{c.usageCount}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/admin/coupons/${c.id}`, { method: 'DELETE' });
                              showToast('Coupon removed.', 'info');
                              loadDashboard();
                            }}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {/* COURIERS */}
          {tab === 'couriers' ? (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiRequest('/api/admin/couriers', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: courierName,
                        phone: courierPhone,
                        coverageArea: courierArea,
                        baseFeeUgx: Number(courierFee),
                      }),
                    });
                    setCourierName('');
                    setCourierPhone('');
                    setCourierArea('');
                    showToast('Courier added.', 'success');
                    loadDashboard();
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Unable to add courier.', 'error');
                  }
                }}
                className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-5"
              >
                <input
                  type="text"
                  required
                  value={courierName}
                  onChange={(e) => setCourierName(e.target.value)}
                  placeholder="Courier name"
                  className="h-10 rounded-lg border border-slate-300 px-3 text-xs"
                />
                <input
                  type="text"
                  value={courierPhone}
                  onChange={(e) => setCourierPhone(e.target.value)}
                  placeholder="Phone"
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs"
                />
                <input
                  type="text"
                  value={courierArea}
                  onChange={(e) => setCourierArea(e.target.value)}
                  placeholder="Coverage area"
                  className="h-10 rounded-lg border border-slate-300 px-3 text-xs"
                />
                <input
                  type="number"
                  value={courierFee}
                  onChange={(e) => setCourierFee(e.target.value)}
                  placeholder="Base fee UGX"
                  className="h-10 rounded-lg border border-slate-300 px-3 font-mono text-xs"
                />
                <button type="submit" className="h-10 rounded-lg bg-orange-600 text-xs font-bold text-white hover:bg-orange-700">
                  Add Courier
                </button>
              </form>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {extras.couriers.map((c) => (
                  <div key={c.id} className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-4">
                    <div>
                      <p className="text-sm font-bold text-neutral-900">{c.name}</p>
                      <p className="text-xs text-slate-600">{c.coverageArea}</p>
                      <p className="mt-1 font-mono text-xs text-orange-600">
                        {formatUgx(c.baseFeeUgx)} · {c.phone}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/admin/couriers/${c.id}`, { method: 'DELETE' });
                        showToast('Courier removed.', 'info');
                        loadDashboard();
                      }}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* SUPPORT TICKETS */}
          {tab === 'tickets' ? (
            <div className="space-y-4">
              {extras.tickets.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  No support tickets or disputes submitted yet.
                </div>
              ) : (
                extras.tickets.map((t) => (
                  <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-neutral-900">{t.subject}</p>
                        <p className="text-xs text-slate-500">
                          {t.userName} ({t.userEmail}) · {t.category.replace('_', ' ')} {t.referenceId ? `· Ref: ${t.referenceId}` : ''} · {formatDateTime(t.createdAt)}
                        </p>
                      </div>
                      <span className="rounded bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-orange-700">
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">{t.message}</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={ticketReplies[t.id] ?? t.adminReply ?? ''}
                        onChange={(e) => setTicketReplies((r) => ({ ...r, [t.id]: e.target.value }))}
                        placeholder="Write admin response..."
                        className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/admin/tickets/${t.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({
                              status: 'resolved',
                              adminReply: ticketReplies[t.id] ?? t.adminReply ?? 'Resolved by administrator.',
                            }),
                          });
                          showToast('Ticket marked resolved.', 'success');
                          loadDashboard();
                        }}
                        className="h-9 rounded-lg bg-emerald-700 px-4 text-xs font-bold text-white"
                      >
                        Reply & Resolve
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : null}

          {/* AUDIT LOG */}
          {tab === 'audit' ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {extras.auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No audit entries recorded yet.
                      </td>
                    </tr>
                  ) : (
                    extras.auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                        <td className="px-4 py-2.5 font-semibold text-neutral-900">{log.actorName}</td>
                        <td className="px-4 py-2.5 font-mono text-orange-600">{log.action}</td>
                        <td className="px-4 py-2.5 text-slate-700">{log.target}</td>
                        <td className="px-4 py-2.5 text-slate-600">{log.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : null}

          {/* BANNERS & SETTINGS */}
          {tab === 'content' && settingsDraft ? (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <form
                onSubmit={handleSaveSettings}
                className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
              >
                <h2 className="text-base font-bold text-neutral-900">Platform Settings</h2>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Marketplace Slogan</label>
                  <input
                    type="text"
                    value={settingsDraft.slogan}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, slogan: e.target.value })}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-semibold text-slate-600">WhatsApp Number</label>
                    <input
                      type="text"
                      value={settingsDraft.whatsappNumber}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, whatsappNumber: e.target.value })}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Support Email</label>
                    <input
                      type="email"
                      value={settingsDraft.supportEmail}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Kampala Delivery (UGX)</label>
                    <input
                      type="number"
                      value={settingsDraft.defaultDeliveryFeeUgx}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, defaultDeliveryFeeUgx: Number(e.target.value) })
                      }
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Free Delivery Min</label>
                    <input
                      type="number"
                      value={settingsDraft.freeDeliveryThresholdUgx}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, freeDeliveryThresholdUgx: Number(e.target.value) })
                      }
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600">Commission %</label>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={settingsDraft.commissionPercent ?? 5}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, commissionPercent: Number(e.target.value) })
                      }
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={settingsDraft.flashSaleEnabled !== false}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, flashSaleEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-amber-500"
                  />
                  Enable Flash Sales shelf on homepage
                </label>
                <button
                  type="submit"
                  className="h-10 rounded-lg bg-orange-600 px-5 text-xs font-bold text-white hover:bg-orange-700"
                >
                  Save Platform Settings
                </button>
              </form>

              <div className="space-y-4">
                {data.banners.map((banner) => (
                  <div
                    key={banner.id}
                    className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
                  >
                    <p className="text-xs font-semibold text-orange-600">Banner ({banner.placement})</p>
                    <input
                      type="text"
                      defaultValue={banner.title}
                      onBlur={(e) => handleUpdateBanner({ ...banner, title: e.target.value })}
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                    />
                    <input
                      type="text"
                      defaultValue={banner.subtitle}
                      onBlur={(e) => handleUpdateBanner({ ...banner, subtitle: e.target.value })}
                      className="h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </div>
                ))}

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="text-sm font-bold text-neutral-900">
                    Contact Inbox ({data.contactMessages.length})
                  </h3>
                  {data.contactMessages.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No messages submitted yet.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-100 text-xs">
                      {data.contactMessages.map((msg) => (
                        <li key={msg.id} className="py-2.5">
                          <p className="font-semibold text-neutral-900">{msg.name} · {msg.subject}</p>
                          <p className="mt-0.5 text-slate-600">{msg.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </main>
      </div>
    </div>
  );
}
