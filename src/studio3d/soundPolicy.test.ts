import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMBIENT_VOLUME_MAX,
  clampVolume,
  computeProductPan,
  DEFAULT_AMBIENT_VOLUME,
  DEFAULT_INTERACTION_VOLUME,
  formatVolumePercent,
  getDefaultSoundPrefs,
  INTERACTION_VOLUME_MAX,
  ROTATE_SOUND_MIN_DELTA_RAD,
  sanitizeSoundPrefs,
  SOUND_COOLDOWNS_MS,
  SoundCooldownGate,
} from './soundPolicy';

test('default studio sound volumes stay whisper-quiet for peaceful winter stillness', () => {
  const defaults = getDefaultSoundPrefs();
  assert.equal(defaults.enabled, true, 'Studio sound defaults ON while remaining barely audible');
  assert.ok(DEFAULT_AMBIENT_VOLUME >= 0.01 && DEFAULT_AMBIENT_VOLUME <= 0.04);
  assert.ok(DEFAULT_INTERACTION_VOLUME >= 0.01 && DEFAULT_INTERACTION_VOLUME <= 0.05);
  assert.equal(AMBIENT_VOLUME_MAX, 0.06);
  assert.equal(INTERACTION_VOLUME_MAX, 0.08);
});

test('clampVolume and sanitizeSoundPrefs enforce hard upper limits and preserve mute opt-out', () => {
  assert.equal(clampVolume(0.85, AMBIENT_VOLUME_MAX), AMBIENT_VOLUME_MAX);
  assert.equal(clampVolume(-0.2, INTERACTION_VOLUME_MAX), 0);
  assert.equal(clampVolume(Number.NaN, INTERACTION_VOLUME_MAX), 0);

  const sanitized = sanitizeSoundPrefs({
    enabled: false,
    ambientVolume: 0.9,
    interactionVolume: 0.75,
  });
  assert.equal(sanitized.enabled, false, 'Explicit user mute choice must be preserved');
  assert.equal(sanitized.ambientVolume, AMBIENT_VOLUME_MAX);
  assert.equal(sanitized.interactionVolume, INTERACTION_VOLUME_MAX);

  const fallback = sanitizeSoundPrefs('bad-json');
  assert.deepEqual(fallback, getDefaultSoundPrefs());
});

test('SoundCooldownGate suppresses rapid duplicate triggers per event channel', () => {
  const gate = new SoundCooldownGate();
  assert.equal(gate.canPlay('select', 1000), true);
  assert.equal(gate.canPlay('select', 1100), false);
  assert.equal(gate.canPlay('select', 1000 + SOUND_COOLDOWNS_MS.select), true);
  // Separate channel stays independent
  assert.equal(gate.canPlay('camera_transition', 1020), true);
});

test('SoundCooldownGate deduplicates repeated hover on the same product and resets on exit', () => {
  const gate = new SoundCooldownGate();
  assert.equal(gate.canPlayHover('single-portrait', 1000), true);
  assert.equal(gate.canPlayHover('single-portrait', 2000), false);
  assert.equal(gate.canPlayHover('couple-portrait', 2100), true);
  assert.equal(gate.canPlayHover('couple-portrait', 2200), false);
  const gate2 = new SoundCooldownGate();
  assert.equal(gate2.canPlayHover('single-portrait', 1000), true);
  assert.equal(gate2.canPlayHover('single-portrait', 2000), false);
  assert.equal(gate2.canPlayHover(null, 2050), false);
  assert.equal(gate2.canPlayHover('single-portrait', 2100), true);
});

test('SoundCooldownGate gates rotate sounds by both wider angular delta and calm cooldown', () => {
  const gate = new SoundCooldownGate();
  assert.equal(gate.canPlayRotate(0, 1000), false); // baseline set silently
  assert.equal(gate.canPlayRotate(ROTATE_SOUND_MIN_DELTA_RAD * 0.5, 1100), false);
  assert.equal(gate.canPlayRotate(ROTATE_SOUND_MIN_DELTA_RAD * 1.2, 1600), true);
  assert.equal(gate.canPlayRotate(ROTATE_SOUND_MIN_DELTA_RAD * 3.0, 1700), false); // inside cooldown
  assert.equal(gate.canPlayRotate(ROTATE_SOUND_MIN_DELTA_RAD * 3.0, 2200), true);
});

test('computeProductPan produces ultra-gentle stereo positions and rounded percentages', () => {
  assert.equal(computeProductPan(0, 1), 0);
  assert.equal(computeProductPan(0, 2), -0.35);
  assert.equal(computeProductPan(1, 2), 0.35);
  assert.equal(formatVolumePercent(0.022), '2%');
  assert.equal(formatVolumePercent(0.032), '3%');
});
