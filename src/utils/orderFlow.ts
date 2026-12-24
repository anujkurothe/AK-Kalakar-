import type { Product } from '../types';
import {
  CUSTOM_SIZES,
  formatINR,
  getMirrorPrice,
  sanitizeWhatsAppNumber,
  UPI_ID,
  UPI_PAYEE_NAME,
  type MirrorEditionId,
  type MirrorSizeId,
} from './pricing';
import {
  calculateShippingForPin,
  DEFAULT_SHIPPING_RATES,
  type ShippingCalculationResult,
  type ShippingRateTable,
} from './shipping';

export type OrderStep = 1 | 2;

export const DEFAULT_COUNTRY_CODE = '+91';

export type OrderConfirmationStatus =
  | 'draft'
  | 'awaiting_whatsapp'
  | 'whatsapp_confirmed';

export interface OrderArtworkOption {
  id: string;
  kind: 'edition' | 'catalog' | 'custom';
  title: string;
  subtitle: string;
  imageUrl: string;
  editionType?: MirrorEditionId;
  productId?: string;
  basePrice12: number;
}

export interface DeliveryDetails {
  fullName: string;
  whatsappNumber: string;
  pinCode: string;
  city: string;
  state: string;
  completeAddress: string;
}

export interface FourStepOrderSummary {
  orderId: string;
  artworkTitle: string;
  artworkKind: OrderArtworkOption['kind'];
  customEdition?: MirrorEditionId;
  uploadedImageName: string;
  sizeId: MirrorSizeId;
  sizeLabel: string;
  productPrice: number;
  deliveryCharge: number | null;
  shippingZoneLabel?: string | null;
  shippingStatus?: ShippingCalculationResult['status'];
  finalAmount: number;
  delivery: DeliveryDetails;
  status: OrderConfirmationStatus;
  createdAtIso: string;
}

export const SINGLE_PORTRAIT_IMG = '/assets/aistudio/clean_1000347679_e7dce4e1.webp';

export const MOST_POPULAR_SIZE_ID: MirrorSizeId = '12x12';

export const SIZE_DISPLAY_LABELS: Record<MirrorSizeId, string> = {
  '8x8': '8 × 8 inches',
  '12x12': '12 × 12 inches',
  '16x16': '16 × 16 inches',
};

const SIZE_DELTA_INR: Record<MirrorSizeId, number> = {
  '8x8': -500,
  '12x12': 0,
  '16x16': 1000,
};

const PENDING_WA_ORDER_KEY = 'ak_kalakar_pending_wa_order_v2';

/**
 * Builds the selectable portrait options for Step 01 — strictly Single Portrait
 * and Couple Portrait (no separate Custom Artwork card).
 */
export function buildAvailableArtworks(
  products: Product[],
  couplePortraitUrl: string
): OrderArtworkOption[] {
  const singleProd = products.find((p) => p.id === 'single-portrait');
  const coupleProd = products.find((p) => p.id === 'couple-portrait');
  const defaultSingle12 = getMirrorPrice('single', '12x12').inr;
  const defaultCouple12 = getMirrorPrice('couple', '12x12').inr;

  return [
    {
      id: 'edition-single',
      kind: 'edition',
      title: singleProd?.title?.trim() || 'Single Portrait',
      subtitle: singleProd?.subtitle?.trim() || 'Custom single-person frosted mirror',
      imageUrl: SINGLE_PORTRAIT_IMG,
      editionType: 'single',
      productId: singleProd?.id || 'single-portrait',
      basePrice12:
        singleProd && Number.isFinite(singleProd.currentPrice) && singleProd.currentPrice > 0
          ? Math.round(singleProd.currentPrice)
          : defaultSingle12,
    },
    {
      id: 'edition-couple',
      kind: 'edition',
      title: coupleProd?.title?.trim() || 'Couple Portrait',
      subtitle: coupleProd?.subtitle?.trim() || 'Custom two-person frosted mirror',
      imageUrl: couplePortraitUrl,
      editionType: 'couple',
      productId: coupleProd?.id || 'couple-portrait',
      basePrice12:
        coupleProd && Number.isFinite(coupleProd.currentPrice) && coupleProd.currentPrice > 0
          ? Math.round(coupleProd.currentPrice)
          : defaultCouple12,
    },
  ];
}

