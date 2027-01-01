import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  ClipboardList,
  Layers,
  Package,
  Search,
  ShoppingCart,
  Store,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatUgx } from '../lib/format.ts';
import { VisualAsset } from '../components/VisualAsset.tsx';

export function WholesalePage() {
  const { products, categories, sellers, navigate, addToCart } = useApp();
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [moqFilter, setMoqFilter] = useState<'all' | 'low' | 'mid' | 'bulk'>('all');

  const wholesaleProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((p) => {
      if (p.approvalStatus === 'rejected') return false;
      if (p.sellingMode === 'retail') return false;
      if (categoryId !== 'all' && p.categoryId !== categoryId) return false;
      if (moqFilter === 'low' && p.moq > 5) return false;
      if (moqFilter === 'mid' && (p.moq <= 5 || p.moq > 20)) return false;
      if (moqFilter === 'bulk' && p.moq <= 20) return false;
      if (term) {
        const hay = `${p.name} ${p.categoryName} ${p.sellerName} ${p.description}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [products, search, categoryId, moqFilter]);

  const wholesaleSuppliers = useMemo(
    () => sellers.filter((s) => s.sellingMode !== 'retail').slice(0, 4),
    [sellers],
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Alibaba-inspired B2B Blue + Gold Hero */}
      <section className="bg-blue-700 text-white border-b-4 border-green-600">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8">
              <p className="inline-flex items-center gap-1.5 rounded bg-green-600/20 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-green-300">
                <Building2 className="h-3.5 w-3.5" />
                Wholesale & B2B Trade Hub
              </p>
              <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Source Bulk Inventory Directly from Verified Ugandan Suppliers
              </h1>
              <p className="mt-3 max-w-2xl text-sm text-orange-100 sm:text-base">
                Factory-direct MOQ pricing, tiered bulk discounts, custom supplier quotations, and Ssentezo-verified Mobile Money protection on every wholesale order.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/rfq')}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-green-600 px-5 text-sm font-bold text-white transition-colors hover:bg-green-400"
                >
                  <ClipboardList className="h-4 w-4" />
                  Request Quotation (RFQ)
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/suppliers')}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-orange-400/50 bg-blue-700/55 px-5 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
                >
                  <Store className="h-4 w-4" />
                  Browse Verified Suppliers
                </button>
              </div>
            </div>

            <div className="lg:col-span-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-blue-500/70 bg-blue-700/55 p-4">
                <p className="text-xs text-orange-200">Bulk Listings</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums">
                  {wholesaleProducts.length}
                </p>
              </div>
              <div className="rounded-xl border border-blue-500/70 bg-blue-700/55 p-4">
                <p className="text-xs text-orange-200">Suppliers</p>
                <p className="mt-1 font-mono text-2xl font-extrabold text-green-300 tabular-nums">
                  {sellers.filter((s) => s.sellingMode !== 'retail').length}
                </p>
              </div>
              <div className="col-span-2 rounded-xl border border-green-600/40 bg-green-600/10 p-4">
                <p className="text-xs font-bold text-green-300">Automatic Volume Discounts</p>
                <p className="mt-1 text-xs text-orange-100">
                  Order more units to unlock lower unit prices automatically at checkout — no waiting required.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        {/* Search & Filter Toolbar */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search bulk products, SKUs, or suppliers..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-neutral-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>

            <div className="md:col-span-4">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                aria-label="Filter by category"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-neutral-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              >
                <option value="all">All Wholesale Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                value={moqFilter}
                onChange={(e) => setMoqFilter(e.target.value as 'all' | 'low' | 'mid' | 'bulk')}
                aria-label="Filter by minimum order quantity"
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-neutral-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              >
                <option value="all">Any MOQ</option>
                <option value="low">Low MOQ (1–5 units)</option>
                <option value="mid">Mid MOQ (6–20 units)</option>
                <option value="bulk">Container / Bulk (21+ units)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Verified Suppliers Strip */}
        {wholesaleSuppliers.length > 0 ? (
          <section className="mt-8">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-neutral-900">Featured Wholesale Suppliers</h2>
              <button
                type="button"
                onClick={() => navigate('/suppliers')}
                className="text-xs font-bold text-orange-600 hover:underline"
              >
                View all suppliers
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {wholesaleSuppliers.map((sup) => (
                <button
                  key={sup.id}
                  type="button"
                  onClick={() => navigate(`/shop/${sup.id}`)}
                  className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-orange-400 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-neutral-900">{sup.shopName}</p>
                      <p className="text-xs text-slate-500">{sup.city}, Uganda</p>
                    </div>
                    {sup.verified ? (
                      <BadgeCheck className="h-5 w-5 shrink-0 text-green-700" />
                    ) : null}
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-slate-600">{sup.shopDescription}</p>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-medium text-slate-500">
                    <span className="tabular-nums">{sup.wholesaleCount} bulk SKUs</span>
                    <span className="text-orange-600 font-bold">Visit Shop</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {/* Wholesale Listings Grid */}
        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <Layers className="h-5 w-5 text-orange-600" />
              Bulk Wholesale Catalogue
            </h2>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {wholesaleProducts.length} products available
            </span>
          </div>

          {wholesaleProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <Package className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-neutral-900">
                No wholesale products match those filters
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try clearing your filters or submit a custom Request for Quotation.
              </p>
              <button
                type="button"
                onClick={() => navigate('/rfq')}
                className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-green-600 px-4 text-xs font-bold text-white"
              >
                Post an RFQ
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {wholesaleProducts.map((product) => {
                const tiers = Array.isArray(product.wholesaleTiers)
                  ? [...product.wholesaleTiers].sort((a, b) => a.minQty - b.minQty)
                  : [];
                const lowestTier = tiers.length > 0 ? tiers[tiers.length - 1] : null;
                const defaultQty = Math.max(1, product.moq || 5);

                return (
                  <article
                    key={product.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all hover:border-orange-300 hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${product.id}`)}
                      className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 text-left"
                    >
                      <VisualAsset
                        src={product.images[0]}
                        visualKey={product.visualKey}
                        alt={product.name}
                      />
                      <span className="absolute top-2.5 left-2.5 rounded bg-blue-700 px-2 py-0.5 text-[11px] font-bold text-green-300">
                        MOQ: {defaultQty}
                      </span>
                    </button>

                    <div className="flex flex-1 flex-col p-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/shop/${product.sellerId}`)}
                        className="truncate text-left text-[11px] font-semibold text-orange-600 hover:underline"
                      >
                        {product.sellerName}
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/product/${product.id}`)}
                        className="mt-1 line-clamp-2 text-left text-sm font-bold text-neutral-900 hover:text-orange-600"
                      >
                        {product.name}
                      </button>

                      {/* Tiered Bulk Pricing Table Preview */}
                      <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                        <div className="grid grid-cols-3 gap-2 text-center">
                          {tiers.slice(0, 3).map((tier) => (
                            <div key={tier.minQty} className="rounded bg-white px-1.5 py-1.5 border border-slate-100">
                              <p className="text-[10px] font-semibold text-slate-500">
                                {tier.minQty}+ units
                              </p>
                              <p className="font-mono text-[11px] font-extrabold text-orange-700 tabular-nums">
                                {formatUgx(tier.unitPriceUgx).replace('UGX ', '')}
                              </p>
                            </div>
                          ))}
                          {tiers.length === 0 ? (
                            <div className="col-span-3 text-xs text-slate-600">
                              Unit Price: <strong className="font-mono">{formatUgx(product.priceUgx)}</strong>
                            </div>
                          ) : null}
                        </div>
                        {lowestTier ? (
                          <p className="mt-1.5 text-center text-[10px] text-slate-500">
                            Lowest bulk price: <strong className="text-neutral-900">{formatUgx(lowestTier.unitPriceUgx)}</strong> / unit
                          </p>
                        ) : null}
                      </div>

                      <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                        <button
                          type="button"
                          disabled={product.stock <= 0}
                          onClick={() => addToCart(product.id, Math.min(product.stock, defaultQty))}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-bold text-white transition-colors hover:bg-orange-700 disabled:bg-slate-200 disabled:text-slate-500"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          Order {defaultQty}+
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/rfq?productId=${encodeURIComponent(product.id)}`)}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-green-400 bg-green-50 px-3 text-xs font-bold text-green-800 transition-colors hover:bg-green-100"
                        >
                          Request Quote
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
