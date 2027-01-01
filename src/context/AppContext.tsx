import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  BannerAd,
  Category,
  PlatformSettings,
  Product,
  PublicSeller,
  Review,
  SubscriptionPlan,
  UserRecord,
} from '../../shared/types.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import { getEffectiveUnitPrice } from '../lib/format.ts';

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface ToastMessage {
  id: string;
  text: string;
  type: 'info' | 'success' | 'error';
}

interface BootstrapResponse {
  categories: Category[];
  products: Product[];
  sellers: PublicSeller[];
  reviews: Review[];
  plans: SubscriptionPlan[];
  banners: BannerAd[];
  settings: PlatformSettings;
  needsAdminSetup: boolean;
}

interface AppContextValue {
  route: string;
  queryParams: URLSearchParams;
  navigate: (path: string) => void;
  loading: boolean;
  categories: Category[];
  products: Product[];
  sellers: PublicSeller[];
  reviews: Review[];
  plans: SubscriptionPlan[];
  banners: BannerAd[];
  settings: PlatformSettings;
  needsAdminSetup: boolean;
  refreshCatalog: () => Promise<void>;

  user: UserRecord | null;
  setSession: (token: string, user: UserRecord) => void;
  refreshUser: () => Promise<void>;
  logout: () => void;
  toggleWishlist: (productId: string) => Promise<void>;
  toggleFollowSeller: (sellerId: string) => Promise<void>;
  recentlyViewed: string[];
  trackRecentlyViewed: (productId: string) => void;
  unreadMessages: number;
  unreadNotifications: number;
  refreshCounts: () => Promise<void>;

  cart: CartItem[];
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  addToCart: (productId: string, quantity?: number) => void;
  updateCartQty: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartSubtotalUgx: number;
  cartDetailed: {
    product: Product;
    quantity: number;
    unitPriceUgx: number;
    isWholesale: boolean;
    appliedTierMinQty: number | null;
    lineTotalUgx: number;
  }[];

  toast: ToastMessage | null;
  showToast: (text: string, type?: ToastMessage['type']) => void;
}

const DEFAULT_SETTINGS: PlatformSettings = {
  siteName: 'Kisakye Digital Marketplace',
  slogan: 'Move with the Generation.',
  country: 'Uganda',
  currency: 'UGX',
  supportEmail: 'support@kisakyedigital.ug',
  supportPhone: '+256 700 000 000',
  whatsappNumber: '256700000000',
  kampalaAddress: 'Plot 24, Kampala Road, Suite 204, Kampala, Uganda',
  defaultDeliveryFeeUgx: 10000,
  freeDeliveryThresholdUgx: 300000,
  aboutHeadline: 'Built for Uganda’s next generation of digital commerce.',
  aboutBody: '',
  privacyUpdatedAt: '2026-12-01',
  termsUpdatedAt: '2026-12-01',
  ssentezoConfigured: false,
  ssentezoWebhookConfigured: false,
};

const CART_STORAGE_KEY = 'kdm_cart_v1';
const RECENT_STORAGE_KEY = 'kdm_recent_v1';

const AppContext = createContext<AppContextValue | null>(null);

function updateDocumentMeta(pathname: string, settings: PlatformSettings): void {
  const titles: Record<string, string> = {
    '/': `${settings.siteName} — ${settings.slogan}`,
    '/shop': `Shop — ${settings.siteName}`,
    '/wholesale': `Wholesale & B2B — ${settings.siteName}`,
    '/suppliers': `Verified Suppliers — ${settings.siteName}`,
    '/rfq': `Request for Quotation — ${settings.siteName}`,
    '/messages': `Messages & Alerts — ${settings.siteName}`,
    '/help': `Help Centre — ${settings.siteName}`,
    '/categories': `Categories — ${settings.siteName}`,
    '/cart': `Shopping Cart — ${settings.siteName}`,
    '/checkout': `Checkout — ${settings.siteName}`,
    '/auth': `Sign In — ${settings.siteName}`,
    '/become-seller': `Sell on Kisakye — ${settings.siteName}`,
    '/seller': `Seller Dashboard — ${settings.siteName}`,
    '/account': `My Account — ${settings.siteName}`,
    '/admin': `Admin Console — ${settings.siteName}`,
    '/plans': `Subscription Plans — ${settings.siteName}`,
    '/track': `Track Order — ${settings.siteName}`,
    '/about': `About Us — ${settings.siteName}`,
    '/contact': `Contact Us — ${settings.siteName}`,
    '/privacy': `Privacy Policy — ${settings.siteName}`,
    '/terms': `Terms & Conditions — ${settings.siteName}`,
  };
  document.title = titles[pathname] || `${settings.siteName} — ${settings.slogan}`;
}

