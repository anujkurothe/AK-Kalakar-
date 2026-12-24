import React, { useEffect, useRef, useState } from 'react';
import {
  computeIntroFogOpacity,
  computeNaturalTrailRadius,
  computeOrganicStampLobes,
  createCondensationEdgeDrops,
  CRITICAL_DRIP_RADIUS,
  INTRO_FADE_DURATION_SEC,
  MAX_DROP_RADIUS,
  mergeNearbyDrops,
  stepWaterDrops,
  type WaterDrop,
} from '../utils/fogIntroMath';
import { studioAudio } from '../studio3d/studioAudio';

interface FogHelloIntroProps {
  onComplete: () => void;
}

// Continuous 5s evaporation curve (slowly clears first 4s, faster in final 1s)
const MAX_ACTIVE_DROPS = 42;

function detectLowEndOrTablet(): boolean {
  if (typeof window === 'undefined') return false;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const isIPad =
    /iPad/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isTouch = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  return (
    isIPad ||
    (isTouch && window.innerWidth <= 1366) ||
    window.innerWidth < 768 ||
    cores <= 4 ||
    (typeof mem === 'number' && mem <= 4)
  );
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function createSeededRandom(seedInit: number): () => number {
  let seed = seedInit >>> 0;
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export const FogHelloIntro: React.FC<FogHelloIntroProps> = ({ onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const blurLayerRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const forceFadeAtRef = useRef<number | null>(null);
  const [exiting, setExiting] = useState(false);
  const [hasWiped, setHasWiped] = useState(false);
  const hasWipedRef = useRef(false);

  const finishIntro = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  const handleSkip = () => {
    if (forceFadeAtRef.current !== null || completedRef.current) return;
    forceFadeAtRef.current = performance.now();
    studioAudio.unlockIfEnabled();
    studioAudio.playCameraTransition(true, 0);
    setExiting(true);
  };

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const blurLayer = blurLayerRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      finishIntro();
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const timer = window.setTimeout(() => {
        setExiting(true);
        window.setTimeout(finishIntro, 450);
      }, 450);
      return () => window.clearTimeout(timer);
    }

    const isLowEndOrTablet = detectLowEndOrTablet();
    const dpr = Math.min(window.devicePixelRatio || 1, isLowEndOrTablet ? 1.25 : 1.75);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    // Offscreen condensation surface at soft vapor resolution (silky mist + 3-4x faster on phones/iPads)
    const fogScale = isLowEndOrTablet ? 0.5 : 0.68;
    const fogCanvas = document.createElement('canvas');
    fogCanvas.width = Math.max(240, Math.round(width * fogScale));
    fogCanvas.height = Math.max(240, Math.round(height * fogScale));
    const fctx = fogCanvas.getContext('2d');
    const fogSx = fogCanvas.width / width;
    const fogSy = fogCanvas.height / height;

    // Offscreen mask controlling the real CSS backdrop-filter blur layer beneath the fog
    // Updated ONLY on active user wipes (never spammed by background drip ticks) to prevent mobile stutter
    const maskScale = isLowEndOrTablet ? 0.12 : 0.18;
    const blurThrottleMs = isLowEndOrTablet ? 150 : 95;
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = Math.max(80, Math.round(width * maskScale));
    maskCanvas.height = Math.max(64, Math.round(height * maskScale));
    const mctx = maskCanvas.getContext('2d');
    if (mctx) {
      mctx.setTransform(maskCanvas.width / width, 0, 0, maskCanvas.height / height, 0, 0);
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(0, 0, width, height);
    }

    let maskDirty = false;
    let lastMaskSyncMs = 0;
    let maskSeq = 0;

    const syncBlurMask = (force = false) => {
      if (!blurLayer || !maskDirty || !hasWipedRef.current) return;
      const now = performance.now();
      if (!force && now - lastMaskSyncMs < blurThrottleMs) return;
      lastMaskSyncMs = now;
      maskDirty = false;
      const url = maskCanvas.toDataURL('image/png');
      const seq = ++maskSeq;
      const applyMask = () => {
        if (seq !== maskSeq) return;
        blurLayer.style.maskImage = `url(${url})`;
        blurLayer.style.webkitMaskImage = `url(${url})`;
      };
      if (force) {
        applyMask();
      } else {
        const preloader = new Image();
        preloader.onload = applyMask;
        preloader.src = url;
      }
    };

    const rng = createSeededRandom(3027 + Math.floor(Date.now() % 10000));

    // Draw realistic translucent cold-window condensation texture letting the blurred live site show clearly
    const buildCondensationSurface = () => {
      if (!fctx) return;
      fctx.setTransform(fogSx, 0, 0, fogSy, 0, 0);
      fctx.clearRect(0, 0, width, height);

      // Translucent frosted vapor base — clearly reveals the blurred website shapes, headlines & portraits
      const baseMist = fctx.createRadialGradient(
        width * 0.5,
        height * 0.46,
        Math.min(width, height) * 0.08,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.82
      );
      baseMist.addColorStop(0, 'rgba(226, 232, 238, 0.48)');
      baseMist.addColorStop(0.55, 'rgba(210, 218, 226, 0.56)');
      baseMist.addColorStop(1, 'rgba(182, 192, 204, 0.68)');
      fctx.fillStyle = baseMist;
      fctx.fillRect(0, 0, width, height);

      // Low-frequency uneven steam & cold-zone blotches for authentic condensation density variation
      const puffCount = isLowEndOrTablet ? 44 : 62;
      for (let i = 0; i < puffCount; i++) {
        const cx = rng() * width;
        const cy = rng() * height;
        const rad = Math.min(width, height) * (0.09 + rng() * 0.24);
        const isWarmLight = rng() > 0.42;
        const puff = fctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        if (isWarmLight) {
          puff.addColorStop(0, `rgba(246, 249, 252, ${0.09 + rng() * 0.12})`);
          puff.addColorStop(0.6, `rgba(232, 237, 242, ${0.03 + rng() * 0.05})`);
          puff.addColorStop(1, 'rgba(246, 249, 252, 0)');
        } else {
          puff.addColorStop(0, `rgba(148, 160, 174, ${0.06 + rng() * 0.09})`);
          puff.addColorStop(1, 'rgba(148, 160, 174, 0)');
        }
        fctx.fillStyle = puff;
        fctx.beginPath();
        fctx.arc(cx, cy, rad, 0, Math.PI * 2);
        fctx.fill();
      }

      // Soft diagonal cold window reflection sheen across the glass
      const sheen = fctx.createLinearGradient(width * 0.06, 0, width * 0.94, height * 0.96);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
      sheen.addColorStop(0.36, 'rgba(255, 255, 255, 0.07)');
      sheen.addColorStop(0.49, 'rgba(255, 255, 255, 0.18)');
      sheen.addColorStop(0.58, 'rgba(255, 255, 255, 0.06)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      fctx.fillStyle = sheen;
      fctx.fillRect(0, 0, width, height);

      // Soft round micro-condensation vapor stipple (batched into 2 fills — silky round mist, zero square blocks!)
      const grainCount = isLowEndOrTablet
        ? Math.min(950, Math.floor((width * height) / 760))
        : Math.min(1650, Math.floor((width * height) / 560));

      fctx.fillStyle = 'rgba(255, 255, 255, 0.19)';
      fctx.beginPath();
      for (let i = 0; i < grainCount; i++) {
        if (i % 5 === 0 || i % 5 === 1) continue;
        const gx = rng() * width;
        const gy = rng() * height;
        const gr = 0.7 + Math.pow(rng(), 2.2) * 1.6;
        fctx.moveTo(gx + gr, gy);
        fctx.arc(gx, gy, gr, 0, Math.PI * 2);
      }
      fctx.fill();

      fctx.fillStyle = 'rgba(130, 144, 160, 0.11)';
      fctx.beginPath();
      for (let i = 0; i < grainCount; i++) {
        if (i % 5 !== 0 && i % 5 !== 1) continue;
        const gx = rng() * width;
        const gy = rng() * height;
        const gr = 0.8 + Math.pow(rng(), 2.0) * 1.9;
        fctx.moveTo(gx + gr, gy);
        fctx.arc(gx, gy, gr, 0, Math.PI * 2);
      }
      fctx.fill();

      // Thicker condensation along cold top and bottom window edges
      const topEdge = fctx.createLinearGradient(0, 0, 0, height * 0.16);
      topEdge.addColorStop(0, 'rgba(176, 186, 198, 0.30)');
      topEdge.addColorStop(1, 'rgba(176, 186, 198, 0)');
      fctx.fillStyle = topEdge;
      fctx.fillRect(0, 0, width, height * 0.16);

      const bottomEdge = fctx.createLinearGradient(0, height * 0.84, 0, height);
      bottomEdge.addColorStop(0, 'rgba(166, 176, 188, 0)');
      bottomEdge.addColorStop(1, 'rgba(166, 176, 188, 0.36)');
      fctx.fillStyle = bottomEdge;
      fctx.fillRect(0, height * 0.84, width, height * 0.16);
    };

    buildCondensationSurface();

    // Sparse, realistic dew droplets resting across the cold frosted pane
    const baseDropsCount = Math.min(12, Math.max(6, Math.floor((width * height) / 110000)));
    const drops: WaterDrop[] = Array.from({ length: baseDropsCount }, (_, idx) => {
      const heavy = idx < 3 || rng() < 0.28;
      const r = heavy ? 4.8 + rng() * 2.4 : 2.1 + Math.pow(rng(), 1.4) * 2.1;
      return {
        x: width * (0.08 + rng() * 0.84),
        y: height * (0.08 + rng() * 0.72),
        radius: r,
        maxRadius: r,
        opacity: 0.56 + rng() * 0.36,
        vy: 0,
        vx: (rng() - 0.5) * 1.1,
        wobblePhase: rng() * Math.PI * 2,
        dripping: heavy && idx < 4,
        dripDelay: 0.4 + rng() * 1.2,
        age: 0,
      };
    });

    const baseFingerRadius = width < 640 ? 19 : 25;
    let isPointerDown = false;
    let lastPt: { x: number; y: number } | null = null;
    let lastEdgeSpawnPt: { x: number; y: number } | null = null;
    let isExitingLocal = false;

    const markWiped = () => {
      if (!hasWipedRef.current) {
        hasWipedRef.current = true;
        setHasWiped(true);
      }
    };

    // Stamp a razor-sharp organic displaced-frost wipe on both condensation and blur mask
    const wipeOrganicAt = (x: number, y: number, angle: number, speedFactor: number) => {
      if (!fctx) return;
      const radius = baseFingerRadius * (0.94 + (1 - Math.min(1, speedFactor)) * 0.18);
      const lobes = computeOrganicStampLobes(x, y, radius, angle, rng);

      // 1. Crisp pushed-moisture meniscus rim ridge just outside the wiped boundary
      fctx.save();
      fctx.globalCompositeOperation = 'source-atop';
      for (const lobe of lobes) {
        fctx.save();
        fctx.translate(lobe.x, lobe.y);
        fctx.rotate(lobe.rotation);
        const rim = fctx.createRadialGradient(0, 0, lobe.rx * 0.90, 0, 0, lobe.rx * 1.07);
        rim.addColorStop(0, 'rgba(255, 255, 255, 0)');
        rim.addColorStop(0.55, 'rgba(246, 250, 255, 0.11)');
        rim.addColorStop(0.82, 'rgba(130, 146, 162, 0.06)');
        rim.addColorStop(1, 'rgba(255, 255, 255, 0)');
        fctx.fillStyle = rim;
        fctx.beginPath();
        fctx.scale(1, lobe.ry / Math.max(1, lobe.rx));
        fctx.arc(0, 0, lobe.rx * 1.09, 0, Math.PI * 2);
        fctx.fill();
        fctx.restore();
      }
      fctx.restore();

      // 2. Sharp, crisp edge cut through condensation revealing the unblurred website underneath
      fctx.save();
      fctx.globalCompositeOperation = 'destination-out';
      for (const lobe of lobes) {
        fctx.save();
        fctx.translate(lobe.x, lobe.y);
        fctx.rotate(lobe.rotation);
        const cut = fctx.createRadialGradient(0, 0, lobe.rx * 0.86, 0, 0, lobe.rx * 1.01);
        cut.addColorStop(0, 'rgba(0, 0, 0, 1)');
        cut.addColorStop(0.72, 'rgba(0, 0, 0, 0.94)');
        cut.addColorStop(1, 'rgba(0, 0, 0, 0)');
        fctx.fillStyle = cut;
        fctx.beginPath();
        fctx.scale(1, lobe.ry / Math.max(1, lobe.rx));
        fctx.arc(0, 0, lobe.rx * 1.01, 0, Math.PI * 2);
        fctx.fill();
        fctx.restore();
      }
      fctx.restore();

      // 3. Mirror the exact sharp cut into the CSS backdrop-filter blur mask
      if (mctx) {
        mctx.save();
        mctx.globalCompositeOperation = 'destination-out';
        for (const lobe of lobes) {
          mctx.save();
          mctx.translate(lobe.x, lobe.y);
          mctx.rotate(lobe.rotation);
          const mcut = mctx.createRadialGradient(0, 0, lobe.rx * 0.85, 0, 0, lobe.rx * 1.01);
          mcut.addColorStop(0, 'rgba(0, 0, 0, 1)');
          mcut.addColorStop(0.74, 'rgba(0, 0, 0, 0.95)');
          mcut.addColorStop(1, 'rgba(0, 0, 0, 0)');
          mctx.fillStyle = mcut;
          mctx.beginPath();
          mctx.scale(1, lobe.ry / Math.max(1, lobe.rx));
          mctx.arc(0, 0, lobe.rx * 1.01, 0, Math.PI * 2);
          mctx.fill();
          mctx.restore();
        }
        mctx.restore();
        maskDirty = true;
      }
    };

    const stampDripTrail = (drop: WaterDrop, x: number, y: number) => {
      if (!fctx) return;
      const trailR = computeNaturalTrailRadius(drop.radius, drop.age, y, drop.wobblePhase);

      // Fast, natural wet-edge condensation rim + clean clear trail carved straight on fogCanvas
      // (Avoids spamming maskCanvas.toDataURL() during automatic dripping, eliminating Safari/iPad flicker)
      fctx.save();
      fctx.globalCompositeOperation = 'source-atop';
      fctx.fillStyle = 'rgba(246, 250, 255, 0.085)';
      fctx.beginPath();
      fctx.arc(x, y, trailR * 1.18, 0, Math.PI * 2);
      fctx.fill();

      fctx.globalCompositeOperation = 'destination-out';
      fctx.fillStyle = 'rgba(0, 0, 0, 0.86)';
      fctx.beginPath();
      fctx.arc(x, y, trailR, 0, Math.PI * 2);
      fctx.fill();
      fctx.restore();
    };

    const processWipePoint = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      markWiped();

      if (!lastPt) {
        wipeOrganicAt(x, y, rng() * Math.PI, 0);
        if (drops.length < MAX_ACTIVE_DROPS && rng() < 0.65) {
          drops.push(...createCondensationEdgeDrops(x, y, rng() * Math.PI, baseFingerRadius, rng, 1));
        }
        lastPt = { x, y };
        lastEdgeSpawnPt = { x, y };
        syncBlurMask(true);
        return;
      }

      const dx = x - lastPt.x;
      const dy = y - lastPt.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1.2) return;

      const angle = Math.atan2(dy, dx);
      const speedFactor = Math.min(1, dist / 60);
      studioAudio.unlockIfEnabled();
      studioAudio.playFrostWipe(speedFactor);
      const stepPx = Math.max(2.5, baseFingerRadius * 0.15);
      const steps = Math.max(1, Math.ceil(dist / stepPx));

      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const px = lastPt.x + dx * t;
        const py = lastPt.y + dy * t;
        wipeOrganicAt(px, py, angle, speedFactor);

        // Spawn occasional sparse water beads along the cleared edge (never overcrowded)
        if (
          lastEdgeSpawnPt &&
          Math.hypot(px - lastEdgeSpawnPt.x, py - lastEdgeSpawnPt.y) > 48 + rng() * 42
        ) {
          if (drops.length < MAX_ACTIVE_DROPS) {
            drops.push(...createCondensationEdgeDrops(px, py, angle, baseFingerRadius, rng, 1));
          }
          lastEdgeSpawnPt = { x: px, y: py };
        }
      }

      // Sweep nearby drops outward onto the sharp rim where they coalesce, grow larger & run downward
      for (const drop of drops) {
        const ddx = drop.x - x;
        const ddy = drop.y - y;
        const d = Math.hypot(ddx, ddy);
        if (d < baseFingerRadius * 0.84) {
          const pushAngle = d > 0.5 ? Math.atan2(ddy, ddx) : angle + Math.PI / 2;
          const pushDist = baseFingerRadius * 0.99 - d;
          drop.x += Math.cos(pushAngle) * pushDist * 0.88;
          drop.y += Math.sin(pushAngle) * pushDist * 0.88;
          drop.radius = Math.min(MAX_DROP_RADIUS, drop.radius + 0.34);
          drop.maxRadius = Math.max(drop.maxRadius, drop.radius);
          drop.opacity = Math.min(0.96, drop.opacity + 0.06);
          if (drop.maxRadius >= CRITICAL_DRIP_RADIUS) {
            drop.dripping = true;
            drop.dripDelay = Math.min(drop.dripDelay, drop.age + 0.35);
          }
        }
      }

      lastPt = { x, y };
      syncBlurMask(false);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      isPointerDown = true;
      lastPt = null;
      canvas.setPointerCapture?.(e.pointerId);
      processWipePoint(e.clientX, e.clientY);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isPointerDown) return;
      processWipePoint(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      isPointerDown = false;
      lastPt = null;
      syncBlurMask(true);
      try {
        canvas.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    // Macro-photographic water droplet optics: shadow, teardrop contour, refraction, meniscus rim, caustic & dual glints
    const drawRealisticDrop = (drop: WaterDrop, alphaScale: number) => {
      const r = drop.radius;
      if (r <= 0.45) return;
      const op = drop.opacity * alphaScale;
      if (op <= 0.01) return;

      const x = drop.x;
      const y = drop.y;
      const stretchY = drop.dripping && drop.vy > 4 ? Math.min(1.48, 1.12 + drop.vy * 0.0038) : r >= 4 ? 1.1 : 1.04;

      ctx.save();

      // 1. Soft offset cool-slate contact shadow resting underneath the raised 3D liquid bead
      ctx.fillStyle = `rgba(34, 48, 64, ${0.42 * op})`;
      ctx.beginPath();
      ctx.ellipse(x + r * 0.22, y + r * 0.42, r * 0.98, r * (stretchY * 1.01), 0, 0, Math.PI * 2);
      ctx.fill();

      // 2. Natural teardrop silhouette (slightly tapered crown, plump bottom belly)
      const topY = y - r * (stretchY + 0.06);
      const botY = y + r * (stretchY * 0.96);
      const widthR = r * 0.98;
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.bezierCurveTo(x + widthR * 0.72, topY + r * 0.24, x + widthR * 1.12, y + r * 0.04, x + widthR * 0.94, y + r * 0.5);
      ctx.bezierCurveTo(x + widthR * 0.74, botY + r * 0.14, x - widthR * 0.74, botY + r * 0.14, x - widthR * 0.94, y + r * 0.5);
      ctx.bezierCurveTo(x - widthR * 1.12, y + r * 0.04, x - widthR * 0.72, topY + r * 0.24, x, topY);
      ctx.closePath();

      // 3. Pronounced vertical internal refraction gradient for plump 3D dome curvature
      const beadGrad = ctx.createLinearGradient(x - r * 0.24, topY, x + r * 0.26, botY);
      beadGrad.addColorStop(0, `rgba(54, 70, 88, ${0.56 * op})`);
      beadGrad.addColorStop(0.28, `rgba(176, 192, 208, ${0.26 * op})`);
      beadGrad.addColorStop(0.68, `rgba(244, 249, 255, ${0.5 * op})`);
      beadGrad.addColorStop(1, `rgba(255, 255, 255, ${0.88 * op})`);
      ctx.fillStyle = beadGrad;
      ctx.fill();

      // 4. Crisp outer meniscus rim separating the raised bead from both fog & clear glass
      ctx.strokeStyle = `rgba(38, 52, 68, ${0.56 * op})`;
      ctx.lineWidth = Math.max(0.75, r * 0.14);
      ctx.stroke();

      // 5. Concentrated lower caustic glow arc (real liquid lens focus beneath raised dome)
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * op})`;
      ctx.lineWidth = Math.max(0.8, r * 0.24);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y + r * 0.15 * stretchY, r * 0.66, Math.PI * 0.16, Math.PI * 0.84);
      ctx.stroke();

      // 6. Primary upper-left curved window reflection highlight
      ctx.fillStyle = `rgba(255, 255, 255, ${0.96 * op})`;
      ctx.beginPath();
      ctx.ellipse(x - r * 0.3, y - r * 0.3, Math.max(0.65, r * 0.28), Math.max(0.45, r * 0.18), -0.58, 0, Math.PI * 2);
      ctx.fill();

      // 7. Secondary tiny pinpoint specular catchlight
      ctx.fillStyle = `rgba(255, 255, 255, ${0.78 * op})`;
      ctx.beginPath();
      ctx.arc(x + r * 0.28, y + r * 0.34, Math.max(0.4, r * 0.11), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    };

    // Accumulate clamped frame delta so brief WebGL startup stalls on phones/iPads never jump past 5s and skip the fog
    let prevNow: number | null = null;
    let elapsedSec = 0;
    let skipElapsedSec = 0;
    let mergeAccum = 0;
    let rafId = 0;
    // Reusable coordinate buffers (zero per-frame array/object allocation during intro)
    const prevXs: number[] = [];
    const prevYs: number[] = [];

    const renderFrame = (now: number) => {
      if (prevNow === null) {
        prevNow = now;
      }
      const rawDt = Math.max(0, (now - prevNow) / 1000);
      prevNow = now;
      const dt = Math.min(0.05, rawDt);

      let fogOpacity = 1;
      let isFadingOut = false;
      if (forceFadeAtRef.current !== null) {
        isFadingOut = true;
        skipElapsedSec += Math.min(0.06, rawDt);
        const t = Math.min(1, skipElapsedSec / 0.48);
        fogOpacity = 1 - easeOutCubic(t);
        if (t >= 1) {
          finishIntro();
          return;
        }
      } else {
        // Continuous 5-second evaporation clock regardless of whether the user draws or not
        elapsedSec += dt;
        fogOpacity = computeIntroFogOpacity(elapsedSec);
        if (fogOpacity <= 0.56 && !isExitingLocal) {
          isExitingLocal = true;
          setExiting(true);
        }
        isFadingOut = isExitingLocal || fogOpacity <= 0.56;
        if (elapsedSec >= INTRO_FADE_DURATION_SEC || fogOpacity <= 0.002) {
          finishIntro();
          return;
        }
      }

      // Skip heavy drop physics & wet-trail carving while fog is opening so 3D reveal hits 60fps
      if (!isFadingOut) {
        mergeAccum += dt;
        if (mergeAccum >= 0.08) {
          mergeAccum = 0;
          mergeNearbyDrops(drops);
        }

        prevXs.length = drops.length;
        prevYs.length = drops.length;
        for (let i = 0; i < drops.length; i++) {
          prevXs[i] = drops[i].x;
          prevYs[i] = drops[i].y;
        }
        stepWaterDrops(drops, dt, height);

        for (let i = 0; i < drops.length; i++) {
          const drop = drops[i];
          if (drop.dripping && drop.vy > 2.2) {
            const px = prevXs[i];
            const py = prevYs[i];
            const ddx = drop.x - px;
            const ddy = drop.y - py;
            const dist = Math.hypot(ddx, ddy);
            const steps = Math.max(1, Math.ceil(dist / 2.2));
            for (let s = 1; s <= steps; s++) {
              const frac = s / steps;
              stampDripTrail(drop, px + ddx * frac, py + ddy * frac);
            }
          }
        }
      }

      // Draw translucent condensation canvas + macro droplets cleanly (blur fades via GPU CSS transition)
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.globalAlpha = fogOpacity;
      ctx.drawImage(fogCanvas, 0, 0, width, height);

      if (!isFadingOut || fogOpacity > 0.14) {
        for (const drop of drops) {
          drawRealisticDrop(drop, 1);
        }
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      fogCanvas.width = 0;
      fogCanvas.height = 0;
      maskCanvas.width = 0;
      maskCanvas.height = 0;
    };
  }, []);

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lowEndBlur = detectLowEndOrTablet();

  return (
    <div
      role="presentation"
      aria-label="Fogged glass intro — drag to clear condensation"
      className={`fixed inset-0 z-50 select-none overflow-hidden transition-opacity duration-500 ${
        exiting ? (prefersReduced ? 'opacity-0 pointer-events-none' : 'pointer-events-none') : ''
      }`}
    >
      {/* Masked real blur layer: single-pass blur faded via GPU CSS transition (zero per-frame JS thrash) */}
      <div
        ref={blurLayerRef}
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          exiting ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          backdropFilter: lowEndBlur ? 'blur(8px)' : 'blur(11px)',
          WebkitBackdropFilter: lowEndBlur ? 'blur(8px)' : 'blur(11px)',
          maskSize: '100% 100%',
          WebkitMaskSize: '100% 100%',
          maskRepeat: 'no-repeat',
          WebkitMaskRepeat: 'no-repeat',
          willChange: 'opacity',
          transform: 'translateZ(0)',
        }}
      />

      <canvas
        ref={canvasRef}
        data-testid="fog-hello-canvas"
        className="relative z-[1] block w-full h-full touch-none cursor-crosshair"
        style={{ transform: 'translateZ(0)' }}
      />

      {/* Minimal bottom gesture hint matching Studio 3D View style, keeping the screen purely foggy */}
      <div
        className={`pointer-events-none fixed bottom-5 sm:bottom-6 left-1/2 -translate-x-1/2 z-[2] flex flex-col items-center gap-1 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          hasWiped || exiting ? 'opacity-0 translate-y-2' : 'opacity-100 translate-y-0 animate-reveal'
        }`}
      >
        <div className="w-16 h-8 sm:w-[72px] sm:h-9 flex items-center justify-center">
          <svg
            viewBox="0 0 72 30"
            aria-hidden="true"
            className="w-full h-full overflow-visible"
          >
            {/* Subtle guide curve showing wipe motion */}
            <path
              d="M 8 20 Q 24 8, 36 16 T 64 11"
              fill="none"
              stroke="#121417"
              strokeOpacity="0.16"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* Soft cleared-mist highlight trailing the gliding touch dot */}
            <path
              d="M 8 20 Q 24 8, 36 16 T 64 11"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.88"
              strokeWidth="5.5"
              strokeLinecap="round"
              className="fog-wipe-ribbon"
            />
            {/* Delicate ink stroke matching Studio 3D View hint */}
            <path
              d="M 8 20 Q 24 8, 36 16 T 64 11"
              fill="none"
              stroke="#121417"
              strokeOpacity="0.38"
              strokeWidth="1.2"
              strokeLinecap="round"
              className="fog-wipe-ribbon"
            />
            {/* Moving touch indicator matching Studio 3D View's gesture dot */}
            <g className="fog-wipe-ring">
              <circle cx="0" cy="0" r="6" fill="#121417" fillOpacity="0.13" />
              <circle cx="0" cy="0" r="3" fill="#121417" fillOpacity="0.92" />
            </g>
          </svg>
        </div>
        <span className="font-sans text-[10px] sm:text-[11px] font-medium tracking-[0.08em] text-[#121417]/82 whitespace-nowrap drop-shadow-[0_1px_8px_rgba(255,255,255,0.7)]">
          Wipe Glass
        </span>
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          handleSkip();
        }}
        className={`fixed bottom-5 sm:bottom-6 right-5 sm:right-6 z-10 min-h-[44px] px-3 inline-flex items-center font-sans text-[11px] font-medium tracking-[0.22em] uppercase text-[#121417]/68 hover:text-[#121417] border-b border-[#121417]/24 hover:border-[#121417]/75 transition-all duration-200 cursor-pointer ${
          exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        Skip
      </button>
    </div>
  );
};
