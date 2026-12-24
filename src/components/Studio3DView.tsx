import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pencil,
  X,
} from 'lucide-react';
import type { Product } from '../types';
import {
  formatINR,
  type MirrorEditionId,
  type MirrorSizeId,
} from '../utils/pricing';
import { DEFAULT_DISPLAY_SIZE_ID } from '../studio3d/frameSpec';
import {
  getProductSizePricing,
  resolveProductEditionId,
  resolveProductImageUrl,
  STUDIO_COUPLE_ART_URL,
  STUDIO_SINGLE_ART_URL,
} from '../studio3d/layout';
import { computeProductPan } from '../studio3d/soundPolicy';
import { studioAudio } from '../studio3d/studioAudio';
import { Studio3DCanvas } from './Studio3DCanvas';

interface Studio3DViewProps {
  products: Product[];
  whatsappNumber: string;
  isActive: boolean;
  introActive?: boolean;
  studioTitle?: string;
  studioSubtitle?: string;
  isAdmin?: boolean;
  onEditStudio?: () => void;
  onEditArtwork?: (product: Product) => void;
  onOrderProduct: (edition: MirrorEditionId, sizeId: MirrorSizeId) => void;
}

export const Studio3DView: React.FC<Studio3DViewProps> = ({
  products,
  isActive,
  introActive = true,
  studioTitle = 'Moments, etched to stay.',
  studioSubtitle = 'Click or zoom into a mirror · Drag to orbit',
  isAdmin = false,
  onEditStudio,
  onEditArtwork,
  onOrderProduct,
}) => {
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [hoveredProductId, setHoveredProductId] = useState<string | null>(null);
  const [sizeByProductId, setSizeByProductId] = useState<Record<string, MirrorSizeId>>({});
  const [selectedSizeId, setSelectedSizeId] = useState<MirrorSizeId>(DEFAULT_DISPLAY_SIZE_ID);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  // Shown fresh on every page load until the visitor interacts (orbit, zoom/click, or dismiss)
  const [showOnboarding, setShowOnboarding] = useState<boolean>(true);
  const [hintOrbitDone, setHintOrbitDone] = useState<boolean>(false);
  const [hintZoomDone, setHintZoomDone] = useState<boolean>(false);
  const [hintDismissing, setHintDismissing] = useState<boolean>(false);
  const hintFadeTimerRef = useRef<number | null>(null);
  const hintHideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hintFadeTimerRef.current !== null) {
        window.clearTimeout(hintFadeTimerRef.current);
      }
      if (hintHideTimerRef.current !== null) {
        window.clearTimeout(hintHideTimerRef.current);
      }
    };
  }, []);

  const dismissOnboarding = useCallback((delayMs = 0) => {
    if (hintFadeTimerRef.current !== null) {
      window.clearTimeout(hintFadeTimerRef.current);
    }
    if (hintHideTimerRef.current !== null) {
      window.clearTimeout(hintHideTimerRef.current);
    }
    const startFade = () => {
      setHintDismissing(true);
      hintHideTimerRef.current = window.setTimeout(() => {
        setShowOnboarding(false);
      }, 360);
    };
    if (delayMs > 0) {
      hintFadeTimerRef.current = window.setTimeout(startFade, delayMs);
    } else {
      startFade();
    }
  }, []);

  const handleUserInteract = useCallback(
    (kind: 'orbit' | 'zoom') => {
      if (!introActive || !isActive || !showOnboarding || hintDismissing) return;
      if (kind === 'orbit') {
        setHintOrbitDone(true);
      } else {
        setHintZoomDone(true);
        dismissOnboarding(750);
      }
    },
    [introActive, isActive, showOnboarding, hintDismissing, dismissOnboarding]
  );

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const hoveredProduct = useMemo(
    () =>
      hoveredProductId && hoveredProductId !== selectedProductId
        ? products.find((p) => p.id === hoveredProductId) ?? null
        : null,
    [products, hoveredProductId, selectedProductId]
  );

  const selectedSizeOptions = useMemo(
    () => (selectedProduct ? getProductSizePricing(selectedProduct) : []),
    [selectedProduct]
  );

  const activeSizeOption = useMemo(
    () =>
      selectedSizeOptions.find((s) => s.sizeId === selectedSizeId) ||
      selectedSizeOptions[1] ||
      selectedSizeOptions[0] ||
      null,
    [selectedSizeOptions, selectedSizeId]
  );

  const getPanForId = useCallback(
    (id: string | null) => {
      if (!id) return 0;
      const idx = products.findIndex((p) => p.id === id);
      return idx === -1 ? 0 : computeProductPan(idx, products.length);
    },
    [products]
  );

  // Sync studio active focus state with ambient bed level & auto-start default-on sound
  useEffect(() => {
    studioAudio.setStudioActive(isActive);
    if (isActive) {
      studioAudio.attemptAutoStart();
    }
  }, [isActive]);

  // Reset inspection angle cleanly when switching products or returning to overview
  const handleSelectProduct = useCallback(
    (id: string | null) => {
      studioAudio.unlockIfEnabled();
      setSelectedProductId(id);
      if (id) {
        setSelectedSizeId(sizeByProductId[id] ?? DEFAULT_DISPLAY_SIZE_ID);
      }
      studioAudio.resetRotateBaseline(0);
      setDockCollapsed(false);
      if (id) {
        if (showOnboarding) {
          setHintZoomDone(true);
          dismissOnboarding(0);
        }
        const pan = getPanForId(id);
        studioAudio.playSelect(pan);
        studioAudio.playCameraTransition(false, pan);
      } else {
        studioAudio.playCameraTransition(true, 0);
      }
    },
    [getPanForId, sizeByProductId, showOnboarding, dismissOnboarding]
  );

  const handleHoverProduct = useCallback(
    (id: string | null) => {
      setHoveredProductId(id);
      if (id && id !== selectedProductId) {
        studioAudio.playHover(id, getPanForId(id));
      } else if (!id) {
        studioAudio.playHover(null, 0);
      }
    },
    [getPanForId, selectedProductId]
  );

  const handleReturnOverview = useCallback(() => {
    studioAudio.unlockIfEnabled();
    setSelectedProductId(null);
    studioAudio.resetRotateBaseline(0);
    setResetSignal((n) => n + 1);
    studioAudio.playCameraTransition(true, 0);
  }, []);

  const handleCycleProduct = useCallback(
    (delta: number) => {
      if (products.length === 0) return;
      const idx = products.findIndex((p) => p.id === selectedProductId);
      const nextIdx =
        idx === -1
          ? delta > 0
            ? 0
            : products.length - 1
          : (idx + delta + products.length) % products.length;
      handleSelectProduct(products[nextIdx].id);
    },
    [products, selectedProductId, handleSelectProduct]
  );

  // Keyboard shortcuts: Escape returns to overview, Arrow keys cycle artwork, H toggles HUD dock
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape' && selectedProductId) {
        handleReturnOverview();
      } else if (e.key === 'ArrowLeft' && selectedProductId && products.length > 1) {
        handleCycleProduct(-1);
      } else if (e.key === 'ArrowRight' && selectedProductId && products.length > 1) {
        handleCycleProduct(1);
      } else if ((e.key === 'h' || e.key === 'H') && selectedProductId) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, selectedProductId, products.length, handleReturnOverview, handleCycleProduct]);

  // Graceful fallback for environments without WebGL support
  if (webglUnavailable) {
    return (
      <section
        id="studio-intro"
        className="w-full h-full overflow-y-auto pt-10 pb-16 px-4 sm:px-6 bg-[#DCE2E8]"
      >
        <div className="max-w-[720px] mx-auto space-y-8">
          <h1 className="font-display text-[28px] sm:text-[40px] font-light tracking-[-0.025em] text-[#121417] text-center">
            {studioTitle}
          </h1>
          <div className="grid grid-cols-2 gap-4 sm:gap-6">
            {products.map((product) => {
              const sizes = getProductSizePricing(product);
              const imgUrl = resolveProductImageUrl(product, STUDIO_COUPLE_ART_URL, STUDIO_SINGLE_ART_URL);
              return (
                <div
                  key={product.id}
                  className="bg-white/90 border border-[#121417]/10 rounded-[22px] p-3 sm:p-4 flex flex-col gap-3"
                >
                  <div className="aspect-square rounded-[14px] overflow-hidden bg-[#E6EAEE]">
                    <img
                      src={imgUrl}
                      alt={product.title}
                      loading="eager"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-[#121417]">{product.title}</p>
                    <p className="font-mono text-xs text-[#434950]">
                      From {formatINR(sizes[0]?.priceInr ?? product.basePrice)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOrderProduct(resolveProductEditionId(product), '12x12')
                    }
                    className="w-full h-9 rounded-full bg-[#121417] text-white text-[11px] uppercase tracking-[0.16em]"
                  >
                    Order Now
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="studio-intro"
      aria-label="AK Kalakar 3D Art Studio"
      onPointerDown={() => studioAudio.unlockIfEnabled()}
      className="relative w-full h-full overflow-hidden bg-[#DCE2E8] select-none"
    >
      {/* Persistent isolated WebGL 3D Studio Viewport (renders immediately behind blurred fog intro) */}
      <Studio3DCanvas
        products={products}
        selectedProductId={selectedProductId}
        sizeByProductId={sizeByProductId}
        inspectYawRad={0}
        isActive={isActive}
        introActive={introActive}
        onSelectProduct={handleSelectProduct}
        onHoverProduct={handleHoverProduct}
        onReady={() => {}}
        onWebGLUnavailable={() => setWebglUnavailable(true)}
        onUserInteract={handleUserInteract}
        resetSignal={resetSignal}
      />

      {/* HUD Overlays (only interactive when on Home view — zero backdrop-filter over WebGL!) */}
      {isActive && (
        <>
          {/* Minimal Top-Left Context: Studio Title OR Return-to-Overview Button */}
          <div className="pointer-events-none absolute top-4 left-4 right-4 sm:top-6 sm:left-6 sm:right-6 z-20 flex items-start justify-between gap-4">
            {selectedProduct ? (
              <button
                type="button"
                onClick={handleReturnOverview}
                data-testid="studio-overview-button"
                className="pointer-events-auto inline-flex items-center gap-2 h-9 px-4 rounded-full bg-white/92 hover:bg-white border border-[#121417]/12 text-[#121417] text-[11px] uppercase tracking-[0.16em] shadow-xs transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Studio Overview</span>
              </button>
            ) : (
              <div className="space-y-1 max-w-sm">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-[22px] sm:text-[32px] font-light tracking-[-0.02em] text-[#121417] leading-tight">
                    {studioTitle}
                  </h1>
                  {isAdmin && onEditStudio && (
                    <button
                      type="button"
                      onClick={onEditStudio}
                      aria-label="Edit studio text"
                      title="Edit Studio Copy"
                      data-testid="admin-edit-studio-button"
                      className="pointer-events-auto inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/90 hover:bg-[#121417] hover:text-white border border-[#121417]/18 text-[#121417] transition-colors shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <p className="text-[11px] sm:text-[12px] font-light text-[#434950]">
                  {studioSubtitle}
                </p>
              </div>
            )}
          </div>

          {/* Floating Left/Right Side Arrows (mid-screen) when zoomed into an artwork */}
          {selectedProduct && products.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => handleCycleProduct(-1)}
                aria-label="Previous artwork"
                data-testid="studio-prev-product"
                className="pointer-events-auto absolute left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/90 hover:bg-white active:scale-95 border border-[#121417]/14 shadow-[0_10px_28px_-12px_rgba(18,20,23,0.28)] flex items-center justify-center text-[#121417] transition-all cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => handleCycleProduct(1)}
                aria-label="Next artwork"
                data-testid="studio-next-product"
                className="pointer-events-auto absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/90 hover:bg-white active:scale-95 border border-[#121417]/14 shadow-[0_10px_28px_-12px_rgba(18,20,23,0.28)] flex items-center justify-center text-[#121417] transition-all cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </>
          )}

          {/* Subtle Hover Identification Tag */}
          {hoveredProduct && !selectedProduct && (
            <div
              role="status"
              data-testid="studio-hover-label"
              className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-white/94 border border-[#121417]/12 text-[#121417] text-[11px] tracking-[0.06em] whitespace-nowrap shadow-xs transition-[bottom] duration-200 ${
                introActive && showOnboarding && !hintDismissing
                  ? 'bottom-[104px] sm:bottom-[118px]'
                  : 'bottom-6'
              }`}
            >
              <span className="font-medium">{hoveredProduct.title}</span>
              <span className="mx-2 text-[#121417]/30">&middot;</span>
              <span className="font-mono text-[#434950]">
                From {formatINR(getProductSizePricing(hoveredProduct)[0]?.priceInr ?? hoveredProduct.basePrice)}
              </span>
            </div>
          )}

          {/* Animated Gesture Icon Guide (reappears on every website load) */}
          {introActive && showOnboarding && !selectedProduct && (
            <div
              role="status"
              aria-live="polite"
              data-testid="studio-onboarding-hint"
              className={`pointer-events-none absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-20 flex justify-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                hintDismissing
                  ? 'opacity-0 translate-y-2'
                  : 'opacity-100 translate-y-0 animate-reveal'
              }`}
            >
              <div className="pointer-events-auto relative flex items-center gap-4 sm:gap-6 pl-5 pr-8 sm:pl-6 sm:pr-9 py-2.5 sm:py-3 rounded-3xl bg-white/88 border border-[#121417]/10 shadow-[0_18px_40px_-18px_rgba(18,20,23,0.26)] text-[#121417]">
                {/* Animated Gesture 1: Drag to Explore 3D View */}
                <div
                  className={`flex flex-col items-center gap-1 transition-opacity duration-200 ${
                    hintOrbitDone ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  <div className="relative w-12 h-8 sm:w-14 sm:h-9 flex items-center justify-center">
                    {hintOrbitDone ? (
                      <div className="w-6 h-6 rounded-full bg-[#121417] text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    ) : (
                      <svg
                        viewBox="0 0 56 36"
                        className="w-full h-full overflow-visible"
                        aria-hidden="true"
                      >
                        {/* Curved 3D orbit path */}
                        <path
                          d="M11 22 C 20 12, 36 12, 45 22"
                          fill="none"
                          stroke="#121417"
                          strokeOpacity="0.24"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                        {/* Directional left/right chevrons */}
                        <path
                          d="M10 17 L7 22 L12 24"
                          fill="none"
                          stroke="#121417"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="gesture-orbit-arrow-l"
                        />
                        <path
                          d="M46 17 L49 22 L44 24"
                          fill="none"
                          stroke="#121417"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="gesture-orbit-arrow-r"
                        />
                        {/* Sweeping touch/cursor point */}
                        <g className="gesture-orbit-dot">
                          <circle cx="28" cy="18" r="6.5" fill="#121417" fillOpacity="0.12" />
                          <circle cx="28" cy="18" r="3.4" fill="#121417" />
                        </g>
                      </svg>
                    )}
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-medium tracking-[0.08em] text-[#121417] whitespace-nowrap">
                    3D View
                  </span>
                </div>

                <span className="h-9 w-px bg-[#121417]/12 shrink-0" aria-hidden="true" />

                {/* Animated Gesture 2: Pinch / Zoom Into Mirror Artwork */}
                <div
                  className={`flex flex-col items-center gap-1 transition-opacity duration-200 ${
                    hintZoomDone ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  <div className="relative w-12 h-8 sm:w-14 sm:h-9 flex items-center justify-center">
                    {hintZoomDone ? (
                      <div className="w-6 h-6 rounded-full bg-[#121417] text-white flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    ) : (
                      <svg
                        viewBox="0 0 56 36"
                        className="w-full h-full overflow-visible"
                        aria-hidden="true"
                      >
                        {/* Soft expanding focus ripple */}
                        <rect
                          x="17"
                          y="7"
                          width="22"
                          height="22"
                          rx="3"
                          fill="none"
                          stroke="#121417"
                          strokeWidth="1.2"
                          className="gesture-ripple"
                        />
                        {/* Miniature mirror frame zooming outward */}
                        <rect
                          x="18"
                          y="8"
                          width="20"
                          height="20"
                          rx="2.5"
                          fill="#121417"
                          fillOpacity="0.06"
                          stroke="#121417"
                          strokeOpacity="0.52"
                          strokeWidth="1.4"
                          className="gesture-mirror-zoom"
                        />
                        {/* Two diagonal pinch touch indicators expanding out */}
                        <g className="gesture-pinch-a">
                          <circle cx="28" cy="18" r="5" fill="#121417" fillOpacity="0.14" />
                          <circle cx="28" cy="18" r="2.6" fill="#121417" />
                        </g>
                        <g className="gesture-pinch-b">
                          <circle cx="28" cy="18" r="5" fill="#121417" fillOpacity="0.14" />
                          <circle cx="28" cy="18" r="2.6" fill="#121417" />
                        </g>
                      </svg>
                    )}
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-medium tracking-[0.08em] text-[#121417] whitespace-nowrap">
                    Zoom Art
                  </span>
                </div>

                {/* Discreet Close Button */}
                <button
                  type="button"
                  onClick={() => dismissOnboarding(0)}
                  aria-label="Dismiss guide"
                  data-testid="studio-onboarding-dismiss"
                  className="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full text-[#5C646D] hover:text-[#121417] hover:bg-[#121417]/8 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#121417] transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Collapsible Product Size & Order Dock (shown only when zoomed into a mirror artwork) */}
          {selectedProduct && (
            <div className="pointer-events-none absolute bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2 z-20 w-[min(920px,calc(100vw-24px))] flex flex-col items-center gap-2">
              {/* Collapse / Expand toggle */}
              <button
                type="button"
                onClick={() => {
                  studioAudio.unlockIfEnabled();
                  setDockCollapsed((prev) => {
                    studioAudio.playDockToggle(prev);
                    return !prev;
                  });
                }}
                aria-expanded={!dockCollapsed}
                data-testid="studio-dock-toggle"
                className="pointer-events-auto inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white/90 hover:bg-white border border-[#121417]/10 text-[10px] uppercase tracking-[0.16em] text-[#434950] transition-colors cursor-pointer"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="w-3 h-3" aria-hidden="true" />
                    <span>{selectedProduct.title}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3 h-3" aria-hidden="true" />
                    <span>Hide</span>
                  </>
                )}
              </button>

              <div
                className={`pointer-events-auto w-full transition-all duration-300 ease-out ${
                  dockCollapsed
                    ? 'opacity-0 translate-y-4 pointer-events-none h-0 overflow-hidden'
                    : 'opacity-100 translate-y-0'
                }`}
              >
                <div
                  data-testid="studio-product-panel"
                  className="bg-white/94 border border-[#121417]/12 rounded-[22px] p-3.5 sm:px-5 sm:py-3.5 shadow-[0_14px_40px_-16px_rgba(18,20,23,0.18)] flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4"
                >
                  {/* Available Sizes & Live Existing Prices */}
                  <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap flex-1 justify-center sm:justify-start">
                    {selectedSizeOptions.map((opt, idx) => {
                      const active = opt.sizeId === (activeSizeOption?.sizeId ?? '12x12');
                      return (
                        <button
                          key={opt.sizeId}
                          type="button"
                          onClick={() => {
                            studioAudio.unlockIfEnabled();
                            setSelectedSizeId(opt.sizeId);
                            setSizeByProductId((prev) => ({
                              ...prev,
                              [selectedProduct.id]: opt.sizeId,
                            }));
                            studioAudio.playSizeSelect(idx);
                          }}
                          aria-pressed={active}
                          data-testid={`studio-size-${opt.sizeId}`}
                          className={`rounded-xl px-3 py-2 text-left transition-colors border cursor-pointer min-w-[76px] ${
                            active
                              ? 'bg-[#121417] text-white border-[#121417]'
                              : 'bg-[#F5F7F9] text-[#121417] border-[#121417]/10 hover:border-[#121417]/30'
                          }`}
                        >
                          <span className="block text-[10px] tracking-[0.08em] uppercase opacity-80">
                            {opt.shortLabel} in
                          </span>
                          <span className="block font-mono text-xs font-medium tabular-nums">
                            {formatINR(opt.priceInr)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Order Now CTA (+ inline Admin edit when signed in) */}
                  <div className="flex items-center justify-center sm:justify-end gap-2 shrink-0">
                    {isAdmin && onEditArtwork && (
                      <button
                        type="button"
                        onClick={() => onEditArtwork(selectedProduct)}
                        data-testid="admin-edit-artwork-button"
                        aria-label={`Edit ${selectedProduct.title}`}
                        className="h-10 px-3.5 rounded-full bg-white hover:bg-[#F3F5F7] border border-[#121417]/18 text-[#121417] text-[11px] uppercase tracking-[0.12em] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOrderProduct(
                          resolveProductEditionId(selectedProduct),
                          activeSizeOption?.sizeId ?? '12x12'
                        )
                      }
                      data-testid="studio-order-now"
                      className="h-10 px-5 rounded-full bg-[#121417] hover:bg-[#1E2227] text-white text-[11px] font-medium uppercase tracking-[0.16em] whitespace-nowrap transition-colors cursor-pointer"
                    >
                      Order Now
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default Studio3DView;
