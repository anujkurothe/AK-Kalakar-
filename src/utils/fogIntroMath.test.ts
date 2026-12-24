import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildArcLengthSamples,
  computeIntroFogOpacity,
  computeNaturalTrailRadius,
  computeOrganicStampLobes,
  createCondensationEdgeDrops,
  CRITICAL_DRIP_RADIUS,
  evaluatePathAtProgress,
  HELLO_WAYPOINTS,
  INTRO_FADE_DURATION_SEC,
  mergeNearbyDrops,
  sampleCatmullRomChain,
  stepWaterDrops,
  type WaterDrop,
} from './fogIntroMath.ts';

function seeded(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

test('Catmull-Rom cursive hello path produces smooth bounded coordinates', () => {
  const chain = sampleCatmullRomChain(HELLO_WAYPOINTS, 12);
  assert.ok(chain.length > HELLO_WAYPOINTS.length * 10);

  for (const pt of chain) {
    assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y));
    assert.ok(pt.x >= 0 && pt.x <= 1, `x out of bounds: ${pt.x}`);
    assert.ok(pt.y >= 0.05 && pt.y <= 0.9, `y out of bounds: ${pt.y}`);
  }
});

test('arc-length evaluation interpolates monotonically from start to end of hello', () => {
  const chain = sampleCatmullRomChain(HELLO_WAYPOINTS, 12);
  const { samples, totalLength } = buildArcLengthSamples(chain);
  assert.ok(totalLength > 2.5);

  const start = evaluatePathAtProgress(samples, totalLength, 0);
  const end = evaluatePathAtProgress(samples, totalLength, 1);
  assert.ok(start.x < 0.1);
  assert.ok(end.x > 0.9);
});

test('water drop physics expands droplets and slides dripping beads downward', () => {
  const drops: WaterDrop[] = [
    {
      x: 100,
      y: 200,
      radius: 1,
      maxRadius: 4.5,
      opacity: 0.9,
      vy: 0,
      vx: 0,
      wobblePhase: 0,
      dripping: true,
      dripDelay: 0.1,
      age: 0,
    },
  ];

  for (let i = 0; i < 15; i++) {
    stepWaterDrops(drops, 0.03, 900);
  }

  assert.ok(drops[0].radius > 2.5);
  assert.ok(drops[0].y > 200, 'dripping droplet must travel downward under gravity');
});

test('overlapping droplets merge by conserving area and trigger dripping above critical radius', () => {
  const drops: WaterDrop[] = [
    {
      x: 100,
      y: 100,
      radius: 2.6,
      maxRadius: 2.6,
      opacity: 0.7,
      vy: 0,
      vx: 0,
      wobblePhase: 0,
      dripping: false,
      dripDelay: 99,
      age: 0.2,
    },
    {
      x: 102,
      y: 101,
      radius: 2.7,
      maxRadius: 2.7,
      opacity: 0.75,
      vy: 0,
      vx: 0,
      wobblePhase: 1,
      dripping: false,
      dripDelay: 99,
      age: 0.2,
    },
  ];

  const merges = mergeNearbyDrops(drops);
  assert.equal(merges, 1);
  assert.equal(drops.length, 1);
  const expectedR = Math.hypot(2.6, 2.7);
  assert.ok(Math.abs(drops[0].radius - expectedR) < 0.02);
  assert.ok(drops[0].radius >= CRITICAL_DRIP_RADIUS);
  assert.equal(drops[0].dripping, true);
});

test('organic wipe lobes and edge condensation droplets produce non-uniform realistic bounds', () => {
  const rng = seeded(42);
  const lobes = computeOrganicStampLobes(200, 150, 28, 0.4, rng);
  assert.ok(lobes.length >= 2 && lobes.length <= 3);
  for (const lobe of lobes) {
    assert.ok(Number.isFinite(lobe.rx) && lobe.rx > 0);
    assert.ok(Number.isFinite(lobe.ry) && lobe.ry > 0);
  }

  let spawnedTotal = 0;
  for (let i = 0; i < 40; i++) {
    const batch = createCondensationEdgeDrops(200, 150, 0.25 * i, 28, rng);
    spawnedTotal += batch.length;
    for (const d of batch) {
      const dist = Math.hypot(d.x - 200, d.y - 150);
      assert.ok(dist > 14 && dist < 64, `edge drop distance out of rim bounds: ${dist}`);
      assert.ok(d.maxRadius >= 1.6 && d.maxRadius <= 7.6);
    }
  }
  assert.ok(spawnedTotal > 20);
});

test('computeIntroFogOpacity fades slowly first 4s and clears fastest in the last 1s over 5s total', () => {
  const o0 = computeIntroFogOpacity(0);
  const o1 = computeIntroFogOpacity(1);
  const o2 = computeIntroFogOpacity(2);
  const o3 = computeIntroFogOpacity(3);
  const o4 = computeIntroFogOpacity(4);
  const o5 = computeIntroFogOpacity(INTRO_FADE_DURATION_SEC);

  assert.equal(o0, 1);
  assert.equal(o5, 0);
  assert.ok(o0 > o1 && o1 > o2 && o2 > o3 && o3 > o4 && o4 > o5);

  const dropSec1 = o0 - o1;
  const dropSec2 = o1 - o2;
  const dropSec3 = o2 - o3;
  const dropSec4 = o3 - o4;
  const dropLastSec = o4 - o5;

  // Must start slowly and clear noticeably faster during the last 1 second
  assert.ok(dropSec1 < dropSec2 && dropSec2 < dropSec3 && dropSec3 < dropSec4);
  assert.ok(dropLastSec > dropSec4, 'final 1s must clear faster than earlier seconds');
  assert.ok(dropLastSec > 0.45, 'final 1s should clear a strong share of remaining fog');
});

test('computeNaturalTrailRadius produces fuller wet trails that vary naturally thick and thin', () => {
  const dropR = 6.0;
  let minR = Infinity;
  let maxR = -Infinity;
  for (let i = 0; i < 60; i++) {
    const r = computeNaturalTrailRadius(dropR, i * 0.08, i * 11, 1.2);
    assert.ok(r >= dropR * 0.49 && r <= dropR * 0.93);
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
  }
  assert.ok(maxR - minR > dropR * 0.2, 'trail thickness should vary organically thick and thin');
});

