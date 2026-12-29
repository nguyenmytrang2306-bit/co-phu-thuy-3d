import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function drawCracks(ctx, w, h, rand, count, color, alpha, widthMax = 2.0) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    let x = rand() * w;
    let y = rand() * h;
    let ang = rand() * Math.PI * 2;
    const segs = 5 + Math.floor(rand() * 9);
    ctx.globalAlpha = alpha * (0.55 + rand() * 0.45);
    ctx.lineWidth = 0.5 + rand() * widthMax;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < segs; s++) {
      const len = 10 + rand() * 28;
      ang += (rand() - 0.5) * 1.15;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      ctx.lineTo(x, y);
      // Branching micro fissure
      if (rand() < 0.35) {
        const bAng = ang + (rand() < 0.5 ? 0.65 : -0.65) * (0.6 + rand() * 0.6);
        const bLen = 8 + rand() * 18;
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(bAng) * bLen, y + Math.sin(bAng) * bLen);
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawStoneGrain(ctx, w, h, rand, baseRGB, spread, blobs = 260, specks = 3200) {
  ctx.fillStyle = `rgb(${baseRGB[0]},${baseRGB[1]},${baseRGB[2]})`;
  ctx.fillRect(0, 0, w, h);

  // Soft mineral mottling
  for (let i = 0; i < blobs; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 12 + rand() * 58;
    const delta = (rand() - 0.5) * spread * 2;
    const cr = Math.max(0, Math.min(255, Math.round(baseRGB[0] + delta)));
    const cg = Math.max(0, Math.min(255, Math.round(baseRGB[1] + delta * 0.96)));
    const cb = Math.max(0, Math.min(255, Math.round(baseRGB[2] + delta * 0.92)));
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${cr},${cg},${cb},0.22)`);
    grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine mineral pitting & sand grit
  for (let i = 0; i < specks; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const s = 0.8 + rand() * 2.1;
    const dark = rand() < 0.58;
    ctx.fillStyle = dark ? 'rgba(12,10,8,0.16)' : 'rgba(255,250,240,0.12)';
    ctx.fillRect(x, y, s, s);
  }
}

function makeTexture(canvas, isSRGB = true, repeat = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createStoneTextureSet({
  seed = 101,
  size = 512,
  baseRGB = [212, 202, 184],
  spread = 26,
  crackColor = '#3f382e',
  crackCount = 26,
  roughBase = 175,
  wetPuddles = 0,
  dustBottom = true,
  repeat = 1,
}) {
  const rand = mulberry32(seed);
  const diffC = makeCanvas(size, size);
  const bumpC = makeCanvas(size, size);
  const roughC = makeCanvas(size, size);

  const dCtx = diffC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  const rCtx = roughC.getContext('2d');

  // Albedo
  drawStoneGrain(dCtx, size, size, rand, baseRGB, spread, 240, 3400);
  if (dustBottom) {
    const dustGrad = dCtx.createLinearGradient(0, size * 0.65, 0, size);
    dustGrad.addColorStop(0, 'rgba(38,34,28,0)');
    dustGrad.addColorStop(1, 'rgba(32,29,24,0.28)');
    dCtx.fillStyle = dustGrad;
    dCtx.fillRect(0, 0, size, size);
  }
  // Heavy deep fracture cracks & battle scars
  drawCracks(dCtx, size, size, rand, crackCount, crackColor, 0.88, 2.6);
  drawCracks(dCtx, size, size, mulberry32(seed + 412), Math.floor(crackCount * 0.45), '#080706', 0.65, 3.4);

  // Chiseled battle chips / weathering pits
  for (let i = 0; i < 42; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const cr = 3 + rand() * 9;
    dCtx.fillStyle = 'rgba(12, 10, 9, 0.32)';
    dCtx.beginPath();
    dCtx.arc(cx, cy, cr, 0, Math.PI * 2);
    dCtx.fill();
  }

  // Bump map (deep gouged fissures & rough chiseled grain)
  const bRand = mulberry32(seed + 777);
  drawStoneGrain(bCtx, size, size, bRand, [145, 145, 145], 44, 220, 4400);
  const cRand = mulberry32(seed + 999);
  drawCracks(bCtx, size, size, cRand, crackCount, '#050505', 1.0, 3.2);
  drawCracks(bCtx, size, size, mulberry32(seed + 412), Math.floor(crackCount * 0.45), '#000000', 0.95, 4.0);
  // Crisp bright chipped bevel ridge beside cracks
  drawCracks(bCtx, size, size, mulberry32(seed + 999), Math.floor(crackCount * 0.6), '#f0f0f0', 0.42, 1.2);

  // Roughness map (lower value = shinier/wetter)
  const rRand = mulberry32(seed + 555);
  drawStoneGrain(rCtx, size, size, rRand, [roughBase, roughBase, roughBase], 32, 150, 1400);
  if (wetPuddles > 0) {
    for (let i = 0; i < wetPuddles; i++) {
      const x = rRand() * size;
      const y = rRand() * size;
      const rad = 28 + rRand() * 88;
      const g = rCtx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(36,36,36,0.82)');
      g.addColorStop(0.65, 'rgba(65,65,65,0.45)');
      g.addColorStop(1, 'rgba(120,120,120,0)');
      rCtx.fillStyle = g;
      rCtx.beginPath();
      rCtx.arc(x, y, rad, 0, Math.PI * 2);
      rCtx.fill();
    }
  }
  drawCracks(rCtx, size, size, mulberry32(seed + 999), crackCount, '#ebebeb', 0.8, 2.0);

  return {
    map: makeTexture(diffC, true, repeat),
    bumpMap: makeTexture(bumpC, false, repeat),
    roughnessMap: makeTexture(roughC, false, repeat),
  };
}

export function createBoardTileTextureSet(isLight) {
  const size = 512;
  const set = createStoneTextureSet({
    seed: isLight ? 401 : 809,
    size,
    baseRGB: isLight ? [206, 194, 172] : [36, 40, 48],
    spread: isLight ? 24 : 18,
    crackColor: isLight ? '#4b4135' : '#0b0d12',
    crackCount: isLight ? 22 : 18,
    roughBase: isLight ? 168 : 96,
    wetPuddles: isLight ? 3 : 10,
    dustBottom: false,
    repeat: 1,
  });

  // Add subtle carved stone slab beveled dark seam & chipped corners
  const dCtx = set.map.image.getContext('2d');
  dCtx.strokeStyle = isLight ? 'rgba(55,46,36,0.55)' : 'rgba(6,8,12,0.82)';
  dCtx.lineWidth = 14;
  dCtx.strokeRect(7, 7, size - 14, size - 14);

  dCtx.strokeStyle = isLight ? 'rgba(255,248,232,0.22)' : 'rgba(120,136,162,0.16)';
  dCtx.lineWidth = 3;
  dCtx.strokeRect(18, 18, size - 36, size - 36);
  set.map.needsUpdate = true;

  const bCtx = set.bumpMap.image.getContext('2d');
  bCtx.strokeStyle = '#181818';
  bCtx.lineWidth = 16;
  bCtx.strokeRect(8, 8, size - 16, size - 16);
  set.bumpMap.needsUpdate = true;

  return set;
}

export function createVaultMasonryTextureSet() {
  const size = 512;
  const rand = mulberry32(2026);
  const diffC = makeCanvas(size, size);
  const bumpC = makeCanvas(size, size);
  const roughC = makeCanvas(size, size);

  const dCtx = diffC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  const rCtx = roughC.getContext('2d');

  drawStoneGrain(dCtx, size, size, rand, [58, 60, 66], 18, 180, 2600);
  drawStoneGrain(bCtx, size, size, mulberry32(2027), [150, 150, 150], 24, 140, 2000);
  drawStoneGrain(rCtx, size, size, mulberry32(2028), [185, 185, 185], 30, 120, 1000);

  // Ashlar stone blocks
  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const tone = Math.round((rand() - 0.5) * 20);
      dCtx.fillStyle = `rgba(${56 + tone},${58 + tone},${64 + tone},0.48)`;
      dCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      // Dark mortar groove
      dCtx.strokeStyle = 'rgba(14,15,18,0.88)';
      dCtx.lineWidth = 4;
      dCtx.strokeRect(x, y, colW, rowH);

      bCtx.strokeStyle = '#121212';
      bCtx.lineWidth = 6;
      bCtx.strokeRect(x, y, colW, rowH);
    }
  }

  // Damp vertical seepage streaks
  for (let i = 0; i < 18; i++) {
    const x = rand() * size;
    const w = 8 + rand() * 24;
    const g = dCtx.createLinearGradient(x, 0, x, size);
    g.addColorStop(0, 'rgba(12,16,20,0.42)');
    g.addColorStop(0.5, 'rgba(18,24,28,0.18)');
    g.addColorStop(1, 'rgba(12,16,20,0.38)');
    dCtx.fillStyle = g;
    dCtx.fillRect(x, 0, w, size);

    rCtx.fillStyle = 'rgba(72,72,72,0.45)';
    rCtx.fillRect(x, 0, w, size);
  }

  return {
    map: makeTexture(diffC, true, 2),
    bumpMap: makeTexture(bumpC, false, 2),
    roughnessMap: makeTexture(roughC, false, 2),
  };
}

export function createCoordinatePlaqueTexture(label) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  // Subtle chiseled diamond recess
  ctx.strokeStyle = 'rgba(188, 152, 92, 0.36)';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, 96, 96);

  // Deep shadow (carved bevel)
  ctx.font = '700 66px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(10, 8, 6, 0.88)';
  ctx.fillText(label, 67, 68);

  // Tarnished gold-ivory carved relief
  ctx.fillStyle = '#c8aa74';
  ctx.fillText(label, 64, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createSoftDustTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(225, 218, 205, 0.92)');
  g.addColorStop(0.4, 'rgba(190, 182, 170, 0.52)');
  g.addColorStop(0.75, 'rgba(140, 134, 126, 0.16)');
  g.addColorStop(1, 'rgba(120, 115, 110, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSparkTexture() {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 252, 232, 1)');
  g.addColorStop(0.28, 'rgba(255, 194, 88, 0.92)');
  g.addColorStop(0.65, 'rgba(235, 92, 24, 0.35)');
  g.addColorStop(1, 'rgba(180, 40, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRuneRingTexture(colorHex = '#d8b472', isDanger = false) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const cx = 128, cy = 128;
  // Soft inner glow
  const glow = ctx.createRadialGradient(cx, cy, 42, cx, cy, 122);
  if (isDanger) {
    glow.addColorStop(0, 'rgba(185, 36, 24, 0.04)');
    glow.addColorStop(0.7, 'rgba(215, 48, 30, 0.36)');
    glow.addColorStop(1, 'rgba(185, 36, 24, 0)');
  } else {
    glow.addColorStop(0, 'rgba(218, 184, 118, 0.05)');
    glow.addColorStop(0.72, 'rgba(218, 184, 118, 0.28)');
    glow.addColorStop(1, 'rgba(218, 184, 118, 0)');
  }
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, 122, 0, Math.PI * 2);
  ctx.fill();

  // Outer carved circle + inner dashed circle
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 98, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.2;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.arc(cx, cy, 80, 0, Math.PI * 2);
  ctx.stroke();

  // 8 Gothic compass ticks
  ctx.globalAlpha = 0.92;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 76, cy + Math.sin(a) * 76);
    ctx.lineTo(cx + Math.cos(a) * 106, cy + Math.sin(a) * 106);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Builds a custom chiaroscuro PMREM environment map (cold silver skylight + warm amber fire walls)
export function createChamberEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0e16);

  // Cold silver-blue oculus overhead
  const skyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7aa4d6).multiplyScalar(2.4), side: THREE.DoubleSide })
  );
  skyPanel.position.set(0, 14, 0);
  skyPanel.rotation.x = Math.PI / 2;
  envScene.add(skyPanel);

  // Warm flickering torch bands on four flanks
  const torchMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xff8e36).multiplyScalar(3.2),
    side: THREE.DoubleSide,
  });
  const positions = [
    [-12, 3, -6], [-12, 3, 6],
    [12, 3, -6], [12, 3, 6],
    [-6, 3, -12], [6, 3, -12],
    [-6, 3, 12], [6, 3, 12],
  ];
  for (const [x, y, z] of positions) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 8), torchMat);
    m.position.set(x, y, z);
    envScene.add(m);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}
