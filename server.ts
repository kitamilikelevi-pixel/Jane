import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import {
  addAuditLog,
  addNotification,
  buildDefaultWholesaleTiers,
  exportSanitizedBackup,
  getDb,
  getEffectiveUnitPrice,
  makeId,
  saveDb,
  slugify,
  type StoredUser,
} from './server/db.ts';
import {
  attachOptionalAuth,
  createRateLimiter,
  hashPassword,
  hashPin,
  isAdminEnvConfigured,
  needsAdminSetup,
  requireAuth,
  requireRole,
  safeCompareStrings,
  sanitizeUser,
  signToken,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import { marketplaceRouter } from './server/marketplaceRoutes.ts';
import {
  checkSsentezoStatus,
  detectUgandaNetwork,
  fetchSsentezoTransactionHistory,
  getServerOutboundIp,
  getSsentezoBalance,
  getSsentezoConfig,
  initiateSsentezoDeposit,
  initiateSsentezoWithdraw,
  normalizeUgMsisdn,
  verifySsentezoMsisdn,
  verifySsentezoWebhookSignature,
} from './server/ssentezo.ts';
import {
  dispatchOrderBuyerNotifications,
  getNotificationProviderStatus,
} from './server/notifications.ts';
import type {
  OrderItem,
  OrderRecord,
  OrderStatus,
  PaymentTransaction,
  Product,
  PublicSeller,
  SalesSummary,
} from './shared/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic security headers (compatible with AI Studio preview iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Helper: automatically transition active subscriptions past expiresAt -> expired
function refreshExpiredSubscriptions(): void {
  const db = getDb();
  const nowMs = Date.now();
  let changed = false;
  for (const user of db.users) {
    if (
      user.subscription &&
      user.subscription.status === 'active' &&
      user.subscription.expiresAt &&
      new Date(user.subscription.expiresAt).getTime() <= nowMs
    ) {
      user.subscription.status = 'expired';
      changed = true;
    }
  }
  if (changed) {
    saveDb(db);
  }
}

// Helper: apply verified SUCCEEDED payment to its linked Order or Subscription atomically
function applyVerifiedPaymentOutcome(
  tx: PaymentTransaction,
  gatewayData: {
    ssentezoWalletReference: string | null;
    financialTransactionId: string | null;
    message: string;
    raw?: Record<string, unknown>;
  },
): { order?: OrderRecord; user?: StoredUser } {
  const db = getDb();
  const now = new Date().toISOString();

  tx.status = 'SUCCEEDED';
  tx.ssentezoWalletReference = gatewayData.ssentezoWalletReference || tx.ssentezoWalletReference;
  tx.financialTransactionId = gatewayData.financialTransactionId || tx.financialTransactionId;
  tx.gatewayMessage = gatewayData.message;
  tx.rawStatusPayload = gatewayData.raw || tx.rawStatusPayload || null;
  tx.verifiedAt = now;
  tx.updatedAt = now;

  if (tx.purpose === 'order') {
    const order = db.orders.find((o) => o.id === tx.targetId);
    if (order && order.paymentStatus !== 'SUCCEEDED') {
      order.paymentStatus = 'SUCCEEDED';
      order.ssentezoWalletReference = tx.ssentezoWalletReference;
      order.financialTransactionId = tx.financialTransactionId;
      order.status = 'confirmed';
      order.updatedAt = now;
      order.statusHistory.push({
        status: 'confirmed',
        label: `Payment verified via Ssentezo (${tx.network} Mobile Money)`,
        at: now,
      });

      // Decrement product stock safely (once only)
      if (!order.stockDeducted) {
        for (const item of order.items) {
          const prod = db.products.find((p) => p.id === item.productId);
          if (prod) {
            prod.stock = Math.max(0, prod.stock - item.quantity);
            prod.updatedAt = now;
          }
        }
        order.stockDeducted = true;
      }

      // Notify customer & every unique seller on this order
      if (order.userId) {
        addNotification(db, {
          userId: order.userId,
          title: `Payment confirmed for ${order.orderNumber}`,
          body: `Your ${tx.network} Mobile Money payment of UGX ${order.totalUgx.toLocaleString('en-UG')} was verified. The seller is preparing your order.`,
          type: 'order',
          linkPath: '/orders',
        });
      }
      const sellerIds = Array.from(new Set(order.items.map((i) => i.sellerId)));
      for (const sellerId of sellerIds) {
        addNotification(db, {
          userId: sellerId,
          title: `Order paid: ${order.orderNumber}`,
          body: `${order.customerName} completed payment (${tx.network}). Please accept and prepare for dispatch.`,
          type: 'order',
          linkPath: '/seller',
        });
      }
      saveDb(db);
      void dispatchOrderBuyerNotifications({
        order,
        event: 'payment_confirmed',
      }).catch(() => {});
      return { order };
    }
    saveDb(db);
    return { order };
  }

  if (tx.purpose === 'subscription') {
    const user = db.users.find((u) => u.id === tx.userId);
    const plan = db.subscriptionPlans.find((p) => p.id === tx.targetId);
    if (user && plan) {
      const currentExpiryMs =
        user.subscription.status === 'active' && user.subscription.expiresAt
          ? new Date(user.subscription.expiresAt).getTime()
          : 0;
      const baseMs = currentExpiryMs > Date.now() ? currentExpiryMs : Date.now();
      const newExpiry = new Date(baseMs + plan.durationDays * 86400 * 1000).toISOString();

      user.subscription = {
        planId: plan.id,
        planName: plan.name,
        targetRole: plan.targetRole,
        status: 'active',
        startedAt: user.subscription.startedAt && currentExpiryMs > Date.now()
          ? user.subscription.startedAt
          : now,
        expiresAt: newExpiry,
        lastPaymentRef: tx.externalReference,
      };
      // Automatically unlock seller account once Ssentezo verifies a seller subscription fee
      if (plan.targetRole === 'seller' && user.role !== 'admin') {
        user.role = 'seller';
        user.sellerStatus = 'approved';
      }
      saveDb(db);
      return { user };
    }
  }

  saveDb(db);
  return {};
}

// Helper: verify a stored payment transaction against live Ssentezo get_status API
async function verifyAndReconcileTransaction(
  externalReference: string,
): Promise<{
  ok: boolean;
  httpStatus: number;
  transaction: PaymentTransaction | null;
  order?: OrderRecord;
  message: string;
  configured: boolean;
}> {
  const db = getDb();
  const tx = db.payments.find((p) => p.externalReference === externalReference);
  if (!tx) {
    return {
      ok: false,
      httpStatus: 404,
      transaction: null,
      message: 'Payment transaction reference not found.',
      configured: getSsentezoConfig().configured,
    };
  }

  // Already verified as SUCCEEDED (idempotent return)
  if (tx.status === 'SUCCEEDED') {
    const order =
      tx.purpose === 'order' ? db.orders.find((o) => o.id === tx.targetId) : undefined;
    return {
      ok: true,
      httpStatus: 200,
      transaction: tx,
      order,
      message: 'Payment has already been verified and confirmed.',
      configured: getSsentezoConfig().configured,
    };
  }

  const statusRes = await checkSsentezoStatus(externalReference);
  if (!statusRes.configured) {
    return {
      ok: false,
      httpStatus: 503,
      transaction: tx,
      message: statusRes.message,
      configured: false,
    };
  }

  if (!statusRes.ok) {
    return {
      ok: false,
      httpStatus: statusRes.httpStatus,
      transaction: tx,
      message: statusRes.message,
      configured: true,
    };
  }

  if (statusRes.transactionStatus === 'SUCCEEDED') {
    // Strictly validate currency, external reference, and amount per Ssentezo spec
    if (statusRes.currency && statusRes.currency.toUpperCase() !== 'UGX') {
      return {
        ok: false,
        httpStatus: 409,
        transaction: tx,
        message: 'Currency mismatch returned by Ssentezo. Confirmation halted.',
        configured: true,
      };
    }
    if (statusRes.externalId && statusRes.externalId !== tx.externalReference) {
      return {
        ok: false,
        httpStatus: 409,
        transaction: tx,
        message: 'Transaction reference mismatch returned by Ssentezo. Confirmation halted.',
        configured: true,
      };
    }
    if (
      statusRes.amount !== null &&
      Math.round(statusRes.amount) !== Math.round(tx.amountUgx)
    ) {
      return {
        ok: false,
        httpStatus: 409,
        transaction: tx,
        message: `Amount mismatch (expected UGX ${tx.amountUgx}, gateway reported UGX ${statusRes.amount}). Confirmation halted.`,
        configured: true,
      };
    }

    const { order } = applyVerifiedPaymentOutcome(tx, {
      ssentezoWalletReference: statusRes.ssentezoWalletReference,
      financialTransactionId: statusRes.financialTransactionId,
      message: statusRes.message,
      raw: statusRes.raw,
    });
    return {
      ok: true,
      httpStatus: 200,
      transaction: tx,
      order,
      message: 'Payment verified successfully. Order or subscription is now confirmed.',
      configured: true,
    };
  }

  if (statusRes.transactionStatus === 'FAILED') {
    const now = new Date().toISOString();
    tx.status = 'FAILED';
    tx.gatewayMessage = statusRes.message;
    tx.rawStatusPayload = statusRes.raw || null;
    tx.updatedAt = now;
    if (tx.purpose === 'order') {
      const order = db.orders.find((o) => o.id === tx.targetId);
      if (order && order.paymentStatus !== 'SUCCEEDED') {
        order.paymentStatus = 'FAILED';
        order.updatedAt = now;
      }
    }
    saveDb(db);
    return {
      ok: true,
      httpStatus: 200,
      transaction: tx,
      message: 'Payment failed on the mobile money network. You can retry checkout.',
      configured: true,
    };
  }

  // Still PENDING
  tx.gatewayMessage = statusRes.message;
  tx.updatedAt = new Date().toISOString();
  saveDb(db);
  return {
    ok: true,
    httpStatus: 200,
    transaction: tx,
    message: statusRes.message,
    configured: true,
  };
}

// IMPORTANT: Mount raw body webhook handler BEFORE express.json() so HMAC verifies exact bytes
app.post(
  '/api/webhooks/ssentezo',
  express.raw({ type: '*/*', limit: '1mb' }),
  async (req: Request, res: Response) => {
    try {
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

      const eventId = String(req.header('Ssentezo-Event-Id') || '');
      const timestamp = String(req.header('Ssentezo-Timestamp') || '');
      const signature = String(req.header('Ssentezo-Signature') || '');

      const sigCheck = verifySsentezoWebhookSignature({
        rawBody,
        eventId,
        timestamp,
        signature,
      });

      if (!sigCheck.valid) {
        res.status(401).json({ error: sigCheck.reason || 'Invalid webhook signature.' });
        return;
      }

      const db = getDb();
      if (db.processedWebhookEvents.includes(eventId)) {
        res.status(200).json({ ok: true, duplicate: true });
        return;
      }

      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
      } catch {
        res.status(400).json({ error: 'Invalid JSON payload.' });
        return;
      }

      const data =
        payload.data && typeof payload.data === 'object'
          ? (payload.data as Record<string, unknown>)
          : payload;
      const externalReference = String(
        data.externalReference || data.externalId || '',
      ).trim();

      if (!externalReference) {
        res.status(400).json({ error: 'Missing externalReference in webhook notification.' });
        return;
      }

      // Per official Ssentezo Signal Rule: never confirm from webhook payload alone.
      // Independently call POST /api/get_status/{externalReference} to verify.
      const reconciliation = await verifyAndReconcileTransaction(externalReference);

      db.processedWebhookEvents.push(eventId);
      if (db.processedWebhookEvents.length > 500) {
        db.processedWebhookEvents = db.processedWebhookEvents.slice(-500);
      }
      saveDb(db);

      res.status(200).json({
        ok: true,
        status: reconciliation.transaction?.status || 'UNKNOWN',
      });
    } catch (err) {
      console.error('Webhook processing error:', err);
      res.status(500).json({ error: 'Failed to process webhook.' });
    }
  },
);

