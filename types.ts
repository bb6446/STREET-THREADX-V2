
export interface ProductVariant {
  size: string;
  color: string;
  stock: number;
  sku?: string;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  originalPrice?: number;
  cost?: number;
  sku?: string;
  brand?: string;
  description: string;
  materials?: string;
  materialComposition?: string;
  careInstructions?: string;
  category: 'Hoodies' | 'T-Shirts' | 'Accessories' | 'Sweaters';
  images: string[];
  stock: number;
  minStockLevel?: number;
  sizes: string[];
  variants?: ProductVariant[];
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  colors: string[];
  status: 'Draft' | 'Published';
  taxCategory: 'Standard' | 'Reduced' | 'Exempt';
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  ogImage?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogType?: string;
  canonicalUrl?: string;
  seoRobots?: string;
  tags?: string[];
  sales?: number;
  sizeChartImage?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  category: string;
  date: string;
  notes?: string;
  receiptUrl?: string;
}

export interface Review {
  id: string;
  productId: string;
  rating: number;
  comment: string;
  author: string;
  date: string;
  status: 'PENDING' | 'APPROVED';
  reply?: string;
  images?: string[];
  verifiedPurchase?: boolean;
}

export interface CartItem extends Product {
  selectedSize: string;
  selectedColor?: string;
  quantity: number;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  role: AdminRole;
  details?: {
    field?: string;
    previousValue?: string | number;
    newValue?: string | number;
    entityId?: string;
  };
}

export enum AdminRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  EDITOR = 'EDITOR',
  SUPPORT = 'SUPPORT',
  CUSTOMER = 'CUSTOMER'
}

export interface AdminUser {
  id: string;
  username: string;
  role: AdminRole;
  lastLogin: string;
  password?: string;
  canManageChat?: boolean;
}

export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
  variant?: {
    size: string;
    color: string;
  };
  customDesign?: {
    color: string;
    sleeveColor: string;
    logoUrl?: string;
    type: string;
  };
}

export interface OrderStatusHistoryEntry {
  id: string;
  status: string;
  timestamp: string;
  updatedBy: string;
  notes?: string;
  previousStatus?: string;
  auditState?: 'UNVERIFIED' | 'VERIFIED' | 'FLAGGED';
}

export interface CarrierCheckpoint {
  id: string;
  timestamp: string;
  status: string; // 'PICKED_UP' | 'IN_TRANSIT' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'EXCEPTION' | 'LABEL_CREATED'
  statusLabel: string;
  location: string;
  city: string;
  hub: string;
  description: string;
  carrierCode: string;
  latitude?: number;
  longitude?: number;
  signature?: string;
}

export interface CarrierLiveTrackingData {
  trackingNumber: string;
  carrierName: string;
  carrierCode: string;
  orderStatus: 'PENDING' | 'SHIPPED' | 'CANCELLED' | 'DELIVERED';
  carrierStatus: string;
  currentLocation: string;
  origin: string;
  destination: string;
  estimatedDelivery: string;
  lastUpdated: string;
  checkpoints: CarrierCheckpoint[];
  vehicleId?: string;
  courierName?: string;
  courierPhone?: string;
  isRealTime: boolean;
  transitProgress: number; // 0 - 100
  apiLatencyMs?: number;
  statusCode?: string;
}

export interface GpsPoint {
  latitude: number;
  longitude: number;
  timestamp: string;
  speedKmh?: number;
  streetCorridor?: string;
}

export interface GpsRouteWaypoint {
  id: string;
  name: string;
  hub: string;
  latitude: number;
  longitude: number;
  reached: boolean;
  etaOffsetMinutes: number;
}

export interface LiveGpsTelemetry {
  orderId: string;
  trackingNumber: string;
  carrierName: string;
  carrierCode: string;
  vehicleId: string;
  courierName: string;
  courierPhone: string;
  shipmentPhase:
    | 'PREPARING_DISPATCH'
    | 'PICKED_UP'
    | 'IN_TRANSIT'
    | 'OUT_FOR_DELIVERY'
    | 'DELIVERED'
    | 'CANCELLED';
  isActiveShipment: boolean;
  latitude: number;
  longitude: number;
  speedKmh: number;
  headingDegrees: number;
  headingCardinal: string;
  accuracyMeters: number;
  altitudeMeters: number;
  streetCorridor: string;
  district: string;
  nearestHub: string;
  origin: string;
  destination: string;
  progressPercent: number;
  totalDistanceKm: number;
  distanceCoveredKm: number;
  distanceRemainingKm: number;
  etaMinutes: number;
  etaFormatted: string;
  signalStrength: 'EXCELLENT' | 'GOOD' | 'FAIR';
  lastPingIso: string;
  lastPingDisplay: string;
  nextUpdateInSeconds: number;
  routeWaypoints: GpsRouteWaypoint[];
  recentBreadcrumbs: GpsPoint[];
  apiLatencyMs: number;
  source: 'MOCK_GPS_API' | 'CLIENT_FALLBACK';
}

