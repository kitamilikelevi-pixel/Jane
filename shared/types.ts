export type UserRole = 'customer' | 'seller' | 'admin';

export type AccountType = 'individual' | 'business' | 'wholesale';

export type SellingMode = 'retail' | 'wholesale' | 'both';

export type SellerApprovalStatus = 'none' | 'pending' | 'approved' | 'rejected' | 'suspended';

export type SubscriptionStatus = 'none' | 'pending' | 'active' | 'expired';

export type PaymentNetwork = 'MTN' | 'AIRTEL' | 'UNKNOWN';

export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED';

export type ProductApprovalStatus = 'approved' | 'pending' | 'rejected';

export type OrderStatus =
  | 'awaiting_payment'
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'ready_for_shipping'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refund_requested'
  | 'refunded'
  | 'suspended'
  | 'disputed';

export interface WholesaleTier {
  minQty: number;
  unitPriceUgx: number;
}

export interface UserSubscription {
  planId: string | null;
  planName: string | null;
  targetRole: 'customer' | 'seller' | null;
  status: SubscriptionStatus;
  startedAt: string | null;
  expiresAt: string | null;
  lastPaymentRef: string | null;
}

export interface UserRecord {
  id: string;
  name: string;
  username?: string;
  email: string;
  phone: string;
  role: UserRole;
  accountType?: AccountType;
  country?: string;
  address: string;
  city: string;
  createdAt: string;
  wishlist: string[];
  followedSellers?: string[];
  loyaltyPoints?: number;
  shopName?: string;
  shopDescription?: string;
  shopLogo?: string;
  shopBanner?: string;
  sellingMode?: SellingMode;
  sellerStatus: SellerApprovalStatus;
  verifiedBadge?: boolean;
  sellerNotes?: string;
  suspended?: boolean;
  hasPin?: boolean;
  twoFactorEnabled?: boolean;
  adminPermissions?: string[];
  subscription: UserSubscription;
}

