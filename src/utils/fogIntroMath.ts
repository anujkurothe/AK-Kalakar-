export interface Point2D {
  x: number;
  y: number;
}

export interface ArcSample {
  x: number;
  y: number;
  dist: number;
}

export interface WaterDrop {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  opacity: number;
  vy: number;
  vx: number;
  wobblePhase: number;
  dripping: boolean;
  dripDelay: number;
  age: number;
}

export interface WipeLobe {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation: number;
}

export const CRITICAL_DRIP_RADIUS = 3.6;
export const MAX_DROP_RADIUS = 8.8;
export const INTRO_FADE_DURATION_SEC = 5.0;

/**
 * Smooth 5-second fog evaporation curve (always runs whether user draws or not):
 * - First 4s (0 → 0.8): gently lifts (~48% cleared smoothly)
 * - Final 1s (0.8 → 1.0): noticeably accelerates to clear the remaining ~52% to 0
 */
export function computeIntroFogOpacity(elapsedSec: number): number {
  const t = Math.max(0, Math.min(1, elapsedSec / INTRO_FADE_DURATION_SEC));
  if (t >= 1) return 0;
  const cleared = 0.4 * Math.pow(t, 1.35) + 0.6 * Math.pow(t, 5.2);
  return Math.max(0, Math.min(1, 1 - cleared));
}

/**
 * Computes a realistic, naturally varying wet trail radius behind a sliding
 * water bead (thicker where it lingers/swells, slightly thinner as it glides).
 */
export function computeNaturalTrailRadius(
  dropRadius: number,
  age: number,
  y: number,
  wobblePhase: number
): number {
  const safeR = Math.max(1.2, dropRadius);
  const swellA = Math.sin(y * 0.052 + wobblePhase) * 0.5 + 0.5;
  const swellB = Math.cos(age * 3.8 + wobblePhase * 1.7) * 0.5 + 0.5;
  const speedPinch = Math.sin(y * 0.13 + wobblePhase * 0.6) * 0.5 + 0.5;
  const widthFactor = 0.54 + swellA * 0.22 + swellB * 0.12 - speedPinch * 0.06;
  return Math.max(1.4, safeR * Math.max(0.5, Math.min(0.92, widthFactor)));
}

// Continuous cursive "hello" control points normalized to [0..1, 0..1]
export const HELLO_WAYPOINTS: Point2D[] = [
  { x: 0.04, y: 0.60 },
  { x: 0.11, y: 0.40 },
  { x: 0.15, y: 0.19 },
  { x: 0.12, y: 0.14 },
  { x: 0.09, y: 0.22 },
  { x: 0.09, y: 0.50 },
  { x: 0.09, y: 0.74 },
  { x: 0.10, y: 0.56 },
  { x: 0.16, y: 0.45 },
  { x: 0.23, y: 0.47 },
  { x: 0.24, y: 0.61 },
  { x: 0.24, y: 0.73 },
  { x: 0.28, y: 0.72 },
  { x: 0.35, y: 0.61 },
  { x: 0.40, y: 0.52 },
  { x: 0.38, y: 0.45 },
  { x: 0.33, y: 0.47 },
  { x: 0.31, y: 0.58 },
  { x: 0.34, y: 0.71 },
  { x: 0.41, y: 0.73 },
  { x: 0.47, y: 0.62 },
  { x: 0.54, y: 0.36 },
  { x: 0.55, y: 0.17 },
  { x: 0.51, y: 0.14 },
  { x: 0.49, y: 0.25 },
  { x: 0.49, y: 0.52 },
  { x: 0.50, y: 0.72 },
  { x: 0.56, y: 0.72 },
  { x: 0.61, y: 0.60 },
  { x: 0.68, y: 0.35 },
  { x: 0.69, y: 0.17 },
  { x: 0.65, y: 0.14 },
  { x: 0.63, y: 0.25 },
  { x: 0.63, y: 0.52 },
  { x: 0.64, y: 0.72 },
  { x: 0.71, y: 0.71 },
  { x: 0.76, y: 0.61 },
  { x: 0.80, y: 0.48 },
  { x: 0.86, y: 0.46 },
  { x: 0.80, y: 0.45 },
  { x: 0.74, y: 0.54 },
  { x: 0.75, y: 0.68 },
  { x: 0.82, y: 0.74 },
  { x: 0.89, y: 0.66 },
  { x: 0.90, y: 0.53 },
  { x: 0.85, y: 0.46 },
  { x: 0.88, y: 0.51 },
  { x: 0.96, y: 0.48 },
];

