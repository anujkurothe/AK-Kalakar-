import * as THREE from 'three';

export interface StudioTextureSet {
  plasterColor: THREE.CanvasTexture;
  plasterRoughness: THREE.CanvasTexture;
  floorColor: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  frostBorderAlpha: THREE.CanvasTexture;
  brushedMetalRoughness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  frameDropShadow: THREE.CanvasTexture;
  mirrorInnerEdge: THREE.CanvasTexture;
  trackLightBeam: THREE.CanvasTexture;
  topFrameSheen: THREE.CanvasTexture;
  focusHalo: THREE.CanvasTexture;
  wallLightCone: THREE.CanvasTexture;
  leftSunlightOverlay: THREE.CanvasTexture;
  floorSunlightOverlay: THREE.CanvasTexture;
  wallSunlightWarmth: THREE.CanvasTexture;
  diagonalSunbeam: THREE.CanvasTexture;
  mirrorSunlightGlint: THREE.CanvasTexture;
  ledDiffuser: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureRepeatTexture(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor: boolean
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates all procedural studio surface maps in code (zero external 404s):
 * limewash plaster, honed pale gallery concrete, frosted glass etch border,
 * brushed aluminum grain, and soft radial contact shadow.
 */
export function createStudioTextures(
  maxAnisotropy = 4,
  lightweight = false
): StudioTextureSet {
  const rand = seededRandom(1987);
  const colorSize = lightweight ? 256 : 512;
  const roughSize = lightweight ? 128 : 256;
  const scaleFactor = colorSize / 512;

  // 1. Limewash / micro-cement plaster (warm alabaster off-white architectural wall)
  const [plasterC, pCtx] = createCanvas(colorSize);
  pCtx.fillStyle = '#F2F1ED';
  pCtx.fillRect(0, 0, colorSize, colorSize);
  const plasterClouds = lightweight ? 48 : 80;
  for (let i = 0; i < plasterClouds; i += 1) {
    const x = rand() * colorSize;
    const y = rand() * colorSize;
    const r = (24 + rand() * 96) * scaleFactor;
    const shade = 232 + Math.floor(rand() * 18);
    const alpha = 0.06 + rand() * 0.07;
    const grad = pCtx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${shade}, ${shade - 1}, ${shade - 4}, ${alpha})`);
    grad.addColorStop(1, 'rgba(242, 241, 237, 0)');
    pCtx.fillStyle = grad;
    pCtx.beginPath();
    pCtx.arc(x, y, r, 0, Math.PI * 2);
    pCtx.fill();
  }
  // Subtle warm micro-speckle
  const plasterSpeckles = lightweight ? 400 : 800;
  for (let i = 0; i < plasterSpeckles; i += 1) {
    const v = 216 + Math.floor(rand() * 28);
    pCtx.fillStyle = `rgba(${v},${v - 1},${v - 4},0.09)`;
    pCtx.fillRect(rand() * colorSize, rand() * colorSize, 1.3, 1.3);
  }
  const plasterColor = configureRepeatTexture(
    new THREE.CanvasTexture(plasterC),
    1.5,
    1.5,
    maxAnisotropy,
    true
  );

  // Plaster roughness map (matte limewash 0.80–0.95)
  const [plasterRC, prCtx] = createCanvas(roughSize);
  prCtx.fillStyle = 'rgb(225,225,225)';
  prCtx.fillRect(0, 0, roughSize, roughSize);
  for (let i = 0; i < (lightweight ? 40 : 90); i += 1) {
    const x = rand() * roughSize;
    const y = rand() * roughSize;
    const r = (16 + rand() * 60) * (roughSize / 256);
    const v = 205 + Math.floor(rand() * 38);
    const g = prCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
    g.addColorStop(1, 'rgba(225,225,225,0)');
    prCtx.fillStyle = g;
    prCtx.beginPath();
    prCtx.arc(x, y, r, 0, Math.PI * 2);
    prCtx.fill();
  }
  const plasterRoughness = configureRepeatTexture(
    new THREE.CanvasTexture(plasterRC),
    1.5,
    1.5,
    maxAnisotropy,
    false
  );

  // 2. Seamless warm honed pale-concrete gallery floor (zero blue tint, zero grid joints)
  const [floorC, fCtx] = createCanvas(colorSize);
  fCtx.fillStyle = '#E4E3DE';
  fCtx.fillRect(0, 0, colorSize, colorSize);
  for (let i = 0; i < (lightweight ? 40 : 64); i += 1) {
    const x = rand() * colorSize;
    const y = rand() * colorSize;
    const r = (40 + rand() * 140) * scaleFactor;
    const v = 216 + Math.floor(rand() * 20);
    const grad = fCtx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${v},${v - 1},${v - 5},0.12)`);
    grad.addColorStop(1, 'rgba(228,227,222,0)');
    fCtx.fillStyle = grad;
    fCtx.beginPath();
    fCtx.arc(x, y, r, 0, Math.PI * 2);
    fCtx.fill();
  }
  for (let i = 0; i < (lightweight ? 350 : 700); i += 1) {
    const v = 198 + Math.floor(rand() * 34);
    fCtx.fillStyle = `rgba(${v},${v - 1},${v - 4},0.11)`;
    const s = 0.8 + rand() * 1.2;
    fCtx.fillRect(rand() * colorSize, rand() * colorSize, s, s);
  }
  const floorColor = configureRepeatTexture(
    new THREE.CanvasTexture(floorC),
    7,
    7,
    maxAnisotropy,
    true
  );

