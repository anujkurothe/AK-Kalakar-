import {
  formatINR,
  formatUSD,
  getMirrorPrice,
  REVIEW_REFUND_INR,
  UPI_ID,
  type MirrorEditionId,
  type MirrorSizeId,
} from './pricing';

export const STUDIO_COUNTRIES = [
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'United Arab Emirates',
  'Singapore',
  'Germany',
  'France',
  'Other Country',
] as const;

export interface CountryPricing {
  country: string;
  region: 'india' | 'international';
  currency: 'INR' | 'USD';
  amount: number;
  formatted: string;
  editionType: MirrorEditionId;
  editionLabel: string;
  sizeId: MirrorSizeId;
  sizeLabel: string;
}

export interface OrderReceipt {
  orderId: string;
  createdAtIso: string;
  editionType: MirrorEditionId;
  editionLabel: string;
  sizeId?: MirrorSizeId;
  sizeLabel?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  country: string;
  region: 'india' | 'international';
  currency: 'INR' | 'USD';
  amount: number;
  imageName: string;
  notes: string;
  paymentMethod: 'upi' | 'international';
  upiId: string;
  utrRef: string;
  paymentStatus: 'payment_submitted' | 'pending_link';
}

const PENDING_ORDER_KEY = 'ak_kalakar_pending_order_v1';
const LAST_RECEIPT_KEY = 'ak_kalakar_last_receipt_v1';

export function getPricingForCountry(
  country: string,
  editionType: MirrorEditionId = 'single',
  sizeId: MirrorSizeId = '12x12'
): CountryPricing | null {
  const clean = country.trim();
  if (!clean) return null;
  const resolved = getMirrorPrice(editionType, sizeId);

  if (clean.toLowerCase() === 'india') {
    return {
      country: 'India',
      region: 'india',
      currency: 'INR',
      amount: resolved.inr,
      formatted: formatINR(resolved.inr),
      editionType: resolved.editionId,
      editionLabel: resolved.editionLabel,
      sizeId: resolved.sizeId,
      sizeLabel: resolved.sizeLabel,
    };
  }
  return {
    country: clean,
    region: 'international',
    currency: 'USD',
    amount: resolved.usd,
    formatted: `${formatUSD(resolved.usd)} USD`,
    editionType: resolved.editionId,
    editionLabel: resolved.editionLabel,
    sizeId: resolved.sizeId,
    sizeLabel: resolved.sizeLabel,
  };
}

export function generateOrderRef(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const suffix = String(nowMs).slice(-4);
  return `AKK-${yy}${mm}-${suffix}`;
}

export function buildOrderReceipt(params: {
  orderId?: string;
  editionType?: MirrorEditionId;
  sizeId?: MirrorSizeId;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  country: string;
  imageName?: string;
  notes?: string;
  utrRef?: string;
  nowMs?: number;
}): OrderReceipt {
  const editionType = params.editionType || 'single';
  const sizeId = params.sizeId || '12x12';
  const pricing = getPricingForCountry(params.country, editionType, sizeId);
  if (!pricing) {
    throw new Error('Please select a delivery country.');
  }
  const nowMs = params.nowMs ?? Date.now();
  return {
    orderId: params.orderId || generateOrderRef(nowMs),
    createdAtIso: new Date(nowMs).toISOString(),
    editionType: pricing.editionType,
    editionLabel: pricing.editionLabel,
    sizeId: pricing.sizeId,
    sizeLabel: pricing.sizeLabel,
    customerName: params.customerName.trim(),
    customerPhone: params.customerPhone.trim(),
    customerEmail: (params.customerEmail || '').trim(),
    shippingAddress: params.shippingAddress.trim(),
    country: pricing.country,
    region: pricing.region,
    currency: pricing.currency,
    amount: pricing.amount,
    imageName: (params.imageName || '').trim(),
    notes: (params.notes || '').trim(),
    paymentMethod: pricing.region === 'india' ? 'upi' : 'international',
    upiId: pricing.region === 'india' ? UPI_ID : '',
    utrRef: (params.utrRef || '').trim(),
    paymentStatus: pricing.region === 'india' ? 'payment_submitted' : 'pending_link',
  };
}

export function formatReceiptSummaryLines(receipt: OrderReceipt): string[] {
  const formattedTotal =
    receipt.currency === 'USD'
      ? `${formatUSD(receipt.amount)} USD`
      : formatINR(receipt.amount);
  const label = receipt.editionLabel || 'Single Portrait';
  const sizeLabel = receipt.sizeLabel || '12 × 12 in';
  const lines = [
    `AK KALAKAR — Order Receipt`,
    `Order ID: ${receipt.orderId}`,
    `Item: ${label} (${sizeLabel})`,
    `Total: ${formattedTotal}`,
    `Status: ${
      receipt.paymentStatus === 'payment_submitted'
        ? 'Payment Submitted (Pending UPI Verification)'
        : 'Order Confirmed (International Payment Link Requested)'
    }`,
    `Name: ${receipt.customerName}`,
    `Phone: ${receipt.customerPhone}`,
    `Country: ${receipt.country}`,
    `Address: ${receipt.shippingAddress}`,
  ];
  if (receipt.upiId) lines.push(`UPI ID: ${receipt.upiId}`);
  if (receipt.utrRef) lines.push(`UTR / Ref: ${receipt.utrRef}`);
  if (receipt.imageName) lines.push(`Photo: ${receipt.imageName}`);
  if (receipt.notes) lines.push(`Notes: ${receipt.notes}`);
  lines.push(`Review Policy: 10-sec video review = flat ${formatINR(REVIEW_REFUND_INR)} refund.`);
  return lines;
}

export function savePendingOrderDraft(receipt: OrderReceipt): void {
  try {
    localStorage.setItem(PENDING_ORDER_KEY, JSON.stringify(receipt));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPendingOrderDraft(): OrderReceipt | null {
  try {
    const raw = localStorage.getItem(PENDING_ORDER_KEY);
    return raw ? (JSON.parse(raw) as OrderReceipt) : null;
  } catch {
    return null;
  }
}

export function clearPendingOrderDraft(): void {
  try {
    localStorage.removeItem(PENDING_ORDER_KEY);
  } catch {
    // Ignore
  }
}

export function saveConfirmedReceipt(receipt: OrderReceipt): void {
  try {
    localStorage.setItem(LAST_RECEIPT_KEY, JSON.stringify(receipt));
  } catch {
    // Ignore
  }
}

export function loadConfirmedReceipt(): OrderReceipt | null {
  try {
    const raw = localStorage.getItem(LAST_RECEIPT_KEY);
    return raw ? (JSON.parse(raw) as OrderReceipt) : null;
  } catch {
    return null;
  }
}
