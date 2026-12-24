import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_PRODUCTS } from '../data/catalog.ts';
import {
  buildAdminBillWhatsAppUrl,
  buildAdminPaidReceiptWhatsAppText,
  buildAdminShippedWhatsAppText,
  buildAvailableArtworks,
  buildFourStepSummaryText,
  buildFourStepWhatsAppUrl,
  buildMinimalPaymentConfirmText,
  buildMinimalPaymentConfirmWhatsAppUrl,
  buildOrderUpiQrValue,
  buildPlainWhatsAppChatUrl,
  buildWhatsAppApiUrl,
  buildWhatsAppNativeUri,
  calculateOrderTotals,
  chunkDataUrl,
  DEFAULT_COUNTRY_CODE,
  formatFullWhatsApp,
  formatSequentialOrderId,
  generateInstantOrderId,
  getArtworkSizePrice,
  isOrderPaid,
  MOST_POPULAR_SIZE_ID,
  reassembleDataUrl,
  SIZE_DISPLAY_LABELS,
  validateDeliveryDetails,
  type FourStepOrderSummary,
} from './orderFlow.ts';
import { sanitizeWhatsAppNumber } from './pricing.ts';
import {
  COUNTRY_DIAL_CODES,
  DEFAULT_COUNTRY_ISO,
  lookupLocalPinState,
} from './orderCardImage.ts';
import {
  DEFAULT_SITE_CONTENT,
  normalizeSiteContent,
  SITE_CONTENT_LIMITS,
} from './siteContent.ts';

test('INITIAL_PRODUCTS contains only Single Portrait and Couple Portrait', () => {
  assert.equal(INITIAL_PRODUCTS.length, 2);
  assert.deepEqual(
    INITIAL_PRODUCTS.map((p) => p.title),
    ['Single Portrait', 'Couple Portrait']
  );
});

test('buildAvailableArtworks returns only Single Portrait and Couple Portrait', () => {
  const options = buildAvailableArtworks(INITIAL_PRODUCTS, '/couple.jpg');

  assert.equal(options.length, 2);
  assert.deepEqual(
    options.map((o) => o.id),
    ['edition-single', 'edition-couple']
  );
  assert.equal(options.some((o) => o.id === 'custom-artwork' || o.kind === 'custom'), false);
});

test('size pricing preserves existing Single and Couple prices across 8x8, 12x12, and 16x16', () => {
  const options = buildAvailableArtworks(INITIAL_PRODUCTS, '/couple.jpg');
  const single = options.find((o) => o.id === 'edition-single')!;
  const couple = options.find((o) => o.id === 'edition-couple')!;

  assert.equal(MOST_POPULAR_SIZE_ID, '12x12');
  assert.equal(SIZE_DISPLAY_LABELS['12x12'], '12 × 12 inches');

  assert.equal(getArtworkSizePrice(single, '8x8'), 2499);
  assert.equal(getArtworkSizePrice(single, '12x12'), 2999);
  assert.equal(getArtworkSizePrice(single, '16x16'), 3999);

  assert.equal(getArtworkSizePrice(couple, '8x8'), 3499);
  assert.equal(getArtworkSizePrice(couple, '12x12'), 3999);
  assert.equal(getArtworkSizePrice(couple, '16x16'), 4999);

  const pendingTotals = calculateOrderTotals(couple, '16x16');
  assert.equal(pendingTotals.productPrice, 4999);
  assert.equal(pendingTotals.deliveryCharge, null);
  assert.equal(pendingTotals.shippingStatus, 'pending_pin');
  assert.equal(pendingTotals.finalAmount, 4999);

  const mpTotals = calculateOrderTotals(couple, '16x16', 'couple', '462001');
  assert.equal(mpTotals.productPrice, 4999);
  assert.equal(mpTotals.deliveryCharge, 299);
  assert.equal(mpTotals.shippingZoneLabel, 'MP / Nearby');
  assert.equal(mpTotals.finalAmount, 5298);

  const unknownTotals = calculateOrderTotals(couple, '16x16', 'couple', '999999');
  assert.equal(unknownTotals.shippingStatus, 'manual_confirmation');
  assert.equal(unknownTotals.deliveryCharge, null);
  assert.equal(unknownTotals.finalAmount, 4999);
});

