import { useEffect, useState } from 'react';
import { Edit2, Lock, Plus, Smartphone, Trash2, Upload } from 'lucide-react';
import type {
  Category,
  OrderRecord,
  OrderStatus,
  PaymentTransaction,
  Product,
  Review,
  SalesSummary,
  SellingMode,
  SubscriptionPlan,
} from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest, uploadImageFile } from '../lib/api.ts';
import {
  formatDate,
  formatDateTime,
  formatPlanPeriod,
  formatUgx,
  orderStatusLabel,
  UGANDA_CITIES,
} from '../lib/format.ts';
import { SsentezoPaymentModal } from '../components/SsentezoPaymentModal.tsx';
import { SellerOrdersPanel } from '../components/SellerOrdersPanel.tsx';
import { NotificationSettingsPanel } from '../components/NotificationSettingsPanel.tsx';

interface SellerDashData {
  summary: SalesSummary;
  products: Product[];
  orders: OrderRecord[];
  reviews: Review[];
  payments: PaymentTransaction[];
  categories: Category[];
}

export function SellerDashboard() {
  const { user, plans, navigate, refreshCatalog, refreshUser, showToast } = useApp();
  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'reviews' | 'payments' | 'notifications' | 'shop'>('overview');
  const [data, setData] = useState<SellerDashData | null>(null);
  const [loading, setLoading] = useState(true);
  const [subPlanToPay, setSubPlanToPay] = useState<SubscriptionPlan | null>(null);

  // Product editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pCat, setPCat] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pCompare, setPCompare] = useState('');
  const [pStock, setPStock] = useState('10');
  const [pCondition, setPCondition] = useState<'Brand New' | 'Refurbished' | 'Used'>('Brand New');
  const [pSellingMode, setPSellingMode] = useState<SellingMode>('both');
  const [pMoq, setPMoq] = useState('5');
  const [pTier1Qty, setPTier1Qty] = useState('10');
  const [pTier1Price, setPTier1Price] = useState('');
  const [pTier2Qty, setPTier2Qty] = useState('50');
  const [pTier2Price, setPTier2Price] = useState('');
  const [pVideoUrl, setPVideoUrl] = useState('');
  const [pFlashSale, setPFlashSale] = useState(false);
  const [pDesc, setPDesc] = useState('');
  const [pImages, setPImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  // Add category
  const [newCatName, setNewCatName] = useState('');

  // Shop profile
  const [shopName, setShopName] = useState(user?.shopName || '');
  const [shopDesc, setShopDesc] = useState(user?.shopDescription || '');
  const [shopCity, setShopCity] = useState(user?.city || 'Kampala');

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<SellerDashData>('/api/seller/dashboard');
      setData(res);
      if (!pCat && res.categories[0]) setPCat(res.categories[0].id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load seller dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && (user.role === 'seller' || user.role === 'admin')) {
      loadDashboard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  const sellerPlans = plans.filter((p) => p.targetRole === 'seller' && p.active);
  const hasActiveSellerSub = Boolean(
    user &&
      (user.role === 'admin' ||
        (user.subscription?.status === 'active' &&
          user.subscription?.targetRole === 'seller' &&
          (!user.subscription.expiresAt ||
            new Date(user.subscription.expiresAt).getTime() > Date.now()))),
  );

  if (!user || (user.role !== 'seller' && user.role !== 'admin')) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-neutral-900">Seller Dashboard Access</h1>
        <p className="mt-2 text-sm text-slate-600">
          {user?.sellerStatus === 'pending'
            ? 'Your seller account is registered. Choose a Daily, Weekly, Monthly, or Yearly plan and pay via Ssentezo Mobile Money to unlock your dashboard and add products.'
            : 'Register your shop and activate a seller subscription to list products and manage orders.'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/become-seller')}
          className="mt-6 h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white"
        >
          {user?.sellerStatus === 'pending' ? 'Pay Seller Subscription' : 'Register as Seller'}
        </button>
      </div>
    );
  }

  const resetProductForm = () => {
    setEditingId(null);
    setPName('');
    setPPrice('');
    setPCompare('');
    setPStock('10');
    setPCondition('Brand New');
    setPSellingMode('both');
    setPMoq('5');
    setPTier1Qty('10');
    setPTier1Price('');
    setPTier2Qty('50');
    setPTier2Price('');
    setPVideoUrl('');
    setPFlashSale(false);
    setPDesc('');
    setPImages([]);
  };

  const handleEditProduct = (p: Product) => {
    setEditingId(p.id);
    setPName(p.name);
    setPCat(p.categoryId);
    setPPrice(String(p.priceUgx));
    setPCompare(p.compareAtPriceUgx ? String(p.compareAtPriceUgx) : '');
    setPStock(String(p.stock));
    setPCondition(p.condition);
    setPSellingMode(p.sellingMode || 'both');
    setPMoq(String(p.moq || 5));
    const tiers = Array.isArray(p.wholesaleTiers)
      ? [...p.wholesaleTiers].sort((a, b) => a.minQty - b.minQty)
      : [];
    setPTier1Qty(tiers[0] ? String(tiers[0].minQty) : '10');
    setPTier1Price(tiers[0] ? String(tiers[0].unitPriceUgx) : '');
    setPTier2Qty(tiers[1] ? String(tiers[1].minQty) : '50');
    setPTier2Price(tiers[1] ? String(tiers[1].unitPriceUgx) : '');
    setPVideoUrl(p.videoUrl || '');
    setPFlashSale(Boolean(p.isFlashSale));
    setPDesc(p.description);
    setPImages(p.images);
    setTab('products');
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      setPImages((prev) => [...prev, url].slice(0, 6));
      showToast('Image uploaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const wholesaleTiers = [
        ...(pTier1Qty && pTier1Price && Number(pTier1Price) >= 500
          ? [{ minQty: Math.max(2, Number(pTier1Qty)), unitPriceUgx: Number(pTier1Price) }]
          : []),
        ...(pTier2Qty && pTier2Price && Number(pTier2Price) >= 500
          ? [{ minQty: Math.max(2, Number(pTier2Qty)), unitPriceUgx: Number(pTier2Price) }]
          : []),
      ];
      const body = {
        name: pName,
        categoryId: pCat,
        priceUgx: Number(pPrice),
        compareAtPriceUgx: pCompare ? Number(pCompare) : undefined,
        stock: Number(pStock),
        condition: pCondition,
        sellingMode: pSellingMode,
        moq: Math.max(1, Number(pMoq) || 1),
        wholesaleTiers: wholesaleTiers.length > 0 ? wholesaleTiers : undefined,
        videoUrl: pVideoUrl.trim() || undefined,
        isFlashSale: pFlashSale,
        description: pDesc,
        images: pImages,
      };
      if (editingId) {
        await apiRequest(`/api/seller/products/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        showToast('Product updated.', 'success');
      } else {
        await apiRequest('/api/seller/products', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        showToast('Product published to marketplace!', 'success');
      }
      resetProductForm();
      await Promise.all([loadDashboard(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save product.', 'error');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    try {
      await apiRequest(`/api/seller/products/${id}`, { method: 'DELETE' });
      showToast('Product deleted.', 'info');
      await Promise.all([loadDashboard(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete product.', 'error');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await apiRequest('/api/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName.trim() }),
      });
      setNewCatName('');
      showToast('Category added.', 'success');
      await Promise.all([loadDashboard(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add category.', 'error');
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await apiRequest(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      showToast('Order status updated.', 'success');
      loadDashboard();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order.', 'error');
    }
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/seller/shop', {
        method: 'PUT',
        body: JSON.stringify({ shopName, shopDescription: shopDesc, city: shopCity }),
      });
      await Promise.all([refreshUser(), refreshCatalog()]);
      showToast('Shop profile updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update shop.', 'error');
    }
  };

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-14 text-sm text-slate-500">
        Loading seller dashboard...
      </div>
    );
  }

  return (
    <div className="kdm-fade-in mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900">
            {user.shopName || 'Seller Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage products, inventory, customer orders, sales reports, and subscription status.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(`/shop/${encodeURIComponent(user.id)}`)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            View My Shop
          </button>
          <button
            type="button"
            onClick={() => navigate('/rfq')}
            className="h-10 rounded-lg border border-green-300 bg-green-50 px-3.5 text-xs font-bold text-green-800 hover:bg-green-100"
          >
            Wholesale RFQs
          </button>
          <button
            type="button"
            onClick={() => navigate('/messages')}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Inbox
          </button>
          <button
            type="button"
            onClick={() => {
              if (!hasActiveSellerSub) {
                setTab('products');
                return;
              }
              const currentPlan =
                sellerPlans.find((p) => p.id === user.subscription?.planId) || sellerPlans[0];
              if (currentPlan) setSubPlanToPay(currentPlan);
              else navigate('/plans');
            }}
            className={`h-10 rounded-lg border px-4 text-xs font-semibold ${
              hasActiveSellerSub
                ? 'border-orange-200 bg-orange-50 text-orange-700'
                : 'border-amber-300 bg-amber-50 text-amber-900'
            }`}
          >
            {user.role === 'admin'
              ? 'Admin Storefront'
              : hasActiveSellerSub
                ? `Plan: ${user.subscription.planName} (Renew)`
                : 'Subscribe to Add Products'}
          </button>
        </div>
      </div>

      <div className="mt-6 flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1 w-fit max-w-full">
        {(
          [
            ['overview', 'Sales Overview'],
            ['products', `Products (${data.products.length})`],
            ['orders', `Orders (${data.orders.length})`],
            ['reviews', `Reviews (${data.reviews.length})`],
            ['payments', 'Payments'],
            ['notifications', 'Notifications'],
            ['shop', 'Shop Settings'],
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
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Daily Sales', formatUgx(data.summary.dailyUgx)],
              ['Weekly Sales', formatUgx(data.summary.weeklyUgx)],
              ['Monthly Sales', formatUgx(data.summary.monthlyUgx)],
              ['Active Listings', String(data.summary.totalProducts)],
            ].map(([label, val]) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-6">
                <p className="text-xs font-semibold text-slate-500">{label}</p>
                <p className="mt-2 font-mono text-2xl font-bold text-neutral-900 tabular-nums">{val}</p>
              </div>
            ))}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:col-span-2 lg:col-span-4">
              <h2 className="text-sm font-bold text-neutral-900">Subscription Status</h2>
              <p className="mt-1 text-sm text-slate-600">
                {user.subscription?.status === 'active'
                  ? `${user.subscription.planName} is active through ${formatDate(user.subscription.expiresAt)}.`
                  : 'No active seller subscription. Choose a monthly plan to expand your listing capacity.'}
              </p>
            </div>
          </div>
        ) : null}

        {tab === 'products' ? (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {!hasActiveSellerSub && !editingId ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 space-y-4 lg:col-span-5">
                <div className="flex items-center gap-2.5 text-amber-950">
                  <Lock className="h-5 w-5 text-amber-700" />
                  <h2 className="text-base font-bold">Subscription Required to Add Products</h2>
                </div>
                <p className="text-sm text-amber-900">
                  Choose a Daily, Weekly, Monthly, or Yearly plan and pay via <strong>Ssentezo (MTN / Airtel Mobile Money)</strong> to unlock product publishing right away.
                </p>
                <div className="space-y-3 pt-1">
                  {sellerPlans.map((plan) => {
                    const period = formatPlanPeriod(plan.durationDays);
                    return (
                      <div key={plan.id} className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-4">
                        <div>
                          <p className="text-sm font-bold text-neutral-900">{plan.name}</p>
                          <p className="font-mono text-xs text-orange-600 tabular-nums">
                            {formatUgx(plan.priceUgx)} / {period.unit}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSubPlanToPay(plan)}
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-semibold text-white hover:bg-orange-700"
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          Pay Now
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
            <form
              onSubmit={handleSaveProduct}
              className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-neutral-900">
                  {editingId ? 'Edit Product' : 'Add New Product'}
                </h2>
                {editingId ? (
                  <button
                    type="button"
                    onClick={resetProductForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    Cancel Edit
                  </button>
                ) : null}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600">Product Name</label>
                <input
                  type="text"
                  required
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Category</label>
                  <select
                    value={pCat}
                    onChange={(e) => setPCat(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    {data.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Condition</label>
                  <select
                    value={pCondition}
                    onChange={(e) => setPCondition(e.target.value as typeof pCondition)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="Brand New">Brand New</option>
                    <option value="Refurbished">Refurbished</option>
                    <option value="Used">Used</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Price (UGX)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Old Price</label>
                  <input
                    type="number"
                    min={0}
                    value={pCompare}
                    onChange={(e) => setPCompare(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Stock</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Selling Mode</label>
                  <select
                    value={pSellingMode}
                    onChange={(e) => setPSellingMode(e.target.value as SellingMode)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                  >
                    <option value="both">Retail & Wholesale</option>
                    <option value="retail">Retail Only</option>
                    <option value="wholesale">Wholesale Only</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">MOQ (Bulk Units)</label>
                  <input
                    type="number"
                    min={1}
                    value={pMoq}
                    onChange={(e) => setPMoq(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
                  />
                </div>
              </div>

              {pSellingMode !== 'retail' ? (
                <div className="rounded-xl border border-green-200 bg-green-50/50 p-3 space-y-2">
                  <p className="text-[11px] font-bold text-green-800">
                    Wholesale Pricing Tiers (optional)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={2}
                      value={pTier1Qty}
                      onChange={(e) => setPTier1Qty(e.target.value)}
                      placeholder="Tier 1 Qty (e.g. 10)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs"
                    />
                    <input
                      type="number"
                      min={500}
                      value={pTier1Price}
                      onChange={(e) => setPTier1Price(e.target.value)}
                      placeholder="Tier 1 Price (UGX)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs"
                    />
                    <input
                      type="number"
                      min={2}
                      value={pTier2Qty}
                      onChange={(e) => setPTier2Qty(e.target.value)}
                      placeholder="Tier 2 Qty (e.g. 50)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs"
                    />
                    <input
                      type="number"
                      min={500}
                      value={pTier2Price}
                      onChange={(e) => setPTier2Price(e.target.value)}
                      placeholder="Tier 2 Price (UGX)"
                      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs"
                    />
                  </div>
                </div>
              ) : null}

              <div>
                <label className="text-xs font-semibold text-slate-600">Video URL (optional)</label>
                <input
                  type="url"
                  value={pVideoUrl}
                  onChange={(e) => setPVideoUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={pFlashSale}
                  onChange={(e) => setPFlashSale(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-orange-600"
                />
                Include in Flash Sales shelf
              </label>

              <div>
                <label className="text-xs font-semibold text-slate-600">Description</label>
                <textarea
                  rows={3}
                  required
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600">Product Photos</label>
                <label className="mt-1.5 flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 hover:border-orange-400">
                  <Upload className="h-3.5 w-3.5" />
                  {uploading ? 'Uploading...' : 'Upload PNG / JPG / WebP'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUploadImage} className="hidden" />
                </label>
                {pImages.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {pImages.map((img, i) => (
                      <div key={img} className="relative h-14 w-16 overflow-hidden rounded-lg border border-slate-200">
                        <img src={img} alt="" className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setPImages((prev) => prev.filter((_, idx) => idx !== i))}
                          className="absolute top-0.5 right-0.5 rounded bg-blue-700/60 px-1 text-[10px] text-white"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              <button
                type="submit"
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700"
              >
                <Plus className="h-4 w-4" />
                {editingId ? 'Save Changes' : 'Publish Product'}
              </button>
            </form>
            )}

            <div className="space-y-5 lg:col-span-7">
              <form onSubmit={handleAddCategory} className="flex gap-2 rounded-xl border border-slate-200 bg-white p-3">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Add a new product category..."
                  className="h-9 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
                />
                <button
                  type="submit"
                  className="h-9 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white"
                >
                  Add Category
                </button>
              </form>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Stock</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.products.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                          No listings yet. Add your first product using the form.
                        </td>
                      </tr>
                    ) : (
                      data.products.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-neutral-900">{p.name}</p>
                            <p className="text-xs text-slate-500">{p.categoryName}</p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums">{formatUgx(p.priceUgx)}</td>
                          <td className="px-4 py-3 font-mono text-xs tabular-nums">{p.stock}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-1">
                              <button
                                type="button"
                                onClick={() => handleEditProduct(p)}
                                className="p-1.5 text-slate-500 hover:text-orange-600"
                                aria-label="Edit product"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(p.id)}
                                className="p-1.5 text-slate-500 hover:text-rose-600"
                                aria-label="Delete product"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'orders' ? (
          <SellerOrdersPanel orders={data.orders} onRefresh={loadDashboard} />
        ) : null}

        {tab === 'reviews' ? (
          <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white px-6">
            {data.reviews.length === 0 ? (
              <p className="py-8 text-sm text-slate-500">No reviews on your products yet.</p>
            ) : (
              data.reviews.map((rev) => (
                <div key={rev.id} className="py-4">
                  <p className="text-xs text-slate-500">
                    {rev.productName} · {rev.rating}/5 · {formatDate(rev.createdAt)}
                  </p>
                  <p className="mt-1 text-sm text-slate-800">{rev.comment}</p>
                  <p className="mt-1 text-xs font-semibold text-neutral-900">{rev.userName}</p>
                </div>
              ))
            )}
          </div>
        ) : null}

        {tab === 'payments' ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.payments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No payment records yet.
                    </td>
                  </tr>
                ) : (
                  data.payments.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-4 py-3 font-mono text-xs">{tx.externalReference}</td>
                      <td className="px-4 py-3">{tx.reason}</td>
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

        {tab === 'notifications' ? <NotificationSettingsPanel /> : null}

        {tab === 'shop' ? (
          <form onSubmit={handleSaveShop} className="max-w-xl rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-bold text-neutral-900">Shop Profile</h2>
            <div>
              <label className="text-xs font-semibold text-slate-600">Shop Name</label>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">City</label>
              <select
                value={shopCity}
                onChange={(e) => setShopCity(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                {UGANDA_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Description</label>
              <textarea
                rows={4}
                value={shopDesc}
                onChange={(e) => setShopDesc(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm"
              />
            </div>
            <button
              type="submit"
              className="h-10 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700"
            >
              Save Shop Details
            </button>
          </form>
        ) : null}
      </div>

      <SsentezoPaymentModal
        open={Boolean(subPlanToPay)}
        onClose={() => setSubPlanToPay(null)}
        purpose="subscription"
        targetId={subPlanToPay?.id || ''}
        label={subPlanToPay?.name || ''}
        amountUgx={subPlanToPay?.priceUgx || 0}
        initialPhone={user.phone}
        onVerified={async () => {
          await Promise.all([refreshUser(), loadDashboard()]);
          showToast('Seller subscription verified! You can now add products.', 'success');
        }}
      />
    </div>
  );
}
