import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeStudioProductLayout } from './layout';
import {
  AUTO_ZOOM_COOLDOWN_MS,
  computeOverviewRecenterFactor,
  computeZoomSteerFactor,
  pickZoomTargetSlot,
  shouldAutoFocusOnZoomIn,
  shouldAutoReturnOnZoomOut,
  ZOOM_IN_FOCUS_RATIO,
  ZOOM_OUT_OVERVIEW_RATIO,
} from './zoomNav';

describe('zoomNav continuous zoom-to-artwork helpers', () => {
  const slots = computeStudioProductLayout([
    { id: 'single-portrait' },
    { id: 'couple-portrait' },
  ]);

  it('always targets an artwork instead of empty center gap', () => {
    const pickedPreferred = pickZoomTargetSlot(slots, 'couple-portrait', { x: -3, y: 2, z: 8 });
    assert.equal(pickedPreferred?.productId, 'couple-portrait');

    const pickedLeft = pickZoomTargetSlot(slots, null, { x: -2.5, y: 2, z: 8 });
    assert.equal(pickedLeft?.productId, 'single-portrait');

    const pickedRight = pickZoomTargetSlot(slots, null, { x: 2.5, y: 2, z: 8 });
    assert.equal(pickedRight?.productId, 'couple-portrait');

    const pickedCenter = pickZoomTargetSlot(slots, null, { x: 0, y: 2, z: 8 });
    assert.ok(pickedCenter !== null, 'dead-center zoom must still steer to a real artwork');
    assert.equal(pickZoomTargetSlot([], null, { x: 0, y: 2, z: 8 }), null);
  });

  it('triggers continuous artwork focus on deliberate zoom-in from overview only', () => {
    const overviewDist = 8.0;
    const triggerDist = overviewDist * ZOOM_IN_FOCUS_RATIO;

    assert.equal(
      shouldAutoFocusOnZoomIn({
        distance: overviewDist * 0.9,
        overviewDistance: overviewDist,
        selectedProductId: null,
        zoomingIn: true,
        nowMs: 5000,
        lastAutoTransitionMs: 0,
      }),
      false
    );

    assert.equal(
      shouldAutoFocusOnZoomIn({
        distance: triggerDist - 0.1,
        overviewDistance: overviewDist,
        selectedProductId: null,
        zoomingIn: true,
        nowMs: 5000,
        lastAutoTransitionMs: 0,
      }),
      true
    );

    // Must NOT fire if zooming out, already selected, or inside cooldown window
    assert.equal(
      shouldAutoFocusOnZoomIn({
        distance: triggerDist - 0.5,
        overviewDistance: overviewDist,
        selectedProductId: null,
        zoomingIn: false,
        nowMs: 5000,
        lastAutoTransitionMs: 0,
      }),
      false
    );
    assert.equal(
      shouldAutoFocusOnZoomIn({
        distance: triggerDist - 0.5,
        overviewDistance: overviewDist,
        selectedProductId: 'single-portrait',
        zoomingIn: true,
        nowMs: 5000,
        lastAutoTransitionMs: 0,
      }),
      false
    );
    assert.equal(
      shouldAutoFocusOnZoomIn({
        distance: triggerDist - 0.5,
        overviewDistance: overviewDist,
        selectedProductId: null,
        zoomingIn: true,
        nowMs: 1000,
        lastAutoTransitionMs: 1000 - AUTO_ZOOM_COOLDOWN_MS + 50,
      }),
      false
    );
  });

  it('triggers continuous studio overview return on deliberate zoom-out from focused artwork', () => {
    const focusDist = 3.65;
    const triggerDist = focusDist * ZOOM_OUT_OVERVIEW_RATIO;

    assert.equal(
      shouldAutoReturnOnZoomOut({
        distance: focusDist * 1.2,
        focusDistance: focusDist,
        selectedProductId: 'couple-portrait',
        zoomingOut: true,
        nowMs: 5000,
        lastAutoTransitionMs: 0,
      }),
      false
    );

    assert.equal(
      shouldAutoReturnOnZoomOut({
        distance: triggerDist + 0.1,
        focusDistance: focusDist,
        selectedProductId: 'couple-portrait',
        zoomingOut: true,
        nowMs: 5000,
        lastAutoTransitionMs: 0,
      }),
      true
    );

    assert.equal(
      shouldAutoReturnOnZoomOut({
        distance: triggerDist + 0.5,
        focusDistance: focusDist,
        selectedProductId: null,
        zoomingOut: true,
        nowMs: 5000,
        lastAutoTransitionMs: 0,
      }),
      false
    );
  });

  it('clamps zoom steering progress smoothly between 0 and 1', () => {
    assert.equal(computeZoomSteerFactor(10, 8), 0);
    assert.equal(computeZoomSteerFactor(8, 8), 0);
    const mid = computeZoomSteerFactor(7.1, 8);
    assert.ok(mid > 0 && mid < 1);
    assert.equal(computeZoomSteerFactor(4, 8), 1);
  });

  it('ramps overview recenter factor smoothly up as zoom-out reaches overview distance', () => {
    const low = computeOverviewRecenterFactor(5.0, 8.0);
    const mid = computeOverviewRecenterFactor(7.1, 8.0);
    const full = computeOverviewRecenterFactor(8.0, 8.0);
    const beyond = computeOverviewRecenterFactor(9.5, 8.0);
    assert.ok(low > 0.15 && low < mid, 'recenter starts gentle while still close');
    assert.ok(mid > low && mid < full, 'recenter accelerates smoothly outward');
    assert.equal(full, beyond, 'recenter clamps cleanly at overview distance');
    assert.ok(full >= 0.75, 'recenter is strong enough to land dead-center');
  });
});