test('validateDeliveryDetails enforces all 6 required delivery fields', () => {
  const invalid = validateDeliveryDetails({
    fullName: '',
    whatsappNumber: '12345',
    pinCode: '4000',
    city: '',
    state: '',
    completeAddress: 'short',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.fullName);
  assert.ok(invalid.errors.whatsappNumber);
  assert.ok(invalid.errors.pinCode);
  assert.ok(invalid.errors.city);
  assert.ok(invalid.errors.state);
  assert.ok(invalid.errors.completeAddress);

  const valid = validateDeliveryDetails({
    fullName: 'Aarav Sharma',
    whatsappNumber: '+91 98765 43210',
    pinCode: '400050',
    city: 'Mumbai',
    state: 'Maharashtra',
    completeAddress: '14 Sea View Apartments, Bandra West, Near Carter Road',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.errors, {});
});

test('buildFourStepWhatsAppUrl encodes a short, artistic bill-request message with only the Order ID', () => {
  const order: FourStepOrderSummary = {
    orderId: 'AKK-2612-1042',
    artworkTitle: 'Couple Portrait',
    artworkKind: 'edition',
    uploadedImageName: 'ananya-rohan.jpg',
    sizeId: '12x12',
    sizeLabel: '12 × 12 inches',
    productPrice: 3999,
    deliveryCharge: 169,
    shippingZoneLabel: 'MP / Nearby',
    shippingStatus: 'calculated',
    finalAmount: 4168,
    delivery: {
      fullName: 'Rohan Verma',
      whatsappNumber: '+91 98111 22334',
      pinCode: '462001',
      city: 'Bhopal',
      state: 'Madhya Pradesh',
      completeAddress: '22 Arera Colony, E-4 Sector, Main Road',
    },
    status: 'awaiting_whatsapp',
    createdAtIso: '2026-12-19T08:00:00.000Z',
  };

  const text = buildFourStepSummaryText(order);
  assert.ok(text.includes('Hello AK KALAKAR,'));
  assert.ok(text.includes('Ref: AKK-2612-1042'));
  assert.ok(text.includes('fleeting moment'));
  assert.ok(text.toLowerCase().includes('send me my bill'));
  // Full details stay in Admin & Bill — never dumped into the customer WhatsApp message
  assert.equal(text.includes('₹3,999'), false);
  assert.equal(text.includes('₹4,168'), false);
  assert.equal(text.includes('462001'), false);
  assert.equal(text.includes('Arera Colony'), false);
  assert.equal(text.includes('ananya-rohan.jpg'), false);
  assert.equal(text.toLowerCase().includes('review video'), false);
  assert.equal(text.toLowerCase().includes('refund'), false);
  assert.equal(text.includes('16×16×3'), false);

  const url = buildFourStepWhatsAppUrl('+91 98765 43210', order);
  assert.ok(url.startsWith('https://wa.me/919876543210?text='));
  assert.ok(decodeURIComponent(url).includes('Ref: AKK-2612-1042'));
});

test('country code defaults to India (+91) and formats WhatsApp numbers cleanly', () => {
  assert.equal(DEFAULT_COUNTRY_CODE, '+91');
  assert.equal(DEFAULT_COUNTRY_ISO, 'IN');
  assert.equal(COUNTRY_DIAL_CODES[0].iso, 'IN');
  assert.equal(COUNTRY_DIAL_CODES[0].dialCode, '+91');
  assert.equal(formatFullWhatsApp('+91', '98765 43210'), '+91 9876543210');
  assert.equal(formatFullWhatsApp('+971', '501234567'), '+971 501234567');

  const intlValid = validateDeliveryDetails(
    {
      fullName: 'Test User',
      whatsappNumber: '50123456',
      pinCode: '462001',
      city: 'Bhopal',
      state: 'Madhya Pradesh',
      completeAddress: 'Main Road Sector Two',
    },
    '+971'
  );
  assert.equal(intlValid.valid, true);
});

test('lookupLocalPinState resolves Indian states and rejects unknown PIN prefixes', () => {
  assert.equal(lookupLocalPinState('462001'), 'Madhya Pradesh');
  assert.equal(lookupLocalPinState('400050'), 'Maharashtra');
  assert.equal(lookupLocalPinState('403001'), 'Goa');
  assert.equal(lookupLocalPinState('110001'), 'Delhi');
  assert.equal(lookupLocalPinState('560001'), 'Karnataka');
  assert.equal(lookupLocalPinState('700001'), 'West Bengal');
  assert.equal(lookupLocalPinState('999999'), null);
  assert.equal(lookupLocalPinState('123'), null);
});

test('buildPlainWhatsAppChatUrl omits text and buildOrderUpiQrValue handles exact and open totals', () => {
  const plainUrl = buildPlainWhatsAppChatUrl('+91 73898 75650');
  assert.equal(plainUrl, 'https://wa.me/917389875650');
  assert.equal(plainUrl.includes('?text='), false);

  const exactQr = buildOrderUpiQrValue('AKK-2612-1042', 3168);
  assert.ok(exactQr.startsWith('upi://pay?pa=7389875650@sbi&'));
  assert.ok(exactQr.includes('am=3168.00'));
  assert.ok(exactQr.includes('cu=INR'));
  assert.ok(exactQr.includes('AKK-2612-1042'));

  const openQr = buildOrderUpiQrValue('AKK-2612-1042', null);
  assert.ok(openQr.startsWith('upi://pay?pa=7389875650@sbi&'));
  assert.equal(openQr.includes('&am='), false);
  assert.ok(openQr.includes('cu=INR'));
});

test('formatSequentialOrderId generates minimal AK-001 style sequential IDs', () => {
  assert.equal(formatSequentialOrderId(1), 'AK-001');
  assert.equal(formatSequentialOrderId(2), 'AK-002');
  assert.equal(formatSequentialOrderId(19), 'AK-019');
  assert.equal(formatSequentialOrderId(999), 'AK-999');
  assert.equal(formatSequentialOrderId(1000), 'AK-1000');
  assert.equal(formatSequentialOrderId(0), 'AK-001');
});

test('generateInstantOrderId produces valid compact uppercase IDs synchronously', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 20; i += 1) {
    const id = generateInstantOrderId('AK');
    assert.match(id, /^AK-[A-Z0-9]{6}$/);
    ids.add(id);
  }
  assert.ok(ids.size > 1);
  assert.match(generateInstantOrderId('ak!'), /^AK-[A-Z0-9]{6}$/);
});