const USE_HASH_ROUTING = import.meta.env.BASE_URL === './';
const APP_BASE = USE_HASH_ROUTING ? '' : (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

function readCurrentRoute(): string {
  if (USE_HASH_ROUTING) {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return '/';
    return raw.startsWith('/') ? raw : `/${raw}`;
  }
  return `${stripBasePath(window.location.pathname)}${window.location.search}`;
}

function stripBasePath(pathname: string): string {
  if (APP_BASE && pathname.startsWith(APP_BASE)) {
    const rest = pathname.slice(APP_BASE.length);
    return rest.startsWith('/') ? rest : `/${rest}`;
  }
  return pathname || '/';
}

function withBasePath(pathWithQuery: string): string {
  const normalized = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`;
  return APP_BASE ? `${APP_BASE}${normalized}` : normalized;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [fullPath, setFullPath] = useState<string>(() => readCurrentRoute());
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [sellers, setSellers] = useState<PublicSeller[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [banners, setBanners] = useState<BannerAd[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);

  const [user, setUser] = useState<UserRecord | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [recentlyViewed, setRecentlyViewed] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string').slice(0, 12);
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recentlyViewed));
    } catch {
      // Ignore storage errors
    }
  }, [recentlyViewed]);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (i) => i && typeof i.productId === 'string' && Number(i.quantity) > 0,
          );
        }
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToast({ id, text, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3600);
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const data = await apiRequest<BootstrapResponse>('/api/bootstrap');
      if (!Array.isArray(data?.categories) || !Array.isArray(data?.products) || !data?.settings) {
        throw new Error('Invalid bootstrap payload');
      }
      setCategories(data.categories);
      setProducts(data.products);
      setSellers(Array.isArray(data.sellers) ? data.sellers : []);
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
      setPlans(Array.isArray(data.plans) ? data.plans : []);
      setBanners(Array.isArray(data.banners) ? data.banners : []);
      setSettings(data.settings);
      setNeedsAdminSetup(Boolean(data.needsAdminSetup));
    } catch {
      try {
        const fallbackRes = await fetch(
          `${import.meta.env.BASE_URL || '/'}bootstrap-fallback.json`,
          { cache: 'no-store' },
        );
        if (!fallbackRes.ok) {
          throw new Error('Fallback catalog missing');
        }
        const data = (await fallbackRes.json()) as BootstrapResponse;
        setCategories(Array.isArray(data.categories) ? data.categories : []);
        setProducts(Array.isArray(data.products) ? data.products : []);
        setSellers(Array.isArray(data.sellers) ? data.sellers : []);
        setReviews(Array.isArray(data.reviews) ? data.reviews : []);
        setPlans(Array.isArray(data.plans) ? data.plans : []);
        setBanners(Array.isArray(data.banners) ? data.banners : []);
        if (data.settings) setSettings(data.settings);
        setNeedsAdminSetup(false);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Unable to load marketplace catalog.',
          'error',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    const onPop = () => {
      setFullPath(readCurrentRoute());
    };
    window.addEventListener('popstate', onPop);
    if (USE_HASH_ROUTING) {
      window.addEventListener('hashchange', onPop);
    }
    return () => {
      window.removeEventListener('popstate', onPop);
      if (USE_HASH_ROUTING) {
        window.removeEventListener('hashchange', onPop);
      }
    };
  }, []);

  const [route, queryStr] = useMemo(() => {
    const idx = fullPath.indexOf('?');
    if (idx === -1) return [fullPath || '/', ''];
    return [fullPath.slice(0, idx) || '/', fullPath.slice(idx + 1)];
  }, [fullPath]);

  const queryParams = useMemo(() => new URLSearchParams(queryStr), [queryStr]);

  useEffect(() => {
    updateDocumentMeta(route, settings);
  }, [route, settings]);

  const navigate = useCallback((target: string) => {
    const normalized = target.startsWith('/') ? target : `/${target}`;
    if (USE_HASH_ROUTING) {
      if (window.location.hash !== `#${normalized}`) {
        window.location.hash = normalized;
      }
    } else {
      const browserPath = withBasePath(normalized);
      if (window.location.pathname + window.location.search !== browserPath) {
        window.history.pushState({}, '', browserPath);
      }
    }
    setFullPath(normalized);
    setCartDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const setSession = useCallback((token: string, nextUser: UserRecord) => {
    setAuthToken(token);
    setUser(nextUser);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: UserRecord }>('/api/auth/me');
      setUser(res.user);
    } catch {
      // If token expired, clear session silently
      setAuthToken(null);
      setUser(null);
    }
  }, []);

  const refreshCounts = useCallback(async () => {
    if (!user) {
      setUnreadMessages(0);
      setUnreadNotifications(0);
      return;
    }
    try {
      const [msgRes, notifRes] = await Promise.all([
        apiRequest<{ unreadCount: number }>('/api/messages'),
        apiRequest<{ unreadCount: number }>('/api/notifications'),
      ]);
      setUnreadMessages(msgRes.unreadCount || 0);
      setUnreadNotifications(notifRes.unreadCount || 0);
    } catch {
      // Keep existing counts on transient failure
    }
  }, [user]);

  useEffect(() => {
    refreshCounts();
  }, [refreshCounts]);

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    setUnreadMessages(0);
    setUnreadNotifications(0);
    showToast('Signed out successfully.', 'info');
    navigate('/');
  }, [navigate, showToast]);

  const trackRecentlyViewed = useCallback((productId: string) => {
    setRecentlyViewed((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, 12));
  }, []);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      if (!user) {
        showToast('Sign in to save items to your wishlist.', 'info');
        navigate('/auth');
        return;
      }
      try {
        const res = await apiRequest<{ user: UserRecord; wishlist: string[] }>(
          `/api/auth/wishlist/${productId}`,
          { method: 'POST' },
        );
        setUser(res.user);
        const added = res.wishlist.includes(productId);
        showToast(added ? 'Saved to wishlist.' : 'Removed from wishlist.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update wishlist.', 'error');
      }
    },
    [navigate, showToast, user],
  );

  const toggleFollowSeller = useCallback(
    async (sellerId: string) => {
      if (!user) {
        showToast('Sign in to follow shops.', 'info');
        navigate('/auth');
        return;
      }
      try {
        const res = await apiRequest<{ following: boolean; followedSellers: string[] }>(
          `/api/sellers/${encodeURIComponent(sellerId)}/follow`,
          { method: 'POST' },
        );
        setUser((prev) => (prev ? { ...prev, followedSellers: res.followedSellers } : prev));
        showToast(res.following ? 'Following shop.' : 'Unfollowed shop.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update follow status.', 'error');
      }
    },
    [navigate, showToast, user],
  );

  const addToCart = useCallback(
    (productId: string, quantity = 1) => {
      const prod = products.find((p) => p.id === productId);
      if (!prod) return;
      if (prod.stock <= 0) {
        showToast('This item is currently out of stock.', 'error');
        return;
      }
      setCart((prev) => {
        const existing = prev.find((i) => i.productId === productId);
        if (existing) {
          const nextQty = Math.min(prod.stock, existing.quantity + quantity);
          return prev.map((i) => (i.productId === productId ? { ...i, quantity: nextQty } : i));
        }
        return [...prev, { productId, quantity: Math.min(prod.stock, quantity) }];
      });
      showToast(`Added ${prod.name} to cart.`, 'success');
    },
    [products, showToast],
  );

  const updateCartQty = useCallback(
    (productId: string, quantity: number) => {
      const prod = products.find((p) => p.id === productId);
      if (quantity <= 0) {
        setCart((prev) => prev.filter((i) => i.productId !== productId));
        return;
      }
      const cap = prod ? prod.stock : 50;
      setCart((prev) =>
        prev.map((i) =>
          i.productId === productId ? { ...i, quantity: Math.min(cap, quantity) } : i,
        ),
      );
    },
    [products],
  );

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartDetailed = useMemo(() => {
    return cart
      .map((item) => {
        const product = products.find((p) => p.id === item.productId);
        if (!product) return null;
        const pricing = getEffectiveUnitPrice(product, item.quantity);
        return {
          product,
          quantity: item.quantity,
          unitPriceUgx: pricing.unitPriceUgx,
          isWholesale: pricing.isWholesale,
          appliedTierMinQty: pricing.appliedTierMinQty,
          lineTotalUgx: pricing.unitPriceUgx * item.quantity,
        };
      })
      .filter((x): x is {
        product: Product;
        quantity: number;
        unitPriceUgx: number;
        isWholesale: boolean;
        appliedTierMinQty: number | null;
        lineTotalUgx: number;
      } => Boolean(x));
  }, [cart, products]);

  const cartCount = useMemo(
    () => cartDetailed.reduce((sum, row) => sum + row.quantity, 0),
    [cartDetailed],
  );

  const cartSubtotalUgx = useMemo(
    () => cartDetailed.reduce((sum, row) => sum + row.lineTotalUgx, 0),
    [cartDetailed],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      route,
      queryParams,
      navigate,
      loading,
      categories,
      products,
      sellers,
      reviews,
      plans,
      banners,
      settings,
      needsAdminSetup,
      refreshCatalog,
      user,
      setSession,
      refreshUser,
      logout,
      toggleWishlist,
      toggleFollowSeller,
      recentlyViewed,
      trackRecentlyViewed,
      unreadMessages,
      unreadNotifications,
      refreshCounts,
      cart,
      cartDrawerOpen,
      setCartDrawerOpen,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      cartCount,
      cartSubtotalUgx,
      cartDetailed,
      toast,
      showToast,
    }),
    [
      route,
      queryParams,
      navigate,
      loading,
      categories,
      products,
      sellers,
      reviews,
      plans,
      banners,
      settings,
      needsAdminSetup,
      refreshCatalog,
      user,
      setSession,
      refreshUser,
      logout,
      toggleWishlist,
      toggleFollowSeller,
      recentlyViewed,
      trackRecentlyViewed,
      unreadMessages,
      unreadNotifications,
      refreshCounts,
      cart,
      cartDrawerOpen,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      cartCount,
      cartSubtotalUgx,
      cartDetailed,
      toast,
      showToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
