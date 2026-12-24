export type StudioSoundEvent =
  | 'hover'
  | 'select'
  | 'camera_transition'
  | 'rotate'
  | 'frost_wipe'
  | 'size_select'
  | 'dock_toggle';

export interface StudioSoundPrefs {
  /** Whether studio sound is enabled (defaults ON at barely-there whisper levels). */
  enabled: boolean;
  /** Background winter stillness ambience (0.0 – 0.06, default 0.022 ≈ 2%). */
  ambientVolume: number;
  /** Ultra-soft interaction cues (0.0 – 0.08, default 0.032 ≈ 3%). */
  interactionVolume: number;
}

export const AMBIENT_VOLUME_MAX = 0.06;
export const INTERACTION_VOLUME_MAX = 0.08;
export const DEFAULT_AMBIENT_VOLUME = 0.022;
export const DEFAULT_INTERACTION_VOLUME = 0.032;

/** Generous cooldowns prevent busy or overlapping sounds so the studio stays serene. */
export const SOUND_COOLDOWNS_MS: Record<StudioSoundEvent, number> = {
  hover: 560,
  select: 480,
  camera_transition: 820,
  rotate: 420,
  frost_wipe: 520,
  size_select: 280,
  dock_toggle: 380,
};

/** Minimum mirror rotation delta (radians, ~26°) before emitting a silky breath cue. */
export const ROTATE_SOUND_MIN_DELTA_RAD = 0.45;

const SOUND_STORAGE_KEY = 'ak_kalakar_studio_sound_prefs_v2';
const LEGACY_SOUND_STORAGE_KEY = 'ak_kalakar_studio_sound_prefs_v1';

export function clampVolume(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, value));
}

export function getDefaultSoundPrefs(): StudioSoundPrefs {
  return {
    enabled: true,
    ambientVolume: DEFAULT_AMBIENT_VOLUME,
    interactionVolume: DEFAULT_INTERACTION_VOLUME,
  };
}

export function sanitizeSoundPrefs(raw: unknown): StudioSoundPrefs {
  const defaults = getDefaultSoundPrefs();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  return {
    enabled: obj.enabled === true,
    ambientVolume:
      typeof obj.ambientVolume === 'number'
        ? clampVolume(obj.ambientVolume, AMBIENT_VOLUME_MAX)
        : defaults.ambientVolume,
    interactionVolume:
      typeof obj.interactionVolume === 'number'
        ? clampVolume(obj.interactionVolume, INTERACTION_VOLUME_MAX)
        : defaults.interactionVolume,
  };
}

export function loadSoundPrefs(): StudioSoundPrefs {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return getDefaultSoundPrefs();
    }
    const raw = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw) {
      return sanitizeSoundPrefs(JSON.parse(raw));
    }
    // Respect explicit mute choice from older v1 prefs while migrating everyone to calmer volumes
    const legacyRaw = window.localStorage.getItem(LEGACY_SOUND_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Record<string, unknown>;
      return {
        ...getDefaultSoundPrefs(),
        enabled: legacy?.enabled !== false,
      };
    }
    return getDefaultSoundPrefs();
  } catch {
    return getDefaultSoundPrefs();
  }
}

export function saveSoundPrefs(prefs: StudioSoundPrefs): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      SOUND_STORAGE_KEY,
      JSON.stringify(sanitizeSoundPrefs(prefs))
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Pure cooldown & deduplication gate preventing overlapping or repetitive triggers.
 */
export class SoundCooldownGate {
  private lastPlayedAt = new Map<StudioSoundEvent, number>();
  private lastHoverKey: string | null = null;
  private lastRotateAngleRad: number | null = null;

  canPlay(event: StudioSoundEvent, nowMs: number): boolean {
    const minInterval = SOUND_COOLDOWNS_MS[event];
    const prev = this.lastPlayedAt.get(event);
    if (prev !== undefined && nowMs - prev < minInterval) {
      return false;
    }
    this.lastPlayedAt.set(event, nowMs);
    return true;
  }

  canPlayHover(targetId: string | null, nowMs: number): boolean {
    if (!targetId) {
      this.lastHoverKey = null;
      return false;
    }
    if (targetId === this.lastHoverKey) {
      return false;
    }
    if (!this.canPlay('hover', nowMs)) {
      return false;
    }
    this.lastHoverKey = targetId;
    return true;
  }

  canPlayRotate(angleRad: number, nowMs: number): boolean {
    if (this.lastRotateAngleRad === null) {
      this.lastRotateAngleRad = angleRad;
      return false;
    }
    const delta = Math.abs(angleRad - this.lastRotateAngleRad);
    if (delta < ROTATE_SOUND_MIN_DELTA_RAD) {
      return false;
    }
    if (!this.canPlay('rotate', nowMs)) {
      return false;
    }
    this.lastRotateAngleRad = angleRad;
    return true;
  }

  resetRotateBaseline(angleRad: number | null = null): void {
    this.lastRotateAngleRad = angleRad;
  }

  reset(): void {
    this.lastPlayedAt.clear();
    this.lastHoverKey = null;
    this.lastRotateAngleRad = null;
  }
}

/**
 * Formats a linear volume fraction (0..1) into a discreet percentage label.
 */
export function formatVolumePercent(volume: number): string {
  return `${Math.round(Math.max(0, Math.min(1, volume)) * 100)}%`;
}

/**
 * Computes subtle stereo panning (-0.40 to +0.40) from a horizontal product index.
 */
export function computeProductPan(index: number, total: number): number {
  if (!Number.isFinite(index) || !Number.isFinite(total) || total <= 1) return 0;
  const normalized = (index / (total - 1)) * 2 - 1;
  return Math.max(-0.4, Math.min(0.4, normalized * 0.35));
}
