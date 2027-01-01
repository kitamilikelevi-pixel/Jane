import { useState } from 'react';
import {
  ArrowRight,
  BatteryCharging,
  Building2,
  Cable,
  ChevronRight,
  Cpu,
  FileText,
  Flame,
  HardDrive,
  Headphones,
  HelpCircle,
  Home,
  Inbox,
  Laptop,
  MessageCircle,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Store,
  Tag,
  Truck,
  Watch,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { ProductCard } from '../components/ProductCard.tsx';
import { buildWhatsAppUrl, formatUgx } from '../lib/format.ts';

const HERO_IMG = `${import.meta.env.BASE_URL || '/'}src/assets/images/hero_marketplace_banner_1798386916786.jpg`;

const CATEGORY_ICON_MAP: Record<string, typeof Smartphone> = {
  Smartphone,
  Laptop,
  Cable,
  Headphones,
  HardDrive,
  BatteryCharging,
  ShieldCheck,
  Cpu,
  Home,
  Watch,
  Package,
};

export function HomePage() {
  const {
    categories,
    products,
    sellers,
    reviews,
    banners,
    settings,
    cartCount,
    setCartDrawerOpen,
    recentlyViewed,
    unreadMessages,
    navigate,
    user,
  } = useApp();

  const [searchTerm, setSearchTerm] = useState('');
  const [searchCategory, setSearchCategory] = useState('all');
  const [stripDismissed, setStripDismissed] = useState(false);
  const [activeTab, setActiveTab] = useState<'featured' | 'new' | 'offers' | 'all'>('featured');

  const heroBanner = banners.find((b) => b.placement === 'hero' && b.active);
  const stripBanner = banners.find((b) => b.placement === 'strip' && b.active);

  const flashSaleProducts =
    settings.flashSaleEnabled === false
      ? []
      : products.filter((p) => p.isFlashSale).slice(0, 4);

  const wholesaleProducts = products
    .filter((p) => p.sellingMode !== 'retail')
    .slice(0, 4);

  const recentlyViewedProducts = recentlyViewed
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 4);

  const dealsProducts = products
    .filter((p) => p.isSpecialOffer || (p.compareAtPriceUgx && p.compareAtPriceUgx > p.priceUgx))
    .slice(0, 4);

  const shelfProducts = products
    .filter((p) => {
      if (activeTab === 'new') return p.isNewArrival;
      if (activeTab === 'offers') return p.isSpecialOffer;
      if (activeTab === 'all') return true;
      return p.featured;
    })
    .slice(0, 8);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchTerm.trim()) params.set('q', searchTerm.trim());
    if (searchCategory !== 'all') params.set('category', searchCategory);
    const qs = params.toString();
    navigate(qs ? `/shop?${qs}` : '/shop');
  };

  return (
    <div className="kdm-fade-in">
      {/* Slim dismissible top strip */}
      {stripBanner && !stripDismissed ? (
        <div className="bg-blue-700 text-white">
          <div className="mx-auto flex h-9 max-w-7xl items-center justify-between gap-4 px-4 text-xs sm:px-6 lg:px-8">
            <p className="truncate font-medium">{stripBanner.title}</p>
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(stripBanner.targetPath)}
                className="whitespace-nowrap font-semibold text-orange-200 hover:text-white hover:underline"
              >
                {stripBanner.ctaLabel}
              </button>
              <button
                type="button"
                onClick={() => setStripDismissed(true)}
                aria-label="Dismiss announcement"
                className="text-orange-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Marketplace Search & Cart Bar (Jumia / Alibaba style) */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <form onSubmit={handleSearch} className="flex flex-1 max-w-3xl overflow-hidden rounded-xl border-2 border-orange-600 bg-white focus-within:ring-2 focus-within:ring-orange-100">
            <select
              aria-label="Filter search by category"
              value={searchCategory}
              onChange={(e) => setSearchCategory(e.target.value)}
              className="hidden h-10 max-w-[170px] shrink-0 border-r border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 focus:outline-none md:block"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search smartphones, laptops, power banks, chargers..."
                aria-label="Search marketplace products"
                className="h-10 w-full bg-white pl-9 pr-3 text-sm text-neutral-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-10 shrink-0 bg-orange-600 px-5 text-xs font-bold text-white transition-colors hover:bg-orange-700"
            >
              Search
            </button>
          </form>

          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={() => navigate('/become-seller')}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold text-orange-600 transition-colors hover:bg-orange-50"
            >
              <Store className="h-4 w-4" />
              Sell from UGX 1,000
            </button>
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 text-xs font-bold text-neutral-900 transition-colors hover:border-orange-300 hover:text-orange-600"
            >
              <ShoppingBag className="h-4 w-4 text-orange-600" />
              Cart
              <span className="font-mono text-orange-600 tabular-nums">({cartCount})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Signature 3-Column Marketplace Hero Deck (Category Rail + Campaign Banner + Quick Action Panels) */}
      <section className="mx-auto max-w-7xl px-4 pt-5 pb-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Rail: Department Directory */}
          <aside className="hidden rounded-xl border border-slate-200 bg-white py-2 lg:col-span-3 lg:block">
            <div className="px-4 py-2 text-xs font-bold text-neutral-900 border-b border-slate-100">
              Shop Departments
            </div>
            <nav aria-label="Product departments" className="divide-y divide-slate-50">
              {categories.slice(0, 9).map((cat) => {
                const Icon = CATEGORY_ICON_MAP[cat.icon] || Package;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.id)}`)}
                    className="group flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-[13px] font-medium text-slate-700 transition-colors hover:bg-orange-50 hover:text-orange-600"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-orange-600" strokeWidth={1.75} />
                      <span className="truncate">{cat.name}</span>
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-orange-600" />
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => navigate('/categories')}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-bold text-orange-600 hover:bg-orange-50"
              >
                <span>View all {categories.length} categories</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </nav>
          </aside>

          {/* Center Column: Dominant Hero Campaign Banner */}
          <div className="relative min-h-[300px] overflow-hidden rounded-xl bg-blue-700 lg:col-span-6 lg:min-h-[390px]">
            <img
              src={HERO_IMG}
              alt="Kisakye Digital Marketplace flagship electronics"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-blue-800/88 via-blue-700/65 to-orange-500/25" />
            <div className="relative flex h-full flex-col justify-center p-6 sm:p-9 lg:p-10">
              <p className="font-display text-xs font-semibold uppercase tracking-wider text-orange-200">
                {settings.slogan} · Uganda
              </p>
              <h1
                className="font-display mt-2.5 max-w-lg text-2xl font-extrabold leading-[1.12] tracking-tight text-white sm:text-3xl lg:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                {heroBanner?.title || 'Modern tech & everyday essentials across Uganda.'}
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200">
                {heroBanner?.subtitle ||
                  'Verified smartphones, laptops, accessories, and appliances priced clearly in UGX with instant MTN & Airtel Mobile Money checkout.'}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate(heroBanner?.targetPath || '/shop')}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-orange-600 px-5 text-sm font-bold text-white transition-colors hover:bg-orange-500"
                >
                  {heroBanner?.ctaLabel || 'Shop Now'}
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/wholesale')}
                  className="inline-flex h-11 items-center rounded-lg bg-green-700 px-4 text-sm font-bold text-white transition-colors hover:bg-green-600"
                >
                  Buy Wholesale
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/shop?mode=retail')}
                  className="inline-flex h-11 items-center rounded-lg bg-white px-4 text-sm font-bold text-neutral-950 transition-colors hover:bg-orange-50"
                >
                  Buy Retail
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/shop?filter=offers')}
                  className="inline-flex h-11 items-center rounded-lg border border-white/35 bg-blue-700/45 px-4 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
                >
                  View Special Offers
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Action Cards (Seller CTA + Buyer Hub) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-1">
            <div className="flex flex-col justify-between rounded-xl bg-gradient-to-br from-orange-500 via-orange-600 to-blue-700 p-5 text-white shadow-md shadow-blue-900/10">
              <div>
                <p className="text-xs font-semibold text-orange-100">Multi-Vendor Marketplace</p>
                <h2 className="mt-1.5 text-lg font-extrabold leading-snug">
                  Sell Your Products Across Uganda
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-orange-100">
                  Register your shop and go live instantly with Daily (UGX 1,000), Weekly (UGX 2,500), Monthly (UGX 5,000), or Yearly (UGX 30,000) plans.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate(user?.role === 'seller' ? '/seller' : '/become-seller')}
                className="mt-4 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-white text-xs font-bold text-orange-700 transition-colors hover:bg-orange-50"
              >
                <Store className="h-3.5 w-3.5" />
                {user?.role === 'seller' ? 'Open Seller Hub' : 'Start Selling Today'}
              </button>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
              <div>
                <p className="text-xs font-bold text-neutral-900">Buyer Services</p>
                <div className="mt-3 space-y-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => navigate('/track')}
                    className="flex w-full items-center justify-between text-slate-700 hover:text-orange-600"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Truck className="h-4 w-4 text-orange-600" />
                      Track Your Order
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/plans')}
                    className="flex w-full items-center justify-between text-slate-700 hover:text-orange-600"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Tag className="h-4 w-4 text-orange-600" />
                      Membership Plans
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/rfq')}
                    className="flex w-full items-center justify-between text-slate-700 hover:text-green-800"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <FileText className="h-4 w-4 text-green-700" />
                      Request Quote (RFQ)
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/messages')}
                    className="flex w-full items-center justify-between text-slate-700 hover:text-orange-600"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <Inbox className="h-4 w-4 text-orange-600" />
                      Messages Inbox
                      {unreadMessages > 0 ? (
                        <span className="font-mono text-[11px] font-bold text-orange-600 tabular-nums">
                          ({unreadMessages})
                        </span>
                      ) : null}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/help')}
                    className="flex w-full items-center justify-between text-slate-700 hover:text-orange-600"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <HelpCircle className="h-4 w-4 text-slate-500" />
                      Help & Disputes
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </button>
                  <a
                    href={buildWhatsAppUrl(
                      settings.whatsappNumber,
                      'Hello Kisakye Digital Marketplace, I need help with an order.',
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-between text-slate-700 hover:text-emerald-700"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <MessageCircle className="h-4 w-4 text-emerald-700" />
                      WhatsApp Support
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </a>
                </div>
              </div>
              <p className="mt-4 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                MTN & Airtel Mobile Money via Ssentezo
              </p>
            </div>
          </div>
        </div>

        {/* Clean 4-item Marketplace Trust Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 md:grid-cols-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-orange-600" />
            <div>
              <p className="text-xs font-bold text-neutral-900">Verified Payments</p>
              <p className="text-[11px] text-slate-500">MTN & Airtel via Ssentezo</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Truck className="h-5 w-5 shrink-0 text-orange-600" />
            <div>
              <p className="text-xs font-bold text-neutral-900">Uganda Delivery</p>
              <p className="text-[11px] text-slate-500">Free above {formatUgx(settings.freeDeliveryThresholdUgx)}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Store className="h-5 w-5 shrink-0 text-orange-600" />
            <div>
              <p className="text-xs font-bold text-neutral-900">Verified Sellers</p>
              <p className="text-[11px] text-slate-500">{sellers.length} active partner shops</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Tag className="h-5 w-5 shrink-0 text-orange-600" />
            <div>
              <p className="text-xs font-bold text-neutral-900">UGX Pricing</p>
              <p className="text-[11px] text-slate-500">No hidden conversion fees</p>
            </div>
          </div>
        </div>

        {/* Quick Actions Button Strip */}
        <div className="mt-4 flex gap-2.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-orange-600 px-4 text-xs font-bold text-white transition-colors hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            Shop Now
          </button>
          <button
            type="button"
            onClick={() => navigate('/wholesale')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-green-700 px-4 text-xs font-bold text-white transition-colors hover:bg-green-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
          >
            <Building2 className="h-3.5 w-3.5" />
            Buy Wholesale
          </button>
          <button
            type="button"
            onClick={() => navigate('/shop?mode=retail')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-orange-300 bg-orange-50 px-4 text-xs font-bold text-orange-800 transition-colors hover:bg-orange-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
          >
            <Tag className="h-3.5 w-3.5" />
            Buy Retail
          </button>
          <button
            type="button"
            onClick={() => navigate('/rfq')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-green-400 bg-green-50 px-4 text-xs font-bold text-green-800 transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
          >
            <FileText className="h-3.5 w-3.5" />
            Request a Quote
          </button>
          <button
            type="button"
            onClick={() => navigate('/messages')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-blue-700 px-4 text-xs font-bold text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Inbox className="h-3.5 w-3.5 text-orange-400" />
            Contact Supplier{unreadMessages > 0 ? ` (${unreadMessages})` : ''}
          </button>
          <button
            type="button"
            onClick={() => navigate('/suppliers')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-4 text-xs font-bold text-neutral-900 transition-colors hover:border-green-500 hover:text-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-green-700" />
            View All Suppliers
          </button>
          <button
            type="button"
            onClick={() => navigate('/categories')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-4 text-xs font-bold text-neutral-900 transition-colors hover:border-orange-400 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
          >
            <Package className="h-3.5 w-3.5 text-orange-600" />
            View All Categories
          </button>
          <button
            type="button"
            onClick={() => navigate('/shop?filter=offers')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-orange-100 px-4 text-xs font-bold text-orange-900 transition-colors hover:bg-orange-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
          >
            <Flame className="h-3.5 w-3.5 text-orange-700" />
            View Special Offers
          </button>
          <button
            type="button"
            onClick={() => navigate('/track')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-orange-200 bg-white px-4 text-xs font-bold text-orange-700 transition-colors hover:border-orange-400 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
          >
            <Truck className="h-3.5 w-3.5" />
            Track My Order
          </button>
          <button
            type="button"
            onClick={() => navigate(user?.role === 'seller' ? '/seller' : '/become-seller')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-blue-700 px-4 text-xs font-bold text-white transition-colors hover:bg-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
          >
            <Store className="h-3.5 w-3.5 text-green-400" />
            {user?.role === 'seller' ? 'Seller Hub' : 'Become a Seller'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/help')}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-neutral-200 px-4 text-xs font-bold text-neutral-900 transition-colors hover:bg-neutral-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            Help & Support
          </button>
          <a
            href={buildWhatsAppUrl(
              settings.whatsappNumber,
              'Hello Kisakye Digital Marketplace, I would like assistance.',
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-green-600 px-4 text-xs font-bold text-white transition-colors hover:bg-green-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp Chat
          </a>
        </div>
      </section>

      {/* Mobile & Tablet Category Icon Shelf (Jiji style) */}
      <section className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <h2 className="text-base font-extrabold text-neutral-900 sm:text-lg">
              Browse Categories
            </h2>
            <button
              type="button"
              onClick={() => navigate('/categories')}
              className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:underline"
            >
              See all <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
            {categories.slice(0, 12).map((cat) => {
              const Icon = CATEGORY_ICON_MAP[cat.icon] || Package;
              const count = products.filter((p) => p.categoryId === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => navigate(`/shop?category=${encodeURIComponent(cat.id)}`)}
                  className="group flex flex-col items-center rounded-lg border border-transparent p-3 text-center transition-colors hover:border-orange-200 hover:bg-orange-50/50"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-orange-600 transition-colors group-hover:bg-orange-600 group-hover:text-white">
                    <Icon className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <p className="mt-2 line-clamp-1 text-xs font-semibold text-slate-800 group-hover:text-orange-600">
                    {cat.name}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {count} {count === 1 ? 'item' : 'items'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Flash Sales Shelf */}
      {flashSaleProducts.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-xl border border-green-300 bg-white">
            <div className="flex items-center justify-between gap-4 bg-gradient-to-r from-blue-800 via-blue-700 to-orange-600 px-5 py-3 text-white border-b-2 border-green-600">
              <div className="flex items-center gap-2.5">
                <Flame className="h-4 w-4 text-green-400" />
                <h2 className="text-base font-extrabold tracking-tight sm:text-lg">
                  Flash Sales
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/shop?filter=offers')}
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold text-green-300 hover:text-white"
              >
                Shop Flash Deals <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:p-5">
              {flashSaleProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Alibaba-style Wholesale Bulk Deals Shelf */}
      {wholesaleProducts.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-green-50 px-5 py-3 border-b border-green-200">
              <div className="flex items-center gap-2.5">
                <Building2 className="h-4 w-4 text-green-800" />
                <h2 className="text-base font-extrabold tracking-tight text-neutral-900 sm:text-lg">
                  Wholesale Bulk Marketplace (MOQ Pricing)
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/rfq')}
                  className="text-xs font-bold text-green-800 hover:underline"
                >
                  Request Quote
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/wholesale')}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold text-orange-700 hover:underline"
                >
                  Browse Bulk <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:p-5">
              {wholesaleProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Jumia-style Top Deals Shelf with Bold Blue Header Bar */}
      {dealsProducts.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between gap-4 bg-gradient-to-r from-blue-700 via-blue-600 to-orange-500 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2.5">
                <Tag className="h-4 w-4 text-orange-100" />
                <h2 className="text-base font-extrabold tracking-tight sm:text-lg">
                  Special Offers & Deals
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigate('/shop?filter=offers')}
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-bold text-white hover:underline"
              >
                See All <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:p-5">
              {dealsProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Recently Viewed Products */}
      {recentlyViewedProducts.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-neutral-900">Recently Viewed</h2>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="text-xs font-bold text-orange-600 hover:underline"
              >
                Continue shopping
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {recentlyViewedProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Main Marketplace Shelf with Tab Switcher */}
      <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-neutral-900">
                Explore the Marketplace
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Direct stock from Kisakye Official Store and approved partner merchants.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Filter products"
              className="inline-flex w-fit items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              {(
                [
                  ['featured', 'Featured'],
                  ['new', 'New Arrivals'],
                  ['offers', 'Deals'],
                  ['all', 'All Items'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={activeTab === key}
                  onClick={() => setActiveTab(key)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    activeTab === key
                      ? 'bg-white text-orange-600 shadow-sm'
                      : 'text-slate-600 hover:text-neutral-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {shelfProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() =>
                navigate(
                  activeTab === 'featured' || activeTab === 'all'
                    ? '/shop'
                    : `/shop?filter=${activeTab}`,
                )
              }
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-orange-600 px-6 text-xs font-bold text-white transition-colors hover:bg-orange-700"
            >
              Explore Products ({products.length})
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Verified Suppliers & Customer Feedback */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-extrabold text-neutral-900">Verified Sellers</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('/suppliers')}
                  className="text-xs font-bold text-green-700 hover:underline"
                >
                  View All Suppliers
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/become-seller')}
                  className="text-xs font-bold text-orange-600 hover:underline"
                >
                  Become a Seller
                </button>
              </div>
            </div>
            <div className="mt-3 divide-y divide-slate-100">
              {sellers.slice(0, 4).map((seller) => (
                <button
                  key={seller.id}
                  type="button"
                  onClick={() => navigate(`/shop/${encodeURIComponent(seller.id)}`)}
                  className="flex w-full items-center justify-between gap-3 py-3.5 text-left transition-colors hover:text-orange-600"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                      <Store className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-neutral-900">
                        {seller.shopName}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {seller.city} · {seller.productCount} products · {seller.rating} rating
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-lg font-extrabold text-neutral-900">Shopper Reviews</h2>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {reviews.slice(0, 4).map((rev) => (
                <figure
                  key={rev.id}
                  className="flex h-full flex-col justify-between rounded-lg bg-slate-50 p-4"
                >
                  <div>
                    <div className="flex items-center gap-0.5 text-amber-500" aria-label={`${rev.rating} out of 5 stars`}>
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="h-3.5 w-3.5"
                          fill={idx < rev.rating ? 'currentColor' : 'none'}
                        />
                      ))}
                    </div>
                    <blockquote className="mt-2.5 text-xs leading-relaxed text-slate-700">
                      “{rev.comment}”
                    </blockquote>
                  </div>
                  <figcaption className="mt-3 border-t border-slate-200/70 pt-2.5 text-[11px]">
                    <p className="font-bold text-neutral-900">{rev.userName}</p>
                    <p className="truncate text-slate-500">{rev.productName}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Marketplace Action Bar */}
        <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-xl bg-gradient-to-r from-blue-700 via-blue-600 to-orange-500 p-6 text-white sm:flex-row sm:items-center sm:p-7">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight sm:text-xl">
              Trade Retail or Wholesale Across Uganda
            </h2>
            <p className="mt-1 text-xs text-orange-200 sm:text-sm">
              Instant MTN & Airtel Mobile Money payments, verified shops, and bulk MOQ quotes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/shop?mode=retail')}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-orange-600 px-4 text-xs font-bold text-white transition-colors hover:bg-orange-500"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Buy Retail
            </button>
            <button
              type="button"
              onClick={() => navigate('/wholesale')}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-green-700 px-4 text-xs font-bold text-white transition-colors hover:bg-green-600"
            >
              <Building2 className="h-3.5 w-3.5" />
              Buy Wholesale
            </button>
            <button
              type="button"
              onClick={() => navigate(user?.role === 'seller' ? '/seller' : '/become-seller')}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/25 bg-white/10 px-4 text-xs font-bold text-white transition-colors hover:bg-white/20"
            >
              <Store className="h-3.5 w-3.5" />
              {user?.role === 'seller' ? 'Open Seller Hub' : 'Become a Seller'}
            </button>
            <a
              href={buildWhatsAppUrl(
                settings.whatsappNumber,
                'Hello Kisakye Digital Marketplace, I want to start shopping or selling.',
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white transition-colors hover:bg-emerald-500"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp Support
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
