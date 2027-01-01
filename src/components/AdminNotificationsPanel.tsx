import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Edit3,
  Mail,
  Megaphone,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
} from 'lucide-react';
import type {
  AdminAnnouncement,
  NotificationTemplate,
  OutboundNotificationLog,
} from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';

interface AdminNotifResponse {
  emailConfigured: boolean;
  emailProvider: string;
  smsConfigured: boolean;
  smsProvider: string;
  whatsappConfigured: boolean;
  whatsappProvider: string;
  adminAlertEmailSet: boolean;
  adminAlertPhoneSet: boolean;
  usage: {
    total: number;
    sent: number;
    failed: number;
    notConfigured: number;
    queued: number;
    skipped: number;
    emailTotal: number;
    emailSent: number;
    smsTotal: number;
    smsSent: number;
    whatsappTotal: number;
  };
  templates: NotificationTemplate[];
  announcements: AdminAnnouncement[];
  logs: OutboundNotificationLog[];
}

export function AdminNotificationsPanel() {
  const { showToast } = useApp();
  const [data, setData] = useState<AdminNotifResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'overview' | 'announcements' | 'templates' | 'logs'>('overview');

  // Announcement composer
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annAudience, setAnnAudience] = useState<'all' | 'sellers' | 'customers'>('all');
  const [annEmail, setAnnEmail] = useState(true);
  const [annSms, setAnnSms] = useState(true);
  const [sendingAnn, setSendingAnn] = useState(false);

  // Template editor
  const [editingTpl, setEditingTpl] = useState<NotificationTemplate | null>(null);
  const [savingTpl, setSavingTpl] = useState(false);

  // Log filters
  const [filterChannel, setFilterChannel] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterAudience, setFilterAudience] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminNotifResponse>('/api/admin/notification-status');
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load notification status.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleTest = async (channel: 'email' | 'sms' | 'both') => {
    try {
      await apiRequest('/api/admin/notifications/test', {
        method: 'POST',
        body: JSON.stringify({ channel }),
      });
      showToast(`Test ${channel === 'both' ? 'email & SMS' : channel} queued for your admin account.`, 'success');
      setTimeout(() => void load(), 800);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Test send failed.', 'error');
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const channels: ('email' | 'sms')[] = [];
    if (annEmail) channels.push('email');
    if (annSms) channels.push('sms');
    if (channels.length === 0) {
      showToast('Select Email, SMS, or both channels.', 'error');
      return;
    }
    setSendingAnn(true);
    try {
      const res = await apiRequest<{ recipientCount: number }>('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annTitle,
          body: annBody,
          audience: annAudience,
          channels,
        }),
      });
      showToast(`Announcement queued for ${res.recipientCount} recipient(s).`, 'success');
      setAnnTitle('');
      setAnnBody('');
      setTimeout(() => void load(), 600);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send announcement.', 'error');
    } finally {
      setSendingAnn(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTpl) return;
    setSavingTpl(true);
    try {
      await apiRequest(`/api/admin/notification-templates/${editingTpl.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          subject: editingTpl.subject,
          emailBody: editingTpl.emailBody,
          smsBody: editingTpl.smsBody,
          active: editingTpl.active,
        }),
      });
      showToast('Notification template updated.', 'success');
      setEditingTpl(null);
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Template update failed.', 'error');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleRetryOne = async (id: string) => {
    try {
      await apiRequest(`/api/admin/notifications/retry/${id}`, { method: 'POST' });
      showToast('Notification retry attempted.', 'success');
      void load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Retry failed.', 'error');
    }
  };

  const handleRetryAll = async () => {
    try {
      const res = await apiRequest<{ queuedCount: number }>(
        '/api/admin/notifications/retry-all-failed',
        { method: 'POST' },
      );
      showToast(`Queued ${res.queuedCount} failed notification(s) for retry.`, 'success');
      setTimeout(() => void load(), 900);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk retry failed.', 'error');
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-blue-100 bg-white p-10 text-center text-sm text-slate-500">
        Loading Notification Control Center...
      </div>
    );
  }

  if (!data) return null;

  const filteredLogs = data.logs.filter((l) => {
    if (filterChannel !== 'all' && l.channel !== filterChannel) return false;
    if (filterStatus !== 'all' && l.status !== filterStatus) return false;
    if (filterAudience !== 'all' && l.audience !== filterAudience) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-blue-900">
            <Bell className="h-5 w-5 text-orange-500" />
            Automatic Email, SMS & Future WhatsApp Control
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Monitor live delivery gateways, usage reports, editable templates, announcements, and failed retries. API credentials stay strictly inside server Secrets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-xs font-bold text-blue-800 hover:bg-blue-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['overview', 'Gateways & Usage'],
            ['announcements', 'Broadcast Announcements'],
            ['templates', 'Notification Templates'],
            ['logs', `Delivery Monitor (${data.logs.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`h-9 rounded-xl px-4 text-xs font-bold transition ${
              subTab === key
                ? 'bg-blue-700 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Gateways & Usage Reports */}
      {subTab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Email Card */}
            <div className="rounded-2xl border border-blue-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-extrabold text-blue-900">
                  <Mail className="h-5 w-5 text-blue-700" />
                  Email Gateway
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    data.emailConfigured
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-orange-50 text-orange-700 border border-orange-200'
                  }`}
                >
                  {data.emailConfigured ? data.emailProvider : 'Not Configured'}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600">
                Supports <strong>Resend</strong> or <strong>SMTP</strong> (Gmail App Password, Zoho, cPanel). Add keys in Settings &gt; Secrets.
              </p>
              <button
                type="button"
                onClick={() => void handleTest('email')}
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-bold text-white hover:bg-blue-800"
              >
                <Send className="h-3.5 w-3.5" />
                Send Test Email
              </button>
            </div>

            {/* SMS Card */}
            <div className="rounded-2xl border border-orange-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-extrabold text-blue-900">
                  <MessageSquare className="h-5 w-5 text-orange-600" />
                  SMS Gateway (+256)
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    data.smsConfigured
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-orange-50 text-orange-700 border border-orange-200'
                  }`}
                >
                  {data.smsConfigured ? data.smsProvider : 'Not Configured'}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600">
                Supports Uganda MTN & Airtel (+256) via <strong>Africa&apos;s Talking</strong>, <strong>EgoSMS</strong>, or <strong>Twilio</strong>.
              </p>
              <button
                type="button"
                onClick={() => void handleTest('sms')}
                className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-bold text-white hover:bg-orange-700"
              >
                <Send className="h-3.5 w-3.5" />
                Send Test SMS
              </button>
            </div>

            {/* WhatsApp Future Card */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-extrabold text-emerald-900">
                  <MessageCircle className="h-5 w-5 text-emerald-600" />
                  WhatsApp (Future)
                </span>
                <span className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                  {data.whatsappConfigured ? 'Connected' : 'Ready for Future'}
                </span>
              </div>
              <p className="mt-2 text-xs text-emerald-900/80">
                Ready for Meta WhatsApp Cloud API. Add WhatsApp secrets in server settings whenever you choose to activate this channel.
              </p>
            </div>
          </div>

          {/* Usage KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Total Logged', data.usage.total, 'text-blue-800'],
              ['Delivered (Sent)', data.usage.sent, 'text-emerald-700'],
              ['Failed', data.usage.failed, 'text-rose-700'],
              ['Setup Pending', data.usage.notConfigured, 'text-orange-700'],
              ['Email Sent / Total', `${data.usage.emailSent}/${data.usage.emailTotal}`, 'text-blue-700'],
              ['SMS Sent / Total', `${data.usage.smsSent}/${data.usage.smsTotal}`, 'text-orange-600'],
            ].map(([label, val, color]) => (
              <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-semibold text-slate-500">{label}</p>
                <p className={`mt-1 font-mono text-xl font-extrabold ${color}`}>{val}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* TAB 2: Broadcast Announcements */}
      {subTab === 'announcements' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSendAnnouncement}
            className="space-y-4 rounded-2xl border border-blue-100 bg-white p-6 lg:col-span-7"
          >
            <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-blue-900">
              <Megaphone className="h-5 w-5 text-orange-500" />
              Send Marketplace Announcement
            </h3>
            <div>
              <label className="text-xs font-bold text-slate-700">Audience</label>
              <select
                value={annAudience}
                onChange={(e) => setAnnAudience(e.target.value as 'all' | 'sellers' | 'customers')}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="all">All Active Users (Customers & Sellers)</option>
                <option value="sellers">Sellers Only</option>
                <option value="customers">Customers Only</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Title / Subject</label>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Weekend Flash Sale Live Across Uganda!"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700">Announcement Message</label>
              <textarea
                rows={4}
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Write a clear message for email, SMS, and in-app notifications..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                <input type="checkbox" checked={annEmail} onChange={(e) => setAnnEmail(e.target.checked)} className="h-4 w-4 accent-blue-700" />
                Send via Email
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                <input type="checkbox" checked={annSms} onChange={(e) => setAnnSms(e.target.checked)} className="h-4 w-4 accent-orange-600" />
                Send via SMS (+256)
              </label>
            </div>
            <button
              type="submit"
              disabled={sendingAnn}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-orange-600 px-6 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {sendingAnn ? 'Broadcasting...' : 'Send Announcement'}
            </button>
          </form>

          <div className="rounded-2xl border border-blue-100 bg-white p-6 lg:col-span-5">
            <h3 className="font-display text-sm font-extrabold text-blue-900">Recent Announcements</h3>
            {data.announcements.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No announcements sent yet.</p>
            ) : (
              <div className="mt-3 space-y-3">
                {data.announcements.map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <p className="text-xs font-extrabold text-blue-900">{a.title}</p>
                    <p className="mt-1 text-[11px] text-slate-600 line-clamp-2">{a.body}</p>
                    <p className="mt-1.5 text-[10px] font-semibold text-slate-500">
                      {a.audience.toUpperCase()} · {a.recipientCount} users · {a.channels.join(', ').toUpperCase()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 3: Templates */}
      {subTab === 'templates' ? (
        <div className="space-y-4">
          {editingTpl ? (
            <form onSubmit={handleSaveTemplate} className="space-y-3 rounded-2xl border-2 border-blue-300 bg-blue-50/50 p-6">
              <h3 className="font-display text-base font-extrabold text-blue-900">
                Editing: {editingTpl.label}
              </h3>
              <p className="text-[11px] text-slate-600">
                Keep placeholders like <code>{'{{name}}'}</code>, <code>{'{{orderNumber}}'}</code>, <code>{'{{total}}'}</code>, <code>{'{{code}}'}</code> intact so values auto-fill.
              </p>
              <div>
                <label className="text-xs font-bold text-slate-700">Email Subject</label>
                <input
                  type="text"
                  value={editingTpl.subject}
                  onChange={(e) => setEditingTpl({ ...editingTpl, subject: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">Email Body</label>
                <textarea
                  rows={3}
                  value={editingTpl.emailBody}
                  onChange={(e) => setEditingTpl({ ...editingTpl, emailBody: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700">SMS Body (keep short for single SMS)</label>
                <textarea
                  rows={2}
                  value={editingTpl.smsBody}
                  onChange={(e) => setEditingTpl({ ...editingTpl, smsBody: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm"
                />
              </div>
              {!editingTpl.mandatory ? (
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={editingTpl.active}
                    onChange={(e) => setEditingTpl({ ...editingTpl, active: e.target.checked })}
                    className="h-4 w-4 accent-blue-700"
                  />
                  Template Active
                </label>
              ) : null}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingTpl}
                  className="h-9 rounded-lg bg-blue-700 px-4 text-xs font-bold text-white hover:bg-blue-800"
                >
                  {savingTpl ? 'Saving...' : 'Save Template'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTpl(null)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {data.templates.map((tpl) => (
              <div key={tpl.id} className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-blue-900">{tpl.label}</p>
                    <p className="font-mono text-[10px] text-slate-500">{tpl.eventKey} · {tpl.audience}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingTpl({ ...tpl })}
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-bold text-blue-800 hover:bg-blue-100"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit
                  </button>
                </div>
                <p className="mt-2 text-[11px] font-semibold text-slate-800 truncate">{tpl.subject}</p>
                <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">{tpl.smsBody}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* TAB 4: Delivery Monitor & Retry */}
      {subTab === 'logs' ? (
        <div className="space-y-4 rounded-2xl border border-blue-100 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={filterChannel}
                onChange={(e) => setFilterChannel(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
              >
                <option value="all">All Channels</option>
                <option value="email">Email</option>
                <option value="sms">SMS</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
              >
                <option value="all">All Statuses</option>
                <option value="sent">Sent</option>
                <option value="failed">Failed</option>
                <option value="not_configured">Setup Pending</option>
                <option value="queued">Queued</option>
                <option value="skipped">Skipped</option>
              </select>
              <select
                value={filterAudience}
                onChange={(e) => setFilterAudience(e.target.value)}
                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
              >
                <option value="all">All Audiences</option>
                <option value="customer">Customer</option>
                <option value="seller">Seller</option>
                <option value="admin">Admin</option>
                <option value="delivery">Delivery</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => void handleRetryAll()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-bold text-white hover:bg-orange-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry All Failed
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-2 pr-3">Channel</th>
                  <th className="py-2 pr-3">Audience</th>
                  <th className="py-2 pr-3">Recipient</th>
                  <th className="py-2 pr-3">Event / Preview</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No matching notifications found.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-3 font-bold uppercase text-blue-800">{log.channel}</td>
                      <td className="py-2.5 pr-3 capitalize text-slate-700">{log.audience}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-700">{log.recipient}</td>
                      <td className="py-2.5 pr-3 max-w-xs">
                        <p className="font-semibold text-slate-800 truncate">{log.messagePreview}</p>
                        {log.error ? <p className="text-[10px] text-rose-600 truncate">{log.error}</p> : null}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            log.status === 'sent'
                              ? 'bg-emerald-50 text-emerald-700'
                              : log.status === 'failed'
                                ? 'bg-rose-50 text-rose-700'
                                : log.status === 'queued'
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'bg-orange-50 text-orange-700'
                          }`}
                        >
                          {log.status === 'sent' ? <CheckCircle2 className="h-3 w-3" /> : null}
                          {log.status === 'not_configured' ? 'Setup pending' : log.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {log.status === 'failed' || log.status === 'not_configured' ? (
                          <button
                            type="button"
                            onClick={() => void handleRetryOne(log.id)}
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-bold text-blue-800 hover:bg-blue-100"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Retry
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">
                            {new Date(log.createdAt).toLocaleTimeString('en-UG')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
