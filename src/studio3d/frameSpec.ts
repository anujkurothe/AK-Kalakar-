import type { MirrorSizeId } from '../utils/pricing';

/**
 * Physical dimensions extracted directly from the 4 uploaded AK Kalakar frame
 * reference photographs:
 * - Slim flat-faced satin-black 45° mitered moulding
 * - Outer side depth noticeably slimmer than front face width (~0.70 ratio)
 * - Mirror surface recessed cleanly behind a crisp perpendicular inner rebate
 * - Hairline chamfer catch-edge along outer front perimeter
 * - Fine rear parting/rebate seam line down the outer vertical side edge
 * - Flush tiny metallic corner brad pins near upper & lower rear side edges
 *
 * CRITICAL: All moulding constants below stay 100% FIXED across 8×8, 12×12,
 * and 16×16 inches. Only the mirror's visible aperture changes proportionally.
 */
export const STUDIO_UNITS_PER_INCH = 0.105;

/** Constant front moulding border width (~0.76 in / 19.3 mm real-world). */
export const FRAME_BORDER_WIDTH = 0.080;

/** Constant front-to-wall frame depth (~0.53 in / 13.5 mm real-world). */
export const FRAME_DEPTH = 0.056;

/** Constant mirror glass recess behind the front face (~2.6 mm real-world). */
export const FRAME_GLASS_RECESS = 0.011;

/** Subtle outer front edge micro-chamfer capturing grazing specular rim light. */
export const FRAME_EDGE_BEVEL = 0.0028;

/** Outer side-wall parting seam offset measured forward from the wall (back face). */
export const FRAME_SIDE_SEAM_Z = FRAME_DEPTH * 0.34;

/** Tiny metallic corner pin offset from outer top/bottom edge & wall plane. */
export const FRAME_PIN_EDGE_OFFSET = 0.024;
export const FRAME_PIN_Z = FRAME_DEPTH * 0.24;
export const FRAME_PIN_RADIUS = 0.0036;

/** Visible glass aperture size in studio meters for each mirror size option. */
export const MIRROR_SIZE_INCHES: Record<MirrorSizeId, number> = {
  '8x8': 8,
  '12x12': 12,
  '16x16': 16,
};

export interface FrameDimensions {
  /** Visible square mirror glass opening width/height (excluding frame border). */
  aperture: number;
  /** Total outer square frame width/height including the constant border on both sides. */
  outerSize: number;
  /** Constant front border bar width (never varies by size). */
  borderWidth: number;
  /** Constant front-to-wall frame thickness/depth (never varies by size). */
  depth: number;
  /** Constant glass surface recess distance from front face. */
  glassRecess: number;
}

/**
 * Computes exact physical mirror aperture & outer frame dimensions for any size.
 * Border width, depth, and glass recess remain strictly constant across all sizes.
 */
export function getFrameDimensionsForSize(sizeId: MirrorSizeId): FrameDimensions {
  const inches = MIRROR_SIZE_INCHES[sizeId] ?? 12;
  const aperture = inches * STUDIO_UNITS_PER_INCH;
  return {
    aperture,
    outerSize: aperture + FRAME_BORDER_WIDTH * 2,
    borderWidth: FRAME_BORDER_WIDTH,
    depth: FRAME_DEPTH,
    glassRecess: FRAME_GLASS_RECESS,
  };
}

/** Default studio display size matching reference photo 4 proportions. */
export const DEFAULT_DISPLAY_SIZE_ID: MirrorSizeId = '12x12';

/**
 * Maximum horizontal camera orbit angle (radians) from straight-on front view.
 * Reveals realistic frame depth, 45° miters, side seam & corner pins while
 * making it impossible to view the rear panel, hardware, or behind the wall.
 */
export const MAX_OVERVIEW_AZIMUTH_RAD = 0.48; // ~27.5°
export const MAX_FOCUS_AZIMUTH_RAD = 0.64; // ~36.6°
export const MAX_INSPECT_ANGLE_DEG = 34; // slider strictly front & side only

/** Vertical polar angle bounds keeping camera naturally above floor & below ceiling. */
export const MIN_STUDIO_POLAR_RAD = 0.96; // slightly elevated view
export const MAX_STUDIO_POLAR_RAD = Math.PI / 2 + 0.08; // very subtle low angle, never under floor

