import {
  AMBIENT_VOLUME_MAX,
  clampVolume,
  INTERACTION_VOLUME_MAX,
  loadSoundPrefs,
  saveSoundPrefs,
  SoundCooldownGate,
  type StudioSoundPrefs,
} from './soundPolicy';

/**
 * Generates a warm, ultra-soft velvet noise buffer (heavily smoothed brown-pink hybrid)
 * with zero hiss or harsh upper frequencies — evokes quiet snowfall stillness.
 */
function createWinterVelvetNoiseBuffer(ctx: AudioContext, durationSec = 6.0): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let last = 0;
  let b0 = 0;
  let b1 = 0;

  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    // Soft Brownian integration blended lightly with gentle pink smoothing
    last = (last + 0.018 * white) / 1.018;
    b0 = 0.992 * b0 + white * 0.025;
    b1 = 0.975 * b1 + b0 * 0.12;
    data[i] = Math.max(-1, Math.min(1, (last * 1.45 + b1 * 0.65) * 0.55));
  }

  // Cosine cross-fade edges so endless looping is completely seamless & click-free
  const fadeSamples = Math.min(Math.floor(ctx.sampleRate * 0.5), Math.floor(length * 0.12));
  for (let i = 0; i < fadeSamples; i += 1) {
    const fade = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeSamples);
    data[i] *= fade;
    data[length - 1 - i] *= fade;
  }

  return buffer;
}

/**
 * Synthesizes a dreamy, deeply damped winter-room impulse response so every delicate
 * interaction note melts softly into snowy spacious air instead of ending abruptly.
 */
function createWinterAirImpulse(ctx: AudioContext, durationSec = 2.6): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let smooth = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      // Smooth slow swell at the start prevents metallic early-reflection slap
      const attack = Math.min(1, t * 18);
      const decay = Math.pow(1 - t, 3.2);
      const raw = (Math.random() * 2 - 1) * attack * decay;
      // Heavy one-pole low-pass keeps the reverb tail warm, silky, and zero-hiss
      smooth = smooth * 0.86 + raw * 0.14;
      data[i] = smooth * 0.95;
    }
  }

  return buffer;
}

