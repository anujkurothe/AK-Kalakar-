import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateShippingForPin,
  DEFAULT_SHIPPING_RATES,
  getInternalPackageDimensions,
  normalizeShippingRates,
  resolveShippingZoneByPin,
} from './shipping.ts';

test('internal package dimensions map strictly to the three existing sizes', () => {
  assert.deepEqual(getInternalPackageDimensions('8x8'), {
    lengthIn: 12,
    widthIn: 12,
    heightIn: 3,
    internalLabel: '12×12×3 inch',
  });
  assert.deepEqual(getInternalPackageDimensions('12x12'), {
    lengthIn: 16,
    widthIn: 16,
    heightIn: 3,
    internalLabel: '16×16×3 inch',
  });
  assert.deepEqual(getInternalPackageDimensions('16x16'), {
    lengthIn: 20,
    widthIn: 20,
    heightIn: 3,
    internalLabel: '20×20×3 inch',
  });
});

test('PIN-to-zone mapping classifies MP, North/West, South/East, Remote, and Unknown PINs accurately', () => {
  // MP / Nearby
  assert.equal(resolveShippingZoneByPin('462001'), 'mp_nearby'); // Bhopal
  assert.equal(resolveShippingZoneByPin('452001'), 'mp_nearby'); // Indore
  assert.equal(resolveShippingZoneByPin('492001'), 'mp_nearby'); // Raipur

  // North / West India
  assert.equal(resolveShippingZoneByPin('110001'), 'north_west'); // Delhi
  assert.equal(resolveShippingZoneByPin('400050'), 'north_west'); // Mumbai
  assert.equal(resolveShippingZoneByPin('302001'), 'north_west'); // Jaipur
  assert.equal(resolveShippingZoneByPin('380001'), 'north_west'); // Ahmedabad

  // South / East India
  assert.equal(resolveShippingZoneByPin('560001'), 'south_east'); // Bengaluru
  assert.equal(resolveShippingZoneByPin('600001'), 'south_east'); // Chennai
  assert.equal(resolveShippingZoneByPin('700001'), 'south_east'); // Kolkata
  assert.equal(resolveShippingZoneByPin('682001'), 'south_east'); // Kochi (mainland Kerala)

  // Remote Areas (including 3-digit & 5-digit overrides)
  assert.equal(resolveShippingZoneByPin('171001'), 'remote'); // Shimla
  assert.equal(resolveShippingZoneByPin('190001'), 'remote'); // Srinagar
  assert.equal(resolveShippingZoneByPin('781001'), 'remote'); // Guwahati
  assert.equal(resolveShippingZoneByPin('795001'), 'remote'); // Imphal
  assert.equal(resolveShippingZoneByPin('737101'), 'remote'); // Gangtok, Sikkim
  assert.equal(resolveShippingZoneByPin('744101'), 'remote'); // Port Blair, Andaman
  assert.equal(resolveShippingZoneByPin('682551'), 'remote'); // Lakshadweep

  // Unknown / unassigned PINs must return null (no invented zone)
  assert.equal(resolveShippingZoneByPin('999999'), null);
  assert.equal(resolveShippingZoneByPin('000000'), null);
  assert.equal(resolveShippingZoneByPin('540001'), null);
  assert.equal(resolveShippingZoneByPin('650001'), null);
  assert.equal(resolveShippingZoneByPin('1234'), null);
});

test('calculateShippingForPin returns exact default rate matrix across all zones and sizes', () => {
  assert.equal(calculateShippingForPin('462001', '8x8').shippingCharge, 129);
  assert.equal(calculateShippingForPin('462001', '12x12').shippingCharge, 169);
  assert.equal(calculateShippingForPin('462001', '16x16').shippingCharge, 299);

  assert.equal(calculateShippingForPin('400050', '8x8').shippingCharge, 169);
  assert.equal(calculateShippingForPin('400050', '12x12').shippingCharge, 219);
  assert.equal(calculateShippingForPin('400050', '16x16').shippingCharge, 379);

  assert.equal(calculateShippingForPin('560001', '8x8').shippingCharge, 199);
  assert.equal(calculateShippingForPin('560001', '12x12').shippingCharge, 259);
  assert.equal(calculateShippingForPin('560001', '16x16').shippingCharge, 449);

  assert.equal(calculateShippingForPin('781001', '8x8').shippingCharge, 249);
  assert.equal(calculateShippingForPin('781001', '12x12').shippingCharge, 329);
  assert.equal(calculateShippingForPin('781001', '16x16').shippingCharge, 549);
});

test('unknown PIN code triggers manual confirmation without an invented shipping rate', () => {
  const res = calculateShippingForPin('999999', '12x12');
  assert.equal(res.status, 'manual_confirmation');
  assert.equal(res.zoneId, null);
  assert.equal(res.shippingCharge, null);
  assert.ok(res.message.toLowerCase().includes('manual confirmation'));
});

test('incomplete PIN code returns pending_pin state without charging', () => {
  const res = calculateShippingForPin('462', '8x8');
  assert.equal(res.status, 'pending_pin');
  assert.equal(res.shippingCharge, null);
});

test('custom admin-edited shipping rates override defaults cleanly and sanitize bad inputs', () => {
  const custom = normalizeShippingRates({
    mp_nearby: { '8x8': 99, '12x12': -10, '16x16': 275 },
    remote: { '16x16': 620 },
  });
  assert.equal(custom.mp_nearby['8x8'], 99);
  assert.equal(custom.mp_nearby['12x12'], DEFAULT_SHIPPING_RATES.mp_nearby['12x12']);
  assert.equal(custom.mp_nearby['16x16'], 275);
  assert.equal(custom.remote['16x16'], 620);

  const calc = calculateShippingForPin('462001', '8x8', custom);
  assert.equal(calc.shippingCharge, 99);
  assert.equal(calc.packageDimensions.internalLabel, '12×12×3 inch');
});
