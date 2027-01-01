import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ClipboardList,
  Flag,
  Heart,
  MessageCircle,
  MessageSquare,
  Minus,
  Plus,
  ShieldCheck,
  Star,
  Store,
  Truck,
} from 'lucide-react';
import type { Product, Review } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  buildProductWhatsAppMessage,
  buildWhatsAppUrl,
  formatDate,
  formatUgx,
  getEffectiveUnitPrice,
} from '../lib/format.ts';
import { VisualAsset } from '../components/VisualAsset.tsx';
import { ProductCard } from '../components/ProductCard.tsx';

interface ProductDetailPageProps {
  productId: string;
}

export function ProductDetailPage({ productId }: ProductDetailPageProps) {
  const {
    products,
    addToCart,
    toggleWishlist,
    user,
    navigate,
    settings,
    showToast,
    refreshCatalog,
    trackRecentlyViewed,
  } = useApp();

  const [product, setProduct] = useState<Product | null>(
    () => products.find((p) => p.id === productId || p.slug === productId) || null,
  );
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<Product[]>([]);
  const [selectedImage, setSelectedImage] = useState(0);
  const [qty, setQty] = useState(1);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const [msgOpen, setMsgOpen] = useState(false);
  const [msgText, setMsgText] = useState('');
  const [msgSending, setMsgSending] = useState(false);

  useEffect(() => {
    setSelectedImage(0);
    setQty(1);
    apiRequest<{ product: Product; reviews: Review[]; related: Product[] }>(
      `/api/products/${encodeURIComponent(productId)}`,
    )
      .then((res) => {
        setProduct(res.product);
        setReviews(res.reviews);
        setRelated(res.related);
        trackRecentlyViewed(res.product.id);
      })
      .catch(() => {
        const fallback = products.find((p) => p.id === productId || p.slug === productId) || null;
        setProduct(fallback);
        if (fallback) trackRecentlyViewed(fallback.id);
      });
  }, [productId, products, trackRecentlyViewed]);

  if (!product) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-neutral-900">Product not found</h1>
        <p className="mt-2 text-sm text-slate-500">This item may have been removed or sold out.</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 h-10 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white"
        >
          Return to Shop
        </button>
      </div>
    );
  }

  const isSaved = Boolean(user?.wishlist.includes(product.id));
  const hasDiscount =
    typeof product.compareAtPriceUgx === 'number' &&
    product.compareAtPriceUgx > product.priceUgx;

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth');
      return;
    }
    setSubmittingReview(true);
    try {
      const res = await apiRequest<{ review: Review; product: Product }>(
        `/api/products/${product.id}/reviews`,
        {
          method: 'POST',
          body: JSON.stringify({ rating: reviewRating, comment: reviewComment }),
        },
      );
      setReviews((prev) => [res.review, ...prev]);
      setProduct(res.product);
      setReviewComment('');
      refreshCatalog();
      showToast('Thank you for your review!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to post review.', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  const activePricing = getEffectiveUnitPrice(product, qty);
  const sortedTiers = Array.isArray(product.wholesaleTiers)
    ? [...product.wholesaleTiers].sort((a, b) => a.minQty - b.minQty)
    : [];

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('Sign in to message the seller.', 'info');
      navigate('/auth');
      return;
    }
    if (!msgText.trim()) return;
    setMsgSending(true);
    try {
      await apiRequest('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientId: product.sellerId,
          productId: product.id,
          productName: product.name,
          subject: `Inquiry: ${product.name}`,
          text: msgText.trim(),
        }),
      });
      setMsgText('');
      setMsgOpen(false);
      showToast('Message sent! Opening your inbox.', 'success');
      navigate('/messages');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send message.', 'error');
    } finally {
      setMsgSending(false);
    }
  };

  return (
    <div className="kdm-fade-in mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => navigate('/shop')}
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-orange-600"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Shop
      </button>

      {/* Main split: Gallery left + Sticky purchase module right */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
            <VisualAsset
              src={product.images[selectedImage]}
              visualKey={product.visualKey}
              alt={product.name}
            />
          </div>

          {product.images.length > 1 ? (
            <div className="mt-4 flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`h-20 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition-colors ${
                    selectedImage === idx ? 'border-orange-600' : 'border-transparent'
                  }`}
                >
                  <VisualAsset src={img} alt={`${product.name} view ${idx + 1}`} />
                </button>
              ))}
            </div>
          ) : null}

          {/* Description & Specs */}
          <div className="mt-10 space-y-8 border-t border-slate-200 pt-8">
            <div>
              <h2 className="text-lg font-bold text-neutral-900">Product Overview</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
                {product.description}
              </p>
            </div>

            {product.specs.length > 0 ? (
              <div>
                <h2 className="text-lg font-bold text-neutral-900">Key Specifications</h2>
                <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {product.specs.map((spec) => (
                    <li key={spec} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>

        {/* Sticky contiguous purchase module */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{product.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span>{product.condition}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{product.sku}</span>
            </div>

            <h1 className="mt-2.5 text-2xl font-extrabold leading-tight tracking-tight text-neutral-900 sm:text-3xl">
              {product.name}
            </h1>

            <div className="mt-3 flex items-center gap-3 text-sm">
              <span className="inline-flex items-center gap-1 font-semibold text-neutral-900 tabular-nums">
                <Star className="h-4 w-4 text-amber-500" fill="currentColor" />
                {product.ratingAvg.toFixed(1)}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-500 tabular-nums">
                {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
              </span>
              <span className="text-slate-400">·</span>
              <span className={product.stock > 0 ? 'font-medium text-emerald-700' : 'font-medium text-rose-600'}>
                {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
              </span>
            </div>

            <div className="mt-6 flex flex-wrap items-baseline gap-3">
              <p className="font-mono text-3xl font-bold text-neutral-900 tabular-nums">
                {formatUgx(activePricing.unitPriceUgx)}
              </p>
              {activePricing.appliedTierMinQty ? (
                <span className="rounded bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800">
                  Wholesale {activePricing.appliedTierMinQty}+ tier applied
                </span>
              ) : hasDiscount ? (
                <p className="font-mono text-base text-slate-400 line-through tabular-nums">
                  {formatUgx(product.compareAtPriceUgx!)}
                </p>
              ) : null}
            </div>

            {product.sellingMode !== 'retail' && sortedTiers.length > 0 ? (
              <div className="mt-4 rounded-xl border border-green-200 bg-green-50/60 p-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-neutral-900">Wholesale Bulk Pricing Tiers</span>
                  <span className="font-semibold text-green-800">MOQ: {product.moq || 5} units</span>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {sortedTiers.map((tier) => {
                    const isActive = activePricing.appliedTierMinQty === tier.minQty;
                    return (
                      <button
                        key={tier.minQty}
                        type="button"
                        onClick={() => setQty(Math.min(Math.max(1, product.stock), tier.minQty))}
                        className={`rounded-lg border px-2 py-2 text-center transition-colors ${
                          isActive
                            ? 'border-orange-600 bg-orange-600 text-white'
                            : 'border-green-200 bg-white text-neutral-900 hover:border-orange-400'
                        }`}
                      >
                        <p className={`text-[10px] font-semibold ${isActive ? 'text-orange-100' : 'text-slate-500'}`}>
                          {tier.minQty}+ units
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-extrabold tabular-nums">
                          {formatUgx(tier.unitPriceUgx)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="mt-6 flex items-center gap-3">
              <div className="flex h-12 items-center rounded-xl border border-slate-300">
                <button
                  type="button"
                  onClick={() => setQty((n) => Math.max(1, n - 1))}
                  aria-label="Decrease quantity"
                  className="flex h-full w-11 items-center justify-center text-slate-600 hover:bg-slate-50"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center font-mono text-sm font-semibold tabular-nums">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((n) => Math.min(Math.max(1, product.stock), n + 1))}
                  aria-label="Increase quantity"
                  className="flex h-full w-11 items-center justify-center text-slate-600 hover:bg-slate-50"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => addToCart(product.id, qty)}
                className="h-12 flex-1 rounded-xl bg-orange-600 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:bg-slate-200 disabled:text-slate-500"
              >
                Add to Cart
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className={`flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 transition-colors hover:border-orange-400 hover:text-orange-600 ${
                  isSaved ? 'border-orange-600 bg-orange-50 text-orange-600' : 'text-slate-600'
                }`}
              >
                <Heart className="h-5 w-5" fill={isSaved ? 'currentColor' : 'none'} />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => {
                  addToCart(product.id, qty);
                  navigate('/checkout');
                }}
                className="h-11 rounded-xl border border-orange-600 bg-orange-50 text-sm font-semibold text-orange-700 transition-colors hover:bg-orange-100 disabled:opacity-50"
              >
                Buy Now with MoMo
              </button>
              <a
                href={buildWhatsAppUrl(
                  settings.whatsappNumber,
                  buildProductWhatsAppMessage(product),
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
              >
                <MessageCircle className="h-4 w-4" />
                Order on WhatsApp
              </a>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMsgOpen((v) => !v)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <MessageSquare className="h-3.5 w-3.5 text-orange-600" />
                Message Seller
              </button>
              <button
                type="button"
                onClick={() => navigate(`/rfq?productId=${encodeURIComponent(product.id)}`)}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-green-300 bg-green-50 text-xs font-bold text-green-800 hover:bg-green-100"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Request Quote
              </button>
            </div>

            {msgOpen ? (
              <form onSubmit={handleSendMessage} className="mt-3 flex gap-2 rounded-xl border border-orange-200 bg-orange-50/60 p-2.5">
                <input
                  type="text"
                  required
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Ask seller about stock or bulk discount..."
                  className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={msgSending}
                  className="h-9 rounded-lg bg-orange-600 px-3 text-xs font-bold text-white"
                >
                  {msgSending ? '...' : 'Send'}
                </button>
              </form>
            ) : null}

            <div className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm text-slate-600">
              <div className="flex items-center gap-3">
                <Store className="h-4 w-4 shrink-0 text-orange-600" />
                <span>
                  Sold by{' '}
                  <button
                    type="button"
                    onClick={() => navigate(`/shop/${encodeURIComponent(product.sellerId)}`)}
                    className="font-semibold text-neutral-900 hover:text-orange-600 hover:underline"
                  >
                    {product.sellerName}
                  </button>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Truck className="h-4 w-4 shrink-0 text-orange-600" />
                <span>Same-day Kampala dispatch · Countrywide courier available</span>
              </div>
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-4 w-4 shrink-0 text-orange-600" />
                <span>MTN & Airtel Mobile Money verified via Ssentezo</span>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/help?category=report_listing&ref=${encodeURIComponent(product.sku)}`)}
                className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-slate-400 hover:text-rose-600"
              >
                <Flag className="h-3.5 w-3.5" />
                Report this listing
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Customer Reviews Section */}
      <section className="mt-14 border-t border-slate-200 pt-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="text-xl font-bold text-neutral-900">Write a Review</h2>
            <p className="mt-1 text-sm text-slate-500">
              Share your experience with this product for other shoppers in Uganda.
            </p>
            <form onSubmit={handleSubmitReview} className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600">Rating</label>
                <div className="mt-1.5 flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1 text-amber-500"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className="h-6 w-6"
                        fill={star <= reviewRating ? 'currentColor' : 'none'}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="review-comment" className="text-xs font-semibold text-slate-600">
                  Your Review
                </label>
                <textarea
                  id="review-comment"
                  rows={4}
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="How is the build quality, delivery speed, and performance?"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-100"
                />
              </div>
              <button
                type="submit"
                disabled={submittingReview}
                className="h-10 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {user ? (submittingReview ? 'Submitting...' : 'Submit Review') : 'Sign In to Review'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7">
            <h2 className="text-xl font-bold text-neutral-900">
              Customer Reviews ({reviews.length})
            </h2>
            {reviews.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No reviews yet. Be the first shopper to review this product.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-200">
                {reviews.map((rev) => (
                  <div key={rev.id} className="py-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className="h-3.5 w-3.5"
                            fill={idx < rev.rating ? 'currentColor' : 'none'}
                          />
                        ))}
                      </div>
                      <span className="text-xs text-slate-400">{formatDate(rev.createdAt)}</span>
                    </div>
                    <p className="mt-2 text-sm text-slate-700">{rev.comment}</p>
                    <p className="mt-1.5 text-xs font-semibold text-neutral-900">{rev.userName}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Related Products */}
      {related.length > 0 ? (
        <section className="mt-14 border-t border-slate-200 pt-10">
          <h2 className="text-xl font-bold text-neutral-900">Related Products</h2>
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
