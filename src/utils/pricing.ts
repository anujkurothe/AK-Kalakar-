import type { CustomArtworkConfig, OrderType } from '../types';

export const UPI_ID = '7389875650@sbi';
export const UPI_PAYEE_NAME = 'AK KALAKAR';
export const SIZE_8X8_PRICE_INDIA_INR = 2499;
export const SIZE_12X12_PRICE_INDIA_INR = 2999;
export const SIZE_16X16_PRICE_INDIA_INR = 3999;
export const SIZE_8X8_PRICE_INTL_USD = 79;
export const SIZE_12X12_PRICE_INTL_USD = 99;
export const SIZE_16X16_PRICE_INTL_USD = 129;
export const COUPLE_SURCHARGE_INDIA_INR = 1000;
export const COUPLE_SURCHARGE_INTL_USD = 30;
export const CUSTOM_PRICE_INDIA_INR = SIZE_12X12_PRICE_INDIA_INR;
export const CUSTOM_PRICE_INTL_USD = SIZE_12X12_PRICE_INTL_USD;
export const COUPLE_PRICE_INDIA_INR = SIZE_12X12_PRICE_INDIA_INR + COUPLE_SURCHARGE_INDIA_INR;
export const COUPLE_PRICE_INTL_USD = SIZE_12X12_PRICE_INTL_USD + COUPLE_SURCHARGE_INTL_USD;
export const REVIEW_REFUND_INR = 1000;

export type MirrorEditionId = 'single' | 'couple';
export type MirrorSizeId = CustomArtworkConfig['sizeId'];

export const MIRROR_SIZE_ORDER: MirrorSizeId[] = ['8x8', '12x12', '16x16'];

export const MIRROR_EDITIONS: Record<
  MirrorEditionId,
  { id: MirrorEditionId; label: string; inr: number; usd: number; inrSurcharge: number; usdSurcharge: number }
> = {
  single: {
    id: 'single',
    label: 'Single Portrait',
    inr: CUSTOM_PRICE_INDIA_INR,
    usd: CUSTOM_PRICE_INTL_USD,
    inrSurcharge: 0,
    usdSurcharge: 0,
  },
  couple: {
    id: 'couple',
    label: 'Couple Portrait',
    inr: COUPLE_PRICE_INDIA_INR,
    usd: COUPLE_PRICE_INTL_USD,
    inrSurcharge: COUPLE_SURCHARGE_INDIA_INR,
    usdSurcharge: COUPLE_SURCHARGE_INTL_USD,
  },
};

export const CUSTOM_SIZES: Record<
  MirrorSizeId,
  { label: string; dimensions: string; basePrice: number; usdPrice: number; launchEligible: boolean }
> = {
  '8x8': {
    label: '8 × 8 in',
    dimensions: '20 × 20 cm',
    basePrice: SIZE_8X8_PRICE_INDIA_INR,
    usdPrice: SIZE_8X8_PRICE_INTL_USD,
    launchEligible: false,
  },
  '12x12': {
    label: '12 × 12 in',
    dimensions: '30 × 30 cm',
    basePrice: SIZE_12X12_PRICE_INDIA_INR,
    usdPrice: SIZE_12X12_PRICE_INTL_USD,
    launchEligible: false,
  },
  '16x16': {
    label: '16 × 16 in',
    dimensions: '40 × 40 cm',
    basePrice: SIZE_16X16_PRICE_INDIA_INR,
    usdPrice: SIZE_16X16_PRICE_INTL_USD,
    launchEligible: false,
  },
};

export function getMirrorPrice(
  editionType: MirrorEditionId = 'single',
  sizeId: MirrorSizeId = '12x12'
): {
  editionId: MirrorEditionId;
  editionLabel: string;
  sizeId: MirrorSizeId;
  sizeLabel: string;
  inr: number;
  usd: number;
} {
  const edition = MIRROR_EDITIONS[editionType] || MIRROR_EDITIONS.single;
  const resolvedSizeId: MirrorSizeId = CUSTOM_SIZES[sizeId] ? sizeId : '12x12';
  const size = CUSTOM_SIZES[resolvedSizeId];
  return {
    editionId: edition.id,
    editionLabel: edition.label,
    sizeId: resolvedSizeId,
    sizeLabel: size.label,
    inr: size.basePrice + edition.inrSurcharge,
    usd: size.usdPrice + edition.usdSurcharge,
  };
}

export const CUSTOM_FINISHES: Record<
  CustomArtworkConfig['finishId'],
  { label: string; detail: string; surcharge: number }
> = {
  'satin-frost': { label: 'Satin Frost', detail: 'Fine uniform micro-etching on 5mm low-iron mirror', surcharge: 0 },
  'deep-etch': { label: 'Deep Relief Etch', detail: 'Multi-stage sculpted depth contrast', surcharge: 1200 },
  'obsidian-smoke': { label: 'Smoked Obsidian', detail: 'Dark tinted silvered glass with high-contrast frost', surcharge: 1800 },
};

export const CUSTOM_LIGHTING: Record<
  CustomArtworkConfig['lightingId'],
  { label: string; detail: string; surcharge: number }
> = {
  unlit: { label: 'Unlit Architectural', detail: 'Pure ambient & gallery light reflection', surcharge: 0 },
  'warm-halo': { label: 'Warm Halo LED (3000K)', detail: 'Concealed perimeter diffuser with touch dimmer', surcharge: 1400 },
  'cool-studio': { label: 'Studio White LED (5000K)', detail: 'Crisp monochrome edge illumination', surcharge: 1400 },
};

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function formatUSD(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `$${safe.toLocaleString('en-US')}`;
}

