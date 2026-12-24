import * as THREE from 'three';
import type { Product } from '../types';
import {
  DEFAULT_DISPLAY_SIZE_ID,
  FRAME_BORDER_WIDTH,
  FRAME_DEPTH,
  FRAME_EDGE_BEVEL,
  FRAME_GLASS_RECESS,
  FRAME_PIN_EDGE_OFFSET,
  FRAME_PIN_RADIUS,
  FRAME_PIN_Z,
  FRAME_SIDE_SEAM_Z,
  getFrameDimensionsForSize,
  writeMiterBarPositions,
} from './frameSpec';
import {
  STUDIO_WALL_CENTER_Y,
  STUDIO_WALL_Z,
  type StudioProductSlot,
} from './layout';
import {
  createArtworkPlaceholderTexture,
  createDewArtFuturisticSignTextures,
  createFloatingShiningLabelTextures,
  type StudioTextureSet,
} from './textures';
import type { DetectedDewDrop, MirrorSurfaceMaps } from './mirrorPbr';

export interface ProductDisplayUnit {
  productId: string;
  product: Product;
  slot: StudioProductSlot;
  root: THREE.Group;
  /** Backwards-compatible reference to the frame assembly group (stays flush on wall). */
  inspectPivot: THREE.Group;
  /** Invisible simplified proxy mesh on layer 1 for fast raycasting. */
  hitProxy: THREE.Mesh;
  artworkMaterial: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  glassMaterial: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  bevelMaterial: THREE.MeshStandardMaterial;
  artworkTexture: THREE.Texture;
  mirrorMaps: MirrorSurfaceMaps | null;
  placardMaterial: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  hoverRingMaterial: THREE.MeshBasicMaterial;
  focusHaloMaterial: THREE.MeshBasicMaterial;
  topFrameSheenMaterial: THREE.MeshBasicMaterial;
  profileGlassReflMaterial: THREE.MeshBasicMaterial;
  innerEdgeShadowMaterial: THREE.MeshBasicMaterial;
  /** Current animated visible mirror opening size in studio units. */
  currentAperture: number;
  /** Target visible mirror opening size driven by selected size option (8×8 / 12×12 / 16×16). */
  targetAperture: number;
  /** Updates all geometry positions in-place keeping frame border width & depth 100% constant. */
  applyAperture: (aperture: number) => void;
  /** Places real 3D raised water beads directly over the artwork's detected liquid drops. */
  setDetectedDrops: (drops: DetectedDewDrop[]) => void;
  targetRotationY: number;
  currentInspectYaw: number;
  dispose: () => void;
}

export interface StudioEnvironmentHandles {
  group: THREE.Group;
  wallLightPools: THREE.MeshBasicMaterial[];
  spotLensMaterials: THREE.MeshBasicMaterial[];
  trackSpotLights: THREE.SpotLight[];
  trackLightBeams: THREE.MeshBasicMaterial[];
  dewSignHaloMat: THREE.MeshBasicMaterial | null;
  dewSignPointLight: THREE.PointLight | null;
  dispose: () => void;
}

/**
 * Builds the continuous, minimal white-and-grey architectural gallery wall studio:
 * flat matte plaster exhibition wall at z = 0 for flush wall-mounted mirrors,
 * crisp shadow-gap baseboard, honed concrete floor, and flanking gallery pilasters.
 */