/**
 * Feather-soft, winter-themed Web Audio atmosphere for the AK Kalakar 3D Art Studio.
 * Designed to feel like quiet snowfall stillness — barely-there ambient warmth,
 * ultra-slow attack/release swells, gentle snowy reverb tails, and zero harsh clicks.
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private sfxReverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private ambientSources: AudioScheduledSourceNode[] = [];
  private activeSfxStops = new Map<string, () => void>();
  private gate = new SoundCooldownGate();
  private prefs: StudioSoundPrefs = loadSoundPrefs();
  private listeners = new Set<(prefs: StudioSoundPrefs) => void>();
  private activeInStudio = true;
  private isHidden = false;
  private initialized = false;
  private visibilityBound = false;

  getPrefs(): StudioSoundPrefs {
    return { ...this.prefs };
  }

  subscribe(listener: (prefs: StudioSoundPrefs) => void): () => void {
    this.listeners.add(listener);
    listener(this.getPrefs());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snapshot = this.getPrefs();
    for (const cb of this.listeners) cb(snapshot);
  }

  private bindVisibilityListener() {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      this.isHidden = document.hidden;
      this.syncAmbientLevel(0.8);
      if (this.ctx) {
        if (this.isHidden && this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => {});
        } else if (!this.isHidden && this.prefs.enabled && this.ctx.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
      }
    });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx({ latencyHint: 'playback' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -20;
      limiter.knee.value = 24;
      limiter.ratio.value = 3;
      limiter.attack.value = 0.025;
      limiter.release.value = 0.4;
      limiter.connect(ctx.destination);

      const ambientGain = ctx.createGain();
      ambientGain.gain.value = 0.0;
      ambientGain.connect(limiter);

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = this.prefs.interactionVolume;
      sfxGain.connect(limiter);

      // Gentle shared snowy reverb tail so every sound melts smoothly into silence
      const sfxReverbSend = ctx.createGain();
      sfxReverbSend.gain.value = 0.52;
      const convolver = ctx.createConvolver();
      convolver.buffer = createWinterAirImpulse(ctx, 2.5);
      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 820;
      reverbFilter.Q.value = 0.45;
      sfxReverbSend.connect(convolver);
      convolver.connect(reverbFilter);
      reverbFilter.connect(sfxGain);

      this.ctx = ctx;
      this.limiter = limiter;
      this.ambientGain = ambientGain;
      this.sfxGain = sfxGain;
      this.sfxReverbSend = sfxReverbSend;
      this.noiseBuffer = createWinterVelvetNoiseBuffer(ctx, 6.0);
      this.bindVisibilityListener();
      return ctx;
    } catch {
      return null;
    }
  }

  private startAmbientBed() {
    const ctx = this.ctx;
    const ambientGain = this.ambientGain;
    const noiseBuffer = this.noiseBuffer;
    if (!ctx || !ambientGain || !noiseBuffer || this.initialized) return;

    this.initialized = true;

    // 1. Quiet winter snowfall hush (ultra-warm muffled air, zero hiss)
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const roomFilter = ctx.createBiquadFilter();
    roomFilter.type = 'lowpass';
    roomFilter.frequency.value = 175;
    roomFilter.Q.value = 0.4;

    const noiseTrim = ctx.createGain();
    noiseTrim.gain.value = 0.48;

    // Very slow ~31s breathing air drift
    const filterLfo = ctx.createOscillator();
    filterLfo.type = 'sine';
    filterLfo.frequency.value = 0.032;
    const filterLfoGain = ctx.createGain();
    filterLfoGain.gain.value = 42;
    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(roomFilter.frequency);

    noise.connect(roomFilter);
    roomFilter.connect(noiseTrim);
    noiseTrim.connect(ambientGain);

    // 2. Barely-there winter calm chord veil (D3 + A3 + faint F4-ish shimmer)
    //    Slow asynchronous swells so it feels peaceful and never static or musical.
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 300;
    padFilter.Q.value = 0.45;

    const padMaster = ctx.createGain();
    padMaster.gain.value = 0.22;
    padFilter.connect(padMaster);
    padMaster.connect(ambientGain);

    const makePadVoice = (freq: number, baseGain: number, lfoHz: number, depth: number) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const vGain = ctx.createGain();
      vGain.gain.value = baseGain;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = lfoHz;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = depth;
      lfo.connect(lfoDepth);
      lfoDepth.connect(vGain.gain);
      osc.connect(vGain);
      vGain.connect(padFilter);
      return [osc, lfo] as const;
    };

    const [d3, d3Lfo] = makePadVoice(146.83, 0.28, 0.023, 0.14); // D3 warm root
    const [a3, a3Lfo] = makePadVoice(220.0, 0.19, 0.031, 0.11); // A3 calm fifth
    const [e4, e4Lfo] = makePadVoice(329.63, 0.07, 0.019, 0.055); // E4 soft winter frost air

    const now = ctx.currentTime;
    const sources: AudioScheduledSourceNode[] = [
      noise,
      filterLfo,
      d3,
      d3Lfo,
      a3,
      a3Lfo,
      e4,
      e4Lfo,
    ];
    for (const s of sources) s.start(now);
    this.ambientSources = sources;
  }

  private syncAmbientLevel(rampSec = 2.8) {
    if (!this.ctx || !this.ambientGain) return;
    const target =
      this.prefs.enabled && !this.isHidden
        ? this.activeInStudio
          ? this.prefs.ambientVolume
          : this.prefs.ambientVolume * 0.4
        : 0;
    const now = this.ctx.currentTime;
    const gain = this.ambientGain.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(target, now + Math.max(0.2, rampSec));
  }

  private syncSfxLevel() {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.cancelScheduledValues(now);
    this.sfxGain.gain.setTargetAtTime(
      this.prefs.enabled ? this.prefs.interactionVolume : 0,
      now,
      0.08
    );
  }

  private stopPreviousVoice(channel: string) {
    const prevStop = this.activeSfxStops.get(channel);
    if (prevStop) {
      try {
        prevStop();
      } catch {
        // Ignore already-stopped nodes
      }
      this.activeSfxStops.delete(channel);
    }
  }

  private routeSoftVoice(node: AudioNode, ctx: AudioContext, pan: number, reverbAmount = 0.65) {
    if (!this.sfxGain) return;
    const target = this.sfxGain;
    const revSend = this.sfxReverbSend;

    const connectDry = (src: AudioNode) => {
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-0.45, Math.min(0.45, pan));
        src.connect(panner);
        panner.connect(target);
      } else {
        src.connect(target);
      }
    };

    connectDry(node);

    if (revSend && reverbAmount > 0.01) {
      const wet = ctx.createGain();
      wet.gain.value = reverbAmount;
      node.connect(wet);
      wet.connect(revSend);
    }
  }

  private gestureUnlockBound = false;

  private removeGestureUnlock = () => {
    if (!this.gestureUnlockBound || typeof window === 'undefined') return;
    this.gestureUnlockBound = false;
    window.removeEventListener('pointerdown', this.handleFirstGesture, true);
    window.removeEventListener('touchstart', this.handleFirstGesture, true);
    window.removeEventListener('keydown', this.handleFirstGesture, true);
  };

  private handleFirstGesture = () => {
    this.unlockIfEnabled();
    if (this.ctx && this.ctx.state === 'running') {
      this.removeGestureUnlock();
    }
  };

  /**
   * Starts default-on studio audio immediately if permitted by the browser,
   * and arms a one-time passive first-gesture unlock for strict mobile browsers.
   */
  attemptAutoStart() {
    if (!this.prefs.enabled || typeof window === 'undefined') return;
    this.unlockIfEnabled();
    if (this.ctx && this.ctx.state === 'running') {
      this.removeGestureUnlock();
      return;
    }
    if (!this.gestureUnlockBound) {
      this.gestureUnlockBound = true;
      window.addEventListener('pointerdown', this.handleFirstGesture, {
        capture: true,
        passive: true,
      });
      window.addEventListener('touchstart', this.handleFirstGesture, {
        capture: true,
        passive: true,
      });
      window.addEventListener('keydown', this.handleFirstGesture, {
        capture: true,
        passive: true,
      });
    }
  }

  unlockIfEnabled() {
    if (!this.prefs.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.startAmbientBed();
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (this.ctx?.state === 'running') this.removeGestureUnlock();
        })
        .catch(() => {});
    }
    this.syncSfxLevel();
    this.syncAmbientLevel(3.6);
  }

  setEnabled(enabled: boolean) {
    this.prefs = { ...this.prefs, enabled };
    saveSoundPrefs(this.prefs);
    this.emit();

    if (enabled) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      this.startAmbientBed();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      this.syncSfxLevel();
      this.syncAmbientLevel(3.4);
      // One barely-there welcoming winter sigh
      this.playSelect(0, true);
    } else {
      this.gate.reset();
      for (const [, stop] of this.activeSfxStops) {
        try {
          stop();
        } catch {
          // Ignore
        }
      }
      this.activeSfxStops.clear();
      this.syncSfxLevel();
      this.syncAmbientLevel(0.8);
    }
  }

  setAmbientVolume(volume: number) {
    const next = clampVolume(volume, AMBIENT_VOLUME_MAX);
    this.prefs = { ...this.prefs, ambientVolume: next };
    saveSoundPrefs(this.prefs);
    this.syncAmbientLevel(0.35);
    this.emit();
  }

  setInteractionVolume(volume: number) {
    const next = clampVolume(volume, INTERACTION_VOLUME_MAX);
    this.prefs = { ...this.prefs, interactionVolume: next };
    saveSoundPrefs(this.prefs);
    this.syncSfxLevel();
    this.emit();
  }

  setStudioActive(active: boolean) {
    this.activeInStudio = active;
    this.syncAmbientLevel(1.8);
  }

  private getReadyContext(): { ctx: AudioContext } | null {
    if (!this.prefs.enabled || this.isHidden || this.prefs.interactionVolume <= 0.0005) {
      return null;
    }
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') {
      return null;
    }
    return { ctx: this.ctx };
  }

  /** Barely-audible feathery warm tone when gently hovering a pedestal. */
  playHover(productId: string | null, pan = 0) {
    const nowMs = performance.now();
    if (!this.gate.canPlayHover(productId, nowMs)) return;
    const ready = this.getReadyContext();
    if (!ready) return;

    const { ctx } = ready;
    this.stopPreviousVoice('hover');

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 392.0; // calm muted G4 — zero sharp chirp

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.14, now + 0.095);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

    osc.connect(filter);
    filter.connect(env);
    this.routeSoftVoice(env, ctx, pan, 0.85);

    osc.start(now);
    osc.stop(now + 0.68);
    this.activeSfxStops.set('hover', () => {
      env.gain.cancelScheduledValues(ctx.currentTime);
      env.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      osc.stop(ctx.currentTime + 0.24);
    });
  }

  /** Whisper-soft winter breath chord (D4 + distant A4) on product selection. */
  playSelect(pan = 0, force = false) {
    const nowMs = performance.now();
    if (!force && !this.gate.canPlay('select', nowMs)) return;
    const ready = this.getReadyContext();
    if (!ready) return;

    const { ctx } = ready;
    this.stopPreviousVoice('select');

    const now = ctx.currentTime;
    const masterEnv = ctx.createGain();
    masterEnv.gain.setValueAtTime(0.0001, now);
    masterEnv.gain.linearRampToValueAtTime(0.24, now + 0.11);
    masterEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(840, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 1.4);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 293.66; // warm D4

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 440.0; // soft A4 harmonic

    const osc2Trim = ctx.createGain();
    osc2Trim.gain.setValueAtTime(0.0001, now);
    osc2Trim.gain.linearRampToValueAtTime(0.32, now + 0.22);
    osc2Trim.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);

    osc1.connect(filter);
    osc2.connect(osc2Trim);
    osc2Trim.connect(filter);
    filter.connect(masterEnv);
    this.routeSoftVoice(masterEnv, ctx, pan, 0.95);

    osc1.start(now);
    osc2.start(now + 0.08);
    osc1.stop(now + 1.65);
    osc2.stop(now + 1.65);

    this.activeSfxStops.set('select', () => {
      masterEnv.gain.cancelScheduledValues(ctx.currentTime);
      masterEnv.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      osc1.stop(ctx.currentTime + 0.3);
      osc2.stop(ctx.currentTime + 0.3);
    });
  }

  /** Silky, almost-silent snowy breeze swell synchronized with smooth camera glide. */
  playCameraTransition(toOverview: boolean, pan = 0) {
    const nowMs = performance.now();
    if (!this.gate.canPlay('camera_transition', nowMs)) return;
    const ready = this.getReadyContext();
    if (!ready || !this.noiseBuffer) return;

    const { ctx } = ready;
    this.stopPreviousVoice('camera');

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.55;
    if (toOverview) {
      filter.frequency.setValueAtTime(300, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 1.35);
    } else {
      filter.frequency.setValueAtTime(150, now);
      filter.frequency.exponentialRampToValueAtTime(330, now + 0.52);
      filter.frequency.exponentialRampToValueAtTime(160, now + 1.45);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.38);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);

    src.connect(filter);
    filter.connect(env);
    this.routeSoftVoice(env, ctx, pan * 0.4, 0.65);

    src.start(now, Math.random() * 2.2, 1.6);
    this.activeSfxStops.set('camera', () => {
      env.gain.cancelScheduledValues(ctx.currentTime);
      env.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
      src.stop(ctx.currentTime + 0.32);
    });
  }

  /** Ultra-smooth pillowy breath cue when slowly rotating a mirror — zero mechanical tick. */
  playRotateTick(angleRad: number) {
    const nowMs = performance.now();
    if (!this.gate.canPlayRotate(angleRad, nowMs)) return;
    const ready = this.getReadyContext();
    if (!ready) return;

    const { ctx } = ready;
    this.stopPreviousVoice('rotate');

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 329.63; // calm muted E4

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 560;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.09, now + 0.075);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(filter);
    filter.connect(env);
    this.routeSoftVoice(env, ctx, 0, 0.85);

    osc.start(now);
    osc.stop(now + 0.48);

    this.activeSfxStops.set('rotate', () => {
      env.gain.cancelScheduledValues(ctx.currentTime);
      env.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
      osc.stop(ctx.currentTime + 0.22);
    });
  }

  resetRotateBaseline(angleRad: number | null = null) {
    this.gate.resetRotateBaseline(angleRad);
  }

  /** Soft warm muted sine swell for selecting 8x8, 12x12, or 16x16 sizes. */
  playSizeSelect(sizeIndex: number) {
    const nowMs = performance.now();
    if (!this.gate.canPlay('size_select', nowMs)) return;
    const ready = this.getReadyContext();
    if (!ready) return;

    const freqs = [261.63, 293.66, 329.63]; // warm quiet C4, D4, E4
    const freq = freqs[Math.max(0, Math.min(freqs.length - 1, sizeIndex))];

    const { ctx } = ready;
    this.stopPreviousVoice('size');

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.16, now + 0.065);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    osc.connect(filter);
    filter.connect(env);
    this.routeSoftVoice(env, ctx, 0, 0.8);

    osc.start(now);
    osc.stop(now + 0.72);

    this.activeSfxStops.set('size', () => {
      env.gain.cancelScheduledValues(ctx.currentTime);
      env.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
      osc.stop(ctx.currentTime + 0.22);
    });
  }

  /** Gentle muffled snowfall brush synced with wiping condensation on the glass intro. */
  playFrostWipe(speedNorm = 0.5) {
    const nowMs = performance.now();
    if (!this.gate.canPlay('frost_wipe', nowMs)) return;
    const ready = this.getReadyContext();
    if (!ready || !this.noiseBuffer) return;

    const { ctx } = ready;
    this.stopPreviousVoice('frost');

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420 + speedNorm * 180, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.52);
    filter.Q.value = 0.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.14 + speedNorm * 0.06, now + 0.16);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

    src.connect(filter);
    filter.connect(env);
    this.routeSoftVoice(env, ctx, 0, 0.55);
    src.start(now, Math.random() * 2.5, 0.65);

    this.activeSfxStops.set('frost', () => {
      env.gain.cancelScheduledValues(ctx.currentTime);
      env.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      src.stop(ctx.currentTime + 0.24);
    });
  }

  /** Almost-silent warm air hush when hiding or showing the floating dock. */
  playDockToggle(opening: boolean) {
    const nowMs = performance.now();
    if (!this.gate.canPlay('dock_toggle', nowMs)) return;
    const ready = this.getReadyContext();
    if (!ready || !this.noiseBuffer) return;

    const { ctx } = ready;
    this.stopPreviousVoice('dock');

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.5;
    filter.frequency.setValueAtTime(opening ? 220 : 310, now);
    filter.frequency.exponentialRampToValueAtTime(opening ? 340 : 180, now + 0.32);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.12, now + 0.09);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    src.connect(filter);
    filter.connect(env);
    this.routeSoftVoice(env, ctx, 0, 0.5);
    src.start(now, Math.random() * 2.2, 0.44);

    this.activeSfxStops.set('dock', () => {
      env.gain.cancelScheduledValues(ctx.currentTime);
      env.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
      src.stop(ctx.currentTime + 0.2);
    });
  }

  dispose() {
    for (const src of this.ambientSources) {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    }
    this.ambientSources = [];
    this.activeSfxStops.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.limiter = null;
    this.ambientGain = null;
    this.sfxGain = null;
    this.sfxReverbSend = null;
    this.initialized = false;
  }
}

export const studioAudio = new StudioAudioEngine();
