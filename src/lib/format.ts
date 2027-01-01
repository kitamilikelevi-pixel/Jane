import type { OrderRecord, PaymentNetwork, Product } from '../../shared/types.ts';

export const UGANDA_CITIES = [
  'Kampala',
  'Wakiso',
  'Entebbe',
  'Mukono',
  'Jinja',
  'Mbarara',
  'Gulu',
  'Mbale',
  'Lira',
  'Fort Portal',
  'Masaka',
  'Arua',
  'Hoima',
  'Soroti',
  'Kabale',
];

export function formatUgx(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `UGX ${safe.toLocaleString('en-UG')}`;
}

export function getEffectiveUnitPrice(product: Product, qty: number): { unitPriceUgx: number; isWholesale: boolean; appliedTierMinQty: number | null } {
  const base = product.priceUgx;
  const tiers = Array.isArray(product.wholesaleTiers)
    ? [...product.wholesaleTiers].sort((a, b) => b.minQty - a.minQty)
    : [];
  if (product.sellingMode !== 'retail' && tiers.length > 0) {
    const matched = tiers.find((t) => qty >= t.minQty);
    if (matched) {
      return { unitPriceUgx: matched.unitPriceUgx, isWholesale: true, appliedTierMinQty: matched.minQty };
    }
  }
  return { unitPriceUgx: base, isWholesale: product.sellingMode === 'wholesale', appliedTierMinQty: null };
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-UG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-UG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - Date.now();
  return Math.ceil(diff / 86400000);
}

export function formatPlanPeriod(durationDays: number): { unit: string; label: string } {
  if (durationDays === 1) return { unit: 'day', label: 'Daily' };
  if (durationDays === 7) return { unit: 'week', label: 'Weekly' };
  if (durationDays >= 28 && durationDays <= 31) return { unit: 'month', label: 'Monthly' };
  if (durationDays >= 360 && durationDays <= 366) return { unit: 'year', label: 'Yearly' };
  return { unit: `${durationDays} days`, label: `${durationDays}-Day` };
}

export function detectNetworkLabel(phone: string): { network: PaymentNetwork; label: string } {
  const digits = phone.replace(/[\s\-()+]/g, '');
  let local = digits;
  if (local.startsWith('256')) local = local.slice(3);
  else if (local.startsWith('0')) local = local.slice(1);
  const p2 = local.slice(0, 2);
  if (['77', '78', '76', '39', '31'].includes(p2)) {
    return { network: 'MTN', label: 'MTN Mobile Money' };
  }
  if (['70', '75', '74', '20'].includes(p2)) {
    return { network: 'AIRTEL', label: 'Airtel Money' };
  }
  return { network: 'UNKNOWN', label: 'Uganda Mobile Money' };
}

export function safeImageUrl(url: string | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) {
    const base = import.meta.env.BASE_URL || '/';
    return `${base}${trimmed.slice(1)}`;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export function buildWhatsAppUrl(whatsappNumber: string, message: string): string {
  const cleanNum = (whatsappNumber || '256700000000').replace(/\D/g, '');
  return `https://wa.me/${cleanNum}?text=${encodeURIComponent(message)}`;
}

export function buildProductWhatsAppMessage(product: Product): string {
  return `Hello Kisakye Digital Marketplace, I would like to order:\n• ${product.name}\n• Price: ${formatUgx(product.priceUgx)}\n• SKU: ${product.sku}\nPlease confirm availability and delivery.`;
}

export function buildOrderWhatsAppMessage(order: OrderRecord): string {
  const lines = order.items.map(
    (i) => `• ${i.name} x${i.quantity} — ${formatUgx(i.lineTotalUgx)}`,
  );
  return `Hello Kisakye Digital Marketplace,\nOrder: ${order.orderNumber}\nCustomer: ${order.customerName} (${order.customerPhone})\nDelivery: ${order.deliveryAddress}, ${order.deliveryCity}\n\nItems:\n${lines.join('\n')}\n\nTotal: ${formatUgx(order.totalUgx)}\nPayment Status: ${order.paymentStatus}`;
}

export function orderStatusLabel(status: string): string {
  const map: Record<string, string> = {
    awaiting_payment: 'Awaiting Payment',
    pending: 'Pending',
    confirmed: 'Confirmed / Paid',
    processing: 'Processing',
    ready_for_shipping: 'Ready for Shipping',
    shipped: 'Shipped',
    out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    refund_requested: 'Refund Requested',
    refunded: 'Refunded',
    suspended: 'Suspended',
    disputed: 'Disputed',
  };
  return map[status] || status;
}

export function orderStatusBadgeClass(status: string): string {
  if (status === 'delivered' || status === 'confirmed') {
    return 'bg-green-50 text-green-800 border-green-200';
  }
  if (status === 'shipped' || status === 'out_for_delivery' || status === 'ready_for_shipping') {
    return 'bg-orange-50 text-orange-800 border-orange-200';
  }
  if (status === 'cancelled' || status === 'suspended' || status === 'refunded') {
    return 'bg-neutral-100 text-neutral-800 border-neutral-300';
  }
  if (status === 'refund_requested' || status === 'disputed') {
    return 'bg-rose-50 text-rose-800 border-rose-200';
  }
  return 'bg-amber-50 text-amber-900 border-amber-200';
}

export function paymentStatusLabel(status: string): string {
  const map: Record<string, string> = {
    PENDING: 'Pending Verification',
    SUCCEEDED: 'Paid & Verified',
    FAILED: 'Failed',
  };
  return map[status] || status;
}
