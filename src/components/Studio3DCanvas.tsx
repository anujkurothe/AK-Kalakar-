import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { Product } from '../types';
import type { MirrorSizeId } from '../utils/pricing';
import {
  DEFAULT_DISPLAY_SIZE_ID,
  getFrameDimensionsForSize,
  MAX_FOCUS_AZIMUTH_RAD,
  MAX_OVERVIEW_AZIMUTH_RAD,
  MAX_STUDIO_POLAR_RAD,
  MIN_STUDIO_POLAR_RAD,
} from '../studio3d/frameSpec';
import {
  computeMaxOverviewDistance,
  computeOverviewCamera,
  computeProductFocusCamera,
  computeStudioProductLayout,
  dampValue,
  resolveStudioArtworkTextureUrl,
  STUDIO_COUPLE_ART_URL,
  STUDIO_SINGLE_ART_URL,
  type CameraPose,
} from '../studio3d/layout';
import {
  buildArchitecturalStudio,
  buildProductDisplayUnit,
  type ProductDisplayUnit,
  type StudioEnvironmentHandles,
} from '../studio3d/studioObjects';
import { createStudioTextures } from '../studio3d/textures';
import { generateMirrorSurfaceMaps } from '../studio3d/mirrorPbr';
import { buildMirrorReflectionEnvironment } from '../studio3d/reflectionEnv';
import {
  AUTO_ZOOM_COOLDOWN_MS,
  computeOverviewRecenterFactor,
  computePoseDistance,
  computeZoomSteerFactor,
  pickZoomTargetSlot,
  shouldAutoFocusOnZoomIn,
  shouldAutoReturnOnZoomOut,
} from '../studio3d/zoomNav';

interface Studio3DCanvasProps {
  products: Product[];
  selectedProductId: string | null;
  sizeByProductId: Record<string, MirrorSizeId>;
  inspectYawRad: number;
  isActive: boolean;
  introActive?: boolean;
  onSelectProduct: (productId: string | null) => void;
  onHoverProduct: (productId: string | null) => void;
  onReady: () => void;
  onWebGLUnavailable: () => void;
  onUserInteract?: (kind: 'orbit' | 'zoom') => void;
  resetSignal: number;
}

const STUDIO_BG_HEX = 0xeae9e5;

// Module-scope reusable helpers (zero GC inside animation loop)
const _pointerNdc = new THREE.Vector2();
const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
_raycaster.layers.set(1);

interface WebGLTier {
  hasWebGL: boolean;
  isSoftwareGl: boolean;
  isLowEndDevice: boolean;
}

function detectWebGLTier(): WebGLTier {
  if (typeof document === 'undefined') {
    return { hasWebGL: false, isSoftwareGl: true, isLowEndDevice: true };
  }
  let gpu = '';
  let hasWebGL = false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      hasWebGL = true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    return { hasWebGL: false, isSoftwareGl: true, isLowEndDevice: true };
  }

  if (!hasWebGL) {
    return { hasWebGL: false, isSoftwareGl: true, isLowEndDevice: true };
  }

  const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  if (isSoftwareGl) {
    return { hasWebGL: true, isSoftwareGl: true, isLowEndDevice: true };
  }

  // Catch budget octa-core Android phones (Helio G85, Snapdragon 680, Exynos 850, etc.)
  // via GPU renderer name as well as CPU core count / deviceMemory
  const isBudgetGpu =
    /Mali-G5|Mali-T|Mali-4|Adreno.*(3\d\d|4\d\d|50\d|51\d|610|612|618|619)|PowerVR|IMG|VideoCore/i.test(
      gpu
    );
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  const mem =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined;
  const isIPad =
    typeof navigator !== 'undefined' &&
    (/iPad/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const isTouch =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const isTablet = isIPad || (isTouch && typeof window !== 'undefined' && window.innerWidth <= 1366);
  const isSmallTouch =
    typeof window !== 'undefined' &&
    window.innerWidth <= 900 &&
    isTouch;

  const isLowEndDevice =
    isBudgetGpu ||
    isTablet ||
    (typeof mem === 'number' && mem <= 4) ||
    cores <= 4 ||
    (isSmallTouch && cores <= 6);

  return { hasWebGL: true, isSoftwareGl: false, isLowEndDevice };
}