// Standard JSON parsing for all other routes
app.use(express.json({ limit: '8mb' }));

// Safe static serving for user-uploaded product images (strict path confinement)
app.get('/uploads/:filename', (req: Request, res: Response) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!/^[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp)$/i.test(filename)) {
    res.status(400).json({ error: 'Invalid filename.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Image not found.' });
    return;
  }
  res.sendFile(resolved);
});

// ==================== PUBLIC HELPERS ====================
function buildPublicSellers(): PublicSeller[] {
  const db = getDb();
  return db.users
    .filter((u) => (u.role === 'seller' || u.role === 'admin') && u.sellerStatus === 'approved' && !u.suspended)
    .map((u) => {
      const sellerProducts = db.products.filter((p) => p.sellerId === u.id && p.approvalStatus !== 'rejected');
      const sellerReviews = db.reviews.filter((r) => r.sellerId === u.id);
      const followersCount = db.users.filter((usr) => usr.followedSellers?.includes(u.id)).length;
      const avgRating =
        sellerReviews.length > 0
          ? Number(
              (
                sellerReviews.reduce((acc, r) => acc + r.rating, 0) / sellerReviews.length
              ).toFixed(1),
            )
          : 4.8;
      return {
        id: u.id,
        name: u.name,
        shopName: u.shopName || u.name,
        shopDescription:
          u.shopDescription || 'Verified merchant on Kisakye Digital Marketplace.',
        shopLogo: u.shopLogo,
        shopBanner: u.shopBanner,
        city: u.city || 'Kampala',
        country: u.country || 'Uganda',
        sellingMode: u.sellingMode || 'both',
        verified: Boolean(u.verifiedBadge || u.role === 'admin'),
        productCount: sellerProducts.length,
        wholesaleCount: sellerProducts.filter((p) => p.sellingMode === 'wholesale' || p.sellingMode === 'both').length,
        retailCount: sellerProducts.filter((p) => p.sellingMode === 'retail' || p.sellingMode === 'both').length,
        followersCount,
        joinedAt: u.createdAt,
        rating: avgRating,
      };
    });
}

function buildSalesSummary(sellerId?: string): SalesSummary {
  const db = getDb();
  const now = Date.now();
  const dayMs = 86400 * 1000;
  let dailyUgx = 0;
  let weeklyUgx = 0;
  let monthlyUgx = 0;
  let totalRevenueUgx = 0;
  let confirmedOrders = 0;
  let pendingOrders = 0;
  let cancelledOrders = 0;
  let totalOrders = 0;

  for (const order of db.orders) {
    const items = sellerId
      ? order.items.filter((i) => i.sellerId === sellerId)
      : order.items;
    if (sellerId && items.length === 0) continue;

    totalOrders += 1;
    const orderTotal = sellerId
      ? items.reduce((sum, i) => sum + i.lineTotalUgx, 0)
      : order.totalUgx;

    const isPaid = order.paymentStatus === 'SUCCEEDED';
    if (order.status === 'cancelled') {
      cancelledOrders += 1;
    } else if (isPaid) {
      confirmedOrders += 1;
      totalRevenueUgx += orderTotal;
      const age = now - new Date(order.createdAt).getTime();
      if (age <= dayMs) dailyUgx += orderTotal;
      if (age <= 7 * dayMs) weeklyUgx += orderTotal;
      if (age <= 30 * dayMs) monthlyUgx += orderTotal;
    } else {
      pendingOrders += 1;
    }
  }

  const subscriptionRevenueUgx = db.payments
    .filter((p) => p.purpose === 'subscription' && p.status === 'SUCCEEDED')
    .reduce((sum, p) => sum + p.amountUgx, 0);
  const commissionPct = Math.max(0, Math.min(50, Number(db.settings.commissionPercent || 5)));

  return {
    dailyUgx,
    weeklyUgx,
    monthlyUgx,
    totalRevenueUgx,
    subscriptionRevenueUgx,
    totalCommissionUgx: Math.round((totalRevenueUgx * commissionPct) / 100),
    totalOrders,
    confirmedOrders,
    pendingOrders,
    cancelledOrders,
    totalProducts: sellerId
      ? db.products.filter((p) => p.sellerId === sellerId).length
      : db.products.length,
    wholesaleProducts: db.products.filter((p) => p.sellingMode === 'wholesale' || p.sellingMode === 'both').length,
    retailProducts: db.products.filter((p) => p.sellingMode === 'retail' || p.sellingMode === 'both').length,
    totalCustomers: db.users.filter((u) => u.role === 'customer').length,
    totalSellers: db.users.filter((u) => u.role === 'seller' && u.sellerStatus === 'approved').length,
    verifiedSellers: db.users.filter((u) => u.role === 'seller' && u.verifiedBadge).length,
    pendingSellers: db.users.filter((u) => u.sellerStatus === 'pending').length,
    suspendedUsers: db.users.filter((u) => u.suspended).length,
    activeSubscriptions: db.users.filter((u) => u.subscription?.status === 'active').length,
    totalRfqs: db.rfqs.length,
    openTickets: db.tickets.filter((t) => t.status !== 'resolved').length,
  };
}

// ==================== EXTENDED MARKETPLACE ROUTES ====================
app.use('/api', marketplaceRouter);

const loginLimiter = createRateLimiter(20, 10 * 60 * 1000);

// ==================== AUTH ROUTES ====================
app.get('/api/auth/status', (_req, res) => {
  res.json({
    needsAdminSetup: needsAdminSetup(),
    adminEnvConfigured: isAdminEnvConfigured(),
  });
});

app.post('/api/auth/claim-admin', (req: Request, res: Response) => {
  if (!needsAdminSetup()) {
    res.status(403).json({ error: 'Administrator account has already been configured.' });
    return;
  }
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8) {
    res.status(400).json({
      error: 'Provide your name, a valid email, and a password of at least 8 characters.',
    });
    return;
  }

  const db = getDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const { passwordSalt, passwordHash } = hashPassword(password);
  const now = new Date().toISOString();
  const adminUser: StoredUser = {
    id: makeId('usr'),
    name,
    email,
    phone: normalizeUgMsisdn(String(req.body?.phone || '')) || '',
    role: 'admin',
    address: 'Kampala Road',
    city: 'Kampala',
    createdAt: now,
    wishlist: [],
    sellerStatus: 'approved',
    shopName: 'Kisakye Official Store',
    shopDescription: 'Official marketplace administrator storefront.',
    subscription: {
      planId: null,
      planName: null,
      targetRole: null,
      status: 'active',
      startedAt: now,
      expiresAt: null,
      lastPaymentRef: null,
    },
    passwordSalt,
    passwordHash,
  };

  db.users.push(adminUser);
  db.adminClaimed = true;
  saveDb(db);

  res.status(201).json({ token: signToken(adminUser), user: sanitizeUser(adminUser) });
});

app.post('/api/auth/register', (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim();
  const username = String(req.body?.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 32);
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phoneRaw = String(req.body?.phone || '').trim();
  const password = String(req.body?.password || '');
  const pinRaw = String(req.body?.pin || '').trim();
  const country = String(req.body?.country || 'Uganda').trim().slice(0, 60);
  const accountType = ['individual', 'business', 'wholesale'].includes(String(req.body?.accountType))
    ? (String(req.body.accountType) as 'individual' | 'business' | 'wholesale')
    : 'individual';
  const sellingMode = ['retail', 'wholesale', 'both'].includes(String(req.body?.sellingMode))
    ? (String(req.body.sellingMode) as 'retail' | 'wholesale' | 'both')
    : 'both';
  const city = String(req.body?.city || 'Kampala').trim().slice(0, 60);
  const address = String(req.body?.address || '').trim().slice(0, 200);
  const applyAsSeller = Boolean(req.body?.applyAsSeller);
  const shopName = String(req.body?.shopName || '').trim().slice(0, 80);
  const shopDescription = String(req.body?.shopDescription || '').trim().slice(0, 500);

  if (name.length < 2 || name.length > 80) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (pinRaw && !/^\d{4,6}$/.test(pinRaw)) {
    res.status(400).json({ error: 'Security PIN must be 4 to 6 digits.' });
    return;
  }

  const normalizedPhone = phoneRaw ? normalizeUgMsisdn(phoneRaw) : null;
  if (phoneRaw && !normalizedPhone) {
    res.status(400).json({ error: 'Enter a valid Ugandan phone number (e.g. 0772123456).' });
    return;
  }

  if (applyAsSeller && shopName.length < 2) {
    res.status(400).json({ error: 'Please provide your shop name to apply as a seller.' });
    return;
  }

  const db = getDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  if (username && db.users.some((u) => u.username && u.username.toLowerCase() === username)) {
    res.status(409).json({ error: 'That username is already taken.' });
    return;
  }

  const { passwordSalt, passwordHash } = hashPassword(password);
  const pinData = pinRaw ? hashPin(pinRaw) : {};
  const now = new Date().toISOString();
  const newUser: StoredUser = {
    id: makeId('usr'),
    name,
    username: username || undefined,
    email,
    phone: normalizedPhone || '',
    role: 'customer',
    accountType,
    country,
    address,
    city,
    createdAt: now,
    wishlist: [],
    followedSellers: [],
    loyaltyPoints: 0,
    shopName: applyAsSeller ? shopName : undefined,
    shopDescription: applyAsSeller ? shopDescription : undefined,
    sellingMode: applyAsSeller ? sellingMode : undefined,
    sellerStatus: applyAsSeller ? 'pending' : 'none',
    subscription: {
      planId: null,
      planName: null,
      targetRole: null,
      status: 'none',
      startedAt: null,
      expiresAt: null,
      lastPaymentRef: null,
    },
    passwordSalt,
    passwordHash,
    ...pinData,
  };

  db.users.push(newUser);
  addAuditLog(db, { id: newUser.id, name: newUser.name }, 'USER_REGISTERED', newUser.email, `AccountType=${accountType}, seller=${applyAsSeller}.`);
  saveDb(db);

  res.status(201).json({
    token: signToken(newUser),
    user: sanitizeUser(newUser),
  });
});

