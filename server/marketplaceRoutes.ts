import { Router } from 'express';
import type { Request, Response } from 'express';
import {
  addAuditLog,
  addNotification,
  getDb,
  makeId,
  saveDb,
} from './db.ts';
import {
  createRateLimiter,
  generateOtpCode,
  hashOtpCode,
  hashPassword,
  hashPin,
  requireAuth,
  requireRole,
  safeCompareStrings,
  sanitizeUser,
  verifyPassword,
  verifyPin,
  type AuthedRequest,
} from './auth.ts';
import type {
  CouponCode,
  DeliveryCourier,
  RfqQuote,
  RfqRequest,
  SupportTicket,
} from '../shared/types.ts';

export const marketplaceRouter = Router();

const recoveryLimiter = createRateLimiter(8, 10 * 60 * 1000);
const ticketLimiter = createRateLimiter(12, 10 * 60 * 1000);

// ==================== ACCOUNT SECURITY: PIN, 2FA & RECOVERY ====================
marketplaceRouter.post('/auth/pin/change', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const newPin = String(req.body?.newPin || '').trim();
  const currentPin = String(req.body?.currentPin || '').trim();

  if (!/^\d{4,6}$/.test(newPin)) {
    res.status(400).json({ error: 'PIN must be 4 to 6 digits.' });
    return;
  }

  if (user.pinHash && user.pinSalt) {
    if (!currentPin || !verifyPin(currentPin, user.pinSalt, user.pinHash)) {
      res.status(400).json({ error: 'Current PIN is incorrect. Use Forgot PIN if you cannot remember it.' });
      return;
    }
  }

  const { pinSalt, pinHash } = hashPin(newPin);
  user.pinSalt = pinSalt;
  user.pinHash = pinHash;
  addNotification(db, {
    userId: user.id,
    title: 'Security PIN updated',
    body: 'Your account security PIN was changed successfully.',
    type: 'security',
    linkPath: '/account',
  });
  addAuditLog(db, { id: user.id, name: user.name }, 'PIN_CHANGED', user.email, 'User updated security PIN.');
  saveDb(db);
  res.json({ user: sanitizeUser(user), message: 'Security PIN saved successfully.' });
});

marketplaceRouter.post('/auth/two-factor', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  user.twoFactorEnabled = Boolean(req.body?.enabled);
  addAuditLog(
    db,
    { id: user.id, name: user.name },
    'TWO_FACTOR_TOGGLED',
    user.email,
    `Two-factor authentication set to ${user.twoFactorEnabled ? 'enabled' : 'disabled'}.`,
  );
  saveDb(db);
  res.json({ user: sanitizeUser(user) });
});

marketplaceRouter.post('/auth/recovery/request', recoveryLimiter, (req: Request, res: Response) => {
  const db = getDb();
  const identifier = String(req.body?.identifier || '').trim().toLowerCase();
  const purpose = req.body?.purpose === 'pin' ? 'pin' : 'password';

  if (!identifier) {
    res.status(400).json({ error: 'Enter your registered email address or phone number.' });
    return;
  }

  const normalizedDigits = identifier.replace(/[\s\-()+]/g, '');
  const user = db.users.find(
    (u) =>
      u.email.toLowerCase() === identifier ||
      (u.username && u.username.toLowerCase() === identifier) ||
      u.phone.replace(/\D/g, '').endsWith(normalizedDigits.slice(-9)),
  );

  // Always return a generic response so callers cannot enumerate accounts.
  if (!user) {
    res.json({
      ok: true,
      message:
        'If an account matches that email or phone number, a 6-digit recovery code has been generated.',
    });
    return;
  }

  // Invalidate previous unused codes for the same purpose
  for (const existing of db.recoveryCodes) {
    if (existing.userId === user.id && existing.purpose === purpose && !existing.used) {
      existing.used = true;
    }
  }

  const { code, codeHash, expiresAt } = generateOtpCode();
  db.recoveryCodes.unshift({
    id: makeId('otp'),
    userId: user.id,
    purpose,
    codeHash,
    expiresAt,
    used: false,
    attempts: 0,
    createdAt: new Date().toISOString(),
  });
  if (db.recoveryCodes.length > 200) {
    db.recoveryCodes = db.recoveryCodes.slice(0, 200);
  }

  addNotification(db, {
    userId: user.id,
    title: `${purpose === 'pin' ? 'PIN' : 'Password'} recovery requested`,
    body: 'A temporary 6-digit verification code was generated and expires in 10 minutes.',
    type: 'security',
    linkPath: '/account',
  });
  addAuditLog(
    db,
    { id: user.id, name: user.name },
    'RECOVERY_CODE_REQUESTED',
    user.email,
    `Requested ${purpose} recovery OTP.`,
  );
  saveDb(db);

  // Only surface OTP directly in non-production preview when no SMS/email provider env vars exist
  const hasExternalMailer = Boolean(process.env.SMTP_HOST || process.env.SMS_API_KEY);
  const devPreviewCode = process.env.NODE_ENV !== 'production' && !hasExternalMailer ? code : undefined;

  res.json({
    ok: true,
    expiresInMinutes: 10,
    message: devPreviewCode
      ? 'Verification code generated (SMS/email gateway not configured yet — preview code displayed below for testing).'
      : 'If an account matches that email or phone number, a 6-digit verification code has been sent.',
    previewCode: devPreviewCode,
  });
});