export function sampleCatmullRomChain(
  waypoints: Point2D[],
  samplesPerSegment = 14
): Point2D[] {
  if (waypoints.length < 2) return [...waypoints];
  const result: Point2D[] = [];
  const n = waypoints.length;

  for (let i = 0; i < n - 1; i++) {
    const p0 = waypoints[Math.max(0, i - 1)];
    const p1 = waypoints[i];
    const p2 = waypoints[i + 1];
    const p3 = waypoints[Math.min(n - 1, i + 2)];

    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);

      result.push({ x, y });
    }
  }
  result.push(waypoints[n - 1]);
  return result;
}

export function buildArcLengthSamples(points: Point2D[]): {
  samples: ArcSample[];
  totalLength: number;
} {
  if (points.length === 0) return { samples: [], totalLength: 0 };
  const samples: ArcSample[] = [{ x: points[0].x, y: points[0].y, dist: 0 }];
  let totalLength = 0;

  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    totalLength += Math.hypot(dx, dy);
    samples.push({ x: points[i].x, y: points[i].y, dist: totalLength });
  }
  return { samples, totalLength };
}

export function evaluatePathAtProgress(
  samples: ArcSample[],
  totalLength: number,
  u: number
): Point2D {
  if (samples.length === 0) return { x: 0, y: 0 };
  const clamped = Math.max(0, Math.min(1, u));
  const targetDist = clamped * totalLength;

  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].dist <= targetDist) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a = samples[lo];
  const b = samples[hi];
  const segLen = b.dist - a.dist;
  if (segLen <= 1e-9) return { x: b.x, y: b.y };
  const localT = (targetDist - a.dist) / segLen;
  return {
    x: a.x + (b.x - a.x) * localT,
    y: a.y + (b.y - a.y) * localT,
  };
}

/**
 * Generates irregular multi-lobe fingertip pad geometry so wiping condensation
 * feels organic and skin-like rather than a uniform circular digital brush.
 */
export function computeOrganicStampLobes(
  x: number,
  y: number,
  baseRadius: number,
  motionAngle: number,
  rng: () => number
): WipeLobe[] {
  const mainRx = baseRadius * (0.94 + rng() * 0.2);
  const mainRy = baseRadius * (0.80 + rng() * 0.18);
  const lobes: WipeLobe[] = [
    {
      x: x + (rng() - 0.5) * baseRadius * 0.14,
      y: y + (rng() - 0.5) * baseRadius * 0.14,
      rx: mainRx,
      ry: mainRy,
      rotation: motionAngle + (rng() - 0.5) * 0.35,
    },
  ];

  const nx = -Math.sin(motionAngle);
  const ny = Math.cos(motionAngle);
  const extraCount = rng() > 0.35 ? 2 : 1;
  for (let i = 0; i < extraCount; i++) {
    const side = i === 0 ? 1 : -1;
    const offset = baseRadius * (0.28 + rng() * 0.3);
    const tangentShift = (rng() - 0.5) * baseRadius * 0.38;
    lobes.push({
      x: x + nx * side * offset + Math.cos(motionAngle) * tangentShift,
      y: y + ny * side * offset + Math.sin(motionAngle) * tangentShift,
      rx: baseRadius * (0.48 + rng() * 0.28),
      ry: baseRadius * (0.38 + rng() * 0.24),
      rotation: motionAngle + (rng() - 0.5) * 0.85,
    });
  }

  return lobes;
}

/**
 * Spawns randomly sized water droplets along the outer rim of a cleared fog stroke.
 * Intentionally avoids uniform spacing or symmetric pairs for natural condensation physics.
 */