/**
 * Calculates the exact INR price for the chosen artwork and size.
 * Respects live admin-edited 12×12 prices while preserving studio size deltas (-₹500 / ₹0 / +₹1,000).
 */
export function getArtworkSizePrice(
  artwork: OrderArtworkOption,
  sizeId: MirrorSizeId,
  customEdition: MirrorEditionId = 'single'
): number {
  if (artwork.kind === 'edition' && artwork.editionType) {
    const default12 = getMirrorPrice(artwork.editionType, '12x12').inr;
    if (artwork.basePrice12 > 0 && artwork.basePrice12 !== default12) {
      return Math.max(499, Math.round(artwork.basePrice12 + (SIZE_DELTA_INR[sizeId] ?? 0)));
    }
    return getMirrorPrice(artwork.editionType, sizeId).inr;
  }
  if (artwork.kind === 'custom') {
    return getMirrorPrice(customEdition, sizeId).inr;
  }
  return Math.max(1999, Math.round(artwork.basePrice12 + (SIZE_DELTA_INR[sizeId] ?? 0)));
}

export function calculateOrderTotals(
  artwork: OrderArtworkOption,
  sizeId: MirrorSizeId,
  customEdition: MirrorEditionId = 'single',
  pinCode = '',
  shippingRates: ShippingRateTable = DEFAULT_SHIPPING_RATES
): {
  productPrice: number;
  deliveryCharge: number | null;
  shippingStatus: ShippingCalculationResult['status'];
  shippingZoneLabel: string | null;
  shippingMessage: string;
  finalAmount: number;
} {
  const productPrice = getArtworkSizePrice(artwork, sizeId, customEdition);
  const shipping = calculateShippingForPin(pinCode, sizeId, shippingRates);
  const deliveryCharge = shipping.status === 'calculated' ? shipping.shippingCharge : null;
  return {
    productPrice,
    deliveryCharge,
    shippingStatus: shipping.status,
    shippingZoneLabel: shipping.zoneLabel,
    shippingMessage: shipping.message,
    finalAmount: productPrice + (deliveryCharge ?? 0),
  };
}