export function buildArchitecturalStudio(
  textures: StudioTextureSet,
  productCount: number,
  disableShadows: boolean,
  lightweightMode = false,
  artworkXs?: number[],
  maxAnisotropy = 4
): StudioEnvironmentHandles {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const wallLightPools: THREE.MeshBasicMaterial[] = [];
  const spotLensMaterials: THREE.MeshBasicMaterial[] = [];
  const trackSpotLights: THREE.SpotLight[] = [];
  const trackLightBeams: THREE.MeshBasicMaterial[] = [];

  const wallWidth = Math.max(76, productCount * 6.0 + 56);
  const floorY = -0.38;
  const wallTopY = 22.0;
  const wallHeight = wallTopY - floorY;
  const resolvedArtworkXs =
    artworkXs && artworkXs.length > 0
      ? artworkXs
      : productCount === 2
        ? [-1.95, 1.95]
        : [0];

  const minArtX = Math.min(...resolvedArtworkXs);
  const maxArtX = Math.max(...resolvedArtworkXs);
  const railCenterX = (minArtX + maxArtX) * 0.5;

  // 1. Seamless warm honed pale concrete gallery floor meeting the full-height wall at floorY
  const floorGeo = new THREE.PlaneGeometry(wallWidth + 28, 56);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xe4e3de,
    map: textures.floorColor,
    roughnessMap: textures.floorRoughness,
    roughness: 0.62,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, floorY, 28);
  floor.receiveShadow = !disableShadows;
  group.add(floor);
  disposables.push(floorGeo, floorMat);

  // 2. Full-height warm alabaster off-white plaster gallery wall (low envMapIntensity keeps window shadows crisp)
  const wallGeo = new THREE.PlaneGeometry(wallWidth, wallHeight);
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf4f3ef,
    map: textures.plasterColor,
    roughnessMap: textures.plasterRoughness,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const wall = new THREE.Mesh(wallGeo, wallMat);
  wall.position.set(0, floorY + wallHeight * 0.5, STUDIO_WALL_Z);
  wall.receiveShadow = !disableShadows;
  group.add(wall);
  disposables.push(wallGeo, wallMat);

  // 3. Clean white stepped architectural baseboard molding & delicate hairline reveals
  const baseboardH = 0.18;
  const baseboardGeo = new THREE.BoxGeometry(wallWidth, baseboardH, 0.032);
  const baseboardMat = new THREE.MeshStandardMaterial({
    color: 0xeae9e5,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const baseboard = new THREE.Mesh(baseboardGeo, baseboardMat);
  baseboard.position.set(0, floorY + baseboardH * 0.5, STUDIO_WALL_Z + 0.016);
  baseboard.receiveShadow = !disableShadows;
  group.add(baseboard);
  disposables.push(baseboardGeo, baseboardMat);

  // Stepped upper lip cap molding along the top of the baseboard
  const baseboardCapGeo = new THREE.BoxGeometry(wallWidth, 0.028, 0.042);
  const baseboardCap = new THREE.Mesh(baseboardCapGeo, baseboardMat);
  baseboardCap.position.set(0, floorY + baseboardH - 0.008, STUDIO_WALL_Z + 0.021);
  baseboardCap.receiveShadow = !disableShadows;
  group.add(baseboardCap);
  disposables.push(baseboardCapGeo);

  // Delicate hairline warm-grey reveal lines above & mid-profile on baseboard
  const revealLineGeo = new THREE.PlaneGeometry(wallWidth, 0.012);
  const revealLineMat = new THREE.MeshBasicMaterial({
    color: 0x9c9b96,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const revealLine = new THREE.Mesh(revealLineGeo, revealLineMat);
  revealLine.position.set(0, floorY + baseboardH + 0.006, STUDIO_WALL_Z + 0.004);
  const midTrimLine = new THREE.Mesh(revealLineGeo, revealLineMat);
  midTrimLine.position.set(0, floorY + baseboardH * 0.58, STUDIO_WALL_Z + 0.033);
  group.add(revealLine, midTrimLine);
  disposables.push(revealLineGeo, revealLineMat);

  // Subtle floor-to-baseboard contact meeting shadow line
  const floorSeamGeo = new THREE.PlaneGeometry(wallWidth, 0.068);
  const floorSeamMat = new THREE.MeshBasicMaterial({
    color: 0x62605b,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const floorSeam = new THREE.Mesh(floorSeamGeo, floorSeamMat);
  floorSeam.rotation.x = -Math.PI / 2;
  floorSeam.position.set(0, floorY + 0.003, 0.036);
  group.add(floorSeam);
  disposables.push(floorSeamGeo, floorSeamMat);

  // 4. Photo-matched soft architectural window shadow overlay on the wall & floor
  //    (removes misaligned off-screen gobo boxes so diagonal shafts, upper-right shade,
  //    and center vertical mullion align identically to the reference photo with ZERO double-shadowing!
  //    Physical 3D frames, picture light bars & mount blocks still cast real soft shadows from keyLight.)
  const wallSunGeo = new THREE.PlaneGeometry(11.2, 6.6);
  const wallSunMat = new THREE.MeshBasicMaterial({
    map: textures.leftSunlightOverlay,
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.NormalBlending,
    depthWrite: false,
  });
  const wallSunMesh = new THREE.Mesh(wallSunGeo, wallSunMat);
  wallSunMesh.position.set(railCenterX, floorY + 3.3, STUDIO_WALL_Z + 0.0012);
  group.add(wallSunMesh);
  disposables.push(wallSunGeo, wallSunMat);

  // Seamless dedicated floor continuation (16m wide × 18m deep starting exactly at z=0 baseboard)
  // feathers smoothly to zero alpha before camera distance so zero cropped edge appears on phones.
  const floorSunGeo = new THREE.PlaneGeometry(16.0, 18.0);
  const floorSunMat = new THREE.MeshBasicMaterial({
    map: textures.floorSunlightOverlay,
    color: 0xffffff,
    transparent: true,
    opacity: 0.94,
    blending: THREE.NormalBlending,
    depthWrite: false,
  });
  const floorSunMesh = new THREE.Mesh(floorSunGeo, floorSunMat);
  floorSunMesh.rotation.x = -Math.PI / 2;
  floorSunMesh.position.set(railCenterX, floorY + 0.0024, 9.0);
  group.add(floorSunMesh);
  disposables.push(floorSunGeo, floorSunMat);

  // Delicate diagonal sunlight shafts streaming softly from upper-left window
  const sunBeamGeo1 = new THREE.PlaneGeometry(13.2, 4.4);
  const sunBeamMat1 = new THREE.MeshBasicMaterial({
    map: textures.diagonalSunbeam,
    color: 0xf6f7f9,
    transparent: true,
    opacity: 0.012,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sunBeam1 = new THREE.Mesh(sunBeamGeo1, sunBeamMat1);
  sunBeam1.rotation.set(-0.04, -0.08, -0.39);
  sunBeam1.position.set(railCenterX - 0.2, 2.28, 0.58);
  sunBeam1.renderOrder = 6;
  group.add(sunBeam1);

  const sunBeamGeo2 = new THREE.PlaneGeometry(14.0, 4.8);
  const sunBeamMat2 = new THREE.MeshBasicMaterial({
    map: textures.diagonalSunbeam,
    color: 0xf5f6f8,
    transparent: true,
    opacity: 0.008,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sunBeam2 = new THREE.Mesh(sunBeamGeo2, sunBeamMat2);
  sunBeam2.rotation.set(-0.06, -0.11, -0.42);
  sunBeam2.position.set(railCenterX + 0.35, 1.92, 1.48);
  sunBeam2.renderOrder = 6;
  group.add(sunBeam2);
  disposables.push(sunBeamGeo1, sunBeamMat1, sunBeamGeo2, sunBeamMat2);

  // 5. Two minimal matte-charcoal linear picture lights with prominent centered wall mounting blocks
  const fixtureY = 2.63;
  const fixtureZ = 0.34;
  const barW = 1.32;
  const barH = 0.036;
  const barD = 0.056;

  const profileBodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e1f22,
    roughness: 0.44,
    metalness: 0.42,
    envMapIntensity: 0.55,
  });
  const profileCapMat = new THREE.MeshStandardMaterial({
    color: 0x383a3e,
    roughness: 0.36,
    metalness: 0.62,
    envMapIntensity: 0.65,
  });
  const profileBaffleMat = new THREE.MeshStandardMaterial({
    color: 0x101113,
    roughness: 0.64,
    metalness: 0.22,
  });
  disposables.push(profileBodyMat, profileCapMat, profileBaffleMat);

  const barBodyGeo = new THREE.BoxGeometry(barW, barH, barD);
  const endCapGeo = new THREE.BoxGeometry(0.11, barH + 0.008, barD + 0.006);
  const baffleGeo = new THREE.BoxGeometry(barW - 0.16, 0.007, barD - 0.012);
  const diffuserGeo = new THREE.PlaneGeometry(barW - 0.18, 0.028);
  const frontLedGeo = new THREE.PlaneGeometry(barW - 0.18, 0.011);
  const ledGlowGeo = new THREE.PlaneGeometry(barW - 0.02, 0.20);
  const mountPlateGeo = new THREE.BoxGeometry(0.38, 0.115, 0.052);
  const armGeo = new THREE.BoxGeometry(0.08, 0.026, fixtureZ - 0.02);
  const beamSheetGeo = new THREE.PlaneGeometry(1.44, 0.88);
  const coneGeo = new THREE.PlaneGeometry(2.65, 2.35);
  disposables.push(
    barBodyGeo,
    endCapGeo,
    baffleGeo,
    diffuserGeo,
    frontLedGeo,
    ledGlowGeo,
    mountPlateGeo,
    armGeo,
    beamSheetGeo,
    coneGeo
  );

  for (const ax of resolvedArtworkXs) {
    const fixture = new THREE.Group();
    fixture.position.set(ax, fixtureY, 0);

    // Slim horizontal matte-charcoal linear housing bar centered closer above artwork
    const body = new THREE.Mesh(barBodyGeo, profileBodyMat);
    body.position.set(0, 0, fixtureZ);
    body.castShadow = !disableShadows;
    fixture.add(body);

    // Stepped gunmetal outer end-caps matching reference silhouette
    const capL = new THREE.Mesh(endCapGeo, profileCapMat);
    capL.position.set(-(barW * 0.5 - 0.04), -0.002, fixtureZ);
    capL.castShadow = !disableShadows;
    const capR = new THREE.Mesh(endCapGeo, profileCapMat);
    capR.position.set(barW * 0.5 - 0.04, -0.002, fixtureZ);
    capR.castShadow = !disableShadows;
    fixture.add(capL, capR);

    // Recessed anti-glare dark louver baffle
    const baffle = new THREE.Mesh(baffleGeo, profileBaffleMat);
    baffle.position.set(0, -barH * 0.5 + 0.001, fixtureZ - 0.004);
    fixture.add(baffle);

    // Powered-ON crisp neutral LED diffuser strip tilted slightly toward viewer so it reads unmistakably ON
    const lensMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const diffuser = new THREE.Mesh(diffuserGeo, lensMat);
    diffuser.rotation.x = Math.PI * 0.5 + 0.14;
    diffuser.position.set(0, -barH * 0.5 - 0.005, fixtureZ + 0.006);
    fixture.add(diffuser);

    // Thin bright front LED aperture edge visible directly at eye-level
    const frontLedStrip = new THREE.Mesh(frontLedGeo, lensMat);
    frontLedStrip.position.set(0, -barH * 0.5 + 0.001, fixtureZ + barD * 0.5 + 0.001);
    fixture.add(frontLedStrip);
    spotLensMaterials.push(lensMat);
    disposables.push(lensMat);

    // Soft tight optical LED bloom right under the powered-ON bar
    const ledGlowMat = new THREE.MeshBasicMaterial({
      map: textures.trackLightBeam,
      color: 0xf6f9ff,
      transparent: true,
      opacity: 0.30,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ledGlowHalo = new THREE.Mesh(ledGlowGeo, ledGlowMat);
    ledGlowHalo.position.set(0, -barH * 0.5 - 0.088, fixtureZ + 0.008);
    ledGlowHalo.renderOrder = 6;
    fixture.add(ledGlowHalo);
    disposables.push(ledGlowMat);

    // Prominent centered rectangular matte-charcoal wall mounting block rising visibly above bar
    const mountBlock = new THREE.Mesh(mountPlateGeo, profileBodyMat);
    mountBlock.position.set(0, 0.032, STUDIO_WALL_Z + 0.026);
    mountBlock.castShadow = !disableShadows;
    fixture.add(mountBlock);

    // Centered flat horizontal arm connecting bar to wall mounting block
    const arm = new THREE.Mesh(armGeo, profileBodyMat);
    arm.position.set(0, 0, (fixtureZ - 0.02) * 0.5 + 0.01);
    arm.castShadow = !disableShadows;
    fixture.add(arm);

    // Crisp-soft physical downward volumetric LED beam curtain hitting top frame moulding & upper glass
    const beamMat = new THREE.MeshBasicMaterial({
      map: textures.trackLightBeam,
      color: 0xf8fbff,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamSheet = new THREE.Mesh(beamSheetGeo, beamMat);
    beamSheet.position.set(0, -0.44, fixtureZ * 0.56);
    beamSheet.rotation.x = -0.32;
    beamSheet.renderOrder = 5;
    fixture.add(beamSheet);
    trackLightBeams.push(beamMat);
    disposables.push(beamMat);

    group.add(fixture);

    // Crisp neutral gallery SpotLight aimed from physical LED bar down onto frame & mirror
    const spot = new THREE.SpotLight(0xfcfdff, 2.6, 6.2, Math.PI / 3.8, 0.72, 1.25);
    spot.position.set(ax, fixtureY - 0.04, fixtureZ - 0.01);
    spot.target.position.set(ax, STUDIO_WALL_CENTER_Y + 0.08, FRAME_DEPTH * 0.5);
    group.add(spot);
    group.add(spot.target);
    trackSpotLights.push(spot);

    // Additive physical linear wall scallop directly below fixture bar (preserves dark frame shadow on top!)
    const poolMat = new THREE.MeshBasicMaterial({
      map: textures.wallLightCone,
      color: 0xf8fbff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const poolMesh = new THREE.Mesh(coneGeo, poolMat);
    poolMesh.position.set(ax, 1.94, STUDIO_WALL_Z + 0.0020);
    poolMesh.renderOrder = 0;
    group.add(poolMesh);
    wallLightPools.push(poolMat);
    disposables.push(poolMat);
  }

  // 5b. Frameless crystal-clear acrylic "DEW ART" plaque with 4 prominent brushed-chrome corner standoffs
  let dewSignHaloMat: THREE.MeshBasicMaterial | null = null;
  let dewSignPointLight: THREE.PointLight | null = null;
  if (resolvedArtworkXs.length >= 1) {
    const signGroup = new THREE.Group();
    signGroup.position.set(railCenterX, 3.24, 0);

    const signW = 3.12;
    const signH = 0.78;
    const plateZ = 0.10;
    const plateDepth = 0.028;
    const signTex = createDewArtFuturisticSignTextures(maxAnisotropy);

    // Hidden halo handle (kept for StudioEnvironmentHandles API compatibility)
    const haloGeo = new THREE.PlaneGeometry(signW, signH);
    dewSignHaloMat = new THREE.MeshBasicMaterial({
      map: signTex.haloMap,
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, dewSignHaloMat);
    haloMesh.position.set(0, 0, 0.004);
    haloMesh.visible = false;
    signGroup.add(haloMesh);

    // Subtle soft acrylic slab drop shadow shifted down-right onto plaster wall
    const slabShadGeo = new THREE.PlaneGeometry(signW, signH);
    const slabShadMat = new THREE.MeshBasicMaterial({
      color: 0x3b3a36,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
    });
    const slabShadMesh = new THREE.Mesh(slabShadGeo, slabShadMat);
    slabShadMesh.position.set(0.042, -0.026, 0.006);
    slabShadMesh.renderOrder = 1;
    signGroup.add(slabShadMesh);

    // Crisp wall drop shadow of the 3D lettering shifted down-right
    const signShadGeo = new THREE.PlaneGeometry(signW * 0.96, signH * 0.94);
    const signShadMat = new THREE.MeshBasicMaterial({
      map: signTex.shadowMap,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const signShadMesh = new THREE.Mesh(signShadGeo, signShadMat);
    signShadMesh.position.set(0.036, -0.024, 0.008);
    signShadMesh.renderOrder = 2;
    signGroup.add(signShadMesh);

    // Crystal-clear frameless solid acrylic slab
    const glassPlateGeo = new THREE.BoxGeometry(signW, signH, plateDepth);
    const glassPlateMat = lightweightMode
      ? new THREE.MeshStandardMaterial({
          color: 0xeeeff0,
          roughness: 0.08,
          metalness: 0.05,
          transparent: true,
          opacity: 0.11,
          depthWrite: false,
          envMapIntensity: 0.5,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xeeeff0,
          roughness: 0.06,
          metalness: 0.04,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          ior: 1.49,
          transparent: true,
          opacity: 0.11,
          depthWrite: false,
          envMapIntensity: 0.55,
        });
    const glassPlate = new THREE.Mesh(glassPlateGeo, glassPlateMat);
    glassPlate.position.set(0, 0, plateZ);
    glassPlate.renderOrder = 3;
    signGroup.add(glassPlate);

    // Delicate neutral-grey acrylic edge bevel hairline (zero dark frame or L-brackets)
    const trimMat = new THREE.MeshBasicMaterial({
      color: 0x9ea0a2,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const tThick = 0.008;
    const tDepth = plateDepth + 0.002;
    const hRailGeo = new THREE.BoxGeometry(signW + tThick * 2, tThick, tDepth);
    const vRailGeo = new THREE.BoxGeometry(tThick, signH, tDepth);
    const topRail = new THREE.Mesh(hRailGeo, trimMat);
    topRail.position.set(0, signH * 0.5 + tThick * 0.5, plateZ);
    const botRail = new THREE.Mesh(hRailGeo, trimMat);
    botRail.position.set(0, -signH * 0.5 - tThick * 0.5, plateZ);
    const leftRail = new THREE.Mesh(vRailGeo, trimMat);
    leftRail.position.set(-signW * 0.5 - tThick * 0.5, 0, plateZ);
    const rightRail = new THREE.Mesh(vRailGeo, trimMat);
    rightRail.position.set(signW * 0.5 + tThick * 0.5, 0, plateZ);
    signGroup.add(topRail, botRail, leftRail, rightRail);

    // 4 prominent brushed-chrome cylindrical corner standoff bolts with down-right wall shadows
    const boltMat = new THREE.MeshStandardMaterial({
      color: 0xc2c5c8,
      metalness: 0.88,
      roughness: 0.24,
      envMapIntensity: 1.0,
    });
    const boltCapMat = new THREE.MeshStandardMaterial({
      color: 0x9ea1a6,
      metalness: 0.90,
      roughness: 0.22,
      envMapIntensity: 1.0,
    });
    const standoffBarrelGeo = new THREE.CylinderGeometry(0.036, 0.036, plateZ, 20);
    standoffBarrelGeo.rotateX(Math.PI / 2);
    const standoffCapGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.02, 24);
    standoffCapGeo.rotateX(Math.PI / 2);
    const boltShadowGeo = new THREE.PlaneGeometry(0.14, 0.14);
    const boltShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });

    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const bx = sx * (signW * 0.5 - 0.15);
        const by = sy * (signH * 0.5 - 0.13);

        const bShadow = new THREE.Mesh(boltShadowGeo, boltShadowMat);
        bShadow.position.set(bx + 0.034, by - 0.022, 0.007);
        bShadow.renderOrder = 2;

        const barrel = new THREE.Mesh(standoffBarrelGeo, boltMat);
        barrel.position.set(bx, by, plateZ * 0.5);

        const cap = new THREE.Mesh(standoffCapGeo, boltCapMat);
        cap.position.set(bx, by, plateZ + plateDepth * 0.5 + 0.01);

        signGroup.add(bShadow, barrel, cap);
      }
    }

    // Clean raised 3D brushed-silver lettering floating proud of acrylic slab (no duplicate backEcho)
    const faceGeo = new THREE.PlaneGeometry(signW * 0.96, signH * 0.94);
    const faceMat = new THREE.MeshBasicMaterial({
      map: signTex.faceMap,
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
    });
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.set(0, 0, plateZ + plateDepth * 0.5 + 0.018);
    faceMesh.renderOrder = 5;
    signGroup.add(faceMesh);

    if (!lightweightMode) {
      dewSignPointLight = new THREE.PointLight(0xf8f8f6, 0.14, 3.0, 2);
      dewSignPointLight.position.set(railCenterX, 3.24, 0.36);
      group.add(dewSignPointLight);
    }

    group.add(signGroup);
    disposables.push(
      signTex,
      haloGeo,
      dewSignHaloMat,
      slabShadGeo,
      slabShadMat,
      signShadGeo,
      signShadMat,
      glassPlateGeo,
      glassPlateMat,
      trimMat,
      hRailGeo,
      vRailGeo,
      boltMat,
      boltCapMat,
      standoffBarrelGeo,
      standoffCapGeo,
      boltShadowGeo,
      boltShadowMat,
      faceGeo,
      faceMat
    );
  }

  return {
    group,
    wallLightPools,
    spotLensMaterials,
    trackSpotLights,
    trackLightBeams,
    dewSignHaloMat,
    dewSignPointLight,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * Helper to create one exact 45° mitered bar BufferGeometry with flat face normals.
 */
function createMiterBarGeometry(barIndex: 0 | 1 | 2 | 3, aperture: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(36 * 3); // 6 quads × 2 tris × 3 verts × 3 floats
  writeMiterBarPositions(positions, barIndex, aperture, FRAME_BORDER_WIDTH, FRAME_DEPTH);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds one wall-mounted frosted mirror artwork faithful to the 4 reference photos:
 * - 4 exact 45° mitered flat-face satin-black moulding bars (constant width & depth)
 * - Outer front micro-chamfer specular catch edge
 * - Fine outer side-wall longitudinal parting seam line
 * - 4 tiny metallic corner brad pins near upper & lower rear side edges
 * - Crisp diagonal 45° front corner miter joint lines
 * - Recessed silvered fogged-and-clear mirror surface & optical front glass plane
 * - Smooth zero-distortion aperture resizing across 8×8, 12×12, and 16×16 inches
 * - Flush wall mounting at z = 0 (zero pedestals, zero rear hardware exposed)
 */
export function buildProductDisplayUnit(
  product: Product,
  slot: StudioProductSlot,
  textures: StudioTextureSet,
  maxAnisotropy: number,
  disableShadows: boolean,
  lightweightMode = false,
  mirrorEnvMap?: THREE.Texture
): ProductDisplayUnit {
  const root = new THREE.Group();
  root.position.set(slot.position.x, slot.position.y, slot.position.z);
  root.rotation.y = slot.rotationY;

  const disposables: Array<{ dispose: () => void }> = [];

  const initialDims = getFrameDimensionsForSize(DEFAULT_DISPLAY_SIZE_ID);
  const initialAperture = initialDims.aperture;

  // Frame assembly group flush against studio wall at z = 0
  const frameAssembly = new THREE.Group();
  frameAssembly.position.set(0, 0, 0);
  root.add(frameAssembly);

  // 1. Clear, soft, natural directional wall cast shadow (placed IN FRONT of wallSunMesh & poolMesh)
  // Top edge stays clean & lit; right & bottom edges cast realistic depth shadow onto plaster wall.
  const dropShadowGeo = new THREE.PlaneGeometry(1, 1);
  const dropShadowMat = new THREE.MeshBasicMaterial({
    map: textures.frameDropShadow,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const dropShadow = new THREE.Mesh(dropShadowGeo, dropShadowMat);
  dropShadow.position.set(0, 0, 0.004);
  dropShadow.renderOrder = 1;
  frameAssembly.add(dropShadow);
  disposables.push(dropShadowGeo, dropShadowMat);

  // 2. Subtle warm radial focus halo directly behind frame (ramps gently when selected)
  const haloGeo = new THREE.PlaneGeometry(1, 1);
  const focusHaloMaterial = new THREE.MeshBasicMaterial({
    map: textures.focusHalo,
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const haloPlane = new THREE.Mesh(haloGeo, focusHaloMaterial);
  haloPlane.position.set(0, 0, 0.0020);
  frameAssembly.add(haloPlane);
  disposables.push(haloGeo, focusHaloMaterial);

  // 3. Soft wall-plane contact shadow lift (never draws a detached wireframe box around the frame)
  const hoverRingGeo = new THREE.PlaneGeometry(1, 1);
  const hoverRingMaterial = new THREE.MeshBasicMaterial({
    map: textures.frameDropShadow,
    color: 0x0a0d12,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const hoverShadowLift = new THREE.Mesh(hoverRingGeo, hoverRingMaterial);
  hoverShadowLift.position.set(0.012, -0.022, 0.0045);
  hoverShadowLift.renderOrder = 1;
  hoverShadowLift.visible = !lightweightMode;
  frameAssembly.add(hoverShadowLift);
  disposables.push(hoverRingGeo, hoverRingMaterial);

  // 4. Primary 4-bar 45° mitered deep matte charcoal-black frame moulding
  const frameMat = lightweightMode
    ? new THREE.MeshStandardMaterial({
        color: 0x1c1d1f,
        roughness: 0.52,
        metalness: 0.08,
        roughnessMap: textures.brushedMetalRoughness,
        envMap: mirrorEnvMap ?? null,
        envMapIntensity: 0.42,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0x1a1b1d,
        roughness: 0.48,
        metalness: 0.08,
        clearcoat: 0.16,
        clearcoatRoughness: 0.38,
        roughnessMap: textures.brushedMetalRoughness,
        envMap: mirrorEnvMap ?? null,
        envMapIntensity: 0.45,
      });
  disposables.push(frameMat);

  const barGeos: [
    THREE.BufferGeometry,
    THREE.BufferGeometry,
    THREE.BufferGeometry,
    THREE.BufferGeometry,
  ] = [
    createMiterBarGeometry(0, initialAperture),
    createMiterBarGeometry(1, initialAperture),
    createMiterBarGeometry(2, initialAperture),
    createMiterBarGeometry(3, initialAperture),
  ];
  for (const bg of barGeos) {
    const barMesh = new THREE.Mesh(bg, frameMat);
    barMesh.castShadow = !disableShadows;
    barMesh.receiveShadow = !disableShadows;
    frameAssembly.add(barMesh);
    disposables.push(bg);
  }

  // 5. Subtle outer front micro-chamfer catchlight edge
  const bevelMat = new THREE.MeshStandardMaterial({
    color: 0x353639,
    roughness: 0.42,
    metalness: 0.18,
    envMap: mirrorEnvMap ?? null,
    envMapIntensity: 0.48,
  });
  const bevelBarGeo = new THREE.PlaneGeometry(1, 1);
  const bevelTop = new THREE.Mesh(bevelBarGeo, bevelMat);
  const bevelBot = new THREE.Mesh(bevelBarGeo, bevelMat);
  const bevelLeft = new THREE.Mesh(bevelBarGeo, bevelMat);
  const bevelRight = new THREE.Mesh(bevelBarGeo, bevelMat);
  frameAssembly.add(bevelTop, bevelBot, bevelLeft, bevelRight);
  disposables.push(bevelBarGeo, bevelMat);

  // 5b. Crisp physical grazing highlight strip along top frame bar directly beneath profile light
  const topFrameSheenGeo = new THREE.PlaneGeometry(1, 1);
  const topFrameSheenMaterial = new THREE.MeshBasicMaterial({
    map: textures.topFrameSheen,
    color: 0xf6f9ff,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const topFrontSheen = new THREE.Mesh(topFrameSheenGeo, topFrameSheenMaterial);
  const topWallSheen = new THREE.Mesh(topFrameSheenGeo, topFrameSheenMaterial);
  topWallSheen.rotation.set(-Math.PI / 2, 0, Math.PI);
  const topBevelGlint = new THREE.Mesh(
    topFrameSheenGeo,
    topFrameSheenMaterial
  );
  frameAssembly.add(topFrontSheen, topWallSheen, topBevelGlint);
  disposables.push(topFrameSheenGeo, topFrameSheenMaterial);

  // 6. Crisp diagonal 45° corner miter seam hairlines on front face (photos 1 & 4)
  const miterLinePositions = new Float32Array(4 * 2 * 3); // 4 corner seams × 2 vertices
  const miterLineGeo = new THREE.BufferGeometry();
  miterLineGeo.setAttribute('position', new THREE.BufferAttribute(miterLinePositions, 3));
  const miterLineMat = new THREE.LineBasicMaterial({
    color: 0x050506,
    transparent: true,
    opacity: 0.72,
  });
  const miterLines = new THREE.LineSegments(miterLineGeo, miterLineMat);
  frameAssembly.add(miterLines);
  disposables.push(miterLineGeo, miterLineMat);

  // 7. Outer side-wall longitudinal parting seam groove (photo 2 detail)
  const sideSeamPositions = new Float32Array(4 * 2 * 3); // 4 outer side edges × 2 vertices
  const sideSeamGeo = new THREE.BufferGeometry();
  sideSeamGeo.setAttribute('position', new THREE.BufferAttribute(sideSeamPositions, 3));
  const sideSeamMat = new THREE.LineBasicMaterial({
    color: 0x060608,
    transparent: true,
    opacity: 0.68,
  });
  const sideSeams = new THREE.LineSegments(sideSeamGeo, sideSeamMat);
  frameAssembly.add(sideSeams);
  disposables.push(sideSeamGeo, sideSeamMat);

  // 8. 4 tiny flush metallic corner brad pins on left & right outer side walls (photos 1 & 2)
  const pinGeo = new THREE.CylinderGeometry(FRAME_PIN_RADIUS, FRAME_PIN_RADIUS, 0.0022, 8);
  pinGeo.rotateZ(Math.PI / 2);
  const pinMat = new THREE.MeshStandardMaterial({
    color: 0x8e9299,
    metalness: 0.85,
    roughness: 0.34,
    envMap: mirrorEnvMap ?? null,
    envMapIntensity: 1.0,
  });
  const pinTopLeft = new THREE.Mesh(pinGeo, pinMat);
  const pinBotLeft = new THREE.Mesh(pinGeo, pinMat);
  const pinTopRight = new THREE.Mesh(pinGeo, pinMat);
  const pinBotRight = new THREE.Mesh(pinGeo, pinMat);
  frameAssembly.add(pinTopLeft, pinBotLeft, pinTopRight, pinBotRight);
  disposables.push(pinGeo, pinMat);

  // 9. Recessed mirror glass artwork surface — ALWAYS full MeshPhysicalMaterial + 2048px clarity
  //    even on budget devices so portrait sharpness & mirror reflections are never downgraded!
  const glassZ = FRAME_DEPTH - FRAME_GLASS_RECESS;
  const placeholderTex = createArtworkPlaceholderTexture(product.title, maxAnisotropy);
  const artGeo = new THREE.PlaneGeometry(1, 1);
  const artworkMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: placeholderTex,
    roughness: 0.34,
    metalness: 0.88,
    clearcoat: 0.90,
    clearcoatRoughness: 0.08,
    ior: 1.52,
    reflectivity: 0.96,
    envMap: mirrorEnvMap ?? null,
    envMapIntensity: 1.02,
  });
  const artMesh = new THREE.Mesh(artGeo, artworkMaterial);
  artMesh.position.z = glassZ;
  // Keep recessed mirror portrait crisp & free of blotchy/harsh PCF frame-bar & gobo shadows;
  // delicate recessed inner-frame depth is handled cleanly by innerEdgeOverlay below.
  artMesh.receiveShadow = false;
  frameAssembly.add(artMesh);
  disposables.push(artGeo, artworkMaterial);

  // 9b. Crisp minimal warm-grey inner-rabbet contact shadow overlay
  const innerEdgeGeo = new THREE.PlaneGeometry(1, 1);
  const innerEdgeShadowMaterial = new THREE.MeshBasicMaterial({
    map: textures.mirrorInnerEdge,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const innerEdgeOverlay = new THREE.Mesh(innerEdgeGeo, innerEdgeShadowMaterial);
  innerEdgeOverlay.position.z = glassZ + 0.0008;
  innerEdgeOverlay.renderOrder = 1;
  frameAssembly.add(innerEdgeOverlay);
  disposables.push(innerEdgeGeo, innerEdgeShadowMaterial);

  // 10. Edge frost overlay kept hidden so mirror portraits stay clean edge-to-edge
  const frostGeo = new THREE.PlaneGeometry(1, 1);
  const frostMat = new THREE.MeshBasicMaterial({
    map: textures.frostBorderAlpha,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const frostOverlay = new THREE.Mesh(frostGeo, frostMat);
  frostOverlay.position.z = glassZ + 0.0014;
  frostOverlay.renderOrder = 2;
  frostOverlay.visible = false;
  frameAssembly.add(frostOverlay);
  disposables.push(frostGeo, frostMat);

  // 11. Crystal-clear low-iron front glass pane (restores real live room reflection without glare washout)
  const glassGeo = new THREE.PlaneGeometry(1, 1);
  const glassMat = lightweightMode
    ? new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.018,
        metalness: 0.24,
        transparent: true,
        opacity: 0.038,
        depthWrite: false,
        envMap: mirrorEnvMap ?? null,
        envMapIntensity: 1.05,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.014,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.014,
        ior: 1.52,
        reflectivity: 1.0,
        transparent: true,
        opacity: 0.045,
        depthWrite: false,
        envMap: mirrorEnvMap ?? null,
        envMapIntensity: 1.15,
      });
  const glassPane = new THREE.Mesh(glassGeo, glassMat);
  glassPane.position.z = glassZ + 0.0025;
  glassPane.renderOrder = 3;
  glassPane.visible = !lightweightMode;
  frameAssembly.add(glassPane);
  disposables.push(glassGeo, glassMat);

  // 11b. Subtle neutral daylight sheen across mirror glass (zero yellow cast)
  const isLeftArtwork = slot.position.x <= 0;
  const sunGlintGeo = new THREE.PlaneGeometry(1, 1);
  const sunGlintMat = new THREE.MeshBasicMaterial({
    map: textures.mirrorSunlightGlint,
    color: 0xf4f6f9,
    transparent: true,
    opacity: isLeftArtwork ? 0.020 : 0.014,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sunGlintPane = new THREE.Mesh(sunGlintGeo, sunGlintMat);
  sunGlintPane.position.z = glassZ + 0.0029;
  sunGlintPane.renderOrder = 3;
  frameAssembly.add(sunGlintPane);
  disposables.push(sunGlintGeo, sunGlintMat);

  // 11c. Physical linear reflection wash on upper mirror glass straight from turned-ON profile light above
  const profileGlassReflGeo = new THREE.PlaneGeometry(1, 1);
  const profileGlassReflMaterial = new THREE.MeshBasicMaterial({
    map: textures.trackLightBeam,
    color: 0xf6f9ff,
    transparent: true,
    opacity: 0.075,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const profileGlassRefl = new THREE.Mesh(profileGlassReflGeo, profileGlassReflMaterial);
  profileGlassRefl.position.z = glassZ + 0.0031;
  profileGlassRefl.renderOrder = 3;
  frameAssembly.add(profileGlassRefl);
  disposables.push(profileGlassReflGeo, profileGlassReflMaterial);

  // 12. Backgroundless warm matte bronze-espresso floating labels ("SOLO" / "COUPLE")
  const idLower = (product.id || '').toLowerCase();
  const titleLower = (product.title || '').toLowerCase();
  const placardSubtitle =
    idLower.includes('couple') || titleLower.includes('couple')
      ? 'COUPLE'
      : idLower.includes('single') || titleLower.includes('single') || titleLower.includes('solo')
        ? 'SOLO'
        : product.title.toUpperCase();
  const labelTex = createFloatingShiningLabelTextures(placardSubtitle, maxAnisotropy);
  const labelW = 1.72;
  const labelH = labelW * (220 / 1024);
  const placardGeo = new THREE.PlaneGeometry(labelW, labelH);

  // Crisp down-right wall shadow behind letter strokes
  const placardShadowMat = new THREE.MeshBasicMaterial({
    map: labelTex.shadowMap,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const placardShadow = new THREE.Mesh(placardGeo, placardShadowMat);
  placardShadow.position.set(0, 0, 0.011);
  placardShadow.renderOrder = 4;

  // Warm matte bronze-espresso metallic face
  const placardMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: labelTex.metalMap,
    metalness: 0.35,
    roughness: 0.52,
    envMap: mirrorEnvMap ?? null,
    envMapIntensity: 0.65,
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
  });
  const placard = new THREE.Mesh(placardGeo, placardMaterial);
  placard.position.set(0, 0, 0.0145);
  placard.renderOrder = 5;

  frameAssembly.add(placardShadow, placard);
  disposables.push(labelTex, placardGeo, placardShadowMat, placardMaterial);

  // Invisible raycast proxy box on layer 1 (scales with outer frame size)
  const proxyGeo = new THREE.BoxGeometry(1, 1, 0.14);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
  hitProxy.position.set(0, 0, FRAME_DEPTH * 0.5);
  hitProxy.layers.set(1);
  hitProxy.userData.productId = product.id;
  root.add(hitProxy);
  disposables.push(proxyGeo, proxyMat);

  // In-place geometry & element updater: keeps frame border width & depth 100% FIXED!
  const applyAperture = (aperture: number) => {
    const safeAp = Math.max(0.4, Math.min(2.4, aperture));
    const ih = safeAp * 0.5;
    const oh = ih + FRAME_BORDER_WIDTH;
    const outer = oh * 2;

    // Update the 4 exact 45° mitered bars in-place (zero allocation)
    for (let i = 0; i < 4; i += 1) {
      const posAttr = barGeos[i].getAttribute('position') as THREE.BufferAttribute;
      writeMiterBarPositions(
        posAttr.array as Float32Array,
        i as 0 | 1 | 2 | 3,
        safeAp,
        FRAME_BORDER_WIDTH,
        FRAME_DEPTH
      );
      posAttr.needsUpdate = true;
      barGeos[i].computeVertexNormals();
      barGeos[i].computeBoundingSphere();
    }

    // Update mirror glass surface & overlays strictly inside the aperture
    const innerPad = safeAp + 0.003; // tiny tuck into rebate so zero light leaks
    artMesh.scale.set(innerPad, innerPad, 1);
    innerEdgeOverlay.scale.set(safeAp + 0.001, safeAp + 0.001, 1);
    frostOverlay.scale.set(innerPad, innerPad, 1);
    glassPane.scale.set(innerPad, innerPad, 1);
    sunGlintPane.scale.set(innerPad, innerPad, 1);
    profileGlassRefl.position.set(0, ih - safeAp * 0.19, glassZ + 0.0031);
    profileGlassRefl.scale.set(safeAp * 0.96, safeAp * 0.38, 1);

    // Sub-millimeter alignment of directional wall drop shadow (fLeft=50, fTop=44, fSize=368 -> cx=234, cy=228 inside 512px)
    const shadowScale = outer * (512 / 368);
    const shadowOffsetX = (22 / 512) * shadowScale;
    const shadowOffsetY = (-28 / 512) * shadowScale;
    dropShadow.scale.set(shadowScale, shadowScale, 1);
    dropShadow.position.set(shadowOffsetX, shadowOffsetY, 0.004);
    hoverShadowLift.scale.set(shadowScale * 1.04, shadowScale * 1.04, 1);
    hoverShadowLift.position.set(shadowOffsetX + 0.014, shadowOffsetY - 0.018, 0.0045);
    haloPlane.scale.set(outer + 0.88, outer + 0.88, 1);

    // Subtle flush outer front micro-chamfer catch edge (no raised/floating outline)
    const b = FRAME_EDGE_BEVEL;
    const bZ = FRAME_DEPTH + 0.0001;
    bevelTop.position.set(0, oh - b * 0.5, bZ);
    bevelTop.scale.set(outer, b, 1);
    bevelBot.position.set(0, -oh + b * 0.5, bZ);
    bevelBot.scale.set(outer, b, 1);
    bevelLeft.position.set(-oh + b * 0.5, 0, bZ);
    bevelLeft.scale.set(b, outer, 1);
    bevelRight.position.set(oh - b * 0.5, 0, bZ);
    bevelRight.scale.set(b, outer, 1);

    // Warm overhead spotlight grazing sheen sitting cleanly ON the top front bar, top face & outer top lip
    topFrontSheen.position.set(0, oh - FRAME_BORDER_WIDTH * 0.42, FRAME_DEPTH + 0.0006);
    topFrontSheen.scale.set(outer * 0.96, FRAME_BORDER_WIDTH * 0.82, 1);
    topWallSheen.position.set(0, oh + 0.0006, FRAME_DEPTH * 0.5);
    topWallSheen.scale.set(outer * 0.96, FRAME_DEPTH, 1);
    topBevelGlint.position.set(0, oh - 0.0028, FRAME_DEPTH + 0.0009);
    topBevelGlint.scale.set(outer * 0.88, 0.0075, 1);

    // Update 4 diagonal 45° corner miter seams on front face
    const zM = FRAME_DEPTH + 0.0005;
    const mArr = miterLineGeo.getAttribute('position').array as Float32Array;
    // Top-left
    mArr[0] = -oh; mArr[1] = oh;  mArr[2] = zM;
    mArr[3] = -ih; mArr[4] = ih;  mArr[5] = zM;
    // Top-right
    mArr[6] = oh;  mArr[7] = oh;  mArr[8] = zM;
    mArr[9] = ih;  mArr[10] = ih; mArr[11] = zM;
    // Bottom-right
    mArr[12] = oh; mArr[13] = -oh; mArr[14] = zM;
    mArr[15] = ih; mArr[16] = -ih; mArr[17] = zM;
    // Bottom-left
    mArr[18] = -oh; mArr[19] = -oh; mArr[20] = zM;
    mArr[21] = -ih; mArr[22] = -ih; mArr[23] = zM;
    miterLineGeo.getAttribute('position').needsUpdate = true;

    // Update outer side-wall parting seam line (Photo 2)
    const sOut = oh + 0.0006;
    const sZ = FRAME_SIDE_SEAM_Z;
    const sArr = sideSeamGeo.getAttribute('position').array as Float32Array;
    // Right vertical seam
    sArr[0] = sOut;  sArr[1] = -oh; sArr[2] = sZ;
    sArr[3] = sOut;  sArr[4] = oh;  sArr[5] = sZ;
    // Left vertical seam
    sArr[6] = -sOut; sArr[7] = -oh; sArr[8] = sZ;
    sArr[9] = -sOut; sArr[10] = oh; sArr[11] = sZ;
    // Top horizontal seam
    sArr[12] = -oh; sArr[13] = sOut;  sArr[14] = sZ;
    sArr[15] = oh;  sArr[16] = sOut;  sArr[17] = sZ;
    // Bottom horizontal seam
    sArr[18] = -oh; sArr[19] = -sOut; sArr[20] = sZ;
    sArr[21] = oh;  sArr[22] = -sOut; sArr[23] = sZ;
    sideSeamGeo.getAttribute('position').needsUpdate = true;

    // Update 4 corner brad pins rigidly relative to outer corners (Photos 1 & 2)
    const pinX = oh + 0.0005;
    const pinY = Math.max(0.05, oh - FRAME_PIN_EDGE_OFFSET);
    pinTopLeft.position.set(-pinX, pinY, FRAME_PIN_Z);
    pinBotLeft.position.set(-pinX, -pinY, FRAME_PIN_Z);
    pinTopRight.position.set(pinX, pinY, FRAME_PIN_Z);
    pinBotRight.position.set(pinX, -pinY, FRAME_PIN_Z);

    // Position backgroundless floating shining title cleanly below bottom edge of the frame
    // Clamp safely above baseboard even on largest 16×16 size
    const labelY = Math.max(-STUDIO_WALL_CENTER_Y + 0.34, -oh - 0.245);
    placardShadow.position.set(0, labelY, 0.011);
    placard.position.set(0, labelY, 0.0145);

    // Resize raycast hit proxy to match current outer frame bounds
    hitProxy.scale.set(outer + 0.12, outer + 0.12, 1);
  };

  // Initialize exact default 12×12 proportions
  applyAperture(initialAperture);

  let currentArtworkTexture: THREE.Texture | null = placeholderTex;
  let currentMirrorMaps: MirrorSurfaceMaps | null = null;

  return {
    productId: product.id,
    product,
    slot,
    root,
    inspectPivot: frameAssembly,
    hitProxy,
    artworkMaterial,
    glassMaterial: glassMat,
    bevelMaterial: bevelMat,
    get artworkTexture() {
      return currentArtworkTexture ?? placeholderTex;
    },
    set artworkTexture(next: THREE.Texture) {
      if (currentArtworkTexture && currentArtworkTexture !== next) {
        currentArtworkTexture.dispose();
      }
      currentArtworkTexture = next;
    },
    get mirrorMaps() {
      return currentMirrorMaps;
    },
    set mirrorMaps(next: MirrorSurfaceMaps | null) {
      if (currentMirrorMaps && currentMirrorMaps !== next) {
        currentMirrorMaps.dispose();
      }
      currentMirrorMaps = next;
      if (next && currentArtworkTexture) {
        currentArtworkTexture.dispose();
        currentArtworkTexture = null;
      }
    },
    placardMaterial,
    hoverRingMaterial,
    focusHaloMaterial,
    topFrameSheenMaterial,
    profileGlassReflMaterial,
    innerEdgeShadowMaterial,
    currentAperture: initialAperture,
    targetAperture: initialAperture,
    applyAperture,
    setDetectedDrops: (_drops: DetectedDewDrop[]) => {
      // Intentionally kept flat — zero 3D droplet meshes
    },
    targetRotationY: 0,
    currentInspectYaw: 0,
    dispose: () => {
      if (currentArtworkTexture) currentArtworkTexture.dispose();
      if (currentMirrorMaps) currentMirrorMaps.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