marketplaceRouter.post('/auth/recovery/confirm', recoveryLimiter, (req: Request, res: Response) => {
  const db = getDb();
  const identifier = String(req.body?.identifier || '').trim().toLowerCase();
  const purpose = req.body?.purpose === 'pin' ? 'pin' : 'password';
  const code = String(req.body?.code || '').trim();
  const newSecret = String(req.body?.newSecret || '').trim();

  if (!identifier || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Provide your account email/phone and the 6-digit verification code.' });
    return;
  }

  if (purpose === 'pin' && !/^\d{4,6}$/.test(newSecret)) {
    res.status(400).json({ error: 'New PIN must be 4 to 6 digits.' });
    return;
  }
  if (purpose === 'password' && newSecret.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }

  const normalizedDigits = identifier.replace(/[\s\-()+]/g, '');
  const user = db.users.find(
    (u) =>
      u.email.toLowerCase() === identifier ||
      (u.username && u.username.toLowerCase() === identifier) ||
      u.phone.replace(/\D/g, '').endsWith(normalizedDigits.slice(-9)),
  );
  if (!user) {
    res.status(400).json({ error: 'Invalid or expired verification code.' });
    return;
  }

  const record = db.recoveryCodes.find(
    (r) => r.userId === user.id && r.purpose === purpose && !r.used,
  );
  if (!record || new Date(record.expiresAt).getTime() < Date.now() || record.attempts >= 5) {
    res.status(400).json({ error: 'Verification code expired or exceeded attempts. Request a new code.' });
    return;
  }

  record.attempts += 1;
  const providedHash = hashOtpCode(code);
  if (!safeCompareStrings(providedHash, record.codeHash)) {
    saveDb(db);
    res.status(400).json({ error: 'Invalid verification code.' });
    return;
  }

  record.used = true;
  if (purpose === 'password') {
    const { passwordSalt, passwordHash } = hashPassword(newSecret);
    user.passwordSalt = passwordSalt;
    user.passwordHash = passwordHash;
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
  } else {
    const { pinSalt, pinHash } = hashPin(newSecret);
    user.pinSalt = pinSalt;
    user.pinHash = pinHash;
  }

  addNotification(db, {
    userId: user.id,
    title: `${purpose === 'pin' ? 'PIN' : 'Password'} reset successful`,
    body: `Your account ${purpose} was reset securely using a verified OTP code.`,
    type: 'security',
    linkPath: '/account',
  });
  addAuditLog(
    db,
    { id: user.id, name: user.name },
    purpose === 'pin' ? 'PIN_RESET' : 'PASSWORD_RESET',
    user.email,
    `Completed ${purpose} recovery via OTP.`,
  );
  saveDb(db);

  res.json({
    ok: true,
    message: `Your ${purpose === 'pin' ? 'PIN' : 'password'} has been reset securely. You can now sign in.`,
  });
});

