import * as THREE from 'three';
import {
  createCoordinatePlaqueTexture,
  createRuneRingTexture,
  createSparkTexture,
  createSoftDustTexture,
} from './textures.js';

export const TILE_SIZE = 2.0;
export const BOARD_HALF = TILE_SIZE * 4; // 8.0

export function squareToWorld(sq) {
  const file = sq.charCodeAt(0) - 97; // 0..7 (a..h)
  const rank = parseInt(sq[1], 10) - 1; // 0..7 (1..8)
  const x = (file - 3.5) * TILE_SIZE;
  const z = (3.5 - rank) * TILE_SIZE;
  return new THREE.Vector3(x, 0, z);
}

export function coordsToSquare(file, rank) {
  return String.fromCharCode(97 + file) + String(rank + 1);
}

// Custom GLSL Volumetric Flickering Gothic Torch/Brazier Flame Shader
function createFlameMaterial(seedOffset = 0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seedOffset },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;
      varying float vHeight;
      void main() {
        vUv = uv;
        vHeight = uv.y;
        vec3 pos = position;
        float sway = sin(uTime * 5.2 + uSeed + uv.y * 5.5) * 0.14 * uv.y * uv.y;
        float swayZ = cos(uTime * 4.3 + uSeed * 1.7 + uv.y * 4.2) * 0.10 * uv.y * uv.y;
        float taper = 1.0 - smoothstep(0.25, 1.0, uv.y) * 0.62;
        pos.x = pos.x * taper + sway;
        pos.z = pos.z * taper + swayZ;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;
      varying float vHeight;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.08;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y);
        float n = fbm(vec2(p.x * 2.6 + uSeed, p.y * 3.4 - uTime * 3.1));
        float n2 = fbm(vec2(p.x * 5.0 - uSeed, p.y * 5.2 - uTime * 5.4));
        float radial = 1.0 - abs(p.x) * (1.15 + vHeight * 0.65);
        float shape = radial + (n * 0.58 + n2 * 0.25 - 0.34);
        float alpha = smoothstep(0.18, 0.65, shape) * (1.0 - smoothstep(0.68, 1.0, vHeight)) * smoothstep(0.0, 0.14, vHeight);
        if (alpha < 0.02) discard;

        vec3 core = vec3(1.0, 0.94, 0.68);
        vec3 mid = vec3(1.0, 0.46, 0.09);
        vec3 tip = vec3(0.75, 0.12, 0.02);
        vec3 col = mix(tip, mid, smoothstep(0.15, 0.6, shape));
        col = mix(col, core, smoothstep(0.55, 0.92, shape) * (1.0 - vHeight * 0.65));
        gl_FragColor = vec4(col * 1.45, alpha * 0.94);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// Low-lying swirling GLSL ground mist shader
function createGroundMistMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x6d82a0) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0; float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p); p *= 2.02; a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float dist = length(c);
        // Keep board center clear, thicken mist around perimeter & vault floor
        float ring = smoothstep(0.26, 0.62, dist) * (1.0 - smoothstep(0.76, 1.0, dist));
        float n1 = fbm(vUv * 5.0 + vec2(uTime * 0.04, -uTime * 0.03));
        float n2 = fbm(vUv * 9.0 + vec2(-uTime * 0.06, uTime * 0.02));
        float mist = smoothstep(0.32, 0.82, n1 * 0.65 + n2 * 0.45) * ring;
        gl_FragColor = vec4(uColor, mist * 0.34);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function buildFlamingBrazier(materials, seed) {
  const g = new THREE.Group();
  // Heavy stone pedestal + wrought iron tripod bowl
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.85, 8), materials.curbStone);
  ped.position.y = 0.425;
  ped.castShadow = true;
  ped.receiveShadow = true;

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.34, 0.52, 8), materials.forgedIron);
  bowl.position.y = 1.10;
  bowl.castShadow = true;

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.06, 6, 12), materials.brassTrim);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.34;

  // Glowing hot coal bed
  const coals = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: 0xff5a12 })
  );
  coals.scale.y = 0.38;
  coals.position.y = 1.24;

  // Crossed triple-plane volumetric GLSL flame
  const flameMat = createFlameMaterial(seed);
  const flameGeo = new THREE.PlaneGeometry(1.18, 1.92, 6, 12);
  flameGeo.translate(0, 0.96, 0);
  const flames = [];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.y = 1.26;
    f.rotation.y = (i * Math.PI) / 3;
    g.add(f);
    flames.push(f);
  }

  g.add(ped, bowl, rim, coals);
  return { group: g, flameMat, anchorOffset: new THREE.Vector3(0, 1.55, 0) };
}

