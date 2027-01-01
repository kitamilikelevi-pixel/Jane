import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Check,
  MapPin,
  MessageSquare,
  Share2,
  Star,
  Store,
  Users,
} from 'lucide-react';
import type { Product, PublicSeller, Review } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDate } from '../lib/format.ts';
import { ProductCard } from '../components/ProductCard.tsx';

interface SellerShopPayload {
  seller: PublicSeller;
  products: Product[];
  reviews: Review[];
}

export function SellerShopPage({ sellerId }: { sellerId: string }) {
  const { navigate, user, refreshUser, showToast } = useApp();
  const [data, setData] = useState<SellerShopPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'all' | 'wholesale' | 'retail' | 'reviews'>('all');
  const [copied, setCopied] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const [msgText, setMsgText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<SellerShopPayload>(`/api/sellers/${encodeURIComponent(sellerId)}/shop`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Shop not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sellerId]);

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    if (tab === 'wholesale') return data.products.filter((p) => p.sellingMode !== 'retail');
    if (tab === 'retail') return data.products.filter((p) => p.sellingMode !== 'wholesale');
    return data.products;
  }, [data, tab]);

  const isFollowing = Boolean(user?.followedSellers?.includes(sellerId));

  const handleFollow = async () => {
    if (!user) {
      showToast('Sign in to follow this shop.', 'info');
      navigate('/auth');
      return;
    }
    try {
      const res = await apiRequest<{ following: boolean; followersCount: number }>(
        `/api/sellers/${encodeURIComponent(sellerId)}/follow`,
        { method: 'POST' },
      );
      setData((prev) =>
        prev ? { ...prev, seller: { ...prev.seller, followersCount: res.followersCount } } : prev,
      );
      await refreshUser();
      showToast(res.following ? 'Following shop.' : 'Unfollowed shop.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update follow status.', 'error');
    }
  };

  const handleShare = () => {
    const url = `${window.location.origin}/shop/${encodeURIComponent(sellerId)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    showToast('Shop URL copied to clipboard.', 'success');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Sign in to message this seller.', 'info');
      navigate('/auth');
      return;
    }
    if (!msgText.trim() || !data) return;
    setSending(true);
    try {
      await apiRequest('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientId: data.seller.id,
          subject: `Inquiry for ${data.seller.shopName}`,
          text: msgText.trim(),
        }),
      });
      setMsgText('');
      setMessaging(false);
      showToast('Message sent! Opening your inbox.', 'success');
      navigate('/messages');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-24 text-center text-sm text-slate-500">
        Loading seller shopfront...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <Store className="mx-auto h-12 w-12 text-slate-300" />
        <h1 className="mt-4 text-2xl font-bold text-neutral-900">Shop Unavailable</h1>
        <p className="mt-2 text-sm text-slate-500">{error || 'This shop could not be found.'}</p>
        <button
          type="button"
          onClick={() => navigate('/suppliers')}
          className="mt-6 h-10 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white"
        >
          Browse All Suppliers
        </button>
      </div>
    );
  }

  const { seller, reviews } = data;

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Shop Cover Banner */}
      <section className="bg-gradient-to-r from-blue-800 via-blue-700 to-orange-600 border-b-4 border-green-600 text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-green-400 bg-white text-xl font-extrabold text-neutral-900 shadow-md">
                {seller.shopName.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-extrabold sm:text-3xl">{seller.shopName}</h1>
                  {seller.verified ? (
                    <span className="inline-flex items-center gap-1 rounded bg-green-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      Verified Supplier
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 max-w-2xl text-sm text-orange-100">{seller.shopDescription}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-orange-200">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {seller.city}, {seller.country || 'Uganda'}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Star className="h-3.5 w-3.5 text-green-400" fill="currentColor" />
                    {seller.rating.toFixed(1)} rating
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3.5 w-3.5" />
                    {seller.followersCount} followers
                  </span>
                  <span>Joined {formatDate(seller.joinedAt)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleFollow}
                className={`inline-flex h-10 items-center justify-center rounded-lg px-4 text-xs font-bold transition-colors ${
                  isFollowing
                    ? 'bg-green-600 text-white hover:bg-green-400'
                    : 'bg-white text-neutral-900 hover:bg-orange-50'
                }`}
              >
                {isFollowing ? 'Following Shop' : 'Follow Shop'}
              </button>
              <button
                type="button"
                onClick={() => setMessaging((v) => !v)}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-orange-400/60 bg-blue-700/55 px-4 text-xs font-bold text-white hover:bg-orange-700"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Message Seller
              </button>
              <button
                type="button"
                onClick={handleShare}
                aria-label="Copy shareable shop link"
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-orange-400/60 bg-blue-700/55 px-3 text-xs font-semibold text-white hover:bg-orange-700"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Share2 className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Share'}
              </button>
            </div>
          </div>

          {messaging ? (
            <form
              onSubmit={handleSendMessage}
              className="mt-6 rounded-xl border border-orange-600 bg-blue-700/60 p-4"
            >
              <label className="block text-xs font-semibold text-green-300">
                Send a direct message to {seller.shopName}
              </label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  required
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Ask about stock, wholesale pricing, or custom delivery..."
                  className="h-10 flex-1 rounded-lg border border-orange-600 bg-white px-3 text-sm text-neutral-900 focus:outline-none focus:ring-2 focus:ring-green-400"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="h-10 rounded-lg bg-green-600 px-5 text-xs font-bold text-white hover:bg-green-400 disabled:opacity-60"
                >
                  {sending ? 'Sending...' : 'Send Inquiry'}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        {/* Catalogue Tabs */}
        <div className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {[
            ['all', `All Products (${data.products.length})`],
            ['wholesale', `Wholesale (${seller.wholesaleCount})`],
            ['retail', `Retail (${seller.retailCount})`],
            ['reviews', `Reviews (${reviews.length})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key as typeof tab)}
              className={`h-9 rounded-lg px-4 text-xs font-bold transition-colors ${
                tab === key
                  ? 'bg-orange-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'reviews' ? (
          reviews.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No customer reviews yet for this shop.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {reviews.map((rev) => (
                <article key={rev.id} className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-neutral-900">{rev.userName}</p>
                    <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-green-700 tabular-nums">
                      <Star className="h-3.5 w-3.5" fill="currentColor" />
                      {rev.rating}/5
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-orange-600">{rev.productName}</p>
                  <p className="mt-2 text-sm text-slate-600">{rev.comment}</p>
                  <p className="mt-2 text-[11px] text-slate-400">{formatDate(rev.createdAt)}</p>
                </article>
              ))}
            </div>
          )
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            No products listed in this catalogue tab yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