export interface Order {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  isGuestOrder?: boolean;
  date: string;
  time: string;
  total: number;
  subtotal: number;
  discount: number;
  couponCode?: string;
  status: 'PENDING' | 'PAYMENT_VERIFIED' | 'PROCESSING' | 'SHIPPED' | 'CANCELLED' | 'DELIVERED';
  updatedAt?: string;
  items: number;
  orderItems: OrderItem[];
  shippingAddress: string;
  billingAddress?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  trackingProvider?: string;
  carrierData?: CarrierLiveTrackingData;
  lastCarrierSync?: string;
  carrierLiveStatus?: string;
  carrierCurrentLocation?: string;
  carrierEta?: string;
  isPaid?: boolean;
  paymentStatus?: 'PENDING_ADVANCE' | 'ADVANCE_VERIFIED' | 'FULLY_PAID' | 'UNPAID';
  paymentMethod?: 'bKash' | 'Nagad' | 'Rocket' | 'COD' | 'Credit Card' | 'Debit Card' | 'CASH';
  transactionId?: string;
  senderNumber?: string;
  transactionScreenshot?: string;
  advancePaid?: number;
  dueAmount?: number;
  amountReceived?: number;
  changeAmount?: number;
  notes?: string;
  deliveryInstructions?: string;
  internalNotes?: string;
  internalNotesUpdatedAt?: string;
  internalNotesUpdatedBy?: string;
  isEmailVerified?: boolean;
  isPhoneVerified?: boolean;
  statusHistory?: OrderStatusHistoryEntry[];
}

export interface CategorySEO {
  category: string;
  seoTitle?: string;
  seoDescription?: string;
  ogImage?: string;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  totalSpent: number;
  orders: number;
  lastSeen: string;
  phone?: string;
  address?: string;
  city?: string;
  zip?: string;
  notes?: string;
  profileImage?: string;
  isEmailVerified?: boolean;
  isPhoneVerified?: boolean;
}

export enum ViewState {
  STORE = 'STORE',
  SUPPORT = 'SUPPORT',
  ADMIN_LOGIN = 'ADMIN_LOGIN',
  ADMIN_DASHBOARD = 'ADMIN_DASHBOARD',
  CUSTOMER_LOGIN = 'CUSTOMER_LOGIN',
  CUSTOMER_PROFILE = 'CUSTOMER_PROFILE',
  WISHLIST = 'WISHLIST',
  TRACK_ORDER = 'TRACK_ORDER',
  ORDER_PREVIEW = 'ORDER_PREVIEW'
}

export interface SocialSettings {
  facebook: string;
  instagram: string;
  linkedin: string;
  x: string;
  behance?: string;
  visibility: {
    facebook: boolean;
    instagram: boolean;
    linkedin: boolean;
    x: boolean;
    behance?: boolean;
  };
  announcementBanner?: {
    enabled: boolean;
    text: string;
  };
  heroImages?: string[];
  merchantNumbers?: {
    bKash: string;
    Nagad: string;
    Rocket: string;
    creditCard?: string;
    debitCard?: string;
  };
  deliveryCharges?: {
    insideDhaka: number;
    outsideDhaka: number;
    freeDeliveryThreshold: number;
  };
  facebookPixelId?: string;
  appearance?: {
    headerColor: string;
    footerColor: string;
    middleColor: string;
    siteLogoUrl: string;
    siteLogoHeight?: number;
    siteLogoWidth?: number;
    siteLogoFileSize?: number;
  };
  siteContent?: {
    heroTitle?: string;
    heroSubtitle?: string;
    aboutText?: string;
    heroTitleColor?: string;
    heroTitleSize?: string;
    heroSubtitleColor?: string;
    aboutTextColor?: string;
    announcementBgColor?: string;
    announcementColor?: string;
  };
  categorySEO?: CategorySEO[];
  globalSeo?: {
    description: string;
    ogImageUrl: string;
    keywords: string;
  };
  sale?: {
    enabled: boolean;
    endTime: string; // ISO string
    title: string;
  };
  plugins?: {
    id: string;
    name: string;
    enabled: boolean;
  }[];
  agentApiKey?: string;
  sizeChartImage?: string;
  lookbookVideoUrl?: string;
}

