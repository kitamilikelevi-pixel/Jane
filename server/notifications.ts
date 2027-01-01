import nodemailer from 'nodemailer';
import type { OrderRecord, OutboundNotificationLog } from '../shared/types.ts';
import { getDb, makeId, saveDb } from './db.ts';

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatUgx(amount: number): string {
  return `UGX ${Math.round(Number(amount) || 0).toLocaleString('en-UG')}`;
}

function toE164Ug(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('256')) return `+${digits}`;
  if (digits.startsWith('0')) return `+256${digits.slice(1)}`;
  if (digits.length === 9) return `+256${digits}`;
  return phone.startsWith('+') ? phone : `+${digits}`;
}

export function getNotificationProviderStatus(): {
  emailConfigured: boolean;
  emailProvider: 'resend' | 'smtp' | 'none';
  smsConfigured: boolean;
  smsProvider: 'africastalking' | 'egosms' | 'twilio' | 'none';
} {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim(),
  );
  const hasAt = Boolean(
    process.env.AT_API_KEY?.trim() && process.env.AT_USERNAME?.trim(),
  );
  const hasEgo = Boolean(
    process.env.EGOSMS_USERNAME?.trim() && process.env.EGOSMS_PASSWORD?.trim(),
  );
  const hasTwilio = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM_NUMBER?.trim(),
  );

  return {
    emailConfigured: hasResend || hasSmtp,
    emailProvider: hasResend ? 'resend' : hasSmtp ? 'smtp' : 'none',
    smsConfigured: hasAt || hasEgo || hasTwilio,
    smsProvider: hasAt ? 'africastalking' : hasEgo ? 'egosms' : hasTwilio ? 'twilio' : 'none',
  };
}