app.post('/api/auth/login', loginLimiter, (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    res.status(400).json({ error: 'Email or username and password are required.' });
    return;
  }

  const db = getDb();
  const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
  const envAdminEmail = (process.env.ADMIN_EMAIL || 'admin@kisakyedigital.ug').trim().toLowerCase();

  // Configured ADMIN_PASSCODE overrides fallback claim hash
  if (envPasscode && email === envAdminEmail && safeCompareStrings(password, envPasscode)) {
    let admin = db.users.find((u) => u.email.toLowerCase() === envAdminEmail && u.role === 'admin');
    if (!admin) {
      const { passwordSalt, passwordHash } = hashPassword(crypto.randomBytes(32).toString('hex'));
      const now = new Date().toISOString();
      admin = {
        id: makeId('usr'),
        name: 'Marketplace Administrator',
        email: envAdminEmail,
        phone: '',
        role: 'admin',
        address: 'Kampala Road',
        city: 'Kampala',
        createdAt: now,
        wishlist: [],
        sellerStatus: 'approved',
        shopName: 'Kisakye Official Store',
        shopDescription: 'Official marketplace administrator storefront.',
        subscription: {
          planId: null,
          planName: null,
          targetRole: null,
          status: 'active',
          startedAt: now,
          expiresAt: null,
          lastPaymentRef: null,
        },
        passwordSalt,
        passwordHash,
      };
      db.users.push(admin);
      db.adminClaimed = true;
      saveDb(db);
    }
    res.json({ token: signToken(admin), user: sanitizeUser(admin) });
    return;
  }

  const user = db.users.find(
    (u) => u.email.toLowerCase() === email || (u.username && u.username.toLowerCase() === email),
  );
  if (!user) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }
  if (user.suspended) {
    res.status(403).json({ error: 'This account has been suspended. Please contact support.' });
    return;
  }
  if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
    res.status(423).json({
      error: 'Account temporarily locked after multiple failed attempts. Try again in 15 minutes or reset your password.',
    });
    return;
  }
  if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    if (user.failedLoginAttempts >= 5) {
      user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      addAuditLog(db, { id: user.id, name: user.name }, 'ACCOUNT_LOCKED', user.email, 'Locked after 5 failed login attempts.');
    }
    saveDb(db);
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  user.failedLoginAttempts = 0;
  user.lockedUntil = null;
  saveDb(db);
  refreshExpiredSubscriptions();
  res.json({ token: signToken(user), user: sanitizeUser(user) });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  refreshExpiredSubscriptions();
  res.json({ user: sanitizeUser(req.user!) });
});

app.put('/api/auth/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const name = String(req.body?.name ?? user.name).trim().slice(0, 80);
  const city = String(req.body?.city ?? user.city).trim().slice(0, 60);
  const address = String(req.body?.address ?? user.address).trim().slice(0, 200);
  const rawPhone = String(req.body?.phone ?? user.phone).trim();
  const normalizedPhone = rawPhone ? normalizeUgMsisdn(rawPhone) : '';
  if (rawPhone && !normalizedPhone) {
    res.status(400).json({ error: 'Please enter a valid Ugandan phone number.' });
    return;
  }
  user.name = name || user.name;
  user.city = city;
  user.address = address;
  user.phone = normalizedPhone || '';
  saveDb(db);
  res.json({ user: sanitizeUser(user) });
});

app.post('/api/auth/wishlist/:productId', requireAuth, (req: AuthedRequest, res: Response) => {
  const productId = String(req.params.productId || '');
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (!db.products.some((p) => p.id === productId)) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (user.wishlist.includes(productId)) {
    user.wishlist = user.wishlist.filter((id) => id !== productId);
  } else {
    user.wishlist.push(productId);
  }
  saveDb(db);
  res.json({ wishlist: user.wishlist, user: sanitizeUser(user) });
});

// ==================== PUBLIC MARKETPLACE ROUTES ====================
app.get('/api/bootstrap', (_req, res) => {
  refreshExpiredSubscriptions();
  const db = getDb();
  const sCfg = getSsentezoConfig();
  res.json({
    categories: db.categories,
    products: db.products,
    sellers: buildPublicSellers(),
    reviews: db.reviews.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 24),
    plans: db.subscriptionPlans.filter((p) => p.active),
    banners: db.banners.filter((b) => b.active),
    settings: {
      ...db.settings,
      ssentezoConfigured: sCfg.configured,
      ssentezoWebhookConfigured: sCfg.webhookConfigured,
    },
    needsAdminSetup: needsAdminSetup(),
  });
});

app.get('/api/products', (req, res) => {
  const db = getDb();
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();
  const sellerId = String(req.query.sellerId || '').trim();
  const filter = String(req.query.filter || '').trim();
  const minPrice = Number(req.query.minPrice || 0);
  const maxPrice = Number(req.query.maxPrice || 0);
  const inStockOnly = req.query.inStock === 'true';
  const sort = String(req.query.sort || 'featured');

  let list = db.products.slice();
  if (q) {
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.sellerName.toLowerCase().includes(q),
    );
  }
  if (category && category !== 'all') {
    list = list.filter((p) => p.categoryId === category);
  }
  if (sellerId) {
    list = list.filter((p) => p.sellerId === sellerId);
  }
  if (filter === 'featured') list = list.filter((p) => p.featured);
  if (filter === 'new') list = list.filter((p) => p.isNewArrival);
  if (filter === 'offers') list = list.filter((p) => p.isSpecialOffer);
  if (minPrice > 0) list = list.filter((p) => p.priceUgx >= minPrice);
  if (maxPrice > 0) list = list.filter((p) => p.priceUgx <= maxPrice);
  if (inStockOnly) list = list.filter((p) => p.stock > 0);

  if (sort === 'price_asc') list.sort((a, b) => a.priceUgx - b.priceUgx);
  else if (sort === 'price_desc') list.sort((a, b) => b.priceUgx - a.priceUgx);
  else if (sort === 'newest') list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  else if (sort === 'rating') list.sort((a, b) => b.ratingAvg - a.ratingAvg);
  else list.sort((a, b) => Number(b.featured) - Number(a.featured) || b.createdAt.localeCompare(a.createdAt));

  res.json({ products: list });
});

app.get('/api/products/:id', (req, res) => {
  const db = getDb();
  const product = db.products.find(
    (p) => p.id === req.params.id || p.slug === req.params.id,
  );
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const reviews = db.reviews
    .filter((r) => r.productId === product.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const related = db.products
    .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
    .slice(0, 4);
  res.json({ product, reviews, related });
});

app.post('/api/products/:id/reviews', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const product = db.products.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  const rating = Math.round(Number(req.body?.rating || 0));
  const comment = String(req.body?.comment || '').trim().slice(0, 600);
  if (rating < 1 || rating > 5 || comment.length < 4) {
    res.status(400).json({ error: 'Provide a rating (1–5) and a short review message.' });
    return;
  }
  const review = {
    id: makeId('rev'),
    productId: product.id,
    productName: product.name,
    sellerId: product.sellerId,
    userId: req.user!.id,
    userName: `${req.user!.name} · ${req.user!.city || 'Uganda'}`,
    rating,
    comment,
    createdAt: new Date().toISOString(),
  };
  db.reviews.unshift(review);
  const allForProd = db.reviews.filter((r) => r.productId === product.id);
  product.reviewCount = allForProd.length;
  product.ratingAvg = Number(
    (allForProd.reduce((sum, r) => sum + r.rating, 0) / allForProd.length).toFixed(1),
  );
  saveDb(db);
  res.status(201).json({ review, product });
});

app.post('/api/contact', (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 80);
  const email = String(req.body?.email || '').trim().slice(0, 120);
  const phone = String(req.body?.phone || '').trim().slice(0, 30);
  const subject = String(req.body?.subject || '').trim().slice(0, 120);
  const message = String(req.body?.message || '').trim().slice(0, 1500);
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 5) {
    res.status(400).json({ error: 'Please complete your name, email, and message.' });
    return;
  }
  const db = getDb();
  const entry = {
    id: makeId('msg'),
    name,
    email,
    phone,
    subject: subject || 'General Inquiry',
    message,
    status: 'new' as const,
    createdAt: new Date().toISOString(),
  };
  db.contactMessages.unshift(entry);
  saveDb(db);
  res.status(201).json({ message: 'Thank you! Your message has been received.', entry });
});

// ==================== IMAGE UPLOAD ROUTE (Confined & Validated) ====================
app.post('/api/uploads', requireAuth, (req: AuthedRequest, res: Response) => {
  const dataUrl = String(req.body?.dataUrl || '');
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are allowed.' });
    return;
  }
  const extRaw = match[1].toLowerCase();
  const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    res.status(400).json({ error: 'Image size must be under 5 MB.' });
    return;
  }
  const filename = `kdm_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}.${ext}`;
  const target = path.resolve(UPLOADS_DIR, filename);
  if (!target.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination.' });
    return;
  }
  fs.writeFileSync(target, buffer);
  res.status(201).json({ url: `/uploads/${filename}` });
});

