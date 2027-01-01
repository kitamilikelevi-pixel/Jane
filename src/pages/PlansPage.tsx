import { useState } from 'react';
import { Check, Smartphone } from 'lucide-react';
import type { SubscriptionPlan } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { formatDate, formatPlanPeriod, formatUgx } from '../lib/format.ts';
import { SsentezoPaymentModal } from '../components/SsentezoPaymentModal.tsx';

export function PlansPage() {
  const { plans, user, navigate, refreshUser, showToast } = useApp();
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [tab, setTab] = useState<'all' | 'customer' | 'seller'>('all');

  const visiblePlans = plans.filter((p) => tab === 'all' || p.targetRole === tab);

  const handleSubscribe = (plan: SubscriptionPlan) => {
    if (!user) {
      showToast('Please sign in first to activate a subscription.', 'info');
      navigate('/auth');
      return;
    }
    setSelectedPlan(plan);
  };

  return (
    <div className="kdm-fade-in mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900">
            Subscription Plans
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Flexible Daily, Weekly, Monthly, and Yearly seller plans plus customer memberships. Activated automatically after Ssentezo verifies your Mobile Money payment.
          </p>
        </div>

        <div className="inline-flex w-fit items-center gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              ['all', 'All Plans'],
              ['customer', 'Customers'],
              ['seller', 'Sellers'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                tab === key ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-600 hover:text-neutral-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {user?.subscription?.status === 'active' ? (
        <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-sm text-emerald-900">
          Your current plan <strong>{user.subscription.planName}</strong> is active until{' '}
          <strong>{formatDate(user.subscription.expiresAt)}</strong>. Renewing extends your expiry date automatically.
        </div>
      ) : null}

      <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {visiblePlans.map((plan) => {
          const isCurrent =
            user?.subscription?.status === 'active' && user.subscription.planId === plan.id;
          const period = formatPlanPeriod(plan.durationDays);
          const isHighlighted = plan.code === 'SELLER_YEARLY';
          return (
            <div
              key={plan.id}
              className={`flex h-full flex-col justify-between rounded-2xl border p-6 ${
                isHighlighted
                  ? 'border-orange-600 bg-orange-50/30'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div>
                <p className="text-xs font-semibold text-orange-600">
                  {plan.targetRole === 'seller' ? 'For Sellers' : 'For Customers'} · {period.label}
                  {isHighlighted ? ' · Best Value' : ''}
                </p>
                <h2 className="mt-2 text-xl font-bold text-neutral-900">{plan.name}</h2>
                <p className="mt-2 text-sm text-slate-600">{plan.description}</p>
                <p className="mt-6 font-mono text-3xl font-extrabold text-neutral-900 tabular-nums">
                  {formatUgx(plan.priceUgx)}
                  <span className="ml-1 font-sans text-sm font-medium text-slate-500">/{period.unit}</span>
                </p>

                <ul className="mt-6 space-y-2.5 text-sm text-slate-700">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => handleSubscribe(plan)}
                className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
              >
                <Smartphone className="h-4 w-4" />
                {isCurrent ? 'Renew Plan via MoMo' : 'Activate via MoMo'}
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
        initialPhone={user?.phone || ''}
        onVerified={() => {
          refreshUser();
        }}
      />
    </div>
  );
}
