import React from 'react';
import frostedWideBg from '../assets/images/frosted_mirror_bg_wide_1797655994941.webp';
import frostedMobileBg from '../assets/images/frosted_mirror_bg_mobile_1797655994988.webp';
import { AmbientDewCanvas } from './AmbientDewCanvas';

/**
 * Full-viewport ambient frosted silvered mirror backdrop with real
 * condensation water droplets along the edges and subtle slowly animated
 * margin dew drops. Purely decorative and excluded from print output.
 */
interface FrostedGlassBackdropProps {
  animateDew?: boolean;
}

export const FrostedGlassBackdrop: React.FC<FrostedGlassBackdropProps> = ({
  animateDew = true,
}) => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none no-print bg-[#DFE4E8]"
    >
      {/* Responsive picture ensures mobile downloads only mobile WebP and desktop only desktop WebP */}
      <picture className="block w-full h-full">
        <source media="(min-width: 768px)" srcSet={frostedWideBg} type="image/webp" />
        <img
          src={frostedMobileBg}
          alt=""
          loading="eager"
          decoding="async"
          fetchPriority="high"
          className="w-full h-full object-cover object-center scale-[1.01]"
        />
      </picture>

      {/* Gentle central frost diffusion veil: keeps edge water drops crisp & real while protecting text contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 74% 78% at 50% 48%, rgba(247, 249, 251, 0.66) 0%, rgba(232, 237, 242, 0.30) 64%, rgba(196, 204, 212, 0.14) 100%)',
        }}
      />

      {/* Subtle top-down silver mirror reflection gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(135deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0) 42%, rgba(18, 22, 28, 0.06) 100%)',
        }}
      />

      {/* Slowly animated realistic dew drops gliding gently along the outer glass margins (paused behind full-screen 3D studio) */}
      {animateDew && <AmbientDewCanvas />}
    </div>
  );
};
