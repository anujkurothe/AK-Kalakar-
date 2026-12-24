import { formatINR, UPI_ID } from './pricing';
import { SIZE_DISPLAY_LABELS, getFullArtworkDisplayTitle, type FourStepOrderSummary } from './orderFlow';

export interface CountryDialCode {
  iso: string;
  name: string;
  dialCode: string;
  flag: string;
}

export const COUNTRY_DIAL_CODES: CountryDialCode[] = [
  { iso: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳' },
  { iso: 'US', name: 'United States', dialCode: '+1', flag: '🇺🇸' },
  { iso: 'GB', name: 'United Kingdom', dialCode: '+44', flag: '🇬🇧' },
  { iso: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦' },
  { iso: 'AE', name: 'UAE', dialCode: '+971', flag: '🇦🇪' },
  { iso: 'AU', name: 'Australia', dialCode: '+61', flag: '🇦🇺' },
  { iso: 'SG', name: 'Singapore', dialCode: '+65', flag: '🇸🇬' },
  { iso: 'DE', name: 'Germany', dialCode: '+49', flag: '🇩🇪' },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '+966', flag: '🇸🇦' },
  { iso: 'QA', name: 'Qatar', dialCode: '+974', flag: '🇶🇦' },
  { iso: 'NP', name: 'Nepal', dialCode: '+977', flag: '🇳🇵' },
  { iso: 'BD', name: 'Bangladesh', dialCode: '+880', flag: '🇧🇩' },
  { iso: 'MY', name: 'Malaysia', dialCode: '+60', flag: '🇲🇾' },
  { iso: 'NZ', name: 'New Zealand', dialCode: '+64', flag: '🇳🇿' },
];

export const DEFAULT_COUNTRY_ISO = 'IN';

const PIN_PREFIX_3_STATE: Record<string, string> = {
  '160': 'Chandigarh',
  '244': 'Uttarakhand',
  '246': 'Uttarakhand',
  '247': 'Uttarakhand',
  '248': 'Uttarakhand',
  '249': 'Uttarakhand',
  '262': 'Uttarakhand',
  '263': 'Uttarakhand',
  '396': 'Dadra and Nagar Haveli and Daman and Diu',
  '403': 'Goa',
  '605': 'Puducherry',
  '737': 'Sikkim',
  '744': 'Andaman and Nicobar Islands',
  '790': 'Arunachal Pradesh',
  '791': 'Arunachal Pradesh',
  '792': 'Arunachal Pradesh',
  '793': 'Meghalaya',
  '794': 'Meghalaya',
  '795': 'Manipur',
  '796': 'Mizoram',
  '797': 'Nagaland',
  '798': 'Nagaland',
  '799': 'Tripura',
};

const PIN_PREFIX_2_STATE: Record<string, string> = {
  '11': 'Delhi',
  '12': 'Haryana',
  '13': 'Haryana',
  '14': 'Punjab',
  '15': 'Punjab',
  '16': 'Punjab',
  '17': 'Himachal Pradesh',
  '18': 'Jammu and Kashmir',
  '19': 'Jammu and Kashmir',
  '20': 'Uttar Pradesh',
  '21': 'Uttar Pradesh',
  '22': 'Uttar Pradesh',
  '23': 'Uttar Pradesh',
  '24': 'Uttar Pradesh',
  '25': 'Uttar Pradesh',
  '26': 'Uttar Pradesh',
  '27': 'Uttar Pradesh',
  '28': 'Uttar Pradesh',
  '30': 'Rajasthan',
  '31': 'Rajasthan',
  '32': 'Rajasthan',
  '33': 'Rajasthan',
  '34': 'Rajasthan',
  '36': 'Gujarat',
  '37': 'Gujarat',
  '38': 'Gujarat',
  '39': 'Gujarat',
  '40': 'Maharashtra',
  '41': 'Maharashtra',
  '42': 'Maharashtra',
  '43': 'Maharashtra',
  '44': 'Maharashtra',
  '45': 'Madhya Pradesh',
  '46': 'Madhya Pradesh',
  '47': 'Madhya Pradesh',
  '48': 'Madhya Pradesh',
  '49': 'Chhattisgarh',
  '50': 'Telangana',
  '51': 'Andhra Pradesh',
  '52': 'Andhra Pradesh',
  '53': 'Andhra Pradesh',
  '56': 'Karnataka',
  '57': 'Karnataka',
  '58': 'Karnataka',
  '59': 'Karnataka',
  '60': 'Tamil Nadu',
  '61': 'Tamil Nadu',
  '62': 'Tamil Nadu',
  '63': 'Tamil Nadu',
  '64': 'Tamil Nadu',
  '67': 'Kerala',
  '68': 'Kerala',
  '69': 'Kerala',
  '70': 'West Bengal',
  '71': 'West Bengal',
  '72': 'West Bengal',
  '73': 'West Bengal',
  '74': 'West Bengal',
  '75': 'Odisha',
  '76': 'Odisha',
  '77': 'Odisha',
  '78': 'Assam',
  '79': 'North-East India',
  '80': 'Bihar',
  '81': 'Bihar',
  '82': 'Bihar',
  '83': 'Jharkhand',
  '84': 'Bihar',
  '85': 'Bihar',
};

/**
 * Local fallback mapping an Indian 6-digit PIN code prefix to its State/UT.
 * Used when offline or if the postal lookup service is unavailable.
 */
export function lookupLocalPinState(rawPin: string): string | null {
  const clean = (rawPin || '').replace(/\s+/g, '');
  if (!/^[1-9][0-9]{5}$/.test(clean)) return null;
  if (clean.startsWith('68255')) return 'Lakshadweep';
  const p3 = clean.slice(0, 3);
  if (PIN_PREFIX_3_STATE[p3]) return PIN_PREFIX_3_STATE[p3];
  const p2 = clean.slice(0, 2);
  return PIN_PREFIX_2_STATE[p2] ?? null;
}

export interface PinLookupResult {
  city: string;
  state: string;
  source: 'api' | 'local';
}

/**
 * Resolves City and State from a 6-digit Indian PIN code using the free
 * India Post public API, falling back gracefully to local PIN-prefix mapping.
 * Never affects local shipping rate calculation.
 */
export async function fetchPinCityState(rawPin: string): Promise<PinLookupResult | null> {
  const clean = (rawPin || '').replace(/\s+/g, '');
  if (!/^[1-9][0-9]{5}$/.test(clean)) return null;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`, {
      signal: controller.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as Array<{
        Status?: string;
        PostOffice?: Array<{ District?: string; Block?: string; Name?: string; State?: string }>;
      }>;
      const entry = Array.isArray(data) ? data[0] : null;
      const po = entry?.Status === 'Success' ? entry.PostOffice?.[0] : null;
      if (po?.State) {
        const city =
          (po.District && po.District !== 'NA' ? po.District : '') ||
          (po.Block && po.Block !== 'NA' ? po.Block : '') ||
          po.Name ||
          '';
        return { city: city.trim(), state: po.State.trim(), source: 'api' };
      }
    }
  } catch {
    // Graceful fallback to local prefix mapping below
  } finally {
    window.clearTimeout(timer);
  }

  const fallbackState = lookupLocalPinState(clean);
  if (fallbackState) {
    return { city: '', state: fallbackState, source: 'local' };
  }
  return null;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let offsetX = x;
  let offsetY = y;

  if (imgRatio > boxRatio) {
    drawW = h * imgRatio;
    offsetX = x - (drawW - w) / 2;
  } else {
    drawH = w / imgRatio;
    offsetY = y - (drawH - h) / 2;
  }
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

function drawImageContainFitted(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = '#F3F5F7';
  ctx.fill();
  ctx.clip();

  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let offsetX = x;
  let offsetY = y;

  if (imgRatio > boxRatio) {
    drawH = w / imgRatio;
    offsetY = y + (h - drawH) / 2;
  } else {
    drawW = h * imgRatio;
    offsetX = x + (w - drawW) / 2;
  }
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();

  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/**
 * Draws a frosted mirror portrait inside a matte-black anodized aluminum frame
 * matching the main 3D studio wall presentation.
 */
function drawFramedMirrorArtwork(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number
) {
  const outerR = Math.max(4, Math.round(size * 0.032));
  const frameThickness = Math.max(8, Math.round(size * 0.062));

  // Soft studio wall drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(18, 20, 23, 0.24)';
  ctx.shadowBlur = Math.round(size * 0.14);
  ctx.shadowOffsetY = Math.round(size * 0.055);
  drawRoundedRect(ctx, x, y, size, size, outerR);
  ctx.fillStyle = '#121417';
  ctx.fill();
  ctx.restore();

  // Matte-black aluminum outer bevel gradient
  const frameGrad = ctx.createLinearGradient(x, y, x + size, y + size);
  frameGrad.addColorStop(0, '#2A2E34');
  frameGrad.addColorStop(0.5, '#131518');
  frameGrad.addColorStop(1, '#08090B');
  drawRoundedRect(ctx, x, y, size, size, outerR);
  ctx.fillStyle = frameGrad;
  ctx.fill();

  // Subtle top/left specular rim highlight on aluminum frame
  drawRoundedRect(ctx, x + 1, y + 1, size - 2, size - 2, Math.max(2, outerR - 1));
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Inner frosted mirror area
  const ix = x + frameThickness;
  const iy = y + frameThickness;
  const iSize = size - frameThickness * 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iSize, iSize);
  ctx.clip();

  const mirrorBg = ctx.createLinearGradient(ix, iy, ix + iSize, iy + iSize);
  mirrorBg.addColorStop(0, '#D7DEE4');
  mirrorBg.addColorStop(0.5, '#E9EEF2');
  mirrorBg.addColorStop(1, '#CFD7DD');
  ctx.fillStyle = mirrorBg;
  ctx.fillRect(ix, iy, iSize, iSize);

  if (img) {
    drawImageCover(ctx, img, ix, iy, iSize, iSize, 0);
  }

  // Subtle overhead profile-light sheen across top edge
  const topSheen = ctx.createLinearGradient(ix, iy, ix, iy + iSize * 0.24);
  topSheen.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  topSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = topSheen;
  ctx.fillRect(ix, iy, iSize, iSize * 0.24);

  // Inner rabbet recess shadow inside frame edges
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.lineWidth = 4;
  ctx.strokeRect(ix + 1, iy + 1, iSize - 2, iSize - 2);
  ctx.restore();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Renders a crisp high-resolution PNG Order Summary Card containing all order
 * details, pricing, delivery info, selected portrait preview, and optional
 * uploaded reference photo. Internal parcel dimensions are never included.
 */
export async function renderOrderSummaryCardPng(
  order: FourStepOrderSummary,
  portraitImgSrc: string,
  uploadedRefDataUrl: string | null,
  qrCanvas?: HTMLCanvasElement | null
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const [portraitImg, refImg] = await Promise.all([
    loadImage(portraitImgSrc),
    uploadedRefDataUrl ? loadImage(uploadedRefDataUrl) : Promise.resolve(null),
  ]);

  const width = 1080;
  const pad = 64;
  const cardX = 40;
  const cardY = 40;
  const cardW = width - cardX * 2;
  const innerW = cardW - pad * 2;

  // Measure dynamic address height before finalizing canvas size
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return null;
  mctx.font = '400 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const addressLines = wrapText(mctx, order.delivery.completeAddress.trim(), innerW - 48);

  const refCardH = refImg ? 560 : 0;
  const refToArtworkGap = refImg ? 26 : 0;
  const artworkCardH = refImg ? 182 : 228;
  const contentTop = 210;
  const mediaSectionHeight = refCardH + refToArtworkGap + artworkCardH;
  const pricingHeight = 224;
  const deliveryHeight = 220 + Math.max(1, addressLines.length) * 40;
  const qrSectionHeight = qrCanvas ? 290 : 0;
  const footerHeight = 98;
  const cardH =
    contentTop +
    mediaSectionHeight +
    36 +
    pricingHeight +
    32 +
    deliveryHeight +
    (qrCanvas ? 32 + qrSectionHeight : 0) +
    footerHeight;
  const height = cardH + cardY * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Frosted silver gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#EDF0F3');
  bg.addColorStop(0.5, '#E2E7EC');
  bg.addColorStop(1, '#ECEFF2');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle mirror gloss highlight
  const sheen = ctx.createRadialGradient(220, 140, 40, 220, 140, 620);
  sheen.addColorStop(0, 'rgba(255,255,255,0.75)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, width, height);

  // Outer card panel
  ctx.save();
  ctx.shadowColor = 'rgba(18, 20, 23, 0.08)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const x0 = cardX + pad;
  let y = cardY + 62;

  // Header
  ctx.fillStyle = '#121417';
  ctx.font = '600 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('AK KALAKAR®', x0, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#5C646D';
  ctx.font = '500 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(order.orderId, x0 + innerW, y);
  ctx.textAlign = 'left';

  y += 40;
  ctx.fillStyle = '#5C646D';
  ctx.font = '400 22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Frosted Mirror Order Bill', x0, y);

  const statusText =
    order.status === 'whatsapp_confirmed'
      ? 'CONFIRMED'
      : 'PAYMENT PENDING';
  ctx.textAlign = 'right';
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#121417';
  ctx.fillText(statusText, x0 + innerW, y);
  ctx.textAlign = 'left';

  y += 28;
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.1)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x0 + innerW, y);
  ctx.stroke();

  y += 38;

  const artworkTitle = getFullArtworkDisplayTitle(
    order.artworkTitle,
    order.artworkKind,
    order.customEdition
  );
  const artworkSizeLabel = order.sizeLabel || SIZE_DISPLAY_LABELS[order.sizeId];

  // SEPARATED MEDIA SECTIONS:
  // 1) Large prominent YOUR REFERENCE PHOTO card (when customer uploaded one)
  if (refImg) {
    drawRoundedRect(ctx, x0, y, innerW, refCardH, 26);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 20, 23, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header row inside Reference Photo card
    ctx.fillStyle = '#121417';
    ctx.beginPath();
    ctx.arc(x0 + 34, y + 38, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('YOUR REFERENCE PHOTO', x0 + 52, y + 45);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#5C646D';
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Uploaded by Customer', x0 + innerW - 28, y + 44);
    ctx.textAlign = 'left';

    // Large contained image so faces & details are never cropped
    const refImgPad = 24;
    const refImgX = x0 + refImgPad;
    const refImgY = y + 66;
    const refImgW = innerW - refImgPad * 2;
    const refImgH = refCardH - 96;
    drawImageContainFitted(ctx, refImg, refImgX, refImgY, refImgW, refImgH, 18);

    y += refCardH + refToArtworkGap;
  }

  // 2) Distinct compact SELECTED ARTWORK card (smaller framed studio mirror)
  drawRoundedRect(ctx, x0, y, innerW, artworkCardH, 24);
  ctx.fillStyle = 'rgba(235, 239, 243, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.10)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const mirrorSize = refImg ? 132 : 176;
  const mirrorX = x0 + 26;
  const mirrorY = y + Math.round((artworkCardH - mirrorSize) / 2);
  const isAlreadyFramedStudioPhoto = /_framed\.(jpg|jpeg|png|webp)(\?|$)/i.test(
    portraitImgSrc || ''
  );
  if (isAlreadyFramedStudioPhoto && portraitImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(18, 20, 23, 0.16)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    drawRoundedRect(ctx, mirrorX, mirrorY, mirrorSize, mirrorSize, 14);
    ctx.fillStyle = '#D9D8D4';
    ctx.fill();
    ctx.restore();

    drawImageCover(ctx, portraitImg, mirrorX, mirrorY, mirrorSize, mirrorSize, 14);

    drawRoundedRect(ctx, mirrorX, mirrorY, mirrorSize, mirrorSize, 14);
    ctx.strokeStyle = 'rgba(18, 20, 23, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    drawFramedMirrorArtwork(ctx, portraitImg, mirrorX, mirrorY, mirrorSize);
  }

  const infoX = mirrorX + mirrorSize + 36;
  const infoMidY = y + artworkCardH / 2;

  ctx.fillStyle = '#5C646D';
  ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('SELECTED ARTWORK', infoX, infoMidY - (refImg ? 32 : 42));

  ctx.fillStyle = '#121417';
  ctx.font = refImg
    ? '600 34px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    : '600 40px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(artworkTitle, infoX, infoMidY + (refImg ? 10 : 8));

  ctx.fillStyle = '#434950';
  ctx.font = refImg
    ? '400 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    : '400 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(artworkSizeLabel, infoX, infoMidY + (refImg ? 46 : 52));

  ctx.textAlign = 'right';
  ctx.fillStyle = '#5C646D';
  ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Framed Mirror', x0 + innerW - 28, infoMidY + 6);
  ctx.textAlign = 'left';

  y += artworkCardH + 36;

  // Pricing Box
  const priceBoxY = y;
  const priceBoxH = 224;
  drawRoundedRect(ctx, x0, priceBoxY, innerW, priceBoxH, 24);
  ctx.fillStyle = 'rgba(235, 239, 243, 0.75)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const px = x0 + 30;
  const pr = x0 + innerW - 30;

  ctx.fillStyle = '#434950';
  ctx.font = '400 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Price', px, priceBoxY + 56);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#121417';
  ctx.font = '500 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(formatINR(order.productPrice), pr, priceBoxY + 56);
  ctx.textAlign = 'left';

  const shippingLabel = order.shippingZoneLabel
    ? `Shipping (${order.shippingZoneLabel})`
    : 'Shipping';
  const shippingVal =
    order.deliveryCharge === null
      ? 'Manual confirmation'
      : order.deliveryCharge === 0
        ? 'Free'
        : formatINR(order.deliveryCharge);

  ctx.fillStyle = '#434950';
  ctx.font = '400 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(shippingLabel, px, priceBoxY + 112);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#121417';
  ctx.font =
    order.deliveryCharge === null
      ? '500 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
      : '500 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(shippingVal, pr, priceBoxY + 112);
  ctx.textAlign = 'left';

  ctx.strokeStyle = 'rgba(18, 20, 23, 0.1)';
  ctx.beginPath();
  ctx.moveTo(px, priceBoxY + 138);
  ctx.lineTo(pr, priceBoxY + 138);
  ctx.stroke();

  const totalText =
    order.deliveryCharge === null
      ? `${formatINR(order.productPrice)} + Shipping`
      : formatINR(order.finalAmount);

  ctx.fillStyle = '#121417';
  ctx.font = '600 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Total', px, priceBoxY + 188);
  ctx.textAlign = 'right';
  ctx.font = '600 36px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(totalText, pr, priceBoxY + 188);
  ctx.textAlign = 'left';

  y = priceBoxY + priceBoxH + 34;

  // Delivery Box
  const delBoxY = y;
  const delBoxH = 220 + Math.max(1, addressLines.length) * 40;
  drawRoundedRect(ctx, x0, delBoxY, innerW, delBoxH, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  let dy = delBoxY + 50;
  ctx.fillStyle = '#5C646D';
  ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('DELIVERY DETAILS', px, dy);

  dy += 46;
  ctx.fillStyle = '#121417';
  ctx.font = '600 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(order.delivery.fullName.trim(), px, dy);

  dy += 42;
  ctx.fillStyle = '#434950';
  ctx.font = '400 26px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`WhatsApp: ${order.delivery.whatsappNumber.trim()}`, px, dy);

  dy += 46;
  ctx.fillStyle = '#121417';
  ctx.font = '400 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  for (const line of addressLines) {
    ctx.fillText(line, px, dy);
    dy += 38;
  }

  dy += 12;
  ctx.fillStyle = '#434950';
  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(
    `${order.delivery.city.trim()}, ${order.delivery.state.trim()} — ${order.delivery.pinCode.replace(/\s+/g, '')}`,
    px,
    dy
  );

  y = delBoxY + delBoxH;

  // UPI Payment QR Code Box
  if (qrCanvas) {
    const qrBoxY = y + 32;
    const qrBoxH = 290;
    drawRoundedRect(ctx, x0, qrBoxY, innerW, qrBoxH, 24);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 20, 23, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Crisp QR image on the left (disable smoothing so phone scanners lock immediately)
    const qrDrawSize = 232;
    const qrX = x0 + 28;
    const qrY = qrBoxY + (qrBoxH - qrDrawSize) / 2;

    drawRoundedRect(ctx, qrX - 8, qrY - 8, qrDrawSize + 16, qrDrawSize + 16, 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(18, 20, 23, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(qrCanvas, qrX, qrY, qrDrawSize, qrDrawSize);
    ctx.restore();

    // Payment details on the right
    const infoX = qrX + qrDrawSize + 44;
    ctx.fillStyle = '#5C646D';
    ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('SCAN TO PAY · UPI', infoX, qrBoxY + 68);

    ctx.fillStyle = '#121417';
    if (order.deliveryCharge === null) {
      ctx.font = '600 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText('Pay after shipping', infoX, qrBoxY + 116);
      ctx.font = '400 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = '#434950';
      ctx.fillText('confirmation on WhatsApp', infoX, qrBoxY + 150);
    } else {
      ctx.font = '600 44px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(formatINR(order.finalAmount), infoX, qrBoxY + 124);
    }

    ctx.fillStyle = '#121417';
    ctx.font = '500 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`UPI: ${UPI_ID}`, infoX, qrBoxY + 194);

    ctx.fillStyle = '#5C646D';
    ctx.font = '400 21px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('GPay  ·  PhonePe  ·  Paytm  ·  BHIM', infoX, qrBoxY + 234);
  }

  // Footer
  const footerY = cardY + cardH - 40;
  ctx.fillStyle = '#5C646D';
  ctx.font = '400 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'Order is confirmed only after WhatsApp confirmation.',
    width / 2,
    footerY
  );
  ctx.textAlign = 'left';

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}

function drawDewDroplet(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
) {
  ctx.save();
  // Soft drop shadow beneath condensation bead
  ctx.beginPath();
  ctx.arc(cx + r * 0.14, cy + r * 0.24, r * 1.04, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(28, 38, 48, 0.13)';
  ctx.fill();

  // Translucent water lens body
  const body = ctx.createRadialGradient(
    cx - r * 0.28,
    cy - r * 0.28,
    r * 0.08,
    cx,
    cy,
    r
  );
  body.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
  body.addColorStop(0.55, 'rgba(220, 230, 238, 0.42)');
  body.addColorStop(1, 'rgba(130, 146, 162, 0.34)');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();

  // Rim highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = Math.max(0.8, r * 0.08);
  ctx.stroke();

  // Crisp upper-left specular pinpoint
  ctx.beginPath();
  ctx.ellipse(
    cx - r * 0.32,
    cy - r * 0.32,
    r * 0.24,
    r * 0.16,
    -Math.PI / 4,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.restore();
}

function drawCornerTicks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len = 16
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  // Top-right
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  // Bottom-left
  ctx.moveTo(x, y + h - len);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + len, y + h);
  // Bottom-right
  ctx.moveTo(x + w - len, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
  ctx.restore();
}

function drawPaidSealBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();
  // Soft luminous halo
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.35);
  halo.addColorStop(0, 'rgba(29, 90, 68, 0.14)');
  halo.addColorStop(1, 'rgba(29, 90, 68, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.35, 0, Math.PI * 2);
  ctx.fill();

  // Outer engraved ring
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(235, 244, 240, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(29, 90, 68, 0.58)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner fine dotted ring
  ctx.beginPath();
  ctx.setLineDash([4, 4]);
  ctx.arc(cx, cy, radius - 7, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(29, 90, 68, 0.36)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.setLineDash([]);

  // Checkmark glyph centered
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.28, cy + radius * 0.02);
  ctx.lineTo(cx - radius * 0.06, cy + radius * 0.24);
  ctx.lineTo(cx + radius * 0.3, cy - radius * 0.18);
  ctx.strokeStyle = '#1D5A44';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders a museum-grade, frosted Dew Art Collector's Receipt & Acquisition Card
 * once a customer's payment is confirmed. Designed to mirror the gallery theme
 * with sunlit slate mist, delicate dew droplets, framed mirror artwork, and
 * fine-art provenance typography.
 */
export async function renderPaidReceiptCardPng(
  order: FourStepOrderSummary,
  portraitImgSrc: string,
  uploadedRefDataUrl: string | null,
  paidDateIso?: string | null
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
  } catch {
    // Proceed cleanly with fallback fonts
  }

  const [portraitImg, refImg] = await Promise.all([
    loadImage(portraitImgSrc),
    uploadedRefDataUrl ? loadImage(uploadedRefDataUrl) : Promise.resolve(null),
  ]);

  const width = 1080;
  const pad = 74;
  const cardX = 56;
  const cardY = 56;
  const cardW = width - cardX * 2;
  const innerW = cardW - pad * 2;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return null;
  mctx.font = '300 24px Outfit, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const addressLines = wrapText(mctx, order.delivery.completeAddress.trim(), innerW - 60);

  const headerH = 196;
  const sealSectionH = 186;
  const quoteH = 82;
  const artworkCardH = 264;
  const ledgerH = 318;
  const collectorH = 212 + Math.max(1, addressLines.length) * 34;
  const assuranceH = 112;
  const footerH = 160;
  const cardH =
    headerH +
    sealSectionH +
    quoteH +
    artworkCardH +
    36 +
    ledgerH +
    32 +
    collectorH +
    32 +
    assuranceH +
    footerH;
  const height = cardH + cardY * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // 1. Frosted Dew Art silver-slate gallery backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#E3E9EF');
  bg.addColorStop(0.45, '#CFD8E2');
  bg.addColorStop(1, '#DCE3EA');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Warm diagonal morning gallery sunlight bloom from upper-left
  const sunGlow = ctx.createRadialGradient(180, 120, 40, 260, 220, 780);
  sunGlow.addColorStop(0, 'rgba(255, 234, 196, 0.56)');
  sunGlow.addColorStop(0.48, 'rgba(255, 228, 186, 0.18)');
  sunGlow.addColorStop(1, 'rgba(255, 228, 186, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, width, height);

  // Soft diagonal architectural shadow wash on right
  ctx.save();
  ctx.fillStyle = 'rgba(28, 38, 50, 0.055)';
  ctx.beginPath();
  ctx.moveTo(width * 0.62, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, height * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Delicate condensation dew droplets along frosted outer margins
  const droplets: Array<[number, number, number]> = [
    [28, 160, 10],
    [40, 215, 5],
    [22, 340, 14],
    [44, 412, 6],
    [30, 620, 9],
    [20, 880, 13],
    [42, 960, 5],
    [26, 1220, 11],
    [38, 1460, 6],
    [width - 28, 140, 12],
    [width - 42, 240, 5],
    [width - 22, 410, 8],
    [width - 36, 560, 14],
    [width - 20, 780, 6],
    [width - 32, 1040, 11],
    [width - 40, 1310, 7],
    [width - 24, 1520, 10],
  ];
  for (const [dx, dy, dr] of droplets) {
    if (dy < height - 60) {
      drawDewDroplet(ctx, dx, dy, dr);
    }
  }

  // 2. Main Frosted Gallery Mat Card
  ctx.save();
  ctx.shadowColor = 'rgba(18, 22, 28, 0.14)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 30);
  ctx.fillStyle = 'rgba(252, 253, 254, 0.90)';
  ctx.fill();
  ctx.restore();

  // Outer specular bevel border
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 30);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Inner museum mat double hairline frame
  const matInset = 22;
  drawRoundedRect(
    ctx,
    cardX + matInset,
    cardY + matInset,
    cardW - matInset * 2,
    cardH - matInset * 2,
    18
  );
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.11)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  drawCornerTicks(
    ctx,
    cardX + matInset + 10,
    cardY + matInset + 10,
    cardW - (matInset + 10) * 2,
    cardH - (matInset + 10) * 2,
    18
  );

  const x0 = cardX + pad;
  const xr = x0 + innerW;
  let y = cardY + 92;

  // 3. Header Lockup: AK KALAKAR + Dew Art script + COLLECTOR RECEIPT
  ctx.fillStyle = '#121417';
  ctx.font = '300 34px Syne, Outfit, -apple-system, sans-serif';
  ctx.fillText('AK KALAKAR®', x0, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#5C646D';
  ctx.font = '500 16px Outfit, -apple-system, sans-serif';
  ctx.fillText('COLLECTOR RECEIPT', xr, y - 16);
  ctx.fillStyle = '#121417';
  ctx.font = '500 24px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(order.orderId, xr, y + 16);
  ctx.textAlign = 'left';

  // Handwritten Dew Art sub-mark
  ctx.fillStyle = '#2B3138';
  ctx.font = '400 46px Sacramento, Georgia, serif';
  ctx.fillText('Dew Art', x0 + 2, y + 48);
  ctx.fillStyle = '#5C646D';
  ctx.font = '400 14px Outfit, -apple-system, sans-serif';
  ctx.fillText('FROSTED MIRROR STUDIO  ·  INDIA', x0 + 178, y + 36);

  y += 82;
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.12)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(xr, y);
  ctx.stroke();

  // 4. Engraved Payment Confirmed Seal
  y += 74;
  drawPaidSealBadge(ctx, width / 2, y, 42);

  y += 76;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1D5A44';
  ctx.font = '500 18px Outfit, -apple-system, sans-serif';
  ctx.fillText('PAYMENT CONFIRMED  ·  ACQUISITION SETTLED', width / 2, y);

  const formattedPaidDate = (() => {
    const raw = paidDateIso || order.createdAtIso;
    const d = raw ? new Date(raw) : new Date();
    if (Number.isNaN(d.getTime())) return 'Confirmed';
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  })();

  y += 30;
  ctx.fillStyle = '#5C646D';
  ctx.font = '300 20px Outfit, -apple-system, sans-serif';
  ctx.fillText(`Received on ${formattedPaidDate}`, width / 2, y);

  // 5. Poetic Gallery Quote
  y += 58;
  ctx.fillStyle = '#2B3138';
  ctx.font = 'italic 300 26px Georgia, "Times New Roman", serif';
  ctx.fillText('“A fleeting reflection, now crafted to stay.”', width / 2, y);
  ctx.textAlign = 'left';

  y += 42;

  const artworkTitle = getFullArtworkDisplayTitle(
    order.artworkTitle,
    order.artworkKind,
    order.customEdition
  );
  const artworkSizeLabel = order.sizeLabel || SIZE_DISPLAY_LABELS[order.sizeId];

  // 6. Framed Artwork Gallery Showcase (plus optional Reference Portrait window)
  const showcaseY = y;
  drawRoundedRect(ctx, x0, showcaseY, innerW, artworkCardH, 24);
  const showcaseGrad = ctx.createLinearGradient(x0, showcaseY, x0 + innerW, showcaseY + artworkCardH);
  showcaseGrad.addColorStop(0, '#EDF1F4');
  showcaseGrad.addColorStop(1, '#E2E7ED');
  ctx.fillStyle = showcaseGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.09)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const mirrorSize = 188;
  const mirrorX = x0 + 36;
  const mirrorY = showcaseY + Math.round((artworkCardH - mirrorSize) / 2);
  const isAlreadyFramedStudioPhoto = /_framed\.(jpg|jpeg|png|webp)(\?|$)/i.test(
    portraitImgSrc || ''
  );
  if (isAlreadyFramedStudioPhoto && portraitImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(18, 20, 23, 0.22)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 9;
    drawRoundedRect(ctx, mirrorX, mirrorY, mirrorSize, mirrorSize, 14);
    ctx.fillStyle = '#D9D8D4';
    ctx.fill();
    ctx.restore();
    drawImageCover(ctx, portraitImg, mirrorX, mirrorY, mirrorSize, mirrorSize, 14);
    drawRoundedRect(ctx, mirrorX, mirrorY, mirrorSize, mirrorSize, 14);
    ctx.strokeStyle = 'rgba(18, 20, 23, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    drawFramedMirrorArtwork(ctx, portraitImg, mirrorX, mirrorY, mirrorSize);
  }

  const refThumbSize = refImg ? 116 : 0;
  const infoX = mirrorX + mirrorSize + 40;
  const infoMidY = showcaseY + artworkCardH / 2;

  ctx.fillStyle = '#5C646D';
  ctx.font = '500 14px Outfit, -apple-system, sans-serif';
  ctx.fillText('COMMISSIONED WORK', infoX, infoMidY - 56);

  ctx.fillStyle = '#121417';
  ctx.font = '400 36px Syne, Outfit, -apple-system, sans-serif';
  ctx.fillText(artworkTitle, infoX, infoMidY - 8);

  ctx.fillStyle = '#2B3138';
  ctx.font = '300 22px Outfit, -apple-system, sans-serif';
  ctx.fillText(`${artworkSizeLabel}  ·  Framed Mirror`, infoX, infoMidY + 28);

  ctx.fillStyle = '#5C646D';
  ctx.font = '300 18px Outfit, -apple-system, sans-serif';
  ctx.fillText('Low-Iron Silvered Glass · Satin Frost Etch', infoX, infoMidY + 60);

  if (refImg) {
    const rx = xr - refThumbSize - 28;
    const ry = showcaseY + Math.round((artworkCardH - refThumbSize) / 2) - 8;
    drawImageContainFitted(ctx, refImg, rx, ry, refThumbSize, refThumbSize, 12);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5C646D';
    ctx.font = '400 12px Outfit, -apple-system, sans-serif';
    ctx.fillText('REFERENCE', rx + refThumbSize / 2, ry + refThumbSize + 22);
    ctx.textAlign = 'left';
  }

  y = showcaseY + artworkCardH + 36;

  // 7. Acquisition Ledger
  const ledgerY = y;
  drawRoundedRect(ctx, x0, ledgerY, innerW, ledgerH, 22);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.09)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const lx = x0 + 34;
  const lr = xr - 34;
  let ly = ledgerY + 46;

  ctx.fillStyle = '#5C646D';
  ctx.font = '500 14px Outfit, -apple-system, sans-serif';
  ctx.fillText('ACQUISITION LEDGER', lx, ly);

  const drawLedgerRow = (label: string, value: string, mono = true) => {
    ly += 44;
    ctx.fillStyle = '#434950';
    ctx.font = '300 22px Outfit, -apple-system, sans-serif';
    ctx.fillText(label, lx, ly);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#121417';
    ctx.font = mono
      ? '400 22px "JetBrains Mono", ui-monospace, monospace'
      : '400 21px Outfit, -apple-system, sans-serif';
    ctx.fillText(value, lr, ly);
    ctx.textAlign = 'left';
  };

  drawLedgerRow('Artwork Price', formatINR(order.productPrice));
  const shippingLabel = order.shippingZoneLabel
    ? `Studio Packing & Dispatch (${order.shippingZoneLabel})`
    : 'Studio Packing & Dispatch';
  const shippingVal =
    order.deliveryCharge === null
      ? 'Confirmed with Studio'
      : order.deliveryCharge === 0
        ? 'Complimentary'
        : formatINR(order.deliveryCharge);
  drawLedgerRow(shippingLabel, shippingVal, order.deliveryCharge !== null && order.deliveryCharge > 0);
  drawLedgerRow('Payment Method', 'Direct Studio Transfer · UPI', false);

  ly += 28;
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.12)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(lx, ly);
  ctx.lineTo(lr, ly);
  ctx.stroke();

  ly += 54;
  ctx.fillStyle = '#1D5A44';
  ctx.font = '500 24px Outfit, -apple-system, sans-serif';
  ctx.fillText('Amount Paid', lx, ly);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#121417';
  ctx.font = '500 36px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(formatINR(order.finalAmount), lr, ly + 4);
  ctx.textAlign = 'left';

  ly += 34;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#1D5A44';
  ctx.font = '500 14px Outfit, -apple-system, sans-serif';
  ctx.fillText('SETTLED IN FULL  ·  ₹0 BALANCE DUE', lr, ly);
  ctx.textAlign = 'left';

  y = ledgerY + ledgerH + 32;

  // 8. Collector & Provenance Details
  const colY = y;
  drawRoundedRect(ctx, x0, colY, innerW, collectorH, 22);
  ctx.fillStyle = 'rgba(244, 247, 250, 0.80)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.08)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  let cy = colY + 46;
  ctx.fillStyle = '#5C646D';
  ctx.font = '500 14px Outfit, -apple-system, sans-serif';
  ctx.fillText('COLLECTOR & DELIVERY', lx, cy);

  cy += 42;
  ctx.fillStyle = '#121417';
  ctx.font = '400 28px Outfit, -apple-system, sans-serif';
  ctx.fillText(order.delivery.fullName.trim(), lx, cy);

  cy += 34;
  ctx.fillStyle = '#434950';
  ctx.font = '400 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(order.delivery.whatsappNumber.trim(), lx, cy);

  cy += 40;
  ctx.fillStyle = '#2B3138';
  ctx.font = '300 22px Outfit, -apple-system, sans-serif';
  for (const line of addressLines) {
    ctx.fillText(line, lx, cy);
    cy += 34;
  }

  cy += 10;
  ctx.fillStyle = '#434950';
  ctx.font = '400 21px Outfit, -apple-system, sans-serif';
  ctx.fillText(
    `${order.delivery.city.trim()}, ${order.delivery.state.trim()} — ${order.delivery.pinCode.replace(/\s+/g, '')}`,
    lx,
    cy
  );

  y = colY + collectorH + 32;

  // 9. Studio Assurance Strip
  const assY = y;
  drawRoundedRect(ctx, x0, assY, innerW, assuranceH, 20);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.08)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#2B3138';
  ctx.font = '400 18px Outfit, -apple-system, sans-serif';
  ctx.fillText(
    'Hand-Etched in Studio   ·   Insured Protective Packaging   ·   Made to Order',
    width / 2,
    assY + 48
  );
  ctx.fillStyle = '#5C646D';
  ctx.font = '300 16px Outfit, -apple-system, sans-serif';
  ctx.fillText(
    'Every reflection is individually finished and checked before leaving our studio.',
    width / 2,
    assY + 80
  );

  // 10. Signature Sign-off
  const signY = assY + assuranceH + 66;
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.14)';
  ctx.beginPath();
  ctx.moveTo(x0 + 140, signY - 30);
  ctx.lineTo(xr - 140, signY - 30);
  ctx.stroke();

  ctx.fillStyle = '#121417';
  ctx.font = '400 22px Syne, Outfit, -apple-system, sans-serif';
  ctx.fillText('Thank you for welcoming AK KALAKAR into your space.', width / 2, signY + 6);

  ctx.fillStyle = '#5C646D';
  ctx.font = '300 17px Outfit, -apple-system, sans-serif';
  ctx.fillText('Anuj Kurothe  ·  Artist & Founder  ·  AK KALAKAR® Studio', width / 2, signY + 38);
  ctx.textAlign = 'left';

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.96);
  });
}

function drawShippedSealBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.35);
  halo.addColorStop(0, 'rgba(38, 62, 86, 0.14)');
  halo.addColorStop(1, 'rgba(38, 62, 86, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(235, 241, 247, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(38, 62, 86, 0.56)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.setLineDash([4, 4]);
  ctx.arc(cx, cy, radius - 7, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(38, 62, 86, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.setLineDash([]);

  // Minimal directional arrow glyph symbolizing dispatch in transit
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.32, cy);
  ctx.lineTo(cx + radius * 0.28, cy);
  ctx.moveTo(cx + radius * 0.06, cy - radius * 0.22);
  ctx.lineTo(cx + radius * 0.28, cy);
  ctx.lineTo(cx + radius * 0.06, cy + radius * 0.22);
  ctx.strokeStyle = '#263E56';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders a frosted Dew Art "Completed & Dispatched" Dispatch Card PNG
 * when an artwork is completed and shipped to the collector.
 */
export async function renderShippedCardPng(
  order: FourStepOrderSummary,
  portraitImgSrc: string,
  uploadedRefDataUrl: string | null,
  shippedDateIso?: string | null
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
  } catch {
    // Proceed cleanly with fallback fonts
  }

  const [portraitImg, refImg] = await Promise.all([
    loadImage(portraitImgSrc),
    uploadedRefDataUrl ? loadImage(uploadedRefDataUrl) : Promise.resolve(null),
  ]);

  const width = 1080;
  const pad = 74;
  const cardX = 56;
  const cardY = 56;
  const cardW = width - cardX * 2;
  const innerW = cardW - pad * 2;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return null;
  mctx.font = '300 24px Outfit, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const addressLines = wrapText(mctx, order.delivery.completeAddress.trim(), innerW - 60);

  const headerH = 196;
  const sealSectionH = 186;
  const quoteH = 82;
  const artworkCardH = 264;
  const collectorH = 212 + Math.max(1, addressLines.length) * 34;
  const careH = 128;
  const footerH = 160;
  const cardH =
    headerH +
    sealSectionH +
    quoteH +
    artworkCardH +
    36 +
    collectorH +
    32 +
    careH +
    footerH;
  const height = cardH + cardY * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#E3E9EF');
  bg.addColorStop(0.5, '#CFD8E2');
  bg.addColorStop(1, '#DAE2EA');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const sunGlow = ctx.createRadialGradient(width - 180, 120, 40, width - 220, 220, 760);
  sunGlow.addColorStop(0, 'rgba(255, 236, 202, 0.48)');
  sunGlow.addColorStop(0.5, 'rgba(255, 230, 192, 0.14)');
  sunGlow.addColorStop(1, 'rgba(255, 230, 192, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, width, height);

  const droplets: Array<[number, number, number]> = [
    [28, 170, 10],
    [40, 240, 5],
    [24, 420, 13],
    [32, 740, 9],
    [26, 1060, 12],
    [width - 28, 150, 11],
    [width - 40, 280, 5],
    [width - 24, 520, 13],
    [width - 34, 860, 8],
    [width - 26, 1160, 11],
  ];
  for (const [dx, dy, dr] of droplets) {
    if (dy < height - 60) {
      drawDewDroplet(ctx, dx, dy, dr);
    }
  }

  ctx.save();
  ctx.shadowColor = 'rgba(18, 22, 28, 0.14)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 30);
  ctx.fillStyle = 'rgba(252, 253, 254, 0.90)';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 30);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const matInset = 22;
  drawRoundedRect(
    ctx,
    cardX + matInset,
    cardY + matInset,
    cardW - matInset * 2,
    cardH - matInset * 2,
    18
  );
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.11)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  drawCornerTicks(
    ctx,
    cardX + matInset + 10,
    cardY + matInset + 10,
    cardW - (matInset + 10) * 2,
    cardH - (matInset + 10) * 2,
    18
  );

  const x0 = cardX + pad;
  const xr = x0 + innerW;
  const lx = x0 + 34;
  let y = cardY + 92;

  ctx.fillStyle = '#121417';
  ctx.font = '300 34px Syne, Outfit, -apple-system, sans-serif';
  ctx.fillText('AK KALAKAR®', x0, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#5C646D';
  ctx.font = '500 16px Outfit, -apple-system, sans-serif';
  ctx.fillText('DISPATCH CARD', xr, y - 16);
  ctx.fillStyle = '#121417';
  ctx.font = '500 24px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(order.orderId, xr, y + 16);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#2B3138';
  ctx.font = '400 46px Sacramento, Georgia, serif';
  ctx.fillText('Dew Art', x0 + 2, y + 48);
  ctx.fillStyle = '#5C646D';
  ctx.font = '400 14px Outfit, -apple-system, sans-serif';
  ctx.fillText('COMPLETED  ·  ON ITS WAY', x0 + 178, y + 36);

  y += 82;
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.12)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(xr, y);
  ctx.stroke();

  y += 74;
  drawShippedSealBadge(ctx, width / 2, y, 42);

  y += 76;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#263E56';
  ctx.font = '500 18px Outfit, -apple-system, sans-serif';
  ctx.fillText('COMPLETED  &  DISPATCHED', width / 2, y);

  const formattedDate = (() => {
    const raw = shippedDateIso || order.createdAtIso;
    const d = raw ? new Date(raw) : new Date();
    if (Number.isNaN(d.getTime())) return 'Dispatched';
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  })();

  y += 30;
  ctx.fillStyle = '#5C646D';
  ctx.font = '300 20px Outfit, -apple-system, sans-serif';
  ctx.fillText(`Shipped on ${formattedDate}`, width / 2, y);

  y += 58;
  ctx.fillStyle = '#2B3138';
  ctx.font = 'italic 300 26px Georgia, "Times New Roman", serif';
  ctx.fillText('“Handle gently, unwrap slowly.”', width / 2, y);
  ctx.textAlign = 'left';

  y += 42;

  const artworkTitle = getFullArtworkDisplayTitle(
    order.artworkTitle,
    order.artworkKind,
    order.customEdition
  );
  const artworkSizeLabel = order.sizeLabel || SIZE_DISPLAY_LABELS[order.sizeId];

  const showcaseY = y;
  drawRoundedRect(ctx, x0, showcaseY, innerW, artworkCardH, 24);
  const showcaseGrad = ctx.createLinearGradient(x0, showcaseY, x0 + innerW, showcaseY + artworkCardH);
  showcaseGrad.addColorStop(0, '#EDF1F4');
  showcaseGrad.addColorStop(1, '#E2E7ED');
  ctx.fillStyle = showcaseGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.09)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const mirrorSize = 188;
  const mirrorX = x0 + 36;
  const mirrorY = showcaseY + Math.round((artworkCardH - mirrorSize) / 2);
  const isAlreadyFramedStudioPhoto = /_framed\.(jpg|jpeg|png|webp)(\?|$)/i.test(
    portraitImgSrc || ''
  );
  if (isAlreadyFramedStudioPhoto && portraitImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(18, 20, 23, 0.22)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 9;
    drawRoundedRect(ctx, mirrorX, mirrorY, mirrorSize, mirrorSize, 14);
    ctx.fillStyle = '#D9D8D4';
    ctx.fill();
    ctx.restore();
    drawImageCover(ctx, portraitImg, mirrorX, mirrorY, mirrorSize, mirrorSize, 14);
    drawRoundedRect(ctx, mirrorX, mirrorY, mirrorSize, mirrorSize, 14);
    ctx.strokeStyle = 'rgba(18, 20, 23, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    drawFramedMirrorArtwork(ctx, portraitImg, mirrorX, mirrorY, mirrorSize);
  }

  const refThumbSize = refImg ? 116 : 0;
  const infoX = mirrorX + mirrorSize + 40;
  const infoMidY = showcaseY + artworkCardH / 2;

  ctx.fillStyle = '#5C646D';
  ctx.font = '500 14px Outfit, -apple-system, sans-serif';
  ctx.fillText('DISPATCHED ARTWORK', infoX, infoMidY - 56);

  ctx.fillStyle = '#121417';
  ctx.font = '400 36px Syne, Outfit, -apple-system, sans-serif';
  ctx.fillText(artworkTitle, infoX, infoMidY - 8);

  ctx.fillStyle = '#2B3138';
  ctx.font = '300 22px Outfit, -apple-system, sans-serif';
  ctx.fillText(`${artworkSizeLabel}  ·  Framed Mirror`, infoX, infoMidY + 28);

  ctx.fillStyle = '#263E56';
  ctx.font = '400 17px Outfit, -apple-system, sans-serif';
  ctx.fillText('Packed in protective studio layers', infoX, infoMidY + 60);

  if (refImg) {
    const rx = xr - refThumbSize - 28;
    const ry = showcaseY + Math.round((artworkCardH - refThumbSize) / 2) - 8;
    drawImageContainFitted(ctx, refImg, rx, ry, refThumbSize, refThumbSize, 12);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5C646D';
    ctx.font = '400 12px Outfit, -apple-system, sans-serif';
    ctx.fillText('REFERENCE', rx + refThumbSize / 2, ry + refThumbSize + 22);
    ctx.textAlign = 'left';
  }

  y = showcaseY + artworkCardH + 36;

  const colY = y;
  drawRoundedRect(ctx, x0, colY, innerW, collectorH, 22);
  ctx.fillStyle = 'rgba(244, 247, 250, 0.80)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.08)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  let cy = colY + 46;
  ctx.fillStyle = '#5C646D';
  ctx.font = '500 14px Outfit, -apple-system, sans-serif';
  ctx.fillText('SHIPPING TO', lx, cy);

  cy += 42;
  ctx.fillStyle = '#121417';
  ctx.font = '400 28px Outfit, -apple-system, sans-serif';
  ctx.fillText(order.delivery.fullName.trim(), lx, cy);

  cy += 34;
  ctx.fillStyle = '#434950';
  ctx.font = '400 20px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(order.delivery.whatsappNumber.trim(), lx, cy);

  cy += 40;
  ctx.fillStyle = '#2B3138';
  ctx.font = '300 22px Outfit, -apple-system, sans-serif';
  for (const line of addressLines) {
    ctx.fillText(line, lx, cy);
    cy += 34;
  }

  cy += 10;
  ctx.fillStyle = '#434950';
  ctx.font = '400 21px Outfit, -apple-system, sans-serif';
  ctx.fillText(
    `${order.delivery.city.trim()}, ${order.delivery.state.trim()} — ${order.delivery.pinCode.replace(/\s+/g, '')}`,
    lx,
    cy
  );

  y = colY + collectorH + 32;

  const careY = y;
  drawRoundedRect(ctx, x0, careY, innerW, careH, 20);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.08)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#2B3138';
  ctx.font = '400 18px Outfit, -apple-system, sans-serif';
  ctx.fillText('UNBOXING & CARE', width / 2, careY + 46);
  ctx.fillStyle = '#5C646D';
  ctx.font = '300 17px Outfit, -apple-system, sans-serif';
  ctx.fillText(
    'Wipe gently with a dry microfiber cloth. Avoid harsh chemicals on the frosted surface.',
    width / 2,
    careY + 84
  );

  const signY = careY + careH + 66;
  ctx.strokeStyle = 'rgba(18, 20, 23, 0.14)';
  ctx.beginPath();
  ctx.moveTo(x0 + 140, signY - 30);
  ctx.lineTo(xr - 140, signY - 30);
  ctx.stroke();

  ctx.fillStyle = '#121417';
  ctx.font = '400 22px Syne, Outfit, -apple-system, sans-serif';
  ctx.fillText('We hope this reflection stays with you.', width / 2, signY + 6);

  ctx.fillStyle = '#5C646D';
  ctx.font = '300 17px Outfit, -apple-system, sans-serif';
  ctx.fillText('Anuj Kurothe  ·  Artist & Founder  ·  AK KALAKAR® Studio', width / 2, signY + 38);
  ctx.textAlign = 'left';

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.96);
  });
}

export function downloadOrderCardBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Attempts to share strictly the PNG image file via Web Share API (no text).
 * Returns 'shared' on native mobile sheet share, or 'unsupported' when the
 * caller should download + copy image and open blank WhatsApp chat instead.
 */
export async function shareOrderCardImageOnly(
  blob: Blob,
  filename: string
): Promise<'shared' | 'unsupported'> {
  try {
    const file = new File([blob], filename, { type: 'image/png' });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    if (
      typeof navigator.share === 'function' &&
      (!nav.canShare || nav.canShare({ files: [file] }))
    ) {
      await navigator.share({
        files: [file],
      });
      return 'shared';
    }
  } catch {
    // Fall back to download + clipboard copy + blank wa.me chat
  }
  return 'unsupported';
}
