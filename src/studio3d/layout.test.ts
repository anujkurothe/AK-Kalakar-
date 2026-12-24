import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_PRODUCTS } from '../data/catalog.ts';
import {
  computeMaxOverviewDistance,
  computeOverviewCamera,
  computeProductFocusCamera,
  computeStudioProductLayout,
  dampValue,
  getProductSizePricing,
  resolveProductEditionId,
  resolveProductImageUrl,
  resolveStudioArtworkTextureUrl,
} from './layout.ts';

test('computeStudioProductLayout dynamically mounts every existing product flush on the gallery wall', () => {
  const layout2 = computeStudioProductLayout(INITIAL_PRODUCTS);
  assert.equal(layout2.length, 2);
  assert.equal(layout2[0].productId, 'single-portrait');
  assert.equal(layout2[1].productId, 'couple-portrait');
  assert.ok(layout2[0].position.x < 0);
  assert.ok(layout2[1].position.x > 0);
  assert.ok(layout2[1].position.x - layout2[0].position.x >= 3.8);
  assert.equal(layout2[0].position.z, 0);
  assert.equal(layout2[1].position.z, 0);
  assert.equal(layout2[0].rotationY, 0);
  assert.equal(layout2[1].rotationY, 0);

  // Scales dynamically to 1 and 5 products without hardcoding
  const layout1 = computeStudioProductLayout([{ id: 'only-one' }]);
  assert.equal(layout1.length, 1);
  assert.equal(layout1[0].position.x, 0);

  const layout5 = computeStudioProductLayout([
    { id: 'p1' },
    { id: 'p2' },
    { id: 'p3' },
    { id: 'p4' },
    { id: 'p5' },
  ]);
  assert.equal(layout5.length, 5);
  for (let i = 1; i < layout5.length; i += 1) {
    const dx = layout5[i].position.x - layout5[i - 1].position.x;
    assert.ok(Math.abs(dx) >= 2.8, 'Adjacent wall-mounted frames should maintain clear spacing');
    assert.equal(layout5[i].position.z, 0);
    assert.equal(layout5[i].rotationY, 0);
  }
});

test('camera framing adapts cleanly across desktop widescreen and mobile portrait viewports', () => {
  const slots = computeStudioProductLayout(INITIAL_PRODUCTS);
  const desktopCam = computeOverviewCamera(slots, 16 / 9);
  const mobileCam = computeOverviewCamera(slots, 390 / 844);

  assert.ok(mobileCam.position.z > desktopCam.position.z, 'Mobile camera pulls back to frame both products');
  assert.ok(desktopCam.position.y > 1.4);
  assert.ok(mobileCam.position.y > 1.4);

  const focusDesktop = computeProductFocusCamera(slots[0], 16 / 9);
  const focusMobile = computeProductFocusCamera(slots[0], 390 / 844);
  const focusRightSide = computeProductFocusCamera(slots[0], 16 / 9, 0.45);
  assert.ok(focusDesktop.position.z < desktopCam.position.z);
  assert.ok(focusMobile.position.z > focusDesktop.position.z);
  assert.equal(focusDesktop.target.x, slots[0].focusTarget.x);
  assert.ok(focusRightSide.position.x > focusDesktop.position.x);
  assert.ok(focusRightSide.position.z > 0, 'Side focus angle must stay strictly in front of wall');

  const desktopDist = Math.hypot(
    desktopCam.position.x - desktopCam.target.x,
    desktopCam.position.y - desktopCam.target.y,
    desktopCam.position.z - desktopCam.target.z
  );
  const mobileDist = Math.hypot(
    mobileCam.position.x - mobileCam.target.x,
    mobileCam.position.y - mobileCam.target.y,
    mobileCam.position.z - mobileCam.target.z
  );
  const desktopMax = computeMaxOverviewDistance(desktopCam, 16 / 9);
  const mobileMax = computeMaxOverviewDistance(mobileCam, 390 / 844);
  assert.ok(desktopMax > desktopDist && desktopMax <= desktopDist * 1.15);
  assert.ok(mobileMax > mobileDist && mobileMax <= mobileDist * 1.1);
});

