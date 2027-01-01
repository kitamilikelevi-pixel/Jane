import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { buildWhatsAppUrl, formatUgx } from '../lib/format.ts';
import { VisualAsset } from './VisualAsset.tsx';

export function CartDrawer() {
  const {
    cartDrawerOpen,
    setCartDrawerOpen,
    cartDetailed,
    cartSubtotalUgx,
    updateCartQty,
    removeFromCart,
    navigate,
    settings,
  } = useApp();

  if (!cartDrawerOpen) return null;

  const waMessage = `Hello Kisakye Digital Marketplace, I would like to order:\n${cartDetailed
    .map((r) => `• ${r.product.name} x${r.quantity} (${formatUgx(r.lineTotalUgx)})`)
    .join('\n')}\nSubtotal: ${formatUgx(cartSubtotalUgx)}`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div
        className="fixed inset-0 bg-blue-900/35 backdrop-blur-[1px]"
        onClick={() => setCartDrawerOpen(false)}
      />
      <aside className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-orange-600" />
            <h2 className="text-base font-bold text-neutral-900">Your Cart</h2>
          </div>
          <button
            type="button"
            onClick={() => setCartDrawerOpen(false)}
            aria-label="Close cart"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-neutral-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {cartDetailed.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-orange-50 text-orange-600">
                <ShoppingBag className="h-6 w-6" />
              </div>
              <p className="text-base font-semibold text-neutral-900">Your cart is empty</p>
              <p className="mt-1 max-w-xs text-sm text-slate-500">
                Explore smartphones, laptops, power banks, and home essentials priced in UGX.
              </p>
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="mt-5 h-10 rounded-lg bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700"
              >
                Browse Shop
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {cartDetailed.map(({ product, quantity, lineTotalUgx }) => (
                <li key={product.id} className="flex gap-4 py-4">
                  <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-50">
                    <VisualAsset
                      src={product.images[0]}
                      visualKey={product.visualKey}
                      alt={product.name}
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <button
                      type="button"
                      onClick={() => navigate(`/product/${product.id}`)}
                      className="truncate text-left text-sm font-semibold text-neutral-900 hover:text-orange-600"
                    >
                      {product.name}
                    </button>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">{product.sellerName}</p>
                    <div className="mt-auto flex items-center justify-between pt-2">
                      <div className="flex items-center rounded-lg border border-slate-200">
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, quantity - 1)}
                          aria-label="Decrease quantity"
                          className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-50"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center font-mono text-xs font-semibold tabular-nums">
                          {quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(product.id, quantity + 1)}
                          aria-label="Increase quantity"
                          className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-neutral-900 tabular-nums">
                          {formatUgx(lineTotalUgx)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFromCart(product.id)}
                          aria-label={`Remove ${product.name}`}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cartDetailed.length > 0 ? (
          <div className="border-t border-slate-200 bg-slate-50/70 px-6 py-4 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Subtotal</span>
              <span className="font-mono text-base font-bold text-neutral-900 tabular-nums">
                {formatUgx(cartSubtotalUgx)}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Free Kampala delivery on orders above {formatUgx(settings.freeDeliveryThresholdUgx)}.
            </p>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="h-11 w-full rounded-lg bg-orange-600 text-sm font-semibold text-white transition-colors hover:bg-orange-700"
              >
                Proceed to Checkout
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/cart')}
                  className="h-10 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  View Full Cart
                </button>
                <a
                  href={buildWhatsAppUrl(settings.whatsappNumber, waMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-10 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Order via WhatsApp
                </a>
              </div>
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