// ==================== ORDERS & CHECKOUT ROUTES ====================
app.post('/api/orders', attachOptionalAuth, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Your cart is empty.' });
    return;
  }

  const customerName = String(req.body?.customerName || req.user?.name || '').trim().slice(0, 100);
  const customerEmail = String(req.body?.customerEmail || req.user?.email || '').trim().slice(0, 120);
  const customerPhoneRaw = String(req.body?.customerPhone || req.user?.phone || '').trim();
  const deliveryAddress = String(req.body?.deliveryAddress || '').trim().slice(0, 240);
  const deliveryCity = String(req.body?.deliveryCity || 'Kampala').trim().slice(0, 60);
  const notes = String(req.body?.notes || '').trim().slice(0, 400);
  const paymentMethod =
    req.body?.paymentMethod === 'WHATSAPP_ORDER' ? 'WHATSAPP_ORDER' : 'SSENTEZO_MOMO';

  const normalizedPhone = normalizeUgMsisdn(customerPhoneRaw);
  if (!customerName || !normalizedPhone || !deliveryAddress) {
    res.status(400).json({
      error: 'Please enter your name, a valid Ugandan phone number, and delivery address.',
    });
    return;
  }

  // Strictly compute prices server-side (applying wholesale tiers when applicable)
  const items: OrderItem[] = [];
  let subtotalUgx = 0;
  let hasWholesale = false;
  let hasRetail = false;

  for (const row of rawItems) {
    const productId = String(row?.productId || '');
    const qty = Math.floor(Number(row?.quantity || 0));
    const reqMode = row?.mode === 'wholesale' ? 'wholesale' : 'retail';
    const product = db.products.find((p) => p.id === productId);
    if (!product || product.approvalStatus === 'rejected') {
      res.status(400).json({ error: 'One or more products in your cart are no longer available.' });
      return;
    }
    if (qty < 1 || qty > 5000) {
      res.status(400).json({ error: `Invalid quantity for ${product.name}.` });
      return;
    }
    if (product.stock < qty) {
      res.status(409).json({
        error: `Only ${product.stock} unit(s) of ${product.name} currently in stock.`,
      });
      return;
    }
    const { unitPriceUgx, isWholesale } = getEffectiveUnitPrice(product, qty, reqMode);
    if (isWholesale) hasWholesale = true;
    else hasRetail = true;
    const lineTotal = unitPriceUgx * qty;
    subtotalUgx += lineTotal;
    items.push({
      productId: product.id,
      name: product.name,
      image: product.images[0] || '',
      visualKey: product.visualKey,
      sellerId: product.sellerId,
      sellerName: product.sellerName,
      unitPriceUgx,
      quantity: qty,
      lineTotalUgx: lineTotal,
      isWholesale,
    });
  }

  // Optional server-side coupon validation
  let discountUgx = 0;
  let appliedCoupon: string | null = null;
  const rawCoupon = String(req.body?.couponCode || '').trim().toUpperCase();
  if (rawCoupon) {
    const coupon = db.coupons.find((c) => c.code.toUpperCase() === rawCoupon && c.active);
    if (
      coupon &&
      (!coupon.expiresAt || new Date(coupon.expiresAt).getTime() >= Date.now()) &&
      subtotalUgx >= coupon.minOrderUgx
    ) {
      discountUgx = Math.round((subtotalUgx * coupon.discountPercent) / 100);
      appliedCoupon = coupon.code;
      coupon.usageCount += 1;
    }
  }

  const hasCustomerPlus =
    req.user?.subscription?.status === 'active' &&
    req.user?.subscription?.targetRole === 'customer';
  const freeThreshold = hasCustomerPlus
    ? 150000
    : db.settings.freeDeliveryThresholdUgx;
  const deliveryFeeUgx =
    deliveryCity.toLowerCase() === 'kampala' && subtotalUgx >= freeThreshold
      ? 0
      : deliveryCity.toLowerCase() === 'kampala'
        ? db.settings.defaultDeliveryFeeUgx
        : db.settings.defaultDeliveryFeeUgx + 8000;

  const totalUgx = Math.max(500, subtotalUgx - discountUgx + deliveryFeeUgx);
  const now = new Date().toISOString();
  const clientRequestId = req.body?.clientRequestId
    ? String(req.body.clientRequestId).trim().slice(0, 80)
    : null;

  // Prevent duplicate orders: idempotency key or identical recent cart within 15s
  if (clientRequestId) {
    const existingByKey = db.orders.find(
      (o) =>
        o.clientRequestId === clientRequestId &&
        (o.userId === (req.user?.id || null) || o.customerPhone === normalizedPhone),
    );
    if (existingByKey) {
      res.status(200).json({ order: existingByKey, duplicatePrevented: true });
      return;
    }
  }
  const cartSig = items
    .map((i) => `${i.productId}:${i.quantity}`)
    .sort()
    .join('|');
  const recentDup = db.orders.find((o) => {
    if (o.customerPhone !== normalizedPhone || o.status === 'cancelled') return false;
    const ageMs = Date.now() - new Date(o.createdAt).getTime();
    if (ageMs > 15000) return false;
    const oSig = o.items
      .map((i) => `${i.productId}:${i.quantity}`)
      .sort()
      .join('|');
    return oSig === cartSig;
  });
  if (recentDup) {
    res.status(200).json({ order: recentDup, duplicatePrevented: true });
    return;
  }

  let orderNumber = `KDM-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto
    .randomBytes(2)
    .toString('hex')
    .toUpperCase()}`;
  while (db.orders.some((o) => o.orderNumber === orderNumber)) {
    orderNumber = `KDM-${Date.now().toString(36).toUpperCase().slice(-5)}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;
  }
  const orderType: 'retail' | 'wholesale' | 'mixed' =
    hasWholesale && hasRetail ? 'mixed' : hasWholesale ? 'wholesale' : 'retail';
  const courierName = req.body?.courierName
    ? String(req.body.courierName).trim().slice(0, 80)
    : undefined;

  const order: OrderRecord = {
    id: makeId('ord'),
    orderNumber,
    receiptNumber: `RCP-${orderNumber.slice(4)}`,
    userId: req.user?.id || null,
    customerName,
    customerEmail,
    customerPhone: normalizedPhone,
    deliveryAddress,
    deliveryCity,
    courierName,
    notes,
    orderType,
    items,
    subtotalUgx,
    discountUgx,
    couponCode: appliedCoupon,
    deliveryFeeUgx,
    totalUgx,
    paymentMethod,
    paymentNetwork: detectUgandaNetwork(normalizedPhone),
    paymentMsisdn: normalizedPhone,
    paymentStatus: 'PENDING',
    externalReference: null,
    status: 'awaiting_payment',
    trackingNumber: null,
    deliveryAssignedTo: courierName || null,
    sellerAccepted: false,
    stockDeducted: false,
    clientRequestId,
    refundStatus: 'none',
    disputeStatus: 'none',
    statusHistory: [
      {
        status: 'awaiting_payment',
        label:
          paymentMethod === 'WHATSAPP_ORDER'
            ? 'Order recorded — awaiting WhatsApp & payment confirmation'
            : 'Order created — awaiting Ssentezo Mobile Money payment',
        at: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  if (req.user) {
    req.user.loyaltyPoints = (req.user.loyaltyPoints || 0) + Math.floor(totalUgx / 10000);
    addNotification(db, {
      userId: req.user.id,
      title: `Order placed: ${order.orderNumber}`,
      body: `Total UGX ${order.totalUgx.toLocaleString('en-UG')}. Complete payment to speed up dispatch.`,
      type: 'order',
      linkPath: '/orders',
    });
  }

  // Notify every unique seller on this order
  const uniqueSellerIds = Array.from(new Set(items.map((i) => i.sellerId)));
  for (const sellerId of uniqueSellerIds) {
    addNotification(db, {
      userId: sellerId,
      title: `New ${orderType} order: ${order.orderNumber}`,
      body: `${customerName} ordered ${items.filter((i) => i.sellerId === sellerId).length} item(s) for delivery to ${deliveryCity}.`,
      type: 'order',
      linkPath: '/seller',
    });
  }

  addAuditLog(
    db,
    req.user ? { id: req.user.id, name: req.user.name } : { name: customerName },
    'ORDER_CREATED',
    order.orderNumber,
    `Type=${orderType}, total=UGX ${totalUgx}, method=${paymentMethod}`,
  );

  db.orders.unshift(order);
  saveDb(db);
  const notifications = await dispatchOrderBuyerNotifications({
    order,
    event: 'order_placed',
  }).catch(() => null);
  res.status(201).json({ order, notifications });
});

app.get('/api/orders/mine', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const orders = db.orders.filter(
    (o) => o.userId === req.user!.id || o.customerEmail.toLowerCase() === req.user!.email.toLowerCase(),
  );
  res.json({ orders });
});

app.get('/api/orders/track', (req, res) => {
  const orderNumber = String(req.query.orderNumber || '').trim().toUpperCase();
  const phoneRaw = String(req.query.phone || '').trim();
  if (!orderNumber) {
    res.status(400).json({ error: 'Enter your order number (e.g. KDM-123456).' });
    return;
  }
  const db = getDb();
  const order = db.orders.find((o) => o.orderNumber.toUpperCase() === orderNumber);
  if (!order) {
    res.status(404).json({ error: 'No order found matching that order number.' });
    return;
  }
  // Protect customer PII: if phone doesn't match, redact address/email/phone
  const normalizedPhone = phoneRaw ? normalizeUgMsisdn(phoneRaw) : null;
  const phoneMatched = Boolean(normalizedPhone && normalizedPhone === order.customerPhone);
  res.json({
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      customerName: phoneMatched ? order.customerName : order.customerName.split(' ')[0],
      deliveryCity: order.deliveryCity,
      deliveryAddress: phoneMatched ? order.deliveryAddress : 'Enter matching phone to view full address',
      customerPhone: phoneMatched ? order.customerPhone : `••••${order.customerPhone.slice(-3)}`,
      orderType: order.orderType,
      courierName: order.courierName,
      trackingNumber: order.trackingNumber,
      deliveryAssignedTo: order.deliveryAssignedTo,
      refundStatus: order.refundStatus,
      disputeStatus: order.disputeStatus,
      items: order.items,
      subtotalUgx: order.subtotalUgx,
      discountUgx: order.discountUgx,
      couponCode: order.couponCode,
      deliveryFeeUgx: order.deliveryFeeUgx,
      totalUgx: order.totalUgx,
      paymentMethod: order.paymentMethod,
      paymentNetwork: order.paymentNetwork,
      paymentStatus: order.paymentStatus,
      externalReference: order.externalReference,
      status: order.status,
      statusHistory: order.statusHistory,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    },
  });
});

// Customer self-service order actions: cancel, request_refund, confirm_delivery, open_dispute
app.post('/api/orders/:id/customer-action', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const ownsOrder =
    order.userId === req.user!.id ||
    order.customerEmail.toLowerCase() === req.user!.email.toLowerCase();
  if (!ownsOrder && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to manage this order.' });
    return;
  }

  const action = String(req.body?.action || '');
  const reason = String(req.body?.reason || '').trim().slice(0, 240);
  const now = new Date().toISOString();
  const sellerIds = Array.from(new Set(order.items.map((i) => i.sellerId)));

  if (action === 'cancel') {
    if (!['awaiting_payment', 'pending', 'confirmed'].includes(order.status)) {
      res.status(409).json({
        error: 'This order can no longer be cancelled after dispatch processing has begun.',
      });
      return;
    }
    order.status = 'cancelled';
    order.updatedAt = now;
    if (order.stockDeducted) {
      for (const item of order.items) {
        const prod = db.products.find((p) => p.id === item.productId);
        if (prod) {
          prod.stock += item.quantity;
          prod.updatedAt = now;
        }
      }
      order.stockDeducted = false;
    }
    order.statusHistory.push({
      status: 'cancelled',
      label: reason ? `Cancelled by customer: ${reason}` : 'Cancelled by customer',
      at: now,
    });
    for (const sId of sellerIds) {
      addNotification(db, {
        userId: sId,
        title: `Order cancelled: ${order.orderNumber}`,
        body: `${req.user!.name} cancelled this order.${reason ? ` Reason: ${reason}` : ''}`,
        type: 'order',
        linkPath: '/seller',
      });
    }
    addAuditLog(db, { id: req.user!.id, name: req.user!.name }, 'ORDER_CANCELLED', order.orderNumber, reason || 'Customer cancelled');
    saveDb(db);
    res.json({ order });
    return;
  }

  if (action === 'request_refund') {
    if (order.paymentStatus !== 'SUCCEEDED' && !['delivered', 'shipped', 'out_for_delivery', 'processing', 'confirmed'].includes(order.status)) {
      res.status(409).json({ error: 'Only paid or confirmed orders are eligible for refund requests.' });
      return;
    }
    order.refundStatus = 'requested';
    order.refundReason = reason || 'Customer requested a refund';
    order.status = 'refund_requested';
    order.updatedAt = now;
    order.statusHistory.push({
      status: 'refund_requested',
      label: `Refund requested: ${order.refundReason}`,
      at: now,
    });
    for (const sId of sellerIds) {
      addNotification(db, {
        userId: sId,
        title: `Refund requested: ${order.orderNumber}`,
        body: `${req.user!.name}: ${order.refundReason}`,
        type: 'order',
        linkPath: '/seller',
      });
    }
    addAuditLog(db, { id: req.user!.id, name: req.user!.name }, 'REFUND_REQUESTED', order.orderNumber, order.refundReason);
    saveDb(db);
    res.json({ order });
    return;
  }

  if (action === 'confirm_delivery') {
    if (!['shipped', 'out_for_delivery', 'ready_for_shipping'].includes(order.status)) {
      res.status(409).json({ error: 'Delivery can only be confirmed after shipment.' });
      return;
    }
    order.status = 'delivered';
    order.customerConfirmedDelivery = true;
    order.updatedAt = now;
    order.statusHistory.push({
      status: 'delivered',
      label: 'Customer confirmed receipt and delivery',
      at: now,
    });
    for (const sId of sellerIds) {
      addNotification(db, {
        userId: sId,
        title: `Delivery confirmed: ${order.orderNumber}`,
        body: `${req.user!.name} confirmed safe receipt of the order.`,
        type: 'order',
        linkPath: '/seller',
      });
    }
    saveDb(db);
    res.json({ order });
    return;
  }

  if (action === 'open_dispute') {
    order.disputeStatus = 'open';
    order.disputeReason = reason || 'Buyer opened an order dispute';
    order.status = 'disputed';
    order.updatedAt = now;
    order.statusHistory.push({
      status: 'disputed',
      label: `Dispute opened: ${order.disputeReason}`,
      at: now,
    });
    addAuditLog(db, { id: req.user!.id, name: req.user!.name }, 'DISPUTE_OPENED', order.orderNumber, order.disputeReason);
    saveDb(db);
    res.json({ order });
    return;
  }

  res.status(400).json({ error: 'Unsupported customer order action.' });
});

// Direct buyer-seller message thread linked to an order
app.post('/api/orders/:id/contact', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const role = req.user!.role;
  const isBuyer = order.userId === req.user!.id || order.customerEmail.toLowerCase() === req.user!.email.toLowerCase();
  const isSeller = order.items.some((i) => i.sellerId === req.user!.id);
  if (!isBuyer && !isSeller && role !== 'admin') {
    res.status(403).json({ error: 'Unauthorized order conversation.' });
    return;
  }

  const targetUserId = isBuyer
    ? (order.items[0]?.sellerId || '')
    : (order.userId || '');
  const targetUser = db.users.find((u) => u.id === targetUserId);
  if (!targetUser) {
    res.status(404).json({ error: 'Recipient account not found. Please use WhatsApp or phone.' });
    return;
  }

  const subject = `Order ${order.orderNumber}`;
  let thread = db.messageThreads.find(
    (t) =>
      t.subject === subject &&
      t.participants.some((p) => p.userId === req.user!.id) &&
      t.participants.some((p) => p.userId === targetUser.id),
  );
  const now = new Date().toISOString();
  const text = String(
    req.body?.text ||
      `Hello, I am reaching out regarding order ${order.orderNumber}.`,
  ).trim().slice(0, 600);

  if (!thread) {
    thread = {
      id: makeId('thr'),
      subject,
      productId: order.items[0]?.productId || null,
      productName: order.items[0]?.name || null,
      participants: [
        { userId: req.user!.id, name: req.user!.name, role: req.user!.role },
        { userId: targetUser.id, name: targetUser.shopName || targetUser.name, role: targetUser.role },
      ],
      unreadBy: [targetUser.id],
      messages: [
        {
          id: makeId('msg'),
          threadId: '',
          senderId: req.user!.id,
          senderName: req.user!.name,
          senderRole: req.user!.role,
          text,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    thread.messages[0].threadId = thread.id;
    db.messageThreads.unshift(thread);
  }
  addNotification(db, {
    userId: targetUser.id,
    title: `New message on ${order.orderNumber}`,
    body: text.slice(0, 120),
    type: 'message',
    linkPath: '/messages',
  });
  saveDb(db);
  res.json({ thread });
});

// ==================== SSENTEZO PAYMENT ROUTES ====================
app.get('/api/payments/config-status', (_req, res) => {
  const cfg = getSsentezoConfig();
  res.json({
    configured: cfg.configured,
    webhookConfigured: cfg.webhookConfigured,
    currency: 'UGX',
    supportedNetworks: ['MTN Mobile Money Uganda', 'Airtel Money Uganda'],
    minAmountUgx: 500,
  });
});

app.post('/api/payments/verify-phone', async (req: Request, res: Response) => {
  const msisdn = String(req.body?.msisdn || '');
  const result = await verifySsentezoMsisdn(msisdn);
  res.status(result.httpStatus).json(result);
});

app.post('/api/payments/deposit', attachOptionalAuth, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const purpose = req.body?.purpose === 'subscription' ? 'subscription' : 'order';
  const targetId = String(req.body?.targetId || '').trim();
  const rawMsisdn = String(req.body?.msisdn || '').trim();

  const normalizedMsisdn = normalizeUgMsisdn(rawMsisdn);
  if (!normalizedMsisdn) {
    res.status(400).json({
      error: 'Enter a valid Ugandan MTN or Airtel phone number (e.g. 0772123456 or 0701123456).',
    });
    return;
  }

  let amountUgx = 0;
  let reason = 'Kisakye Digital Marketplace payment';
  let payerName = req.user?.name || 'Customer';
  let payerEmail = req.user?.email || '';
  let userId: string | null = req.user?.id || null;

  if (purpose === 'order') {
    const order = db.orders.find((o) => o.id === targetId || o.orderNumber === targetId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.paymentStatus === 'SUCCEEDED') {
      res.status(409).json({ error: 'This order has already been paid.' });
      return;
    }
    amountUgx = Math.round(order.totalUgx);
    reason = `Kisakye Order ${order.orderNumber}`;
    payerName = order.customerName;
    payerEmail = order.customerEmail;
    userId = order.userId || userId;
  } else {
    if (!req.user) {
      res.status(401).json({ error: 'Please sign in before subscribing to a plan.' });
      return;
    }
    const plan = db.subscriptionPlans.find((p) => p.id === targetId && p.active);
    if (!plan) {
      res.status(404).json({ error: 'Subscription plan not found.' });
      return;
    }
    amountUgx = Math.round(plan.priceUgx);
    reason = `Kisakye ${plan.name}`;
    payerName = req.user.name;
    payerEmail = req.user.email;
    userId = req.user.id;
  }

  if (amountUgx < 500) {
    res.status(400).json({ error: 'Minimum Ssentezo payment amount is UGX 500.' });
    return;
  }

  const externalReference = `KDM_${purpose === 'order' ? 'ORD' : 'SUB'}_${Date.now()}_${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;
  const network = detectUgandaNetwork(normalizedMsisdn);
  const now = new Date().toISOString();

  // Initiate real Ssentezo deposit
  const gatewayRes = await initiateSsentezoDeposit({
    externalReference,
    msisdn: normalizedMsisdn,
    amount: amountUgx,
    reason,
  });

  const tx: PaymentTransaction = {
    id: makeId('pay'),
    externalReference,
    purpose,
    targetId: purpose === 'order'
      ? (db.orders.find((o) => o.id === targetId || o.orderNumber === targetId)?.id || targetId)
      : targetId,
    userId,
    payerName,
    payerEmail,
    msisdn: normalizedMsisdn,
    network,
    amountUgx,
    currency: 'UGX',
    reason,
    status: gatewayRes.status,
    ssentezoWalletReference: gatewayRes.ssentezoWalletReference,
    financialTransactionId: null,
    gatewayMessage: gatewayRes.message,
    rawStatusPayload: gatewayRes.raw || null,
    verifiedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  // Only record transaction when Ssentezo credentials are actually configured
  if (gatewayRes.configured) {
    db.payments.unshift(tx);
    if (purpose === 'order') {
      const order = db.orders.find((o) => o.id === tx.targetId);
      if (order) {
        order.externalReference = externalReference;
        order.paymentMsisdn = normalizedMsisdn;
        order.paymentNetwork = network;
        order.paymentStatus = gatewayRes.status;
        order.ssentezoWalletReference = gatewayRes.ssentezoWalletReference;
        order.updatedAt = now;
      }
    } else if (req.user) {
      const user = db.users.find((u) => u.id === req.user!.id);
      if (user && user.subscription.status !== 'active') {
        user.subscription.status = 'pending';
        user.subscription.lastPaymentRef = externalReference;
      }
    }
    saveDb(db);
  }

  if (!gatewayRes.ok) {
    res.status(gatewayRes.httpStatus).json({
      error: gatewayRes.message,
      configured: gatewayRes.configured,
      transaction: gatewayRes.configured ? tx : null,
    });
    return;
  }

  // If Ssentezo synchronously reported SUCCEEDED, verify via get_status before confirming
  if (gatewayRes.status === 'SUCCEEDED') {
    const verified = await verifyAndReconcileTransaction(externalReference);
    res.status(200).json({
      ok: true,
      configured: true,
      transaction: verified.transaction || tx,
      order: verified.order,
      message: verified.message,
    });
    return;
  }

  res.status(200).json({
    ok: true,
    configured: true,
    transaction: tx,
    message: gatewayRes.message,
  });
});

app.post('/api/payments/verify/:externalReference', attachOptionalAuth, async (req: AuthedRequest, res: Response) => {
  const ref = String(req.params.externalReference || '').trim();
  if (!ref || ref.length > 100) {
    res.status(400).json({ error: 'Invalid payment reference.' });
    return;
  }
  const result = await verifyAndReconcileTransaction(ref);
  let safeTx: Partial<PaymentTransaction> | null = null;
  if (result.transaction) {
    const { rawStatusPayload: _raw, ...clean } = result.transaction;
    const isOwnerOrAdmin =
      req.user && (req.user.role === 'admin' || req.user.id === clean.userId);
    safeTx = isOwnerOrAdmin
      ? clean
      : {
          ...clean,
          payerEmail: '',
          msisdn: `••••${clean.msisdn.slice(-3)}`,
        };
  }
  res.status(result.httpStatus).json({
    ok: result.ok,
    configured: result.configured,
    transaction: safeTx,
    order: result.order
      ? {
          id: result.order.id,
          orderNumber: result.order.orderNumber,
          paymentStatus: result.order.paymentStatus,
          status: result.order.status,
          totalUgx: result.order.totalUgx,
          deliveryCity: result.order.deliveryCity,
          items: result.order.items,
          deliveryFeeUgx: result.order.deliveryFeeUgx,
          subtotalUgx: result.order.subtotalUgx,
          statusHistory: result.order.statusHistory,
          createdAt: result.order.createdAt,
          updatedAt: result.order.updatedAt,
          paymentMethod: result.order.paymentMethod,
          paymentNetwork: result.order.paymentNetwork,
          externalReference: result.order.externalReference,
        }
      : undefined,
    message: result.message,
  });
});

app.get('/api/payments/history', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const isAdmin = req.user!.role === 'admin';
  const payments = db.payments
    .filter((p) => isAdmin || p.userId === req.user!.id || p.payerEmail.toLowerCase() === req.user!.email.toLowerCase())
    .map(({ rawStatusPayload: _raw, ...clean }) => clean);
  res.json({ payments });
});