export interface PublicSeller {
  id: string;
  name: string;
  shopName: string;
  shopDescription: string;
  shopLogo?: string;
  shopBanner?: string;
  city: string;
  country?: string;
  sellingMode: SellingMode;
  verified: boolean;
  productCount: number;
  wholesaleCount: number;
  retailCount: number;
  followersCount: number;
  joinedAt: string;
  rating: number;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  createdBy: string;
  createdAt: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  sellerId: string;
  sellerName: string;
  isOfficialStore: boolean;
  priceUgx: number;
  compareAtPriceUgx?: number;
  sellingMode: SellingMode;
  moq: number;
  wholesaleTiers: WholesaleTier[];
  approvalStatus: ProductApprovalStatus;
  isFlashSale?: boolean;
  videoUrl?: string;
  stock: number;
  description: string;
  specs: string[];
  images: string[];
  visualKey?: string;
  featured: boolean;
  isNewArrival: boolean;
  isSpecialOffer: boolean;
  condition: 'Brand New' | 'Refurbished' | 'Used';
  ratingAvg: number;
  reviewCount: number;
  views?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  productId: string;
  productName: string;
  sellerId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  image: string;
  visualKey?: string;
  sellerId: string;
  sellerName: string;
  unitPriceUgx: number;
  quantity: number;
  lineTotalUgx: number;
  isWholesale?: boolean;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryCity: string;
  courierName?: string;
  notes: string;
  orderType?: 'retail' | 'wholesale' | 'mixed';
  items: OrderItem[];
  subtotalUgx: number;
  discountUgx?: number;
  couponCode?: string | null;
  deliveryFeeUgx: number;
  totalUgx: number;
  paymentMethod: 'SSENTEZO_MOMO' | 'WHATSAPP_ORDER';
  paymentNetwork?: PaymentNetwork;
  paymentMsisdn?: string;
  paymentStatus: PaymentStatus;
  externalReference: string | null;
  ssentezoWalletReference?: string | null;
  financialTransactionId?: string | null;
  status: OrderStatus;
  trackingNumber?: string | null;
  deliveryAssignedTo?: string | null;
  sellerAccepted?: boolean;
  stockDeducted?: boolean;
  clientRequestId?: string | null;
  customerConfirmedDelivery?: boolean;
  refundStatus?: 'none' | 'requested' | 'approved' | 'rejected';
  refundReason?: string | null;
  disputeStatus?: 'none' | 'open' | 'resolved';
  disputeReason?: string | null;
  disputeResolution?: string | null;
  receiptNumber?: string;
  statusHistory: { status: OrderStatus; label: string; at: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  targetRole: 'customer' | 'seller';
  priceUgx: number;
  durationDays: number;
  description: string;
  features: string[];
  active: boolean;
  updatedAt: string;
}

export interface PaymentTransaction {
  id: string;
  externalReference: string;
  purpose: 'order' | 'subscription' | 'payout';
  targetId: string;
  userId: string | null;
  payerName: string;
  payerEmail: string;
  msisdn: string;
  network: PaymentNetwork;
  amountUgx: number;
  currency: 'UGX';
  reason: string;
  status: PaymentStatus;
  ssentezoWalletReference: string | null;
  financialTransactionId: string | null;
  gatewayMessage: string | null;
  rawStatusPayload?: Record<string, unknown> | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BannerAd {
  id: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetPath: string;
  active: boolean;
  placement: 'hero' | 'strip';
  updatedAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'new' | 'read' | 'resolved';
  createdAt: string;
}

export interface RfqQuote {
  id: string;
  sellerId: string;
  sellerName: string;
  unitPriceUgx: number;
  moq: number;
  leadTimeDays: number;
  notes: string;
  createdAt: string;
  accepted?: boolean;
}

export interface RfqRequest {
  id: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  productId?: string | null;
  productName: string;
  categoryName: string;
  quantity: number;
  targetUnitPriceUgx?: number | null;
  deliveryCity: string;
  sampleRequested: boolean;
  details: string;
  status: 'open' | 'quoted' | 'accepted' | 'closed';
  quotes: RfqQuote[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt: string;
}

export interface MessageThread {
  id: string;
  subject: string;
  productId?: string | null;
  productName?: string | null;
  participants: { userId: string; name: string; role: UserRole }[];
  unreadBy: string[];
  messages: ChatMessage[];
  updatedAt: string;
  createdAt: string;
}

export interface MarketplaceNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: 'order' | 'rfq' | 'message' | 'subscription' | 'security' | 'system';
  linkPath?: string;
  read: boolean;
  createdAt: string;
}

export interface OutboundNotificationLog {
  id: string;
  orderId: string;
  orderNumber: string;
  channel: 'email' | 'sms' | 'whatsapp';
  audience?: 'customer' | 'seller' | 'admin' | 'delivery' | 'all' | string;
  recipient: string;
  event: 'order_placed' | 'payment_confirmed' | 'status_updated' | string;
  provider: string;
  status: 'sent' | 'not_configured' | 'failed' | 'skipped' | 'queued';
  messagePreview: string;
  error?: string | null;
  createdAt: string;
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappFutureEnabled?: boolean;
  orderUpdates: boolean;
  rfqQuotes: boolean;
  messages: boolean;
  subscriptions: boolean;
  announcements: boolean;
  promotions: boolean;
}

export interface NotificationTemplate {
  id: string;
  eventKey: string;
  label: string;
  audience: string;
  subject: string;
  emailBody: string;
  smsBody: string;
  mandatory?: boolean;
  active: boolean;
  updatedAt?: string;
}

export interface AdminAnnouncement {
  id: string;
  title: string;
  body: string;
  audience: string;
  channels: string[];
  recipientCount: number;
  createdAt: string;
}

export interface CouponCode {
  id: string;
  code: string;
  discountPercent: number;
  minOrderUgx: number;
  active: boolean;
  usageCount: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface DeliveryCourier {
  id: string;
  name: string;
  phone: string;
  coverageArea: string;
  baseFeeUgx: number;
  active: boolean;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string | null;
  userName: string;
  userEmail: string;
  category: 'support' | 'dispute' | 'report_listing' | 'refund';
  subject: string;
  referenceId?: string | null;
  message: string;
  adminReply?: string | null;
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorName: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface PlatformSettings {
  siteName: string;
  slogan: string;
  country: string;
  currency: 'UGX';
  supportEmail: string;
  supportPhone: string;
  whatsappNumber: string;
  kampalaAddress: string;
  defaultDeliveryFeeUgx: number;
  freeDeliveryThresholdUgx: number;
  commissionPercent?: number;
  accentColor?: string;
  flashSaleEnabled?: boolean;
  aboutHeadline: string;
  aboutBody: string;
  privacyUpdatedAt: string;
  termsUpdatedAt: string;
  ssentezoConfigured?: boolean;
  ssentezoWebhookConfigured?: boolean;
  ssentezoEnvironment?: 'sandbox' | 'live';
}

export interface SalesSummary {
  dailyUgx: number;
  weeklyUgx: number;
  monthlyUgx: number;
  totalRevenueUgx: number;
  subscriptionRevenueUgx?: number;
  totalCommissionUgx?: number;
  totalOrders: number;
  confirmedOrders: number;
  pendingOrders: number;
  cancelledOrders?: number;
  totalProducts: number;
  wholesaleProducts?: number;
  retailProducts?: number;
  totalCustomers: number;
  totalSellers: number;
  verifiedSellers?: number;
  pendingSellers: number;
  suspendedUsers?: number;
  activeSubscriptions: number;
  totalRfqs?: number;
  openTickets?: number;
}