// ==================== SELLER SHOP FRONT & FOLLOWING ====================
marketplaceRouter.get('/sellers/:sellerId/shop', (req: Request, res: Response) => {
  const db = getDb();
  const seller = db.users.find(
    (u) => u.id === req.params.sellerId && (u.role === 'seller' || u.role === 'admin') && !u.suspended,
  );
  if (!seller) {
    res.status(404).json({ error: 'Seller shop not found.' });
    return;
  }
  const products = db.products.filter(
    (p) => p.sellerId === seller.id && p.approvalStatus !== 'rejected',
  );
  const reviews = db.reviews.filter((r) => r.sellerId === seller.id);
  const followersCount = db.users.filter((u) => u.followedSellers?.includes(seller.id)).length;
  const rating =
    reviews.length > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1))
      : 4.8;

  res.json({
    seller: {
      id: seller.id,
      name: seller.name,
      shopName: seller.shopName || seller.name,
      shopDescription: seller.shopDescription || 'Verified merchant on Kisakye Digital Marketplace.',
      shopLogo: seller.shopLogo,
      shopBanner: seller.shopBanner,
      city: seller.city || 'Kampala',
      country: seller.country || 'Uganda',
      sellingMode: seller.sellingMode || 'both',
      verified: Boolean(seller.verifiedBadge || seller.role === 'admin'),
      productCount: products.length,
      wholesaleCount: products.filter((p) => p.sellingMode === 'wholesale' || p.sellingMode === 'both').length,
      retailCount: products.filter((p) => p.sellingMode === 'retail' || p.sellingMode === 'both').length,
      followersCount,
      joinedAt: seller.createdAt,
      rating,
    },
    products,
    reviews,
  });
});

marketplaceRouter.post('/sellers/:sellerId/follow', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const sellerId = String(req.params.sellerId || '');
  const seller = db.users.find((u) => u.id === sellerId && (u.role === 'seller' || u.role === 'admin'));
  if (!seller) {
    res.status(404).json({ error: 'Shop not found.' });
    return;
  }
  if (!Array.isArray(user.followedSellers)) user.followedSellers = [];
  const exists = user.followedSellers.includes(sellerId);
  if (exists) {
    user.followedSellers = user.followedSellers.filter((id) => id !== sellerId);
  } else {
    user.followedSellers.push(sellerId);
  }
  saveDb(db);
  const followersCount = db.users.filter((u) => u.followedSellers?.includes(sellerId)).length;
  res.json({ following: !exists, followersCount, followedSellers: user.followedSellers });
});

// ==================== WHOLESALE RFQ & QUOTATIONS ====================
marketplaceRouter.get('/rfqs', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  if (user.role === 'admin') {
    res.json({ rfqs: db.rfqs });
    return;
  }
  if (user.role === 'seller') {
    res.json({
      rfqs: db.rfqs.filter((r) => r.status === 'open' || r.status === 'quoted' || r.buyerId === user.id || r.quotes.some((q) => q.sellerId === user.id)),
    });
    return;
  }
  res.json({ rfqs: db.rfqs.filter((r) => r.buyerId === user.id) });
});

