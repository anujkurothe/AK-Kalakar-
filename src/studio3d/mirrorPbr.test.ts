import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTangentNormalData,
  computeDewDropMask,
  computeMirrorClearMask,
  computeMirrorPixelPbr,
  evaluateFogLuminance,
  extractProminentDewDrops,
  fitFogLuminancePlane,
  separableBoxBlur,
} from './mirrorPbr';

describe('mirrorPbr real fogged-mirror optical physics', () => {
  it('fits a diagonal lighting gradient accurately from border samples', () => {
    const size = 25;
    const lum = new Float32Array(size * size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const u = x / (size - 1);
        const v = y / (size - 1);
        lum[y * size + x] = 185 + 64 * u - 50 * v - 42 * u * v;
      }
    }
    for (let y = 8; y < 17; y += 1) {
      for (let x = 8; x < 17; x += 1) {
        lum[y * size + x] = 45;
      }
    }

    const plane = fitFogLuminancePlane(size, size, lum);
    const estTL = evaluateFogLuminance(plane, 0, 0);
    const estTR = evaluateFogLuminance(plane, 1, 0);
    const estBL = evaluateFogLuminance(plane, 0, 1);
    const estBR = evaluateFogLuminance(plane, 1, 1);

    assert.ok(Math.abs(estTL - 185) < 8, `TL expected ~185, got ${estTL}`);
    assert.ok(Math.abs(estTR - 249) < 8, `TR expected ~249, got ${estTR}`);
    assert.ok(Math.abs(estBL - 135) < 8, `BL expected ~135, got ${estBL}`);
    assert.ok(Math.abs(estBR - 157) < 8, `BR expected ~157, got ${estBR}`);
  });

  it('keeps shaded fog corners classified as fog while wiped cutouts classify as clear mirror', () => {
    assert.equal(computeMirrorClearMask(132, 138), 0);
    assert.equal(computeMirrorClearMask(247, 234), 0);
    assert.equal(computeMirrorClearMask(79, 166), 1);

    const fogEdge = computeMirrorClearMask(140, 180);
    const midEdge = computeMirrorClearMask(124, 180);
    const mirrorEdge = computeMirrorClearMask(108, 180);
    assert.ok(fogEdge <= midEdge && midEdge <= mirrorEdge);
  });

  it('keeps live mirror reflection active under fog (diffused) and razor-sharp in clear cutouts', () => {
    const fogThin = computeMirrorPixelPbr(0, 195, 175, 140, 0.25);
    const fogThick = computeMirrorPixelPbr(0, 195, 175, 140, 0.9);
    const clear = computeMirrorPixelPbr(1, 35, 38, 42, 0.5);

    // Real fogged mirror STILL reflects strongly underneath (high metalness + moderate blur roughness)
    assert.ok(fogThin.metalness >= 0.78, `fog metalness too matte: ${fogThin.metalness}`);
    assert.ok(fogThick.metalness >= 0.75, `thick fog metalness too matte: ${fogThick.metalness}`);
    assert.ok(
      fogThin.roughness >= 0.16 && fogThin.roughness < fogThick.roughness && fogThick.roughness <= 0.28,
      `fog roughness should blur reflection smoothly: thin=${fogThin.roughness}, thick=${fogThick.roughness}`
    );

    // Fog stays neutral luminous silver-white (no old warm photo glare baked in!)
    assert.equal(fogThin.r, computeMirrorPixelPbr(0, 60, 40, 20, 0.25).r);

    // Cleared portrait glass is sharper and fully metallic silvered mirror
    assert.ok(clear.roughness < 0.03, `clear roughness too soft: ${clear.roughness}`);
    assert.equal(clear.metalness, 1.0);
    assert.ok(clear.roughness < fogThin.roughness);
    assert.ok(clear.metalness > fogThin.metalness);
    assert.ok(
      clear.r >= 172 && clear.g >= 178 && clear.b >= 186,
      `clear mirror albedo too dark: ${clear.r},${clear.g},${clear.b}`
    );
  });

  it('keeps the mirror surface completely flat (no 3D meniscus or bump relief)', () => {
    const fog = computeMirrorPixelPbr(0, 195, 200, 206, 0.5);
    const meniscus = computeMirrorPixelPbr(0.5, 115, 120, 126, 0.5);
    const clear = computeMirrorPixelPbr(1, 35, 38, 42, 0.5);

    assert.equal(fog.bump, 0.5);
    assert.equal(meniscus.bump, 0.5);
    assert.equal(clear.bump, 0.5);
  });

  it('separableBoxBlur preserves constant fields and spreads impulses symmetrically', () => {
    const w = 15;
    const h = 15;
    const flat = new Float32Array(w * h).fill(142);
    const flatOut = separableBoxBlur(flat, w, h, 3);
    assert.ok(Math.abs(flatOut[7 * w + 7] - 142) < 0.01);

    const impulse = new Float32Array(w * h);
    impulse[7 * w + 7] = 1;
    const blurred = separableBoxBlur(impulse, w, h, 2);
    assert.ok(blurred[7 * w + 7] > blurred[7 * w + 10]);
    assert.equal(blurred[7 * w + 10], 0);
    assert.ok(Math.abs(blurred[7 * w + 5] - blurred[7 * w + 9]) < 1e-5);
    assert.ok(Math.abs(blurred[5 * w + 7] - blurred[9 * w + 7]) < 1e-5);
  });

  it('encodes OpenGL tangent-space normals pointing outward from a raised 3D dewdrop dome', () => {
    const size = 21;
    const heights = new Float32Array(size * size);
    const cx = 10;
    const cy = 10;
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const d = Math.hypot(x - cx, y - cy) / 6;
        heights[y * size + x] = d < 1 ? Math.sqrt(1 - d * d) : 0;
      }
    }
    const rgba = new Uint8ClampedArray(size * size * 4);
    buildTangentNormalData(heights, size, size, 2.4, rgba);

    const readNormal = (x: number, y: number) => {
      const o = (y * size + x) * 4;
      return {
        nx: rgba[o] / 127.5 - 1,
        ny: rgba[o + 1] / 127.5 - 1,
        nz: rgba[o + 2] / 127.5 - 1,
      };
    };

    const center = readNormal(cx, cy);
    const top = readNormal(cx, cy - 3);
    const bottom = readNormal(cx, cy + 3);
    const left = readNormal(cx - 3, cy);
    const right = readNormal(cx + 3, cy);

    assert.ok(Math.abs(center.nx) < 0.05 && Math.abs(center.ny) < 0.05 && center.nz > 0.95);
    assert.ok(top.ny > 0.25, `top normal should point +Y, got ${top.ny}`);
    assert.ok(bottom.ny < -0.25, `bottom normal should point -Y, got ${bottom.ny}`);
    assert.ok(left.nx < -0.25, `left normal should point -X, got ${left.nx}`);
    assert.ok(right.nx > 0.25, `right normal should point +X, got ${right.nx}`);
  });

  it('detects raised dewdrop glints and refraction rims across warm bright and shaded fog', () => {
    const flatFog = computeDewDropMask(140, 140, 0, 0);
    assert.equal(flatFog, 0);

    // Subtle micro-grain stays flat (zero sandy sparkles on fine lines)
    const subtleGrain = computeDewDropMask(149, 140, 0.04, 0);
    assert.equal(subtleGrain, 0);

    // Bright specular catchlight on warm gold left side
    const warmGlint = computeDewDropMask(250, 206, 0.55, 0);
    assert.ok(warmGlint > 0.85, `expected raised warm glint, got ${warmGlint}`);

    // Dark bulbous refracted bottom edge adjacent to a specular highlight on cool shaded side
    const shadedRefraction = computeDewDropMask(78, 120, 0.55, 0);
    assert.ok(shadedRefraction > 0.75, `expected raised dark drop rim, got ${shadedRefraction}`);
  });

  it('extracts prominent 3D dewdrop bead coordinates from fogged zones and vertical drips', () => {
    const size = 96;
    const dropMask = new Float32Array(size * size);
    const clearMask = new Float32Array(size * size);

    // Paint a single-pixel noise speckle (should be ignored)
    dropMask[12 * size + 12] = 0.9;

    // Paint a round dewdrop on the fogged upper-left region
    for (let y = 18; y <= 22; y += 1) {
      for (let x = 18; x <= 21; x += 1) {
        dropMask[y * size + x] = 0.92;
      }
    }

    // Paint a vertical drip trail on the fogged right edge (bead should anchor near its lower tip)
    for (let y = 30; y <= 62; y += 1) {
      for (let x = 76; x <= 77; x += 1) {
        dropMask[y * size + x] = 0.88;
      }
    }

    // Paint a glare patch deep inside cleared mirror hair (should be skipped)
    for (let y = 40; y <= 46; y += 1) {
      for (let x = 44; x <= 50; x += 1) {
        clearMask[y * size + x] = 0.96;
        dropMask[y * size + x] = 0.95;
      }
    }

    const drops = extractProminentDewDrops(dropMask, clearMask, size, size, {
      maxDrops: 12,
      sampleSize: 96,
      threshold: 0.56,
    });

    assert.equal(drops.length, 2, `expected 2 beads (round + drip head), got ${drops.length}`);
    const drip = drops.find((d) => d.u > 0.65);
    const round = drops.find((d) => d.u < 0.35);
    assert.ok(drip && round);
    assert.ok(drip.v > 0.58, `vertical drip bead should sit near bottom tip, got v=${drip.v}`);
    assert.ok(drip.ry > drip.rx, 'gravity teardrop should be taller than wide');
    assert.ok(round.u > 0.17 && round.u < 0.25 && round.v > 0.17 && round.v < 0.26);
  });
});