export function createCondensationEdgeDrops(
  x: number,
  y: number,
  motionAngle: number,
  radius: number,
  rng: () => number,
  maxDropsToSpawn = 3
): WaterDrop[] {
  const drops: WaterDrop[] = [];
  const nx = -Math.sin(motionAngle);
  const ny = Math.cos(motionAngle);

  const count = rng() < 0.28 ? 0 : Math.min(maxDropsToSpawn, 1 + Math.floor(rng() * 2.4));
  for (let i = 0; i < count; i++) {
    const side = rng() > 0.5 ? 1 : -1;
    // Slight tendency to gather slightly lower along the bottom wiped edge
    const gravityBias = ny * side > 0 ? 0.1 : 0;
    const rimDist = radius * (0.86 + rng() * 0.28 + gravityBias);
    const alongJitter = (rng() - 0.5) * radius * 0.65;

    // Skewed natural size distribution: plump visible beads plus prominent heavy drops
    const sizeRoll = Math.pow(rng(), 1.45);
    const targetR = 1.9 + sizeRoll * 5.6;
    const isHeavy = targetR >= CRITICAL_DRIP_RADIUS;

    drops.push({
      x: x + nx * side * rimDist + Math.cos(motionAngle) * alongJitter,
      y: y + ny * side * rimDist + Math.sin(motionAngle) * alongJitter,
      radius: Math.max(1.2, targetR * 0.72),
      maxRadius: targetR,
      opacity: 0.74 + rng() * 0.24,
      vy: 0,
      vx: (rng() - 0.5) * 2.0,
      wobblePhase: rng() * Math.PI * 2,
      dripping: isHeavy && rng() < 0.48,
      dripDelay: isHeavy ? 0.45 + rng() * 1.45 : 999,
      age: 0,
    });
  }

  return drops;
}

/**
 * Coalesces overlapping water droplets while conserving cross-sectional area.
 * Merged drops that cross the critical radius release under gravity.
 */
export function mergeNearbyDrops(drops: WaterDrop[]): number {
  let merges = 0;
  for (let i = 0; i < drops.length; i++) {
    const a = drops[i];
    if (a.radius <= 0) continue;

    for (let j = i + 1; j < drops.length; j++) {
      const b = drops[j];
      if (b.radius <= 0) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const mergeDist = (a.radius + b.radius) * 0.78;

      if (dist < mergeDist) {
        const areaA = a.radius * a.radius;
        const areaB = b.radius * b.radius;
        const totalArea = areaA + areaB;
        const mergedRadius = Math.min(MAX_DROP_RADIUS, Math.sqrt(totalArea));
        const mergedMax = Math.min(MAX_DROP_RADIUS, Math.hypot(a.maxRadius, b.maxRadius));

        a.x = (a.x * areaA + b.x * areaB) / totalArea;
        a.y = (a.y * areaA + b.y * areaB) / totalArea;
        a.radius = mergedRadius;
        a.maxRadius = Math.max(mergedRadius, mergedMax);
        a.opacity = Math.min(0.95, Math.max(a.opacity, b.opacity) + 0.08);
        a.vy = Math.max(a.vy, b.vy) * 0.85;
        a.vx = (a.vx * areaA + b.vx * areaB) / totalArea;

        if (a.maxRadius >= CRITICAL_DRIP_RADIUS && !a.dripping) {
          a.dripping = true;
          a.dripDelay = Math.min(a.dripDelay, a.age + 0.25);
        }

        b.radius = 0;
        merges += 1;
      }
    }
  }

  if (merges > 0) {
    let writeIdx = 0;
    for (let readIdx = 0; readIdx < drops.length; readIdx++) {
      if (drops[readIdx].radius > 0) {
        drops[writeIdx++] = drops[readIdx];
      }
    }
    drops.length = writeIdx;
  }

  return merges;
}

export function stepWaterDrops(drops: WaterDrop[], dtSeconds: number, maxHeight: number): void {
  const dt = Math.min(0.05, Math.max(0, dtSeconds));
  for (const drop of drops) {
    drop.age += dt;
    if (drop.radius < drop.maxRadius) {
      drop.radius = Math.min(drop.maxRadius, drop.radius + dt * 8.5);
    }

    if (drop.dripping && drop.age >= drop.dripDelay) {
      // Gentle realistic stick-slip hesitation so drops cling visibly before meandering down
      const massFactor = Math.max(0.42, (drop.radius - 2.3) * 0.36);
      const stickSlip = 0.44 + 0.56 * Math.pow(Math.max(0, Math.sin(drop.age * 3.1 + drop.wobblePhase) * 0.5 + 0.5), 1.3);
      const accel = (22 + drop.radius * 5.2) * massFactor * stickSlip;
      drop.vy = Math.min(62, drop.vy + dt * accel);
      drop.y += drop.vy * dt;
      // Subtle organic horizontal meander caused by microscopic glass surface imperfections
      drop.x += Math.sin(drop.age * 5.4 + drop.wobblePhase) * 16 * dt + Math.cos(drop.y * 0.045 + drop.wobblePhase) * 7 * dt;

      if (drop.y > maxHeight + 28) {
        drop.vy = 0;
        drop.dripping = false;
      }
    }
  }
}
