export type CollectionType = 'signature' | 'limited' | 'sold';

export type OrderType = 'signature' | 'limited' | 'custom';

export type OrderStatus =
  | 'pending'
  | 'payment_pending'
  | 'confirmed'
  | 'in_production'
  | 'completed'
  | 'delivered'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'paid';

export type PricingReason = 'initial_release' | 'sale_escalation_25pct' | 'admin_adjustment';

export interface Product {
  id: string;
  title: string;
  subtitle: string;
  collection: CollectionType;
  description: string;
  dimensions: string;
  medium: string;
  imageUrl: string;
  basePrice: number;
  currentPrice: number;
  maxEditions: number;
  soldEditions: number;
  available: boolean;
  launchOfferEligible: boolean;
  sortOrder: number;
  updatedAt: string;
}

export interface PricingHistoryEntry {
  id: string;
  productId: string;
  productTitle: string;
  editionNumber: number;
  previousPrice: number;
  newPrice: number;
  reason: PricingReason;
  orderId: string;
  recordedBy: string;
  createdAt: string;
}

export interface CustomArtworkConfig {
  sizeId: '8x8' | '12x12' | '16x16';
  editionType?: 'single' | 'couple';
  finishId: 'satin-frost' | 'deep-etch' | 'obsidian-smoke';
  lightingId: 'unlit' | 'warm-halo' | 'cool-studio';
  region?: 'india' | 'international';
  notes: string;
  imageName: string;
  previewDataUrl: string | null;
}

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  orderType: OrderType;
  productId: string;
  productTitle: string;
  quantity: number;
  customSize: string;
  customFinish: string;
  customLighting: string;
  customNotes: string;
  customImageRef: string;
  unitPrice: number;
  discountAmount: number;
  totalPrice: number;
  productPrice?: number;
  shippingCharge?: number | null;
  shippingZoneLabel?: string | null;
  pinCode?: string;
  city?: string;
  state?: string;
  completeAddress?: string;
  hasReferencePhoto?: boolean;
  photoChunkCount?: number;
  photoMimeType?: string;
  launchOfferApplied: boolean;
  status: OrderStatus;
  paymentStatus?: PaymentStatus;
  paidAt?: string | null;
  reviewReceived?: boolean;
  reviewReceivedAt?: string | null;
  certificateId: string;
  whatsappDispatched: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Certificate {
  id: string;
  serialNumber: string;
  productId: string;
  productTitle: string;
  editionNumber: number;
  maxEditions: number;
  collectorName: string;
  orderId: string;
  verificationHash: string;
  dimensions: string;
  medium: string;
  status: 'valid' | 'revoked';
  issuedAt: string;
}

export type OrderHandlingMode = 'both' | 'whatsapp_only' | 'registry_only';

export interface SiteSettings {
  id: string;
  launchOfferActive: boolean;
  launchOfferPrice: number;
  launchOfferCode: string;
  launchOfferTitle: string;
  launchOfferSlotsRemaining: number;
  whatsappNumber: string;
  enableLimitedEditions: boolean;
  enableCustomStudio: boolean;
  enableCollectorsList: boolean;
  enableCertificates: boolean;
  enableFogIntro: boolean;
  orderHandlingMode: OrderHandlingMode;
  editionEscalationPercent: number;
  autoIssueCertificate: boolean;
  maintenanceBanner: string;
  shippingRates?: import('./utils/shipping').ShippingRateTable;
  content?: import('./utils/siteContent').SiteContent;
  updatedAt: string;
}

export interface AdminRecord {
  uid: string;
  email: string;
  role: 'admin';
  createdAt: string;
}

export interface CollectorSubscriber {
  id: string;
  email: string;
  name: string;
  source: string;
  createdAt: string;
}

export interface CartItem {
  cartKey: string;
  orderType: OrderType;
  productId: string;
  productTitle: string;
  imageUrl: string;
  unitPrice: number;
  quantity: number;
  launchOfferEligible: boolean;
  customConfig?: CustomArtworkConfig;
}

export type AppSection =
  | 'home'
  | 'works'
  | 'limited'
  | 'custom'
  | 'about'
  | 'contact'
  | 'artwork'
  | 'certificates'
  | 'admin';
