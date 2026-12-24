import type { CameraPose, StudioProductSlot, Vec3Tuple } from './layout';

/** Fraction of overview camera distance that triggers continuous artwork focus on zoom-in. */
export const ZOOM_IN_FOCUS_RATIO = 0.78;

/** Multiple of focus camera distance that triggers continuous return to overview on zoom-out. */
export const ZOOM_OUT_OVERVIEW_RATIO = 1.42;

/** Minimum delay between automatic zoom-driven state transitions (prevents ping-pong). */
export const AUTO_ZOOM_COOLDOWN_MS = 750;

export function computePoseDistance(pose: CameraPose): number {
  return Math.hypot(
    pose.position.x - pose.target.x,
    pose.position.y - pose.target.y,
    pose.position.z - pose.target.z
  );
}

/**
 * Picks which artwork the studio should zoom toward when zooming in from overview:
 * 1. Explicit cursor/pinch artwork preference (hover or nearest projected artwork)
 * 2. Otherwise the artwork closest to the current camera position
 * Never returns null while at least one artwork exists in the studio.
 */
export function pickZoomTargetSlot(
  slots: StudioProductSlot[],
  preferredProductId: string | null,
  cameraPos: Vec3Tuple
): StudioProductSlot | null {
  if (slots.length === 0) return null;
  if (preferredProductId) {
    const preferred = slots.find((s) => s.productId === preferredProductId);
    if (preferred) return preferred;
  }

  let best = slots[0];
  let bestDistSq = Infinity;
  for (const s of slots) {
    const dx = cameraPos.x - s.focusTarget.x;
    const dy = cameraPos.y - s.focusTarget.y;
    const dz = cameraPos.z - s.focusTarget.z;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      best = s;
    }
  }
  return best;
}

/**
 * Returns true when deliberate user zoom-in from Studio Overview crosses the
 * smooth focus handoff threshold so the artwork opens continuously as if tapped.
 */
export function shouldAutoFocusOnZoomIn(params: {
  distance: number;
  overviewDistance: number;
  selectedProductId: string | null;
  zoomingIn: boolean;
  nowMs: number;
  lastAutoTransitionMs: number;
}): boolean {
  if (params.selectedProductId !== null) return false;
  if (!params.zoomingIn) return false;
  if (params.overviewDistance <= 0.1) return false;
  if (params.nowMs - params.lastAutoTransitionMs < AUTO_ZOOM_COOLDOWN_MS) return false;
  return params.distance <= params.overviewDistance * ZOOM_IN_FOCUS_RATIO;
}

/**
 * Returns true when deliberate user zoom-out from a focused artwork crosses the
 * threshold so the studio glides continuously back out to Overview.
 */
export function shouldAutoReturnOnZoomOut(params: {
  distance: number;
  focusDistance: number;
  selectedProductId: string | null;
  zoomingOut: boolean;
  nowMs: number;
  lastAutoTransitionMs: number;
}): boolean {
  if (params.selectedProductId === null) return false;
  if (!params.zoomingOut) return false;
  if (params.focusDistance <= 0.1) return false;
  if (params.nowMs - params.lastAutoTransitionMs < AUTO_ZOOM_COOLDOWN_MS) return false;
  return params.distance >= params.focusDistance * ZOOM_OUT_OVERVIEW_RATIO;
}

/**
 * Smooth 0..1 steering progress as user zooms inward from overviewDistance
 * toward the artwork focus threshold.
 */
export function computeZoomSteerFactor(distance: number, overviewDistance: number): number {
  if (overviewDistance <= 0.1) return 0;
  const triggerDist = overviewDistance * ZOOM_IN_FOCUS_RATIO;
  const span = Math.max(0.2, overviewDistance - triggerDist);
  const raw = (overviewDistance - distance) / span;
  return Math.max(0, Math.min(1, raw));
}

/**
 * Smooth recentering blend factor (0.18..0.82) applied while zooming OUT inside
 * Studio Overview (covers both mobile two-finger pinch-out and desktop wheel-out).
 * Accelerates cleanly as distance approaches overviewDistance so the wall never
 * stays stuck off to one side.
 */
export function computeOverviewRecenterFactor(distance: number, overviewDistance: number): number {
  if (overviewDistance <= 0.1) return 0.25;
  const triggerDist = overviewDistance * ZOOM_IN_FOCUS_RATIO;
  const span = Math.max(0.2, overviewDistance - triggerDist);
  const progress = Math.max(0, Math.min(1, (distance - triggerDist) / span));
  return 0.18 + progress * 0.64;
}
