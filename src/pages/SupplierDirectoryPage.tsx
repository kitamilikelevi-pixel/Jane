import { useMemo, useState } from 'react';
import { BadgeCheck, MapPin, Search, Star, Store, Users } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';

export function SupplierDirectoryPage() {
  const { sellers, navigate, user, refreshUser, refreshCatalog, showToast } = useApp();
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<'all' | 'wholesale' | 'retail' | 'both'>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sellers.filter((s) => {
      if (verifiedOnly && !s.verified) return false;
      if (mode !== 'all' && s.sellingMode !== mode) return false;
      if (q) {
        const hay = `${s.shopName} ${s.name} ${s.city} ${s.shopDescription}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sellers, search, mode, verifiedOnly]);

  const handleFollow = async (sellerId: string) => {
    if (!user) {
      showToast('Sign in to follow your favourite shops.', 'info');
      navigate('/auth');
      return;
    }
    setBusyId(sellerId);
    try {
      const res = await apiRequest<{ following: boolean }>(`/api/sellers/${sellerId}/follow`, {
        method: 'POST',
      });
      await Promise.all([refreshUser(), refreshCatalog()]);
      showToast(res.following ? 'Following shop.' : 'Unfollowed shop.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update follow status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-green-700">
                Kisakye Merchant Network
              </p>
              <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-neutral-900">
                Verified Suppliers & Official Shops
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-600">
                Discover trusted Ugandan wholesalers, manufacturers, and retail merchants. Follow shops to track their latest deals and bulk catalogues.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/become-seller')}
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700"
            >
              Open Your Shop
            </button>
          </div>

          <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search shops by name, city, or specialty..."
                className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'wholesale', 'retail', 'both'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setMode(item)}
                  className={`h-10 rounded-lg border px-3.5 text-xs font-bold capitalize transition-colors ${
                    mode === item
                      ? 'border-orange-600 bg-orange-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item === 'both' ? 'Wholesale & Retail' : item}
                </button>
              ))}
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-orange-600 focus:ring-orange-600"
                />
                Verified only
              </label>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Store className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-neutral-900">No suppliers match your search</p>
            <p className="mt-1 text-xs text-slate-500">Adjust your filters to explore more Kisakye shops.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((seller) => {
              const isFollowing = Boolean(user?.followedSellers?.includes(seller.id));
              return (
                <article
                  key={seller.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all hover:border-orange-300 hover:shadow-md"
                >
                  <div className="h-16 bg-gradient-to-r from-blue-700 via-blue-600 to-orange-500 border-b-2 border-green-600" />
                  <div className="flex flex-1 flex-col p-5 pt-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-orange-50 text-base font-extrabold text-orange-700">
                          {seller.shopName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h2 className="truncate text-base font-bold text-neutral-900">
                              {seller.shopName}
                            </h2>
                            {seller.verified ? (
                              <BadgeCheck
                                className="h-4 w-4 shrink-0 text-green-700"
                                aria-label="Verified supplier"
                              />
                            ) : null}
                          </div>
                          <p className="flex items-center gap-1 text-xs text-slate-500">
                            <MapPin className="h-3 w-3" />
                            {seller.city}, {seller.country || 'Uganda'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {seller.shopDescription}
                    </p>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center">
                      <div>
                        <p className="font-mono text-sm font-extrabold text-neutral-900 tabular-nums">
                          {seller.productCount}
                        </p>
                        <p className="text-[10px] text-slate-500">Products</p>
                      </div>
                      <div>
                        <p className="inline-flex items-center gap-0.5 font-mono text-sm font-extrabold text-neutral-900 tabular-nums">
                          <Star className="h-3 w-3 text-green-600" fill="currentColor" />
                          {seller.rating.toFixed(1)}
                        </p>
                        <p className="text-[10px] text-slate-500">Rating</p>
                      </div>
                      <div>
                        <p className="inline-flex items-center gap-0.5 font-mono text-sm font-extrabold text-neutral-900 tabular-nums">
                          <Users className="h-3 w-3 text-orange-600" />
                          {seller.followersCount}
                        </p>
                        <p className="text-[10px] text-slate-500">Followers</p>
                      </div>
                    </div>

                    <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                      <button
                        type="button"
                        onClick={() => navigate(`/shop/${seller.id}`)}
                        className="inline-flex h-10 items-center justify-center rounded-lg bg-orange-600 text-xs font-bold text-white hover:bg-orange-700"
                      >
                        Visit Shop
                      </button>
                      <button
                        type="button"
                        disabled={busyId === seller.id}
                        onClick={() => handleFollow(seller.id)}
                        className={`inline-flex h-10 items-center justify-center rounded-lg border text-xs font-bold transition-colors ${
                          isFollowing
                            ? 'border-green-400 bg-green-50 text-green-800'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow Shop'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
