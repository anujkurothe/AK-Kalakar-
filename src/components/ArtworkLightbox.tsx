import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Minus, Plus, X } from 'lucide-react';
import { optimizeAssetUrl } from '../utils/assetUrls';

export interface LightboxImage {
  src: string;
  alt: string;
}

interface ArtworkLightboxProps {
  images: LightboxImage[];
  initialIndex?: number;
  isOpen: boolean;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;

export const ArtworkLightbox: React.FC<ArtworkLightboxProps> = ({
  images,
  initialIndex = 0,
  isOpen,
  onClose,
}) => {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragOffsetX, setDragOffsetX] = useState(0);

  const swipeStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
  const lastTapRef = useRef<number>(0);
  const didDragRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setIndex(Math.max(0, Math.min(images.length - 1, initialIndex)));
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setDragOffsetX(0);
    }
  }, [isOpen, initialIndex, images.length]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goTo(index + 1);
      if (e.key === 'ArrowLeft') goTo(index - 1);
      if (e.key === '+' || e.key === '=') adjustZoom(0.5);
      if (e.key === '-') adjustZoom(-0.5);
      if (e.key === '0') resetView();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  if (!isOpen || images.length === 0) return null;

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setDragOffsetX(0);
  };

  const goTo = (nextIdx: number) => {
    const wrapped = (nextIdx + images.length) % images.length;
    setIndex(wrapped);
    resetView();
  };

  const adjustZoom = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev + delta).toFixed(2))));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const toggleDoubleTapZoom = () => {
    if (zoom > 1.1) {
      resetView();
    } else {
      setZoom(2.25);
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.3 : -0.3;
    adjustZoom(delta);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { startDist: Math.hypot(dx, dy) || 1, startZoom: zoom };
      swipeStartRef.current = null;
      return;
    }

    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapRef.current < 280) {
        toggleDoubleTapZoom();
        lastTapRef.current = 0;
        return;
      }
      lastTapRef.current = now;
      swipeStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        panX: pan.x,
        panY: pan.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const nextZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, pinchRef.current.startZoom * (dist / pinchRef.current.startDist))
      );
      setZoom(nextZoom);
      if (nextZoom <= 1.02) setPan({ x: 0, y: 0 });
      return;
    }

    if (e.touches.length === 1 && swipeStartRef.current) {
      const dx = e.touches[0].clientX - swipeStartRef.current.x;
      const dy = e.touches[0].clientY - swipeStartRef.current.y;
      if (zoom > 1.05) {
        const limit = 260 * (zoom - 1);
        setPan({
          x: Math.max(-limit, Math.min(limit, swipeStartRef.current.panX + dx)),
          y: Math.max(-limit, Math.min(limit, swipeStartRef.current.panY + dy)),
        });
      } else {
        setDragOffsetX(dx);
      }
    }
  };

  const handleTouchEnd = () => {
    if (pinchRef.current) {
      pinchRef.current = null;
      return;
    }
    if (swipeStartRef.current && zoom <= 1.05) {
      if (dragOffsetX < -55) goTo(index + 1);
      else if (dragOffsetX > 55) goTo(index - 1);
      else setDragOffsetX(0);
    }
    swipeStartRef.current = null;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    didDragRef.current = false;
    swipeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    if (Math.hypot(dx, dy) > 8) {
      didDragRef.current = true;
    }
    if (zoom > 1.05) {
      const limit = 260 * (zoom - 1);
      setPan({
        x: Math.max(-limit, Math.min(limit, swipeStartRef.current.panX + dx)),
        y: Math.max(-limit, Math.min(limit, swipeStartRef.current.panY + dy)),
      });
    } else {
      setDragOffsetX(dx);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    if (swipeStartRef.current && zoom <= 1.05) {
      if (dragOffsetX < -65) goTo(index + 1);
      else if (dragOffsetX > 65) goTo(index - 1);
      else setDragOffsetX(0);
    }
    swipeStartRef.current = null;
  };

  const current = images[index];

  const lightboxNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Artwork viewer"
      data-testid="artwork-lightbox"
      className="fixed inset-0 z-[90] bg-black flex flex-col select-none animate-reveal"
    >
      {/* Minimal Frosted Dark Top Bar with Explicit Back & Close */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-white/90 bg-black/75 backdrop-blur-md border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            data-testid="lightbox-back-button"
            aria-label="Back to website"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-white text-[11px] font-light uppercase tracking-[0.16em] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>

          <span className="font-mono text-xs tracking-[0.14em] tabular-nums text-white/75">
            {index + 1} / {images.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => adjustZoom(-0.5)}
            aria-label="Zoom out"
            className="w-9 h-9 rounded-full border border-white/20 hover:border-white/50 flex items-center justify-center transition-colors"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="min-w-[52px] h-9 px-2 rounded-full border border-white/20 hover:border-white/50 font-mono text-[11px] tabular-nums transition-colors"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(0.5)}
            aria-label="Zoom in"
            className="w-9 h-9 rounded-full border border-white/20 hover:border-white/50 flex items-center justify-center transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close fullscreen view"
            className="ml-2 w-9 h-9 rounded-full bg-white text-[#171717] hover:bg-white/90 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Swipeable / Pinch-Zoomable Image Stage */}
      <div
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onDoubleClick={toggleDoubleTapZoom}
        onClick={(e) => {
          if (e.target === e.currentTarget && zoom <= 1.05 && !didDragRef.current) {
            onClose();
          }
        }}
        className={`flex-1 relative flex items-center justify-center overflow-hidden touch-none ${
          zoom > 1.05 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'
        }`}
      >
        <img
          src={optimizeAssetUrl(current.src)}
          alt={current.alt}
          loading="eager"
          decoding="async"
          draggable={false}
          style={{
            transform: `translate3d(${pan.x + (zoom <= 1.05 ? dragOffsetX : 0)}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
          className="max-w-[94vw] max-h-[80vh] object-contain transition-transform duration-150 ease-out"
        />

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goTo(index - 1);
              }}
              aria-label="Previous image"
              className="flex absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/10 hover:bg-white/25 text-white items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goTo(index + 1);
              }}
              aria-label="Next image"
              className="flex absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/10 hover:bg-white/25 text-white items-center justify-center transition-colors"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {/* Minimal Bottom Slide Dots */}
      {images.length > 1 && (
        <div className="py-5 flex items-center justify-center gap-2 shrink-0">
          {images.map((img, idx) => (
            <button
              key={img.src}
              type="button"
              onClick={() => goTo(idx)}
              aria-label={`View image ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                idx === index ? 'w-6 bg-white' : 'w-1.5 bg-white/35 hover:bg-white/60'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(lightboxNode, document.body)
    : lightboxNode;
};
