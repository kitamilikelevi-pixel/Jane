import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type {
  NotificationPreferences,
  OutboundNotificationLog,
} from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';

interface SettingsResponse {
  email: string;
  phone: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  preferences: NotificationPreferences;
  providers: {
    emailConfigured: boolean;
    emailProvider: string;
    smsConfigured: boolean;
    smsProvider: string;
    whatsappConfigured: boolean;
  };
  history: OutboundNotificationLog[];
}

export function NotificationSettingsPanel() {
  const { showToast, refreshUser } = useApp();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    emailEnabled: true,
    smsEnabled: true,
    whatsappFutureEnabled: false,
    orderUpdates: true,
    rfqQuotes: true,
    messages: true,
    subscriptions: true,
    announcements: true,
    promotions: true,
  });
  const [providers, setProviders] = useState<SettingsResponse['providers']>({
    emailConfigured: false,
    emailProvider: 'none',
    smsConfigured: false,
    smsProvider: 'none',
    whatsappConfigured: false,
  });
  const [history, setHistory] = useState<OutboundNotificationLog[]>([]);

  // Inline OTP verification state
  const [verifyingChannel, setVerifyingChannel] = useState<'email' | 'phone' | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpPreview, setOtpPreview] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<SettingsResponse>('/api/notifications/settings');
      setEmail(data.email || '');
      setPhone(data.phone || '');
      setEmailVerified(Boolean(data.emailVerified));
      setPhoneVerified(Boolean(data.phoneVerified));
      setPrefs(data.preferences);
      setProviders(data.providers);
      setHistory(data.history || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load notification settings.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{
        preferences: NotificationPreferences;
        emailVerified: boolean;
        phoneVerified: boolean;
      }>('/api/notifications/settings', {
        method: 'PUT',
        body: JSON.stringify({ email, phone, preferences: prefs }),
      });
      setPrefs(res.preferences);
      setEmailVerified(res.emailVerified);
      setPhoneVerified(res.phoneVerified);
      await refreshUser();
      showToast('Notification settings saved.', 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const requestVerification = async (channel: 'email' | 'phone') => {
    setOtpLoading(true);
    setOtpPreview(null);
    setOtpInput('');
    try {
      const res = await apiRequest<{ ok: boolean; message: string; previewCode?: string }>(
        '/api/notifications/verify/request',
        { method: 'POST', body: JSON.stringify({ channel }) },
      );
      setVerifyingChannel(channel);
      if (res.previewCode) setOtpPreview(res.previewCode);
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send verification code.', 'error');
    } finally {
      setOtpLoading(false);
    }
  };

  const confirmVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyingChannel) return;
    setOtpLoading(true);
    try {
      const res = await apiRequest<{ emailVerified: boolean; phoneVerified: boolean }>(
        '/api/notifications/verify/confirm',
        { method: 'POST', body: JSON.stringify({ channel: verifyingChannel, code: otpInput }) },
      );
      setEmailVerified(res.emailVerified);
      setPhoneVerified(res.phoneVerified);
      setVerifyingChannel(null);
      setOtpInput('');
      setOtpPreview(null);
      await refreshUser();
      showToast(`${verifyingChannel === 'email' ? 'Email address' : 'Phone number'} verified!`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid verification code.', 'error');
    } finally {
      setOtpLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-blue-100 bg-white p-8 text-center text-sm text-slate-500">
        Loading notification settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-blue-900">
              <Bell className="h-5 w-5 text-orange-500" />
              Email & Phone Notification Settings
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Manage how Kisakye Digital Marketplace reaches you on email and Uganda phone numbers (+256 MTN & Airtel).
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                providers.emailConfigured ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-orange-50 text-orange-700 border border-orange-200'
              }`}
            >
              <Mail className="h-3 w-3" />
              Email: {providers.emailConfigured ? 'Live' : 'Setup Pending'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                providers.smsConfigured ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-orange-50 text-orange-700 border border-orange-200'
              }`}
            >
              <MessageSquare className="h-3 w-3" />
              SMS: {providers.smsConfigured ? 'Live' : 'Setup Pending'}
            </span>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-6">
          {/* Contact Details + Verification */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">Notification Email</label>
                {emailVerified ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Unverified
                  </span>
                )}
              </div>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
              {!emailVerified && email ? (
                <button
                  type="button"
                  disabled={otpLoading}
                  onClick={() => void requestVerification('email')}
                  className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Verify Email
                </button>
              ) : null}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">Uganda Phone (MTN / Airtel)</label>
                {phoneVerified ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Unverified
                  </span>
                )}
              </div>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+256772123456"
                className="mt-2 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
              {!phoneVerified && phone ? (
                <button
                  type="button"
                  disabled={otpLoading}
                  onClick={() => void requestVerification('phone')}
                  className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-60"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Verify Phone (+256)
                </button>
              ) : null}
            </div>
          </div>

          {/* Inline OTP Verification Block */}
          {verifyingChannel ? (
            <div className="rounded-xl border-2 border-blue-300 bg-blue-50/70 p-4">
              <p className="text-xs font-bold text-blue-900">
                Enter the 6-digit verification code for your {verifyingChannel === 'email' ? 'email address' : 'phone number'}:
              </p>
              {otpPreview ? (
                <p className="mt-1.5 rounded-lg border border-orange-200 bg-white px-3 py-1.5 font-mono text-xs text-orange-700">
                  Preview code (gateway not connected yet): <strong>{otpPreview}</strong>
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && otpInput.length === 6) {
                      e.preventDefault();
                      void confirmVerification(e);
                    }
                  }}
                  placeholder="123456"
                  className="h-10 w-36 rounded-lg border border-blue-300 bg-white px-3 text-center font-mono text-sm font-bold tracking-widest focus:border-orange-500 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={otpLoading || otpInput.length !== 6}
                  onClick={(e) => void confirmVerification(e)}
                  className="h-10 rounded-lg bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  Confirm Code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVerifyingChannel(null);
                    setOtpPreview(null);
                    setOtpInput('');
                  }}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {/* Channel Toggles */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-800">
              Delivery Channels
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-blue-300">
                <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Mail className="h-4 w-4 text-blue-700" />
                  Email Alerts
                </span>
                <input
                  type="checkbox"
                  checked={prefs.emailEnabled}
                  onChange={(e) => setPrefs((p) => ({ ...p, emailEnabled: e.target.checked }))}
                  className="h-4 w-4 accent-blue-700"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 hover:border-orange-300">
                <span className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <MessageSquare className="h-4 w-4 text-orange-600" />
                  SMS Alerts (+256)
                </span>
                <input
                  type="checkbox"
                  checked={prefs.smsEnabled}
                  onChange={(e) => setPrefs((p) => ({ ...p, smsEnabled: e.target.checked }))}
                  className="h-4 w-4 accent-orange-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-emerald-50/40 px-4 py-3">
                <span className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                  <MessageCircle className="h-4 w-4 text-emerald-600" />
                  WhatsApp (Future)
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(prefs.whatsappFutureEnabled)}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, whatsappFutureEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>
            </div>
          </div>

          {/* Optional Notification Categories */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-800">
              Optional Alert Categories
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ['orderUpdates', 'Order Shipping & Delivery Updates'],
                ['rfqQuotes', 'Wholesale Quotations (RFQ)'],
                ['messages', 'Buyer-Seller Chat Messages'],
                ['subscriptions', 'Subscription Reminders'],
                ['announcements', 'Important Admin Announcements'],
                ['promotions', 'Flash Sales & Special Offers'],
              ].map(([key, label]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-blue-50/40"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(prefs[key as keyof NotificationPreferences])}
                    onChange={(e) =>
                      setPrefs((p) => ({ ...p, [key]: e.target.checked }))
                    }
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[11px] text-blue-900">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
              <span>
                Critical security alerts, password/PIN recovery codes, account verification, order placement confirmations, and verified payment receipts remain enabled at all times to protect your account.
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-orange-600 px-6 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Notification Settings'}
          </button>
        </form>
      </div>

      {/* Personal Notification History */}
      <div className="rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-blue-900">
            <Clock className="h-4 w-4 text-blue-700" />
            My Email & SMS History
          </h3>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {history.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">
            No outbound email or SMS messages have been logged for your account yet.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2 pr-3">Channel</th>
                  <th className="py-2 pr-3">Recipient</th>
                  <th className="py-2 pr-3">Message</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 font-bold uppercase text-blue-800">{item.channel}</td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-700">{item.recipient}</td>
                    <td className="py-2.5 pr-3 text-slate-700 max-w-xs truncate">{item.messagePreview}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.status === 'sent'
                            ? 'bg-emerald-50 text-emerald-700'
                            : item.status === 'failed'
                              ? 'bg-rose-50 text-rose-700'
                              : item.status === 'queued'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-orange-50 text-orange-700'
                        }`}
                      >
                        {item.status === 'not_configured' ? 'Setup pending' : item.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString('en-UG')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
