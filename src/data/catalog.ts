import type { Certificate, PricingHistoryEntry, Product, SiteSettings } from '../types';
import { DEFAULT_SHIPPING_RATES } from '../utils/shipping';
import { DEFAULT_SITE_CONTENT } from '../utils/siteContent';

export const HERO_IMAGE_URL = '/assets/aistudio/clean_1000347679_e7dce4e1.webp';
export const ARTIST_PORTRAIT_URL = '/src/assets/images/artist_studio_anuj_1797583980487.webp';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'launchOffer',
  launchOfferActive: true,
  launchOfferPrice: 1600,
  launchOfferCode: 'AK1600',
  launchOfferTitle: 'Founders Studio Allocation',
  launchOfferSlotsRemaining: 14,
  whatsappNumber: '919876543210',
  enableLimitedEditions: true,
  enableCustomStudio: true,
  enableCollectorsList: true,
  enableCertificates: true,
  enableFogIntro: true,
  orderHandlingMode: 'both',
  editionEscalationPercent: 25,
  autoIssueCertificate: true,
  maintenanceBanner: '',
  shippingRates: DEFAULT_SHIPPING_RATES,
  content: DEFAULT_SITE_CONTENT,
  updatedAt: '2026-12-18T00:00:00.000Z',
};

export const RETIRED_ARTWORK_IDS = new Set([
  'void-monolith-i',
  'kinetic-horizon',
  'tessera-axis',
  'eclipse-zero',
  'neural-grid',
  'stillness-iv',
]);

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'single-portrait',
    title: 'Single Portrait',
    subtitle: 'Custom single-person frosted mirror',
    collection: 'signature',
    description:
      'Custom single-person portrait finely etched onto silvered mirror glass.',
    dimensions: '12 × 12 in',
    medium: 'Low-Iron Silvered Mirror, Satin Frost Etch',
    imageUrl: '/assets/aistudio/clean_1000347679_e7dce4e1.webp',
    basePrice: 2499,
    currentPrice: 2999,
    maxEditions: 0,
    soldEditions: 0,
    available: true,
    launchOfferEligible: false,
    sortOrder: 1,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
  {
    id: 'couple-portrait',
    title: 'Couple Portrait',
    subtitle: 'Custom two-person frosted mirror',
    collection: 'signature',
    description:
      'Custom couple portrait finely etched onto silvered mirror glass.',
    dimensions: '12 × 12 in',
    medium: 'Low-Iron Silvered Mirror, Satin Frost Etch',
    imageUrl: '/assets/aistudio/clean_1000347708_3e7209e3.webp',
    basePrice: 3499,
    currentPrice: 3999,
    maxEditions: 0,
    soldEditions: 0,
    available: true,
    launchOfferEligible: false,
    sortOrder: 2,
    updatedAt: '2026-12-19T00:00:00.000Z',
  },
];

export const INITIAL_PRICING_HISTORY: PricingHistoryEntry[] = [];

export const INITIAL_CERTIFICATES: Certificate[] = [];
