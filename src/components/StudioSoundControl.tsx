import React, { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import {
  AMBIENT_VOLUME_MAX,
  formatVolumePercent,
  INTERACTION_VOLUME_MAX,
  type StudioSoundPrefs,
} from '../studio3d/soundPolicy';
import { studioAudio } from '../studio3d/studioAudio';

/**
 * Discreet sound on/off control with a compact expandable volume popover
 * matching the studio's minimal frosted aesthetic (zero backdrop-blur over WebGL).
 */
interface StudioSoundControlProps {
  shiftRightOnMobile?: boolean;
}

export const StudioSoundControl: React.FC<StudioSoundControlProps> = ({
  shiftRightOnMobile = false,
}) => {
  const [prefs, setPrefs] = useState<StudioSoundPrefs>(() => studioAudio.getPrefs());
  const [popoverOpen, setPopoverOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => studioAudio.subscribe(setPrefs), []);

  // Close tiny volume popover when clicking outside or pressing Escape
  useEffect(() => {
    if (!popoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [popoverOpen]);

  const handleToggle = () => {
    const next = !prefs.enabled;
    studioAudio.setEnabled(next);
    if (!next) {
      setPopoverOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="pointer-events-auto relative shrink-0">
      <div className="inline-flex items-center h-9 rounded-full bg-white/92 border border-[#121417]/12 overflow-hidden">
        <button
          type="button"
          onClick={handleToggle}
          aria-pressed={prefs.enabled}
          aria-label={prefs.enabled ? 'Mute studio sound' : 'Enable studio sound'}
          title={prefs.enabled ? 'Sound On' : 'Sound Off'}
          data-testid="studio-sound-toggle"
          className={`h-full inline-flex items-center gap-1.5 px-3 text-[10.5px] uppercase tracking-[0.14em] transition-colors cursor-pointer whitespace-nowrap ${
            prefs.enabled
              ? 'text-[#121417] hover:bg-[#F1F4F7]'
              : 'text-[#5C646D] hover:text-[#121417] hover:bg-[#F1F4F7]'
          }`}
        >
          {prefs.enabled ? (
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span className="hidden md:inline">{prefs.enabled ? 'Sound On' : 'Sound'}</span>
        </button>

        {prefs.enabled && (
          <button
            type="button"
            onClick={() => setPopoverOpen((prev) => !prev)}
            aria-expanded={popoverOpen}
            aria-label="Adjust studio sound levels"
            data-testid="studio-sound-mixer-toggle"
            className="h-full w-8 inline-flex items-center justify-center border-l border-[#121417]/10 text-[#5C646D] hover:text-[#121417] hover:bg-[#F1F4F7] transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>

      {popoverOpen && prefs.enabled && (
        <div
          role="dialog"
          aria-label="Studio sound volume"
          data-testid="studio-sound-popover"
          className={`absolute ${
            shiftRightOnMobile ? 'right-[-44px] mt-10' : 'right-0 mt-2'
          } sm:right-0 sm:mt-2 w-56 rounded-2xl bg-white border border-[#121417]/12 shadow-[0_14px_38px_-14px_rgba(18,20,23,0.18)] p-4 space-y-3.5 z-40`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[#434950]">
              <label htmlFor="studio-ambient-vol">Ambience</label>
              <span className="font-mono tabular-nums">
                {formatVolumePercent(prefs.ambientVolume)}
              </span>
            </div>
            <input
              id="studio-ambient-vol"
              type="range"
              min={0}
              max={AMBIENT_VOLUME_MAX}
              step={0.002}
              value={prefs.ambientVolume}
              onChange={(e) => studioAudio.setAmbientVolume(Number(e.target.value))}
              data-testid="studio-ambient-slider"
              className="w-full accent-[#121417] cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-[#434950]">
              <label htmlFor="studio-sfx-vol">Interactions</label>
              <span className="font-mono tabular-nums">
                {formatVolumePercent(prefs.interactionVolume)}
              </span>
            </div>
            <input
              id="studio-sfx-vol"
              type="range"
              min={0}
              max={INTERACTION_VOLUME_MAX}
              step={0.002}
              value={prefs.interactionVolume}
              onChange={(e) => studioAudio.setInteractionVolume(Number(e.target.value))}
              data-testid="studio-sfx-slider"
              className="w-full accent-[#121417] cursor-pointer"
            />
          </div>

          <p className="text-[10px] font-light text-[#6B737C] leading-snug pt-0.5 border-t border-[#121417]/8">
            Whisper-quiet winter calm · pauses when hidden
          </p>
        </div>
      )}
    </div>
  );
};