  // Floor roughness map (honed gallery concrete 0.36–0.58)
  const [floorRC, frCtx] = createCanvas(roughSize);
  frCtx.fillStyle = 'rgb(122,122,122)';
  frCtx.fillRect(0, 0, roughSize, roughSize);
  for (let i = 0; i < (lightweight ? 36 : 80); i += 1) {
    const x = rand() * roughSize;
    const y = rand() * roughSize;
    const r = (20 + rand() * 64) * (roughSize / 256);
    const v = 96 + Math.floor(rand() * 56);
    const g = frCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${v},${v},${v},0.42)`);
    g.addColorStop(1, 'rgba(122,122,122,0)');
    frCtx.fillStyle = g;
    frCtx.beginPath();
    frCtx.arc(x, y, r, 0, Math.PI * 2);
    frCtx.fill();
  }
  const floorRoughness = configureRepeatTexture(
    new THREE.CanvasTexture(floorRC),
    7,
    7,
    maxAnisotropy,
    false
  );

  // 3. Brushed anodized silver roughness map
  const [metalC, mCtx] = createCanvas(256);
  mCtx.fillStyle = 'rgb(70,70,70)';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 1) {
    const v = 46 + Math.floor(rand() * 44);
    mCtx.fillStyle = `rgba(${v},${v},${v},0.55)`;
    mCtx.fillRect(0, y, 256, 1);
  }
  const brushedMetalRoughness = configureRepeatTexture(
    new THREE.CanvasTexture(metalC),
    1,
    2,
    maxAnisotropy,
    false
  );

  // 4. Frosted mirror perimeter alpha/vignette sheen
  const [frostC, fgCtx] = createCanvas(512);
  fgCtx.clearRect(0, 0, 512, 512);
  const border = 26;
  fgCtx.fillStyle = 'rgba(255,255,255,0.48)';
  fgCtx.fillRect(0, 0, 512, border);
  fgCtx.fillRect(0, 512 - border, 512, border);
  fgCtx.fillRect(0, border, border, 512 - border * 2);
  fgCtx.fillRect(512 - border, border, border, 512 - border * 2);
  // Subtle micro-etch noise along frosted perimeter
  for (let i = 0; i < 4000; i += 1) {
    const px = rand() * 512;
    const py = rand() * 512;
    if (px < border || px > 512 - border || py < border || py > 512 - border) {
      fgCtx.fillStyle = `rgba(255,255,255,${0.08 + rand() * 0.25})`;
      fgCtx.fillRect(px, py, 1.5, 1.5);
    }
  }
  // Subtle hairline inner border bevel
  fgCtx.strokeStyle = 'rgba(255,255,255,0.72)';
  fgCtx.lineWidth = 2;
  fgCtx.strokeRect(border, border, 512 - border * 2, 512 - border * 2);
  const frostBorderAlpha = new THREE.CanvasTexture(frostC);
  frostBorderAlpha.colorSpace = THREE.SRGBColorSpace;
  frostBorderAlpha.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  frostBorderAlpha.needsUpdate = true;

  // 5. Soft radial contact shadow beneath plinths
  const [shadowC, sCtx] = createCanvas(256);
  sCtx.clearRect(0, 0, 256, 256);
  const sGrad = sCtx.createRadialGradient(128, 128, 18, 128, 128, 124);
  sGrad.addColorStop(0, 'rgba(12, 16, 22, 0.66)');
  sGrad.addColorStop(0.5, 'rgba(12, 16, 22, 0.30)');
  sGrad.addColorStop(0.82, 'rgba(12, 16, 22, 0.08)');
  sGrad.addColorStop(1, 'rgba(12, 16, 22, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadowC);
  contactShadow.colorSpace = THREE.NoColorSpace;
  contactShadow.needsUpdate = true;

  // 6. Soft feathered radial focus halo (no visible square border)
  const [haloC, hCtx] = createCanvas(256);
  hCtx.clearRect(0, 0, 256, 256);
  const hGrad = hCtx.createRadialGradient(128, 128, 36, 128, 128, 126);
  hGrad.addColorStop(0, 'rgba(255, 252, 246, 0.92)');
  hGrad.addColorStop(0.52, 'rgba(255, 252, 246, 0.42)');
  hGrad.addColorStop(0.82, 'rgba(255, 252, 246, 0.08)');
  hGrad.addColorStop(1, 'rgba(255, 252, 246, 0)');
  hCtx.fillStyle = hGrad;
  hCtx.fillRect(0, 0, 256, 256);
  const focusHalo = new THREE.CanvasTexture(haloC);
  focusHalo.colorSpace = THREE.SRGBColorSpace;
  focusHalo.needsUpdate = true;

  // 7. Physically shaped wide linear picture-light wall graze
  //    Starts cleanly at the LED diffuser height (no light leaking upward behind DEW ART)
  //    and spans uniformly across the full 1.12–1.32m bar width with zero center hotspot.
  const [coneC, cCtx] = createCanvas(256);
  cCtx.clearRect(0, 0, 256, 256);

  // Uniform horizontal grazing bar wash directly underneath the LED diffuser
  cCtx.save();
  cCtx.filter = 'blur(12px)';
  const barGrad = cCtx.createLinearGradient(0, 14, 0, 92);
  barGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  barGrad.addColorStop(0.28, 'rgba(250, 252, 255, 0.72)');
  barGrad.addColorStop(0.68, 'rgba(245, 248, 253, 0.28)');
  barGrad.addColorStop(1.0, 'rgba(242, 246, 252, 0)');
  cCtx.fillStyle = barGrad;
  cCtx.beginPath();
  cCtx.roundRect(42, 16, 172, 74, 18);
  cCtx.fill();
  cCtx.restore();

  // Gentle trapezoidal downward linear wash fanning past both outer frame edges
  cCtx.save();
  cCtx.filter = 'blur(18px)';
  const washGrad = cCtx.createLinearGradient(0, 18, 0, 232);
  washGrad.addColorStop(0.0, 'rgba(252, 253, 255, 0.68)');
  washGrad.addColorStop(0.28, 'rgba(248, 250, 254, 0.44)');
  washGrad.addColorStop(0.62, 'rgba(244, 247, 252, 0.18)');
  washGrad.addColorStop(0.88, 'rgba(242, 245, 250, 0.04)');
  washGrad.addColorStop(1.0, 'rgba(242, 245, 250, 0)');
  cCtx.fillStyle = washGrad;
  cCtx.beginPath();
  cCtx.moveTo(46, 22);
  cCtx.lineTo(210, 22);
  cCtx.lineTo(240, 228);
  cCtx.lineTo(16, 228);
  cCtx.closePath();
  cCtx.fill();
  cCtx.restore();

  // Smooth horizontal & vertical edge safety mask (zero upward bleed, zero visible quad edge)
  cCtx.globalCompositeOperation = 'destination-in';
  const cMaskH = cCtx.createLinearGradient(0, 0, 256, 0);
  cMaskH.addColorStop(0.0, 'rgba(255,255,255,0)');
  cMaskH.addColorStop(0.08, 'rgba(255,255,255,1)');
  cMaskH.addColorStop(0.92, 'rgba(255,255,255,1)');
  cMaskH.addColorStop(1.0, 'rgba(255,255,255,0)');
  cCtx.fillStyle = cMaskH;
  cCtx.fillRect(0, 0, 256, 256);

  const cMaskV = cCtx.createLinearGradient(0, 0, 0, 256);
  cMaskV.addColorStop(0.0, 'rgba(255,255,255,0)');
  cMaskV.addColorStop(0.055, 'rgba(255,255,255,1)');
  cMaskV.addColorStop(0.76, 'rgba(255,255,255,1)');
  cMaskV.addColorStop(1.0, 'rgba(255,255,255,0)');
  cCtx.fillStyle = cMaskV;
  cCtx.fillRect(0, 0, 256, 256);
  cCtx.globalCompositeOperation = 'source-over';

  const wallLightCone = new THREE.CanvasTexture(coneC);
  wallLightCone.colorSpace = THREE.SRGBColorSpace;
  wallLightCone.needsUpdate = true;

  // 8. Clear, soft, natural directional frame-to-wall drop shadow (matches reference photo)
  // Extra right/bottom margin guarantees wide soft penumbra never clips at texture bounds.
  const [fdsC, fdsCtx] = createCanvas(512);
  fdsCtx.clearRect(0, 0, 512, 512);

  const fLeft = 50;
  const fTop = 44;
  const fSize = 368; // right margin = 94px, bottom margin = 100px

  // (a) Rich soft outer directional penumbra cast down-right from upper-left daylight
  fdsCtx.save();
  fdsCtx.filter = 'blur(22px)';
  fdsCtx.fillStyle = 'rgba(22, 22, 22, 0.46)';
  fdsCtx.beginPath();
  fdsCtx.roundRect(fLeft + 30, fTop + 24, fSize + 4, fSize + 4, 10);
  fdsCtx.fill();
  fdsCtx.restore();

  // (b) Defined soft shadow hugging right & bottom outer frame edges
  fdsCtx.save();
  fdsCtx.filter = 'blur(10px)';
  fdsCtx.fillStyle = 'rgba(14, 14, 15, 0.58)';
  fdsCtx.beginPath();
  fdsCtx.roundRect(fLeft + 18, fTop + 14, fSize + 2, fSize + 2, 5);
  fdsCtx.fill();
  fdsCtx.restore();

  // (c) Grounded deep contact AO right along the right & bottom frame-to-wall seam
  fdsCtx.save();
  fdsCtx.filter = 'blur(3.5px)';
  fdsCtx.fillStyle = 'rgba(6, 6, 7, 0.78)';
  fdsCtx.beginPath();
  fdsCtx.roundRect(fLeft + 6, fTop + 6, fSize, fSize, 2);
  fdsCtx.fill();
  fdsCtx.restore();

  // Keep top edge above frame clean for the linear picture-light wash
  const topClean = fdsCtx.createLinearGradient(0, fTop - 16, 0, fTop + 8);
  topClean.addColorStop(0, 'rgba(0, 0, 0, 1)');
  topClean.addColorStop(1, 'rgba(0, 0, 0, 0)');
  fdsCtx.globalCompositeOperation = 'destination-out';
  fdsCtx.fillStyle = topClean;
  fdsCtx.fillRect(0, 0, 512, fTop + 8);
  fdsCtx.globalCompositeOperation = 'source-over';

  const frameDropShadow = new THREE.CanvasTexture(fdsC);
  frameDropShadow.colorSpace = THREE.NoColorSpace;
  frameDropShadow.needsUpdate = true;

  // 9. Delicate warm-grey inner-rabbet shadow matching the reference photo
  // (soft recessed depth along top & left inside edges; right & bottom almost completely clean)
  const [ieC, ieCtx] = createCanvas(512);
  ieCtx.clearRect(0, 0, 512, 512);

  // (a) Crisp physically grounded recessed ledge shadow under TOP inner bar cast by overhead profile light
  const innerTopShadow = ieCtx.createLinearGradient(0, 0, 0, 26);
  innerTopShadow.addColorStop(0, 'rgba(28, 30, 34, 0.44)');
  innerTopShadow.addColorStop(0.32, 'rgba(34, 36, 40, 0.22)');
  innerTopShadow.addColorStop(0.72, 'rgba(40, 42, 46, 0.06)');
  innerTopShadow.addColorStop(1, 'rgba(40, 42, 46, 0)');
  ieCtx.fillStyle = innerTopShadow;
  ieCtx.fillRect(0, 0, 512, 26);

  // (b) Soft warm-grey recessed shadow inside the LEFT bar (upper-left daylight)
  const innerLeftShadow = ieCtx.createLinearGradient(0, 0, 16, 0);
  innerLeftShadow.addColorStop(0, 'rgba(58, 54, 46, 0.20)');
  innerLeftShadow.addColorStop(0.45, 'rgba(64, 59, 50, 0.06)');
  innerLeftShadow.addColorStop(1, 'rgba(64, 59, 50, 0)');
  ieCtx.fillStyle = innerLeftShadow;
  ieCtx.fillRect(0, 0, 16, 512);

  // (c) Whisper-thin right inner-rabbet contact line
  const innerRightShadow = ieCtx.createLinearGradient(512, 0, 506, 0);
  innerRightShadow.addColorStop(0, 'rgba(50, 46, 40, 0.09)');
  innerRightShadow.addColorStop(1, 'rgba(50, 46, 40, 0)');
  ieCtx.fillStyle = innerRightShadow;
  ieCtx.fillRect(506, 0, 6, 512);

  // (d) Whisper-thin bottom inner-rabbet contact line
  const innerBottomRefl = ieCtx.createLinearGradient(0, 512, 0, 506);
  innerBottomRefl.addColorStop(0, 'rgba(50, 46, 40, 0.10)');
  innerBottomRefl.addColorStop(1, 'rgba(50, 46, 40, 0)');
  ieCtx.fillStyle = innerBottomRefl;
  ieCtx.fillRect(0, 506, 512, 6);

  // (e) Gentle top-left corner ambient occlusion
  const tlCorner = ieCtx.createRadialGradient(0, 0, 0, 0, 0, 22);
  tlCorner.addColorStop(0, 'rgba(54, 50, 42, 0.12)');
  tlCorner.addColorStop(1, 'rgba(54, 50, 42, 0)');
  ieCtx.fillStyle = tlCorner;
  ieCtx.fillRect(0, 0, 24, 24);

  // (f) Fine delicate inner contact seam (never a harsh black border)
  ieCtx.strokeStyle = 'rgba(42, 39, 34, 0.24)';
  ieCtx.lineWidth = 1.6;
  ieCtx.strokeRect(0.8, 0.8, 510.4, 510.4);

  const mirrorInnerEdge = new THREE.CanvasTexture(ieC);
  mirrorInnerEdge.colorSpace = THREE.SRGBColorSpace;
  mirrorInnerEdge.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  mirrorInnerEdge.needsUpdate = true;

  // 10. Subtle uniform upper-glass linear sheen gradient (used strictly as recessed top-edge reflection)
  const [beamC, bCtx] = createCanvas(256);
  bCtx.clearRect(0, 0, 256, 256);
  const bVert = bCtx.createLinearGradient(0, 0, 0, 256);
  bVert.addColorStop(0.0, 'rgba(248, 251, 255, 0.85)');
  bVert.addColorStop(0.22, 'rgba(246, 249, 255, 0.42)');
  bVert.addColorStop(0.58, 'rgba(244, 248, 255, 0.10)');
  bVert.addColorStop(1.0, 'rgba(244, 248, 255, 0)');
  bCtx.fillStyle = bVert;
  bCtx.fillRect(0, 0, 256, 256);

  // Uniform full-bar horizontal profile matching the linear LED tube length
  bCtx.globalCompositeOperation = 'destination-in';
  const bHoriz = bCtx.createLinearGradient(0, 0, 256, 0);
  bHoriz.addColorStop(0.0, 'rgba(255,255,255,0)');
  bHoriz.addColorStop(0.08, 'rgba(255,255,255,0.88)');
  bHoriz.addColorStop(0.16, 'rgba(255,255,255,1)');
  bHoriz.addColorStop(0.84, 'rgba(255,255,255,1)');
  bHoriz.addColorStop(0.92, 'rgba(255,255,255,0.88)');
  bHoriz.addColorStop(1.0, 'rgba(255,255,255,0)');
  bCtx.fillStyle = bHoriz;
  bCtx.fillRect(0, 0, 256, 256);
  bCtx.globalCompositeOperation = 'source-over';

  const trackLightBeam = new THREE.CanvasTexture(beamC);
  trackLightBeam.colorSpace = THREE.SRGBColorSpace;
  trackLightBeam.needsUpdate = true;

  // 11. Neutral crisp satin linear grazing sheen along the top frame bar (zero yellow cast, full bar width)
  const [tsC, tsCtx] = createCanvas(512);
  tsCtx.clearRect(0, 0, 512, 512);
  const tsHoriz = tsCtx.createLinearGradient(0, 0, 512, 0);
  tsHoriz.addColorStop(0.0, 'rgba(246, 249, 255, 0)');
  tsHoriz.addColorStop(0.09, 'rgba(246, 249, 255, 0.72)');
  tsHoriz.addColorStop(0.18, 'rgba(248, 251, 255, 0.94)');
  tsHoriz.addColorStop(0.82, 'rgba(248, 251, 255, 0.94)');
  tsHoriz.addColorStop(0.91, 'rgba(246, 249, 255, 0.72)');
  tsHoriz.addColorStop(1.0, 'rgba(246, 249, 255, 0)');
  tsCtx.fillStyle = tsHoriz;
  tsCtx.fillRect(0, 0, 512, 512);

  tsCtx.globalCompositeOperation = 'destination-in';
  const tsVert = tsCtx.createLinearGradient(0, 0, 0, 512);
  tsVert.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  tsVert.addColorStop(0.42, 'rgba(255,255,255,0.52)');
  tsVert.addColorStop(1.0, 'rgba(255,255,255,0)');
  tsCtx.fillStyle = tsVert;
  tsCtx.fillRect(0, 0, 512, 512);
  tsCtx.globalCompositeOperation = 'source-over';

  const topFrameSheen = new THREE.CanvasTexture(tsC);
  topFrameSheen.colorSpace = THREE.SRGBColorSpace;
  topFrameSheen.needsUpdate = true;

  // 12. Smooth mipmapped opal-acrylic LED diffuser texture (prevents mobile sub-pixel dropout on orbit)
  const ledC = document.createElement('canvas');
  ledC.width = 256;
  ledC.height = 64;
  const lCtx = ledC.getContext('2d')!;
  const lGrad = lCtx.createLinearGradient(0, 0, 0, 64);
  lGrad.addColorStop(0.0, '#c8cdd6');
  lGrad.addColorStop(0.14, '#f3f6fb');
  lGrad.addColorStop(0.50, '#ffffff');
  lGrad.addColorStop(0.86, '#f3f6fb');
  lGrad.addColorStop(1.0, '#c8cdd6');
  lCtx.fillStyle = lGrad;
  lCtx.fillRect(0, 0, 256, 64);
  const ledDiffuser = new THREE.CanvasTexture(ledC);
  ledDiffuser.colorSpace = THREE.SRGBColorSpace;
  ledDiffuser.minFilter = THREE.LinearMipmapLinearFilter;
  ledDiffuser.magFilter = THREE.LinearFilter;
  ledDiffuser.generateMipmaps = true;
  ledDiffuser.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  ledDiffuser.needsUpdate = true;

  const leftSunlightOverlay = createLeftSunlightAndLeafShadowTexture();
  const floorSunlightOverlay = createFloorWindowShadowTexture();
  const wallSunlightWarmth = createWarmSunlightRadiantWashTexture();
  const diagonalSunbeam = createDiagonalSunbeamFromLeftTexture();
  const mirrorSunlightGlint = createLeftMirrorSunlightGlintTexture();

  return {
    plasterColor,
    plasterRoughness,
    floorColor,
    floorRoughness,
    frostBorderAlpha,
    brushedMetalRoughness,
    contactShadow,
    frameDropShadow,
    mirrorInnerEdge,
    trackLightBeam,
    topFrameSheen,
    focusHalo,
    wallLightCone,
    leftSunlightOverlay,
    floorSunlightOverlay,
    wallSunlightWarmth,
    diagonalSunbeam,
    mirrorSunlightGlint,
    ledDiffuser,
    dispose: () => {
      plasterColor.dispose();
      plasterRoughness.dispose();
      floorColor.dispose();
      floorRoughness.dispose();
      frostBorderAlpha.dispose();
      brushedMetalRoughness.dispose();
      contactShadow.dispose();
      frameDropShadow.dispose();
      mirrorInnerEdge.dispose();
      trackLightBeam.dispose();
      topFrameSheen.dispose();
      focusHalo.dispose();
      wallLightCone.dispose();
      leftSunlightOverlay.dispose();
      floorSunlightOverlay.dispose();
      wallSunlightWarmth.dispose();
      diagonalSunbeam.dispose();
      mirrorSunlightGlint.dispose();
      ledDiffuser.dispose();
    },
  };
}

/**
 * Generates the exact soft architectural window shadow map visible in the
 * studio reference photo:
 * - Soft upper-right shaded triangle sweeping down-right across DEW ART & COUPLE
 * - Two parallel soft diagonal transom shadows (~42 deg) from upper-left to bottom-right
 * - Tall soft vertical center mullion shadow running straight behind DEW ART down between SOLO & COUPLE
 * - Clean left-margin vertical mullion shadow beside SOLO
 * Zero foliage, zero harsh dark edges — calibrated for NormalBlending on the warm alabaster wall.
 */
function createLeftSunlightAndLeafShadowTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 600;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Soft neutral-grey shadow tint matching the photo's warm alabaster plaster shade
  const shadowPoly = (
    pts: Array<[number, number]>,
    blurPx: number,
    rgba: string
  ) => {
    ctx.save();
    ctx.filter = `blur(${blurPx}px)`;
    ctx.fillStyle = rgba;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // 1. Subtle overall upper-right diagonal shadow region (above-right of line (0.36,0) -> (1.0,0.92))
  shadowPoly(
    [
      [W * 0.35, -20],
      [W + 20, -20],
      [W + 20, H * 0.94],
      [W * 0.84, H * 0.72],
      [W * 0.61, H * 0.40],
    ],
    26,
    'rgba(74, 74, 72, 0.34)'
  );

  // Extra gentle daylight falloff on the far-right wall behind COUPLE
  ctx.save();
  const rightFalloff = ctx.createLinearGradient(W * 0.46, 0, W, 0);
  rightFalloff.addColorStop(0.0, 'rgba(74, 74, 72, 0)');
  rightFalloff.addColorStop(0.65, 'rgba(74, 74, 72, 0.14)');
  rightFalloff.addColorStop(1.0, 'rgba(70, 70, 68, 0.24)');
  ctx.fillStyle = rightFalloff;
  ctx.fillRect(W * 0.46, 0, W * 0.54, H);
  ctx.restore();

  // 2. Soft diagonal transom bar #1 (sweeps across top-left of DEW ART -> down past COUPLE)
  shadowPoly(
    [
      [W * 0.19, -20],
      [W * 0.245, -20],
      [W * 0.825, H + 20],
      [W * 0.765, H + 20],
    ],
    16,
    'rgba(68, 68, 66, 0.32)'
  );

  // 3. Soft diagonal transom bar #2 (sweeps behind SOLO -> across lower center toward baseboard)
  shadowPoly(
    [
      [-20, H * 0.14],
      [W * 0.025, H * 0.10],
      [W * 0.555, H + 20],
      [W * 0.495, H + 20],
    ],
    16,
    'rgba(68, 68, 66, 0.29)'
  );

  // 4. Subtle diagonal lower-left transom bar
  shadowPoly(
    [
      [-20, H * 0.52],
      [W * 0.01, H * 0.48],
      [W * 0.305, H + 20],
      [W * 0.255, H + 20],
    ],
    15,
    'rgba(68, 68, 66, 0.23)'
  );

  // 5. Tall soft vertical center mullion shadow (runs straight behind DEW ART between SOLO & COUPLE)
  ctx.save();
  ctx.filter = 'blur(15px)';
  ctx.fillStyle = 'rgba(66, 66, 64, 0.31)';
  ctx.fillRect(W * 0.476, -20, W * 0.044, H + 40);
  ctx.restore();

  // 6. Left-margin soft vertical mullion shadow (just left of SOLO)
  ctx.save();
  ctx.filter = 'blur(12px)';
  ctx.fillStyle = 'rgba(66, 66, 64, 0.28)';
  ctx.fillRect(W * 0.132, -20, W * 0.028, H + 40);
  ctx.restore();

  // 7. Gentle far-left architectural reveal shade
  ctx.save();
  const leftEdge = ctx.createLinearGradient(0, 0, W * 0.11, 0);
  leftEdge.addColorStop(0.0, 'rgba(72, 72, 70, 0.26)');
  leftEdge.addColorStop(1.0, 'rgba(72, 72, 70, 0)');
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, W * 0.11, H);
  ctx.restore();

  // 8. Smooth horizontal & top edge feather so zero plane boundary ever shows
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const hMask = ctx.createLinearGradient(0, 0, W, 0);
  hMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  hMask.addColorStop(0.07, 'rgba(255,255,255,1)');
  hMask.addColorStop(0.93, 'rgba(255,255,255,1)');
  hMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = hMask;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const vMask = ctx.createLinearGradient(0, 0, 0, H);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.05, 'rgba(255,255,255,1)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,1)');
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a dedicated continuous floor window shadow overlay whose back edge
 * (canvas y=0 -> z=0 baseboard seam) aligns exactly with the bottom edge of
 * createLeftSunlightAndLeafShadowTexture() on the wall (11.2m span inside a wider 16.0m
 * floor plane), then sweeps naturally toward the viewer across 18.0m and feathers
 * smoothly to zero alpha so zero cropped edge is ever visible on phones or desktop.
 */
function createFloorWindowShadowTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 768;
  const WALL_SPAN_M = 11.2;
  const FLOOR_SPAN_M = 16.0;
  const RATIO = WALL_SPAN_M / FLOOR_SPAN_M;

  // Maps a normalized wall u coordinate (0..1 across 11.2m) to canvas X on the 16.0m floor plane
  const wx = (u: number) => W * (0.5 + (u - 0.5) * RATIO);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const shadowPoly = (
    pts: Array<[number, number]>,
    blurPx: number,
    rgba: string
  ) => {
    ctx.save();
    ctx.filter = `blur(${blurPx}px)`;
    ctx.fillStyle = rgba;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Gentle right-side daylight falloff continuing seamlessly from the wall right side
  ctx.save();
  const rightFalloff = ctx.createLinearGradient(wx(0.46), 0, wx(1.06), 0);
  rightFalloff.addColorStop(0.0, 'rgba(72, 72, 70, 0)');
  rightFalloff.addColorStop(0.62, 'rgba(72, 72, 70, 0.14)');
  rightFalloff.addColorStop(1.0, 'rgba(68, 68, 66, 0.24)');
  ctx.fillStyle = rightFalloff;
  ctx.fillRect(wx(0.46), -12, W - wx(0.46), H + 24);
  ctx.restore();

  // Gentle far-left architectural reveal shade continuing off wall
  ctx.save();
  const leftEdge = ctx.createLinearGradient(wx(0.0), 0, wx(0.11), 0);
  leftEdge.addColorStop(0.0, 'rgba(70, 70, 68, 0.24)');
  leftEdge.addColorStop(1.0, 'rgba(70, 70, 68, 0)');
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, -12, wx(0.11), H + 24);
  ctx.restore();

  // Diagonal transom #1 continuation from wall bottom [0.765, 0.825] -> sweeping forward-right
  shadowPoly(
    [
      [wx(0.765), -14],
      [wx(0.825), -14],
      [wx(1.24), H + 18],
      [wx(1.13), H + 18],
    ],
    20,
    'rgba(66, 66, 64, 0.28)'
  );

  // Diagonal transom #2 continuation from wall bottom [0.495, 0.555] -> sweeping forward-right
  shadowPoly(
    [
      [wx(0.495), -14],
      [wx(0.555), -14],
      [wx(0.98), H + 18],
      [wx(0.87), H + 18],
    ],
    20,
    'rgba(66, 66, 64, 0.28)'
  );

  // Diagonal transom #3 continuation from wall bottom [0.255, 0.305] -> sweeping forward-right
  shadowPoly(
    [
      [wx(0.255), -14],
      [wx(0.305), -14],
      [wx(0.72), H + 18],
      [wx(0.62), H + 18],
    ],
    20,
    'rgba(66, 66, 64, 0.23)'
  );

  // Center vertical mullion continuation from wall bottom [0.476, 0.520] -> drifting subtly right toward camera
  shadowPoly(
    [
      [wx(0.476), -14],
      [wx(0.520), -14],
      [wx(0.640), H + 18],
      [wx(0.575), H + 18],
    ],
    18,
    'rgba(66, 66, 64, 0.27)'
  );

  // Left vertical mullion continuation from wall bottom [0.132, 0.160]
  shadowPoly(
    [
      [wx(0.132), -14],
      [wx(0.160), -14],
      [wx(0.280), H + 18],
      [wx(0.230), H + 18],
    ],
    17,
    'rgba(66, 66, 64, 0.23)'
  );

  // Smooth fade toward the viewer (z -> 18m) so ZERO hard bottom/front crop line ever appears on phones!
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const vMask = ctx.createLinearGradient(0, 0, 0, H);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  vMask.addColorStop(0.18, 'rgba(255,255,255,0.88)');
  vMask.addColorStop(0.42, 'rgba(255,255,255,0.52)');
  vMask.addColorStop(0.68, 'rgba(255,255,255,0.18)');
  vMask.addColorStop(0.90, 'rgba(255,255,255,0.03)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Smooth horizontal feather along far left/right edges of the wide 16.0m floor plane
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const hMask = ctx.createLinearGradient(0, 0, W, 0);
  hMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  hMask.addColorStop(0.12, 'rgba(255,255,255,1)');
  hMask.addColorStop(0.88, 'rgba(255,255,255,1)');
  hMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = hMask;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a pure, feathered warm golden atmospheric sunlight radiance wash
 * emanating diagonally from the upper-left window (paired with REAL 3D cast shadows
 * from the window-mullion & botanical leaf gobo — zero flat fake painted stripes!).
 */
function createWarmSunlightRadiantWashTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Soft wide radial sun glow anchored toward upper-left corner
  const g = ctx.createRadialGradient(W * 0.08, H * 0.14, W * 0.02, W * 0.34, H * 0.42, W * 0.82);
  g.addColorStop(0.0, 'rgba(255, 246, 212, 0.92)');
  g.addColorStop(0.28, 'rgba(255, 238, 194, 0.56)');
  g.addColorStop(0.62, 'rgba(255, 230, 182, 0.22)');
  g.addColorStop(1.0, 'rgba(255, 224, 172, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Edge fade so zero plane seam ever shows
  ctx.globalCompositeOperation = 'destination-in';
  const hMask = ctx.createLinearGradient(0, 0, W, 0);
  hMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  hMask.addColorStop(0.08, 'rgba(255,255,255,1)');
  hMask.addColorStop(0.84, 'rgba(255,255,255,1)');
  hMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = hMask;
  ctx.fillRect(0, 0, W, H);

  const vMask = ctx.createLinearGradient(0, 0, 0, H);
  vMask.addColorStop(0.0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.08, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.86, 'rgba(255,255,255,1)');
  vMask.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates delicate warm additive diagonal volumetric sunbeam shafts (God-rays)
 * streaming naturally from the upper-left window (u = 0) across both frames (u = 1).
 */
function createDiagonalSunbeamFromLeftTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const horiz = ctx.createLinearGradient(0, 0, W, 0);
  horiz.addColorStop(0.0, 'rgba(255, 248, 224, 0)');
  horiz.addColorStop(0.09, 'rgba(255, 246, 214, 0.92)');
  horiz.addColorStop(0.30, 'rgba(255, 240, 200, 0.62)');
  horiz.addColorStop(0.58, 'rgba(255, 232, 186, 0.30)');
  horiz.addColorStop(0.82, 'rgba(255, 226, 174, 0.09)');
  horiz.addColorStop(1.0, 'rgba(255, 226, 174, 0)');
  ctx.fillStyle = horiz;
  ctx.fillRect(0, 0, W, H);

  // Subtle multi-shaft modulation mimicking sunlit window panes + foliage gaps
  ctx.globalCompositeOperation = 'destination-in';
  const vert = ctx.createLinearGradient(0, 0, 0, H);
  vert.addColorStop(0.0, 'rgba(255,255,255,0)');
  vert.addColorStop(0.12, 'rgba(255,255,255,0.68)');
  vert.addColorStop(0.24, 'rgba(255,255,255,1.0)');
  vert.addColorStop(0.33, 'rgba(255,255,255,0.18)');
  vert.addColorStop(0.46, 'rgba(255,255,255,0.92)');
  vert.addColorStop(0.58, 'rgba(255,255,255,0.22)');
  vert.addColorStop(0.72, 'rgba(255,255,255,0.88)');
  vert.addColorStop(0.88, 'rgba(255,255,255,0.38)');
  vert.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a natural oblique low-iron glass window-light sheen coming from
 * the upper-left gallery window across both mirror panes while keeping the
 * etched portrait artwork crisp and readable.
 */
function createLeftMirrorSunlightGlintTexture(): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  ctx.save();
  ctx.translate(S * 0.5, S * 0.5);
  ctx.rotate(0.54); // aligned with upper-left diagonal sun ray
  const g = ctx.createLinearGradient(0, -S * 0.72, 0, S * 0.72);
  g.addColorStop(0.0, 'rgba(255, 246, 214, 0)');
  g.addColorStop(0.18, 'rgba(255, 250, 228, 0.72)');
  g.addColorStop(0.32, 'rgba(255, 244, 212, 0.08)');
  g.addColorStop(0.42, 'rgba(255, 252, 232, 0.88)');
  g.addColorStop(0.58, 'rgba(255, 242, 206, 0.14)');
  g.addColorStop(0.76, 'rgba(255, 240, 200, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-S * 0.9, -S * 0.72, S * 1.8, S * 1.44);
  ctx.restore();

  // Natural falloff from upper-left glass corner toward bottom-right
  ctx.globalCompositeOperation = 'destination-in';
  const lrMask = ctx.createLinearGradient(0, 0, S, S * 0.85);
  lrMask.addColorStop(0.0, 'rgba(255,255,255,1)');
  lrMask.addColorStop(0.48, 'rgba(255,255,255,0.62)');
  lrMask.addColorStop(1.0, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = lrMask;
  ctx.fillRect(0, 0, S, S);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  trackingPx: number,
  mode: 'fill' | 'stroke'
): void {
  const chars = Array.from(text);
  if (chars.length === 0) return;
  let totalWidth = 0;
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  for (let i = 0; i < widths.length; i += 1) {
    totalWidth += widths[i] + (i < widths.length - 1 ? trackingPx : 0);
  }
  let cursorX = centerX - totalWidth * 0.5;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    if (mode === 'stroke') {
      ctx.strokeText(chars[i], cursorX, centerY);
    } else {
      ctx.fillText(chars[i], cursorX, centerY);
    }
    cursorX += widths[i] + trackingPx;
  }
  ctx.textAlign = prevAlign;
}

export interface DewArtWallSignTextures {
  haloMap: THREE.CanvasTexture;
  shadowMap: THREE.CanvasTexture;
  faceMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates single-line architectural LED-strip / neon-flex lettering textures
 * for the centered common "DEW ART" gallery wall sign between the two portraits.
 *
 * Crafted as thin continuous warm-white silicone LED strips mounted on dark
 * micro aluminum channels — zero separate sweeping shine overlay.
 */
export function createDewArtWallSignTextures(
  maxAnisotropy = 4
): DewArtWallSignTextures {
  const W = 1280;
  const H = 300;
  const aniso = Math.min(16, Math.max(4, maxAnisotropy));
  const label = 'DEW ART';
  const tracking = 28;

  const setupSignFont = (ctx: CanvasRenderingContext2D) => {
    ctx.font = '300 132px "Syne", "Avenir Next", "Montserrat", -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
  };

  // 1. Soft elliptical warm-white wall bloom radiating behind the thin LED strips
  //    (strictly masked inside canvas bounds so zero rectangular edge ever appears)
  const haloC = document.createElement('canvas');
  haloC.width = W;
  haloC.height = H;
  const hCtx = haloC.getContext('2d')!;
  setupSignFont(hCtx);

  hCtx.save();
  hCtx.translate(W * 0.5, H * 0.5);
  hCtx.scale(1.0, H / W);
  const wallBloom = hCtx.createRadialGradient(0, 0, 20, 0, 0, W * 0.44);
  wallBloom.addColorStop(0, 'rgba(255, 226, 162, 0.36)');
  wallBloom.addColorStop(0.5, 'rgba(255, 214, 138, 0.16)');
  wallBloom.addColorStop(0.84, 'rgba(255, 210, 128, 0.04)');
  wallBloom.addColorStop(1, 'rgba(255, 210, 128, 0)');
  hCtx.fillStyle = wallBloom;
  hCtx.beginPath();
  hCtx.arc(0, 0, W * 0.44, 0, Math.PI * 2);
  hCtx.fill();
  hCtx.restore();

  // Outer warm golden LED strip diffusion hugging every letter tube
  hCtx.save();
  hCtx.filter = 'blur(20px)';
  hCtx.strokeStyle = 'rgba(255, 210, 120, 0.82)';
  hCtx.lineWidth = 24;
  drawTrackedText(hCtx, label, W * 0.5, H * 0.5, tracking, 'stroke');
  hCtx.restore();

  // Tight luminous warm-ivory corona right around the glowing LED strip filament
  hCtx.save();
  hCtx.filter = 'blur(8px)';
  hCtx.strokeStyle = 'rgba(255, 242, 204, 0.96)';
  hCtx.lineWidth = 14;
  drawTrackedText(hCtx, label, W * 0.5, H * 0.5, tracking, 'stroke');
  hCtx.restore();

  // Hard radial edge safety mask -> exact 0 alpha along all 4 borders
  hCtx.save();
  hCtx.globalCompositeOperation = 'destination-in';
  hCtx.translate(W * 0.5, H * 0.5);
  hCtx.scale(1.0, H / W);
  const edgeMask = hCtx.createRadialGradient(0, 0, W * 0.32, 0, 0, W * 0.49);
  edgeMask.addColorStop(0, 'rgba(255,255,255,1)');
  edgeMask.addColorStop(1, 'rgba(255,255,255,0)');
  hCtx.fillStyle = edgeMask;
  hCtx.fillRect(-W * 0.55, -W * 0.55, W * 1.1, W * 1.1);
  hCtx.restore();

  // 2. Subtle raised wall standoff drop shadow matching overhead-right gallery light
  const shadC = document.createElement('canvas');
  shadC.width = W;
  shadC.height = H;
  const sCtx = shadC.getContext('2d')!;
  setupSignFont(sCtx);
  sCtx.save();
  sCtx.filter = 'blur(7px)';
  sCtx.strokeStyle = 'rgba(14, 13, 12, 0.46)';
  sCtx.lineWidth = 18;
  drawTrackedText(sCtx, label, W * 0.5 - 5, H * 0.5 + 10, tracking, 'stroke');
  sCtx.restore();

  // 3. Slim continuous LED neon-flex strip lettering (channel backing + silicone diffuser + filament core)
  const faceC = document.createElement('canvas');
  faceC.width = W;
  faceC.height = H;
  const fCtx = faceC.getContext('2d')!;
  setupSignFont(fCtx);

  // Dark anodized aluminum mounting channel hugging behind each neon-flex strip
  fCtx.strokeStyle = '#262018';
  fCtx.lineWidth = 22;
  drawTrackedText(fCtx, label, W * 0.5, H * 0.5, tracking, 'stroke');

  // Hairline metallic channel rim
  fCtx.strokeStyle = '#5c4d37';
  fCtx.lineWidth = 16;
  drawTrackedText(fCtx, label, W * 0.5, H * 0.5, tracking, 'stroke');

  // Warm-amber silicone LED diffuser sleeve
  fCtx.strokeStyle = '#ffe3a8';
  fCtx.lineWidth = 12.5;
  drawTrackedText(fCtx, label, W * 0.5, H * 0.5, tracking, 'stroke');

  // Inner bright luminous warm-white LED strip core (looks genuinely like real LED strips!)
  fCtx.strokeStyle = '#fffef9';
  fCtx.lineWidth = 6.5;
  drawTrackedText(fCtx, label, W * 0.5, H * 0.5, tracking, 'stroke');

  // Tiny slim hairline mounting bar underneath for real architectural continuity
  const barY = H * 0.5 + 88;
  const barHalfW = 410;
  fCtx.strokeStyle = 'rgba(38, 32, 24, 0.72)';
  fCtx.lineWidth = 7;
  fCtx.beginPath();
  fCtx.moveTo(W * 0.5 - barHalfW, barY);
  fCtx.lineTo(W * 0.5 + barHalfW, barY);
  fCtx.stroke();
  fCtx.strokeStyle = 'rgba(255, 236, 192, 0.92)';
  fCtx.lineWidth = 3;
  fCtx.beginPath();
  fCtx.moveTo(W * 0.5 - barHalfW + 3, barY);
  fCtx.lineTo(W * 0.5 + barHalfW - 3, barY);
  fCtx.stroke();

  const mkTex = (c: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
  };

  const haloMap = mkTex(haloC, true);
  const shadowMap = mkTex(shadC, true);
  const faceMap = mkTex(faceC, true);

  return {
    haloMap,
    shadowMap,
    faceMap,
    dispose: () => {
      haloMap.dispose();
      shadowMap.dispose();
      faceMap.dispose();
    },
  };
}

export interface DewArtFuturisticSignTextures {
  haloMap: THREE.CanvasTexture;
  shadowMap: THREE.CanvasTexture;
  faceMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates ultra-crisp 2048px textures for the larger floating futuristic 3D
 * "DEW ART" category title ("THE COLLECTION" subtitle) centered above both frames.
 * Renders cleanly with subtle metallic bevel depth and soft ambient edge glow at any zoom.
 */
export function createDewArtFuturisticSignTextures(
  maxAnisotropy = 4
): DewArtFuturisticSignTextures {
  const W = 2048;
  const H = 512;
  const aniso = Math.min(16, Math.max(4, maxAnisotropy));

  const title = 'DEW ART';
  const subtitle = 'THE COLLECTION';
  const titleTracking = 58;
  const subTracking = 28;

  const mkTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = aniso;
    return t;
  };

  const haloC = document.createElement('canvas');
  haloC.width = W;
  haloC.height = H;
  const hCtx = haloC.getContext('2d')!;

  const shadC = document.createElement('canvas');
  shadC.width = W;
  shadC.height = H;
  const sCtx = shadC.getContext('2d')!;

  const faceC = document.createElement('canvas');
  faceC.width = W;
  faceC.height = H;
  const fCtx = faceC.getContext('2d')!;

  const haloMap = mkTex(haloC, true);
  const shadowMap = mkTex(shadC, true);
  const faceMap = mkTex(faceC, true);

  const renderAll = () => {
    // 1. Keep halo completely clear (no opaque white bloom behind clear acrylic slab)
    hCtx.clearRect(0, 0, W, H);

    // 2. Crisp down-right wall shadow cast by raised 3D lettering
    sCtx.clearRect(0, 0, W, H);
    sCtx.save();
    sCtx.textBaseline = 'middle';
    sCtx.filter = 'blur(10px)';
    sCtx.fillStyle = 'rgba(38, 37, 34, 0.24)';
    sCtx.font = '600 202px "Montserrat", "Avenir Next", "Outfit", -apple-system, sans-serif';
    drawTrackedText(sCtx, title, W * 0.5 + 16, 224, titleTracking, 'fill');
    sCtx.restore();

    sCtx.save();
    sCtx.textBaseline = 'middle';
    sCtx.filter = 'blur(5px)';
    sCtx.fillStyle = 'rgba(38, 37, 34, 0.18)';
    sCtx.font = '500 50px "Montserrat", "Avenir Next", "Outfit", -apple-system, sans-serif';
    drawTrackedText(sCtx, subtitle, W * 0.5 + 8, 384, subTracking, 'fill');
    sCtx.restore();

    // 3. Geometric 3D brushed-silver lettering face + subtle extruded thickness
    fCtx.clearRect(0, 0, W, H);
    fCtx.textBaseline = 'middle';
    fCtx.lineJoin = 'round';
    fCtx.lineCap = 'round';

    fCtx.font = '600 202px "Montserrat", "Avenir Next", "Outfit", -apple-system, sans-serif';
    // Stepped dark-silver 3D side extrusion matching upper-left daylight
    fCtx.fillStyle = '#5f6368';
    drawTrackedText(fCtx, title, W * 0.5 + 4, 217, titleTracking, 'fill');
    fCtx.fillStyle = '#71757a';
    drawTrackedText(fCtx, title, W * 0.5 + 2, 214, titleTracking, 'fill');

    // Brushed metallic silver front face gradient
    const metalGrad = fCtx.createLinearGradient(0, 128, 0, 296);
    metalGrad.addColorStop(0.0, '#c6c9cc');
    metalGrad.addColorStop(0.38, '#a3a7ab');
    metalGrad.addColorStop(0.72, '#8b8f94');
    metalGrad.addColorStop(1.0, '#a6aaae');
    fCtx.fillStyle = metalGrad;
    drawTrackedText(fCtx, title, W * 0.5, 212, titleTracking, 'fill');

    // Subtle top-left bevel specular catchline
    fCtx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
    fCtx.lineWidth = 2.0;
    drawTrackedText(fCtx, title, W * 0.5, 212, titleTracking, 'stroke');

    // Clean wide-tracked geometric subtitle "THE COLLECTION" (no divider rule)
    fCtx.font = '500 50px "Montserrat", "Avenir Next", "Outfit", -apple-system, sans-serif';
    fCtx.fillStyle = '#242527';
    drawTrackedText(fCtx, subtitle, W * 0.5, 376, subTracking, 'fill');

    haloMap.needsUpdate = true;
    shadowMap.needsUpdate = true;
    faceMap.needsUpdate = true;
  };

  renderAll();
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(renderAll);
  }

  return {
    haloMap,
    shadowMap,
    faceMap,
    dispose: () => {
      haloMap.dispose();
      shadowMap.dispose();
      faceMap.dispose();
    },
  };
}

export interface FloatingLabelTextures {
  shadowMap: THREE.CanvasTexture;
  metalMap: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates backgroundless floating polished-gunmetal captions ("SOLO" / "COUPLE")
 * with zero plaque, box, or border. Rendered on a real PBR MeshPhysicalMaterial.
 */
export function createFloatingShiningLabelTextures(
  labelText: string,
  maxAnisotropy = 4
): FloatingLabelTextures {
  const W = 1024;
  const H = 220;
  const aniso = Math.min(16, Math.max(4, maxAnisotropy));
  const text = (labelText || '').toUpperCase().slice(0, 24);
  const tracking = text.length <= 7 ? 26 : text.length > 13 ? 11 : 16;

  const setupFont = (ctx: CanvasRenderingContext2D) => {
    ctx.font = '600 78px "Montserrat", "Avenir Next", "Outfit", -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
  };

  const shadC = document.createElement('canvas');
  shadC.width = W;
  shadC.height = H;
  const sCtx = shadC.getContext('2d')!;

  const faceC = document.createElement('canvas');
  faceC.width = W;
  faceC.height = H;
  const fCtx = faceC.getContext('2d')!;

  const shadowMap = new THREE.CanvasTexture(shadC);
  shadowMap.colorSpace = THREE.SRGBColorSpace;
  shadowMap.minFilter = THREE.LinearMipmapLinearFilter;
  shadowMap.magFilter = THREE.LinearFilter;
  shadowMap.anisotropy = aniso;

  const metalMap = new THREE.CanvasTexture(faceC);
  metalMap.colorSpace = THREE.SRGBColorSpace;
  metalMap.minFilter = THREE.LinearMipmapLinearFilter;
  metalMap.magFilter = THREE.LinearFilter;
  metalMap.anisotropy = aniso;

  const renderLabel = () => {
    // 1. Crisp down-right shadow cast by raised 3D lettering (zero white halo)
    sCtx.clearRect(0, 0, W, H);
    setupFont(sCtx);
    sCtx.save();
    sCtx.filter = 'blur(6px)';
    sCtx.fillStyle = 'rgba(28, 25, 20, 0.34)';
    drawTrackedText(sCtx, text, W * 0.5 + 6, H * 0.5 + 7, tracking, 'fill');
    sCtx.restore();

    // 2. Warm matte bronze-espresso 3D metallic face
    fCtx.clearRect(0, 0, W, H);
    setupFont(fCtx);
    fCtx.fillStyle = '#2c2720';
    drawTrackedText(fCtx, text, W * 0.5 + 2, H * 0.5 + 2, tracking, 'fill');

    const metalGrad = fCtx.createLinearGradient(0, 74, 0, 146);
    metalGrad.addColorStop(0.0, '#6a6154');
    metalGrad.addColorStop(0.45, '#4b4338');
    metalGrad.addColorStop(1.0, '#39322a');
    fCtx.fillStyle = metalGrad;
    drawTrackedText(fCtx, text, W * 0.5, H * 0.5, tracking, 'fill');

    // Subtle warm top-bevel highlight
    fCtx.strokeStyle = 'rgba(220, 210, 194, 0.32)';
    fCtx.lineWidth = 1.6;
    drawTrackedText(fCtx, text, W * 0.5, H * 0.5, tracking, 'stroke');

    shadowMap.needsUpdate = true;
    metalMap.needsUpdate = true;
  };

  renderLabel();
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(renderLabel);
  }

  return {
    shadowMap,
    metalMap,
    dispose: () => {
      shadowMap.dispose();
      metalMap.dispose();
    },
  };
}

/**
 * Generates a tileable diagonal specular light-sweep texture masked by text alphaMap
 * so illuminated letters shimmer smoothly without any background glow box.
 */
export function createLetterShineSweepTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  // Diagonal warm-white liquid metallic glint stripe centered at x = 256
  ctx.save();
  ctx.translate(W * 0.5, H * 0.5);
  ctx.rotate(-0.34);
  const grad = ctx.createLinearGradient(-72, 0, 72, 0);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.28, 'rgba(255, 240, 200, 0.34)');
  grad.addColorStop(0.5, 'rgba(255, 253, 244, 1.0)');
  grad.addColorStop(0.72, 'rgba(255, 240, 200, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-72, -160, 144, 320);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a crisp museum-grade frosted placard texture placed on the front
 * lip of each individual product pedestal.
 */
export function createPlacardTexture(
  title: string,
  subtitleLine: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, 1024, 320);
  ctx.strokeStyle = '#121417';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 1004, 300);

  const eyebrow = (title || 'DEW ART').toUpperCase().slice(0, 24);
  ctx.fillStyle = '#0A0B0D';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 72px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(eyebrow, 512, 102);

  ctx.fillStyle = 'rgba(10, 11, 13, 0.22)';
  ctx.fillRect(192, 162, 640, 4);

  const mainLabel = (subtitleLine || '').toUpperCase().slice(0, 24);
  ctx.fillStyle = '#0A0B0D';
  ctx.font = '800 84px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(mainLabel, 512, 232);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(16, Math.max(4, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a fallback frosted silver mirror etching texture while the real
 * artwork image loads (or if offline).
 */
export function createArtworkPlaceholderTexture(
  title: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512);
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#DCE1E6');
  grad.addColorStop(0.5, '#EEF1F4');
  grad.addColorStop(1, '#CFD6DD');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft diagonal mirror sheen
  const sheen = ctx.createLinearGradient(80, 0, 420, 512);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(18, 20, 23, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 440, 440);

  ctx.fillStyle = '#4A525B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '300 28px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(title, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}