// ==================== SELLER APPLICATION & DASHBOARD ====================
app.post('/api/seller/apply', requireAuth, (req: AuthedRequest, res: Response) => {
  const shopName = String(req.body?.shopName || '').trim().slice(0, 80);
  const shopDescription = String(req.body?.shopDescription || '').trim().slice(0, 500);
  const city = String(req.body?.city || req.user!.city || 'Kampala').trim().slice(0, 60);
  const rawPhone = String(req.body?.phone || req.user!.phone || '').trim();
  const normalizedPhone = normalizeUgMsisdn(rawPhone);

  if (shopName.length < 2 || shopDescription.length < 10) {
    res.status(400).json({
      error: 'Enter your shop name and a short description of what you sell.',
    });
    return;
  }
  if (!normalizedPhone) {
    res.status(400).json({ error: 'Enter a valid Ugandan phone number for seller contact.' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  user.shopName = shopName;
  user.shopDescription = shopDescription;
  user.city = city;
  user.phone = normalizedPhone;
  if (user.role !== 'admin') {
    user.sellerStatus = user.role === 'seller' ? 'approved' : 'pending';
  }
  saveDb(db);
  res.json({ user: sanitizeUser(user) });
});

app.put('/api/seller/shop', requireRole('seller', 'admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  user.shopName = String(req.body?.shopName || user.shopName || user.name).trim().slice(0, 80);
  user.shopDescription = String(req.body?.shopDescription || user.shopDescription || '').trim().slice(0, 500);
  user.city = String(req.body?.city || user.city || 'Kampala').trim().slice(0, 60);
  saveDb(db);
  res.json({ user: sanitizeUser(user) });
});

app.get('/api/seller/dashboard', requireRole('seller', 'admin'), (req: AuthedRequest, res: Response) => {
  refreshExpiredSubscriptions();
  const db = getDb();
  const sellerId = req.user!.id;
  const products = db.products.filter((p) => p.sellerId === sellerId);
  const orders = db.orders.filter((o) => o.items.some((i) => i.sellerId === sellerId));
  const reviews = db.reviews.filter((r) => r.sellerId === sellerId);
  const payments = db.payments
    .filter((p) => p.userId === sellerId)
    .map(({ rawStatusPayload: _raw, ...clean }) => clean);
  res.json({
    summary: buildSalesSummary(sellerId),
    products,
    orders,
    reviews,
    payments,
    categories: db.categories,
    subscription: req.user!.subscription,
  });
});

app.post('/api/seller/products', requireRole('seller', 'admin'), (req: AuthedRequest, res: Response) => {
  refreshExpiredSubscriptions();
  const currentUser = req.user!;
  if (currentUser.role !== 'admin') {
    const sub = currentUser.subscription;
    const isSubActive =
      sub &&
      sub.status === 'active' &&
      sub.targetRole === 'seller' &&
      (!sub.expiresAt || new Date(sub.expiresAt).getTime() > Date.now());
    if (!isSubActive) {
      res.status(403).json({
        error:
          'An active seller subscription is required before adding products. Please pay your monthly seller subscription via Ssentezo Mobile Money.',
        requiresSubscription: true,
      });
      return;
    }
  }
  const db = getDb();
  const name = String(req.body?.name || '').trim().slice(0, 120);
  const categoryId = String(req.body?.categoryId || '');
  const priceUgx = Math.round(Number(req.body?.priceUgx || 0));
  const compareRaw = req.body?.compareAtPriceUgx ? Math.round(Number(req.body.compareAtPriceUgx)) : undefined;
  const stock = Math.max(0, Math.floor(Number(req.body?.stock || 0)));
  const description = String(req.body?.description || '').trim().slice(0, 2000);
  const condition =
    req.body?.condition === 'Refurbished' || req.body?.condition === 'Used'
      ? req.body.condition
      : 'Brand New';
  const specs = Array.isArray(req.body?.specs)
    ? req.body.specs.map((s: unknown) => String(s).trim().slice(0, 120)).filter(Boolean).slice(0, 10)
    : [];
  const images = Array.isArray(req.body?.images)
    ? req.body.images
        .map((url: unknown) => String(url).trim())
        .filter((u: string) => u.startsWith('/uploads/') || u.startsWith('/src/assets/') || /^https?:\/\//i.test(u))
        .slice(0, 6)
    : [];

  const category = db.categories.find((c) => c.id === categoryId);
  if (name.length < 2 || !category || priceUgx < 500 || description.length < 5) {
    res.status(400).json({
      error: 'Provide product name, category, price (min UGX 500), and description.',
    });
    return;
  }

  const sellingMode = ['retail', 'wholesale', 'both'].includes(String(req.body?.sellingMode))
    ? (String(req.body.sellingMode) as 'retail' | 'wholesale' | 'both')
    : 'both';
  const moq = Math.max(1, Math.min(10000, Math.floor(Number(req.body?.moq || 5))));
  const wholesaleTiers =
    Array.isArray(req.body?.wholesaleTiers) && req.body.wholesaleTiers.length > 0
      ? req.body.wholesaleTiers
          .map((t: { minQty?: unknown; unitPriceUgx?: unknown }) => ({
            minQty: Math.max(2, Math.floor(Number(t?.minQty || 0))),
            unitPriceUgx: Math.max(500, Math.round(Number(t?.unitPriceUgx || 0))),
          }))
          .filter((t: { minQty: number; unitPriceUgx: number }) => t.minQty >= 2 && t.unitPriceUgx >= 500)
          .sort((a: { minQty: number }, b: { minQty: number }) => a.minQty - b.minQty)
          .slice(0, 5)
      : buildDefaultWholesaleTiers(priceUgx);
  const videoUrl = String(req.body?.videoUrl || '').trim();
  const safeVideo = /^https?:\/\//i.test(videoUrl) ? videoUrl.slice(0, 300) : undefined;

  const now = new Date().toISOString();
  const product: Product = {
    id: makeId('prod'),
    sku: `KDM-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${Date.now().toString().slice(-3)}`,
    name,
    slug: `${slugify(name)}-${crypto.randomBytes(2).toString('hex')}`,
    categoryId: category.id,
    categoryName: category.name,
    sellerId: req.user!.id,
    sellerName: req.user!.shopName || req.user!.name,
    isOfficialStore: req.user!.role === 'admin',
    priceUgx,
    compareAtPriceUgx: compareRaw && compareRaw > priceUgx ? compareRaw : undefined,
    sellingMode,
    moq,
    wholesaleTiers,
    approvalStatus: 'approved',
    isFlashSale: Boolean(req.body?.isFlashSale),
    videoUrl: safeVideo,
    stock,
    description,
    specs,
    images,
    visualKey: images.length === 0 ? 'electronics' : undefined,
    featured: req.user!.role === 'admin' ? Boolean(req.body?.featured) : false,
    isNewArrival: true,
    isSpecialOffer: Boolean(compareRaw && compareRaw > priceUgx) || Boolean(req.body?.isSpecialOffer),
    condition,
    ratingAvg: 5,
    reviewCount: 0,
    views: 0,
    createdAt: now,
    updatedAt: now,
  };

  db.products.unshift(product);
  saveDb(db);
  res.status(201).json({ product });
});

app.put('/api/seller/products/:id', requireRole('seller', 'admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const product = db.products.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && product.sellerId !== req.user!.id) {
    res.status(403).json({ error: 'You can only edit your own products.' });
    return;
  }

  if (req.body?.name) product.name = String(req.body.name).trim().slice(0, 120);
  if (req.body?.categoryId) {
    const cat = db.categories.find((c) => c.id === String(req.body.categoryId));
    if (cat) {
      product.categoryId = cat.id;
      product.categoryName = cat.name;
    }
  }
  if (req.body?.priceUgx !== undefined) {
    const p = Math.round(Number(req.body.priceUgx));
    if (p >= 500) product.priceUgx = p;
  }
  if (req.body?.compareAtPriceUgx !== undefined) {
    const cmp = Math.round(Number(req.body.compareAtPriceUgx));
    product.compareAtPriceUgx = cmp > product.priceUgx ? cmp : undefined;
  }
  if (req.body?.stock !== undefined) {
    product.stock = Math.max(0, Math.floor(Number(req.body.stock)));
  }
  if (req.body?.description !== undefined) {
    product.description = String(req.body.description).trim().slice(0, 2000);
  }
  if (Array.isArray(req.body?.images)) {
    product.images = req.body.images
      .map((url: unknown) => String(url).trim())
      .filter((u: string) => u.startsWith('/uploads/') || u.startsWith('/src/assets/') || /^https?:\/\//i.test(u))
      .slice(0, 6);
  }
  if (req.user!.role === 'admin' && req.body?.featured !== undefined) {
    product.featured = Boolean(req.body.featured);
  }
  if (req.body?.isSpecialOffer !== undefined) {
    product.isSpecialOffer = Boolean(req.body.isSpecialOffer);
  }
  if (req.body?.isNewArrival !== undefined) {
    product.isNewArrival = Boolean(req.body.isNewArrival);
  }
  if (['retail', 'wholesale', 'both'].includes(String(req.body?.sellingMode))) {
    product.sellingMode = req.body.sellingMode;
  }
  if (req.body?.moq !== undefined) {
    product.moq = Math.max(1, Math.min(10000, Math.floor(Number(req.body.moq))));
  }
  if (Array.isArray(req.body?.wholesaleTiers)) {
    product.wholesaleTiers = req.body.wholesaleTiers
      .map((t: { minQty?: unknown; unitPriceUgx?: unknown }) => ({
        minQty: Math.max(2, Math.floor(Number(t?.minQty || 0))),
        unitPriceUgx: Math.max(500, Math.round(Number(t?.unitPriceUgx || 0))),
      }))
      .filter((t: { minQty: number; unitPriceUgx: number }) => t.minQty >= 2 && t.unitPriceUgx >= 500)
      .sort((a: { minQty: number }, b: { minQty: number }) => a.minQty - b.minQty)
      .slice(0, 5);
  }
  product.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ product });
});

app.delete('/api/seller/products/:id', requireRole('seller', 'admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const idx = db.products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (req.user!.role !== 'admin' && db.products[idx].sellerId !== req.user!.id) {
    res.status(403).json({ error: 'You can only delete your own products.' });
    return;
  }
  db.products.splice(idx, 1);
  saveDb(db);
  res.json({ ok: true });
});

app.post('/api/categories', requireRole('seller', 'admin'), (req: AuthedRequest, res: Response) => {
  const name = String(req.body?.name || '').trim().slice(0, 60);
  const description = String(req.body?.description || '').trim().slice(0, 200);
  const icon = String(req.body?.icon || 'Package').trim().slice(0, 32);
  if (name.length < 2) {
    res.status(400).json({ error: 'Enter a valid category name.' });
    return;
  }
  const db = getDb();
  const slug = slugify(name);
  if (db.categories.some((c) => c.slug === slug)) {
    res.status(409).json({ error: 'A category with that name already exists.' });
    return;
  }
  const category = {
    id: makeId('cat'),
    slug,
    name,
    description: description || `Browse ${name} on Kisakye Digital Marketplace.`,
    icon,
    createdBy: req.user!.id,
    createdAt: new Date().toISOString(),
  };
  db.categories.push(category);
  saveDb(db);
  res.status(201).json({ category });
});

app.put('/api/orders/:id/status', requireRole('seller', 'admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (
    req.user!.role !== 'admin' &&
    !order.items.some((i) => i.sellerId === req.user!.id)
  ) {
    res.status(403).json({ error: 'You do not have permission to update this order.' });
    return;
  }

  const allowed: OrderStatus[] = [
    'awaiting_payment',
    'pending',
    'confirmed',
    'processing',
    'ready_for_shipping',
    'shipped',
    'out_for_delivery',
    'delivered',
    'cancelled',
    'refund_requested',
    'refunded',
    'suspended',
    'disputed',
  ];

  const now = new Date().toISOString();
  const action = req.body?.action ? String(req.body.action) : '';
  const nextStatus = String(req.body?.status || order.status) as OrderStatus;
  if (!allowed.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }

  // Optional tracking & courier updates
  if (req.body?.trackingNumber !== undefined) {
    order.trackingNumber = String(req.body.trackingNumber || '').trim().slice(0, 80) || null;
  }
  if (req.body?.courierName !== undefined) {
    order.courierName = String(req.body.courierName || '').trim().slice(0, 80) || undefined;
  }
  if (req.body?.deliveryAssignedTo !== undefined) {
    order.deliveryAssignedTo = String(req.body.deliveryAssignedTo || '').trim().slice(0, 80) || null;
  }

  if (action === 'accept') {
    order.sellerAccepted = true;
  }

  // Safely confirm WhatsApp/offline payment only (never fake Ssentezo gateway payment)
  if (action === 'confirm_payment') {
    if (order.paymentMethod === 'SSENTEZO_MOMO' && order.paymentStatus !== 'SUCCEEDED' && req.user!.role !== 'admin') {
      res.status(409).json({
        error: 'Ssentezo Mobile Money payments must be verified automatically through the Ssentezo gateway.',
      });
      return;
    }
    if (order.paymentMethod === 'WHATSAPP_ORDER' || req.user!.role === 'admin') {
      order.paymentStatus = 'SUCCEEDED';
    }
  }

  if (action === 'approve_refund') {
    if (req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Only administrators can approve refunds.' });
      return;
    }
    order.refundStatus = 'approved';
    order.status = 'refunded';
  } else if (action === 'resolve_dispute') {
    if (req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Only administrators can resolve disputes.' });
      return;
    }
    order.disputeStatus = 'resolved';
    order.disputeResolution = String(req.body?.note || 'Dispute reviewed and resolved by admin.').slice(0, 200);
    if (order.status === 'disputed') order.status = nextStatus === 'disputed' ? 'confirmed' : nextStatus;
  } else if (action === 'suspend') {
    if (req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Only administrators can suspend orders.' });
      return;
    }
    order.status = 'suspended';
  } else {
    order.status = nextStatus;
  }

  // Safe stock deduction when confirmed/processing, safe restore on cancelled/refunded
  if (
    ['confirmed', 'processing', 'ready_for_shipping', 'shipped', 'out_for_delivery', 'delivered'].includes(order.status) &&
    !order.stockDeducted
  ) {
    for (const item of order.items) {
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod) {
        prod.stock = Math.max(0, prod.stock - item.quantity);
        prod.updatedAt = now;
      }
    }
    order.stockDeducted = true;
  } else if (['cancelled', 'refunded'].includes(order.status) && order.stockDeducted) {
    for (const item of order.items) {
      const prod = db.products.find((p) => p.id === item.productId);
      if (prod) {
        prod.stock += item.quantity;
        prod.updatedAt = now;
      }
    }
    order.stockDeducted = false;
  }

  order.updatedAt = now;
  const labels: Record<OrderStatus, string> = {
    awaiting_payment: 'Awaiting payment verification',
    pending: 'Order pending review',
    confirmed: 'Order accepted & confirmed',
    processing: 'Preparing items for dispatch',
    ready_for_shipping: 'Packed and ready for shipping',
    shipped: order.trackingNumber ? `Shipped (Tracking: ${order.trackingNumber})` : 'Dispatched with courier',
    out_for_delivery: 'Courier is out for delivery',
    delivered: 'Delivered to customer',
    cancelled: 'Order cancelled',
    refund_requested: 'Refund requested',
    refunded: 'Refund approved & completed',
    suspended: 'Order suspended pending security review',
    disputed: 'Order marked as disputed',
  };
  const labelText = String(req.body?.note || labels[order.status]).slice(0, 140);
  order.statusHistory.push({
    status: order.status,
    label: labelText,
    at: now,
  });

  if (order.userId) {
    addNotification(db, {
      userId: order.userId,
      title: `Order ${order.orderNumber}: ${labels[order.status]}`,
      body: labelText,
      type: 'order',
      linkPath: '/orders',
    });
  }

  addAuditLog(
    db,
    { id: req.user!.id, name: req.user!.name },
    action ? `ORDER_${action.toUpperCase()}` : 'ORDER_STATUS_UPDATED',
    order.orderNumber,
    `Status=${order.status}${order.trackingNumber ? `, Tracking=${order.trackingNumber}` : ''}`,
  );
  saveDb(db);
  void dispatchOrderBuyerNotifications({
    order,
    event: 'status_updated',
    statusNote: labelText,
  }).catch(() => {});
  res.json({ order });
});

