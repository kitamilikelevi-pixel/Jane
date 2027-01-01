import {
  Eye,
  FileText,
  Heart,
  MapPin,
  MessageCircle,
  ShoppingCart,
  Star,
  Store,
  Zap,
} from 'lucide-react';
import type { Product } from '../../shared/types.ts';
import { useApp } from '../context/AppContext.tsx';
import { buildWhatsAppUrl, formatUgx } from '../lib/format.ts';
import { VisualAsset } from './VisualAsset.tsx';

interface ProductCardProps {
  product: Product;
  variant?: 'grid' | 'list';
}

export function ProductCard({ product, variant = 'grid' }: ProductCardProps) {
  const { navigate, addToCart, toggleWishlist, user, settings } = useApp();
  const isSaved = Boolean(user?.wishlist.includes(product.id));
  const isWholesaleCapable = product.sellingMode !== 'retail';
  const hasDiscount =
    typeof product.compareAtPriceUgx === 'number' &&
    product.compareAtPriceUgx > product.priceUgx;
  const discountPct = hasDiscount
    ? Math.round(((product.compareAtPriceUgx! - product.priceUgx) / product.compareAtPriceUgx!) * 100)
    : 0;

  const waInquiryUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    `Hello Kisakye Digital Marketplace, I am interested in ${product.name} (${formatUgx(product.priceUgx)}).`,
  );

  const handleBuyNow = () => {
    if (product.stock <= 0) return;
    addToCart(product.id, 1);
    navigate('/checkout');
  };

  if (variant === 'list') {
    return (
      <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all duration-150 hover:border-orange-300 hover:shadow-md hover:shadow-neutral-900/5 sm:flex-row">
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-slate-50 sm:w-56 sm:aspect-auto">
          <button
            type="button"
            onClick={() => navigate(`/product/${product.id}`)}
            className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-inset"
            aria-label={`View details for ${product.name}`}
          >
            <VisualAsset
              src={product.images[0]}
              visualKey={product.visualKey}
              alt={product.name}
              className="transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </button>
          {hasDiscount ? (
            <span className="absolute top-2.5 left-2.5 rounded bg-orange-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
              -{discountPct}%
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
              <span className="truncate font-medium text-orange-600">{product.categoryName}</span>
              <span>{product.condition}</span>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/product/${product.id}`)}
              className="mt-1 text-left text-base font-bold leading-snug text-neutral-900 transition-colors hover:text-orange-600"
            >
              {product.name}
            </button>
            <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">{product.description}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => navigate(`/shop/${encodeURIComponent(product.sellerId)}`)}
                className="inline-flex items-center gap-1 font-medium text-slate-600 transition-colors hover:text-orange-600 hover:underline"
              >
                <Store className="h-3.5 w-3.5 text-slate-400" />
                {product.sellerName}
              </button>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                Uganda
              </span>
              {product.reviewCount > 0 ? (
                <span className="inline-flex items-center gap-1 font-medium text-slate-700 tabular-nums">
                  <Star className="h-3.5 w-3.5 text-amber-500" fill="currentColor" />
                  {product.ratingAvg.toFixed(1)} ({product.reviewCount})
                </span>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div>
              <p className="font-mono text-lg font-extrabold text-neutral-900 tabular-nums">
                {formatUgx(product.priceUgx)}
              </p>
              {hasDiscount ? (
                <p className="font-mono text-xs text-slate-400 line-through tabular-nums">
                  {formatUgx(product.compareAtPriceUgx!)}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 transition-colors hover:border-orange-300 hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 ${
                  isSaved ? 'border-orange-200 bg-orange-50/60 text-orange-600' : 'text-slate-600'
                }`}
              >
                <Heart className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
              </button>
              <a
                href={waInquiryUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Ask about ${product.name} on WhatsApp`}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp
              </a>
              {isWholesaleCapable ? (
                <button
                  type="button"
                  onClick={() => navigate(`/rfq?productId=${encodeURIComponent(product.id)}`)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-green-400 bg-green-50 px-3 text-xs font-bold text-green-800 transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Request Quote
                </button>
              ) : null}
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={handleBuyNow}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Zap className="h-3.5 w-3.5 text-green-400" />
                Buy Now
              </button>
              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => addToCart(product.id, 1)}
                className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                {product.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all duration-150 hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md hover:shadow-neutral-900/5">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-50">
        <button
          type="button"
          onClick={() => navigate(`/product/${product.id}`)}
          className="block h-full w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-inset"
          aria-label={`View details for ${product.name}`}
        >
          <VisualAsset
            src={product.images[0]}
            visualKey={product.visualKey}
            alt={product.name}
            className="transition-transform duration-300 group-hover:scale-[1.04]"
          />
        </button>

        {hasDiscount ? (
          <span className="absolute top-2.5 left-2.5 rounded bg-orange-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
            -{discountPct}%
          </span>
        ) : product.isNewArrival ? (
          <span className="absolute top-2.5 left-2.5 rounded bg-blue-700 px-2 py-0.5 text-[11px] font-semibold text-white">
            New
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
          className={`absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-slate-600 shadow-sm transition-colors hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 ${
            isSaved ? 'text-orange-600' : ''
          }`}
        >
          <Heart className="h-4 w-4" fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-3.5">
        <p className="flex items-center gap-1 truncate text-[11px] font-medium text-slate-500">
          <span className="truncate">{product.categoryName}</span>
          <span>·</span>
          <button
            type="button"
            onClick={() => navigate(`/shop/${encodeURIComponent(product.sellerId)}`)}
            className="truncate text-slate-600 transition-colors hover:text-orange-600 hover:underline"
          >
            {product.sellerName}
          </button>
        </p>

        <button
          type="button"
          onClick={() => navigate(`/product/${product.id}`)}
          className="mt-1 line-clamp-2 min-h-[2.5rem] text-left text-sm font-semibold leading-snug text-neutral-900 transition-colors hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
        >
          {product.name}
        </button>

        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
          {product.reviewCount > 0 ? (
            <>
              <Star className="h-3 w-3 text-amber-500" fill="currentColor" />
              <span className="font-semibold text-slate-700 tabular-nums">{product.ratingAvg.toFixed(1)}</span>
              <span className="tabular-nums">({product.reviewCount})</span>
            </>
          ) : (
            <span>{product.condition}</span>
          )}
          {product.stock <= 5 && product.stock > 0 ? (
            <span className="ml-auto font-medium text-amber-700 tabular-nums">{product.stock} left</span>
          ) : product.stock === 0 ? (
            <span className="ml-auto font-medium text-slate-400">Sold out</span>
          ) : null}
        </div>

        <div className="mt-auto pt-3">
          <div className="flex items-baseline gap-2">
            <p className="font-mono text-base font-bold text-blue-800 tabular-nums">
              {formatUgx(product.priceUgx)}
            </p>
            {hasDiscount ? (
              <p className="truncate font-mono text-xs text-slate-400 line-through tabular-nums">
                {formatUgx(product.compareAtPriceUgx!)}
              </p>
            ) : null}
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={() => addToCart(product.id, 1)}
              className="inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-orange-50 px-1.5 text-[11px] font-bold text-orange-800 transition-colors hover:bg-orange-600 hover:text-white disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
            >
              <ShoppingCart className="h-3.5 w-3.5 shrink-0" />
              {product.stock > 0 ? 'Add to Cart' : 'Sold Out'}
            </button>
            <button
              type="button"
              disabled={product.stock <= 0}
              onClick={handleBuyNow}
              className="inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-blue-700 px-1.5 text-[11px] font-bold text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Zap className="h-3.5 w-3.5 shrink-0 text-orange-400" />
              Buy Now
            </button>
          </div>

          <div className="mt-1.5 flex items-center gap-1.5">
            {isWholesaleCapable ? (
              <button
                type="button"
                onClick={() => navigate(`/rfq?productId=${encodeURIComponent(product.id)}`)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-green-400/80 bg-green-50 px-2 text-[11px] font-bold text-green-800 transition-colors hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
              >
                <FileText className="h-3 w-3 shrink-0" />
                Request Quote
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate(`/product/${product.id}`)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 transition-colors hover:border-orange-300 hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
              >
                <Eye className="h-3 w-3 shrink-0" />
                View Details
              </button>
            )}
            <a
              href={waInquiryUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Chat on WhatsApp about ${product.name}`}
              title="Ask on WhatsApp"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => navigate(`/shop/${encodeURIComponent(product.sellerId)}`)}
              aria-label={`Visit ${product.sellerName} shop`}
              title={`Visit ${product.sellerName}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-orange-300 hover:text-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-600"
            >
              <Store className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