function buildWallTorch(materials, seed) {
  const g = new THREE.Group();
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.22), materials.forgedIron);
  const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.08, 0.62, 7), materials.forgedIron);
  sconce.position.set(0, 0.14, 0.28);
  sconce.rotation.x = 0.32;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 6, 8), materials.brassTrim);
  collar.position.set(0, 0.42, 0.38);
  collar.rotation.x = Math.PI / 2 + 0.32;

  const flameMat = createFlameMaterial(seed);
  const flameGeo = new THREE.PlaneGeometry(0.68, 1.22, 4, 8);
  flameGeo.translate(0, 0.61, 0);
  for (let i = 0; i < 2; i++) {
    const f = new THREE.Mesh(flameGeo, flameMat);
    f.position.set(0, 0.40, 0.38);
    f.rotation.y = (i * Math.PI) / 2;
    g.add(f);
  }

  g.add(bracket, sconce, collar);
  return { group: g, flameMat };
}

export function buildGothicChamber(scene, materials) {
  const chamberGroup = new THREE.Group();
  scene.add(chamberGroup);

  const flameMaterials = [];
  const torchLights = [];
  const emberSources = [];

  // =========================================================================
  // 1. GIANT 8×8 ANCIENT STONE CHESSBOARD (individually beveled slabs)
  // =========================================================================
  const boardGroup = new THREE.Group();
  chamberGroup.add(boardGroup);

  const tileMeshes = [];
  const tileMap = new Map();
  const slabGeo = new THREE.BoxGeometry(TILE_SIZE - 0.035, 0.28, TILE_SIZE - 0.035);

  // Subtle dark stone under-slab so hairline gaps show real depth
  const underSlab = new THREE.Mesh(
    new THREE.BoxGeometry(TILE_SIZE * 8 + 0.4, 0.36, TILE_SIZE * 8 + 0.4),
    materials.forgedIron
  );
  underSlab.position.y = -0.22;
  underSlab.receiveShadow = true;
  boardGroup.add(underSlab);

  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const sq = coordsToSquare(file, rank);
      // Standard chess coloring: a1 (0,0) is dark!
      const isLight = (file + rank) % 2 === 1;
      const mat = isLight ? materials.boardLight : materials.boardDark;
      const tile = new THREE.Mesh(slabGeo, mat);

      const pos = squareToWorld(sq);
      // Slight ancient stone wear micro-jitter (keeps pieces visually flat!)
      const jitterY = (((file * 13 + rank * 29) % 7) - 3) * 0.0022;
      tile.position.set(pos.x, -0.14 + jitterY, pos.z);
      tile.receiveShadow = true;
      tile.castShadow = false;
      tile.userData.square = sq;
      boardGroup.add(tile);
      tileMeshes.push(tile);
      tileMap.set(sq, tile);
    }
  }

  // Two-tier chipped stone stepped curb border around the board
  const innerSpan = TILE_SIZE * 8 + 1.55;
  const outerSpan = TILE_SIZE * 8 + 3.05;

  const curbDefs = [
    [0, -0.22, -BOARD_HALF - 0.44, innerSpan, 0.36, 0.88],
    [0, -0.22, BOARD_HALF + 0.44, innerSpan, 0.36, 0.88],
    [-BOARD_HALF - 0.44, -0.22, 0, 0.88, 0.36, TILE_SIZE * 8 + 0.08],
    [BOARD_HALF + 0.44, -0.22, 0, 0.88, 0.36, TILE_SIZE * 8 + 0.08],
  ];
  for (const [x, y, z, w, h, d] of curbDefs) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materials.curbStone);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.castShadow = true;
    boardGroup.add(m);
  }

  // Lower outer stone step
  const lowerStep = new THREE.Mesh(
    new THREE.BoxGeometry(outerSpan, 0.34, outerSpan),
    materials.curbStone
  );
  lowerStep.position.y = -0.52;
  lowerStep.receiveShadow = true;
  boardGroup.add(lowerStep);

  // Brass inlay border strips framing the 8×8 grid
  const trimThick = 0.06;
  const trimLen = TILE_SIZE * 8 + 0.14;
  for (const [x, z, w, d] of [
    [0, -BOARD_HALF - 0.04, trimLen, trimThick],
    [0, BOARD_HALF + 0.04, trimLen, trimThick],
    [-BOARD_HALF - 0.04, 0, trimThick, trimLen],
    [BOARD_HALF + 0.04, 0, trimThick, trimLen],
  ]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), materials.brassTrim);
    trim.position.set(x, -0.015, z);
    boardGroup.add(trim);
  }

  // Carved A–H & 1–8 coordinate inlays on all 4 sides of the stone curb
  const plaqueGeo = new THREE.PlaneGeometry(0.68, 0.68);
  const files = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const ranks = ['1', '2', '3', '4', '5', '6', '7', '8'];

  for (let i = 0; i < 8; i++) {
    const fTex = createCoordinatePlaqueTexture(files[i]);
    const fMat = new THREE.MeshBasicMaterial({ map: fTex, transparent: true, depthWrite: false });
    const x = (i - 3.5) * TILE_SIZE;
    // South edge (White side)
    const pSouth = new THREE.Mesh(plaqueGeo, fMat);
    pSouth.rotation.x = -Math.PI / 2;
    pSouth.position.set(x, -0.032, BOARD_HALF + 0.45);
    boardGroup.add(pSouth);
    // North edge (Black side)
    const pNorth = new THREE.Mesh(plaqueGeo, fMat);
    pNorth.rotation.x = -Math.PI / 2;
    pNorth.rotation.z = Math.PI;
    pNorth.position.set(x, -0.032, -BOARD_HALF - 0.45);
    boardGroup.add(pNorth);

    const rTex = createCoordinatePlaqueTexture(ranks[i]);
    const rMat = new THREE.MeshBasicMaterial({ map: rTex, transparent: true, depthWrite: false });
    const z = (3.5 - i) * TILE_SIZE;
    // West edge
    const pWest = new THREE.Mesh(plaqueGeo, rMat);
    pWest.rotation.x = -Math.PI / 2;
    pWest.position.set(-BOARD_HALF - 0.45, -0.032, z);
    boardGroup.add(pWest);
    // East edge
    const pEast = new THREE.Mesh(plaqueGeo, rMat);
    pEast.rotation.x = -Math.PI / 2;
    pEast.rotation.z = Math.PI;
    pEast.position.set(BOARD_HALF + 0.45, -0.032, z);
    boardGroup.add(pEast);
  }

  // =========================================================================
  // 2. UNDERGROUND GOTHIC VAULT ARCHITECTURE (Piers, Pointed Rib Arches, Walls)
  // =========================================================================
  const vaultFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(92, 92),
    materials.vaultStone
  );
  vaultFloor.rotation.x = -Math.PI / 2;
  vaultFloor.position.y = -0.68;
  vaultFloor.receiveShadow = true;
  chamberGroup.add(vaultFloor);

  // Clustered Gothic Columns + Pointed Transverse Vault Ribs
  const bayZs = [-16, -8, 0, 8, 16];
  const pierX = 14.6;

  function makePointedArch(spanHalf, springY, apexY, thickness = 0.72) {
    const archGroup = new THREE.Group();
    const segs = 12;
    for (const side of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const x = side * spanHalf * (1 - t);
        const y = springY + (apexY - springY) * Math.sin(t * Math.PI * 0.5) * (0.85 + 0.15 * t);
        pts.push(new THREE.Vector3(x, y, 0));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, thickness * 0.5, 6, false), materials.vaultStone);
      rib.castShadow = false;
      rib.receiveShadow = true;
      archGroup.add(rib);
    }
    // Keystone boss at apex
    const key = new THREE.Mesh(new THREE.OctahedronGeometry(thickness * 0.72, 0), materials.curbStone);
    key.position.set(0, apexY + 0.05, 0);
    archGroup.add(key);
    return archGroup;
  }

  for (let idx = 0; idx < bayZs.length; idx++) {
    const bz = bayZs[idx];

    for (const side of [-1, 1]) {
      const px = side * pierX;
      // Clustered column pier
      const pierBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 2.2), materials.curbStone);
      pierBase.position.set(px, 0.2, bz);
      pierBase.receiveShadow = true;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 12.2, 8), materials.vaultStone);
      shaft.position.set(px, 7.0, bz);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 0.78, 0.9, 8), materials.curbStone);
      cap.position.set(px, 13.0, bz);
      chamberGroup.add(pierBase, shaft, cap);

      // Mounted Iron Wall Torch facing board on inner column bays
      if (idx >= 1 && idx <= 3) {
        const torch = buildWallTorch(materials, idx * 3.7 + side * 1.9);
        torch.group.position.set(px - side * 0.92, 4.8, bz);
        torch.group.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        chamberGroup.add(torch.group);
        flameMaterials.push(torch.flameMat);
        emberSources.push(new THREE.Vector3(px - side * 1.3, 5.4, bz));
      }
    }

    // Soaring transverse pointed vault rib spanning overhead!
    const arch = makePointedArch(pierX, 13.0, 21.8, 0.85);
    arch.position.z = bz;
    chamberGroup.add(arch);
  }

  // Deep Gothic perimeter enclosure walls (keeps chiaroscuro dark & cavernous)
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(38, 24, 1.6), materials.vaultStone);
  wallBack.position.set(0, 11, -22);
  const wallFront = new THREE.Mesh(new THREE.BoxGeometry(38, 24, 1.6), materials.vaultStone);
  wallFront.position.set(0, 11, 22);
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(1.6, 24, 46), materials.vaultStone);
  wallLeft.position.set(-18.2, 11, 0);
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(1.6, 24, 46), materials.vaultStone);
  wallRight.position.set(18.2, 11, 0);
  chamberGroup.add(wallBack, wallFront, wallLeft, wallRight);

  // Far Gothic pointed archway silhouette & subtle moonlit oculus high on back wall
  const northArch = makePointedArch(5.4, 0.0, 11.5, 1.1);
  northArch.position.set(0, 0, -21.0);
  chamberGroup.add(northArch);

  const oculusGlow = new THREE.Mesh(
    new THREE.CircleGeometry(2.8, 24),
    new THREE.MeshBasicMaterial({ color: 0x3b5f8f, transparent: true, opacity: 0.42 })
  );
  oculusGlow.position.set(0, 14.8, -21.05);
  chamberGroup.add(oculusGlow);

  // Scattered chipped masonry blocks & fallen stones outside the board
  const rubbleData = [
    [-10.8, -0.42, -9.6, 1.1, 0.55, 0.8, 0.4],
    [-11.8, -0.50, -8.5, 0.65, 0.36, 0.55, 1.1],
    [11.2, -0.44, 10.1, 1.2, 0.52, 0.9, -0.6],
    [10.4, -0.52, -10.8, 0.85, 0.42, 0.72, 0.8],
    [-10.6, -0.46, 10.6, 0.95, 0.48, 0.78, -0.3],
    [12.2, -0.48, -2.5, 0.75, 0.40, 0.62, 0.2],
    [-12.4, -0.48, 3.2, 0.80, 0.44, 0.65, 1.3],
  ];
  for (const [x, y, z, w, h, d, ry] of rubbleData) {
    const blk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), materials.curbStone);
    blk.position.set(x, y, z);
    blk.scale.set(w, h, d);
    blk.rotation.set(0.2, ry, 0.15);
    blk.receiveShadow = true;
    blk.castShadow = true;
    chamberGroup.add(blk);
  }

  // =========================================================================
  // 3. FOUR GIANT FLAMING CORNER BRAZIERS + DYNAMIC FLICKERING FIRE LIGHTS
  // =========================================================================
  const brazierCoords = [
    [-BOARD_HALF - 1.55, -0.35, -BOARD_HALF - 1.55],
    [BOARD_HALF + 1.55, -0.35, -BOARD_HALF - 1.55],
    [-BOARD_HALF - 1.55, -0.35, BOARD_HALF + 1.55],
    [BOARD_HALF + 1.55, -0.35, BOARD_HALF + 1.55],
  ];

  brazierCoords.forEach(([x, y, z], i) => {
    const b = buildFlamingBrazier(materials, i * 4.13);
    b.group.position.set(x, y, z);
    chamberGroup.add(b.group);
    flameMaterials.push(b.flameMat);
    emberSources.push(new THREE.Vector3(x, y + 1.65, z));

    // Warm chiaroscuro flickering fire PointLight
    const pl = new THREE.PointLight(0xff842c, 34, 28, 1.65);
    pl.position.set(x, y + 2.5, z);
    pl.castShadow = false;
    chamberGroup.add(pl);
    torchLights.push({ light: pl, baseIntensity: 34, seed: i * 2.17 });
  });

  // =========================================================================
  // 4. CHIAROSCURO LIGHTING (Cold Moonlight Key + Warm Fire Rim + Black-Side Sculpt Fill)
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0x9ac4f2, 0x4c301c, 0.96);
  chamberGroup.add(hemiLight);

  // Main cold silver-blue moonlight pouring from high vault oculus
  const moonKey = new THREE.DirectionalLight(0xcbe2ff, 2.55);
  moonKey.position.set(8.5, 22.0, -6.5);
  moonKey.castShadow = true;
  moonKey.shadow.mapSize.set(2048, 2048);
  moonKey.shadow.camera.near = 4;
  moonKey.shadow.camera.far = 48;
  moonKey.shadow.camera.left = -13;
  moonKey.shadow.camera.right = 13;
  moonKey.shadow.camera.top = 13;
  moonKey.shadow.camera.bottom = -13;
  moonKey.shadow.bias = -0.0005;
  moonKey.shadow.normalBias = 0.03;
  chamberGroup.add(moonKey);

  // Warm opposite-flank directional rim so dark basalt Black army shows crisp armor & faces!
  const warmFill = new THREE.DirectionalLight(0xffb46e, 1.35);
  warmFill.position.set(-10.0, 10.5, 12.0);
  chamberGroup.add(warmFill);

  // Cool back-rim grazing light from north arch + soft backlight wash behind rank 8 so Black army NEVER blends into dark wall!
  const northRim = new THREE.DirectionalLight(0xaad2ff, 1.35);
  northRim.position.set(-5.0, 9.5, -14.5);
  chamberGroup.add(northRim);

  // Dedicated warm front-key wash specifically lighting the FRONT faces of Black ranks 7 & 8!
  const blackFrontLight = new THREE.PointLight(0xffcb8c, 36, 22, 1.35);
  blackFrontLight.position.set(0, 5.2, -3.2);
  chamberGroup.add(blackFrontLight);

  // Pale misty silver-blue backdrop glow behind Black rank 8 to carve razor-sharp silhouettes!
  const northMistGlow = new THREE.PointLight(0x7fb4eb, 44, 24, 1.4);
  northMistGlow.position.set(0, 4.5, -11.5);
  chamberGroup.add(northMistGlow);

  // Soft Fresnel-faded volumetric silver-blue moonlight shafts (no hard cylinder edges!)
  const beamMat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0x8bb8e8) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float edge = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.8);
        float vert = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
        float alpha = edge * vert * 0.095;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const [bx, bz, rTop, rBot] of [
    [-2.4, -2.5, 1.8, 5.4],
    [3.8, 1.6, 1.5, 4.6],
  ]) {
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 22, 20, 1, true), beamMat);
    cone.position.set(bx, 10.5, bz);
    cone.rotation.z = 0.24;
    cone.rotation.x = -0.14;
    chamberGroup.add(cone);
  }

  // Low-lying drifting ground mist skimming the dark stone chamber floor
  const mistMat = createGroundMistMaterial();
  const mistPlane1 = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), mistMat);
  mistPlane1.rotation.x = -Math.PI / 2;
  mistPlane1.position.y = -0.20;
  const mistPlane2 = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), mistMat);
  mistPlane2.rotation.x = -Math.PI / 2;
  mistPlane2.rotation.z = 1.2;
  mistPlane2.position.y = 0.14;
  chamberGroup.add(mistPlane1, mistPlane2);

  // =========================================================================
  // 5. RISING SWIRLING EMBERS & FLOATING CHAMBER DUST MOTES
  // =========================================================================
  const sparkTex = createSparkTexture();
  const dustTex = createSoftDustTexture();

  const emberCount = 150;
  const emberPos = new Float32Array(emberCount * 3);
  const emberData = [];
  for (let i = 0; i < emberCount; i++) {
    const src = emberSources[i % emberSources.length];
    const age = Math.random();
    emberData.push({
      src,
      age,
      speed: 0.9 + Math.random() * 1.4,
      swirlR: 0.18 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    });
    emberPos[i * 3] = src.x;
    emberPos[i * 3 + 1] = src.y + age * 6;
    emberPos[i * 3 + 2] = src.z;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberPoints = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({
      size: 0.28,
      map: sparkTex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: 0xffa642,
    })
  );
  chamberGroup.add(emberPoints);

  // Slow ambient chamber dust motes catching moonlight
  const moteCount = 160;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeeds = [];
  for (let i = 0; i < moteCount; i++) {
    const x = (Math.random() - 0.5) * 26;
    const y = 0.5 + Math.random() * 12;
    const z = (Math.random() - 0.5) * 26;
    motePos[i * 3] = x;
    motePos[i * 3 + 1] = y;
    motePos[i * 3 + 2] = z;
    moteSeeds.push({ x, y, z, phase: Math.random() * Math.PI * 2 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motePoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      size: 0.16,
      map: dustTex,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      color: 0xc2d4ea,
    })
  );
  chamberGroup.add(motePoints);

  // =========================================================================
  // 6. ANCIENT RUNIC BOARD INDICATORS (Selection, Legal Moves, Capture, Check)
  // =========================================================================
  const overlayGroup = new THREE.Group();
  chamberGroup.add(overlayGroup);

  const goldRingTex = createRuneRingTexture('#e2be76', false);
  const dangerRingTex = createRuneRingTexture('#e33b28', true);
  const selectRingTex = createRuneRingTexture('#f7dca0', false);
  const hintRingTex = createRuneRingTexture('#54f0d0', false);

  const ringGeo = new THREE.PlaneGeometry(TILE_SIZE * 0.92, TILE_SIZE * 0.92);
  ringGeo.rotateX(-Math.PI / 2);

  const hoverMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ map: goldRingTex, transparent: true, opacity: 0.35, depthWrite: false })
  );
  hoverMesh.visible = false;
  hoverMesh.position.y = 0.022;
  overlayGroup.add(hoverMesh);

  const selectedMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ map: selectRingTex, transparent: true, opacity: 0.92, depthWrite: false })
  );
  selectedMesh.visible = false;
  selectedMesh.position.y = 0.026;
  overlayGroup.add(selectedMesh);

  const checkMesh = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      map: dangerRingTex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  checkMesh.visible = false;
  checkMesh.position.y = 0.030;
  overlayGroup.add(checkMesh);

  const lastMoveMeshes = [0, 1].map(() => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(TILE_SIZE * 0.96, TILE_SIZE * 0.96).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xc99c4e, transparent: true, opacity: 0.18, depthWrite: false })
    );
    m.visible = false;
    m.position.y = 0.016;
    overlayGroup.add(m);
    return m;
  });

  // AI Hint arcane emerald-cyan rings (from -> to)
  const hintMeshes = [0, 1].map(() => {
    const m = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        map: hintRingTex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    m.visible = false;
    m.position.y = 0.036;
    overlayGroup.add(m);
    return m;
  });

  const moveMarkerGroup = new THREE.Group();
  overlayGroup.add(moveMarkerGroup);
  const activeMoveMarkers = [];

  function setHoverSquare(sq) {
    if (!sq) {
      hoverMesh.visible = false;
      return;
    }
    const p = squareToWorld(sq);
    hoverMesh.position.set(p.x, 0.022, p.z);
    hoverMesh.visible = true;
  }

  function setSelectedSquare(sq) {
    if (!sq) {
      selectedMesh.visible = false;
      return;
    }
    const p = squareToWorld(sq);
    selectedMesh.position.set(p.x, 0.026, p.z);
    selectedMesh.visible = true;
  }

  function setLegalMoves(moves) {
    while (moveMarkerGroup.children.length) {
      moveMarkerGroup.remove(moveMarkerGroup.children[0]);
    }
    activeMoveMarkers.length = 0;
    for (const m of moves || []) {
      const isCap = Boolean(m.captured);
      const mesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          map: isCap ? dangerRingTex : goldRingTex,
          transparent: true,
          opacity: isCap ? 0.92 : 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const p = squareToWorld(m.to);
      mesh.position.set(p.x, 0.028, p.z);
      mesh.scale.setScalar(isCap ? 1.02 : 0.72);
      mesh.userData.isCap = isCap;
      moveMarkerGroup.add(mesh);
      activeMoveMarkers.push(mesh);
    }
  }

  function setLastMove(from, to) {
    if (!from || !to) {
      lastMoveMeshes[0].visible = false;
      lastMoveMeshes[1].visible = false;
      return;
    }
    const pf = squareToWorld(from);
    const pt = squareToWorld(to);
    lastMoveMeshes[0].position.set(pf.x, 0.016, pf.z);
    lastMoveMeshes[0].visible = true;
    lastMoveMeshes[1].position.set(pt.x, 0.016, pt.z);
    lastMoveMeshes[1].visible = true;
  }

  function setCheckSquare(sq) {
    if (!sq) {
      checkMesh.visible = false;
      return;
    }
    const p = squareToWorld(sq);
    checkMesh.position.set(p.x, 0.032, p.z);
    checkMesh.visible = true;
  }

  function setHintMove(from, to) {
    if (!from || !to) {
      hintMeshes[0].visible = false;
      hintMeshes[1].visible = false;
      return;
    }
    const pf = squareToWorld(from);
    const pt = squareToWorld(to);
    hintMeshes[0].position.set(pf.x, 0.036, pf.z);
    hintMeshes[0].visible = true;
    hintMeshes[1].position.set(pt.x, 0.036, pt.z);
    hintMeshes[1].visible = true;
  }

  function update(elapsed, dt) {
    // Update GLSL flames
    for (const fm of flameMaterials) {
      fm.uniforms.uTime.value = elapsed;
    }
    mistMat.uniforms.uTime.value = elapsed;

    // Organic flickering torch lights
    for (const tl of torchLights) {
      const f =
        Math.sin(elapsed * 7.8 + tl.seed) * 0.10 +
        Math.sin(elapsed * 14.3 + tl.seed * 2.1) * 0.06 +
        Math.cos(elapsed * 3.1 + tl.seed * 0.7) * 0.05;
      tl.light.intensity = tl.baseIntensity * (1 + f);
    }

    // Update rising swirling embers
    const ep = emberGeo.attributes.position.array;
    for (let i = 0; i < emberCount; i++) {
      const d = emberData[i];
      d.age += dt * 0.24 * d.speed;
      if (d.age > 1.0) {
        d.age = 0;
        d.phase = Math.random() * Math.PI * 2;
      }
      const h = d.age * 7.5;
      const r = d.swirlR * (0.5 + d.age * 1.4);
      const a = d.phase + elapsed * 1.8 + d.age * 4.0;
      ep[i * 3] = d.src.x + Math.cos(a) * r;
      ep[i * 3 + 1] = d.src.y + h;
      ep[i * 3 + 2] = d.src.z + Math.sin(a) * r;
    }
    emberGeo.attributes.position.needsUpdate = true;

    // Gently float chamber dust motes
    const mp = moteGeo.attributes.position.array;
    for (let i = 0; i < moteCount; i++) {
      const s = moteSeeds[i];
      mp[i * 3] = s.x + Math.sin(elapsed * 0.32 + s.phase) * 0.45;
      mp[i * 3 + 1] = s.y + Math.cos(elapsed * 0.24 + s.phase) * 0.35;
      mp[i * 3 + 2] = s.z + Math.sin(elapsed * 0.28 + s.phase * 1.4) * 0.45;
    }
    moteGeo.attributes.position.needsUpdate = true;

    // Pulse active rune overlays gently
    if (selectedMesh.visible) {
      selectedMesh.rotation.y = elapsed * 0.35;
    }
    if (checkMesh.visible) {
      const pulse = 0.94 + Math.sin(elapsed * 6.5) * 0.10;
      checkMesh.scale.setScalar(pulse);
      checkMesh.rotation.y = -elapsed * 0.55;
    }
    for (const m of activeMoveMarkers) {
      m.rotation.y = elapsed * (m.userData.isCap ? -0.65 : 0.4);
    }
    if (hintMeshes[0].visible) {
      const s = 0.96 + Math.sin(elapsed * 5.2) * 0.08;
      hintMeshes[0].rotation.y = elapsed * 0.85;
      hintMeshes[1].rotation.y = -elapsed * 0.85;
      hintMeshes[0].scale.setScalar(s);
      hintMeshes[1].scale.setScalar(s);
    }
  }

  return {
    group: chamberGroup,
    tileMeshes,
    tileMap,
    setHoverSquare,
    setSelectedSquare,
    setLegalMoves,
    setLastMove,
    setCheckSquare,
    setHintMove,
    update,
  };
}