export const Studio3DCanvas: React.FC<Studio3DCanvasProps> = ({
  products,
  selectedProductId,
  sizeByProductId,
  inspectYawRad,
  isActive,
  introActive = true,
  onSelectProduct,
  onHoverProduct,
  onReady,
  onWebGLUnavailable,
  onUserInteract,
  resetSignal,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hasInitializedSelectionRef = useRef<boolean>(false);

  // Latest props kept in refs so the persistent WebGL renderer never remounts
  const productsRef = useRef<Product[]>(products);
  const selectedIdRef = useRef<string | null>(selectedProductId);
  const sizeByProductRef = useRef<Record<string, MirrorSizeId>>(sizeByProductId);
  const inspectYawRef = useRef<number>(inspectYawRad);
  const isActiveRef = useRef<boolean>(isActive);
  const introActiveRef = useRef<boolean>(introActive);
  const onSelectRef = useRef(onSelectProduct);
  const onHoverRef = useRef(onHoverProduct);
  const onReadyRef = useRef(onReady);
  const onFallbackRef = useRef(onWebGLUnavailable);
  const onUserInteractRef = useRef(onUserInteract);

  productsRef.current = products;
  selectedIdRef.current = selectedProductId;
  sizeByProductRef.current = sizeByProductId;
  inspectYawRef.current = inspectYawRad;
  isActiveRef.current = isActive;
  introActiveRef.current = introActive;
  onSelectRef.current = onSelectProduct;
  onHoverRef.current = onHoverProduct;
  onReadyRef.current = onReady;
  onFallbackRef.current = onWebGLUnavailable;
  onUserInteractRef.current = onUserInteract;

  // Imperative scene hooks exposed to reactive prop effects
  const sceneControlRef = useRef<{
    rebuildProducts: (list: Product[]) => void;
    transitionToSelected: (id: string | null) => void;
    updateSizes: (sizes: Record<string, MirrorSizeId>) => void;
    orbitToInspectAngle: (angleRad: number) => void;
    startIntroIfWaiting: () => void;
    triggerRender: () => void;
    handleResize: () => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Single WebGL capability & GPU-tier probe before initializing renderer
    const tier = detectWebGLTier();
    if (!tier.hasWebGL) {
      onFallbackRef.current();
      return;
    }

    const isSoftwareGl = tier.isSoftwareGl;
    const isLowEndDevice = !isSoftwareGl && tier.isLowEndDevice;
    const disableShadows = isSoftwareGl;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      onFallbackRef.current();
      return;
    }

    const computeSafeDpr = () => {
      if (isSoftwareGl) return 1;
      const raw = window.devicePixelRatio || 1;
      return isLowEndDevice ? Math.min(raw, 1.25) : Math.min(raw, 1.75);
    };

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(computeSafeDpr());
    renderer.shadowMap.enabled = !disableShadows;
    renderer.shadowMap.type = isLowEndDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    // Bake static shadow map once per layout/size change (0ms/frame during orbit/zoom!)
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = !disableShadows;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D Art Studio displaying frosted mirror artworks'
    );

    const initW = Math.max(320, container.clientWidth || window.innerWidth);
    const initH = Math.max(320, container.clientHeight || window.innerHeight);
    let viewW = initW;
    let viewH = initH;
    let viewAspect = viewW / viewH;
    renderer.setSize(initW, initH);
    container.appendChild(renderer.domElement);

    const maxAniso = isSoftwareGl
      ? Math.min(4, renderer.capabilities.getMaxAnisotropy())
      : isLowEndDevice
        ? Math.min(4, renderer.capabilities.getMaxAnisotropy())
        : Math.min(16, renderer.capabilities.getMaxAnisotropy());

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(STUDIO_BG_HEX);
    // Gentle distant atmospheric softening well past portrait overview distance
    scene.fog = new THREE.Fog(STUDIO_BG_HEX, 30, 76);

    // Soft studio RoomEnvironment for neutral walls + sunlit architectural room PMREM for mirrors
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();
    const mirrorEnvTarget = buildMirrorReflectionEnvironment(renderer);

    const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.4, 75);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = isLowEndDevice ? 0.085 : 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 8.4; // updated precisely right after initialPose is computed
    controls.minAzimuthAngle = -MAX_OVERVIEW_AZIMUTH_RAD;
    controls.maxAzimuthAngle = MAX_OVERVIEW_AZIMUTH_RAD;
    controls.minPolarAngle = Math.max(MIN_STUDIO_POLAR_RAD, 1.08);
    controls.maxPolarAngle = Math.min(MAX_STUDIO_POLAR_RAD, Math.PI / 2 + 0.03);
    controls.rotateSpeed = 0.65;
    controls.zoomSpeed = 0.82;
    controls.target.set(0, 1.52, 0);

    // Bright airy warm alabaster daylight with soft natural-grey architectural shadows
    // (balanced key/fill ratio avoids harsh muddy dark shadows on walls, frames & fixtures)
    const hemiLight = new THREE.HemisphereLight(
      0xf8f9fb,
      0xd8dadf,
      isLowEndDevice ? 0.84 : 0.78
    );
    hemiLight.position.set(0, 12, 4);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(
      0xfdfcf9,
      isLowEndDevice ? 1.72 : 1.68
    );
    keyLight.position.set(-6.0, 4.9, 6.8);
    keyLight.target.position.set(0, 1.45, 0);
    scene.add(keyLight.target);
    keyLight.castShadow = !disableShadows;
    const shadowSize = isLowEndDevice ? 1024 : 2048;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -7.6;
    keyLight.shadow.camera.right = 7.6;
    keyLight.shadow.camera.top = 7.2;
    keyLight.shadow.camera.bottom = -5.6;
    keyLight.shadow.bias = -0.00014;
    keyLight.shadow.normalBias = 0.006;
    keyLight.shadow.radius = 3.2;
    scene.add(keyLight);

    // Gentle neutral fill from the right keeps shadows natural while preserving clear depth
    const sideFillLight = new THREE.DirectionalLight(
      0xebedf0,
      isLowEndDevice ? 0.22 : 0.18
    );
    sideFillLight.position.set(6.8, 5.2, 4.2);
    scene.add(sideFillLight);

    // Subtle neutral left window bounce & ceiling fill for seamless daylight wrap
    if (!isSoftwareGl && !isLowEndDevice) {
      RectAreaLightUniformsLib.init();
      const leftWindowLight = new THREE.RectAreaLight(0xf5f6f8, 0.22, 6.4, 5.2);
      leftWindowLight.position.set(-8.2, 2.9, 5.1);
      leftWindowLight.lookAt(0.4, 1.55, 0);
      scene.add(leftWindowLight);

      const ceilingBounceBox = new THREE.RectAreaLight(0xf2f2f0, 0.12, 9.0, 3.0);
      ceilingBounceBox.position.set(1.8, 5.8, 3.8);
      ceilingBounceBox.lookAt(0, 1.6, 0);
      scene.add(ceilingBounceBox);
    }

    const textures = createStudioTextures(maxAniso, false);
    const textureLoader = new THREE.TextureLoader();
    textureLoader.setCrossOrigin('anonymous');

    let envHandle: StudioEnvironmentHandles | null = null;
    let displayUnits: ProductDisplayUnit[] = [];
    let cachedSlots: ReturnType<typeof computeStudioProductLayout> = [];
    let currentLayoutKey = '';
    let hoveredProductId: string | null = null;

    // One-time cinematic intro camera state:
    //   waiting -> zoom (from max distance to overview) -> drift (5s single-direction) -> done
    const INTRO_DRIFT_DURATION_SEC = 5.0;
    let transitionGoal: CameraPose | null = null;
    let autoReturnActive = false;
    let introPhase: 'waiting' | 'zoom' | 'drift' | 'done' = 'waiting';
    let introDriftStartPose: CameraPose | null = null;
    let introDriftElapsedSec = 0;
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let isUpdatingControls = false;
    let lastTickMs = performance.now();
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed || !isActiveRef.current) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const rawDt = Math.max(0.001, (now - lastTickMs) / 1000);
        const dt = introPhase === 'zoom' ? Math.min(0.034, rawDt) : Math.min(0.08, rawDt);
        lastTickMs = now;

        let needsAnotherFrame = false;
        const dampLambda = reducedMotion
          ? 18
          : introPhase === 'zoom'
            ? isSoftwareGl
              ? 4.2
              : 2.35
            : isSoftwareGl
              ? 10.5
              : 6.2;

        // Smooth camera flight animation (cleared on arrival or user orbit/zoom start)
        if (transitionGoal) {
          camera.position.x = dampValue(camera.position.x, transitionGoal.position.x, dampLambda, dt);
          camera.position.y = dampValue(camera.position.y, transitionGoal.position.y, dampLambda, dt);
          camera.position.z = dampValue(camera.position.z, transitionGoal.position.z, dampLambda, dt);

          controls.target.x = dampValue(controls.target.x, transitionGoal.target.x, dampLambda, dt);
          controls.target.y = dampValue(controls.target.y, transitionGoal.target.y, dampLambda, dt);
          controls.target.z = dampValue(controls.target.z, transitionGoal.target.z, dampLambda, dt);

          const posDist = Math.hypot(
            camera.position.x - transitionGoal.position.x,
            camera.position.y - transitionGoal.position.y,
            camera.position.z - transitionGoal.position.z
          );
          const tgtDist = Math.hypot(
            controls.target.x - transitionGoal.target.x,
            controls.target.y - transitionGoal.target.y,
            controls.target.z - transitionGoal.target.z
          );

          const arriveThreshold = introPhase === 'zoom' ? 0.045 : 0.015;
          if (posDist < arriveThreshold && tgtDist < 0.02) {
            camera.position.set(
              transitionGoal.position.x,
              transitionGoal.position.y,
              transitionGoal.position.z
            );
            controls.target.set(
              transitionGoal.target.x,
              transitionGoal.target.y,
              transitionGoal.target.z
            );
            transitionGoal = null;
            autoReturnActive = false;
            lastControlDistance = camera.position.distanceTo(controls.target);
            if (introPhase === 'zoom' && !selectedIdRef.current && !reducedMotion) {
              introPhase = 'drift';
              introDriftElapsedSec = 0;
              introDriftStartPose = {
                position: {
                  x: camera.position.x,
                  y: camera.position.y,
                  z: camera.position.z,
                },
                target: {
                  x: controls.target.x,
                  y: controls.target.y,
                  z: controls.target.z,
                },
              };
              needsAnotherFrame = true;
            }
          } else {
            needsAnotherFrame = true;
          }
        }

        const activeSel = selectedIdRef.current;
        const selectedUnit = activeSel
          ? displayUnits.find((u) => u.productId === activeSel) ?? null
          : null;

        // One-time 5-second ultra-minor single-direction drift so customers notice real
        // angle-dependent mirror/profile-light reflections — then STOPS permanently!
        if (
          introPhase === 'drift' &&
          !activeSel &&
          !transitionGoal &&
          introDriftStartPose &&
          !isPointerActive &&
          !reducedMotion &&
          isActiveRef.current
        ) {
          introDriftElapsedSec += dt;
          const t = Math.min(1, introDriftElapsedSec / INTRO_DRIFT_DURATION_SEC);
          const ease = 1 - Math.pow(1 - t, 3);
          camera.position.set(
            introDriftStartPose.position.x + 0.34 * ease,
            introDriftStartPose.position.y + 0.03 * ease,
            introDriftStartPose.position.z - 0.14 * ease
          );
          controls.target.set(
            introDriftStartPose.target.x,
            introDriftStartPose.target.y,
            introDriftStartPose.target.z
          );
          if (t >= 1) {
            introPhase = 'done';
            introDriftStartPose = null;
          } else {
            needsAnotherFrame = true;
          }
        }

        // Gallery linear picture lights — steady balanced full-width illumination in Overview;
        // artwork's own linear fixture boosts smoothly on hover/focus (zero center hotspot, zero flicker!)
        if (envHandle && envHandle.wallLightPools.length > 0) {
          for (let i = 0; i < envHandle.wallLightPools.length; i += 1) {
            const poolMat = envHandle.wallLightPools[i];
            const lensMat = envHandle.spotLensMaterials[i];
            const trackSpot = envHandle.trackSpotLights[i];
            const areaLight = envHandle.trackAreaLights[i];
            const unit = displayUnits[i];
            const isSelected = unit && unit.productId === activeSel;
            const isHovered = unit && unit.productId === hoveredProductId;

            let targetPool = 0.16;
            let targetLensShade = 0.99;
            let targetSpot = 1.85;
            let targetArea = 3.2;
            let targetTopSheen = 0.20;
            let targetGlassRefl = 0.055;
            if (selectedUnit) {
              targetPool = isSelected ? 0.23 : 0.05;
              targetLensShade = isSelected ? 1.0 : 0.62;
              targetSpot = isSelected ? 2.45 : 0.62;
              targetArea = isSelected ? 4.6 : 1.05;
              targetTopSheen = isSelected ? 0.28 : 0.08;
              targetGlassRefl = isSelected ? 0.085 : 0.020;
            } else if (hoveredProductId) {
              targetPool = isHovered ? 0.21 : 0.08;
              targetLensShade = isHovered ? 1.0 : 0.68;
              targetSpot = isHovered ? 2.25 : 0.85;
              targetArea = isHovered ? 4.2 : 1.4;
              targetTopSheen = isHovered ? 0.26 : 0.10;
              targetGlassRefl = isHovered ? 0.075 : 0.028;
            }

            const poolDamp = isSoftwareGl ? 14 : isLowEndDevice ? 8.5 : 5.2;
            poolMat.opacity = dampValue(poolMat.opacity, targetPool, poolDamp, dt);
            if (lensMat) {
              const curShade = lensMat.color.b;
              const nextShade = dampValue(curShade, targetLensShade, poolDamp, dt);
              lensMat.color.setRGB(nextShade * 0.99, nextShade * 0.995, nextShade);
              if (Math.abs(nextShade - targetLensShade) > 0.006) {
                needsAnotherFrame = true;
              }
            }
            if (trackSpot) {
              trackSpot.intensity = dampValue(trackSpot.intensity, targetSpot, poolDamp, dt);
              if (Math.abs(trackSpot.intensity - targetSpot) > 0.02) {
                needsAnotherFrame = true;
              }
            }
            if (areaLight) {
              areaLight.intensity = dampValue(areaLight.intensity, targetArea, poolDamp, dt);
              if (Math.abs(areaLight.intensity - targetArea) > 0.02) {
                needsAnotherFrame = true;
              }
            }
            if (unit) {
              unit.topFrameSheenMaterial.opacity = dampValue(
                unit.topFrameSheenMaterial.opacity,
                targetTopSheen,
                poolDamp,
                dt
              );
              unit.profileGlassReflMaterial.opacity = dampValue(
                unit.profileGlassReflMaterial.opacity,
                targetGlassRefl,
                poolDamp,
                dt
              );
            }
            if (Math.abs(poolMat.opacity - targetPool) > 0.006) {
              needsAnotherFrame = true;
            }
          }
        }

        // Fixed environment orientation -> real mirror & metallic-title shine responds strictly
        // to the camera's actual viewing angle (zero artificial continuous shimmer!)
        for (let i = 0; i < displayUnits.length; i += 1) {
          const unit = displayUnits[i];
          const isSelected = unit.productId === activeSel;
          const isHovered = unit.productId === hoveredProductId;

          const desiredRing = isLowEndDevice ? 0.0 : isSelected ? 0.24 : isHovered ? 0.16 : 0.0;
          unit.hoverRingMaterial.opacity = dampValue(unit.hoverRingMaterial.opacity, desiredRing, 8.5, dt);
          if (Math.abs(unit.hoverRingMaterial.opacity - desiredRing) > 0.008) {
            needsAnotherFrame = true;
          }

          const desiredHalo = isSelected ? 0.42 : isHovered ? 0.24 : 0.0;
          unit.focusHaloMaterial.opacity = dampValue(unit.focusHaloMaterial.opacity, desiredHalo, 7.0, dt);
          if (Math.abs(unit.focusHaloMaterial.opacity - desiredHalo) > 0.008) {
            needsAnotherFrame = true;
          }

          // Smooth proportional mirror aperture transition (frame border width & depth remain fixed!)
          if (Math.abs(unit.currentAperture - unit.targetAperture) > 0.0008) {
            unit.currentAperture = dampValue(
              unit.currentAperture,
              unit.targetAperture,
              reducedMotion ? 20 : isSoftwareGl ? 12 : 8.5,
              dt
            );
            unit.applyAperture(unit.currentAperture);
            needsAnotherFrame = true;
          } else if (unit.currentAperture !== unit.targetAperture) {
            unit.currentAperture = unit.targetAperture;
            unit.applyAperture(unit.currentAperture);
            if (!disableShadows) {
              renderer.shadowMap.needsUpdate = true;
            }
          }
        }

        isUpdatingControls = true;
        const didControlMove = controls.update();
        isUpdatingControls = false;
        if (didControlMove && controls.enableDamping) {
          needsAnotherFrame = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsAnotherFrame) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    const rebuildProducts = (list: Product[]) => {
      const nextKey = list.map((p) => `${p.id}:${p.currentPrice}:${p.imageUrl}`).join('|');
      if (nextKey === currentLayoutKey && displayUnits.length > 0) return;
      currentLayoutKey = nextKey;

      // Clear previous product display units cleanly
      for (const u of displayUnits) {
        scene.remove(u.root);
        u.dispose();
      }
      displayUnits = [];

      if (envHandle) {
        scene.remove(envHandle.group);
        envHandle.dispose();
        envHandle = null;
      }

      const slots = computeStudioProductLayout(list);
      cachedSlots = slots;
      envHandle = buildArchitecturalStudio(
        textures,
        list.length,
        disableShadows,
        isLowEndDevice,
        slots.map((s) => s.position.x),
        maxAniso
      );
      scene.add(envHandle.group);

      let loadedCount = 0;
      const totalToLoad = list.length;
      const markOneResolved = () => {
        loadedCount += 1;
        requestRender();
        if (loadedCount >= totalToLoad) {
          onReadyRef.current();
        }
      };

      if (totalToLoad === 0) {
        onReadyRef.current();
        requestRender();
        return;
      }

      let pbrQueue: Promise<void> = Promise.resolve();
      for (let i = 0; i < list.length; i += 1) {
        const product = list[i];
        const slot = slots[i];
        const unit = buildProductDisplayUnit(
          product,
          slot,
          textures,
          maxAniso,
          disableShadows,
          isLowEndDevice,
          mirrorEnvTarget.texture
        );
        const initialSizeId = sizeByProductRef.current[product.id] ?? DEFAULT_DISPLAY_SIZE_ID;
        const initialAp = getFrameDimensionsForSize(initialSizeId).aperture;
        unit.currentAperture = initialAp;
        unit.targetAperture = initialAp;
        unit.applyAperture(initialAp);
        scene.add(unit.root);
        displayUnits.push(unit);

        const imgUrl = resolveStudioArtworkTextureUrl(
          product,
          STUDIO_SINGLE_ART_URL,
          STUDIO_COUPLE_ART_URL
        );
        textureLoader.load(
          imgUrl,
          (tex) => {
            if (disposed) {
              tex.dispose();
              return;
            }
            // Stagger full-resolution 2048px mirror PBR processing across ticks so mobile UI stays responsive
            pbrQueue = pbrQueue.then(
              () =>
                new Promise<void>((resolve) => {
                  window.setTimeout(() => {
                    if (disposed || !unit.root.parent) {
                      tex.dispose();
                      resolve();
                      return;
                    }
                    const safeAniso = Math.min(
                      isSoftwareGl || isLowEndDevice ? 4 : 16,
                      Math.max(1, maxAniso)
                    );
                    const pbrMaps = tex.image
                      ? generateMirrorSurfaceMaps(tex.image, safeAniso, {
                          lightweightMode: false,
                          cropMargin: 0.011,
                          normalStrength: 1.8,
                        })
                      : null;

                    if (pbrMaps) {
                      // Grade mirror albedo directly to warm ivory-cream frosted fog + rich dark charcoal-taupe cutouts
                      // (leaves mirrorPbr.ts untouched so its unit tests stay green)
                      tex.dispose();
                      const aCanvas = pbrMaps.albedoMap.image;
                      const mCanvas = pbrMaps.metalnessMap.image;
                      if (
                        aCanvas instanceof HTMLCanvasElement &&
                        mCanvas instanceof HTMLCanvasElement &&
                        aCanvas.width > 0 &&
                        aCanvas.height > 0
                      ) {
                        const aCtx = aCanvas.getContext('2d');
                        const mCtx = mCanvas.getContext('2d');
                        if (aCtx && mCtx) {
                          const w = aCanvas.width;
                          const h = aCanvas.height;
                          const aImg = aCtx.getImageData(0, 0, w, h);
                          const mImg = mCtx.getImageData(0, 0, w, h);
                          const aData = aImg.data;
                          const mData = mImg.data;
                          for (let p = 0; p < aData.length; p += 4) {
                            const mByte = mData[p];
                            const rawClear = Math.max(0, Math.min(1, (mByte - 205) / 50));
                            const t = rawClear * rawClear * (3 - 2 * rawClear);
                            const microVar = (aData[p] - 244) * 0.45;
                            // Crisp neutral alabaster frosted fog (zero yellowness)
                            const fogR = Math.max(222, Math.min(250, 240 + microVar));
                            const fogG = Math.max(223, Math.min(251, 241 + microVar));
                            const fogB = Math.max(225, Math.min(253, 243 + microVar));
                            // Deep cool graphite-charcoal mirror cutout for bold regular-view darkness
                            aData[p] = Math.round(fogR + (56 - fogR) * t);
                            aData[p + 1] = Math.round(fogG + (58 - fogG) * t);
                            aData[p + 2] = Math.round(fogB + (62 - fogB) * t);
                          }
                          aCtx.putImageData(aImg, 0, 0);
                          pbrMaps.albedoMap.needsUpdate = true;
                        }
                      }

                      const mat = unit.artworkMaterial;
                      mat.color.setHex(0xffffff);
                      mat.map = pbrMaps.albedoMap;
                      mat.roughnessMap = pbrMaps.roughnessMap;
                      mat.metalnessMap = pbrMaps.metalnessMap;
                      mat.normalMap = null;
                      mat.bumpMap = null;
                      mat.roughness = 1.0;
                      // Live optical mirror reflection with deeper dark graphite contrast
                      mat.metalness = 0.88;
                      mat.envMap = mirrorEnvTarget.texture;
                      mat.envMapIntensity = isLowEndDevice ? 1.08 : 1.02;
                      if (mat instanceof THREE.MeshPhysicalMaterial) {
                        mat.clearcoat = 0.90;
                        mat.clearcoatRoughness = 1.0;
                        mat.clearcoatRoughnessMap = pbrMaps.clearcoatRoughnessMap;
                        mat.clearcoatNormalMap = null;
                        mat.ior = 1.52;
                        mat.reflectivity = 0.96;
                      }
                      mat.needsUpdate = true;
                      unit.mirrorMaps = pbrMaps;
                    } else {
                      // Graceful fallback for cross-origin images without CORS pixel access
                      tex.colorSpace = THREE.SRGBColorSpace;
                      tex.anisotropy = safeAniso;
                      tex.minFilter = THREE.LinearMipmapLinearFilter;
                      tex.needsUpdate = true;
                      unit.artworkMaterial.map = tex;
                      unit.artworkMaterial.needsUpdate = true;
                      unit.artworkTexture = tex;
                    }
                    markOneResolved();
                    resolve();
                  }, 40);
                })
            );
          },
          undefined,
          () => {
            // Keep frosted placeholder texture cleanly if image fails offline
            markOneResolved();
          }
        );
      }

      if (!disableShadows) {
        renderer.shadowMap.needsUpdate = true;
      }
      requestRender();
    };

    let lastAutoTransitionMs = 0;
    let lastControlDistance = 8.0;
    let preferredZoomProductId: string | null = null;
    const activeTouchPoints = new Map<number, { x: number; y: number }>();

    const startIntroIfWaiting = () => {
      if (introPhase !== 'waiting' || selectedIdRef.current) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const overviewPose = computeOverviewCamera(
        displayUnits.map((u) => u.slot),
        w / h
      );
      if (reducedMotion) {
        camera.position.set(overviewPose.position.x, overviewPose.position.y, overviewPose.position.z);
        controls.target.set(overviewPose.target.x, overviewPose.target.y, overviewPose.target.z);
        controls.update();
        introPhase = 'done';
        transitionGoal = null;
        lastTickMs = performance.now();
        requestRender();
      } else {
        // Yield one animation frame so FogHelloIntro unmounts its blur layer before zoom begins
        introPhase = 'zoom';
        transitionGoal = overviewPose;
        lastAutoTransitionMs = performance.now();
        lastTickMs = performance.now();
        window.requestAnimationFrame(() => {
          if (disposed || introPhase !== 'zoom') return;
          lastTickMs = performance.now();
          requestRender();
        });
      }
    };

    const transitionToSelected = (id: string | null) => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const aspect = w / h;
      const slots = displayUnits.map((u) => u.slot);
      lastAutoTransitionMs = performance.now();
      preferredZoomProductId = null;
      introPhase = 'done';
      introDriftStartPose = null;
      if (hoveredProductId) {
        hoveredProductId = null;
        renderer.domElement.style.cursor = 'grab';
        onHoverRef.current(null);
      }
      const overviewPose = computeOverviewCamera(slots, aspect);
      const overviewDist = computePoseDistance(overviewPose);
      const maxOverviewDist = computeMaxOverviewDistance(overviewPose, aspect);
      if (id) {
        const found = displayUnits.find((u) => u.productId === id);
        if (found) {
          const focusPose = computeProductFocusCamera(found.slot, aspect, inspectYawRef.current);
          const focusDist = computePoseDistance(focusPose);
          transitionGoal = focusPose;
          // Prevent clipping right against the glass while keeping ultra-close detail crisp
          controls.minDistance = 2.25;
          // Allow natural zoom-out back to overview, strictly capped so edges never look cropped!
          controls.maxDistance = Math.min(maxOverviewDist, Math.max(focusDist * 1.56, overviewDist * 0.96));
          controls.minAzimuthAngle = -MAX_FOCUS_AZIMUTH_RAD;
          controls.maxAzimuthAngle = MAX_FOCUS_AZIMUTH_RAD;
          requestRender();
          return;
        }
      }
      transitionGoal = overviewPose;
      controls.minDistance = 3.2;
      controls.maxDistance = maxOverviewDist;
      controls.minAzimuthAngle = -MAX_OVERVIEW_AZIMUTH_RAD;
      controls.maxAzimuthAngle = MAX_OVERVIEW_AZIMUTH_RAD;
      requestRender();
    };

    const updateSizes = (sizes: Record<string, MirrorSizeId>) => {
      let anyChanged = false;
      for (const unit of displayUnits) {
        const sizeId = sizes[unit.productId] ?? DEFAULT_DISPLAY_SIZE_ID;
        const nextAp = getFrameDimensionsForSize(sizeId).aperture;
        if (Math.abs(unit.targetAperture - nextAp) > 0.0005) {
          unit.targetAperture = nextAp;
          anyChanged = true;
        }
      }
      if (anyChanged) requestRender();
    };

    const orbitToInspectAngle = (angleRad: number) => {
      const activeSel = selectedIdRef.current;
      if (!activeSel) return;
      const found = displayUnits.find((u) => u.productId === activeSel);
      if (!found) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      transitionGoal = computeProductFocusCamera(found.slot, w / h, angleRad);
      requestRender();
    };

    const handleResize = () => {
      if (disposed || !container) return;
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(240, container.clientHeight);
      viewW = w;
      viewH = h;
      viewAspect = w / h;
      camera.aspect = viewAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(computeSafeDpr());
      if (!selectedIdRef.current) {
        const pose = computeOverviewCamera(cachedSlots, viewAspect);
        const maxOverviewDist = computeMaxOverviewDistance(pose, viewAspect);
        controls.maxDistance = maxOverviewDist;
        if (introPhase === 'waiting') {
          camera.position.set(
            pose.position.x,
            pose.position.y + 0.14,
            maxOverviewDist - 0.05
          );
          controls.target.set(pose.target.x, pose.target.y, pose.target.z);
          controls.update();
        } else if (transitionGoal) {
          transitionGoal = pose;
        } else if (introPhase !== 'drift') {
          camera.position.set(pose.position.x, pose.position.y, pose.position.z);
          controls.target.set(pose.target.x, pose.target.y, pose.target.z);
          controls.update();
        }
      } else {
        const overviewPose = computeOverviewCamera(cachedSlots, viewAspect);
        const maxOverviewDist = computeMaxOverviewDistance(overviewPose, viewAspect);
        const found = displayUnits.find((u) => u.productId === selectedIdRef.current);
        if (found) {
          const focusPose = computeProductFocusCamera(found.slot, w / h, inspectYawRef.current);
          const focusDist = computePoseDistance(focusPose);
          controls.maxDistance = Math.min(
            maxOverviewDist,
            Math.max(focusDist * 1.56, computePoseDistance(overviewPose) * 0.96)
          );
          if (transitionGoal) {
            transitionGoal = focusPose;
          }
        }
      }
      requestRender();
    };

    // Initial scene population & uncropped intro start position (visible right behind fog intro!)
    rebuildProducts(productsRef.current);
    const initialAspect = initW / initH;
    const initialPose = computeOverviewCamera(
      displayUnits.map((u) => u.slot),
      initialAspect
    );
    const initialMaxDist = computeMaxOverviewDistance(initialPose, initialAspect);
    controls.maxDistance = initialMaxDist;
    if (!selectedIdRef.current && !reducedMotion) {
      camera.position.set(
        initialPose.position.x,
        initialPose.position.y + 0.14,
        initialMaxDist - 0.05
      );
      if (introActiveRef.current) {
        introPhase = 'zoom';
        transitionGoal = initialPose;
        lastAutoTransitionMs = performance.now();
      } else {
        introPhase = 'waiting';
      }
    } else {
      camera.position.set(
        initialPose.position.x,
        initialPose.position.y,
        initialPose.position.z
      );
      introPhase = 'done';
    }
    controls.target.set(
      initialPose.target.x,
      initialPose.target.y,
      initialPose.target.z
    );
    controls.update();
    lastControlDistance = camera.position.distanceTo(controls.target);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    // Helper: pick artwork closest on screen to a viewport coordinate (never zooms into blank gap!)
    const pickNearestProductToClientPoint = (clientX: number, clientY: number): string | null => {
      if (displayUnits.length === 0) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

      _pointerNdc.set(ndcX, ndcY);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const proxies = displayUnits.map((u) => u.hitProxy);
      const directHits = _raycaster.intersectObjects(proxies, false);
      if (directHits.length > 0) {
        return String(directHits[0].object.userData.productId || '') || null;
      }

      // Otherwise choose the artwork whose projected center is closest to the pointer/pinch point
      let bestId: string | null = null;
      let bestDistSq = Infinity;
      for (const unit of displayUnits) {
        _projVec.set(
          unit.slot.focusTarget.x,
          unit.slot.focusTarget.y,
          unit.slot.focusTarget.z
        );
        _projVec.project(camera);
        const dx = _projVec.x - ndcX;
        const dy = _projVec.y - ndcY;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestId = unit.productId;
        }
      }
      return bestId;
    };

    let isPointerActive = false;

    const isAutoTransitionProtected = () => {
      if (!transitionGoal || introPhase !== 'done') return false;
      const elapsed = performance.now() - lastAutoTransitionMs;
      if (autoReturnActive && elapsed < AUTO_ZOOM_COOLDOWN_MS) return true;
      return !isPointerActive && elapsed < 550;
    };

    // Cancel scripted intro zoom/drift permanently whenever the user grabs/scrolls manually
    const onControlStart = () => {
      if (isAutoTransitionProtected()) {
        return;
      }
      autoReturnActive = false;
      transitionGoal = null;
      introPhase = 'done';
      introDriftStartPose = null;
      lastControlDistance = camera.position.distanceTo(controls.target);
    };

    const onControlChange = () => {
      if (isUpdatingControls) return;
      // Guarantee camera always stays strictly in front of the gallery wall (never exposes rear)
      if (camera.position.z < 0.45) {
        camera.position.z = 0.45;
      }
      const dist = camera.position.distanceTo(controls.target);
      const delta = dist - lastControlDistance;
      lastControlDistance = dist;

      // Only evaluate smart zoom steering & continuous focus/overview handoff during user motion
      // Uses cached viewAspect & cachedSlots (zero forced DOM layout reflow or array alloc on pinch/wheel ticks!)
      if (!transitionGoal && displayUnits.length > 0 && Math.abs(delta) > 0.002) {
        const aspect = viewAspect;
        const slots = cachedSlots;
        const nowMs = performance.now();
        const activeSel = selectedIdRef.current;

        if (!activeSel && delta < -0.008) {
          // Overview + zooming IN -> gently steer directly toward the artwork (never center gap!)
          const overviewPose = computeOverviewCamera(slots, aspect);
          const overviewDist = computePoseDistance(overviewPose);
          const targetSlot = pickZoomTargetSlot(
            slots,
            preferredZoomProductId || hoveredProductId,
            camera.position
          );
          if (targetSlot) {
            preferredZoomProductId = targetSlot.productId;
            const progress = computeZoomSteerFactor(dist, overviewDist);
            const steer = 0.16 + 0.22 * progress;
            controls.target.x += (targetSlot.focusTarget.x - controls.target.x) * steer;
            controls.target.y += (targetSlot.focusTarget.y - controls.target.y) * steer;
            controls.target.z += (targetSlot.focusTarget.z - controls.target.z) * steer;
            // Sync distance after lateral target steering so the next tick reads pure zoom direction
            lastControlDistance = camera.position.distanceTo(controls.target);

            if (
              shouldAutoFocusOnZoomIn({
                distance: dist,
                overviewDistance: overviewDist,
                selectedProductId: null,
                zoomingIn: true,
                nowMs,
                lastAutoTransitionMs,
              })
            ) {
              lastAutoTransitionMs = nowMs;
              preferredZoomProductId = null;
              onSelectRef.current(targetSlot.productId);
            }
          }
        } else if (!activeSel && delta > 0) {
          // Overview + zooming OUT (covers BOTH mobile two-finger pinch-out & desktop wheel-out!)
          // Smoothly pull target and camera X back to the exact centralized Studio Overview pose
          preferredZoomProductId = null;
          const overviewPose = computeOverviewCamera(slots, aspect);
          const overviewDist = computePoseDistance(overviewPose);
          const recenter = computeOverviewRecenterFactor(dist, overviewDist);
          controls.target.x += (overviewPose.target.x - controls.target.x) * recenter;
          controls.target.y += (overviewPose.target.y - controls.target.y) * recenter;
          controls.target.z += (overviewPose.target.z - controls.target.z) * recenter;
          if (dist >= overviewDist * 0.85) {
            const camRecenter = recenter * 0.55;
            camera.position.x += (overviewPose.position.x - camera.position.x) * camRecenter;
            camera.position.y += (overviewPose.position.y - camera.position.y) * camRecenter;
          }
          lastControlDistance = camera.position.distanceTo(controls.target);
        } else if (activeSel && delta > 0.008) {
          // Focused on an artwork + zooming OUT -> smoothly return to full centralized Studio Overview!
          const found = displayUnits.find((u) => u.productId === activeSel);
          if (found) {
            const focusPose = computeProductFocusCamera(found.slot, aspect);
            const focusDist = computePoseDistance(focusPose);
            if (
              shouldAutoReturnOnZoomOut({
                distance: dist,
                focusDistance: focusDist,
                selectedProductId: activeSel,
                zoomingOut: true,
                nowMs,
                lastAutoTransitionMs,
              })
            ) {
              lastAutoTransitionMs = nowMs;
              preferredZoomProductId = null;
              autoReturnActive = true;
              const overviewPose = computeOverviewCamera(slots, aspect);
              transitionGoal = overviewPose;
              controls.minDistance = 3.2;
              controls.maxDistance = computeMaxOverviewDistance(overviewPose, aspect);
              controls.minAzimuthAngle = -MAX_OVERVIEW_AZIMUTH_RAD;
              controls.maxAzimuthAngle = MAX_OVERVIEW_AZIMUTH_RAD;
              onSelectRef.current(null);
            }
          }
        }
      }

      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Pointer hover + tap/click selection (throttled raycasts on proxy boxes)
    let pointerDownX = 0;
    let pointerDownY = 0;
    let pointerMoved = false;
    let lastHoverCheckMs = 0;

    const updateNdcFromEvent = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickProductId = (e: PointerEvent): string | null => {
      updateNdcFromEvent(e);
      _raycaster.setFromCamera(_pointerNdc, camera);
      const proxies = displayUnits.map((u) => u.hitProxy);
      const hits = _raycaster.intersectObjects(proxies, false);
      if (hits.length === 0) return null;
      return String(hits[0].object.userData.productId || '') || null;
    };

    let initialPinchDist: number | null = null;
    let hadPinchGesture = false;
    let orbitReported = false;
    let zoomReported = false;

    const settlePinchReleaseToOverviewCenter = () => {
      if (selectedIdRef.current || cachedSlots.length === 0) return;
      const overviewPose = computeOverviewCamera(cachedSlots, viewAspect);
      const overviewDist = computePoseDistance(overviewPose);
      const dist = camera.position.distanceTo(controls.target);
      const targetOffset = Math.hypot(
        controls.target.x - overviewPose.target.x,
        controls.target.y - overviewPose.target.y
      );
      const camOffset = Math.abs(camera.position.x - overviewPose.position.x);
      if (dist >= overviewDist * 0.88 && (targetOffset > 0.08 || camOffset > 0.35)) {
        autoReturnActive = true;
        lastAutoTransitionMs = performance.now();
        transitionGoal = overviewPose;
        requestRender();
      }
    };

    const onWheel = (e: WheelEvent) => {
      // Absorb trailing wheel momentum right after an auto-focus/auto-return animation begins
      if (transitionGoal && introPhase === 'done' && performance.now() - lastAutoTransitionMs < 550) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (introActiveRef.current && isActiveRef.current && !zoomReported && Math.abs(e.deltaY) > 4) {
        zoomReported = true;
        onUserInteractRef.current?.('zoom');
      }

      // Any manual zoom permanently cancels the intro zoom/drift sequence
      if (introPhase !== 'done') {
        introPhase = 'done';
        introDriftStartPose = null;
        transitionGoal = null;
      }

      if (!selectedIdRef.current && e.deltaY < 0) {
        if (!preferredZoomProductId) {
          preferredZoomProductId = pickNearestProductToClientPoint(e.clientX, e.clientY);
        } else if (hoveredProductId && hoveredProductId !== preferredZoomProductId) {
          preferredZoomProductId = hoveredProductId;
        }
      } else if (!selectedIdRef.current && e.deltaY > 0) {
        // Gently ease target back toward overview center when zooming back out inside overview
        preferredZoomProductId = null;
        const overviewPose = computeOverviewCamera(cachedSlots, viewAspect);
        const overviewDist = computePoseDistance(overviewPose);
        const dist = camera.position.distanceTo(controls.target);
        const recenter = computeOverviewRecenterFactor(dist, overviewDist);
        controls.target.x += (overviewPose.target.x - controls.target.x) * recenter;
        controls.target.y += (overviewPose.target.y - controls.target.y) * recenter;
        controls.target.z += (overviewPose.target.z - controls.target.z) * recenter;
        lastControlDistance = camera.position.distanceTo(controls.target);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const wasActiveTouch = activeTouchPoints.size > 0;
      isPointerActive = true;
      introPhase = 'done';
      introDriftStartPose = null;
      if (!(autoReturnActive && performance.now() - lastAutoTransitionMs < AUTO_ZOOM_COOLDOWN_MS)) {
        autoReturnActive = false;
        transitionGoal = null;
      }
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      pointerMoved = false;
      if (e.pointerType === 'touch') {
        if (!wasActiveTouch) {
          hadPinchGesture = false;
        }
        activeTouchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activeTouchPoints.size === 2) {
          hadPinchGesture = true;
          const pts = Array.from(activeTouchPoints.values());
          initialPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (!selectedIdRef.current) {
            const midX = (pts[0].x + pts[1].x) * 0.5;
            const midY = (pts[0].y + pts[1].y) * 0.5;
            preferredZoomProductId = pickNearestProductToClientPoint(midX, midY);
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const dragDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dragDist > 7) {
        pointerMoved = true;
      }
      if (e.pointerType === 'touch') {
        if (activeTouchPoints.has(e.pointerId)) {
          activeTouchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        if (
          introActiveRef.current &&
          isActiveRef.current &&
          activeTouchPoints.size === 2 &&
          initialPinchDist !== null &&
          !zoomReported
        ) {
          const pts = Array.from(activeTouchPoints.values());
          const curPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (Math.abs(curPinchDist - initialPinchDist) > 18) {
            zoomReported = true;
            onUserInteractRef.current?.('zoom');
          }
        } else if (
          introActiveRef.current &&
          isActiveRef.current &&
          isPointerActive &&
          activeTouchPoints.size === 1 &&
          dragDist > 22 &&
          !orbitReported
        ) {
          orbitReported = true;
          onUserInteractRef.current?.('orbit');
        }
        return;
      }
      if (
        introActiveRef.current &&
        isActiveRef.current &&
        isPointerActive &&
        dragDist > 22 &&
        !orbitReported
      ) {
        orbitReported = true;
        onUserInteractRef.current?.('orbit');
      }
      const now = performance.now();
      if (now - lastHoverCheckMs < 48) return;
      lastHoverCheckMs = now;

      const hitId = pickProductId(e);
      if (hitId !== hoveredProductId) {
        hoveredProductId = hitId;
        renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
        onHoverRef.current(hitId);
        requestRender();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasPinch = hadPinchGesture;
      if (e.pointerType === 'touch') {
        activeTouchPoints.delete(e.pointerId);
        if (activeTouchPoints.size < 2) {
          initialPinchDist = null;
        }
        isPointerActive = activeTouchPoints.size > 0;
        if (activeTouchPoints.size === 0) {
          hadPinchGesture = false;
          if (wasPinch) {
            settlePinchReleaseToOverviewCenter();
          }
        }
      } else {
        isPointerActive = false;
      }
      if (pointerMoved || wasPinch) return;
      const hitId = pickProductId(e);
      if (hitId) {
        onSelectRef.current(hitId);
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      const wasPinch = hadPinchGesture;
      activeTouchPoints.delete(e.pointerId);
      if (activeTouchPoints.size < 2) {
        initialPinchDist = null;
      }
      isPointerActive = activeTouchPoints.size > 0;
      if (activeTouchPoints.size === 0) {
        hadPinchGesture = false;
        if (wasPinch) {
          settlePinchReleaseToOverviewCenter();
        }
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      onFallbackRef.current();
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false, capture: true });
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    window.addEventListener('resize', handleResize);

    sceneControlRef.current = {
      rebuildProducts,
      transitionToSelected,
      updateSizes,
      orbitToInspectAngle,
      startIntroIfWaiting,
      triggerRender: requestRender,
      handleResize,
    };

    return () => {
      disposed = true;
      sceneControlRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('wheel', onWheel, { capture: true });
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      for (const u of displayUnits) {
        u.dispose();
      }
      if (envHandle) envHandle.dispose();
      textures.dispose();
      mirrorEnvTarget.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update products dynamically inside the SAME persistent scene without remounting
  useEffect(() => {
    sceneControlRef.current?.rebuildProducts(products);
  }, [products]);

  // Start one-time max-distance intro zoom + 5s drift right when the fog intro clears
  useEffect(() => {
    if (introActive) {
      sceneControlRef.current?.startIntroIfWaiting();
    }
  }, [introActive]);

  // Animate camera smoothly whenever selected product changes or reset is triggered (skip initial mount!)
  useEffect(() => {
    if (!hasInitializedSelectionRef.current) {
      hasInitializedSelectionRef.current = true;
      return;
    }
    sceneControlRef.current?.transitionToSelected(selectedProductId);
  }, [selectedProductId, resetSignal]);

  // Smoothly resize mirror surface aperture (keeping frame moulding width & depth fixed!)
  useEffect(() => {
    sceneControlRef.current?.updateSizes(sizeByProductId);
  }, [sizeByProductId]);

  // Smoothly orbit camera across front/limited side angles when adjusting View Angle slider
  useEffect(() => {
    sceneControlRef.current?.orbitToInspectAngle(inspectYawRad);
  }, [inspectYawRad]);

  // Resume rendering cleanly when returning to Home view
  useEffect(() => {
    if (isActive) {
      sceneControlRef.current?.handleResize();
      sceneControlRef.current?.triggerRender();
    }
  }, [isActive]);

  return (
    <div
      ref={mountRef}
      data-testid="studio-3d-canvas-container"
      className="w-full h-full"
    />
  );
};