function buildOrderEmailHtml(order: OrderRecord, eventTitle: string, eventBody: string): string {
  const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
  const trackUrl = appUrl
    ? `${appUrl}/track?orderNumber=${encodeURIComponent(order.orderNumber)}`
    : '';
  const rows = order.items
    .map(
      (i) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;">
          <strong style="color:#0f172a;">${escapeHtml(i.name)}</strong><br/>
          <span style="font-size:11px;color:#64748b;">Seller: ${escapeHtml(i.sellerName)}</span>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:center;">${i.quantity}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${escapeHtml(formatUgx(i.lineTotalUgx))}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#f5f8fd;font-family:system-ui,-apple-system,sans-serif;color:#0f172a;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #dbeafe;">
    <div style="background:linear-gradient(90deg,#1d4ed8,#ea580c);padding:20px 24px;color:#ffffff;">
      <p style="margin:0;font-size:18px;font-weight:800;">Kisakye Digital Marketplace</p>
      <p style="margin:4px 0 0;font-size:12px;opacity:0.9;">Move with the Generation. · Uganda</p>
    </div>
    <div style="padding:24px;">
      <h2 style="margin:0 0 8px;font-size:18px;color:#1d4ed8;">${escapeHtml(eventTitle)}</h2>
      <p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#334155;">${escapeHtml(eventBody)}</p>

      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:12px;margin-bottom:16px;">
        <strong>Order Number:</strong> <span style="font-family:monospace;color:#1d4ed8;">${escapeHtml(order.orderNumber)}</span><br/>
        <strong>Delivery To:</strong> ${escapeHtml(order.deliveryAddress)}, ${escapeHtml(order.deliveryCity)}<br/>
        <strong>Payment Status:</strong> ${escapeHtml(order.paymentStatus)}
        ${order.trackingNumber ? `<br/><strong>Tracking #:</strong> <span style="font-family:monospace;">${escapeHtml(order.trackingNumber)}</span>` : ''}
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#1d4ed8;color:#fff;">
            <th style="text-align:left;padding:8px;">Product</th>
            <th style="text-align:center;padding:8px;">Qty</th>
            <th style="text-align:right;padding:8px;">Amount</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div style="margin-top:14px;text-align:right;font-size:13px;">
        <p style="margin:3px 0;color:#475569;">Delivery: ${escapeHtml(formatUgx(order.deliveryFeeUgx))}</p>
        <p style="margin:6px 0 0;font-size:16px;font-weight:800;color:#ea580c;">Total: ${escapeHtml(formatUgx(order.totalUgx))}</p>
      </div>

      ${trackUrl ? `<p style="margin-top:20px;text-align:center;"><a href="${escapeHtml(trackUrl)}" style="display:inline-block;background:#ea580c;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:10px 20px;border-radius:8px;">Track My Order</a></p>` : ''}
    </div>
    <div style="padding:14px 24px;background:#eff6ff;font-size:11px;color:#475569;text-align:center;">
      Questions? Reply to this email or contact Kisakye support at ${escapeHtml(process.env.SUPPORT_PHONE || '+256 700 000 000')}.
    </div>
  </div>
</body>
</html>`;
}

async function sendEmailRaw(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ status: 'sent' | 'not_configured' | 'failed'; provider: string; error?: string }> {
  const from =
    process.env.EMAIL_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    'orders@kisakyedigital.ug';

  // Option 1: Resend HTTPS API
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          text: params.text,
          html: params.html,
        }),
      });
      if (!resp.ok) {
        const body = await resp.text();
        return { status: 'failed', provider: 'resend', error: `Resend HTTP ${resp.status}: ${body.slice(0, 140)}` };
      }
      return { status: 'sent', provider: 'resend' };
    } catch (err) {
      return {
        status: 'failed',
        provider: 'resend',
        error: err instanceof Error ? err.message : 'Resend request failed',
      };
    }
  }

  // Option 2: Standard SMTP (Gmail App Password, cPanel, Zoho, Mailgun, etc.)
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (host && user && pass) {
    try {
      const port = Number(process.env.SMTP_PORT) || 587;
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465 || process.env.SMTP_SECURE === 'true',
        auth: { user, pass },
      });
      await transporter.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      return { status: 'sent', provider: 'smtp' };
    } catch (err) {
      return {
        status: 'failed',
        provider: 'smtp',
        error: err instanceof Error ? err.message : 'SMTP delivery failed',
      };
    }
  }

  return {
    status: 'not_configured',
    provider: 'none',
    error: 'Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS in server secrets to deliver live emails.',
  };
}

async function sendSmsRaw(params: {
  toPhone: string;
  message: string;
}): Promise<{ status: 'sent' | 'not_configured' | 'failed'; provider: string; error?: string }> {
  const e164 = toE164Ug(params.toPhone);
  const digitsNoPlus = e164.replace(/\D/g, '');

  // Option 1: Africa's Talking (widely used in Uganda for MTN & Airtel)
  const atKey = process.env.AT_API_KEY?.trim();
  const atUser = process.env.AT_USERNAME?.trim();
  if (atKey && atUser) {
    try {
      const form = new URLSearchParams({
        username: atUser,
        to: e164,
        message: params.message,
      });
      if (process.env.AT_SENDER_ID?.trim()) {
        form.set('from', process.env.AT_SENDER_ID.trim());
      }
      const endpoint =
        atUser === 'sandbox'
          ? 'https://api.sandbox.africastalking.com/version1/messaging'
          : 'https://api.africastalking.com/version1/messaging';
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apiKey: atKey,
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      if (!resp.ok) {
        const body = await resp.text();
        return {
          status: 'failed',
          provider: 'africastalking',
          error: `Africa's Talking HTTP ${resp.status}: ${body.slice(0, 140)}`,
        };
      }
      return { status: 'sent', provider: 'africastalking' };
    } catch (err) {
      return {
        status: 'failed',
        provider: 'africastalking',
        error: err instanceof Error ? err.message : 'SMS request failed',
      };
    }
  }

  // Option 2: EgoSMS (Uganda)
  const egoUser = process.env.EGOSMS_USERNAME?.trim();
  const egoPass = process.env.EGOSMS_PASSWORD?.trim();
  if (egoUser && egoPass) {
    try {
      const sender = process.env.EGOSMS_SENDER_ID?.trim() || 'Kisakye';
      const url = new URL('https://www.egosms.co/api/v1/plain/');
      url.searchParams.set('number', digitsNoPlus);
      url.searchParams.set('message', params.message);
      url.searchParams.set('username', egoUser);
      url.searchParams.set('password', egoPass);
      url.searchParams.set('sender', sender);
      const resp = await fetch(url.toString(), { method: 'GET' });
      const text = await resp.text();
      if (!resp.ok || /error|invalid|insufficient/i.test(text)) {
        return { status: 'failed', provider: 'egosms', error: text.slice(0, 140) };
      }
      return { status: 'sent', provider: 'egosms' };
    } catch (err) {
      return {
        status: 'failed',
        provider: 'egosms',
        error: err instanceof Error ? err.message : 'EgoSMS request failed',
      };
    }
  }

  // Option 3: Twilio
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();
  if (sid && token && from) {
    try {
      const form = new URLSearchParams({
        To: e164,
        From: from,
        Body: params.message,
      });
      const auth = Buffer.from(`${sid}:${token}`).toString('base64');
      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        },
      );
      if (!resp.ok) {
        const body = await resp.text();
        return { status: 'failed', provider: 'twilio', error: `Twilio HTTP ${resp.status}: ${body.slice(0, 140)}` };
      }
      return { status: 'sent', provider: 'twilio' };
    } catch (err) {
      return {
        status: 'failed',
        provider: 'twilio',
        error: err instanceof Error ? err.message : 'Twilio request failed',
      };
    }
  }

  return {
    status: 'not_configured',
    provider: 'none',
    error: 'Set AT_API_KEY/AT_USERNAME, EGOSMS_USERNAME/EGOSMS_PASSWORD, or TWILIO_* in server secrets to send live SMS.',
  };
}

