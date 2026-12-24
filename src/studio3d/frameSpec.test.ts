import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampInspectAngleDeg,
  FRAME_BORDER_WIDTH,
  FRAME_DEPTH,
  FRAME_GLASS_RECESS,
  getFrameDimensionsForSize,
  MAX_FOCUS_AZIMUTH_RAD,
  MAX_INSPECT_ANGLE_DEG,
  MAX_OVERVIEW_AZIMUTH_RAD,
  writeMiterBarPositions,
} from './frameSpec.ts';

test('frame border width, depth, and glass recess stay strictly constant across 8x8, 12x12, and 16x16', () => {
  const s8 = getFrameDimensionsForSize('8x8');
  const s12 = getFrameDimensionsForSize('12x12');
  const s16 = getFrameDimensionsForSize('16x16');

  // Mirror surface area scales proportionally: 8 : 12 : 16
  assert.ok(Math.abs(s12.aperture / s8.aperture - 12 / 8) < 1e-6);
  assert.ok(Math.abs(s16.aperture / s8.aperture - 16 / 8) < 1e-6);
  assert.ok(Math.abs(s16.aperture / s12.aperture - 16 / 12) < 1e-6);

  // Frame moulding cross-section MUST NOT scale!
  assert.equal(s8.borderWidth, FRAME_BORDER_WIDTH);
  assert.equal(s12.borderWidth, FRAME_BORDER_WIDTH);
  assert.equal(s16.borderWidth, FRAME_BORDER_WIDTH);
  assert.equal(s8.depth, FRAME_DEPTH);
  assert.equal(s12.depth, FRAME_DEPTH);
  assert.equal(s16.depth, FRAME_DEPTH);
  assert.equal(s8.glassRecess, FRAME_GLASS_RECESS);
  assert.equal(s12.glassRecess, FRAME_GLASS_RECESS);
  assert.equal(s16.glassRecess, FRAME_GLASS_RECESS);

  // Outer size = aperture + 2 * constant border
  assert.ok(Math.abs(s8.outerSize - (s8.aperture + 2 * FRAME_BORDER_WIDTH)) < 1e-6);
  assert.ok(Math.abs(s12.outerSize - (s12.aperture + 2 * FRAME_BORDER_WIDTH)) < 1e-6);
  assert.ok(Math.abs(s16.outerSize - (s16.aperture + 2 * FRAME_BORDER_WIDTH)) < 1e-6);

  // Reference photo proportion check: side depth is slimmer than front border face
  assert.ok(FRAME_DEPTH < FRAME_BORDER_WIDTH);
});

test('writeMiterBarPositions generates flush wall-mounted 45-degree mitered bars with zero gaps', () => {
  const aperture = 1.26;
  const ih = aperture * 0.5;
  const oh = ih + FRAME_BORDER_WIDTH;

  const top = new Float32Array(36 * 3);
  const right = new Float32Array(36 * 3);
  writeMiterBarPositions(top, 0, aperture);
  writeMiterBarPositions(right, 3, aperture);

  // Back face lies strictly flush on z = 0; front face at z = FRAME_DEPTH
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 2; i < top.length; i += 3) {
    minZ = Math.min(minZ, top[i]);
    maxZ = Math.max(maxZ, top[i]);
  }
  assert.equal(minZ, 0);
  assert.ok(Math.abs(maxZ - FRAME_DEPTH) < 1e-6);

  // Top bar outer-right corner (+oh, +oh) meets Right bar outer-top corner (+oh, +oh)
  const hasCorner = (arr: Float32Array, x: number, y: number, z: number) => {
    for (let i = 0; i < arr.length; i += 3) {
      if (
        Math.abs(arr[i] - x) < 1e-5 &&
        Math.abs(arr[i + 1] - y) < 1e-5 &&
        Math.abs(arr[i + 2] - z) < 1e-5
      ) {
        return true;
      }
    }
    return false;
  };
  assert.ok(hasCorner(top, oh, oh, FRAME_DEPTH));
  assert.ok(hasCorner(right, oh, oh, FRAME_DEPTH));
  assert.ok(hasCorner(top, ih, ih, FRAME_DEPTH));
  assert.ok(hasCorner(right, ih, ih, FRAME_DEPTH));
});

test('camera and inspect angle limits strictly prevent backside exposure', () => {
  assert.ok(MAX_OVERVIEW_AZIMUTH_RAD < Math.PI / 3);
  assert.ok(MAX_FOCUS_AZIMUTH_RAD < Math.PI / 2 - 0.5);
  assert.ok(MAX_INSPECT_ANGLE_DEG <= 40);
  assert.equal(clampInspectAngleDeg(180), MAX_INSPECT_ANGLE_DEG);
  assert.equal(clampInspectAngleDeg(-180), -MAX_INSPECT_ANGLE_DEG);
  assert.equal(clampInspectAngleDeg(15), 15);
  assert.equal(clampInspectAngleDeg(Number.NaN), 0);
});
