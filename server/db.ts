import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AuditLogEntry,
  BannerAd,
  Category,
  ContactMessage,
  CouponCode,
  DeliveryCourier,
  MarketplaceNotification,
  MessageThread,
  OrderRecord,
  OutboundNotificationLog,
  PaymentTransaction,
  PlatformSettings,
  Product,
  Review,
  RfqRequest,
  SubscriptionPlan,
  SupportTicket,
  UserRecord,
  WholesaleTier,
} from '../shared/types.ts';

export interface StoredUser extends UserRecord {
  passwordHash: string;
  passwordSalt: string;
  pinHash?: string;
  pinSalt?: string;
  failedLoginAttempts?: number;
  lockedUntil?: string | null;
}

export interface RecoveryCodeRecord {
  id: string;
  userId: string;
  purpose: 'password' | 'pin';
  codeHash: string;
  expiresAt: string;
  used: boolean;
  attempts: number;
  createdAt: string;
}

export interface DatabaseSchema {
  version: number;
  adminClaimed: boolean;
  users: StoredUser[];
  categories: Category[];
  products: Product[];
  reviews: Review[];
  orders: OrderRecord[];
  subscriptionPlans: SubscriptionPlan[];
  payments: PaymentTransaction[];
  processedWebhookEvents: string[];
  banners: BannerAd[];
  contactMessages: ContactMessage[];
  rfqs: RfqRequest[];
  messageThreads: MessageThread[];
  notifications: MarketplaceNotification[];
  outboundNotifications?: OutboundNotificationLog[];
  coupons: CouponCode[];
  couriers: DeliveryCourier[];
  tickets: SupportTicket[];
  auditLogs: AuditLogEntry[];
  recoveryCodes: RecoveryCodeRecord[];
  settings: PlatformSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'marketplace.json');

const HERO_IMG = '/src/assets/images/hero_marketplace_banner_1798386916786.jpg';
const PHONE_IMG = '/src/assets/images/prod_smartphone_pro_1798386917206.jpg';
const LAPTOP_IMG = '/src/assets/images/prod_laptop_ultrabook_1798386917181.jpg';
const HEADPHONES_IMG = '/src/assets/images/prod_headphones_wireless_1798386918243.jpg';
const POWERBANK_IMG = '/src/assets/images/prod_powerbank_charger_1798386917694.jpg';
const APPLIANCE_IMG = '/src/assets/images/prod_home_appliances_1798386918148.jpg';

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function buildDefaultWholesaleTiers(basePriceUgx: number): WholesaleTier[] {
  const safeBase = Math.max(500, Math.round(basePriceUgx));
  return [
    { minQty: 5, unitPriceUgx: Math.round((safeBase * 0.92) / 100) * 100 },
    { minQty: 20, unitPriceUgx: Math.round((safeBase * 0.85) / 100) * 100 },
    { minQty: 50, unitPriceUgx: Math.round((safeBase * 0.78) / 100) * 100 },
  ];
}

export function getEffectiveUnitPrice(
  product: Product,
  quantity: number,
  mode?: 'retail' | 'wholesale',
): { unitPriceUgx: number; isWholesale: boolean } {
  const tiers = Array.isArray(product.wholesaleTiers)
    ? [...product.wholesaleTiers].sort((a, b) => b.minQty - a.minQty)
    : [];
  const allowWholesale = product.sellingMode === 'wholesale' || product.sellingMode === 'both';
  if (allowWholesale && tiers.length > 0 && (mode === 'wholesale' || quantity >= (product.moq || 5))) {
    const matched = tiers.find((t) => quantity >= t.minQty);
    if (matched) {
      return { unitPriceUgx: matched.unitPriceUgx, isWholesale: true };
    }
  }
  return { unitPriceUgx: product.priceUgx, isWholesale: false };
}

export function addNotification(
  db: DatabaseSchema,
  params: Omit<MarketplaceNotification, 'id' | 'read' | 'createdAt'>,
): void {
  if (!Array.isArray(db.notifications)) db.notifications = [];
  db.notifications.unshift({
    id: makeId('ntf'),
    read: false,
    createdAt: new Date().toISOString(),
    ...params,
  });
  if (db.notifications.length > 400) {
    db.notifications = db.notifications.slice(0, 400);
  }
}

