import { useState } from 'react';
import { Check, CheckCircle2, Smartphone, Store } from 'lucide-react';
import type { SubscriptionPlan, UserRecord } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatPlanPeriod, formatUgx, UGANDA_CITIES } from '../lib/format.ts';
import { SsentezoPaymentModal } from '../components/SsentezoPaymentModal.tsx';

export function BecomeSellerPage() {
  const { user, plans, setSession, refreshUser, navigate, showToast } = useApp();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.city || 'Kampala');
  const [shopName, setShopName] = useState(user?.shopName || '');
  const [shopDescription, setShopDescription] = useState(user?.shopDescription || '');
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<'register' | 'subscribe'>(() =>
    user && user.sellerStatus === 'pending' && user.role !== 'seller' ? 'subscribe' : 'register',
  );
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [activated, setActivated] = useState(false);

  const sellerPlans = plans.filter((p) => p.targetRole === 'seller' && p.active);

  if (activated || (user?.role === 'seller' && user.subscription?.status === 'active' && user.subscription?.targetRole === 'seller')) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" />
        <h1 className="mt-4 text-2xl font-bold text-neutral-900">Your seller shop is active</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your seller subscription is verified via Ssentezo. You can now add products, upload photos, and manage customer orders.
        </p>
        <button
          type="button"
          onClick={() => navigate('/seller')}
          className="mt-6 h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Open Seller Dashboard
        </button>
      </div>
    );
  }

  if (user?.role === 'admin') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <Store className="mx-auto h-10 w-10 text-orange-600" />
        <h1 className="mt-4 text-2xl font-bold text-neutral-900">Administrator Account</h1>
        <p className="mt-2 text-sm text-slate-600">
          You can add products directly from your Admin or Seller Dashboard without a subscription fee.
        </p>
        <button
          type="button"
          onClick={() => navigate('/seller')}
          className="mt-6 h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white"
        >
          Go to Seller Dashboard
        </button>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (user) {
        await apiRequest<{ user: UserRecord }>('/api/seller/apply', {
          method: 'POST',
          body: JSON.stringify({ shopName, shopDescription, city, phone }),
        });
        await refreshUser();
      } else {
        const res = await apiRequest<{ token: string; user: UserRecord }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name,
            email,
            phone,
            city,
            password,
            applyAsSeller: true,
            shopName,
            shopDescription,
          }),
        });
        setSession(res.token, res.user);
      }
      setStep('subscribe');
      showToast('Account created! Choose a seller subscription plan to start adding products.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to register seller account.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'subscribe' || (user && user.role === 'seller' && user.subscription?.status !== 'active')) {
    return (
      <div className="kdm-fade-in mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-orange-600">Step 2 of 2 · Seller Subscription</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900">
            Subscribe to start adding products
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Your shop <strong>{user?.shopName || shopName || 'profile'}</strong> is saved. Choose a Daily, Weekly, Monthly, or Yearly seller plan and pay via <strong>MTN Mobile Money or Airtel Money (Ssentezo)</strong> to unlock product listings immediately.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {sellerPlans.map((plan) => {
            const period = formatPlanPeriod(plan.durationDays);
            const isBestValue = plan.code === 'SELLER_YEARLY';
            return (
              <div
                key={plan.id}
                className={`flex h-full flex-col justify-between rounded-2xl border p-6 ${
                  isBestValue
                    ? 'border-orange-600 bg-orange-50/30'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <p className="text-xs font-semibold text-orange-600">
                    {period.label} · {plan.durationDays} {plan.durationDays === 1 ? 'day' : 'days'}
                    {isBestValue ? ' · Best Value' : ''}
                  </p>
                  <h2 className="mt-1.5 text-xl font-bold text-neutral-900">{plan.name}</h2>
                  <p className="mt-2 text-sm text-slate-600">{plan.description}</p>
                  <p className="mt-5 font-mono text-2xl font-extrabold text-neutral-900 tabular-nums">
                    {formatUgx(plan.priceUgx)}
                    <span className="ml-1 font-sans text-xs font-medium text-slate-500">/{period.unit}</span>
                  </p>
                  <ul className="mt-5 space-y-2 text-xs text-slate-700">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-600" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPlan(plan)}
                  className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-xs font-semibold text-white transition-colors hover:bg-orange-700"
                >
                  <Smartphone className="h-4 w-4" />
                  Pay {formatUgx(plan.priceUgx)}
                </button>
              </div>
            );
          })}
        </div>

        <SsentezoPaymentModal
          open={Boolean(selectedPlan)}
          onClose={() => setSelectedPlan(null)}
          purpose="subscription"
          targetId={selectedPlan?.id || ''}
          label={selectedPlan?.name || ''}
          amountUgx={selectedPlan?.priceUgx || 0}
          initialPhone={user?.phone || phone}
          onVerified={async () => {
            await refreshUser();
            setActivated(true);
            showToast('Subscription verified! Your seller shop is now unlocked.', 'success');
          }}
        />
      </div>
    );
  }

  return (
    <div className="kdm-fade-in mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold text-orange-600">Step 1 of 2 · Register Shop</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-neutral-900">
            Sell across Uganda with Kisakye Digital.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            Register your seller account first, then pick a Daily, Weekly, Monthly, or Yearly seller plan and pay via MTN Mobile Money or Airtel Money (Ssentezo) to start adding products.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-slate-700">
            <li>• Step 1: Register your shop profile</li>
            <li>• Step 2: Choose Daily, Weekly, Monthly, or Yearly plan</li>
            <li>• Step 3: Unlock product uploads & start selling</li>
            <li>• Automatic renewal & expiry reminders in dashboard</li>
          </ul>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-7 space-y-4 lg:col-span-7"
        >
          <h2 className="text-lg font-bold text-neutral-900">Seller Account Registration</h2>

          {!user ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Owner Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Account Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm"
                />
              </div>
            </>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-semibold text-slate-600">Business / Shop Name</label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g. Nakawa Tech Supply"
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Mobile Money Phone (Uganda)</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0772 123 456"
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3.5 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600">Shop Location (City)</label>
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

          <div>
            <label className="text-xs font-semibold text-slate-600">What do you sell?</label>
            <textarea
              rows={3}
              required
              value={shopDescription}
              onChange={(e) => setShopDescription(e.target.value)}
              placeholder="Describe your product lines, warranty policy, and fulfillment speed."
              className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="h-11 w-full rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {submitting ? 'Creating shop...' : 'Continue to Subscription Payment'}
          </button>
        </form>
      </div>
    </div>
  );
}