test('getProductSizePricing preserves existing Single and Couple studio prices identically', () => {
  const single = INITIAL_PRODUCTS[0];
  const couple = INITIAL_PRODUCTS[1];

  assert.equal(resolveProductEditionId(single), 'single');
  assert.equal(resolveProductEditionId(couple), 'couple');

  const singleSizes = getProductSizePricing(single);
  assert.deepEqual(
    singleSizes.map((s) => s.priceInr),
    [2499, 2999, 3999]
  );

  const coupleSizes = getProductSizePricing(couple);
  assert.deepEqual(
    coupleSizes.map((s) => s.priceInr),
    [3499, 3999, 4999]
  );

  const customSizes = getProductSizePricing({
    ...single,
    id: 'gallery-edition-x',
    currentPrice: 5000,
  });
  assert.deepEqual(
    customSizes.map((s) => s.priceInr),
    [4500, 5000, 6000]
  );
});

test('resolveProductImageUrl preserves crisp high-res studio URLs and rewrites legacy dev paths', () => {
  const resolved = resolveProductImageUrl(
    { id: 'couple-portrait', title: 'Couple Portrait', imageUrl: '/src/assets/images/couple_mirror_portrait_1797651254004.jpg' },
    '/bundled/couple-abc123.jpg'
  );
  assert.equal(resolved, '/bundled/couple-abc123.jpg');

  const singleResolved = resolveProductImageUrl(
    INITIAL_PRODUCTS[0],
    '/bundled/couple-abc123.jpg'
  );
  assert.equal(singleResolved, '/assets/aistudio/clean_1000347679_e7dce4e1.webp');
  const coupleResolved = resolveProductImageUrl(
    INITIAL_PRODUCTS[1],
    '/bundled/couple-abc123.jpg'
  );
  assert.equal(coupleResolved, '/assets/aistudio/clean_1000347708_3e7209e3.webp');

  // Legacy Firestore PNG paths should automatically upgrade to WebP
  assert.equal(
    resolveProductImageUrl({
      id: 'single-portrait',
      title: 'Single Portrait',
      imageUrl: '/assets/aistudio/clean_1000347679_e7dce4e1.png',
    }),
    '/assets/aistudio/clean_1000347679_e7dce4e1.webp'
  );
  assert.equal(
    resolveProductImageUrl({
      id: 'couple-portrait',
      title: 'Couple Portrait',
      imageUrl: '/assets/aistudio/clean_1000347708_3e7209e3.png',
    }),
    '/assets/aistudio/clean_1000347708_3e7209e3.webp'
  );
});

test('dampValue converges monotonically toward target regardless of frame delta', () => {
  const stepA = dampValue(0, 10, 6, 1 / 60);
  const stepB = dampValue(stepA, 10, 6, 1 / 60);
  assert.ok(stepA > 0 && stepA < 10);
  assert.ok(stepB > stepA && stepB < 10);
  assert.equal(dampValue(10, 10, 6, 1 / 60), 10);
});

test('resolveStudioArtworkTextureUrl serves clean extracted frosted glass art for default products', () => {
  assert.equal(
    resolveStudioArtworkTextureUrl(INITIAL_PRODUCTS[0], '/studio/single.jpg', '/studio/couple.jpg'),
    '/studio/single.jpg'
  );
  assert.equal(
    resolveStudioArtworkTextureUrl(INITIAL_PRODUCTS[1], '/studio/single.jpg', '/studio/couple.jpg'),
    '/studio/couple.jpg'
  );
  assert.equal(
    resolveStudioArtworkTextureUrl(
      { id: 'custom-xyz', title: 'Family Frame', imageUrl: 'https://example.com/art.jpg' },
      '/studio/single.jpg',
      '/studio/couple.jpg'
    ),
    'https://example.com/art.jpg'
  );
});
