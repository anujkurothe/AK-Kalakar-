import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyLaunchOfferPricing,
  buildWhatsAppOrderUrl,
  calculateCustomArtworkPrice,
  calculateNextEditionPrice,
  formatINR,
  generateCertificateSerial,
  generateVerificationHash,
  getEditionPriceSchedule,
} from './pricing';

test('limited edition price escalates by exactly 25% after each sale', () => {
  assert.equal(calculateNextEditionPrice(8000), 10000);
  assert.equal(calculateNextEditionPrice(10000), 12500);
  assert.equal(calculateNextEditionPrice(12500), 15625);
});

test('edition price schedule computes 10 escalating tiers', () => {
  const schedule = getEditionPriceSchedule(8000, 10);
  assert.equal(schedule.length, 10);
  assert.equal(schedule[0], 8000);
  assert.equal(schedule[1], 10000);
  assert.equal(schedule[2], 12500);
  assert.equal(schedule[9], 59606);
});

test('custom artwork configurator prices 8x8, 12x12, and 16x16 sizes accurately', async () => {
  const { getMirrorPrice } = await import('./pricing');

  const size8 = calculateCustomArtworkPrice({
    sizeId: '8x8',
    finishId: 'satin-frost',
    lightingId: 'unlit',
    region: 'india',
    notes: '',
    imageName: 'portrait.jpg',
    previewDataUrl: null,
  });
  assert.equal(size8.baseSizePrice, 2499);
  assert.equal(size8.unitPrice, 2499);
  assert.equal(size8.launchEligible, false);

  const size12 = calculateCustomArtworkPrice({
    sizeId: '12x12',
    finishId: 'satin-frost',
    lightingId: 'unlit',
    region: 'india',
    notes: '',
    imageName: 'portrait.jpg',
    previewDataUrl: null,
  });
  assert.equal(size12.baseSizePrice, 2999);
  assert.equal(size12.unitPrice, 2999);

  const size16 = calculateCustomArtworkPrice({
    sizeId: '16x16',
    finishId: 'satin-frost',
    lightingId: 'unlit',
    region: 'india',
    notes: '',
    imageName: 'portrait.jpg',
    previewDataUrl: null,
  });
  assert.equal(size16.baseSizePrice, 3999);
  assert.equal(size16.unitPrice, 3999);

  assert.equal(getMirrorPrice('single', '8x8').inr, 2499);
  assert.equal(getMirrorPrice('single', '12x12').inr, 2999);
  assert.equal(getMirrorPrice('single', '16x16').inr, 3999);
  assert.equal(getMirrorPrice('couple', '8x8').inr, 3499);
  assert.equal(getMirrorPrice('couple', '12x12').inr, 3999);
  assert.equal(getMirrorPrice('couple', '16x16').inr, 4999);
});

test('UPI payment URL encodes 7389875650@sbi and INR amount cleanly', async () => {
  const { buildUpiPaymentUrl, formatUSD } = await import('./pricing');
  const upiUrl = buildUpiPaymentUrl({ amountInr: 2999, note: 'Custom 12x12 Mirror' });
  assert.ok(upiUrl.startsWith('upi://pay?pa=7389875650@sbi&'));
  assert.ok(upiUrl.includes('am=2999.00'));
  assert.ok(upiUrl.includes('cu=INR'));
  assert.equal(formatUSD(99), '$99');
});

test('unlockable ₹1,600 launch price applies only when unlocked, active, and eligible', () => {
  const unlockedResult = applyLaunchOfferPricing({
    unitPrice: 4800,
    quantity: 2,
    launchOfferActive: true,
    offerUnlocked: true,
    launchOfferPrice: 1600,
    slotsRemaining: 5,
    eligible: true,
  });
  assert.equal(unlockedResult.launchOfferApplied, true);
  assert.equal(unlockedResult.discountAmount, 3200);
  assert.equal(unlockedResult.totalPrice, 6400); // 1600 + 4800

  const lockedResult = applyLaunchOfferPricing({
    unitPrice: 4800,
    quantity: 1,
    launchOfferActive: true,
    offerUnlocked: false,
    launchOfferPrice: 1600,
    slotsRemaining: 5,
    eligible: true,
  });
  assert.equal(lockedResult.launchOfferApplied, false);
  assert.equal(lockedResult.totalPrice, 4800);
});

test('certificate serial and deterministic hash generation', () => {
  const serial = generateCertificateSerial('single-portrait', 1);
  assert.equal(serial, 'AKK-SING-01');
  const h1 = generateVerificationHash(serial, 'single-portrait', 1);
  const h2 = generateVerificationHash(serial, 'single-portrait', 1);
  assert.equal(h1, h2);
  assert.ok(h1.startsWith('AKK-SHA-'));
});

test('WhatsApp order URL encodes order summary cleanly', () => {
  const url = buildWhatsAppOrderUrl('+91 98765 43210', {
    orderId: 'ORD-101',
    orderType: 'signature',
    productTitle: 'Couple Portrait',
    totalPrice: 3999,
    customerName: 'Aarav',
  });
  assert.ok(url.startsWith('https://wa.me/919876543210?text='));
  assert.ok(decodeURIComponent(url).includes('Couple Portrait'));
  assert.equal(formatINR(3999), '₹3,999');
});
