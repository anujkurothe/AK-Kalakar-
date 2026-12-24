import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOrderReceipt,
  formatReceiptSummaryLines,
  generateOrderRef,
  getPricingForCountry,
} from './orderReceipt.ts';

test('getPricingForCountry maps Single and Couple portraits for India and international orders', () => {
  assert.equal(getPricingForCountry('', 'single'), null);
  assert.equal(getPricingForCountry('   ', 'couple'), null);

  const singleIn = getPricingForCountry('India', 'single');
  assert.ok(singleIn);
  assert.equal(singleIn.amount, 2999);
  assert.equal(singleIn.formatted, '₹2,999');
  assert.equal(singleIn.editionLabel, 'Single Portrait');

  const coupleIn = getPricingForCountry('India', 'couple');
  assert.ok(coupleIn);
  assert.equal(coupleIn.amount, 3999);
  assert.equal(coupleIn.formatted, '₹3,999');
  assert.equal(coupleIn.editionLabel, 'Couple Portrait');

  const singleUs = getPricingForCountry('United States', 'single');
  assert.ok(singleUs);
  assert.equal(singleUs.amount, 99);
  assert.equal(singleUs.formatted, '$99 USD');

  const single8In = getPricingForCountry('India', 'single', '8x8');
  assert.ok(single8In);
  assert.equal(single8In.amount, 2499);
  assert.equal(single8In.formatted, '₹2,499');
  assert.equal(single8In.sizeLabel, '8 × 8 in');

  const single16In = getPricingForCountry('India', 'single', '16x16');
  assert.ok(single16In);
  assert.equal(single16In.amount, 3999);
  assert.equal(single16In.formatted, '₹3,999');
  assert.equal(single16In.sizeLabel, '16 × 16 in');

  const coupleUs = getPricingForCountry('United States', 'couple');
  assert.ok(coupleUs);
  assert.equal(coupleUs.amount, 129);
  assert.equal(coupleUs.formatted, '$129 USD');

  const single8Us = getPricingForCountry('United States', 'single', '8x8');
  assert.ok(single8Us);
  assert.equal(single8Us.amount, 79);
  assert.equal(single8Us.formatted, '$79 USD');

  const single16Us = getPricingForCountry('United States', 'single', '16x16');
  assert.ok(single16Us);
  assert.equal(single16Us.amount, 129);
  assert.equal(single16Us.formatted, '$129 USD');
});

test('buildOrderReceipt produces valid deterministic receipts for Single and Couple editions', () => {
  const ref = generateOrderRef(Date.UTC(2026, 11, 18, 12, 0, 0));
  assert.match(ref, /^AKK-2612-\d{4}$/);

  const coupleReceipt = buildOrderReceipt({
    orderId: ref,
    editionType: 'couple',
    sizeId: '16x16',
    customerName: 'Aarav & Meera',
    customerPhone: '+91 9876543210',
    shippingAddress: '14 Bandra West, Mumbai 400050',
    country: 'India',
    imageName: 'couple.jpg',
    utrRef: '412398765432',
    nowMs: Date.UTC(2026, 11, 18, 12, 0, 0),
  });
  assert.equal(coupleReceipt.amount, 4999);
  assert.equal(coupleReceipt.editionLabel, 'Couple Portrait');
  assert.equal(coupleReceipt.sizeLabel, '16 × 16 in');
  assert.equal(coupleReceipt.upiId, '7389875650@sbi');

  const lines = formatReceiptSummaryLines(coupleReceipt);
  assert.ok(lines.some((l) => l.includes('Couple Portrait')));
  assert.ok(lines.some((l) => l.includes('16 × 16 in')));
  assert.ok(lines.some((l) => l.includes('₹4,999')));
  assert.ok(lines.some((l) => l.includes('412398765432')));
});
