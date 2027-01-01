import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, Plus, Send } from 'lucide-react';
import type { RfqRequest } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import { UGANDA_CITIES, formatDate, formatUgx } from '../lib/format.ts';

export function RfqPage() {
  const { user, categories, products, queryParams, navigate, showToast } = useApp();
  const [rfqs, setRfqs] = useState<RfqRequest[]>([]);
  const [loading, setLoading] = useState(false);

  const presetProductId = queryParams.get('productId') || '';
  const presetProduct = products.find((p) => p.id === presetProductId);

  const [productName, setProductName] = useState(presetProduct?.name || '');
  const [categoryName, setCategoryName] = useState(presetProduct?.categoryName || 'Wholesale Goods');
  const [quantity, setQuantity] = useState(String(presetProduct?.moq || 20));
  const [targetUnitPriceUgx, setTargetUnitPriceUgx] = useState('');
  const [deliveryCity, setDeliveryCity] = useState(user?.city || 'Kampala');
  const [sampleRequested, setSampleRequested] = useState(false);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [quoteOpenId, setQuoteOpenId] = useState<string | null>(null);
  const [quoteForm, setQuoteForm] = useState({
    unitPriceUgx: '',
    moq: '10',
    leadTimeDays: '3',
    notes: '',
  });

  const loadRfqs = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ rfqs: RfqRequest[] }>('/api/rfqs');
      setRfqs(res.rfqs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load RFQs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, user]);

  useEffect(() => {
    loadRfqs();
  }, [loadRfqs]);

  const handleSubmitRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Sign in to post a Request for Quotation.', 'info');
      navigate('/auth');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/rfqs', {
        method: 'POST',
        body: JSON.stringify({
          productId: presetProduct?.id || null,
          productName,
          categoryName,
          quantity: Number(quantity),
          targetUnitPriceUgx: targetUnitPriceUgx ? Number(targetUnitPriceUgx) : null,
          deliveryCity,
          sampleRequested,
          details,
        }),
      });
      setProductName('');
      setTargetUnitPriceUgx('');
      setDetails('');
      setSampleRequested(false);
      showToast('RFQ posted! Verified suppliers have been notified.', 'success');
      await loadRfqs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit RFQ.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitQuote = async (rfqId: string) => {
    try {
      await apiRequest(`/api/rfqs/${encodeURIComponent(rfqId)}/quote`, {
        method: 'POST',
        body: JSON.stringify({
          unitPriceUgx: Number(quoteForm.unitPriceUgx),
          moq: Number(quoteForm.moq),
          leadTimeDays: Number(quoteForm.leadTimeDays),
          notes: quoteForm.notes,
        }),
      });
      setQuoteOpenId(null);
      setQuoteForm({ unitPriceUgx: '', moq: '10', leadTimeDays: '3', notes: '' });
      showToast('Quotation submitted to buyer.', 'success');
      await loadRfqs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit quote.', 'error');
    }
  };

  const handleAcceptQuote = async (rfqId: string, quoteId: string) => {
    try {
      await apiRequest(`/api/rfqs/${encodeURIComponent(rfqId)}/accept/${encodeURIComponent(quoteId)}`, {
        method: 'POST',
      });
      showToast('Quotation accepted! Supplier has been notified.', 'success');
      await loadRfqs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to accept quote.', 'error');
    }
  };

  const isSellerOrAdmin = user?.role === 'seller' || user?.role === 'admin';

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <section className="bg-blue-700 border-b-4 border-green-600 text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-green-300">
            <ClipboardList className="h-4 w-4" />
            B2B Quotation Workspace
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Request for Quotation (RFQ)</h1>
          <p className="mt-2 max-w-2xl text-sm text-orange-100">
            Tell verified Ugandan suppliers what you need in bulk, receive competing quotations, compare unit pricing and lead times, and accept the best offer.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Post New RFQ Form */}
          <div className="lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-neutral-900">
                <Plus className="h-4 w-4 text-orange-600" />
                Post a Buying Request
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Approved wholesale suppliers receive an instant alert and reply with custom quotes.
              </p>

              <form onSubmit={handleSubmitRfq} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Product or Material Needed *
                  </label>
                  <input
                    type="text"
                    required
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="e.g. Solar Street Lights 200W"
                    className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Category</label>
                    <select
                      value={categoryName}
                      onChange={(e) => setCategoryName(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.name}>
                          {c.name}
                        </option>
                      ))}
                      <option value="Wholesale Goods">Wholesale Goods</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Quantity *</label>
                    <input
                      type="number"
                      min={2}
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Target Unit Price (UGX)
                    </label>
                    <input
                      type="number"
                      min={500}
                      value={targetUnitPriceUgx}
                      onChange={(e) => setTargetUnitPriceUgx(e.target.value)}
                      placeholder="Optional"
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 px-3 font-mono text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Delivery City</label>
                    <select
                      value={deliveryCity}
                      onChange={(e) => setDeliveryCity(e.target.value)}
                      className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      {UGANDA_CITIES.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={sampleRequested}
                    onChange={(e) => setSampleRequested(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-orange-600"
                  />
                  Request a product sample before bulk order
                </label>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Specifications & Requirements
                  </label>
                  <textarea
                    rows={3}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder="Brand preferences, warranty, packaging, or delivery deadline..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-orange-600 text-sm font-bold text-white transition-colors hover:bg-orange-700 disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  {submitting ? 'Submitting RFQ...' : user ? 'Submit Quotation Request' : 'Sign In & Submit RFQ'}
                </button>
              </form>
            </div>
          </div>

          {/* Active RFQs & Quotes */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-neutral-900">
                {isSellerOrAdmin ? 'Open & Active Wholesale RFQs' : 'Your Quotation Requests'}
              </h2>
              <span className="text-xs font-medium text-slate-500 tabular-nums">{rfqs.length} total</span>
            </div>

            {!user ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                <p className="text-sm font-semibold text-neutral-900">Sign in to manage quotations</p>
                <p className="mt-1 text-xs text-slate-500">
                  Buyers can track supplier offers and sellers can send competing wholesale bids.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/auth')}
                  className="mt-4 h-10 rounded-lg bg-orange-600 px-5 text-xs font-bold text-white"
                >
                  Sign In
                </button>
              </div>
            ) : loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                Loading RFQs...
              </div>
            ) : rfqs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                No quotation requests yet. Post your first bulk buying request on the left.
              </div>
            ) : (
              rfqs.map((rfq) => (
                <article key={rfq.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-neutral-900">{rfq.productName}</h3>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase ${
                            rfq.status === 'accepted'
                              ? 'bg-emerald-100 text-emerald-800'
                              : rfq.status === 'quoted'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-orange-100 text-orange-700'
                          }`}
                        >
                          {rfq.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {rfq.categoryName} · Qty <strong className="text-neutral-900">{rfq.quantity}</strong> · Deliver to {rfq.deliveryCity} · {formatDate(rfq.createdAt)}
                      </p>
                      {rfq.targetUnitPriceUgx ? (
                        <p className="mt-1 text-xs font-medium text-orange-600">
                          Target price: {formatUgx(rfq.targetUnitPriceUgx)} / unit
                        </p>
                      ) : null}
                      {rfq.details ? <p className="mt-2 text-xs text-slate-600">{rfq.details}</p> : null}
                    </div>
                    {rfq.sampleRequested ? (
                      <span className="rounded border border-green-300 bg-green-50 px-2 py-1 text-[10px] font-bold text-green-800">
                        Sample Requested
                      </span>
                    ) : null}
                  </div>

                  {/* Quotes Comparison List */}
                  {rfq.quotes.length > 0 ? (
                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                      <p className="text-xs font-bold text-slate-700">
                        Supplier Quotations ({rfq.quotes.length})
                      </p>
                      {rfq.quotes.map((qt) => (
                        <div
                          key={qt.id}
                          className={`flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between ${
                            qt.accepted ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div>
                            <p className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                              {qt.sellerName}
                              {qt.accepted ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                              ) : null}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                              <strong className="font-mono text-orange-700">{formatUgx(qt.unitPriceUgx)}</strong> / unit · MOQ {qt.moq} · Lead time {qt.leadTimeDays} days
                            </p>
                            {qt.notes ? <p className="mt-1 text-[11px] text-slate-500">{qt.notes}</p> : null}
                          </div>
                          {rfq.status !== 'accepted' && (rfq.buyerId === user.id || user.role === 'admin') ? (
                            <button
                              type="button"
                              onClick={() => handleAcceptQuote(rfq.id, qt.id)}
                              className="h-8 shrink-0 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800"
                            >
                              Accept Quote
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {/* Seller Quote Composer */}
                  {isSellerOrAdmin && rfq.status !== 'accepted' && rfq.status !== 'closed' ? (
                    <div className="mt-4 border-t border-slate-100 pt-3">
                      {quoteOpenId === rfq.id ? (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                          <input
                            type="number"
                            placeholder="Unit price (UGX)"
                            value={quoteForm.unitPriceUgx}
                            onChange={(e) => setQuoteForm((f) => ({ ...f, unitPriceUgx: e.target.value }))}
                            className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-mono"
                          />
                          <input
                            type="number"
                            placeholder="MOQ"
                            value={quoteForm.moq}
                            onChange={(e) => setQuoteForm((f) => ({ ...f, moq: e.target.value }))}
                            className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-mono"
                          />
                          <input
                            type="number"
                            placeholder="Lead days"
                            value={quoteForm.leadTimeDays}
                            onChange={(e) => setQuoteForm((f) => ({ ...f, leadTimeDays: e.target.value }))}
                            className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => handleSubmitQuote(rfq.id)}
                            className="h-9 rounded-lg bg-orange-600 text-xs font-bold text-white hover:bg-orange-700"
                          >
                            Send Bid
                          </button>
                          <input
                            type="text"
                            placeholder="Terms, warranty, or delivery note..."
                            value={quoteForm.notes}
                            onChange={(e) => setQuoteForm((f) => ({ ...f, notes: e.target.value }))}
                            className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs sm:col-span-3"
                          />
                          <button
                            type="button"
                            onClick={() => setQuoteOpenId(null)}
                            className="h-9 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setQuoteOpenId(rfq.id)}
                          className="h-9 rounded-lg bg-green-600 px-4 text-xs font-bold text-white hover:bg-green-400"
                        >
                          Submit Supplier Quote
                        </button>
                      )}
                    </div>
                  ) : null}
                </article>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