// Throttled automatic reconciliation of up to 5 stale PENDING Ssentezo transactions
let lastAutoReconcileAt = 0;
async function reconcileStalePendingPayments(): Promise<void> {
  if (!getSsentezoConfig().configured) return;
  if (Date.now() - lastAutoReconcileAt < 15000) return;
  lastAutoReconcileAt = Date.now();
  const db = getDb();
  const stalePending = db.payments
    .filter(
      (p) =>
        p.status === 'PENDING' &&
        p.purpose !== 'payout' &&
        Date.now() - new Date(p.createdAt).getTime() > 15000,
    )
    .slice(0, 5);
  for (const tx of stalePending) {
    try {
      await verifyAndReconcileTransaction(tx.externalReference);
    } catch {
      // Keep running even if one gateway lookup fails
    }
  }
}

// ==================== ADMIN DASHBOARD ROUTES ====================
app.get('/api/admin/notification-status', requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  const db = getDb();
  res.json({
    ...getNotificationProviderStatus(),
    logs: (db.outboundNotifications || []).slice(0, 50),
  });
});

app.get('/api/admin/dashboard', requireRole('admin'), async (_req: AuthedRequest, res: Response) => {
  refreshExpiredSubscriptions();
  await reconcileStalePendingPayments();
  const db = getDb();
  const sCfg = getSsentezoConfig();
  res.json({
    summary: buildSalesSummary(),
    users: db.users.map(sanitizeUser),
    products: db.products,
    categories: db.categories,
    orders: db.orders,
    payments: db.payments.map(({ rawStatusPayload: _raw, ...clean }) => clean),
    plans: db.subscriptionPlans,
    banners: db.banners,
    contactMessages: db.contactMessages,
    settings: {
      ...db.settings,
      ssentezoConfigured: sCfg.configured,
      ssentezoWebhookConfigured: sCfg.webhookConfigured,
      ssentezoEnvironment: sCfg.environment,
    },
  });
});