marketplaceRouter.post('/rfqs', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const productName = String(req.body?.productName || '').trim().slice(0, 140);
  const categoryName = String(req.body?.categoryName || 'Wholesale Goods').trim().slice(0, 80);
  const quantity = Math.max(1, Math.min(100000, Math.floor(Number(req.body?.quantity || 0))));
  const targetRaw = req.body?.targetUnitPriceUgx ? Math.round(Number(req.body.targetUnitPriceUgx)) : null;
  const deliveryCity = String(req.body?.deliveryCity || user.city || 'Kampala').trim().slice(0, 60);
  const sampleRequested = Boolean(req.body?.sampleRequested);
  const details = String(req.body?.details || '').trim().slice(0, 1500);
  const productId = req.body?.productId ? String(req.body.productId) : null;

  if (productName.length < 3 || quantity < 2) {
    res.status(400).json({ error: 'Provide product name and a wholesale quantity of at least 2 units.' });
    return;
  }

  const now = new Date().toISOString();
  const rfq: RfqRequest = {
    id: makeId('rfq'),
    buyerId: user.id,
    buyerName: user.name,
    buyerEmail: user.email,
    buyerPhone: user.phone,
    productId,
    productName,
    categoryName,
    quantity,
    targetUnitPriceUgx: targetRaw && targetRaw >= 500 ? targetRaw : null,
    deliveryCity,
    sampleRequested,
    details,
    status: 'open',
    quotes: [],
    createdAt: now,
    updatedAt: now,
  };
  db.rfqs.unshift(rfq);

  // Notify approved sellers
  for (const s of db.users.filter((u) => u.role === 'seller' && u.sellerStatus === 'approved' && !u.suspended)) {
    addNotification(db, {
      userId: s.id,
      title: 'New wholesale RFQ available',
      body: `${user.name} requested ${quantity} units of ${productName}.`,
      type: 'rfq',
      linkPath: '/rfq',
    });
  }
  saveDb(db);
  res.status(201).json({ rfq });
});

marketplaceRouter.post('/rfqs/:id/quote', requireRole('seller', 'admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const rfq = db.rfqs.find((r) => r.id === req.params.id);
  if (!rfq) {
    res.status(404).json({ error: 'RFQ not found.' });
    return;
  }
  if (rfq.status === 'closed' || rfq.status === 'accepted') {
    res.status(400).json({ error: 'This quotation request is already closed.' });
    return;
  }

  const unitPriceUgx = Math.round(Number(req.body?.unitPriceUgx || 0));
  const moq = Math.max(1, Math.floor(Number(req.body?.moq || rfq.quantity)));
  const leadTimeDays = Math.max(1, Math.min(180, Math.floor(Number(req.body?.leadTimeDays || 3))));
  const notes = String(req.body?.notes || '').trim().slice(0, 600);

  if (unitPriceUgx < 500) {
    res.status(400).json({ error: 'Quoted unit price must be at least UGX 500.' });
    return;
  }

  const quote: RfqQuote = {
    id: makeId('qt'),
    sellerId: user.id,
    sellerName: user.shopName || user.name,
    unitPriceUgx,
    moq,
    leadTimeDays,
    notes,
    createdAt: new Date().toISOString(),
  };
  rfq.quotes.push(quote);
  rfq.status = 'quoted';
  rfq.updatedAt = new Date().toISOString();

  addNotification(db, {
    userId: rfq.buyerId,
    title: 'New supplier quotation received',
    body: `${quote.sellerName} quoted UGX ${unitPriceUgx.toLocaleString('en-UG')} per unit for ${rfq.productName}.`,
    type: 'rfq',
    linkPath: '/rfq',
  });
  saveDb(db);
  res.status(201).json({ rfq, quote });
});

marketplaceRouter.post('/rfqs/:id/accept/:quoteId', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const rfq = db.rfqs.find((r) => r.id === req.params.id);
  if (!rfq) {
    res.status(404).json({ error: 'RFQ not found.' });
    return;
  }
  if (rfq.buyerId !== user.id && user.role !== 'admin') {
    res.status(403).json({ error: 'Only the buyer who posted this RFQ can accept a quotation.' });
    return;
  }
  const quote = rfq.quotes.find((q) => q.id === req.params.quoteId);
  if (!quote) {
    res.status(404).json({ error: 'Quotation not found.' });
    return;
  }
  for (const q of rfq.quotes) q.accepted = q.id === quote.id;
  rfq.status = 'accepted';
  rfq.updatedAt = new Date().toISOString();

  addNotification(db, {
    userId: quote.sellerId,
    title: 'Your quotation was accepted',
    body: `${user.name} accepted your quote for ${rfq.productName} (${rfq.quantity} units).`,
    type: 'rfq',
    linkPath: '/rfq',
  });
  saveDb(db);
  res.json({ rfq });
});

