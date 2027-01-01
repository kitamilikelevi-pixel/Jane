import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  FileText,
  LayoutGrid,
  List,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { formatUgx } from '../lib/format.ts';

export function ShopPage() {
  const { products, categories, sellers, queryParams, navigate } = useApp();

  const [q, setQ] = useState(queryParams.get('q') || '');
  const [categoryId, setCategoryId] = useState(queryParams.get('category') || 'all');
  const [sellerId, setSellerId] = useState(queryParams.get('sellerId') || 'all');
  const [specialFilter, setSpecialFilter] = useState(queryParams.get('filter') || 'all');
  const [modeFilter, setModeFilter] = useState<'all' | 'retail' | 'wholesale'>(
    (queryParams.get('mode') as 'retail' | 'wholesale') || 'all',
  );
  const [maxPrice, setMaxPrice] = useState<number>(5000000);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState<'featured' | 'price_asc' | 'price_desc' | 'newest' | 'rating'>('featured');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    setQ(queryParams.get('q') || '');
    setCategoryId(queryParams.get('category') || 'all');
    setSellerId(queryParams.get('sellerId') || 'all');
    setSpecialFilter(queryParams.get('filter') || 'all');
    const qm = queryParams.get('mode');
    setModeFilter(qm === 'retail' || qm === 'wholesale' ? qm : 'all');
  }, [queryParams]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    let list = products.slice();
    if (term) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.description.toLowerCase().includes(term) ||
          p.categoryName.toLowerCase().includes(term) ||
          p.sellerName.toLowerCase().includes(term),
      );
    }
    if (categoryId !== 'all') list = list.filter((p) => p.categoryId === categoryId);
    if (sellerId !== 'all') list = list.filter((p) => p.sellerId === sellerId);
    if (specialFilter === 'new') list = list.filter((p) => p.isNewArrival);
    if (specialFilter === 'offers') list = list.filter((p) => p.isSpecialOffer);
    if (specialFilter === 'featured') list = list.filter((p) => p.featured);
    if (modeFilter === 'retail') list = list.filter((p) => p.sellingMode !== 'wholesale');
    if (modeFilter === 'wholesale') list = list.filter((p) => p.sellingMode !== 'retail');
    if (inStockOnly) list = list.filter((p) => p.stock > 0);
    list = list.filter((p) => p.priceUgx <= maxPrice);

    if (sort === 'price_asc') list.sort((a, b) => a.priceUgx - b.priceUgx);
    else if (sort === 'price_desc') list.sort((a, b) => b.priceUgx - a.priceUgx);
    else if (sort === 'newest') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else if (sort === 'rating') list.sort((a, b) => b.ratingAvg - a.ratingAvg);
    else list.sort((a, b) => Number(b.featured) - Number(a.featured) || b.createdAt.localeCompare(a.createdAt));
    return list;
  }, [categoryId, inStockOnly, maxPrice, modeFilter, products, q, sellerId, sort, specialFilter]);

  const activeCategoryName =
    categoryId === 'all' ? null : categories.find((c) => c.id === categoryId)?.name || null;
  const activeSellerName =
    sellerId === 'all' ? null : sellers.find((s) => s.id === sellerId)?.shopName || null;

  const resetFilters = () => {
    setQ('');
    setCategoryId('all');
    setSellerId('all');
    setSpecialFilter('all');
    setMaxPrice(5000000);
    setInStockOnly(false);
    setSort('featured');
    navigate('/shop');
  };

  const filterPanel = (
    <div className="space-y-5">
      <div>
        <h3 className="text-xs font-bold text-neutral-900">Collection</h3>
        <div className="mt-2 flex flex-col gap-1">
          {[
            ['all', 'All Products'],
            ['featured', 'Featured'],
            ['new', 'New Arrivals'],
            ['offers', 'Special Offers'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSpecialFilter(key)}
              className={`rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                specialFilter === key
                  ? 'bg-orange-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-neutral-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4">
        <h3 className="text-xs font-bold text-neutral-900">Categories</h3>
        <div className="mt-2 flex max-h-72 flex-col gap-0.5 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={() => setCategoryId('all')}
            className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs transition-colors ${
              categoryId === 'all' ? 'bg-orange-50 font-bold text-orange-600' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <span>All Categories</span>
            <span className="font-mono text-[11px] opacity-70 tabular-nums">{products.length}</span>
          </button>
          {categories.map((cat) => {
            const count = products.filter((p) => p.categoryId === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className={`flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-xs transition-colors ${
                  categoryId === cat.id ? 'bg-orange-50 font-bold text-orange-600' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="truncate">{cat.name}</span>
                <span className="font-mono text-[11px] opacity-70 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-slate-100 pt-4">
        <label htmlFor="seller-filter" className="text-xs font-bold text-neutral-900">
          Verified Seller
        </label>
        <select
          id="seller-filter"
          value={sellerId}
          onChange={(e) => setSellerId(e.target.value)}
          className="mt-2 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-orange-600 focus:outline-none"
        >
          <option value="all">All Verified Sellers</option>
          {sellers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.shopName}
            </option>
          ))}
        </select>
      </div>

      <div className="border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-neutral-900">Max Price</span>
          <span className="font-mono font-semibold text-orange-600 tabular-nums">{formatUgx(maxPrice)}</span>
        </div>
        <input
          type="range"
          min={50000}
          max={5000000}
          step={50000}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="mt-2.5 w-full accent-orange-600"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[100000, 300000, 1000000, 5000000].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setMaxPrice(preset)}
              className={`rounded border px-2 py-1 font-mono text-[10px] font-semibold tabular-nums ${
                maxPrice === preset
                  ? 'border-orange-600 bg-orange-50 text-orange-600'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {preset === 5000000 ? 'Any' : `≤${preset / 1000}k`}
            </button>
          ))}
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 border-t border-slate-100 pt-4 text-xs font-medium text-slate-700">
        <input
          type="checkbox"
          checked={inStockOnly}
          onChange={(e) => setInStockOnly(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 accent-orange-600"
        />
        In stock only
      </label>

      <button
        type="button"
        onClick={resetFilters}
        className="w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
      >
        Reset All Filters
      </button>
    </div>
  );

  return (
    <div className="kdm-fade-in min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Top Search & Title Bar */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-neutral-900">
                {activeCategoryName || activeSellerName || 'Marketplace Shop'}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {filtered.length} {filtered.length === 1 ? 'listing' : 'listings'} available in UGX
                {q.trim() ? ` matching “${q.trim()}”` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[210px] flex-1 sm:w-64">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search listings..."
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-orange-600 focus:bg-white focus:outline-none"
                />
              </div>

              <select
                aria-label="Sort products"
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-orange-600 focus:outline-none"
              >
                <option value="featured">Sort: Featured</option>
                <option value="newest">Sort: Newest</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="rating">Highest Rated</option>
              </select>

              <div className="hidden items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 sm:flex">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`flex h-8 w-8 items-center justify-center rounded-md ${
                    viewMode === 'grid' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`flex h-8 w-8 items-center justify-center rounded-md ${
                    viewMode === 'list' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 lg:hidden"
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
              </button>
            </div>
          </div>

          {/* Quick Trading Mode Buttons */}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => navigate('/wholesale')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-green-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-green-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
            >
              <Building2 className="h-3.5 w-3.5" />
              Wholesale Bulk
            </button>
            <button
              type="button"
              onClick={() => navigate('/rfq')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-green-400 bg-green-50 px-3.5 text-xs font-bold text-green-800 transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
            >
              <FileText className="h-3.5 w-3.5" />
              Request Quote (RFQ)
            </button>
            <button
              type="button"
              onClick={() => navigate('/suppliers')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-800 transition-colors hover:border-orange-300 hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-orange-600" />
              Verified Suppliers
            </button>
          </div>

          {/* Horizontal Quick Category Filter Bar (Alibaba/Jumia style) */}
          <div className="mt-3 flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setCategoryId('all')}
              className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                categoryId === 'all'
                  ? 'bg-orange-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-neutral-900'
              }`}
            >
              All Departments
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  categoryId === cat.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-neutral-900'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Main Workspace Split */}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <aside className="hidden h-fit rounded-xl border border-slate-200 bg-white p-5 lg:col-span-3 lg:block">
            {filterPanel}
          </aside>

          <div className="lg:col-span-9">
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-14 text-center">
                <p className="text-lg font-bold text-neutral-900">No products match your search</p>
                <p className="mt-1 text-sm text-slate-500">
                  Try clearing filters or broadening your price range.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-5 h-10 rounded-lg bg-orange-600 px-5 text-xs font-bold text-white hover:bg-orange-700"
                >
                  Clear Filters
                </button>
              </div>
            ) : viewMode === 'list' ? (
              <div className="space-y-4">
                {filtered.map((product) => (
                  <ProductCard key={product.id} product={product} variant="list" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {mobileFiltersOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-blue-900/35"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="relative h-full w-full max-w-xs overflow-y-auto bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-neutral-900">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-1 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {filterPanel}
          </div>
        </div>
      ) : null}
    </div>
  );
}