test('buildMinimalPaymentConfirmWhatsAppUrl encodes minimal Order ID and payment confirmation request', () => {
  const text = buildMinimalPaymentConfirmText('AK-007');
  assert.ok(text.includes('AK-007'));
  assert.ok(text.toLowerCase().includes('confirm payment details'));
  assert.equal(text.includes('₹'), false);

  const url = buildMinimalPaymentConfirmWhatsAppUrl('+91 73898 75650', 'AK-007');
  assert.ok(url.startsWith('https://wa.me/917389875650?text='));
  assert.ok(decodeURIComponent(url).includes('Order ID: AK-007'));
});

test('buildAdminBillWhatsAppUrl targets customer number with exact payable or manual shipping message', () => {
  const exactUrl = buildAdminBillWhatsAppUrl('+91 98765 43210', 'AK-012', 4168);
  assert.ok(exactUrl.startsWith('https://wa.me/919876543210?text='));
  const decodedExact = decodeURIComponent(exactUrl);
  assert.ok(decodedExact.includes('AK-012'));
  assert.ok(decodedExact.includes('₹4,168'));
  assert.ok(decodedExact.includes('7389875650@sbi'));

  const manualUrl = buildAdminBillWhatsAppUrl('+91 98765 43210', 'AK-013', null);
  assert.ok(manualUrl.startsWith('https://wa.me/919876543210?text='));
  const decodedManual = decodeURIComponent(manualUrl);
  assert.ok(decodedManual.includes('AK-013'));
  assert.ok(decodedManual.toLowerCase().includes('shipping'));
});

test('chunkDataUrl and reassembleDataUrl preserve original image payload regardless of chunk order', () => {
  const payload = 'data:image/jpeg;base64,' + 'ABCD1234'.repeat(400);
  const chunks = chunkDataUrl(payload, 1000);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((c) => c.length <= 1000));

  const outOfOrder = chunks
    .map((data, chunkIndex) => ({ chunkIndex, data }))
    .reverse();
  assert.equal(reassembleDataUrl(outOfOrder), payload);
});

test('direct WhatsApp app URI and api.whatsapp.com normalize 10-digit Indian numbers', () => {
  assert.equal(sanitizeWhatsAppNumber('7389875650'), '917389875650');
  assert.equal(sanitizeWhatsAppNumber('07389875650'), '917389875650');
  assert.equal(sanitizeWhatsAppNumber('+91 73898 75650'), '917389875650');
  assert.equal(sanitizeWhatsAppNumber('917389875650'), '917389875650');

  const nativeUri = buildWhatsAppNativeUri('7389875650', 'Order ID: AK-021');
  assert.ok(nativeUri.startsWith('whatsapp://send?phone=917389875650&text='));
  assert.ok(decodeURIComponent(nativeUri).includes('AK-021'));

  const apiUrl = buildWhatsAppApiUrl('07389875650', 'Order ID: AK-021');
  assert.ok(apiUrl.startsWith('https://api.whatsapp.com/send?phone=917389875650&text='));
  assert.ok(decodeURIComponent(apiUrl).includes('AK-021'));
});

