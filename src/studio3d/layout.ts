import type { Product } from '../types';
import {
  getMirrorPrice,
  MIRROR_SIZE_ORDER,
  type MirrorEditionId,
  type MirrorSizeId,
} from '../utils/pricing';

import { optimizeAssetUrl } from '../utils/assetUrls.ts';
import {
  DEFAULT_DISPLAY_SIZE_ID,
  getFrameDimensionsForSize,
} from './frameSpec';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface StudioProductSlot {
  productId: string;
  index: number;
  /** Wall mounting anchor on the flat studio wall (z = 0, centered vertically at eye level). */
  position: Vec3Tuple;
  /** Zero for flat wall-mounted mirrors facing strictly forward (+Z). */
  rotationY: number;
  /** Center point of the mirror glass artwork itself (for camera look-at & focus light). */
  focusTarget: Vec3Tuple;
  /** Preserved for interface compatibility (0 for wall-mounted frames). */
  plinthHeight: number;
  /** Default outer frame width/height in studio meters (12×12 reference). */
  mirrorSize: number;
}

export interface CameraPose {
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export interface ProductSizePriceOption {
  sizeId: MirrorSizeId;
  label: string;
  shortLabel: string;
  dimensions: string;
  priceInr: number;
}

const DEFAULT_FRAME_DIMS = getFrameDimensionsForSize(DEFAULT_DISPLAY_SIZE_ID);
const MAX_FRAME_DIMS = getFrameDimensionsForSize('16x16');

export const STUDIO_PLINTH_HEIGHT = 0;
export const STUDIO_WALL_Z = 0;
export const STUDIO_WALL_CENTER_Y = 1.62;
export const STUDIO_MIRROR_SIZE = DEFAULT_FRAME_DIMS.outerSize;
export const STUDIO_MIRROR_MAX_SIZE = MAX_FRAME_DIMS.outerSize;
export const STUDIO_MIRROR_CENTER_Y = STUDIO_WALL_CENTER_Y;

const SIZE_LABELS: Record<MirrorSizeId, { label: string; shortLabel: string; dimensions: string }> = {
  '8x8': { label: '8 × 8 in', shortLabel: '8×8', dimensions: '20 × 20 cm' },
  '12x12': { label: '12 × 12 in', shortLabel: '12×12', dimensions: '30 × 30 cm' },
  '16x16': { label: '16 × 16 in', shortLabel: '16×16', dimensions: '40 × 40 cm' },
};

const SIZE_DELTA_INR: Record<MirrorSizeId, number> = {
  '8x8': -500,
  '12x12': 0,
  '16x16': 1000,
};

/**
 * Dynamically arranges every studio product flush-mounted along the flat
 * architectural gallery wall (`z = 0`, facing `+Z`) with clear spacing even
 * when artworks expand up to 16×16 inches.
 */
export function computeStudioProductLayout(products: Pick<Product, 'id'>[]): StudioProductSlot[] {
  const count = products.length;
  if (count === 0) return [];

  if (count === 1) {
    return [
      {
        productId: products[0].id,
        index: 0,
        position: { x: 0, y: STUDIO_WALL_CENTER_Y, z: STUDIO_WALL_Z },
        rotationY: 0,
        focusTarget: { x: 0, y: STUDIO_WALL_CENTER_Y, z: STUDIO_WALL_Z + 0.03 },
        plinthHeight: 0,
        mirrorSize: STUDIO_MIRROR_SIZE,
      },
    ];
  }

  if (count === 2) {
    const halfSpan = 1.95;
    return products.map((product, index) => {
      const sign = index === 0 ? -1 : 1;
      const x = sign * halfSpan;
      return {
        productId: product.id,
        index,
        position: { x, y: STUDIO_WALL_CENTER_Y, z: STUDIO_WALL_Z },
        rotationY: 0,
        focusTarget: { x, y: STUDIO_WALL_CENTER_Y, z: STUDIO_WALL_Z + 0.03 },
        plinthHeight: 0,
        mirrorSize: STUDIO_MIRROR_SIZE,
      };
    });
  }

  // Scalable flat gallery wall spacing for 3+ future products (always clear at 16×16)
  const spacing = 3.2;
  const startX = -((count - 1) * spacing) / 2;
  return products.map((product, index) => {
    const x = startX + index * spacing;
    return {
      productId: product.id,
      index,
      position: { x, y: STUDIO_WALL_CENTER_Y, z: STUDIO_WALL_Z },
      rotationY: 0,
      focusTarget: { x, y: STUDIO_WALL_CENTER_Y, z: STUDIO_WALL_Z + 0.03 },
      plinthHeight: 0,
      mirrorSize: STUDIO_MIRROR_SIZE,
    };
  });
}

/**
 * Computes the balanced architectural front-wall overview camera pose so all
 * wall-mounted frames sit cleanly on both desktop widescreen and mobile portrait.
 */
export function computeOverviewCamera(
  slots: StudioProductSlot[],
  aspect: number
): CameraPose {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.25 ? aspect : 16 / 9;

  if (slots.length === 0) {
    return {
      position: { x: 0, y: STUDIO_WALL_CENTER_Y + 0.05, z: 7.4 },
      target: { x: 0, y: STUDIO_WALL_CENTER_Y - 0.06, z: 0 },
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let sumX = 0;

  for (const s of slots) {
    const halfW = STUDIO_MIRROR_MAX_SIZE * 0.56;
    minX = Math.min(minX, s.position.x - halfW);
    maxX = Math.max(maxX, s.position.x + halfW);
    sumX += s.position.x;
  }

  const centerX = sumX / slots.length;
  const spanX = Math.max(2.6, maxX - minX);

  // Horizontal FOV framing using vertical FOV = 38°
  const vFovRad = (38 * Math.PI) / 180;
  const tanHalfV = Math.tan(vFovRad / 2);
  const tanHalfH = tanHalfV * safeAspect;

  const isPortrait = safeAspect < 0.85;
  const fitDistH = (spanX * (isPortrait ? 0.56 : 0.62)) / tanHalfH;
  const fitDistV = (2.35 * 0.72) / tanHalfV;
  const distance = Math.min(24, Math.max(6.4, Math.max(fitDistH, fitDistV)));

  const targetY = isPortrait ? STUDIO_WALL_CENTER_Y - 0.04 : STUDIO_WALL_CENTER_Y - 0.1;
  const camY = isPortrait ? STUDIO_WALL_CENTER_Y + 0.05 : STUDIO_WALL_CENTER_Y + 0.04;

  return {
    position: {
      x: centerX + (isPortrait ? 0.0 : 0.22),
      y: camY,
      z: STUDIO_WALL_Z + distance,
    },
    target: {
      x: centerX,
      y: targetY,
      z: STUDIO_WALL_Z,
    },
  };
}

/**
 * Computes the strict maximum zoom-out distance for the current viewport aspect
 * so users can gently pull back while NEVER seeing cropped wall/floor edges or empty void.
 */
export function computeMaxOverviewDistance(
  overviewPose: CameraPose,
  aspect: number
): number {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.25 ? aspect : 16 / 9;
  const overviewDist = Math.hypot(
    overviewPose.position.x - overviewPose.target.x,
    overviewPose.position.y - overviewPose.target.y,
    overviewPose.position.z - overviewPose.target.z
  );
  const isPortrait = safeAspect < 0.85;
  const multiplier = isPortrait ? 1.07 : 1.12;
  return Math.max(overviewDist + 0.45, overviewDist * multiplier);
}

/**
 * Computes the focused close-up camera pose for a wall-mounted mirror artwork.
 * Supports smooth limited side-angle orbit (`inspectAngleRad`) so side moulding
 * depth, parting seam, and corner pins are visible without ever showing the rear.
 */
export function computeProductFocusCamera(
  slot: StudioProductSlot,
  aspect: number,
  inspectAngleRad = 0
): CameraPose {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.25 ? aspect : 16 / 9;
  const isPortrait = safeAspect < 0.85;

  // Fixed reference distance sized so 8×8, 12×12, and 16×16 all stay comfortably framed
  // AND customers clearly see true real-world size differences on the wall!
  const defaultSideBias = isPortrait ? 0.03 : 0.06;
  const approachAngle =
    slot.rotationY + (Math.abs(inspectAngleRad) > 0.001 ? inspectAngleRad : defaultSideBias);
  const distBase = isPortrait ? 6.2 : 4.25;
  const targetYOffset = isPortrait ? -0.18 : -0.14;

  const tx = slot.focusTarget.x;
  const ty = slot.focusTarget.y + targetYOffset;
  const tz = slot.focusTarget.z;

  return {
    position: {
      x: tx + Math.sin(approachAngle) * distBase,
      y: slot.focusTarget.y + (isPortrait ? 0.05 : 0.04),
      z: tz + Math.cos(approachAngle) * distBase,
    },
    target: {
      x: tx,
      y: ty,
      z: tz,
    },
  };
}

/**
 * Maps an existing Product record to the studio's existing Order edition ID.
 */
export function resolveProductEditionId(product: Pick<Product, 'id' | 'title'>): MirrorEditionId {
  const haystack = `${product.id} ${product.title}`.toLowerCase();
  if (haystack.includes('couple')) return 'couple';
  return 'single';
}

/**
 * Returns the exact existing size options and INR prices for a Product.
 * Preserves Single Portrait and Couple Portrait studio pricing identically,
 * and handles any future admin-added product dynamically from currentPrice.
 */
export function getProductSizePricing(product: Product): ProductSizePriceOption[] {
  const idLower = product.id.toLowerCase();
  const isKnownEdition = idLower === 'single-portrait' || idLower === 'couple-portrait';
  const edition = resolveProductEditionId(product);

  return MIRROR_SIZE_ORDER.map((sizeId) => {
    const priceInr = isKnownEdition
      ? getMirrorPrice(edition, sizeId).inr
      : Math.max(1999, Math.round(product.currentPrice + (SIZE_DELTA_INR[sizeId] ?? 0)));
    return {
      sizeId,
      ...SIZE_LABELS[sizeId],
      priceInr,
    };
  });
}

export const STUDIO_SINGLE_ART_URL = '/assets/aistudio/clean_1000347679_e7dce4e1.webp';
export const STUDIO_COUPLE_ART_URL = '/assets/aistudio/clean_1000347708_3e7209e3.webp';

export const STUDIO_SINGLE_FRAMED_URL = '/assets/studio/single_framed.webp';
export const STUDIO_COUPLE_FRAMED_URL = '/assets/studio/couple_framed.webp';

/**
 * Resolves a product image URL safely across both Vite dev and production builds.
 */
export function resolveProductImageUrl(
  product: Pick<Product, 'id' | 'title' | 'imageUrl'>,
  bundledCoupleUrl: string = STUDIO_COUPLE_ART_URL,
  bundledSingleUrl: string = STUDIO_SINGLE_ART_URL
): string {
  const raw = (product.imageUrl || '').trim();
  if (raw.startsWith('/src/assets/') && raw.includes('couple_mirror_portrait')) {
    return bundledCoupleUrl;
  }
  if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/assets/')) {
    return optimizeAssetUrl(raw);
  }
  if (product.id.toLowerCase().includes('couple') || product.title.toLowerCase().includes('couple')) {
    return bundledCoupleUrl;
  }
  return optimizeAssetUrl(raw) || bundledSingleUrl;
}

/**
 * Resolves the flat edge-to-edge frosted mirror artwork texture used inside the 3D satin-black frame.
 * Serves the high-resolution 2048×2048 uploaded artwork for existing default products while
 * honoring any future admin-added product's custom imageUrl.
 */
export function resolveStudioArtworkTextureUrl(
  product: Pick<Product, 'id' | 'title' | 'imageUrl'>,
  studioSingleArtUrl: string = STUDIO_SINGLE_ART_URL,
  studioCoupleArtUrl: string = STUDIO_COUPLE_ART_URL
): string {
  const idLower = (product.id || '').toLowerCase();
  const titleLower = (product.title || '').toLowerCase();
  const raw = (product.imageUrl || '').trim();

  if (
    idLower === 'single-portrait' ||
    raw.includes('1797613363442_e225f732') ||
    raw.includes('clean_1000347679') ||
    (!raw && titleLower.includes('single'))
  ) {
    return studioSingleArtUrl;
  }
  if (
    idLower === 'couple-portrait' ||
    raw.includes('couple_mirror_portrait') ||
    raw.includes('clean_1000347708') ||
    (!raw && titleLower.includes('couple'))
  ) {
    return studioCoupleArtUrl;
  }
  return resolveProductImageUrl(product, studioCoupleArtUrl, studioSingleArtUrl);
}

/**
 * Frame-rate independent exponential smoothing helper (equivalent to THREE.MathUtils.damp).
 */
export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  const safeDt = Math.max(0, Math.min(dt, 0.1));
  return current + (target - current) * (1 - Math.exp(-lambda * safeDt));
}