app.get('/api/admin/ssentezo/status', requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  const sCfg = getSsentezoConfig();
  res.json({
    configured: sCfg.configured,
    webhookConfigured: sCfg.webhookConfigured,
    proxyConfigured: sCfg.proxyConfigured,
    environment: sCfg.environment,
    baseUrlHost: sCfg.baseUrl.replace(/^https?:\/\//i, ''),
    webhookPath: '/api/webhooks/ssentezo',
  });
});

app.get('/api/admin/ssentezo/outbound-ip', requireRole('admin'), async (_req: AuthedRequest, res: Response) => {
  const result = await getServerOutboundIp();
  res.status(result.ok ? 200 : 502).json(result);
});

app.get('/api/admin/ssentezo/balance', requireRole('admin'), async (_req: AuthedRequest, res: Response) => {
  const result = await getSsentezoBalance();
  res.status(result.httpStatus).json(result);
});

app.post('/api/admin/ssentezo/sync-history', requireRole('admin'), async (req: AuthedRequest, res: Response) => {
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const rawDate = String(req.body?.date || '').trim();
  const rawStart = String(req.body?.startDate || '').trim();
  const rawEnd = String(req.body?.endDate || '').trim();
  const rawStatus = String(req.body?.transactionStatus || '').toUpperCase();
  const rawType = String(req.body?.transactionType || '').toUpperCase();
  const search = String(req.body?.search || '').trim();

  const result = await fetchSsentezoTransactionHistory({
    date: dateRe.test(rawDate) ? rawDate : undefined,
    startDate: dateRe.test(rawStart) ? rawStart : undefined,
    endDate: dateRe.test(rawEnd) ? rawEnd : undefined,
    transactionStatus:
      rawStatus === 'SUCCEEDED' || rawStatus === 'FAILED' || rawStatus === 'PENDING'
        ? rawStatus
        : undefined,
    transactionType:
      rawType === 'COLLECTION' || rawType === 'DISBURSEMENT' ? rawType : undefined,
    search,
    perPage: 25,
  });
  res.status(result.httpStatus).json(result);
});