export function buildUpiPaymentUrl(params: {
  amountInr: number;
  note?: string;
  upiId?: string;
  payeeName?: string;
}): string {
  const pa = (params.upiId || UPI_ID).trim();
  const pn = encodeURIComponent((params.payeeName || UPI_PAYEE_NAME).trim());
  const am = Math.max(1, Math.round(params.amountInr)).toFixed(2);
  const tn = encodeURIComponent((params.note || 'AK KALAKAR Custom Mirror Art').slice(0, 60));
  return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
}

export function calculateNextEditionPrice(currentPrice: number): number {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
    throw new Error('Current price must be a positive number');
  }
  return Math.round(currentPrice * 1.25);
}

export function getEditionPriceSchedule(basePrice: number, maxEditions = 10): number[] {
  if (!Number.isFinite(basePrice) || basePrice <= 0 || maxEditions < 1) {
    return [];
  }
  const schedule: number[] = [];
  let price = Math.round(basePrice);
  for (let i = 0; i < maxEditions; i++) {
    schedule.push(price);
    price = calculateNextEditionPrice(price);
  }
  return schedule;
}

export function calculateCustomArtworkPrice(config: CustomArtworkConfig): {
  baseSizePrice: number;
  finishSurcharge: number;
  lightingSurcharge: number;
  unitPrice: number;
  launchEligible: boolean;
} {
  const size = CUSTOM_SIZES[config.sizeId];
  const finish = CUSTOM_FINISHES[config.finishId];
  const lighting = CUSTOM_LIGHTING[config.lightingId];
  const unitPrice = size.basePrice + finish.surcharge + lighting.surcharge;

  return {
    baseSizePrice: size.basePrice,
    finishSurcharge: finish.surcharge,
    lightingSurcharge: lighting.surcharge,
    unitPrice,
    launchEligible: size.launchEligible,
  };
}

export function applyLaunchOfferPricing(params: {
  unitPrice: number;
  quantity: number;
  launchOfferActive: boolean;
  offerUnlocked: boolean;
  launchOfferPrice: number;
  slotsRemaining: number;
  eligible: boolean;
}): {
  discountAmount: number;
  totalPrice: number;
  launchOfferApplied: boolean;
} {
  const qty = Math.max(1, Math.floor(params.quantity));
  const rawTotal = params.unitPrice * qty;

  const canApply =
    params.launchOfferActive &&
    params.offerUnlocked &&
    params.slotsRemaining > 0 &&
    params.eligible &&
    params.unitPrice > params.launchOfferPrice;

  if (!canApply) {
    return {
      discountAmount: 0,
      totalPrice: rawTotal,
      launchOfferApplied: false,
    };
  }

  // Unlockable ₹1,600 launch price applies to the primary eligible artwork unit
  const discountAmount = params.unitPrice - params.launchOfferPrice;
  const totalPrice = params.launchOfferPrice + params.unitPrice * (qty - 1);

  return {
    discountAmount,
    totalPrice,
    launchOfferApplied: true,
  };
}

export function generateCertificateSerial(productId: string, editionNumber: number): string {
  const cleanCode = productId
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, 'X');
  const paddedEdition = String(Math.max(1, editionNumber)).padStart(2, '0');
  return `AKK-${cleanCode}-${paddedEdition}`;
}

export function generateVerificationHash(
  serialNumber: string,
  productId: string,
  editionNumber: number
): string {
  const input = `${serialNumber}|${productId}|${editionNumber}|AKKALAKAR`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const partA = (h1 >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const partB = (h2 >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `AKK-SHA-${partA}-${partB}`;
}

export function sanitizeWhatsAppNumber(raw: string): string {
  let digits = (raw || '').replace(/[^0-9]/g, '');
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits.length >= 11 ? digits : '919876543210';
}

export function buildWhatsAppOrderUrl(
  whatsappNumber: string,
  details: {
    orderId?: string;
    orderType: OrderType | 'enquiry';
    productTitle: string;
    quantity?: number;
    totalPrice?: number;
    currency?: 'INR' | 'USD';
    launchOfferApplied?: boolean;
    customerName?: string;
    customerPhone?: string;
    shippingAddress?: string;
    customSpecs?: string;
  }
): string {
  const phone = sanitizeWhatsAppNumber(whatsappNumber);
  const lines: string[] = [
    `AK KALAKAR® — Frosted Mirror Studio`,
    details.orderId ? `Order Ref: ${details.orderId}` : `Studio Enquiry`,
    `Artwork: ${details.productTitle}`,
  ];

  if (details.quantity && details.quantity > 1) {
    lines.push(`Quantity: ${details.quantity}`);
  }
  if (details.customSpecs) {
    lines.push(`Specifications: ${details.customSpecs}`);
  }
  if (typeof details.totalPrice === 'number') {
    const formatted =
      details.currency === 'USD'
        ? `${formatUSD(details.totalPrice)} USD`
        : formatINR(details.totalPrice);
    lines.push(
      `Total: ${formatted}${
        details.launchOfferApplied && details.currency !== 'USD'
          ? ' (₹1,600 Launch Offer Applied)'
          : ''
      }`
    );
  }
  if (details.customerName) {
    lines.push(`Collector: ${details.customerName}`);
  }
  if (details.customerPhone) {
    lines.push(`Contact: ${details.customerPhone}`);
  }
  if (details.shippingAddress) {
    lines.push(`Delivery: ${details.shippingAddress}`);
  }

  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildArtisticEnquiryWhatsAppUrl(
  whatsappNumber: string,
  customMessage?: string
): string {
  const phone = sanitizeWhatsAppNumber(whatsappNumber);
  const message =
    customMessage && customMessage.trim().length > 0
      ? customMessage.trim()
      : 'Hello, I stepped into AK KALAKAR—and a reflection stayed with me.\nI would love to talk about a piece for my space.';
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
