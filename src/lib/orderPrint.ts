import type { OrderRecord } from '../../shared/types.ts';
import { formatDateTime, formatUgx, orderStatusLabel, paymentStatusLabel } from './format.ts';

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildOrderDocumentHtml(order: OrderRecord, heading: string): string {
  const rows = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e5e5;">
          <strong>${escapeHtml(item.name)}</strong><br/>
          <span style="font-size:11px;color:#525252;">Seller: ${escapeHtml(item.sellerName)}${item.isWholesale ? ' · Wholesale' : ''}</span>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e5e5;text-align:center;">${item.quantity}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e5e5;text-align:right;font-family:monospace;">${escapeHtml(formatUgx(item.unitPriceUgx))}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e5e5;text-align:right;font-family:monospace;font-weight:700;">${escapeHtml(formatUgx(item.lineTotalUgx))}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(heading)} — ${escapeHtml(order.orderNumber)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0a0a0a; background: #fff; margin: 0; padding: 32px; }
    .wrap { max-width: 780px; margin: 0 auto; border: 1px solid #e5e5e5; border-top: 6px solid #ea580c; border-radius: 12px; padding: 28px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e5e5e5; padding-bottom: 16px; }
    .brand { font-size: 20px; font-weight: 800; color: #0a0a0a; margin: 0; }
    .brand span { color: #ea580c; }
    .tag { display: inline-block; margin-top: 6px; padding: 3px 8px; border-radius: 4px; background: #f0fdf4; color: #166534; font-size: 11px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; margin-top: 18px; font-size: 13px; }
    th { background: #1d4ed8; color: #fff; text-align: left; padding: 9px 8px; font-size: 11px; text-transform: uppercase; }
    .totals { margin-top: 16px; margin-left: auto; width: 290px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 5px 0; }
    .grand { border-top: 2px solid #1d4ed8; margin-top: 6px; padding-top: 8px; font-size: 16px; font-weight: 800; color: #ea580c; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; font-size: 12px; }
    .box { background: #fafafa; border: 1px solid #e5e5e5; border-radius: 8px; padding: 12px; }
    .footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid #e5e5e5; font-size: 11px; color: #525252; text-align: center; }
    @media print { body { padding: 0; } .no-print { display: none; } .wrap { border-radius: 0; border-left: none; border-right: none; border-bottom: none; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <div>
        <p class="brand">Kisakye <span>Digital Marketplace</span></p>
        <p style="margin:4px 0 0;font-size:12px;color:#525252;">Move with the Generation. · Uganda</p>
        <span class="tag">${escapeHtml(heading)}</span>
      </div>
      <div style="text-align:right;font-size:12px;">
        <p style="margin:0;font-family:monospace;font-size:15px;font-weight:800;">${escapeHtml(order.orderNumber)}</p>
        <p style="margin:4px 0 0;color:#525252;">Date: ${escapeHtml(formatDateTime(order.createdAt))}</p>
        <p style="margin:4px 0 0;font-weight:700;color:#15803d;">Payment: ${escapeHtml(paymentStatusLabel(order.paymentStatus))}</p>
        <p style="margin:4px 0 0;">Status: <strong>${escapeHtml(orderStatusLabel(order.status))}</strong></p>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <p style="margin:0 0 4px;font-weight:700;">Customer & Delivery</p>
        <p style="margin:2px 0;">${escapeHtml(order.customerName)}</p>
        <p style="margin:2px 0;">${escapeHtml(order.customerPhone)}</p>
        <p style="margin:2px 0;">${escapeHtml(order.customerEmail)}</p>
        <p style="margin:2px 0;">${escapeHtml(order.deliveryAddress)}, ${escapeHtml(order.deliveryCity)}</p>
      </div>
      <div class="box">
        <p style="margin:0 0 4px;font-weight:700;">Fulfillment & Payment Ref</p>
        <p style="margin:2px 0;">Order Type: <strong>${escapeHtml((order.orderType || 'retail').toUpperCase())}</strong></p>
        <p style="margin:2px 0;">Courier: ${escapeHtml(order.courierName || order.deliveryAssignedTo || 'Kisakye Express')}</p>
        <p style="margin:2px 0;">Tracking #: ${escapeHtml(order.trackingNumber || 'Pending assignment')}</p>
        <p style="margin:2px 0;font-family:monospace;">Ref: ${escapeHtml(order.externalReference || order.receiptNumber || '—')}</p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th style="text-align:center;">Qty</th>
          <th style="text-align:right;">Unit Price</th>
          <th style="text-align:right;">Line Total</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>

    <div class="totals">
      <div><span>Subtotal</span><span style="font-family:monospace;">${escapeHtml(formatUgx(order.subtotalUgx))}</span></div>
      ${order.discountUgx ? `<div><span>Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}</span><span style="font-family:monospace;color:#15803d;">-${escapeHtml(formatUgx(order.discountUgx))}</span></div>` : ''}
      <div><span>Delivery Fee</span><span style="font-family:monospace;">${escapeHtml(formatUgx(order.deliveryFeeUgx))}</span></div>
      <div class="grand"><span>Total</span><span style="font-family:monospace;">${escapeHtml(formatUgx(order.totalUgx))}</span></div>
    </div>

    <div class="no-print" style="margin-top:20px;text-align:right;">
      <button onclick="window.print()" style="background:#ea580c;color:#fff;border:none;border-radius:8px;padding:10px 18px;font-weight:700;cursor:pointer;">Print Now</button>
    </div>

    <div class="footer">
      Thank you for trading with Kisakye Digital Marketplace · UGX · MTN & Airtel Mobile Money via Ssentezo.
    </div>
  </div>
</body>
</html>`;
}

export function downloadOrderReceipt(order: OrderRecord): void {
  const html = buildOrderDocumentHtml(order, 'Official Payment Receipt');
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kisakye-receipt-${order.orderNumber}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function printOrderInvoice(order: OrderRecord): void {
  const html = buildOrderDocumentHtml(order, 'Order Invoice');
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    downloadOrderReceipt(order);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 1000);
    }
  }, 200);
}