app.post('/api/admin/ssentezo/payout', requireRole('admin'), async (req: AuthedRequest, res: Response) => {
  const rawMsisdn = String(req.body?.msisdn || '').trim();
  const recipientName = String(req.body?.name || '').trim().slice(0, 100);
  const amountUgx = Math.round(Number(req.body?.amountUgx || 0));
  const reason = String(req.body?.reason || 'Kisakye seller payout').trim().slice(0, 150);

  const normalizedMsisdn = normalizeUgMsisdn(rawMsisdn);
  if (!normalizedMsisdn) {
    res.status(400).json({ error: 'Enter a valid Ugandan MTN or Airtel recipient number.' });
    return;
  }
  if (!Number.isFinite(amountUgx) || amountUgx < 500) {
    res.status(400).json({ error: 'Minimum payout amount is UGX 500.' });
    return;
  }

  const externalReference = `KDM_PAYOUT_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const gatewayRes = await initiateSsentezoWithdraw({
    externalReference,
    msisdn: normalizedMsisdn,
    amount: amountUgx,
    reason,
    name: recipientName || undefined,
  });

  if (gatewayRes.configured) {
    const db = getDb();
    const now = new Date().toISOString();
    const tx: PaymentTransaction = {
      id: makeId('pay'),
      externalReference,
      purpose: 'payout',
      targetId: req.user!.id,
      userId: req.user!.id,
      payerName: recipientName || 'Seller Payout',
      payerEmail: req.user!.email,
      msisdn: normalizedMsisdn,
      network: detectUgandaNetwork(normalizedMsisdn),
      amountUgx,
      currency: 'UGX',
      reason,
      status: gatewayRes.status,
      ssentezoWalletReference: gatewayRes.ssentezoWalletReference,
      financialTransactionId: null,
      gatewayMessage: gatewayRes.message,
      rawStatusPayload: gatewayRes.raw || null,
      verifiedAt: gatewayRes.status === 'SUCCEEDED' ? now : null,
      createdAt: now,
      updatedAt: now,
    };
    db.payments.unshift(tx);
    saveDb(db);
  }

  if (!gatewayRes.ok) {
    res.status(gatewayRes.httpStatus).json({
      error: gatewayRes.message,
      configured: gatewayRes.configured,
    });
    return;
  }

  res.status(200).json({
    ok: true,
    externalReference,
    status: gatewayRes.status,
    message: gatewayRes.message,
  });
});

app.put('/api/admin/sellers/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const decision = String(req.body?.status || '');
  if (!['approved', 'rejected', 'pending'].includes(decision)) {
    res.status(400).json({ error: 'Invalid seller status.' });
    return;
  }
  user.sellerStatus = decision as 'approved' | 'rejected' | 'pending';
  user.sellerNotes = String(req.body?.notes || '').trim().slice(0, 300);
  if (decision === 'approved' && user.role !== 'admin') {
    user.role = 'seller';
  }
  saveDb(db);
  res.json({ user: sanitizeUser(user) });
});

app.put('/api/admin/plans/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const plan = db.subscriptionPlans.find((p) => p.id === req.params.id);
  if (!plan) {
    res.status(404).json({ error: 'Subscription plan not found.' });
    return;
  }
  if (req.body?.name) plan.name = String(req.body.name).trim().slice(0, 80);
  if (req.body?.priceUgx !== undefined) {
    const price = Math.round(Number(req.body.priceUgx));
    if (price < 500) {
      res.status(400).json({ error: 'Plan price must be at least UGX 500.' });
      return;
    }
    plan.priceUgx = price;
  }
  if (req.body?.durationDays !== undefined) {
    plan.durationDays = Math.max(1, Math.min(365, Math.floor(Number(req.body.durationDays))));
  }
  if (req.body?.description !== undefined) {
    plan.description = String(req.body.description).trim().slice(0, 300);
  }
  if (req.body?.active !== undefined) plan.active = Boolean(req.body.active);
  plan.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ plan });
});

app.delete('/api/admin/categories/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const idx = db.categories.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  db.categories.splice(idx, 1);
  saveDb(db);
  res.json({ ok: true });
});

app.put('/api/admin/banners/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const banner = db.banners.find((b) => b.id === req.params.id);
  if (!banner) {
    res.status(404).json({ error: 'Banner not found.' });
    return;
  }
  if (req.body?.title !== undefined) banner.title = String(req.body.title).trim().slice(0, 160);
  if (req.body?.subtitle !== undefined) banner.subtitle = String(req.body.subtitle).trim().slice(0, 320);
  if (req.body?.ctaLabel !== undefined) banner.ctaLabel = String(req.body.ctaLabel).trim().slice(0, 40);
  if (req.body?.targetPath !== undefined) banner.targetPath = String(req.body.targetPath).trim().slice(0, 120);
  if (req.body?.active !== undefined) banner.active = Boolean(req.body.active);
  banner.updatedAt = new Date().toISOString();
  saveDb(db);
  res.json({ banner });
});

app.put('/api/admin/settings', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const allowed: (keyof typeof db.settings)[] = [
    'siteName',
    'slogan',
    'supportEmail',
    'supportPhone',
    'whatsappNumber',
    'kampalaAddress',
    'aboutHeadline',
    'aboutBody',
  ];
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) {
      (db.settings as unknown as Record<string, unknown>)[key] = String(req.body[key]).trim().slice(0, 1200);
    }
  }
  if (req.body?.defaultDeliveryFeeUgx !== undefined) {
    db.settings.defaultDeliveryFeeUgx = Math.max(0, Math.round(Number(req.body.defaultDeliveryFeeUgx)));
  }
  if (req.body?.freeDeliveryThresholdUgx !== undefined) {
    db.settings.freeDeliveryThresholdUgx = Math.max(0, Math.round(Number(req.body.freeDeliveryThresholdUgx)));
  }
  if (req.body?.commissionPercent !== undefined) {
    db.settings.commissionPercent = Math.max(0, Math.min(50, Number(req.body.commissionPercent)));
  }
  if (typeof req.body?.flashSaleEnabled === 'boolean') {
    db.settings.flashSaleEnabled = req.body.flashSaleEnabled;
  }
  saveDb(db);
  res.json({ settings: db.settings });
});

app.put('/api/admin/contact/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const msg = db.contactMessages.find((m) => m.id === req.params.id);
  if (!msg) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  const st = String(req.body?.status || 'read');
  if (['new', 'read', 'resolved'].includes(st)) {
    msg.status = st as 'new' | 'read' | 'resolved';
  }
  saveDb(db);
  res.json({ message: msg });
});

app.get('/api/admin/backup', requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  res.setHeader('Content-Disposition', `attachment; filename="kisakye-backup-${Date.now()}.json"`);
  res.json(exportSanitizedBackup());
});

app.get('/api/admin/reports/orders.csv', requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  const db = getDb();
  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Order Number', 'Date', 'Customer', 'Phone', 'City', 'Payment Status', 'Order Status', 'Total (UGX)', 'Ssentezo Ref'].map(escape).join(','),
    ...db.orders.map((o) =>
      [
        o.orderNumber,
        o.createdAt,
        o.customerName,
        o.customerPhone,
        o.deliveryCity,
        o.paymentStatus,
        o.status,
        o.totalUgx,
        o.externalReference || '',
      ]
        .map(escape)
        .join(','),
    ),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="kisakye-orders-${Date.now()}.csv"`);
  res.send(rows.join('\n'));
});

// ==================== VITE / STATIC SERVING ====================
async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const srcAssets = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const sCfg = getSsentezoConfig();
    console.log(
      `Kisakye Digital Marketplace running at http://localhost:${PORT} (Ssentezo live credentials: ${sCfg.configured ? 'configured' : 'not configured'})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