// ==================== INTERNAL MESSAGING & NOTIFICATIONS ====================
marketplaceRouter.get('/messages', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const threads = db.messageThreads
    .filter((t) => user.role === 'admin' || t.participants.some((p) => p.userId === user.id))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const unreadCount = threads.filter((t) => t.unreadBy.includes(user.id)).length;
  res.json({ threads, unreadCount });
});

marketplaceRouter.post('/messages', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const text = String(req.body?.text || '').trim().slice(0, 1500);
  if (!text) {
    res.status(400).json({ error: 'Message text cannot be empty.' });
    return;
  }

  const now = new Date().toISOString();
  const threadId = req.body?.threadId ? String(req.body.threadId) : null;

  if (threadId) {
    const thread = db.messageThreads.find((t) => t.id === threadId);
    if (!thread) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    if (user.role !== 'admin' && !thread.participants.some((p) => p.userId === user.id)) {
      res.status(403).json({ error: 'You are not part of this conversation.' });
      return;
    }
    thread.messages.push({
      id: makeId('msg'),
      threadId: thread.id,
      senderId: user.id,
      senderName: user.shopName || user.name,
      senderRole: user.role,
      text,
      createdAt: now,
    });
    thread.updatedAt = now;
    thread.unreadBy = thread.participants.map((p) => p.userId).filter((id) => id !== user.id);
    for (const recipientId of thread.unreadBy) {
      addNotification(db, {
        userId: recipientId,
        title: `New message from ${user.shopName || user.name}`,
        body: text.slice(0, 90),
        type: 'message',
        linkPath: '/messages',
      });
    }
    saveDb(db);
    res.json({ thread });
    return;
  }

  const recipientId = String(req.body?.recipientId || '').trim();
  const recipient = db.users.find((u) => u.id === recipientId);
  if (!recipient) {
    res.status(404).json({ error: 'Recipient not found.' });
    return;
  }
  const subject = String(req.body?.subject || 'Marketplace Inquiry').trim().slice(0, 120);
  const productId = req.body?.productId ? String(req.body.productId) : null;
  const productName = req.body?.productName ? String(req.body.productName).slice(0, 120) : null;

  const newThreadId = makeId('thr');
  const thread = {
    id: newThreadId,
    subject,
    productId,
    productName,
    participants: [
      { userId: user.id, name: user.shopName || user.name, role: user.role },
      { userId: recipient.id, name: recipient.shopName || recipient.name, role: recipient.role },
    ],
    unreadBy: [recipient.id],
    messages: [
      {
        id: makeId('msg'),
        threadId: newThreadId,
        senderId: user.id,
        senderName: user.shopName || user.name,
        senderRole: user.role,
        text,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  db.messageThreads.unshift(thread);
  addNotification(db, {
    userId: recipient.id,
    title: `New inquiry: ${subject}`,
    body: text.slice(0, 90),
    type: 'message',
    linkPath: '/messages',
  });
  saveDb(db);
  res.status(201).json({ thread });
});

marketplaceRouter.post('/messages/:threadId/read', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const thread = db.messageThreads.find((t) => t.id === req.params.threadId);
  if (thread) {
    thread.unreadBy = thread.unreadBy.filter((id) => id !== user.id);
    saveDb(db);
  }
  res.json({ ok: true });
});

marketplaceRouter.get('/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  const items = db.notifications.filter((n) => n.userId === user.id).slice(0, 50);
  res.json({
    notifications: items,
    unreadCount: items.filter((n) => !n.read).length,
  });
});

marketplaceRouter.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  for (const n of db.notifications) {
    if (n.userId === user.id) n.read = true;
  }
  saveDb(db);
  res.json({ ok: true });
});

// ==================== COUPONS, COURIERS & SUPPORT TICKETS ====================
marketplaceRouter.get('/couriers', (_req: Request, res: Response) => {
  const db = getDb();
  res.json({ couriers: db.couriers.filter((c) => c.active) });
});

