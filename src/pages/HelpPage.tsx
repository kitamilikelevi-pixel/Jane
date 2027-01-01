import { useCallback, useEffect, useState } from 'react';
import { HelpCircle, LifeBuoy, Send, ShieldCheck } from 'lucide-react';
import type { SupportTicket } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDate } from '../lib/format.ts';

const FAQS = [
  {
    q: 'How do wholesale MOQ discounts work?',
    a: 'Products marked for wholesale display tiered quantity pricing. When you add enough units to reach a tier, the lower unit price is applied automatically at checkout and verified securely on the server.',
  },
  {
    q: 'How are seller subscriptions activated?',
    a: 'Sellers choose a Daily (UGX 1,000), Weekly (UGX 2,500), Monthly (UGX 5,000), or Yearly (UGX 30,000) plan and pay via MTN Mobile Money or Airtel Money through Ssentezo. Subscriptions activate automatically once Ssentezo confirms payment.',
  },
  {
    q: 'What if I forget my password or security PIN?',
    a: 'Open the Sign In page and select Forgot Password or Forgot PIN. A temporary 6-digit recovery code expiring in 10 minutes is generated so you can safely reset your credentials.',
  },
  {
    q: 'How do I report a suspicious listing or open an order dispute?',
    a: 'Use the support form on this page and select Report Listing or Order Dispute along with your order number or product link. Our admin team reviews every ticket promptly.',
  },
];

export function HelpPage() {
  const { user, queryParams, showToast } = useApp();
  const [userName, setUserName] = useState(user?.name || '');
  const [userEmail, setUserEmail] = useState(user?.email || '');
  const [category, setCategory] = useState<SupportTicket['category']>(
    (queryParams.get('category') as SupportTicket['category']) || 'support',
  );
  const [subject, setSubject] = useState('');
  const [referenceId, setReferenceId] = useState(queryParams.get('ref') || '');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);

  const loadMyTickets = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ tickets: SupportTicket[] }>('/api/tickets/my');
      setMyTickets(res.tickets);
    } catch {
      // Ignore silent load errors
    }
  }, [user]);

  useEffect(() => {
    loadMyTickets();
  }, [loadMyTickets]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/tickets', {
        method: 'POST',
        body: JSON.stringify({
          userName,
          userEmail,
          category,
          subject,
          referenceId: referenceId || null,
          message,
        }),
      });
      setSubject('');
      setReferenceId('');
      setMessage('');
      showToast('Support ticket submitted! Our team will respond soon.', 'success');
      await loadMyTickets();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit ticket.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <section className="bg-blue-700 border-b-4 border-green-600 text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-300">
            <LifeBuoy className="h-4 w-4" />
            Help Centre & Resolution Desk
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">How can we help you today?</h1>
          <p className="mt-2 max-w-2xl text-sm text-orange-100">
            Get quick answers about wholesale orders, Ssentezo Mobile Money payments, seller subscriptions, or report a listing.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold text-neutral-900">
                <HelpCircle className="h-5 w-5 text-orange-600" />
                Frequently Asked Questions
              </h2>
              <div className="mt-4 divide-y divide-slate-100">
                {FAQS.map((item) => (
                  <div key={item.q} className="py-4">
                    <h3 className="text-sm font-bold text-neutral-900">{item.q}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.a}</p>
                  </div>
                ))}
              </div>
            </div>

            {user && myTickets.length > 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="text-base font-bold text-neutral-900">Your Recent Tickets</h2>
                <div className="mt-3 space-y-3">
                  {myTickets.map((t) => (
                    <div key={t.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-neutral-900">{t.subject}</p>
                        <span className="rounded bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase text-orange-700">
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {t.category.replace('_', ' ')} · {formatDate(t.createdAt)}
                      </p>
                      {t.adminReply ? (
                        <p className="mt-2 rounded bg-emerald-50 p-2 text-xs text-emerald-900">
                          <strong>Admin reply:</strong> {t.adminReply}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-green-700" />
                <h2 className="text-lg font-bold text-neutral-900">Submit Ticket or Report Listing</h2>
              </div>
              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={userEmail}
                      onChange={(e) => setUserEmail(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Issue Type</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="support">General Support</option>
                      <option value="dispute">Order Dispute</option>
                      <option value="refund">Refund Request</option>
                      <option value="report_listing">Report Suspicious Listing</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Order / Product Ref (optional)
                    </label>
                    <input
                      type="text"
                      value={referenceId}
                      onChange={(e) => setReferenceId(e.target.value)}
                      placeholder="e.g. KDM-2026-..."
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Subject *</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Short summary of your request"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Details *</label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe the issue clearly so our team can resolve it fast..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-orange-600 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'Submitting...' : 'Submit Ticket'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