/**
 * Writes exact 45° mitered trapezoidal bar prism vertex positions into a
 * pre-allocated Float32Array (24 vertices per bar? Actually 6 quad faces = 36
 * non-indexed vertices × 3 floats = 108 floats per bar, zero GC per frame!).
 *
 * Local coordinates have the back face flush on the studio wall (`z = 0`)
 * and front face at `z = FRAME_DEPTH`.
 *
 * Bar indices: 0 = Top, 1 = Bottom, 2 = Left, 3 = Right.
 */
export function writeMiterBarPositions(
  out: Float32Array,
  barIndex: 0 | 1 | 2 | 3,
  aperture: number,
  borderWidth = FRAME_BORDER_WIDTH,
  depth = FRAME_DEPTH
): void {
  const ih = aperture * 0.5;
  const oh = ih + borderWidth;
  const z0 = 0; // flush against wall
  const z1 = depth; // front moulding face

  // Compute the 4 XY corners of each trapezoidal bar in CCW order looking from +Z
  let p0x = 0, p0y = 0, p1x = 0, p1y = 0, p2x = 0, p2y = 0, p3x = 0, p3y = 0;
  // (p0,p1) = outer edge, (p2,p3) = inner edge (ordered so quad winds cleanly)
  if (barIndex === 0) {
    // Top bar: outer top left -> outer top right -> inner top right -> inner top left
    p0x = -oh; p0y = oh;
    p1x = oh;  p1y = oh;
    p2x = ih;  p2y = ih;
    p3x = -ih; p3y = ih;
  } else if (barIndex === 1) {
    // Bottom bar: outer bottom right -> outer bottom left -> inner bottom left -> inner bottom right
    p0x = oh;  p0y = -oh;
    p1x = -oh; p1y = -oh;
    p2x = -ih; p2y = -ih;
    p3x = ih;  p3y = -ih;
  } else if (barIndex === 2) {
    // Left bar: outer bottom left -> outer top left -> inner top left -> inner bottom left
    p0x = -oh; p0y = -oh;
    p1x = -oh; p1y = oh;
    p2x = -ih; p2y = ih;
    p3x = -ih; p3y = -ih;
  } else {
    // Right bar: outer top right -> outer bottom right -> inner bottom right -> inner top right
    p0x = oh; p0y = oh;
    p1x = oh; p1y = -oh;
    p2x = ih; p2y = -ih;
    p3x = ih; p3y = ih;
  }

  // Helper to emit a CCW quad (2 triangles = 6 vertices = 18 floats)
  let o = 0;
  const quad = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number
  ) => {
    out[o++] = ax; out[o++] = ay; out[o++] = az;
    out[o++] = bx; out[o++] = by; out[o++] = bz;
    out[o++] = cx; out[o++] = cy; out[o++] = cz;

    out[o++] = ax; out[o++] = ay; out[o++] = az;
    out[o++] = cx; out[o++] = cy; out[o++] = cz;
    out[o++] = dx; out[o++] = dy; out[o++] = dz;
  };

  // 1. Front face (+Z normal) — p3 -> p2 -> p1 -> p0 is CCW for all 4 bars!
  quad(
    p3x, p3y, z1,
    p2x, p2y, z1,
    p1x, p1y, z1,
    p0x, p0y, z1
  );

  // 2. Back face (-Z normal, flush against wall)
  quad(
    p0x, p0y, z0,
    p1x, p1y, z0,
    p2x, p2y, z0,
    p3x, p3y, z0
  );

  // 3. Outer side wall (faces outward from frame center)
  quad(
    p0x, p0y, z1,
    p1x, p1y, z1,
    p1x, p1y, z0,
    p0x, p0y, z0
  );

  // 4. Inner rebate wall (faces inward toward mirror glass)
  quad(
    p2x, p2y, z1,
    p3x, p3y, z1,
    p3x, p3y, z0,
    p2x, p2y, z0
  );

  // 5. Miter end A (p3 - p0)
  quad(
    p3x, p3y, z1,
    p0x, p0y, z1,
    p0x, p0y, z0,
    p3x, p3y, z0
  );

  // 6. Miter end B (p1 - p2)
  quad(
    p1x, p1y, z1,
    p2x, p2y, z1,
    p2x, p2y, z0,
    p1x, p1y, z0
  );
}

/**
 * Clamps any inspection angle slider value strictly to safe front/side angles.
 */
export function clampInspectAngleDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return Math.max(-MAX_INSPECT_ANGLE_DEG, Math.min(MAX_INSPECT_ANGLE_DEG, deg));
}
