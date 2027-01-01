import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { OrderRecord, PaymentTransaction } from '../../shared/types.ts';
import { apiRequest, ApiError } from '../lib/api.ts';
import { buildWhatsAppUrl, detectNetworkLabel, formatUgx } from '../lib/format.ts';
import { useApp } from '../context/AppContext.tsx';

interface SsentezoPaymentModalProps {
  open: boolean;
  onClose: () => void;
  purpose: 'order' | 'subscription';
  targetId: string;
  label: string;
  amountUgx: number;
  initialPhone?: string;
  onVerified: (result: { transaction: PaymentTransaction; order?: OrderRecord }) => void;
}

export function SsentezoPaymentModal({
  open,
  onClose,
  purpose,
  targetId,
  label,
  amountUgx,
  initialPhone = '',
  onVerified,
}: SsentezoPaymentModalProps) {
  const { settings, showToast } = useApp();
  const [phone, setPhone] = useState(initialPhone);
  const [accountName, setAccountName] = useState<string | null>(null);
  const [verifyingName, setVerifyingName] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [tx, setTx] = useState<PaymentTransaction | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);

  useEffect(() => {
    if (open) {
      setPhone(initialPhone);
      setAccountName(null);
      setTx(null);
      setMessage(null);
      setError(null);
      setNotConfigured(false);
    }
  }, [open, initialPhone, targetId]);

  const detected = detectNetworkLabel(phone);

  const handleVerifyStatus = async (externalRef: string, silent = false) => {
    if (!silent) setChecking(true);
    setError(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        transaction: PaymentTransaction;
        order?: OrderRecord;
        message: string;
      }>(`/api/payments/verify/${encodeURIComponent(externalRef)}`, { method: 'POST' });

      setTx(res.transaction);
      setMessage(res.message);

      if (res.transaction.status === 'SUCCEEDED') {
        showToast('Payment verified via Ssentezo!', 'success');
        onVerified({ transaction: res.transaction, order: res.order });
      } else if (res.transaction.status === 'FAILED') {
        setError(res.message || 'Payment failed on the mobile money network.');
      }
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Unable to check payment status.');
      }
    } finally {
      if (!silent) setChecking(false);
    }
  };

  // Poll Ssentezo get_status automatically while transaction is PENDING
  useEffect(() => {
    if (!open || !tx || tx.status !== 'PENDING') return;
    const timer = window.setInterval(() => {
      handleVerifyStatus(tx.externalReference, true);
    }, 5500);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tx?.externalReference, tx?.status]);

  if (!open) return null;

  const handleLookupName = async () => {
    setVerifyingName(true);
    setAccountName(null);
    setError(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        accountName: string | null;
        message: string;
      }>('/api/payments/verify-phone', {
        method: 'POST',
        body: JSON.stringify({ msisdn: phone }),
      });
      if (res.accountName) setAccountName(res.accountName);
      else setMessage(res.message);
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setNotConfigured(true);
      }
      setError(err instanceof Error ? err.message : 'Could not verify phone number.');
    } finally {
      setVerifyingName(false);
    }
  };

  const handleInitiate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);
    setNotConfigured(false);

    try {
      const res = await apiRequest<{
        ok: boolean;
        configured: boolean;
        transaction: PaymentTransaction;
        order?: OrderRecord;
        message: string;
      }>('/api/payments/deposit', {
        method: 'POST',
        body: JSON.stringify({
          purpose,
          targetId,
          msisdn: phone,
        }),
      });

      setTx(res.transaction);
      setMessage(res.message);

      if (res.transaction.status === 'SUCCEEDED') {
        showToast('Payment verified via Ssentezo!', 'success');
        onVerified({ transaction: res.transaction, order: res.order });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) {
        setNotConfigured(true);
      }
      setError(err instanceof Error ? err.message : 'Unable to initiate Mobile Money payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-blue-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Ssentezo Mobile Money Payment"
    >
      <div className="kdm-fade-in relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close payment window"
          className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-neutral-900"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-neutral-900">Mobile Money Payment</h2>
            <p className="text-xs text-slate-500">MTN MoMo & Airtel Money Uganda · via Ssentezo</p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3.5 border border-slate-200/70">
          <div className="min-w-0 pr-3">
            <p className="text-xs text-slate-500 truncate">{purpose === 'order' ? 'Order Checkout' : 'Subscription Plan'}</p>
            <p className="text-sm font-semibold text-neutral-900 truncate">{label}</p>
          </div>
          <p className="shrink-0 font-mono text-base font-bold text-orange-600 tabular-nums">
            {formatUgx(amountUgx)}
          </p>
        </div>

        {/* Success state */}
        {tx?.status === 'SUCCEEDED' ? (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
            <h3 className="mt-3 text-base font-bold text-emerald-950">Payment Verified</h3>
            <p className="mt-1 text-sm text-emerald-800">
              {purpose === 'order'
                ? 'Your order is confirmed and stock has been reserved.'
                : 'Your subscription is now active for the full billing period.'}
            </p>
            <div className="mt-4 space-y-1 text-xs font-mono text-emerald-900 tabular-nums">
              <p>Reference: {tx.externalReference}</p>
              {tx.financialTransactionId ? <p>Network Tx ID: {tx.financialTransactionId}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 h-10 rounded-lg bg-emerald-700 px-6 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleInitiate} className="mt-5 space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="ssentezo-phone" className="text-sm font-semibold text-neutral-900">
                  Mobile Money Phone Number
                </label>
                <span className="text-xs font-medium text-orange-600">{detected.label}</span>
              </div>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="ssentezo-phone"
                  type="tel"
                  required
                  disabled={Boolean(tx && tx.status === 'PENDING')}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0772 123 456 or 0701 123 456"
                  className="h-11 flex-1 rounded-lg border border-slate-300 px-3.5 font-mono text-sm text-neutral-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100 disabled:bg-slate-100"
                />
                {!tx ? (
                  <button
                    type="button"
                    disabled={verifyingName || phone.replace(/\D/g, '').length < 9}
                    onClick={handleLookupName}
                    className="h-11 shrink-0 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {verifyingName ? 'Checking...' : 'Check Name'}
                  </button>
                ) : null}
              </div>
              {accountName ? (
                <p className="mt-1.5 text-xs font-medium text-emerald-700">
                  Registered Mobile Money Name: {accountName}
                </p>
              ) : null}
            </div>

            {error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-900">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-medium">{error}</p>
                    {notConfigured ? (
                      <p className="mt-1.5 text-xs text-rose-800">
                        Live payments are never simulated. Set <code className="font-mono">SSENTEZO_API_USER</code>,{' '}
                        <code className="font-mono">SSENTEZO_API_KEY</code>, and{' '}
                        <code className="font-mono">SSENTEZO_WEBHOOK_SECRET</code> in your server environment variables,
                        then retry.
                      </p>
                    ) : null}
                  </div>
                </div>
                {notConfigured && purpose === 'order' ? (
                  <a
                    href={buildWhatsAppUrl(
                      settings.whatsappNumber,
                      `Hello Kisakye Digital Marketplace, I want to complete payment for ${label} (${formatUgx(amountUgx)}).`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex h-9 items-center rounded-lg bg-emerald-700 px-3.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    Coordinate via WhatsApp Support
                  </a>
                ) : null}
              </div>
            ) : null}

            {tx && tx.status === 'PENDING' ? (
              <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-orange-600" />
                  <div className="text-sm text-neutral-950">
                    <p className="font-semibold">Awaiting approval on your phone</p>
                    <p className="mt-0.5 text-xs text-orange-700">
                      {message || 'Approve the MTN/Airtel prompt and enter your Mobile Money PIN. Status updates automatically.'}
                    </p>
                    <p className="mt-2 font-mono text-xs text-neutral-900">Ref: {tx.externalReference}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => handleVerifyStatus(tx.externalReference)}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-orange-600 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                  {checking ? 'Verifying with Ssentezo...' : 'Verify Payment Now'}
                </button>
              </div>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-orange-600 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending prompt via Ssentezo...
                  </>
                ) : (
                  <>Send Prompt · {formatUgx(amountUgx)}</>
                )}
              </button>
            )}

            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-orange-600" />
              <span>Verified server-side via Ssentezo Wallet API. No PIN stored.</span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