marketplaceRouter.post('/coupons/validate', (req: Request, res: Response) => {
  const db = getDb();
  const code = String(req.body?.code || '').trim().toUpperCase();
  const subtotalUgx = Math.max(0, Number(req.body?.subtotalUgx || 0));
  const coupon = db.coupons.find((c) => c.code.toUpperCase() === code && c.active);
  if (!coupon) {
    res.status(404).json({ error: 'Invalid or inactive coupon code.' });
    return;
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
    res.status(400).json({ error: 'This coupon code has expired.' });
    return;
  }
  if (subtotalUgx < coupon.minOrderUgx) {
    res.status(400).json({
      error: `Minimum order of UGX ${coupon.minOrderUgx.toLocaleString('en-UG')} required for ${coupon.code}.`,
    });
    return;
  }
  const discountUgx = Math.round((subtotalUgx * coupon.discountPercent) / 100);
  res.json({ coupon, discountUgx });
});

marketplaceRouter.post('/tickets', ticketLimiter, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const userName = String(req.body?.userName || req.user?.name || '').trim().slice(0, 100);
  const userEmail = String(req.body?.userEmail || req.user?.email || '').trim().slice(0, 120);
  const category = ['support', 'dispute', 'report_listing', 'refund'].includes(String(req.body?.category))
    ? (String(req.body.category) as SupportTicket['category'])
    : 'support';
  const subject = String(req.body?.subject || '').trim().slice(0, 140);
  const message = String(req.body?.message || '').trim().slice(0, 2000);
  const referenceId = req.body?.referenceId ? String(req.body.referenceId).slice(0, 100) : null;

  if (!userName || !userEmail || subject.length < 3 || message.length < 5) {
    res.status(400).json({ error: 'Provide your name, email, subject, and message details.' });
    return;
  }

  const now = new Date().toISOString();
  const ticket: SupportTicket = {
    id: makeId('tkt'),
    userId: req.user?.id || null,
    userName,
    userEmail,
    category,
    subject,
    referenceId,
    message,
    adminReply: null,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };
  db.tickets.unshift(ticket);
  saveDb(db);
  res.status(201).json({ ticket });
});

marketplaceRouter.get('/tickets/my', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.user!;
  res.json({ tickets: db.tickets.filter((t) => t.userId === user.id || t.userEmail === user.email) });
});

// ==================== SUPER ADMIN MODERATION, COUPONS, COURIERS, TICKETS & AUDIT ====================
marketplaceRouter.get('/admin/overview-extras', requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  const db = getDb();
  res.json({
    rfqs: db.rfqs,
    coupons: db.coupons,
    couriers: db.couriers,
    tickets: db.tickets,
    auditLogs: db.auditLogs.slice(0, 100),
  });
});

marketplaceRouter.put('/admin/users/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (typeof req.body?.suspended === 'boolean' && target.id !== req.user!.id) {
    target.suspended = req.body.suspended;
    if (target.role === 'seller') {
      target.sellerStatus = req.body.suspended ? 'suspended' : 'approved';
    }
  }
  if (typeof req.body?.verifiedBadge === 'boolean') {
    target.verifiedBadge = req.body.verifiedBadge;
  }
  if (['individual', 'business', 'wholesale'].includes(String(req.body?.accountType))) {
    target.accountType = req.body.accountType;
  }
  if (['customer', 'seller', 'admin'].includes(String(req.body?.role)) && target.id !== req.user!.id) {
    target.role = req.body.role;
  }
  addAuditLog(
    db,
    { id: req.user!.id, name: req.user!.name },
    'USER_UPDATED',
    target.email,
    `Updated user flags (suspended=${Boolean(target.suspended)}, verified=${Boolean(target.verifiedBadge)}, role=${target.role}).`,
  );
  saveDb(db);
  res.json({ user: sanitizeUser(target) });
});