test('isOrderPaid respects explicit paymentStatus with legacy fallback', () => {
  assert.equal(isOrderPaid({ status: 'pending' }), false);
  assert.equal(isOrderPaid({ status: 'payment_pending' }), false);
  assert.equal(isOrderPaid({ status: 'cancelled' }), false);
  assert.equal(isOrderPaid({ status: 'confirmed' }), true);
  assert.equal(isOrderPaid({ status: 'in_production' }), true);
  assert.equal(isOrderPaid({ status: 'completed' }), true);
  assert.equal(isOrderPaid({ status: 'delivered' }), true);
  assert.equal(isOrderPaid({ status: 'pending', paymentStatus: 'paid' }), true);
  assert.equal(isOrderPaid({ status: 'confirmed', paymentStatus: 'pending' }), false);
});

test('buildAdminPaidReceiptWhatsAppText creates artistic payment confirmation message', () => {
  const text = buildAdminPaidReceiptWhatsAppText('AK-042', 4168, 'Aarav');
  assert.ok(text.includes('Dear Aarav,'));
  assert.ok(text.includes('₹4,168'));
  assert.ok(text.includes('AK-042'));
  assert.ok(text.includes('Collector Receipt'));
  assert.ok(text.includes('AK KALAKAR®'));
});

test('buildAdminShippedWhatsAppText creates poetic shipped dispatch message', () => {
  const text = buildAdminShippedWhatsAppText('AK-042', 'Aarav');
  assert.ok(text.includes('Dear Aarav,'));
  assert.ok(text.includes('AK-042'));
  assert.ok(text.toLowerCase().includes('shipped'));
  assert.ok(text.includes('Dispatch Card'));
});

test('normalizeSiteContent merges defaults, trims whitespace, ignores blanks, and caps length', () => {
  const normalized = normalizeSiteContent({
    brandName: '  AK STUDIO  ',
    studioTitle: '   ',
    aboutTitle: 'X'.repeat(SITE_CONTENT_LIMITS.aboutTitle + 50),
  });
  assert.equal(normalized.brandName, 'AK STUDIO');
  assert.equal(normalized.studioTitle, DEFAULT_SITE_CONTENT.studioTitle);
  assert.equal(normalized.aboutTitle.length, SITE_CONTENT_LIMITS.aboutTitle);
  assert.equal(normalized.navAboutLabel, DEFAULT_SITE_CONTENT.navAboutLabel);
});

test('buildAvailableArtworks and getArtworkSizePrice respect admin-edited product titles, subtitles, and prices', () => {
  const editedProducts = INITIAL_PRODUCTS.map((p) => {
    if (p.id === 'single-portrait') {
      return {
        ...p,
        title: 'Solo Reflection',
        subtitle: 'Custom Solo Frosted Mirror',
        currentPrice: 3499,
      };
    }
    if (p.id === 'couple-portrait') {
      return {
        ...p,
        title: 'Duo Memory',
        subtitle: 'Handcrafted Two-Person Dew Art',
        currentPrice: 4599,
      };
    }
    return p;
  });

  const options = buildAvailableArtworks(editedProducts, '/couple.jpg');
  const single = options.find((o) => o.id === 'edition-single')!;
  const couple = options.find((o) => o.id === 'edition-couple')!;

  assert.equal(single.title, 'Solo Reflection');
  assert.equal(single.subtitle, 'Custom Solo Frosted Mirror');
  assert.equal(getArtworkSizePrice(single, '8x8'), 2999);
  assert.equal(getArtworkSizePrice(single, '12x12'), 3499);
  assert.equal(getArtworkSizePrice(single, '16x16'), 4499);

  assert.equal(couple.title, 'Duo Memory');
  assert.equal(couple.subtitle, 'Handcrafted Two-Person Dew Art');
  assert.equal(getArtworkSizePrice(couple, '8x8'), 4099);
  assert.equal(getArtworkSizePrice(couple, '12x12'), 4599);
  assert.equal(getArtworkSizePrice(couple, '16x16'), 5599);
});


