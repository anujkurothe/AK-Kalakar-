import type { MirrorSizeId } from './pricing';

export type ShippingZoneId = 'mp_nearby' | 'north_west' | 'south_east' | 'remote';

export type ShippingRateTable = Record<ShippingZoneId, Record<MirrorSizeId, number>>;

export interface PackageDimensions {
  lengthIn: number;
  widthIn: number;
  heightIn: number;
  /** Internal only — never render to customers. */
  internalLabel: string;
}

export interface ShippingCalculationResult {
  status: 'calculated' | 'manual_confirmation' | 'pending_pin';
  pinCode: string;
  sizeId: MirrorSizeId;
  /** Internal packed dimensions for studio/courier calculations only. Do not display to customers. */
  packageDimensions: PackageDimensions;
  zoneId: ShippingZoneId | null;
  zoneLabel: string | null;
  shippingCharge: number | null;
  message: string;
}

export const SHIPPING_ZONE_ORDER: ShippingZoneId[] = [
  'mp_nearby',
  'north_west',
  'south_east',
  'remote',
];

export const SHIPPING_ZONE_LABELS: Record<ShippingZoneId, string> = {
  mp_nearby: 'MP / Nearby',
  north_west: 'North / West India',
  south_east: 'South / East India',
  remote: 'Remote Areas',
};

/**
 * Internal packed parcel dimensions mapped strictly to the three existing
 * Frosted Mirror sizes. Used solely for internal shipping calculation.
 * Do NOT expose these dimensions in customer-facing UI or receipts.
 */
export const INTERNAL_PACKAGE_DIMENSIONS: Record<MirrorSizeId, PackageDimensions> = {
  '8x8': { lengthIn: 12, widthIn: 12, heightIn: 3, internalLabel: '12×12×3 inch' },
  '12x12': { lengthIn: 16, widthIn: 16, heightIn: 3, internalLabel: '16×16×3 inch' },
  '16x16': { lengthIn: 20, widthIn: 20, heightIn: 3, internalLabel: '20×20×3 inch' },
};

export const DEFAULT_SHIPPING_RATES: ShippingRateTable = {
  mp_nearby: {
    '8x8': 129,
    '12x12': 169,
    '16x16': 299,
  },
  north_west: {
    '8x8': 169,
    '12x12': 219,
    '16x16': 379,
  },
  south_east: {
    '8x8': 199,
    '12x12': 259,
    '16x16': 449,
  },
  remote: {
    '8x8': 249,
    '12x12': 329,
    '16x16': 549,
  },
};

export function cloneShippingRates(rates: ShippingRateTable): ShippingRateTable {
  return {
    mp_nearby: { ...rates.mp_nearby },
    north_west: { ...rates.north_west },
    south_east: { ...rates.south_east },
    remote: { ...rates.remote },
  };
}

/**
 * Safely merges a partial or remote Firestore shipping rate map onto studio defaults,
 * clamping every rate to a valid non-negative integer INR value.
 */
export function normalizeShippingRates(raw: unknown): ShippingRateTable {
  const result = cloneShippingRates(DEFAULT_SHIPPING_RATES);
  if (!raw || typeof raw !== 'object') return result;

  const obj = raw as Record<string, unknown>;
  for (const zoneId of SHIPPING_ZONE_ORDER) {
    const zoneRaw = obj[zoneId];
    if (!zoneRaw || typeof zoneRaw !== 'object') continue;
    const zoneObj = zoneRaw as Record<string, unknown>;
    for (const sizeId of ['8x8', '12x12', '16x16'] as const) {
      const val = Number(zoneObj[sizeId]);
      if (Number.isFinite(val) && val >= 0 && val <= 50000) {
        result[zoneId][sizeId] = Math.round(val);
      }
    }
  }
  return result;
}

export function getInternalPackageDimensions(sizeId: MirrorSizeId): PackageDimensions {
  return INTERNAL_PACKAGE_DIMENSIONS[sizeId];
}

// Specific 3-digit / 5-digit remote overrides evaluated before 2-digit postal circles.
const REMOTE_PREFIXES_3 = new Set([
  '737', // Sikkim
  '744', // Andaman & Nicobar Islands
]);

const REMOTE_PREFIXES_5 = new Set([
  '68255', // Lakshadweep Islands (distinguished from mainland Kochi 6820xx–6823xx)
]);

