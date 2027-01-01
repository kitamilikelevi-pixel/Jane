import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatUgx } from '../lib/format.ts';
import { VisualAsset } from '../components/VisualAsset.tsx';

export function CartPage() {
  const {
    cartDetailed,
    cartSubtotalUgx,
    updateCartQty,
    removeFromCart,
    clearCart,
    navigate,
    settings,
  } = useApp();

  if (cartDetailed.length === 0) {
    return (
      <div className="kdm-fade-in mx-auto max-w-3xl px-4 py-20 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-orange-50 text-orange-600">
          <ShoppingBag className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold text-neutral-900">Your shopping cart is empty</h1>
        <p className="mt-2 text-sm text-slate-500">
          Add smartphones, laptops, accessories, or appliances to proceed to checkout.
        </p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 h-11 rounded-xl bg-orange-600 px-6 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Browse Marketplace
        </button>
      </div>
    );
  }

  return (
    <div className="kdm-fade-in mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex items-end justify-between border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-neutral-900">Shopping Cart</h1>
          <p className="mt-1 text-sm text-slate-500">Review your items before Mobile Money checkout.</p>
        </div>
        <button
          type="button"
          onClick={clearCart}
          className="text-xs font-semibold text-slate-500 hover:text-rose-600"
        >
          Clear Cart
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="divide-y divide-slate-200 lg:col-span-8">
          {cartDetailed.map(({ product, quantity, lineTotalUgx }) => (
            <div key={product.id} className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center">
              <div className="h-24 w-32 shrink-0 overflow-hidden rounded-xl bg-slate-50">
                <VisualAsset
                  src={product.images[0]}
                  visualKey={product.visualKey}
                  alt={product.name}
                />
              </div>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => navigate(`/product/${product.id}`)}
                  className="text-left text-base font-semibold text-neutral-900 hover:text-orange-600"
                >
                  {product.name}
                </button>
                <p className="mt-0.5 text-xs text-slate-500">
                  {product.sellerName} · {formatUgx(product.priceUgx)} each
                </p>
              </div>
              <div className="flex items-center justify-between gap-4 sm:justify-end">
                <div className="flex items-center rounded-lg border border-slate-300">
                  <button
                    type="button"
                    onClick={() => updateCartQty(product.id, quantity - 1)}
                    className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-50"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateCartQty(product.id, quantity + 1)}
                    className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-50"
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="min-w-[110px] text-right font-mono text-sm font-bold text-neutral-900 tabular-nums">
                  {formatUgx(lineTotalUgx)}
                </p>
                <button
                  type="button"
                  onClick={() => removeFromCart(product.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600"
                  aria-label="Remove item"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
            <h2 className="text-base font-bold text-neutral-900">Order Summary</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Subtotal</dt>
                <dd className="font-mono font-semibold text-neutral-900 tabular-nums">
                  {formatUgx(cartSubtotalUgx)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Estimated Delivery (Kampala)</dt>
                <dd className="font-mono text-slate-700 tabular-nums">
                  {cartSubtotalUgx >= settings.freeDeliveryThresholdUgx
                    ? 'Free'
                    : formatUgx(settings.defaultDeliveryFeeUgx)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold">
                <dt className="text-neutral-900">Total</dt>
                <dd className="font-mono text-orange-600 tabular-nums">
                  {formatUgx(
                    cartSubtotalUgx +
                      (cartSubtotalUgx >= settings.freeDeliveryThresholdUgx
                        ? 0
                        : settings.defaultDeliveryFeeUgx),
                  )}
                </dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-orange-600 text-sm font-semibold text-white hover:bg-orange-700"
            >
              Proceed to Checkout
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="mt-3 h-10 w-full rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