export async function dispatchOrderBuyerNotifications(params: {
  order: OrderRecord;
  event: 'order_placed' | 'payment_confirmed' | 'status_updated';
  statusNote?: string;
}): Promise<{
  email: { status: 'sent' | 'not_configured' | 'failed' | 'skipped'; provider: string; error?: string };
  sms: { status: 'sent' | 'not_configured' | 'failed' | 'skipped'; provider: string; error?: string };
}> {
  const { order, event, statusNote } = params;
  const now = new Date().toISOString();

  let subject = `Kisakye Order Confirmation — ${order.orderNumber}`;
  let title = `Thank you, ${order.customerName}! Your order is received.`;
  let body = `We have received your order ${order.orderNumber} totaling ${formatUgx(order.totalUgx)}. Delivery to ${order.deliveryAddress}, ${order.deliveryCity}.`;
  let smsText = `Kisakye Marketplace: Order ${order.orderNumber} received! Total ${formatUgx(order.totalUgx)}. We will update you on delivery to ${order.deliveryCity}.`;

  if (event === 'payment_confirmed') {
    subject = `Payment Verified — Kisakye Order ${order.orderNumber}`;
    title = `Payment verified for ${order.orderNumber}`;
    body = `Your Mobile Money payment of ${formatUgx(order.totalUgx)} has been confirmed. The seller is now preparing your order for delivery.`;
    smsText = `Kisakye Marketplace: Payment of ${formatUgx(order.totalUgx)} confirmed for order ${order.orderNumber}. Seller is preparing dispatch.`;
  } else if (event === 'status_updated') {
    subject = `Order Update (${order.orderNumber}) — ${statusNote || order.status}`;
    title = `Update on Order ${order.orderNumber}`;
    body = `${statusNote || `Your order status is now ${order.status}.`}${order.trackingNumber ? ` Tracking number: ${order.trackingNumber}.` : ''}`;
    smsText = `Kisakye Marketplace: Order ${order.orderNumber} — ${statusNote || order.status}.${order.trackingNumber ? ` Tracking: ${order.trackingNumber}.` : ''}`;
  }

  const emailResult = order.customerEmail
    ? await sendEmailRaw({
        to: order.customerEmail,
        subject,
        text: `${title}\n\n${body}\n\nOrder Total: ${formatUgx(order.totalUgx)}`,
        html: buildOrderEmailHtml(order, title, body),
      })
    : { status: 'skipped' as const, provider: 'none', error: 'Buyer did not provide an email address.' };

  const smsResult = order.customerPhone
    ? await sendSmsRaw({
        toPhone: order.customerPhone,
        message: smsText,
      })
    : { status: 'skipped' as const, provider: 'none', error: 'Buyer did not provide a phone number.' };

  // Record delivery log in DB
  try {
    const db = getDb();
    if (!Array.isArray(db.outboundNotifications)) db.outboundNotifications = [];
    const logs: OutboundNotificationLog[] = [
      {
        id: makeId('out'),
        orderId: order.id,
        orderNumber: order.orderNumber,
        channel: 'email',
        recipient: order.customerEmail || '—',
        event,
        provider: emailResult.provider,
        status: emailResult.status,
        messagePreview: subject,
        error: emailResult.error || null,
        createdAt: now,
      },
      {
        id: makeId('out'),
        orderId: order.id,
        orderNumber: order.orderNumber,
        channel: 'sms',
        recipient: order.customerPhone || '—',
        event,
        provider: smsResult.provider,
        status: smsResult.status,
        messagePreview: smsText,
        error: smsResult.error || null,
        createdAt: now,
      },
    ];
    db.outboundNotifications.unshift(...logs);
    if (db.outboundNotifications.length > 300) {
      db.outboundNotifications = db.outboundNotifications.slice(0, 300);
    }
    saveDb(db);
  } catch {
    // Non-fatal logging failure
  }

  return { email: emailResult, sms: smsResult };
}
