import * as THREE from 'three';

/**
 * Generates a calm, moody-neutral gallery wall texture calibrated for evening
 * (golden-hour) frosted mirror reflections so etched portrait art stays deep,
 * rich, and high-contrast while catching subtle warm-left / cool-right sheen.
 */
function createEveningGalleryWallTexture(
  width: number,
  height: number,
  variant: 'front' | 'right' | 'back'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Deep charcoal-obsidian gallery gradient (neutral, zero yellow cast) for rich dark mirror depth
  const baseGrad = ctx.createLinearGradient(0, 0, 0, height);
  baseGrad.addColorStop(0.0, '#343840');
  baseGrad.addColorStop(0.28, '#1b1e24');
  baseGrad.addColorStop(0.66, '#0e1014');
  baseGrad.addColorStop(1.0, '#08090c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  if (variant === 'front') {
    // Deep rich center darkness behind viewer for unmistakable regular-view mirror darkness
    const centerDark = ctx.createRadialGradient(
      width * 0.50,
      height * 0.52,
      width * 0.05,
      width * 0.50,
      height * 0.52,
      width * 0.44
    );
    centerDark.addColorStop(0.0, 'rgba(3, 4, 6, 0.92)');
    centerDark.addColorStop(0.62, 'rgba(6, 7, 10, 0.68)');
    centerDark.addColorStop(1.0, 'rgba(6, 7, 10, 0.0)');
    ctx.fillStyle = centerDark;
    ctx.fillRect(0, 0, width, height);

    // Subtle crisp neutral daylight window bounce (zero yellow tint)
    ctx.save();
    ctx.filter = 'blur(22px)';
    ctx.fillStyle = 'rgba(228, 232, 238, 0.24)';
    ctx.beginPath();
    ctx.moveTo(width * 0.68, height * 0.16);
    ctx.lineTo(width * 0.96, height * 0.24);
    ctx.lineTo(width * 0.92, height * 0.84);
    ctx.lineTo(width * 0.62, height * 0.76);
    ctx.closePath();
    ctx.fill();

    // Soft cool skylight bounce panel on opposite side for clear light-vs-dark balance
    ctx.fillStyle = 'rgba(218, 226, 238, 0.22)';
    ctx.beginPath();
    ctx.moveTo(width * 0.06, height * 0.18);
    ctx.lineTo(width * 0.28, height * 0.14);
    ctx.lineTo(width * 0.26, height * 0.78);
    ctx.lineTo(width * 0.04, height * 0.82);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (variant === 'right') {
    ctx.fillStyle = 'rgba(210, 218, 228, 0.12)';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.filter = 'blur(16px)';
    ctx.fillStyle = 'rgba(228, 234, 242, 0.22)';
    ctx.fillRect(width * 0.14, height * 0.16, width * 0.28, height * 0.68);
    ctx.fillRect(width * 0.48, height * 0.18, width * 0.28, height * 0.66);
    ctx.restore();
  } else {
    const bGrad = ctx.createLinearGradient(0, 0, width, 0);
    bGrad.addColorStop(0.0, 'rgba(200, 208, 220, 0.10)');
    bGrad.addColorStop(1.0, 'rgba(110, 122, 138, 0.08)');
    ctx.fillStyle = bGrad;
    ctx.fillRect(0, 0, width, height);
  }

  // Crisp dark vertical plaster shadow-gap seams for realistic perspective cues
  const seams = variant === 'front' ? [0.22, 0.5, 0.78] : [0.34, 0.66];
  ctx.fillStyle = 'rgba(3, 4, 6, 0.70)';
  const seamW = Math.max(2, Math.round(width * 0.0025));
  for (const s of seams) {
    ctx.fillRect(Math.round(width * s), 0, seamW, height);
  }

  // Deep baseboard shadow trim
  ctx.fillStyle = 'rgba(3, 4, 6, 0.82)';
  ctx.fillRect(0, Math.round(height * 0.86), width, Math.max(4, Math.round(height * 0.012)));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft golden-hour evening window on the LEFT wall (`-X`) with
 * warm sunset-amber sky, gentle dusk twilight fade, subtle foliage silhouettes,
 * and slim dark mullions — gentle enough to gleam silky warm reflections on
 * mirrors without ever washing out etched portrait details.
 */
function createEveningWindowTexture(width: number, height: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0.0, '#c8d2de'); // crisp cool sky above
  skyGrad.addColorStop(0.35, '#eef1f5'); // neutral clear daylight
  skyGrad.addColorStop(0.70, '#e8ecf1'); // soft silver-white daylight
  skyGrad.addColorStop(1.0, '#aeb6c2'); // cool slate horizon
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // Clean neutral-white daylight glow core (zero yellow/amber tint!)
  const sunGrad = ctx.createRadialGradient(
    width * 0.36,
    height * 0.44,
    width * 0.02,
    width * 0.36,
    height * 0.44,
    width * 0.56
  );
  sunGrad.addColorStop(0.0, 'rgba(252, 253, 255, 0.94)');
  sunGrad.addColorStop(0.28, 'rgba(238, 242, 248, 0.68)');
  sunGrad.addColorStop(0.68, 'rgba(210, 218, 230, 0.28)');
  sunGrad.addColorStop(1.0, 'rgba(210, 218, 230, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle soft botanical branch & leaf silhouettes outside the evening glass
  ctx.save();
  ctx.filter = 'blur(7px)';
  ctx.fillStyle = 'rgba(54, 62, 50, 0.28)';
  const leaves: Array<[number, number, number, number, number]> = [
    [0.14, 0.26, 0.08, 0.025, 0.45],
    [0.24, 0.18, 0.07, 0.022, -0.25],
    [0.18, 0.38, 0.09, 0.028, 0.32],
    [0.32, 0.31, 0.07, 0.022, 0.52],
    [0.44, 0.22, 0.06, 0.02, -0.35],
    [0.11, 0.52, 0.08, 0.024, 0.28],
    [0.28, 0.46, 0.075, 0.022, -0.18],
    [0.54, 0.36, 0.065, 0.02, 0.4],
  ];
  for (const [lx, ly, rx, ry, rot] of leaves) {
    ctx.beginPath();
    ctx.ellipse(lx * width, ly * height, rx * width, ry * height, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Deep matte-black architectural window mullions & transoms
  ctx.fillStyle = '#0c0e12';
  const border = Math.round(width * 0.032);
  ctx.fillRect(0, 0, width, border);
  ctx.fillRect(0, height - border, width, border);
  ctx.fillRect(0, 0, border, height);
  ctx.fillRect(width - border, 0, border, height);

  const mW = Math.max(6, Math.round(width * 0.022));
  ctx.fillRect(Math.round(width * 0.34 - mW * 0.5), 0, mW, height);
  ctx.fillRect(Math.round(width * 0.67 - mW * 0.5), 0, mW, height);
  ctx.fillRect(0, Math.round(height * 0.36 - mW * 0.5), width, mW);
  ctx.fillRect(0, Math.round(height * 0.70 - mW * 0.5), width, mW);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a calm honed slate floor with a gentle golden-hour evening bounce patch.
 */
function createEveningFloorTexture(size: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#14171c';
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.filter = 'blur(18px)';
  const fg = ctx.createLinearGradient(size * 0.1, size * 0.25, size * 0.88, size * 0.78);
  fg.addColorStop(0.0, 'rgba(216, 222, 232, 0.30)');
  fg.addColorStop(0.45, 'rgba(182, 190, 202, 0.16)');
  fg.addColorStop(1.0, 'rgba(40, 44, 52, 0.0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(size * 0.08, size * 0.18);
  ctx.lineTo(size * 0.68, size * 0.32);
  ctx.lineTo(size * 0.84, size * 0.82);
  ctx.lineTo(size * 0.16, size * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a calm, balanced golden-hour evening gallery environment for mirror,
 * frame, DEW ART plaque, and metallic caption reflections:
 * - Deep neutral slate-gray walls so silvered mirrors keep rich dark contrast
 * - Gentle amber evening multi-pane window on the LEFT (-X) side
 * - Cool twilight fill bounce on the RIGHT (+X) wall
 * - Soft twin overhead linear profile lights matching the studio fixtures
 */
export function buildMirrorReflectionEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x111318);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const addPanel = (
    w: number,
    h: number,
    color: number,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    intensity = 1.0,
    map?: THREE.Texture
  ) => {
    const geo = track(new THREE.PlaneGeometry(w, h));
    const c = new THREE.Color(color).multiplyScalar(intensity);
    const mat = track(
      new THREE.MeshBasicMaterial({
        color: c,
        map: map ?? null,
        side: THREE.DoubleSide,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    envScene.add(mesh);
  };

  const roomW = 20;
  const roomH = 12;
  const roomD = 18;
  const yFloor = -3.8;
  const yCeil = yFloor + roomH; // +8.2
  const yMid = (yFloor + yCeil) / 2; // +2.2

  const frontWallTex = track(createEveningGalleryWallTexture(1024, 512, 'front'));
  const rightWallTex = track(createEveningGalleryWallTexture(512, 512, 'right'));
  const backWallTex = track(createEveningGalleryWallTexture(512, 512, 'back'));
  const windowTex = track(createEveningWindowTexture(512, 768));
  const floorTex = track(createEveningFloorTexture(512));

  // 1. Deep calm matte gallery ceiling
  addPanel(roomW, roomD, 0x2a2e36, [0, yCeil, 0], [Math.PI / 2, 0, 0], 0.80);

  // 2. Honed dark slate floor with gentle neutral daylight bounce
  addPanel(roomW, roomD, 0xffffff, [0, yFloor, 0], [-Math.PI / 2, 0, 0], 0.76, floorTex);

  // 3. Deep obsidian-charcoal gallery walls (bold regular mirror darkness & contrast)
  const frontZ = roomD / 2;
  addPanel(roomW, roomH, 0xffffff, [0, yMid, frontZ], [0, Math.PI, 0], 0.78, frontWallTex);
  addPanel(roomW, roomH, 0xffffff, [0, yMid, -roomD / 2], [0, 0, 0], 0.72, backWallTex);
  addPanel(roomD, roomH, 0xffffff, [roomW / 2, yMid, 0], [0, -Math.PI / 2, 0], 0.78, rightWallTex);
  addPanel(roomD, roomH, 0x1e2128, [-roomW / 2, yMid, 0], [0, Math.PI / 2, 0], 0.72);

  // 4. Crisp neutral daylight multi-pane window on LEFT (-X) wall (zero yellow tint)
  addPanel(10.2, 8.4, 0xffffff, [-roomW / 2 + 0.08, yMid + 0.55, 2.4], [0, Math.PI / 2, 0], 1.85, windowTex);
  addPanel(5.2, 4.8, 0xeef2f7, [-7.8, 2.35, 7.6], [0, Math.PI * 0.72, 0], 1.38, windowTex);
  addPanel(6.8, 5.0, 0xe4e8ee, [-5.4, 2.1, frontZ - 0.12], [0, Math.PI, 0], 0.62);

  // 5. Twin slim matte-black overhead linear profile lights — bright crisp neutral LED strips reflecting cleanly on mirrors
  addPanel(1.9, 0.30, 0x040508, [-2.2, 2.52, frontZ - 0.16], [0, Math.PI, 0], 1.0);
  addPanel(1.78, 0.16, 0xf8fbff, [-2.2, 2.52, frontZ - 0.18], [0, Math.PI, 0], 3.15);
  addPanel(1.9, 0.30, 0x040508, [2.2, 2.52, frontZ - 0.16], [0, Math.PI, 0], 1.0);
  addPanel(1.78, 0.16, 0xf8fbff, [2.2, 2.52, frontZ - 0.18], [0, Math.PI, 0], 3.15);

  // Soft architectural cove strip for bevels & DEW ART metallic sheen
  addPanel(16.0, 0.22, 0xf2f5f9, [0, 5.1, frontZ - 0.18], [0, Math.PI, 0], 1.35);

  // Subtle cool sky bounce on right wall
  addPanel(5.8, 6.2, 0xcad8eb, [roomW / 2 - 0.14, 1.8, 5.0], [0, -Math.PI / 2, 0], 0.88);

  // Soft low neutral bounce catching SOLO / COUPLE metallic letters cleanly
  addPanel(14.5, 0.32, 0xe6e8ec, [-0.8, -0.55, frontZ - 0.18], [0, Math.PI, 0], 0.85);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();
  const target = pmrem.fromScene(envScene, 0.005);
  pmrem.dispose();

  for (const d of disposables) d.dispose();
  return target;
}