export function formatFullWhatsApp(countryCode: string, localNumber: string): string {
  const cleanCode = (countryCode || DEFAULT_COUNTRY_CODE).replace(/[^0-9+]/g, '') || DEFAULT_COUNTRY_CODE;
  const codeWithPlus = cleanCode.startsWith('+') ? cleanCode : `+${cleanCode}`;
  const digits = (localNumber || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  return `${codeWithPlus} ${digits}`;
}

export function validateDeliveryDetails(
  details: DeliveryDetails,
  countryCode: string = DEFAULT_COUNTRY_CODE
): {
  valid: boolean;
  errors: Partial<Record<keyof DeliveryDetails, string>>;
} {
  const errors: Partial<Record<keyof DeliveryDetails, string>> = {};

  if (details.fullName.trim().length < 2) {
    errors.fullName = 'Enter your full name (at least 2 characters).';
  }

  const phoneDigits = details.whatsappNumber.replace(/[^0-9]/g, '');
  const isIndia = (countryCode || DEFAULT_COUNTRY_CODE).trim() === '+91';
  const minDigits = isIndia ? 10 : 7;
  if (phoneDigits.length < minDigits) {
    errors.whatsappNumber = isIndia
      ? 'Enter a valid 10-digit WhatsApp number.'
      : 'Enter a valid WhatsApp number.';
  }

  const pinClean = details.pinCode.replace(/\s+/g, '');
  if (!/^[0-9]{6}$/.test(pinClean)) {
    errors.pinCode = 'Enter a valid 6-digit PIN code.';
  }

  if (!details.city.trim()) {
    errors.city = 'Enter your city.';
  }

  if (!details.state.trim()) {
    errors.state = 'Enter your state.';
  }

  if (details.completeAddress.trim().length < 8) {
    errors.completeAddress = 'Enter your complete delivery address.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function getFullArtworkDisplayTitle(
  artworkTitle: string,
  artworkKind: OrderArtworkOption['kind'],
  customEdition?: MirrorEditionId
): string {
  if (artworkKind === 'custom') {
    return customEdition === 'couple'
      ? 'Custom Artwork (Couple Portrait)'
      : 'Custom Artwork (Single Portrait)';
  }
  return artworkTitle;
}

export function buildFourStepSummaryText(order: FourStepOrderSummary): string {
  const cleanId = (order.orderId || '').trim();
  return [
    'Hello AK KALAKAR,',
    '',
    `I've placed my order (Ref: ${cleanId}) to keep a fleeting moment from fading.`,
    '',
    "Send me my bill when the studio is ready — I'll take it from there.",
  ].join('\n');
}

export function buildFourStepWhatsAppUrl(
  businessWhatsappNumber: string,
  order: FourStepOrderSummary
): string {
  const phone = sanitizeWhatsAppNumber(businessWhatsappNumber);
  const text = buildFourStepSummaryText(order);
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/**
 * Returns a direct WhatsApp chat URL with NO pre-filled text payload,
 * used when sending the rendered order summary + UPI QR image card instead of text.
 */
export function buildPlainWhatsAppChatUrl(businessWhatsappNumber: string): string {
  const phone = sanitizeWhatsAppNumber(businessWhatsappNumber);
  return `https://wa.me/${phone}`;
}

/**
 * Formats a sequential positive integer into a minimal studio Order ID:
 * 1 -> AK-001, 12 -> AK-012, 999 -> AK-999, 1000 -> AK-1000.
 */
export function formatSequentialOrderId(sequenceNumber: number, prefix = 'AK'): string {
  const safeNum = Math.max(1, Math.floor(Number.isFinite(sequenceNumber) ? sequenceNumber : 1));
  const cleanPrefix = (prefix || 'AK').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'AK';
  return `${cleanPrefix}-${String(safeNum).padStart(3, '0')}`;
}

/**
 * Generates a compact, collision-resistant studio Order ID synchronously (0ms)
 * so WhatsApp can launch immediately while Firestore persists in the background.
 * Format example: AK-9M2KX4 (strictly alphanumeric after hyphen).
 */
export function generateInstantOrderId(prefix = 'AK'): string {
  const cleanPrefix = (prefix || 'AK').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'AK';
  const timePart = Date.now().toString(36).toUpperCase().slice(-4);
  const randPart = Math.random()
    .toString(36)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 2)
    .padEnd(2, 'X');
  return `${cleanPrefix}-${timePart}${randPart}`;
}

/**
 * Minimal WhatsApp message sent from the customer directly to the studio owner
 * after saving the order & reference photo in Admin.
 */
export function buildMinimalPaymentConfirmText(orderId: string): string {
  const cleanId = (orderId || '').trim() || 'AK-001';
  return [
    'Hello AK KALAKAR,',
    `Order ID: ${cleanId}`,
    '',
    'Please confirm payment details so I can confirm my order.',
  ].join('\n');
}

export function buildMinimalPaymentConfirmWhatsAppUrl(
  businessWhatsappNumber: string,
  orderId: string
): string {
  const phone = sanitizeWhatsAppNumber(businessWhatsappNumber);
  return `https://wa.me/${phone}?text=${encodeURIComponent(buildMinimalPaymentConfirmText(orderId))}`;
}

/**
 * WhatsApp message opened from Admin toward the customer's saved WhatsApp number
 * when sending the generated Bill (with Payment QR).
 */
export function buildAdminBillWhatsAppText(
  orderId: string,
  totalInr: number | null,
  upiId: string = UPI_ID
): string {
  const cleanId = (orderId || '').trim();
  const lines = [
    'Hello from AK KALAKAR®,',
    `Order ID: ${cleanId}`,
    '',
  ];
  if (totalInr !== null && Number.isFinite(totalInr) && totalInr > 0) {
    lines.push(`Total Payable: ${formatINR(totalInr)}`);
    lines.push(`UPI ID: ${upiId}`);
    lines.push('');
    lines.push('Please find your order bill with Payment QR attached. Once paid, share the screenshot to confirm your order.');
  } else {
    lines.push('We have received your order and reference photo. We will confirm final shipping charges and share your payment bill shortly.');
  }
  return lines.join('\n');
}

export function buildAdminBillWhatsAppUrl(
  customerWhatsappNumber: string,
  orderId: string,
  totalInr: number | null,
  upiId: string = UPI_ID
): string {
  const phone = sanitizeWhatsAppNumber(customerWhatsappNumber);
  const text = buildAdminBillWhatsAppText(orderId, totalInr, upiId);
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/**
 * Determines whether an order's payment has been confirmed/received.
 * Supports explicit paymentStatus while staying backwards-compatible with legacy orders.
 */
export function isOrderPaid(order: {
  status: string;
  paymentStatus?: 'pending' | 'paid';
}): boolean {
  if (order.paymentStatus === 'paid') return true;
  if (order.paymentStatus === 'pending') return false;
  return (
    order.status === 'confirmed' ||
    order.status === 'in_production' ||
    order.status === 'completed' ||
    order.status === 'delivered'
  );
}

/**
 * Artistic WhatsApp confirmation message sent from Admin along with the
 * premium Collector's Paid Receipt PNG once payment succeeds.
 */
export function buildAdminPaidReceiptWhatsAppText(
  orderId: string,
  totalInr: number,
  customerName?: string
): string {
  const cleanId = (orderId || '').trim();
  const greeting = customerName?.trim()
    ? `Dear ${customerName.trim()},`
    : 'Hello from AK KALAKAR®,';
  return [
    greeting,
    '',
    `Your payment of ${formatINR(totalInr)} for Order ${cleanId} has been received.`,
    'Your piece has now entered the studio — please find your Collector Receipt attached.',
    '',
    'Some moments refuse to evaporate.',
    '— Anuj Kurothe · AK KALAKAR®',
  ].join('\n');
}

/**
 * Artistic WhatsApp dispatch message sent from Admin once an artwork is
 * completed and shipped to the collector.
 */
export function buildAdminShippedWhatsAppText(
  orderId: string,
  customerName?: string
): string {
  const cleanId = (orderId || '').trim();
  const greeting = customerName?.trim()
    ? `Dear ${customerName.trim()},`
    : 'Hello from AK KALAKAR®,';
  return [
    greeting,
    '',
    `Your artwork for Order ${cleanId} is complete and has been carefully packed and shipped.`,
    'It is now on its way to meet its new space — please find your Dispatch Card attached.',
    '',
    'Handle gently, unwrap slowly.',
    '— Anuj Kurothe · AK KALAKAR®',
  ].join('\n');
}

export function isMobileUserAgent(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent || '');
}

/**
 * Direct native app deep-link (opens WhatsApp app directly without browser wa.me interstitial).
 */
export function buildWhatsAppNativeUri(whatsappNumber: string, text?: string): string {
  const phone = sanitizeWhatsAppNumber(whatsappNumber);
  if (text && text.trim()) {
    return `whatsapp://send?phone=${phone}&text=${encodeURIComponent(text)}`;
  }
  return `whatsapp://send?phone=${phone}`;
}

/**
 * Direct api.whatsapp.com endpoint (bypasses the extra wa.me redirect hop and works with
 * Android App Links, iOS Universal Links, and WhatsApp Web / Desktop).
 */
export function buildWhatsAppApiUrl(whatsappNumber: string, text?: string): string {
  const phone = sanitizeWhatsAppNumber(whatsappNumber);
  if (text && text.trim()) {
    return `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;
  }
  return `https://api.whatsapp.com/send?phone=${phone}`;
}

function triggerAnchorClick(url: string, target: '_blank' | '_top' | '_self'): void {
  if (typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = url;
  link.target = target;
  if (target === '_blank') {
    link.rel = 'noopener noreferrer';
  }
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Opens the recipient's WhatsApp chat directly in the installed WhatsApp app on mobile
 * (whatsapp:// deep-link with automatic api.whatsapp.com fallback if app isn't installed
 * or scheme is blocked inside a WebView/iframe) and directly via api.whatsapp.com on desktop.
 * Uses native anchor clicks (no window.open).
 */
export function openWhatsAppDirect(whatsappNumber: string, text?: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const apiUrl = buildWhatsAppApiUrl(whatsappNumber, text);
  if (!isMobileUserAgent()) {
    triggerAnchorClick(apiUrl, '_blank');
    return;
  }

  const nativeUri = buildWhatsAppNativeUri(whatsappNumber, text);
  let appOpened = false;
  const markOpened = () => {
    appOpened = true;
  };
  const cleanup = () => {
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('pagehide', markOpened);
    window.removeEventListener('blur', markOpened);
  };
  const onVis = () => {
    if (document.hidden) markOpened();
  };

  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pagehide', markOpened, { once: true });
  window.addEventListener('blur', markOpened, { once: true });

  // First try direct native WhatsApp app scheme
  try {
    window.location.href = nativeUri;
  } catch {
    triggerAnchorClick(nativeUri, '_top');
  }

  // Fallback to api.whatsapp.com if WhatsApp app didn't take focus within 1.1s
  window.setTimeout(() => {
    cleanup();
    if (!appOpened && !document.hidden) {
      triggerAnchorClick(apiUrl, '_blank');
    }
  }, 1100);
}

export const PHOTO_CHUNK_SIZE = 700_000;
export const MAX_PHOTO_CHUNKS = 20;

export function chunkDataUrl(dataUrl: string, maxChunkSize: number = PHOTO_CHUNK_SIZE): string[] {
  if (!dataUrl) return [];
  const safeSize = Math.max(1000, Math.floor(maxChunkSize));
  const chunks: string[] = [];
  for (let i = 0; i < dataUrl.length; i += safeSize) {
    chunks.push(dataUrl.slice(i, i + safeSize));
  }
  return chunks;
}

export function reassembleDataUrl(chunks: Array<{ chunkIndex: number; data: string }>): string {
  if (!chunks || chunks.length === 0) return '';
  return [...chunks]
    .sort((a, b) => a.chunkIndex - b.chunkIndex)
    .map((c) => c.data)
    .join('');
}

/**
 * Builds the UPI QR payload for the order summary card / admin bill.
 * Includes the exact payable amount when shipping is calculated,
 * or leaves amount open when shipping requires manual confirmation.
 */
export function buildOrderUpiQrValue(
  orderId: string,
  exactTotalInr: number | null,
  upiId: string = UPI_ID,
  payeeName: string = UPI_PAYEE_NAME
): string {
  const pa = (upiId || UPI_ID).trim();
  const pn = encodeURIComponent((payeeName || UPI_PAYEE_NAME).trim());
  const tn = encodeURIComponent(`Order ${orderId}`.slice(0, 60));
  if (exactTotalInr !== null && Number.isFinite(exactTotalInr) && exactTotalInr > 0) {
    const am = Math.round(exactTotalInr).toFixed(2);
    return `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
  }
  return `upi://pay?pa=${pa}&pn=${pn}&cu=INR&tn=${tn}`;
}

export function savePendingWhatsAppOrder(order: FourStepOrderSummary): void {
  try {
    localStorage.setItem(PENDING_WA_ORDER_KEY, JSON.stringify(order));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPendingWhatsAppOrder(): FourStepOrderSummary | null {
  try {
    const raw = localStorage.getItem(PENDING_WA_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FourStepOrderSummary;
    if (!parsed || !parsed.orderId || !parsed.delivery) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingWhatsAppOrder(): void {
  try {
    localStorage.removeItem(PENDING_WA_ORDER_KEY);
  } catch {
    // Ignore storage errors
  }
}
