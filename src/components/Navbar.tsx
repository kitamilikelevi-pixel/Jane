import {
  Building2,
  ClipboardList,
  Grid,
  Heart,
  Home,
  LayoutDashboard,
  MessageSquare,
  Package,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export function Navbar() {
  const {
    route,
    queryParams,
    navigate,
    user,
    cartCount,
    setCartDrawerOpen,
    unreadMessages,
    unreadNotifications,
  } = useApp();

  const unreadTotal = unreadMessages + unreadNotifications;
  const wishlistCount = user?.wishlist?.length || 0;
  const sellerPath = user?.role === 'seller' ? '/seller' : '/become-seller';
  const sellerLabel = user?.role === 'seller' ? 'Seller Hub' : 'Become a Seller';

  const handleAccountNav = () => {
    if (!user) navigate('/auth');
    else if (user.role === 'admin') navigate('/admin');
    else if (user.role === 'seller') navigate('/seller');
    else navigate('/account');
  };

  const mainLinks = [
    { label: 'Home', path: '/', icon: Home, active: route === '/' },
    { label: 'Wholesale', path: '/wholesale', icon: Building2, active: route === '/wholesale' },
    {
      label: 'Retail',
      path: '/shop?mode=retail',
      icon: Tag,
      active: route === '/shop' && queryParams.get('mode') === 'retail',
    },
    { label: 'Categories', path: '/categories', icon: Grid, active: route === '/categories' },
    {
      label: 'All Products',
      path: '/shop',
      icon: Package,
      active: route === '/shop' && queryParams.get('mode') !== 'retail',
    },
    { label: 'Suppliers', path: '/suppliers', icon: ShieldCheck, active: route === '/suppliers' },
    { label: 'Admin Dashboard', path: '/admin', icon: LayoutDashboard, active: route === '/admin' },
  ];

  return (
    <header className="sticky top-0 z-40 shadow-sm">
      {/* Row 1: Blue Utility Bar — visible on ALL screen sizes */}
      <div className="bg-blue-700 text-blue-50">
        <div className="mx-auto flex h-10 max-w-7xl items-center justify-between gap-3 overflow-x-auto px-3 text-xs sm:px-6 lg:px-8">
          <div className="flex shrink-0 items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => navigate(sellerPath)}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-bold text-green-200 transition-colors hover:text-white"
            >
              <Store className="h-3.5 w-3.5" />
              {sellerLabel}
            </button>
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-semibold text-white transition-colors hover:text-orange-200"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              My Orders
            </button>
            <button
              type="button"
              onClick={() => navigate('/wishlist')}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-semibold text-white transition-colors hover:text-orange-200"
            >
              <Heart className="h-3.5 w-3.5" />
              Wishlist{wishlistCount > 0 ? ` (${wishlistCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => navigate('/messages')}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-semibold text-white transition-colors hover:text-orange-200"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Messages{unreadTotal > 0 ? ` (${unreadTotal})` : ''}
            </button>
            <button
              type="button"
              onClick={() => navigate('/track')}
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-medium text-blue-100 transition-colors hover:text-orange-200"
            >
              <Truck className="h-3.5 w-3.5" />
              Track Order
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-3 pl-2">
            {user ? (
              <button
                type="button"
                onClick={handleAccountNav}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-bold text-orange-200 transition-colors hover:text-white"
              >
                <User className="h-3.5 w-3.5" />
                {user.role === 'admin' ? 'Admin Console' : 'My Account'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 font-bold text-orange-200 transition-colors hover:text-white"
              >
                <User className="h-3.5 w-3.5" />
                Login / Register
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Brand Wordmark + Cart & Account (always visible) */}
      <div className="border-b border-blue-100 bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-3 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display whitespace-nowrap shrink-0 text-lg font-extrabold tracking-tight text-blue-700 sm:text-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            Kisakye <span className="text-orange-600">Marketplace</span>
          </button>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              aria-label={`Open shopping cart with ${cartCount} items`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-800 transition-colors hover:border-orange-400 hover:bg-orange-50 hover:text-orange-700"
            >
              <ShoppingBag className="h-4 w-4 text-orange-600" />
              <span>Cart</span>
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-green-700 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              onClick={handleAccountNav}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-orange-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-orange-700"
            >
              <User className="h-3.5 w-3.5" />
              <span>{user ? (user.role === 'admin' ? 'Admin' : 'My Account') : 'Login / Register'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: Primary Navigation Buttons — ALWAYS visible on desktop, tablet & mobile */}
      <nav
        aria-label="Primary navigation"
        className="border-b-2 border-orange-500 bg-[#f5f8fd]"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-3 py-2 sm:px-6 lg:px-8">
          {mainLinks.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(item.path)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                  item.active
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'border border-blue-200 bg-white text-blue-800 hover:border-orange-400 hover:bg-orange-50 hover:text-orange-700'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
