import React, { useEffect, useRef } from 'react';

interface AmbientDrop {
  xFrac: number; // normalized within viewport [0..1]
  side: 'left' | 'right';
  y: number;
  radius: number;
  baseRadius: number;
  opacity: number;
  speed: number; // slow downward glide px/s
  phase: number;
  wobbleAmp: number;
  breatheAmp: number;
  moving: boolean;
  waitTimer: number;
  trailLength: number;
}

function seededRng(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function drawMacroDewDrop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  opacity: number,
  stretchY: number,
  trailLen: number
) {
  if (r <= 0.4 || opacity <= 0.01) return;

  ctx.save();

  // Delicate wet condensation trail left behind slowly moving drops
  if (trailLen > 2) {
    const trailGrad = ctx.createLinearGradient(x, y - trailLen, x, y - r * 0.4);
    trailGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    trailGrad.addColorStop(0.6, `rgba(225, 234, 242, ${0.12 * opacity})`);
    trailGrad.addColorStop(1, `rgba(248, 252, 255, ${0.26 * opacity})`);
    ctx.strokeStyle = trailGrad;
    ctx.lineWidth = Math.max(0.8, r * 0.34);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - trailLen);
    ctx.lineTo(x, y - r * 0.45);
    ctx.stroke();

    // Subtle dark inner streak edge for authentic wet-glass depth
    const edgeGrad = ctx.createLinearGradient(x, y - trailLen * 0.85, x, y - r * 0.5);
    edgeGrad.addColorStop(0, 'rgba(110, 124, 140, 0)');
    edgeGrad.addColorStop(1, `rgba(92, 108, 126, ${0.11 * opacity})`);
    ctx.strokeStyle = edgeGrad;
    ctx.lineWidth = Math.max(0.5, r * 0.14);
    ctx.beginPath();
    ctx.moveTo(x + r * 0.16, y - trailLen * 0.85);
    ctx.lineTo(x + r * 0.14, y - r * 0.5);
    ctx.stroke();
  }

  // Offset lower-right soft contact shadow on the frosted mirror
  ctx.fillStyle = `rgba(48, 62, 78, ${0.34 * opacity})`;
  ctx.beginPath();
  ctx.ellipse(x + r * 0.18, y + r * 0.36, r * 0.96, r * (stretchY * 0.98), 0, 0, Math.PI * 2);
  ctx.fill();

  // Natural teardrop contour (slightly narrower crown, plumper lower belly)
  const topY = y - r * (stretchY + 0.08);
  const botY = y + r * (stretchY * 0.96);
  const widthR = r * 0.98;
  ctx.beginPath();
  ctx.moveTo(x, topY);
  ctx.bezierCurveTo(x + widthR * 0.72, topY + r * 0.25, x + widthR * 1.12, y + r * 0.05, x + widthR * 0.94, y + r * 0.52);
  ctx.bezierCurveTo(x + widthR * 0.74, botY + r * 0.12, x - widthR * 0.74, botY + r * 0.12, x - widthR * 0.94, y + r * 0.52);
  ctx.bezierCurveTo(x - widthR * 1.12, y + r * 0.05, x - widthR * 0.72, topY + r * 0.25, x, topY);
  ctx.closePath();

  // Internal liquid refraction gradient (cool top shade -> bright lens belly)
  const bodyGrad = ctx.createLinearGradient(x - r * 0.2, topY, x + r * 0.25, botY);
  bodyGrad.addColorStop(0, `rgba(92, 108, 126, ${0.42 * opacity})`);
  bodyGrad.addColorStop(0.32, `rgba(212, 224, 236, ${0.24 * opacity})`);
  bodyGrad.addColorStop(0.72, `rgba(246, 250, 255, ${0.44 * opacity})`);
  bodyGrad.addColorStop(1, `rgba(255, 255, 255, ${0.74 * opacity})`);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Crisp subtle meniscus edge ring
  ctx.strokeStyle = `rgba(54, 68, 84, ${0.44 * opacity})`;
  ctx.lineWidth = Math.max(0.65, r * 0.12);
  ctx.stroke();

  // Bright lower internal caustic glow
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.88 * opacity})`;
  ctx.lineWidth = Math.max(0.68, r * 0.21);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y + r * 0.14 * stretchY, r * 0.68, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();

  // Primary upper-left soft window reflection highlight
  ctx.fillStyle = `rgba(255, 255, 255, ${0.92 * opacity})`;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.3, y - r * 0.3, Math.max(0.55, r * 0.27), Math.max(0.42, r * 0.18), -0.58, 0, Math.PI * 2);
  ctx.fill();

  // Secondary pinpoint catchlight near lower-right rim
  ctx.fillStyle = `rgba(255, 255, 255, ${0.72 * opacity})`;
  ctx.beginPath();
  ctx.arc(x + r * 0.28, y + r * 0.36, Math.max(0.35, r * 0.11), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Subtle animated condensation droplets drifting slowly along the outer left/right
 * margins of the frosted mirror background without distracting from central copy.
 */
export const AmbientDewCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const rng = seededRng(8421);
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const makeDrops = (): AmbientDrop[] => {
      const isMobile = width < 640;
      const edgeBand = isMobile ? 0.052 : 0.145;
      const total = isMobile ? 12 : 24;
      const items: AmbientDrop[] = [];

      for (let i = 0; i < total; i++) {
        const side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
        const localFrac = (isMobile ? 0.014 : 0.04) + rng() * edgeBand;
        const xFrac = side === 'left' ? localFrac : 1 - localFrac;
        const moving = rng() < 0.54;
        const baseR = moving
          ? isMobile
            ? 3.4 + rng() * 3.4
            : 4.4 + rng() * 5.0
          : isMobile
            ? 2.0 + rng() * 2.5
            : 2.5 + rng() * 3.5;

        items.push({
          xFrac,
          side,
          y: rng() * height,
          radius: baseR,
          baseRadius: baseR,
          opacity: moving ? 0.72 + rng() * 0.22 : 0.54 + rng() * 0.28,
          speed: moving ? 9.5 + rng() * 16.5 : 0,
          phase: rng() * Math.PI * 2,
          wobbleAmp: 1.0 + rng() * 2.2,
          breatheAmp: moving ? 0.05 : 0.09 + rng() * 0.07,
          moving,
          waitTimer: moving && rng() < 0.28 ? 0.4 + rng() * 1.6 : 0,
          trailLength: moving ? 18 + rng() * 38 : 0,
        });
      }
      return items;
    };

    let drops = makeDrops();
    let rafId = 0;
    let prevNow = performance.now();
    let elapsed = 0;

    const renderStatic = () => {
      ctx.clearRect(0, 0, width, height);
      for (const drop of drops) {
        const x = drop.xFrac * width;
        drawMacroDewDrop(
          ctx,
          x,
          drop.y,
          drop.radius,
          drop.opacity,
          drop.moving ? 1.16 : 1.04,
          drop.moving ? drop.trailLength * 0.55 : 0
        );
      }
    };

    if (prefersReduced) {
      renderStatic();
      const onResizeReduced = () => {
        resize();
        drops = makeDrops();
        renderStatic();
      };
      window.addEventListener('resize', onResizeReduced);
      return () => window.removeEventListener('resize', onResizeReduced);
    }

    const onResize = () => {
      resize();
      drops = makeDrops();
    };
    window.addEventListener('resize', onResize);

    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - prevNow) / 1000));
      prevNow = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      for (const drop of drops) {
        // Gentle condensation pulse so even stationary beads feel alive
        const pulse = 1 + Math.sin(elapsed * 0.85 + drop.phase) * drop.breatheAmp;
        drop.radius = drop.baseRadius * pulse;

        let activeVelocity = 0;
        if (drop.moving) {
          if (drop.waitTimer > 0) {
            drop.waitTimer -= dt;
          } else {
            // Subtle organic stick-slip pace modulation
            const slip = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(elapsed * 0.72 + drop.phase) * 0.5 + 0.5), 1.4);
            activeVelocity = drop.speed * slip;
            drop.y += activeVelocity * dt;

            // Occasional brief surface-tension pause as droplets gather mass
            if (Math.sin(elapsed * 1.15 + drop.phase * 1.7) > 0.996) {
              drop.waitTimer = 0.7 + (drop.phase % 1.4);
            }

            if (drop.y - drop.trailLength > height + 24) {
              drop.y = -18;
              const isMobile = width < 640;
              const edgeBand = isMobile ? 0.052 : 0.145;
              const localFrac = (isMobile ? 0.014 : 0.04) + ((elapsed * 0.13 + drop.phase) % 1) * edgeBand;
              drop.xFrac = drop.side === 'left' ? localFrac : 1 - localFrac;
            }
          }
        }

        const driftX = drop.moving
          ? Math.sin(elapsed * 0.9 + drop.phase) * drop.wobbleAmp
          : 0;
        const x = drop.xFrac * width + driftX;
        const stretchY = drop.moving ? 1.12 + Math.min(0.26, activeVelocity * 0.012) : 1.03;
        const activeTrail = drop.moving ? drop.trailLength * (0.45 + 0.55 * Math.min(1, activeVelocity / 12)) : 0;

        drawMacroDewDrop(ctx, x, drop.y, drop.radius, drop.opacity, stretchY, activeTrail);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="ambient-dew-canvas"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
};