marketplaceRouter.put('/admin/products/:id/moderate', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const product = db.products.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  if (['approved', 'pending', 'rejected'].includes(String(req.body?.approvalStatus))) {
    product.approvalStatus = req.body.approvalStatus;
  }
  if (typeof req.body?.isFlashSale === 'boolean') {
    product.isFlashSale = req.body.isFlashSale;
  }
  if (typeof req.body?.featured === 'boolean') {
    product.featured = req.body.featured;
  }
  product.updatedAt = new Date().toISOString();
  addAuditLog(
    db,
    { id: req.user!.id, name: req.user!.name },
    'PRODUCT_MODERATED',
    product.name,
    `Status=${product.approvalStatus}, flashSale=${Boolean(product.isFlashSale)}, featured=${product.featured}.`,
  );
  saveDb(db);
  res.json({ product });
});

marketplaceRouter.post('/admin/coupons', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  const discountPercent = Math.max(1, Math.min(80, Math.round(Number(req.body?.discountPercent || 0))));
  const minOrderUgx = Math.max(0, Math.round(Number(req.body?.minOrderUgx || 0)));
  if (!code || discountPercent < 1) {
    res.status(400).json({ error: 'Provide a valid coupon code and discount percentage.' });
    return;
  }
  if (db.coupons.some((c) => c.code === code)) {
    res.status(409).json({ error: 'A coupon with this code already exists.' });
    return;
  }
  const coupon: CouponCode = {
    id: makeId('cpn'),
    code,
    discountPercent,
    minOrderUgx,
    active: true,
    usageCount: 0,
    expiresAt: req.body?.expiresAt ? String(req.body.expiresAt) : null,
    createdAt: new Date().toISOString(),
  };
  db.coupons.unshift(coupon);
  addAuditLog(db, { id: req.user!.id, name: req.user!.name }, 'COUPON_CREATED', code, `${discountPercent}% off.`);
  saveDb(db);
  res.status(201).json({ coupon });
});

marketplaceRouter.delete('/admin/coupons/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  db.coupons = db.coupons.filter((c) => c.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

marketplaceRouter.post('/admin/couriers', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const name = String(req.body?.name || '').trim().slice(0, 100);
  const phone = String(req.body?.phone || '').trim().slice(0, 30);
  const coverageArea = String(req.body?.coverageArea || 'Uganda').trim().slice(0, 140);
  const baseFeeUgx = Math.max(0, Math.round(Number(req.body?.baseFeeUgx || 10000)));
  if (name.length < 2) {
    res.status(400).json({ error: 'Provide courier company name.' });
    return;
  }
  const courier: DeliveryCourier = {
    id: makeId('cour'),
    name,
    phone,
    coverageArea,
    baseFeeUgx,
    active: true,
    createdAt: new Date().toISOString(),
  };
  db.couriers.unshift(courier);
  addAuditLog(db, { id: req.user!.id, name: req.user!.name }, 'COURIER_ADDED', name, coverageArea);
  saveDb(db);
  res.status(201).json({ courier });
});

marketplaceRouter.delete('/admin/couriers/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  db.couriers = db.couriers.filter((c) => c.id !== req.params.id);
  saveDb(db);
  res.json({ ok: true });
});

marketplaceRouter.put('/admin/tickets/:id', requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const ticket = db.tickets.find((t) => t.id === req.params.id);
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  if (['open', 'in_progress', 'resolved'].includes(String(req.body?.status))) {
    ticket.status = req.body.status;
  }
  if (typeof req.body?.adminReply === 'string') {
    ticket.adminReply = req.body.adminReply.trim().slice(0, 1500);
  }
  ticket.updatedAt = new Date().toISOString();
  if (ticket.userId) {
    addNotification(db, {
      userId: ticket.userId,
      title: `Support ticket ${ticket.status}: ${ticket.subject}`,
      body: ticket.adminReply || 'Your ticket status was updated by the administrator.',
      type: 'system',
      linkPath: '/help',
    });
  }
  addAuditLog(db, { id: req.user!.id, name: req.user!.name }, 'TICKET_UPDATED', ticket.subject, `Status=${ticket.status}`);
  saveDb(db);
  res.json({ ticket });
});