export interface SecretValues {
  stripeSecretKey: string;
  stripePublishableKey: string;
  geminiApiKey: string;
  adminTwoFactorSecret: string;
  [key: string]: string | undefined;
}

export interface SocialReferral {
  platform: string;
  visits: number;
  conversions: number;
  revenue: number;
}

export interface DiscountCode {
  id: string;
  code: string;
  type: 'PERCENTAGE' | 'FIXED';
  value: number;
  minPurchase?: number;
  expiryDate?: string;
  usageLimit?: number;
  usageCount: number;
  isActive: boolean;
}

export type ChatMessageStatus = 'sending' | 'sent' | 'failed';

export type FirestoreTimestampLike =
  | string
  | number
  | Date
  | {
      toMillis?: () => number;
      toDate?: () => Date;
      seconds?: number;
      nanoseconds?: number;
    };

export interface QuickReplyOption {
  id: string;
  label: string;
  prompt: string;
  kind?: 'default' | 'product';
}

export interface ChatMessage {
  id: string;
  clientMsgId?: string;
  serverId?: string;
  senderId: string;
  senderName: string;
  text: string;
  image?: string;
  timestamp: string;
  createdAt?: FirestoreTimestampLike;
  isAdmin: boolean;
  status?: ChatMessageStatus;
  errorMessage?: string;
}

export interface ChatSession {
  id: string;
  customerName: string;
  customerEmail: string;
  userId?: string;
  lastMessage: string;
  lastTimestamp: string;
  messages: ChatMessage[];
  status: 'ACTIVE' | 'CLOSED';
  isPresenceActive?: boolean;
  lastPresenceUpdate?: string;
  lastReadAt?: FirestoreTimestampLike;
  rating?: number;
  feedbackText?: string;
  ratedAt?: string;
}

export interface ChatHistoryTurn {
  text: string;
  isAdmin?: boolean;
  timestamp?: string;
}

export interface ChatActiveProductContext {
  id?: string;
  name?: string;
  title?: string;
  slug?: string;
  price?: number;
  category?: string;
  stock?: number;
  sizes?: string[];
  colors?: string[];
  description?: string;
}

export interface ChatOrderContext {
  id: string;
  status: string;
  total?: number;
  trackingNumber?: string;
  carrierCurrentLocation?: string;
  carrierEta?: string;
  itemsSummary?: string;
}

export interface ChatStoreConfigContext {
  insideDhaka?: number;
  outsideDhaka?: number;
  freeDeliveryThreshold?: number;
  bkash?: string;
  nagad?: string;
  rocket?: string;
}

export interface ChatAgentContext {
  history?: ChatHistoryTurn[];
  activeProduct?: ChatActiveProductContext | null;
  recentOrders?: ChatOrderContext[];
  storeConfig?: ChatStoreConfigContext;
}

export interface NewsletterSubscription {
  id: string;
  email: string;
  subscribedAt: string;
  status: 'active' | 'unsubscribed';
  source?: 'homepage_popup' | 'footer';
  welcomeCode?: string;
  updatedAt?: string;
}

export interface PriceAlert {
  id: string;
  userEmail: string;
  userId?: string;
  productId: string;
  productName: string;
  productImage?: string;
  currentPrice: number;
  targetPrice: number;
  status: 'ACTIVE' | 'TRIGGERED' | 'CANCELLED';
  createdAt: string;
  updatedAt?: string;
  triggeredAt?: string;
  notifiedPrice?: number;
}

export interface RestockAlert {
  id: string;
  userEmail: string;
  userId?: string;
  productId: string;
  productName: string;
  productImage?: string;
  size: string;
  color?: string;
  status: 'ACTIVE' | 'NOTIFIED' | 'CANCELLED';
  createdAt: string;
  updatedAt?: string;
  notifiedAt?: string;
  restockedQty?: number;
}

export type LookbookCategory = 'T-Shirts' | 'Hoodies';

export interface LookbookTrackConfig {
  category: LookbookCategory;
  candidateUrls: string[];
  posterSrc: string;
  featuredProduct: Product | null;
  cycleClips?: boolean;
}