export function addAuditLog(
  db: DatabaseSchema,
  actor: { id?: string | null; name?: string } | null,
  action: string,
  target: string,
  details: string,
): void {
  if (!Array.isArray(db.auditLogs)) db.auditLogs = [];
  db.auditLogs.unshift({
    id: makeId('aud'),
    actorId: actor?.id || null,
    actorName: actor?.name || 'System',
    action,
    target,
    details,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

function buildExtraCategories(now: string): Category[] {
  return [
    {
      id: 'cat_fashion',
      slug: 'fashion-and-clothing',
      name: 'Fashion & Clothing',
      description: 'Men, women, and kids wear sourced locally and internationally.',
      icon: 'Package',
      createdBy: 'system',
      createdAt: now,
    },
    {
      id: 'cat_shoes',
      slug: 'shoes-and-footwear',
      name: 'Shoes & Footwear',
      description: 'Sneakers, office leather shoes, sandals, and wholesale bundles.',
      icon: 'Package',
      createdBy: 'system',
      createdAt: now,
    },
    {
      id: 'cat_beauty',
      slug: 'beauty-products',
      name: 'Beauty Products',
      description: 'Skincare, fragrances, haircare, and salon wholesale supplies.',
      icon: 'Package',
      createdBy: 'system',
      createdAt: now,
    },
    {
      id: 'cat_furniture',
      slug: 'furniture',
      name: 'Furniture',
      description: 'Home, office desks, ergonomic chairs, and storage fittings.',
      icon: 'Home',
      createdBy: 'system',
      createdAt: now,
    },
    {
      id: 'cat_automotive',
      slug: 'automotive-products',
      name: 'Automotive Products',
      description: 'Vehicle accessories, dash cams, tyres, chargers, and spare parts.',
      icon: 'Package',
      createdBy: 'system',
      createdAt: now,
    },
    {
      id: 'cat_agriculture',
      slug: 'agricultural-products',
      name: 'Agricultural Products',
      description: 'Solar pumps, farm tools, seeds, packaging, and bulk agri-supplies.',
      icon: 'Package',
      createdBy: 'system',
      createdAt: now,
    },
    {
      id: 'cat_industrial',
      slug: 'industrial-equipment',
      name: 'Industrial Equipment',
      description: 'Power tools, solar inverters, generators, and commercial machinery.',
      icon: 'Cpu',
      createdBy: 'system',
      createdAt: now,
    },
    {
      id: 'cat_wholesale',
      slug: 'wholesale-goods',
      name: 'Wholesale Goods',
      description: 'Carton lots, distributor stock, and bulk merchandise priced by MOQ.',
      icon: 'Package',
      createdBy: 'system',
      createdAt: now,
    },
  ];
}

function buildDefaultCouriers(now: string): DeliveryCourier[] {
  return [
    {
      id: 'cour_kampala_express',
      name: 'Kisakye Express Riders',
      phone: '256700000001',
      coverageArea: 'Kampala, Wakiso, Entebbe, Mukono',
      baseFeeUgx: 10000,
      active: true,
      createdAt: now,
    },
    {
      id: 'cour_upcountry',
      name: 'Uganda Parcel Link',
      phone: '256700000002',
      coverageArea: 'Jinja, Mbarara, Gulu, Mbale, Lira, Arua',
      baseFeeUgx: 18000,
      active: true,
      createdAt: now,
    },
  ];
}

function buildDefaultCoupons(now: string): CouponCode[] {
  return [
    {
      id: 'cpn_welcome5',
      code: 'KISAKYE5',
      discountPercent: 5,
      minOrderUgx: 50000,
      active: true,
      usageCount: 0,
      expiresAt: null,
      createdAt: now,
    },
  ];
}

function ensureMarketplaceV2(db: DatabaseSchema): boolean {
  let dirty = false;
  const now = new Date().toISOString();

  if (!Array.isArray(db.rfqs)) { db.rfqs = []; dirty = true; }
  if (!Array.isArray(db.messageThreads)) { db.messageThreads = []; dirty = true; }
  if (!Array.isArray(db.notifications)) { db.notifications = []; dirty = true; }
  if (!Array.isArray(db.outboundNotifications)) { db.outboundNotifications = []; dirty = true; }
  if (!Array.isArray(db.coupons)) { db.coupons = buildDefaultCoupons(now); dirty = true; }
  if (!Array.isArray(db.couriers)) { db.couriers = buildDefaultCouriers(now); dirty = true; }
  if (!Array.isArray(db.tickets)) { db.tickets = []; dirty = true; }
  if (!Array.isArray(db.auditLogs)) { db.auditLogs = []; dirty = true; }
  if (!Array.isArray(db.recoveryCodes)) { db.recoveryCodes = []; dirty = true; }

  // Ensure extra categories exist
  const extraCats = buildExtraCategories(now);
  for (const cat of extraCats) {
    if (!db.categories.some((c) => c.id === cat.id)) {
      db.categories.push(cat);
      dirty = true;
    }
  }

  // Upgrade products with wholesale/retail fields non-destructively
  for (const p of db.products) {
    if (!p.sellingMode) {
      p.sellingMode = 'both';
      dirty = true;
    }
    if (!p.moq || p.moq < 1) {
      p.moq = 5;
      dirty = true;
    }
    if (!Array.isArray(p.wholesaleTiers) || p.wholesaleTiers.length === 0) {
      p.wholesaleTiers = buildDefaultWholesaleTiers(p.priceUgx);
      dirty = true;
    }
    if (!p.approvalStatus) {
      p.approvalStatus = 'approved';
      dirty = true;
    }
    if (p.isFlashSale === undefined) {
      p.isFlashSale = Boolean(p.isSpecialOffer);
      dirty = true;
    }
    if (typeof p.views !== 'number') {
      p.views = 0;
      dirty = true;
    }
  }

  // Upgrade users with new fields non-destructively
  for (const u of db.users) {
    if (!u.country) { u.country = 'Uganda'; dirty = true; }
    if (!u.accountType) {
      u.accountType = u.role === 'seller' ? 'business' : 'individual';
      dirty = true;
    }
    if (!Array.isArray(u.followedSellers)) { u.followedSellers = []; dirty = true; }
    if (typeof u.loyaltyPoints !== 'number') { u.loyaltyPoints = 0; dirty = true; }
    if (u.role === 'seller' && u.sellerStatus === 'approved' && u.verifiedBadge === undefined) {
      u.verifiedBadge = true;
      dirty = true;
    }
    if (u.role === 'seller' && !u.sellingMode) {
      u.sellingMode = 'both';
      dirty = true;
    }
  }

  // Settings defaults
  if (db.settings.commissionPercent === undefined) {
    db.settings.commissionPercent = 5;
    dirty = true;
  }
  if (!db.settings.accentColor) {
    db.settings.accentColor = '#d97706';
    dirty = true;
  }
  if (db.settings.flashSaleEnabled === undefined) {
    db.settings.flashSaleEnabled = true;
    dirty = true;
  }

  if (db.version < 2) {
    db.version = 2;
    dirty = true;
  }

  return dirty;
}

function buildDefaultSellerPlans(now: string): SubscriptionPlan[] {
  return [
    {
      id: 'plan_seller_daily',
      code: 'SELLER_DAILY',
      name: 'Seller Daily',
      targetRole: 'seller',
      priceUgx: 1000,
      durationDays: 1,
      description: 'Quick 24-hour seller access to list items and receive Mobile Money orders.',
      features: [
        '24-hour active product publishing',
        'Dedicated shop storefront profile',
        'Order notifications & payment tracking',
        'Instant Ssentezo MoMo activation',
      ],
      active: true,
      updatedAt: now,
    },
    {
      id: 'plan_seller_weekly',
      code: 'SELLER_WEEKLY',
      name: 'Seller Weekly',
      targetRole: 'seller',
      priceUgx: 2500,
      durationDays: 7,
      description: 'Ideal for short promotions and weekly stock drops across Uganda.',
      features: [
        '7 days of active product publishing',
        'Dedicated shop storefront profile',
        'Order notifications & payment tracking',
        'Customer review management',
      ],
      active: true,
      updatedAt: now,
    },
    {
      id: 'plan_seller_monthly',
      code: 'SELLER_MONTHLY',
      name: 'Seller Monthly',
      targetRole: 'seller',
      priceUgx: 5000,
      durationDays: 30,
      description: 'Full 30-day access for independent merchants selling daily.',
      features: [
        '30 days of active product publishing',
        'Dedicated shop storefront profile',
        'Sales reports & payment tracking',
        'Automatic renewal reminders',
      ],
      active: true,
      updatedAt: now,
    },
    {
      id: 'plan_seller_yearly',
      code: 'SELLER_YEARLY',
      name: 'Seller Yearly',
      targetRole: 'seller',
      priceUgx: 30000,
      durationDays: 365,
      description: 'Best value for growing shops — save 50% compared to paying monthly.',
      features: [
        'Full 365 days of product publishing',
        'Dedicated shop storefront profile',
        'Sales reports & exportable analytics',
        'Priority merchant visibility',
      ],
      active: true,
      updatedAt: now,
    },
  ];
}

function buildSeedDatabase(): DatabaseSchema {
  const now = new Date().toISOString();
  const earlier = (daysAgo: number) =>
    new Date(Date.now() - daysAgo * 86400 * 1000).toISOString();

  const categories: Category[] = [
    {
      id: 'cat_phones',
      slug: 'phones-and-smartphones',
      name: 'Phones & Smartphones',
      description: '5G smartphones, dual-SIM Android devices, and flagship handsets.',
      icon: 'Smartphone',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_computers',
      slug: 'computers-and-laptops',
      name: 'Computers & Laptops',
      description: 'Business ultrabooks, student laptops, desktops, and monitors.',
      icon: 'Laptop',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_chargers',
      slug: 'chargers-and-cables',
      name: 'Chargers & Cables',
      description: 'GaN wall adapters, fast-charge Type-C cords, and car chargers.',
      icon: 'Cable',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_audio',
      slug: 'earphones-and-headphones',
      name: 'Earphones & Headphones',
      description: 'Active noise-canceling headphones, earbuds, and studio headsets.',
      icon: 'Headphones',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_storage',
      slug: 'memory-cards-and-flash-disks',
      name: 'Memory Cards & Flash Disks',
      description: 'High-speed microSD cards, USB 3.2 flash drives, and SSDs.',
      icon: 'HardDrive',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_powerbanks',
      slug: 'power-banks',
      name: 'Power Banks',
      description: 'High-capacity portable power packs built for reliable backup.',
      icon: 'BatteryCharging',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_protectors',
      slug: 'screen-protectors',
      name: 'Screen Protectors',
      description: 'Tempered glass shields, privacy films, and camera lens guards.',
      icon: 'ShieldCheck',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_electronics',
      slug: 'electronics',
      name: 'Electronics',
      description: 'Smart TVs, routers, solar inverters, and everyday tech.',
      icon: 'Cpu',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_appliances',
      slug: 'home-appliances',
      name: 'Home Appliances',
      description: 'Modern kitchen kettles, blenders, irons, and home essentials.',
      icon: 'Home',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_accessories',
      slug: 'accessories',
      name: 'Accessories',
      description: 'Laptop sleeves, phone cases, tripods, hubs, and stands.',
      icon: 'Watch',
      createdBy: 'system',
      createdAt: earlier(30),
    },
    {
      id: 'cat_other',
      slug: 'other-products',
      name: 'Other Products',
      description: 'Curated lifestyle finds and seasonal marketplace specials.',
      icon: 'Package',
      createdBy: 'system',
      createdAt: earlier(30),
    },
  ];

  // Note: Seeded seller accounts have random non-loginable hashes until claimed/created properly;
  // real seller accounts register via /become-seller or /auth.
  const makeLockedSecret = () => {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(crypto.randomBytes(32).toString('hex'), salt, 64).toString('hex');
    return { passwordSalt: salt, passwordHash: hash };
  };

  const users: StoredUser[] = [
    {
      id: 'seller_kisakye_official',
      name: 'Kisakye Official Store',
      email: 'official@kisakyedigital.ug',
      phone: '256772100200',
      role: 'seller',
      address: 'Kampala Road, Cham Towers Suite 204',
      city: 'Kampala',
      createdAt: earlier(120),
      wishlist: [],
      shopName: 'Kisakye Official Store',
      shopDescription:
        'Flagship first-party hardware and verified electronics stocked directly in Kampala with manufacturer warranty.',
      sellerStatus: 'approved',
      subscription: {
        planId: 'plan_seller_yearly',
        planName: 'Seller Yearly',
        targetRole: 'seller',
        status: 'active',
        startedAt: earlier(10),
        expiresAt: new Date(Date.now() + 355 * 86400 * 1000).toISOString(),
        lastPaymentRef: null,
      },
      ...makeLockedSecret(),
    },
    {
      id: 'seller_kampala_tech',
      name: 'David Ssemwogerere',
      email: 'store@kampalatechhub.ug',
      phone: '256701334455',
      role: 'seller',
      address: 'William Street, Pioneer Mall Floor 2',
      city: 'Kampala',
      createdAt: earlier(90),
      wishlist: [],
      shopName: 'Kampala Tech Hub',
      shopDescription:
        'Business laptops, accessories, and genuine charging solutions for students, creators, and offices.',
      sellerStatus: 'approved',
      subscription: {
        planId: 'plan_seller_monthly',
        planName: 'Seller Monthly',
        targetRole: 'seller',
        status: 'active',
        startedAt: earlier(5),
        expiresAt: new Date(Date.now() + 25 * 86400 * 1000).toISOString(),
        lastPaymentRef: null,
      },
      ...makeLockedSecret(),
    },
    {
      id: 'seller_nile_home',
      name: 'Grace Namukasa',
      email: 'hello@nilehomeessentials.ug',
      phone: '256782556677',
      role: 'seller',
      address: 'Jinja Main Street, Plot 18',
      city: 'Jinja',
      createdAt: earlier(60),
      wishlist: [],
      shopName: 'Nile Home & Audio',
      shopDescription:
        'Modern kitchen appliances, audio gear, and dependable everyday electronics with countrywide delivery.',
      sellerStatus: 'approved',
      subscription: {
        planId: 'plan_seller_monthly',
        planName: 'Seller Monthly',
        targetRole: 'seller',
        status: 'active',
        startedAt: earlier(8),
        expiresAt: new Date(Date.now() + 22 * 86400 * 1000).toISOString(),
        lastPaymentRef: null,
      },
      ...makeLockedSecret(),
    },
  ];

  const rawProducts: Omit<Product, 'sellingMode' | 'moq' | 'wholesaleTiers' | 'approvalStatus'>[] = [
    {
      id: 'prod_01',
      sku: 'KDM-PHN-001',
      name: 'Titan Pro 5G Smartphone (256GB)',
      slug: 'titan-pro-5g-smartphone-256gb',
      categoryId: 'cat_phones',
      categoryName: 'Phones & Smartphones',
      sellerId: 'seller_kisakye_official',
      sellerName: 'Kisakye Official Store',
      isOfficialStore: true,
      priceUgx: 3450000,
      compareAtPriceUgx: 3750000,
      stock: 14,
      description:
        'Deep cobalt titanium frame with a 6.7-inch 120Hz OLED display, dual-SIM 5G support across MTN and Airtel Uganda, triple-lens camera array, and all-day battery capacity. Backed by a 12-month warranty from Kisakye Official Store.',
      specs: [
        '256GB Storage · 8GB RAM',
        '6.7" Super OLED 120Hz Display',
        'Dual Nano-SIM + eSIM (5G Ready)',
        '5000mAh Battery · 45W Fast Charge',
        '12-Month Local Warranty',
      ],
      images: [PHONE_IMG, HERO_IMG],
      featured: true,
      isNewArrival: true,
      isSpecialOffer: true,
      condition: 'Brand New',
      ratingAvg: 4.9,
      reviewCount: 2,
      createdAt: earlier(4),
      updatedAt: earlier(1),
    },
    {
      id: 'prod_02',
      sku: 'KDM-LAP-002',
      name: 'AeroBook 14 Ultrabook (Core i7 · 16GB)',
      slug: 'aerobook-14-ultrabook-i7-16gb',
      categoryId: 'cat_computers',
      categoryName: 'Computers & Laptops',
      sellerId: 'seller_kisakye_official',
      sellerName: 'Kisakye Official Store',
      isOfficialStore: true,
      priceUgx: 3890000,
      compareAtPriceUgx: 4200000,
      stock: 9,
      description:
        'Slim brushed aluminum laptop engineered for speed and portability. Features a crisp matte anti-glare display, backlit keyboard, Thunderbolt USB-C ports, and up to 14 hours of unplugged productivity.',
      specs: [
        'Intel Core i7 13th Gen · 16GB DDR5',
        '512GB NVMe PCIe Gen 4 SSD',
        '14" 2.2K Anti-Glare IPS Display',
        'Weight: 1.28 kg · Aluminum Unibody',
        'Free Laptop Sleeve Included',
      ],
      images: [LAPTOP_IMG, HERO_IMG],
      featured: true,
      isNewArrival: true,
      isSpecialOffer: false,
      condition: 'Brand New',
      ratingAvg: 4.8,
      reviewCount: 1,
      createdAt: earlier(6),
      updatedAt: earlier(2),
    },
    {
      id: 'prod_03',
      sku: 'KDM-AUD-003',
      name: 'StudioPulse ANC Wireless Headphones',
      slug: 'studiopulse-anc-wireless-headphones',
      categoryId: 'cat_audio',
      categoryName: 'Earphones & Headphones',
      sellerId: 'seller_nile_home',
      sellerName: 'Nile Home & Audio',
      isOfficialStore: false,
      priceUgx: 420000,
      compareAtPriceUgx: 495000,
      stock: 22,
      description:
        'Balanced over-ear studio acoustics wrapped in matte navy leatherette cushions. Active noise cancellation blocks traffic and office chatter while multipoint Bluetooth switches cleanly between phone and laptop.',
      specs: [
        'Hybrid Active Noise Cancellation',
        '42 Hours Playback (ANC Off)',
        'USB-C Quick Charge (10m = 5h)',
        'Dual-Device Bluetooth 5.3',
      ],
      images: [HEADPHONES_IMG],
      featured: true,
      isNewArrival: false,
      isSpecialOffer: true,
      condition: 'Brand New',
      ratingAvg: 4.7,
      reviewCount: 1,
      createdAt: earlier(12),
      updatedAt: earlier(3),
    },
    {
      id: 'prod_04',
      sku: 'KDM-PWR-004',
      name: '65W GaN Charger + 20,000mAh Power Bank Kit',
      slug: '65w-gan-charger-power-bank-kit',
      categoryId: 'cat_powerbanks',
      categoryName: 'Power Banks',
      sellerId: 'seller_kampala_tech',
      sellerName: 'Kampala Tech Hub',
      isOfficialStore: false,
      priceUgx: 245000,
      compareAtPriceUgx: 290000,
      stock: 38,
      description:
        'Complete travel power bundle combining a high-capacity 20,000mAh matte white power bank, dual-port 65W GaN wall charger, and a 2-meter braided USB-C cable capable of powering phones, tablets, and ultrabooks.',
      specs: [
        '20,000mAh Lithium-Polymer Core',
        '65W PD 3.0 GaN Wall Adapter',
        '2m Nylon-Braided 100W USB-C Cable',
        'Surge & Thermal Protection',
      ],
      images: [POWERBANK_IMG],
      featured: true,
      isNewArrival: true,
      isSpecialOffer: true,
      condition: 'Brand New',
      ratingAvg: 4.9,
      reviewCount: 1,
      createdAt: earlier(3),
      updatedAt: earlier(1),
    },
    {
      id: 'prod_05',
      sku: 'KDM-HOM-005',
      name: 'Nordic Smart Kettle & Brewer Set',
      slug: 'nordic-smart-kettle-brewer-set',
      categoryId: 'cat_appliances',
      categoryName: 'Home Appliances',
      sellerId: 'seller_nile_home',
      sellerName: 'Nile Home & Audio',
      isOfficialStore: false,
      priceUgx: 560000,
      compareAtPriceUgx: 640000,
      stock: 11,
      description:
        'Precision temperature-control matte white gooseneck electric kettle paired with a brushed stainless steel countertop coffee & tea station. Engineered for low wattage efficiency and modern Ugandan kitchens.',
      specs: [
        '1.0L Food-Grade Stainless Kettle',
        'Digital Temp Hold (40°C – 100°C)',
        'UK 3-Pin Standard Plug (220–240V)',
        'Auto Boil-Dry Safety Shutoff',
      ],
      images: [APPLIANCE_IMG],
      featured: true,
      isNewArrival: false,
      isSpecialOffer: true,
      condition: 'Brand New',
      ratingAvg: 5.0,
      reviewCount: 1,
      createdAt: earlier(15),
      updatedAt: earlier(4),
    },
    {
      id: 'prod_06',
      sku: 'KDM-CHG-006',
      name: 'FastCharge 100W Braided Cable Pack (2m)',
      slug: 'fastcharge-100w-braided-cable-pack',
      categoryId: 'cat_chargers',
      categoryName: 'Chargers & Cables',
      sellerId: 'seller_kampala_tech',
      sellerName: 'Kampala Tech Hub',
      isOfficialStore: false,
      priceUgx: 65000,
      stock: 60,
      description:
        'Reinforced dual-USB-C fast-charging cable kit built to withstand heavy daily bending. Supports Power Delivery up to 100W for laptops, tablets, and flagship smartphones.',
      specs: [
        '100W E-Marker Smart Chip',
        '480Mbps Data Sync',
        'Reinforced Aluminum Connectors',
        'Length: 2 Meters (White)',
      ],
      images: [POWERBANK_IMG],
      featured: false,
      isNewArrival: true,
      isSpecialOffer: false,
      condition: 'Brand New',
      ratingAvg: 4.6,
      reviewCount: 0,
      createdAt: earlier(2),
      updatedAt: earlier(1),
    },
    {
      id: 'prod_07',
      sku: 'KDM-STR-007',
      name: 'UltraSpeed 256GB microSDXC Card + Reader',
      slug: 'ultraspeed-256gb-microsdxc-card',
      categoryId: 'cat_storage',
      categoryName: 'Memory Cards & Flash Disks',
      sellerId: 'seller_kampala_tech',
      sellerName: 'Kampala Tech Hub',
      isOfficialStore: false,
      priceUgx: 118000,
      compareAtPriceUgx: 140000,
      stock: 44,
      description:
        'Expand smartphone, camera, or drone storage with reliable A2-rated 256GB microSD memory supporting smooth 4K video recording and rapid app loading.',
      specs: [
        '256GB Capacity · Class 10 / U3 / V30',
        'Up to 170MB/s Read Speed',
        'Shock, Water & X-Ray Proof',
        'Includes SD Adapter',
      ],
      images: [],
      visualKey: 'storage',
      featured: false,
      isNewArrival: true,
      isSpecialOffer: true,
      condition: 'Brand New',
      ratingAvg: 4.8,
      reviewCount: 0,
      createdAt: earlier(5),
      updatedAt: earlier(2),
    },
    {
      id: 'prod_08',
      sku: 'KDM-SCR-008',
      name: 'Sapphire Matte Privacy Screen Protector (2-Pack)',
      slug: 'sapphire-matte-privacy-screen-protector',
      categoryId: 'cat_protectors',
      categoryName: 'Screen Protectors',
      sellerId: 'seller_kisakye_official',
      sellerName: 'Kisakye Official Store',
      isOfficialStore: true,
      priceUgx: 42000,
      stock: 95,
      description:
        '9H hardened tempered glass with a 28-degree anti-spy filter and oleophobic anti-fingerprint finish. Comes with a snap-on alignment frame for bubble-free installation at home.',
      specs: [
        '9H Scratch-Resistant Tempered Glass',
        '28° Side-Angle Privacy Tint',
        'Oleophobic Smudge Coating',
        '2 Shields + Cleaning Kit',
      ],
      images: [],
      visualKey: 'protector',
      featured: false,
      isNewArrival: false,
      isSpecialOffer: false,
      condition: 'Brand New',
      ratingAvg: 4.7,
      reviewCount: 0,
      createdAt: earlier(14),
      updatedAt: earlier(4),
    },
    {
      id: 'prod_09',
      sku: 'KDM-ELC-009',
      name: 'Dual-Band Wi-Fi 6 Gigabit Mesh Router',
      slug: 'dual-band-wifi-6-gigabit-mesh-router',
      categoryId: 'cat_electronics',
      categoryName: 'Electronics',
      sellerId: 'seller_kisakye_official',
      sellerName: 'Kisakye Official Store',
      isOfficialStore: true,
      priceUgx: 310000,
      compareAtPriceUgx: 355000,
      stock: 18,
      description:
        'Upgrade home or office internet with AX3000 dual-band Wi-Fi 6 throughput, strong wall penetration, and effortless setup compatible with fiber and 4G/5G ISP modems in Uganda.',
      specs: [
        'AX3000 Speed (Up to 2976 Mbps)',
        '4 High-Gain External Antennas',
        'Gigabit WAN + 3 LAN Ports',
        'WPA3 Network Security',
      ],
      images: [],
      visualKey: 'electronics',
      featured: true,
      isNewArrival: true,
      isSpecialOffer: false,
      condition: 'Brand New',
      ratingAvg: 4.9,
      reviewCount: 0,
      createdAt: earlier(7),
      updatedAt: earlier(1),
    },
    {
      id: 'prod_10',
      sku: 'KDM-ACC-010',
      name: '7-in-1 Aluminum USB-C Hub & Stand',
      slug: '7-in-1-aluminum-usb-c-hub-stand',
      categoryId: 'cat_accessories',
      categoryName: 'Accessories',
      sellerId: 'seller_kampala_tech',
      sellerName: 'Kampala Tech Hub',
      isOfficialStore: false,
      priceUgx: 135000,
      stock: 27,
      description:
        'Anodized aluminum adapter adding 4K HDMI, Gigabit Ethernet, SD/microSD readers, dual USB 3.0 ports, and 100W pass-through charging to any USB-C laptop or tablet.',
      specs: [
        '4K@60Hz HDMI Output',
        '100W PD Pass-Through Port',
        'SD + microSD Simultaneous Read',
        'Machined Alloy Cooling Shell',
      ],
      images: [],
      visualKey: 'accessory',
      featured: false,
      isNewArrival: false,
      isSpecialOffer: false,
      condition: 'Brand New',
      ratingAvg: 4.6,
      reviewCount: 0,
      createdAt: earlier(18),
      updatedAt: earlier(6),
    },
    {
      id: 'prod_11',
      sku: 'KDM-PHN-011',
      name: 'Galaxy Edge S-Series (128GB · Blue)',
      slug: 'galaxy-edge-s-series-128gb-blue',
      categoryId: 'cat_phones',
      categoryName: 'Phones & Smartphones',
      sellerId: 'seller_kisakye_official',
      sellerName: 'Kisakye Official Store',
      isOfficialStore: true,
      priceUgx: 2150000,
      compareAtPriceUgx: 2400000,
      stock: 16,
      description:
        'Compact flagship smartphone featuring IP68 water resistance, sharp telephoto optics, and seamless compatibility with Ugandan 4G/5G networks.',
      specs: [
        '128GB Storage · 8GB RAM',
        '6.2" Dynamic AMOLED 120Hz',
        'IP68 Water & Dust Resistance',
        'Wireless Charging Support',
      ],
      images: [PHONE_IMG],
      featured: false,
      isNewArrival: false,
      isSpecialOffer: true,
      condition: 'Brand New',
      ratingAvg: 4.8,
      reviewCount: 0,
      createdAt: earlier(20),
      updatedAt: earlier(5),
    },
    {
      id: 'prod_12',
      sku: 'KDM-OTH-012',
      name: 'Smart LED Desk Lamp with Wireless Pad',
      slug: 'smart-led-desk-lamp-wireless-pad',
      categoryId: 'cat_other',
      categoryName: 'Other Products',
      sellerId: 'seller_nile_home',
      sellerName: 'Nile Home & Audio',
      isOfficialStore: false,
      priceUgx: 145000,
      stock: 19,
      description:
        'Flicker-free adjustable color temperature study lamp with an integrated 15W Qi wireless charging base for smartphones and earbuds.',
      specs: [
        '3 Color Temps (3000K – 6000K)',
        'Built-in 15W Qi Wireless Pad',
        'Stepless Touch Dimmer',
        'USB-A Auxiliary Output',
      ],
      images: [],
      visualKey: 'other',
      featured: false,
      isNewArrival: true,
      isSpecialOffer: false,
      condition: 'Brand New',
      ratingAvg: 4.7,
      reviewCount: 0,
      createdAt: earlier(3),
      updatedAt: earlier(1),
    },
  ];

  const products: Product[] = rawProducts.map((p, idx) => ({
    ...p,
    sellingMode: 'both',
    moq: 5,
    wholesaleTiers: buildDefaultWholesaleTiers(p.priceUgx),
    approvalStatus: 'approved',
    isFlashSale: idx < 4 || p.isSpecialOffer,
  }));

  const reviews: Review[] = [
    {
      id: 'rev_01',
      productId: 'prod_01',
      productName: 'Titan Pro 5G Smartphone (256GB)',
      sellerId: 'seller_kisakye_official',
      userId: 'buyer_seed_1',
      userName: 'Brian Okello · Ntinda',
      rating: 5,
      comment:
        'Delivered in Ntinda the same afternoon I paid via MTN MoMo. Sealed box and genuine warranty card inside.',
      createdAt: earlier(2),
    },
    {
      id: 'rev_02',
      productId: 'prod_01',
      productName: 'Titan Pro 5G Smartphone (256GB)',
      sellerId: 'seller_kisakye_official',
      userId: 'buyer_seed_2',
      userName: 'Prossy Nabirye · Entebbe',
      rating: 5,
      comment:
        'Battery comfortably lasts me a full workday on 5G and camera clarity is remarkably sharp.',
      createdAt: earlier(1),
    },
    {
      id: 'rev_03',
      productId: 'prod_02',
      productName: 'AeroBook 14 Ultrabook (Core i7 · 16GB)',
      sellerId: 'seller_kisakye_official',
      userId: 'buyer_seed_3',
      userName: 'Samuel Kato · Nakasero',
      rating: 5,
      comment:
        'Clean aluminum build, ultra quiet fan, and fast delivery with an accurate UGX receipt.',
      createdAt: earlier(4),
    },
    {
      id: 'rev_04',
      productId: 'prod_03',
      productName: 'StudioPulse ANC Wireless Headphones',
      sellerId: 'seller_nile_home',
      userId: 'buyer_seed_4',
      userName: 'Amina Nalule · Kololo',
      rating: 5,
      comment:
        'Noise cancellation makes remote calls clear even during Kampala rush hour.',
      createdAt: earlier(5),
    },
    {
      id: 'rev_05',
      productId: 'prod_04',
      productName: '65W GaN Charger + 20,000mAh Power Bank Kit',
      sellerId: 'seller_kampala_tech',
      userId: 'buyer_seed_5',
      userName: 'Isaac Tumusiime · Mbarara',
      rating: 5,
      comment:
        'Charges both my laptop and phone without overheating. Paid easily with Airtel Money.',
      createdAt: earlier(2),
    },
    {
      id: 'rev_06',
      productId: 'prod_05',
      productName: 'Nordic Smart Kettle & Brewer Set',
      sellerId: 'seller_nile_home',
      userId: 'buyer_seed_6',
      userName: 'Harriet Akello · Muyenga',
      rating: 5,
      comment:
        'Minimalist white finish looks great on the counter and heats water very quickly.',
      createdAt: earlier(6),
    },
  ];

  const subscriptionPlans: SubscriptionPlan[] = [
    {
      id: 'plan_customer_plus',
      code: 'CUSTOMER_PLUS_MONTHLY',
      name: 'Customer Plus Monthly',
      targetRole: 'customer',
      priceUgx: 15000,
      durationDays: 30,
      description: 'Save on Kampala delivery fees and unlock member-only weekly price drops.',
      features: [
        'Free standard Kampala delivery on orders above UGX 150,000',
        'Early access to Special Offers & New Arrivals',
        'Priority WhatsApp & order tracking support',
        'Automatic monthly renewal reminders',
      ],
      active: true,
      updatedAt: now,
    },
    ...buildDefaultSellerPlans(now),
  ];

  const banners: BannerAd[] = [
    {
      id: 'banner_hero_main',
      title: 'Modern tech & everyday essentials across Uganda.',
      subtitle:
        'Shop verified smartphones, laptops, audio, and home appliances priced in UGX with instant MTN and Airtel Mobile Money checkout.',
      ctaLabel: 'Shop Collection',
      targetPath: '/shop',
      active: true,
      placement: 'hero',
      updatedAt: now,
    },
    {
      id: 'banner_strip_momo',
      title: 'Free Kampala delivery on orders over UGX 300,000 · Pay securely with MTN & Airtel Money via Ssentezo.',
      subtitle: 'Move with the Generation.',
      ctaLabel: 'View Offers',
      targetPath: '/shop?filter=offers',
      active: true,
      placement: 'strip',
      updatedAt: now,
    },
  ];

  const settings: PlatformSettings = {
    siteName: 'Kisakye Digital Marketplace',
    slogan: 'Move with the Generation.',
    country: 'Uganda',
    currency: 'UGX',
    supportEmail: 'support@kisakyedigital.ug',
    supportPhone: '+256 700 000 000',
    whatsappNumber: process.env.WHATSAPP_NUMBER || '256700000000',
    kampalaAddress: 'Plot 24, Kampala Road, Suite 204, Kampala, Uganda',
    defaultDeliveryFeeUgx: 10000,
    freeDeliveryThresholdUgx: 300000,
    aboutHeadline: 'Built for Uganda’s next generation of digital commerce.',
    aboutBody:
      'Kisakye Digital Marketplace brings together trusted first-party stock and verified independent sellers across Uganda in one fast, transparent platform. Every listing is priced clearly in Uganda Shillings (UGX), backed by real MTN and Airtel Mobile Money checkout through Ssentezo, countrywide delivery coordination, and responsive WhatsApp support.',
    privacyUpdatedAt: '2026-12-01',
    termsUpdatedAt: '2026-12-01',
  };

  const seed: DatabaseSchema = {
    version: 2,
    adminClaimed: false,
    users,
    categories,
    products,
    reviews,
    orders: [],
    subscriptionPlans,
    payments: [],
    processedWebhookEvents: [],
    banners,
    contactMessages: [],
    rfqs: [],
    messageThreads: [],
    notifications: [],
    outboundNotifications: [],
    coupons: buildDefaultCoupons(now),
    couriers: buildDefaultCouriers(now),
    tickets: [],
    auditLogs: [],
    recoveryCodes: [],
    settings,
  };
  ensureMarketplaceV2(seed);
  return seed;
}

let cachedDb: DatabaseSchema | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getDb(): DatabaseSchema {
  if (cachedDb) {
    return cachedDb;
  }
  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.categories)) {
        // Ensure new fields exist on upgrade
        if (!Array.isArray(parsed.processedWebhookEvents)) {
          parsed.processedWebhookEvents = [];
        }
        if (typeof parsed.adminClaimed !== 'boolean') {
          parsed.adminClaimed = parsed.users.some((u) => u.role === 'admin');
        }
        const hasNewSellerPlans = ['plan_seller_daily', 'plan_seller_weekly', 'plan_seller_monthly', 'plan_seller_yearly'].every(
          (id) => parsed.subscriptionPlans.some((p) => p.id === id),
        );
        const hasLegacySellerPlans = parsed.subscriptionPlans.some(
          (p) => p.id === 'plan_seller_starter' || p.id === 'plan_seller_pro',
        );
        if (!hasNewSellerPlans && hasLegacySellerPlans) {
          const customerPlans = parsed.subscriptionPlans.filter((p) => p.targetRole !== 'seller');
          parsed.subscriptionPlans = [...customerPlans, ...buildDefaultSellerPlans(new Date().toISOString())];
          for (const u of parsed.users) {
            if (u.subscription.planId === 'plan_seller_pro') {
              u.subscription.planId = 'plan_seller_yearly';
              u.subscription.planName = 'Seller Yearly';
            } else if (u.subscription.planId === 'plan_seller_starter') {
              u.subscription.planId = 'plan_seller_monthly';
              u.subscription.planName = 'Seller Monthly';
            }
          }
          ensureMarketplaceV2(parsed);
          cachedDb = parsed;
          saveDb(parsed);
          return cachedDb;
        }
        if (ensureMarketplaceV2(parsed)) {
          cachedDb = parsed;
          saveDb(parsed);
          return cachedDb;
        }
        cachedDb = parsed;
        return cachedDb;
      }
    } catch (err) {
      console.error('Failed to read marketplace database, recreating seed:', err);
    }
  }
  cachedDb = buildSeedDatabase();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: DatabaseSchema = getDb()): void {
  ensureDataDir();
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
  cachedDb = db;
}

export function exportSanitizedBackup(): Record<string, unknown> {
  const db = getDb();
  return {
    exportedAt: new Date().toISOString(),
    version: db.version,
    categories: db.categories,
    products: db.products,
    reviews: db.reviews,
    orders: db.orders,
    subscriptionPlans: db.subscriptionPlans,
    payments: db.payments.map(({ rawStatusPayload: _raw, ...rest }) => rest),
    banners: db.banners,
    contactMessages: db.contactMessages,
    rfqs: db.rfqs,
    coupons: db.coupons,
    couriers: db.couriers,
    tickets: db.tickets,
    auditLogs: db.auditLogs,
    settings: db.settings,
    users: db.users.map(
      ({
        passwordHash: _ph,
        passwordSalt: _ps,
        pinHash: _pih,
        pinSalt: _pis,
        failedLoginAttempts: _fl,
        lockedUntil: _lu,
        ...publicUser
      }) => publicUser,
    ),
  };
}