// 2-digit India Post circle mapping (local only — no external API).
// Any 2-digit prefix omitted here (e.g., 00–10, 29, 35, 54–55, 65–66, 86–99)
// is treated as unknown and triggers manual WhatsApp shipping confirmation.
const PREFIX_2_TO_ZONE: Record<string, ShippingZoneId> = {
  // MP / Nearby (Madhya Pradesh & Chhattisgarh)
  '45': 'mp_nearby',
  '46': 'mp_nearby',
  '47': 'mp_nearby',
  '48': 'mp_nearby',
  '49': 'mp_nearby',

  // North / West India (Delhi, Haryana, Punjab, Chandigarh, UP, Uttarakhand, Rajasthan, Gujarat, Maharashtra, Goa)
  '11': 'north_west',
  '12': 'north_west',
  '13': 'north_west',
  '14': 'north_west',
  '15': 'north_west',
  '16': 'north_west',
  '20': 'north_west',
  '21': 'north_west',
  '22': 'north_west',
  '23': 'north_west',
  '24': 'north_west',
  '25': 'north_west',
  '26': 'north_west',
  '27': 'north_west',
  '28': 'north_west',
  '30': 'north_west',
  '31': 'north_west',
  '32': 'north_west',
  '33': 'north_west',
  '34': 'north_west',
  '36': 'north_west',
  '37': 'north_west',
  '38': 'north_west',
  '39': 'north_west',
  '40': 'north_west',
  '41': 'north_west',
  '42': 'north_west',
  '43': 'north_west',
  '44': 'north_west',

  // South / East India (Telangana, Andhra Pradesh, Karnataka, Tamil Nadu, Puducherry, Kerala, West Bengal, Odisha, Bihar, Jharkhand)
  '50': 'south_east',
  '51': 'south_east',
  '52': 'south_east',
  '53': 'south_east',
  '56': 'south_east',
  '57': 'south_east',
  '58': 'south_east',
  '59': 'south_east',
  '60': 'south_east',
  '61': 'south_east',
  '62': 'south_east',
  '63': 'south_east',
  '64': 'south_east',
  '67': 'south_east',
  '68': 'south_east',
  '69': 'south_east',
  '70': 'south_east',
  '71': 'south_east',
  '72': 'south_east',
  '73': 'south_east',
  '74': 'south_east',
  '75': 'south_east',
  '76': 'south_east',
  '77': 'south_east',
  '80': 'south_east',
  '81': 'south_east',
  '82': 'south_east',
  '83': 'south_east',
  '84': 'south_east',
  '85': 'south_east',

  // Remote Areas (Himachal Pradesh, J&K, Ladakh, Assam, North-East states)
  '17': 'remote',
  '18': 'remote',
  '19': 'remote',
  '78': 'remote',
  '79': 'remote',
};

export function resolveShippingZoneByPin(rawPin: string): ShippingZoneId | null {
  const cleanPin = (rawPin || '').replace(/\s+/g, '');
  if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
    return null;
  }

  const p5 = cleanPin.slice(0, 5);
  if (REMOTE_PREFIXES_5.has(p5)) {
    return 'remote';
  }

  const p3 = cleanPin.slice(0, 3);
  if (REMOTE_PREFIXES_3.has(p3)) {
    return 'remote';
  }

  const p2 = cleanPin.slice(0, 2);
  return PREFIX_2_TO_ZONE[p2] ?? null;
}

/**
 * Calculates local zone-based shipping charge for an existing Frosted Mirror
 * product size and customer PIN code. Unknown PIN codes never return an invented rate.
 */
export function calculateShippingForPin(
  rawPin: string,
  sizeId: MirrorSizeId,
  rates: ShippingRateTable = DEFAULT_SHIPPING_RATES
): ShippingCalculationResult {
  const cleanPin = (rawPin || '').replace(/\s+/g, '');
  const packageDimensions = getInternalPackageDimensions(sizeId);

  if (cleanPin.length < 6) {
    return {
      status: 'pending_pin',
      pinCode: cleanPin,
      sizeId,
      packageDimensions,
      zoneId: null,
      zoneLabel: null,
      shippingCharge: null,
      message: 'Enter your 6-digit PIN code to calculate shipping charges.',
    };
  }

  const zoneId = resolveShippingZoneByPin(cleanPin);
  if (!zoneId) {
    return {
      status: 'manual_confirmation',
      pinCode: cleanPin,
      sizeId,
      packageDimensions,
      zoneId: null,
      zoneLabel: null,
      shippingCharge: null,
      message:
        'Shipping for this PIN code requires manual confirmation. Our team will share the exact shipping charge on WhatsApp.',
    };
  }

  const safeRates = normalizeShippingRates(rates);
  const charge = safeRates[zoneId][sizeId];
  const zoneLabel = SHIPPING_ZONE_LABELS[zoneId];

  return {
    status: 'calculated',
    pinCode: cleanPin,
    sizeId,
    packageDimensions,
    zoneId,
    zoneLabel,
    shippingCharge: charge,
    message: `Estimated shipping (${zoneLabel})`,
  };
}
