import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

function loadGltf(url) {
  return new Promise((resolve, reject) => gltfLoader.load(url, resolve, undefined, reject));
}

function loadTex(url, isSRGB = false, repeat = 2) {
  const t = texLoader.load(url);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// =========================================================================
// PETRIFICATION <-> LIVING HUMAN SHADER PATCH (Three.js r188 SkinnedMesh-safe!)
// White Living = Shining Holy Silver-Ivory Plate & Gold Trim (NEVER turns black!)
// Black Living = Dark Obsidian-Iron Plate & Fiery Bronze Trim (NEVER turns white!)
// Frozen Stone matches shared frozen material seamlessly -> ZERO flash on swap!
// =========================================================================
function patchPetrifyMaterial(mat, unitUniforms, isWhite) {
  const stoneColor = isWhite ? new THREE.Color(0xe6dcc8) : new THREE.Color(0x505a6c);
  const livingBase = isWhite ? new THREE.Color(0xdfd6c5) : new THREE.Color(0x232833);
  const livingHi = isWhite ? new THREE.Color(0xfff5dc) : new THREE.Color(0x9a7558);
  const waveGlow = isWhite ? new THREE.Color(1.45, 1.18, 0.52) : new THREE.Color(1.75, 0.62, 0.16);
  const stoneRough = isWhite ? 0.64 : 0.36;
  const stoneMetal = isWhite ? 0.08 : 0.28;
  const livingMetal = isWhite ? 0.72 : 0.78;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uUnpetrifyY = unitUniforms.uUnpetrifyY;
    shader.uniforms.uStoneCol = { value: stoneColor };
    shader.uniforms.uLivingBase = { value: livingBase };
    shader.uniforms.uLivingHi = { value: livingHi };
    shader.uniforms.uWaveGlow = { value: waveGlow };
    shader.uniforms.uStoneRough = { value: stoneRough };
    shader.uniforms.uStoneMetal = { value: stoneMetal };
    shader.uniforms.uLivingMetal = { value: livingMetal };

    shader.vertexShader = `varying vec3 vPetrifyWorldPos;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vPetrifyWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
    );

    shader.fragmentShader =
      `uniform float uUnpetrifyY;
      uniform vec3 uStoneCol;
      uniform vec3 uLivingBase;
      uniform vec3 uLivingHi;
      uniform vec3 uWaveGlow;
      uniform float uStoneRough;
      uniform float uStoneMetal;
      uniform float uLivingMetal;
      varying vec3 vPetrifyWorldPos;

      float petHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float petNoise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(petHash(i), petHash(i + vec2(1.0, 0.0)), u.x),
          mix(petHash(i + vec2(0.0, 1.0)), petHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float pN = petNoise(vPetrifyWorldPos.xz * 4.0 + vPetrifyWorldPos.y * 2.6);
      float pN2 = petNoise(vPetrifyWorldPos.xy * 10.0 + vPetrifyWorldPos.z * 8.5);
      float pCrack = smoothstep(0.45, 0.50, abs(pN - 0.5) + abs(pN2 - 0.5) * 0.45);
      float pEdgeNoise = (pN - 0.5) * 0.30;
      float pDist = vPetrifyWorldPos.y - (uUnpetrifyY + pEdgeNoise);
      float pStoneMask = smoothstep(-0.14, 0.14, pDist);
      float pWaveBand = exp(-pow(pDist * 7.5, 2.0)) * step(-0.35, uUnpetrifyY) * step(uUnpetrifyY, 3.6);

      float luma = clamp(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) * 1.45, 0.0, 1.0);
      // Frozen stone closely matches shared frozen marble/basalt so swapping causes ZERO color flash!
      vec3 weatheredStone = uStoneCol * (0.78 + 0.34 * luma) * (0.88 + 0.20 * pN) * mix(0.75, 1.0, pCrack);
      // Living warrior preserves unmistakable White (Holy Silver-Ivory) vs Black (Dark Obsidian-Iron)!
      vec3 livingCol = mix(uLivingBase, uLivingHi, luma);
      diffuseColor.rgb = mix(livingCol, weatheredStone, pStoneMask);`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      roughnessFactor = mix(0.28, uStoneRough, pStoneMask);`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `#include <metalnessmap_fragment>
      metalnessFactor = mix(uLivingMetal, uStoneMetal, pStoneMask);`
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      // Crisp Fresnel rim highlight so dark armor ridges & faces stay razor-readable in dark vault!
      {
        vec3 nView = normalize(normal);
        vec3 vDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(nView, vDir)), 0.0, 1.0), 2.1);
        vec3 rimCol = mix(vec3(0.95, 0.56, 0.24), vec3(0.58, 0.76, 1.0), clamp(nView.y * 0.5 + 0.5, 0.0, 1.0));
        totalEmissiveRadiance += rimCol * rim * ${isWhite ? '0.18' : '0.46'};
      }
      totalEmissiveRadiance += uWaveGlow * pWaveBand * 1.35;`
    );
  };
  mat.customProgramCacheKey = () => `petrify_v3_${isWhite ? 'w' : 'b'}`;
  return mat;
}

// Adds crisp chiaroscuro Fresnel edge light onto shared frozen dark-stone materials so Black army reads clearly from 25m away!
function addBlackSculptRim(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        vec3 nView = normalize(normal);
        vec3 vDir = normalize(vViewPosition);
        float rim = pow(1.0 - clamp(abs(dot(nView, vDir)), 0.0, 1.0), 1.75);
        float topKey = clamp(nView.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 rimCol = mix(vec3(1.0, 0.64, 0.28), vec3(0.68, 0.84, 1.0), topKey);
        totalEmissiveRadiance += rimCol * rim * 0.72;
      }`
    );
  };
  mat.customProgramCacheKey = () => 'black_sculpt_rim_v2';
  return mat;
}

// =========================================================================
// LOAD ALL REAL CC0 / OPEN 3D ASSETS ONCE AT BOOT + SHARED FROZEN/GHOST MATS
// =========================================================================
export async function loadWarriorAssetPack(onProgress = null) {
  const modelList = [
    ['knight', '/assets/models/knight/knight.gltf', 'Chiến binh Paladin'],
    ['cannon', '/assets/models/cannon_01/cannon_01_1k.gltf', 'Đại bác cổ'],
    ['horse', '/assets/models/horse_statue_01/horse_statue_01_1k.gltf', 'Chiến mã đá'],
    ['chess', '/assets/models/chess_set/chess_set_1k.gltf', 'Tháp pháo đài'],
    ['sword', '/assets/models/antique_estoc/antique_estoc_1k.gltf', 'Trường kiếm Estoc'],
    ['hammer', '/assets/models/ornate_war_hammer/ornate_war_hammer_1k.gltf', 'Búa chiến Gothic'],
    ['mace', '/assets/models/ornate_medieval_mace/ornate_medieval_mace_1k.gltf', 'Chùy gai trung cổ'],
  ];
  let loaded = 0;
  const total = modelList.length;
  const results = {};
  if (onProgress) onProgress(0, total, 'Đang mở cổng hầm đá...');

  await Promise.all(
    modelList.map(async ([key, url, label]) => {
      results[key] = await loadGltf(url);
      loaded++;
      if (onProgress) onProgress(loaded, total, `Đã triệu hồi: ${label}`);
    })
  );

  const knightGltf = results.knight;
  const cannonGltf = results.cannon;
  const horseGltf = results.horse;
  const chessGltf = results.chess;
  const swordGltf = results.sword;
  const hammerGltf = results.hammer;
  const maceGltf = results.mace;

  knightGltf.scene.updateMatrixWorld(true);
  const kBox = new THREE.Box3().setFromObject(knightGltf.scene);
  const kSize = new THREE.Vector3();
  kBox.getSize(kSize);
  const knightNativeH = Math.max(0.1, kSize.y);

  // Extract Paladin's real diffuse & normal maps once
  let paladinBaseMat = null;
  knightGltf.scene.traverse((c) => {
    if (c.isMesh && !paladinBaseMat) paladinBaseMat = c.material;
  });

  // Real PolyHaven 1K Seamless Stone PBR textures
  const wStoneTex = {
    map: loadTex('/assets/textures/pale_stone/diff.jpg', true, 1.6),
    normalMap: loadTex('/assets/textures/pale_stone/nor.jpg', false, 1.6),
    roughnessMap: loadTex('/assets/textures/pale_stone/rough.jpg', false, 1.6),
  };
  const bStoneTex = {
    map: loadTex('/assets/textures/dark_rock_02/diff.jpg', true, 2.0),
    normalMap: loadTex('/assets/textures/dark_rock_02/nor.jpg', false, 2.0),
    roughnessMap: loadTex('/assets/textures/dark_rock_02/rough.jpg', false, 2.0),
  };

  // SHARED ultra-fast materials for frozen idle statues & ghost occlusion fade!
  // Zero shader bloat: only active moving/dueling pieces swap to the Petrify-Dissolve shader!
  const shared = {
    w: {
      frozen: new THREE.MeshStandardMaterial({
        color: 0xe8decb,
        map: wStoneTex.map,
        normalMap: paladinBaseMat?.normalMap || wStoneTex.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughnessMap: wStoneTex.roughnessMap,
        roughness: 0.62,
        metalness: 0.08,
        envMapIntensity: 1.15,
      }),
      frozenProp: new THREE.MeshStandardMaterial({
        color: 0xe6dcc8,
        map: wStoneTex.map,
        normalMap: wStoneTex.normalMap,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughnessMap: wStoneTex.roughnessMap,
        roughness: 0.64,
        metalness: 0.08,
        envMapIntensity: 1.15,
      }),
      inlay: new THREE.MeshStandardMaterial({
        color: 0xe6c87e,
        emissive: 0x332408,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.92,
        envMapIntensity: 1.65,
      }),
      gem: new THREE.MeshStandardMaterial({
        color: 0xa6dcff,
        emissive: 0x4aa8ff,
        emissiveIntensity: 2.2,
        roughness: 0.10,
        metalness: 0.25,
      }),
      ghost: new THREE.MeshStandardMaterial({
        color: 0xd8ceb8,
        roughness: 0.7,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    },
    b: {
      frozen: addBlackSculptRim(new THREE.MeshStandardMaterial({
        color: 0xa6b5cc,
        map: bStoneTex.map,
        normalMap: paladinBaseMat?.normalMap || bStoneTex.normalMap,
        normalScale: new THREE.Vector2(1.45, 1.45),
        roughnessMap: bStoneTex.roughnessMap,
        roughness: 0.34,
        metalness: 0.34,
        envMapIntensity: 2.35,
      })),
      frozenProp: addBlackSculptRim(new THREE.MeshStandardMaterial({
        color: 0x9caac2,
        map: bStoneTex.map,
        normalMap: bStoneTex.normalMap,
        normalScale: new THREE.Vector2(1.4, 1.4),
        roughnessMap: bStoneTex.roughnessMap,
        roughness: 0.34,
        metalness: 0.32,
        envMapIntensity: 2.25,
      })),
      inlay: new THREE.MeshStandardMaterial({
        color: 0xf2b462,
        emissive: 0x4d2508,
        emissiveIntensity: 0.55,
        roughness: 0.24,
        metalness: 0.90,
        envMapIntensity: 2.0,
      }),
      gem: new THREE.MeshStandardMaterial({
        color: 0xff4628,
        emissive: 0xe62812,
        emissiveIntensity: 2.4,
        roughness: 0.12,
        metalness: 0.25,
      }),
      ghost: new THREE.MeshStandardMaterial({
        color: 0x566072,
        roughness: 0.5,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    },
  };

  return {
    knightGltf,
    knightNativeH,
    knightClips: knightGltf.animations || [],
    paladinBaseMat,
    cannon: cannonGltf.scene,
    horse: horseGltf.scene,
    rookTower: chessGltf.scene.getObjectByName('piece_rook_white_01'),
    sword: swordGltf.scene,
    hammer: hammerGltf.scene,
    mace: maceGltf.scene,
    shared,
  };
}

// Converts a loaded GLTF scene (even if it has Blender rig bones like cannon_01!) into clean, fast static meshes
function bakeToStaticGroup(srcObj, targetHeight) {
  srcObj.updateMatrixWorld(true);
  const raw = new THREE.Group();
  srcObj.traverse((c) => {
    if (!c.isMesh || !c.geometry) return;
    // Skip cannon balls stacked separately if needed? Keep all cannon parts for full detail!
    const m = new THREE.Mesh(c.geometry, c.material);
    c.matrixWorld.decompose(m.position, m.quaternion, m.scale);
    raw.add(m);
  });
  raw.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(raw);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const wrap = new THREE.Group();
  const s = targetHeight / Math.max(0.0001, size.y);
  raw.scale.setScalar(s);
  raw.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  wrap.add(raw);
  return wrap;
}

function normalizeStatic(obj, targetHeight) {
  return bakeToStaticGroup(obj, targetHeight);
}

function buildRoyalCrown(isKing, mat) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.08, 12), mat));
  const spikes = isKing ? 8 : 6;
  for (let i = 0; i < spikes; i++) {
    const a = (i * Math.PI * 2) / spikes;
    const h = i === 0 ? 0.15 : 0.10;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.032, h, 4), mat);
    sp.position.set(Math.sin(a) * 0.13, 0.04 + h * 0.5, Math.cos(a) * 0.13);
    g.add(sp);
  }
  if (isKing) {
    const arch1 = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 12, Math.PI), mat);
    arch1.position.y = 0.04;
    const arch2 = arch1.clone();
    arch2.rotation.y = Math.PI / 2;
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.036), mat);
    crossV.position.y = 0.26;
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.036, 0.036), mat);
    crossH.position.y = 0.29;
    g.add(arch1, arch2, crossV, crossH);
  }
  return g;
}

function buildRoyalCape(mat, scale = 1.0) {
  const geo = new THREE.PlaneGeometry(0.68 * scale, 1.38 * scale, 4, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = (0.69 * scale - y) / (1.38 * scale);
    pos.setX(i, x * (0.72 + t * 0.55));
    pos.setZ(i, -Math.sin(t * Math.PI * 0.65) * 0.24 * scale - Math.cos(x * 5) * 0.04);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

// =========================================================================
// FACTORY: CREATES ONE OF THE 6 PETRIFIED-TO-LIVING REAL-HUMAN WARRIORS
// Uses shared frozen stone material at rest (ultra-fast!), swaps smoothly to
// per-unit Petrify-Dissolve living material when awakening for moves & duels!
// =========================================================================
export function createPetrifiedWarrior(pack, type, color) {
  const isWhite = color === 'w';
  const sh = isWhite ? pack.shared.w : pack.shared.b;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Mesh registry for instant material swapping (frozen <-> living dissolve <-> ghost fade!)
  // Each entry: { mesh, frozenMat, makeLivingMat }
  const meshEntries = [];
  const unitUniforms = { uUnpetrifyY: { value: -0.6 } };
  let livingMaterialsBuilt = false;

  function registerMesh(mesh, frozenMat, livingSourceMat, castShadow = false, isCape = false) {
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.material = frozenMat;
    meshEntries.push({ mesh, frozenMat, livingSourceMat, livingMat: null, isCape });
  }

  // Share at most 2 living shader materials per unit (1 for body/armor, 1 for cape) -> ZERO freeze on Cannon!
  let sharedUnitLivingMat = null;
  function ensureLivingMaterials() {
    if (livingMaterialsBuilt) return;
    livingMaterialsBuilt = true;
    const baseSrc = pack.paladinBaseMat || sh.frozen;
    sharedUnitLivingMat = baseSrc.clone();
    patchPetrifyMaterial(sharedUnitLivingMat, unitUniforms, isWhite);

    for (const entry of meshEntries) {
      if (entry.isCape) {
        const cm = entry.livingSourceMat.clone();
        patchPetrifyMaterial(cm, unitUniforms, isWhite);
        entry.livingMat = cm;
      } else {
        entry.livingMat = sharedUnitLivingMat;
      }
    }
  }

  // Heavy Stone Plinth
  const plinthR = type === 'k' || type === 'r' || type === 'n' ? 0.72 : 0.64;
  const plinthH = 0.16;
  const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(plinthR * 0.94, plinthR * 1.04, plinthH, 10), sh.frozenProp);
  plinthBase.position.y = plinthH * 0.5;
  plinthBase.castShadow = true;
  plinthBase.receiveShadow = true;
  const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(plinthR * 0.96, 0.028, 8, 20), sh.inlay);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = plinthH - 0.02;
  body.add(plinthBase, plinthRing);

  // Helper to instantiate an independent Paladin SkinnedMesh with selective native sub-meshes
  function spawnPaladin(targetHeight, { showSword = true, showShield = true, showHelmet = true } = {}) {
    const char = SkeletonUtils.clone(pack.knightGltf.scene);
    const scale = targetHeight / pack.knightNativeH;
    char.scale.setScalar(scale);

    char.traverse((c) => {
      if (!c.isMesh) return;
      const n = c.name || '';
      if (/sword/i.test(n) && !showSword) { c.visible = false; return; }
      if (/shield/i.test(n) && !showShield) { c.visible = false; return; }
      if (/helmet/i.test(n) && !showHelmet) { c.visible = false; return; }
      const origMat = c.material;
      // Only main body casts shadows -> 65% faster shadow pass with full silhouette shadows!
      registerMesh(c, sh.frozen, origMat, /Paladin_J_Nordstrom$/i.test(n));
    });

    const mixer = new THREE.AnimationMixer(char);
    const actions = {};
    for (const clip of pack.knightClips) actions[clip.name] = mixer.clipAction(clip);

    const bones = {};
    const restQuats = {};
    char.traverse((o) => {
      if (!o.isBone) return;
      if (o.name === 'Hips') bones.hips = o;
      else if (o.name === 'Spine') bones.spine = o;
      else if (o.name === 'RightHand') bones.rightHand = o;
      else if (o.name === 'LeftHand') bones.leftHand = o;
      else if (o.name === 'LeftForeArm') bones.leftForeArm = o;
      else if (o.name === 'RightArm') bones.rightArm = o;
      else if (o.name === 'RightForeArm') bones.rightForeArm = o;
      else if (o.name === 'LeftArm') bones.leftArm = o;
      else if (o.name === 'Head') bones.head = o;
      else if (o.name === 'Spine2') bones.spine2 = o;
      else if (o.name === 'LeftUpLeg') bones.leftUpLeg = o;
      else if (o.name === 'RightUpLeg') bones.rightUpLeg = o;
      else if (o.name === 'LeftLeg') bones.leftLeg = o;
      else if (o.name === 'RightLeg') bones.rightLeg = o;
    });
    for (const [kName, bone] of Object.entries(bones)) {
      restQuats[kName] = bone.quaternion.clone();
    }

    const idleAct = actions.walk || Object.values(actions)[0];
    if (idleAct) {
      idleAct.reset().play();
      mixer.setTime(0.08);
      idleAct.paused = true;
    }
    return { char, mixer, actions, bones, restQuats, scale };
  }

  function addProp(srcObj, targetHeight, castShadow = false) {
    const prop = normalizeStatic(srcObj, targetHeight);
    prop.traverse((c) => {
      if (!c.isMesh) return;
      const orig = c.material || sh.inlay;
      registerMesh(c, sh.frozenProp, orig, castShadow);
    });
    return prop;
  }

  // Computes exact inverse world-scale of any Mixamo bone (handles Armature 0.01 cm->m scale cleanly!)
  function getBoneInvScale(bone) {
    body.updateMatrixWorld(true);
    const ws = new THREE.Vector3();
    bone.getWorldScale(ws);
    return 1 / Math.max(0.0001, ws.y);
  }

  let paladin = null;
  let weapon = null;
  let cannon = null;
  let horse = null;
  let tower = null;
  let siegeWheels = [];
  let ramGroup = null;
  let floatingBlades = [];
  let queenRuneRing = null;
  let queenOrbRing = null;
  let crownRef = null;
  let kingCapeRef = null;
  let height = 2.05;

  if (type === 'p') {
    // 1. PAWN — Compact Armored Vanguard Swordsman (shortest profile = unmistakable Pawn!)
    paladin = spawnPaladin(1.76, { showSword: true, showShield: true, showHelmet: true });
    paladin.char.position.y = plinthH;
    body.add(paladin.char);
    height = 1.92;
  } else if (type === 'b') {
    // 2. BISHOP — ARTILLERY CANNONEER (Gleaming Bronze-Inlaid Cannon Barrel + Glowing Fuse Torch = instant ID from 25m!)
    cannon = normalizeStatic(pack.cannon, 0.84);
    cannon.traverse((c) => {
      if (!c.isMesh) return;
      // Highlight the long cannon barrel & cannonballs in gleaming antique bronze/gold so cannon reads instantly from afar!
      const isBarrelOrBall = /Cylinder\.016|Cube\.025|Cube\.068|Cube\.088/i.test(c.name || '');
      if (isBarrelOrBall) {
        c.material = sh.inlay;
        c.castShadow = false;
        c.receiveShadow = true;
      } else {
        registerMesh(c, sh.frozenProp, c.material || sh.inlay, false);
      }
    });
    cannon.position.set(-0.14, plinthH, 0.08);
    cannon.rotation.y = 0; // MUZZLE POINTS STRAIGHT FORWARD (+Z)!
    body.add(cannon);

    paladin = spawnPaladin(1.90, { showSword: false, showShield: false, showHelmet: true });
    paladin.char.position.set(0.36, plinthH, -0.26);
    body.add(paladin.char);

    // Gunner holds bronze warhammer/ramrod topped with a glowing ember fuse tip!
    weapon = addProp(pack.hammer, 1.40, false);
    const fuseTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), sh.gem);
    fuseTip.position.set(0, 1.38, 0);
    weapon.add(fuseTip);
    if (paladin.bones.rightHand) {
      const bInv = getBoneInvScale(paladin.bones.rightHand);
      weapon.scale.setScalar(bInv);
      weapon.position.set(0, 0.06 * bInv, 0.04 * bInv);
      weapon.rotation.set(Math.PI * 0.48, 0, 0);
      paladin.bones.rightHand.add(weapon);
    }
    height = 2.15;
  } else if (type === 'r') {
    // 3. ROOK — ARMORED SIEGE BATTERING RAM FORTRESS (4 Spinning Iron Wheels + Flaming Bronze Ram + Gothic Keep + Commander!)
    tower = new THREE.Group();
    tower.position.y = plinthH;

    // Armored Siege Carriage Chassis
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.34, 1.18), sh.frozenProp);
    chassis.position.y = 0.30;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    const ironTrim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 1.24), sh.inlay);
    ironTrim.position.y = 0.45;
    tower.add(chassis, ironTrim);

    // 4 Giant Spoked Iron Siege Wheels (spin smoothly as the fortress rolls & charges!)
    const makeSiegeWheel = () => {
      const wg = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.048, 8, 18), sh.inlay);
      rim.rotation.y = Math.PI / 2;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), sh.inlay);
      hub.rotation.z = Math.PI / 2;
      wg.add(rim, hub);
      for (let s = 0; s < 4; s++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.50, 0.045), sh.frozenProp);
        spoke.rotation.x = (s * Math.PI) / 4;
        wg.add(spoke);
      }
      return wg;
    };
    for (const [wx, wz] of [[-0.54, 0.36], [0.54, 0.36], [-0.54, -0.36], [0.54, -0.36]]) {
      const w = makeSiegeWheel();
      w.position.set(wx, 0.27, wz);
      siegeWheels.push(w);
      tower.add(w);
    }

    // Gothic Stone Fortress Tower rising solidly from carriage
    const rookMesh = addProp(pack.rookTower, 1.48, true);
    rookMesh.position.y = 0.32;
    const towerBand = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.05, 8, 24), sh.inlay);
    towerBand.rotation.x = Math.PI / 2;
    towerBand.position.y = 1.56;
    const furnaceGlow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.12), sh.gem);
    furnaceGlow.position.set(0, 0.42, 0.56);
    tower.add(rookMesh, towerBand, furnaceGlow);

    // Protruding Flaming Bronze Battering Ram (punches forward during Siege Charge!)
    ramGroup = new THREE.Group();
    ramGroup.position.set(0, 0.38, 0.28);
    const ramBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.92, 10), sh.frozenProp);
    ramBeam.rotation.x = Math.PI / 2;
    ramBeam.position.z = 0.20;
    const ramHead = new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.44, 6), sh.inlay);
    ramHead.rotation.x = Math.PI / 2;
    ramHead.position.z = 0.72;
    const ramRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 6, 14), sh.gem);
    ramRing.position.z = 0.54;
    ramGroup.add(ramBeam, ramHead, ramRing);
    tower.add(ramGroup);

    body.add(tower);

    // Fortress Commander braced solidly inside the upper battlements!
    paladin = spawnPaladin(1.38, { showSword: false, showShield: true, showHelmet: true });
    paladin.char.position.set(0, plinthH + 1.50, -0.02);
    body.add(paladin.char);

    weapon = normalizeStatic(pack.hammer, 1.38);
    weapon.traverse((c) => { if (c.isMesh) { c.material = sh.inlay; c.castShadow = false; } });
    if (paladin.bones.rightHand) {
      const bInv = getBoneInvScale(paladin.bones.rightHand);
      weapon.scale.setScalar(bInv);
      weapon.position.set(0, 0.06 * bInv, 0.04 * bInv);
      weapon.rotation.set(Math.PI * 0.48, 0, 0);
      paladin.bones.rightHand.add(weapon);
    }
    height = 3.04;
  } else if (type === 'n') {
    // 4. KNIGHT — MOUNTED CAVALRY (Angled 3/4 Profile = Unmistakable Rearing Horse Silhouette from Opposite Side!)
    horse = new THREE.Group();
    horse.position.set(0, plinthH, -0.04);
    // Angle 32 deg so from straight across the board you IMMEDIATELY see the iconic curved horse neck & rearing front hooves!
    horse.rotation.y = 0.54;
    const horseMesh = addProp(pack.horse, 2.26, true);
    horseMesh.rotation.y = Math.PI / 2;
    // Gleaming metallic horse breast-collar so dark warhorse silhouette pops clearly!
    const bardingRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.036, 8, 20), sh.inlay);
    bardingRing.position.set(0, 1.25, 0.24);
    bardingRing.rotation.x = 0.65;
    horse.add(horseMesh, bardingRing);
    body.add(horse);

    paladin = spawnPaladin(1.52, { showSword: false, showShield: true, showHelmet: true });
    paladin.char.position.set(0, 0.84, -0.02);
    paladin.char.rotation.x = 0.08;
    horse.add(paladin.char);

    weapon = normalizeStatic(pack.mace, 1.32);
    weapon.traverse((c) => { if (c.isMesh) { c.material = sh.inlay; c.castShadow = false; } });
    if (paladin.bones.rightHand) {
      const bInv = getBoneInvScale(paladin.bones.rightHand);
      weapon.scale.setScalar(bInv);
      weapon.position.set(0, 0.06 * bInv, 0.04 * bInv);
      weapon.rotation.set(Math.PI * 0.48, 0, 0);
      paladin.bones.rightHand.add(weapon);
    }
    height = 2.96;
  } else if (type === 'q') {
    // 5. SUPREME ROYAL QUEEN — Most Precious & Unmistakable Piece on the Board!
    // Double-stepped royal dais + Glowing Gothic Sunburst Halo Arch + 9-Spire Jewelled Crown
    // + Radiant Arcane Orb + Dual-Layer Royal Mantle + Golden-Gleaming Estoc Longsword!
    const queenStep = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.14, 12), sh.inlay);
    queenStep.position.y = plinthH + 0.07;
    queenStep.castShadow = true;
    const queenGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.036, 8, 28), sh.gem);
    queenGlowRing.rotation.x = Math.PI / 2;
    queenGlowRing.position.y = plinthH + 0.13;
    // Rotating Arcane Rune Ring hovering around Queen's dais!
    queenRuneRing = new THREE.Group();
    queenRuneRing.position.y = plinthH + 0.18;
    const outerRune = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.74, 24), sh.gem);
    outerRune.rotation.x = -Math.PI / 2;
    const hexRune = new THREE.Mesh(new THREE.RingGeometry(0.50, 0.56, 6), sh.inlay);
    hexRune.rotation.x = -Math.PI / 2;
    queenRuneRing.add(outerRune, hexRune);
    body.add(queenStep, queenGlowRing, queenRuneRing);

    const qBaseY = plinthH + 0.16;
    paladin = spawnPaladin(2.42, { showSword: false, showShield: false, showHelmet: false });
    // Sleeker, more regal Queen silhouette so she reads distinctly from the broad-shouldered King!
    paladin.char.scale.x *= 0.85;
    paladin.char.scale.z *= 0.85;
    paladin.char.position.y = qBaseY;
    body.add(paladin.char);

    // 4 Floating Gilded Arcane Swords arranged in a radiant royal fan behind the Queen!
    const bladeAngles = [-0.72, -0.26, 0.26, 0.72];
    const bladeHeights = [1.85, 2.28, 2.28, 1.85];
    for (let i = 0; i < 4; i++) {
      const fb = new THREE.Group();
      const bMesh = normalizeStatic(pack.sword, 1.28);
      bMesh.traverse((c) => {
        if (!c.isMesh) return;
        c.material = sh.inlay;
        c.castShadow = false;
      });
      const gemCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), sh.gem);
      gemCore.position.y = 0.34;
      fb.add(bMesh, gemCore);
      const bx = Math.sin(bladeAngles[i]) * 0.78;
      const by = qBaseY + bladeHeights[i];
      const bz = -0.34 - Math.abs(bladeAngles[i]) * 0.16;
      fb.position.set(bx, by, bz);
      fb.rotation.z = -bladeAngles[i] * 0.85;
      fb.userData = { basePos: fb.position.clone(), phase: i * 1.45, baseRotZ: fb.rotation.z };
      floatingBlades.push(fb);
      body.add(fb);
    }

    // Towering Ornate 9-Spire Jewelled Crown + Gothic Sunburst Halo Arch behind head!
    const crown = new THREE.Group();
    crown.add(new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.14, 0.10, 14), sh.inlay));
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      const h = i === 0 ? 0.26 : i % 2 === 0 ? 0.18 : 0.12;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.034, h, 4), sh.inlay);
      sp.position.set(Math.sin(a) * 0.14, 0.05 + h * 0.5, Math.cos(a) * 0.14);
      crown.add(sp);
    }
    // Radiant central crown jewel!
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), sh.gem);
    crownGem.position.set(0, 0.16, 0.155);
    crown.add(crownGem);

    // Regal Sunburst Halo Arch framing the Queen's silhouette from EVERY angle!
    const haloArc = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.026, 8, 24, Math.PI * 1.15), sh.inlay);
    haloArc.position.set(0, 0.10, -0.10);
    haloArc.rotation.z = -Math.PI * 0.075;
    crown.add(haloArc);
    for (let i = 0; i < 7; i++) {
      const a = -0.1 + (i / 6) * (Math.PI + 0.2);
      const ray = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.22, 4), sh.inlay);
      ray.position.set(Math.cos(a) * 0.50, 0.10 + Math.sin(a) * 0.50, -0.10);
      ray.rotation.z = a - Math.PI / 2;
      crown.add(ray);
    }

    if (paladin.bones.head) {
      const hInv = getBoneInvScale(paladin.bones.head);
      crown.scale.setScalar(hInv * 1.18);
      crown.position.set(0, 0.18 * hInv, 0.01 * hInv);
      paladin.bones.head.add(crown);
    }

    // Wide Royal Imperial Cape with Glowing Gem Brooch & Gold Trim (stays rich royal blue / crimson!)
    const capeMat = new THREE.MeshStandardMaterial({
      color: isWhite ? 0x1d4e89 : 0x8f141c,
      emissive: isWhite ? 0x0b2242 : 0x2e0508,
      emissiveIntensity: 0.55,
      roughness: 0.62,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const cape = buildRoyalCape(capeMat, 1.32);
    cape.position.set(0, qBaseY + 1.30, -0.27);
    body.add(cape);

    // Ornate Winged Gold Shoulder Collar framing the Queen!
    const collarArc = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.048, 8, 18, Math.PI), sh.inlay);
    collarArc.position.set(0, qBaseY + 1.98, -0.16);
    collarArc.rotation.x = -0.25;
    body.add(collarArc);

    // Left hand holds Radiant Sovereign Arcane Orb with spinning double rings!
    if (paladin.bones.leftHand) {
      const lInv = getBoneInvScale(paladin.bones.leftHand);
      const orbGroup = new THREE.Group();
      const orbRingA = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 6, 16), sh.inlay);
      const orbRingB = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 6, 16), sh.gem);
      orbRingB.rotation.x = Math.PI / 2;
      queenOrbRing = new THREE.Group();
      queenOrbRing.add(orbRingA, orbRingB);
      orbGroup.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 1), sh.gem), queenOrbRing);
      orbGroup.scale.setScalar(lInv);
      orbGroup.position.set(0, 0.12 * lInv, 0.08 * lInv);
      paladin.bones.leftHand.add(orbGroup);
    }

    // Right hand wields Gleaming Gilded Royal Estoc Longsword!
    weapon = normalizeStatic(pack.sword, 1.92);
    weapon.traverse((c) => {
      if (!c.isMesh) return;
      c.material = sh.inlay;
      c.castShadow = false;
      c.receiveShadow = true;
    });
    if (paladin.bones.rightHand) {
      const bInv = getBoneInvScale(paladin.bones.rightHand);
      weapon.scale.setScalar(bInv);
      weapon.position.set(0, 0.06 * bInv, 0.02 * bInv);
      weapon.rotation.set(Math.PI * 0.48, 0, -0.1);
      paladin.bones.rightHand.add(weapon);
    }
    height = 3.02;
  } else {
    // 6. KING — GRAND SOVEREIGN EMPEROR (Tallest Piece + Double Royal Dais + Towering Cross Crown + Imperial Cape + Gilded Claymore!)
    const kingStep = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.70, 0.16, 12), sh.inlay);
    kingStep.position.y = plinthH + 0.08;
    kingStep.castShadow = true;
    body.add(kingStep);

    const kBaseY = plinthH + 0.16;
    paladin = spawnPaladin(2.64, { showSword: false, showShield: false, showHelmet: true });
    paladin.char.position.y = kBaseY;
    body.add(paladin.char);

    const crown = buildRoyalCrown(true, sh.inlay);
    crownRef = crown;
    if (paladin.bones.head) {
      const hInv = getBoneInvScale(paladin.bones.head);
      crown.scale.setScalar(hInv * 1.45);
      crown.position.set(0, 0.22 * hInv, 0.01 * hInv);
      paladin.bones.head.add(crown);
    }
    const kingCapeMat = new THREE.MeshStandardMaterial({
      color: isWhite ? 0xd9c28a : 0x521242,
      emissive: isWhite ? 0x261c08 : 0x1e0518,
      emissiveIntensity: 0.45,
      roughness: 0.65,
      metalness: 0.22,
      side: THREE.DoubleSide,
    });
    const cape = buildRoyalCape(kingCapeMat, 1.32);
    cape.position.set(0, kBaseY + 1.38, -0.28);
    kingCapeRef = cape;
    body.add(cape);

    weapon = normalizeStatic(pack.sword, 2.22);
    weapon.traverse((c) => {
      if (!c.isMesh) return;
      c.material = sh.inlay;
      c.castShadow = false;
      c.receiveShadow = true;
    });
    if (paladin.bones.rightHand) {
      const bInv = getBoneInvScale(paladin.bones.rightHand);
      weapon.scale.setScalar(bInv);
      weapon.position.set(0, 0.06 * bInv, 0.02 * bInv);
      weapon.rotation.set(Math.PI * 0.48, 0, -0.08);
      paladin.bones.rightHand.add(weapon);
    }
    height = 3.34;
  }

  let currentPetrify = 1.0;
  let targetPetrify = 1.0;
  let isGhost = false;
  let matMode = 'frozen'; // 'frozen' | 'living' | 'ghost'
  let activeClipName = null;
  let poseOverride = null;
  let kneelFrac = 0;

  function applyMaterialMode(mode) {
    if (matMode === mode) return;
    matMode = mode;
    if (mode === 'ghost') {
      for (const e of meshEntries) e.mesh.material = sh.ghost;
      plinthBase.material = sh.ghost;
      plinthRing.material = sh.ghost;
    } else if (mode === 'living') {
      ensureLivingMaterials();
      for (const e of meshEntries) e.mesh.material = e.livingMat;
      plinthBase.material = sh.frozenProp;
      plinthRing.material = sh.inlay;
    } else {
      for (const e of meshEntries) e.mesh.material = e.frozenMat;
      plinthBase.material = sh.frozenProp;
      plinthRing.material = sh.inlay;
    }
  }

  function setTargetPetrify(val) {
    targetPetrify = Math.max(0, Math.min(1, val));
    if (targetPetrify < 0.99 && !isGhost) applyMaterialMode('living');
  }

  function setPetrifyImmediate(val) {
    currentPetrify = Math.max(0, Math.min(1, val));
    targetPetrify = currentPetrify;
    unitUniforms.uUnpetrifyY.value = -0.6 + (1.0 - currentPetrify) * 4.4;
    if (!isGhost) applyMaterialMode(currentPetrify >= 0.99 ? 'frozen' : 'living');
  }

  function setGhostFade(fade) {
    const next = Boolean(fade);
    if (isGhost === next) return;
    isGhost = next;
    if (isGhost) applyMaterialMode('ghost');
    else applyMaterialMode(currentPetrify >= 0.99 ? 'frozen' : 'living');
  }

  function playAnim(clipName, { loop = true, timeScale = 1.0 } = {}) {
    if (!paladin) return;
    const act = paladin.actions[clipName] || paladin.actions.walk || Object.values(paladin.actions)[0];
    if (!act) return;
    if (activeClipName !== clipName) {
      for (const a of Object.values(paladin.actions)) {
        if (a !== act) a.stop();
      }
      act.reset();
      act.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      act.clampWhenFinished = !loop;
      act.play();
      activeClipName = clipName;
    }
    act.paused = false;
    act.timeScale = timeScale;
  }

  function freezeStatuePose() {
    if (!paladin) return;
    const act = paladin.actions.walk || Object.values(paladin.actions)[0];
    if (act) {
      for (const a of Object.values(paladin.actions)) a.stop();
      act.reset().play();
      paladin.mixer.setTime(0.08);
      act.paused = true;
      activeClipName = null;
    }
    poseOverride = null;
  }

  function applyBonePoseOverrides() {
    if (!paladin) return;
    const b = paladin.bones;
    if (type === 'n') {
      // TRUE ANATOMICAL HORSEBACK STRADDLE (relative to Mixamo restQuats — NEVER flips legs upside down!)
      const rq = paladin.restQuats;
      const setRel = (key, rx, ry, rz) => {
        const bone = b[key];
        const base = rq?.[key];
        if (!bone || !base) return;
        const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
        bone.quaternion.copy(base).multiply(dq);
      };
      setRel('leftUpLeg', -0.62, 0.22, -0.34);
      setRel('rightUpLeg', -0.62, -0.22, 0.34);
      setRel('leftLeg', 0.88, 0, 0);
      setRel('rightLeg', 0.88, 0, 0);
    }
    if (poseOverride === 'guard') {
      if (b.rightArm) { b.rightArm.rotation.x = -1.1; b.rightArm.rotation.z = -0.45; }
      if (b.leftArm) { b.leftArm.rotation.x = -1.15; b.leftArm.rotation.z = 0.35; }
    } else if (poseOverride === 'windup') {
      if (b.spine2) b.spine2.rotation.y = -0.55;
      if (b.rightArm) { b.rightArm.rotation.x = -2.35; b.rightArm.rotation.z = 0.25; }
      if (b.rightForeArm) b.rightForeArm.rotation.x = -0.45;
    } else if (poseOverride === 'strike') {
      if (b.spine2) b.spine2.rotation.y = 0.72;
      if (b.rightArm) { b.rightArm.rotation.x = 0.55; b.rightArm.rotation.z = -0.35; }
    } else if (poseOverride === 'stagger') {
      if (b.spine2) b.spine2.rotation.x = -0.42;
      if (b.head) b.head.rotation.x = -0.35;
    } else if (poseOverride === 'surrender' || poseOverride === 'kneel') {
      // TRUE ANATOMICAL ONE-KNEE DEFEATED KING POSE (relative to Mixamo restQuats — NEVER flips legs upside down!)
      const rawK = poseOverride === 'kneel' ? kneelFrac : 0.35;
      const k = 1 - (1 - rawK) * (1 - rawK);
      const rq = paladin.restQuats;
      const applyRel = (key, rx, ry, rz) => {
        const bone = b[key];
        const base = rq?.[key];
        if (!bone || !base) return;
        const dq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * k, ry * k, rz * k, 'XYZ'));
        bone.quaternion.copy(base).multiply(dq);
      };
      // Lower King's hips smoothly & shift slightly back so BOTH Left Knee AND Right Boot plant squarely INSIDE the stone dais!
      if (type === 'k') {
        const dropY = 0.39 * paladin.scale;
        paladin.char.position.y = plinthH + 0.16 - k * dropY;
        paladin.char.position.z = -0.14 * k;
        if (kingCapeRef) {
          kingCapeRef.position.y = plinthH + 0.16 + 1.38 - k * (0.42 * paladin.scale);
          kingCapeRef.position.z = -0.28 + k * 0.02;
          kingCapeRef.rotation.x = 0.42 * k;
        }
      }
      // Front planted leg (Right): thigh extends forward horizontal, shin vertical down to dais
      applyRel('rightUpLeg', -1.22, 0, 0);
      applyRel('rightLeg', 0.92, 0, 0);
      // Rear kneeling leg (Left): knee drops straight down onto dais, shin rests back along stone
      applyRel('leftUpLeg', 0.25, 0, 0);
      applyRel('leftLeg', 0.48, 0, 0);
      // Upper torso & head bow deeply in solemn defeat, arms hang limp toward knee/ground
      applyRel('spine', 0.26, 0, 0);
      applyRel('spine2', 0.34, 0, 0);
      applyRel('head', 0.52, 0, 0);
      applyRel('leftArm', 0.25, 0, 0.55);
      applyRel('rightArm', 0.25, 0, 0.55);
      if (crownRef) crownRef.rotation.z = 0.26 * k;
    }
  }

  let idleTime = Math.random() * 10;

  function setBladesVisible(vis) {
    for (const fb of floatingBlades) fb.visible = Boolean(vis);
  }

  function update(dt) {
    idleTime += dt;
    // Animate Queen's floating Arcane Swords, floor rune ring & orbiting hand rings smoothly!
    if (queenRuneRing) queenRuneRing.rotation.y += dt * 0.75;
    if (queenOrbRing) {
      queenOrbRing.rotation.y += dt * 2.2;
      queenOrbRing.rotation.x += dt * 1.4;
    }
    if (floatingBlades.length > 0) {
      for (const fb of floatingBlades) {
        if (!fb.visible) continue;
        const bp = fb.userData.basePos;
        const ph = fb.userData.phase;
        fb.position.y = bp.y + Math.sin(idleTime * 2.4 + ph) * 0.085;
        fb.rotation.z = fb.userData.baseRotZ + Math.sin(idleTime * 1.8 + ph) * 0.06;
      }
    }
    if (poseOverride === 'kneel' && kneelFrac < 1) {
      kneelFrac = Math.min(1, kneelFrac + dt * 1.15);
    } else if (poseOverride !== 'kneel' && kneelFrac > 0) {
      kneelFrac = Math.max(0, kneelFrac - dt * 2.0);
    }
    if (Math.abs(currentPetrify - targetPetrify) > 0.002) {
      const speed = targetPetrify < currentPetrify ? 1.85 : 1.05;
      currentPetrify += Math.sign(targetPetrify - currentPetrify) * Math.min(Math.abs(targetPetrify - currentPetrify), dt * speed);
      unitUniforms.uUnpetrifyY.value = -0.6 + (1.0 - currentPetrify) * 4.4;
      if (currentPetrify >= 0.995 && targetPetrify >= 0.995 && !isGhost) {
        currentPetrify = 1.0;
        applyMaterialMode('frozen');
      }
    }
    if (paladin && currentPetrify < 0.95) {
      paladin.mixer.update(dt);
    }
    applyBonePoseOverrides();
  }

  function resetPose() {
    body.position.set(0, 0, 0);
    body.rotation.set(0, 0, 0);
    if (horse) { horse.position.set(0, plinthH, -0.04); horse.rotation.set(0, 0.54, 0); }
    if (cannon) { cannon.position.set(-0.14, plinthH, 0.08); cannon.rotation.set(0, 0, 0); }
    if (tower) { tower.position.set(0, plinthH, 0); tower.rotation.set(0, 0, 0); }
    if (ramGroup) { ramGroup.position.set(0, 0.38, 0.28); }
    if (floatingBlades.length > 0) {
      for (const fb of floatingBlades) {
        fb.visible = true;
        fb.position.copy(fb.userData.basePos);
        fb.rotation.set(0, 0, fb.userData.baseRotZ);
      }
    }
    if (paladin) {
      if (type === 'r') paladin.char.position.set(0, plinthH + 1.50, -0.02);
      else if (type === 'b') paladin.char.position.set(0.36, plinthH, -0.26);
      else if (type === 'n') paladin.char.position.set(0, 0.84, -0.02);
      else if (type === 'q') paladin.char.position.set(0, plinthH + 0.16, 0);
      else if (type === 'k') paladin.char.position.set(0, plinthH + 0.16, 0);
      else paladin.char.position.set(0, plinthH, 0);
      paladin.char.rotation.set(type === 'n' ? 0.08 : 0, 0, 0);
    }
    if (weapon && type === 'k' && paladin?.bones.rightHand && weapon.parent !== paladin.bones.rightHand) {
      const bInv = getBoneInvScale(paladin.bones.rightHand);
      paladin.bones.rightHand.add(weapon);
      weapon.scale.setScalar(bInv);
      weapon.position.set(0, 0.06 * bInv, 0.02 * bInv);
      weapon.rotation.set(Math.PI * 0.48, 0, -0.08);
      weapon.visible = true;
    }
    freezeStatuePose();
    kneelFrac = 0;
    if (crownRef) crownRef.rotation.set(0, 0, 0);
    if (kingCapeRef) {
      kingCapeRef.position.set(0, plinthH + 0.16 + 1.38, -0.28);
      kingCapeRef.rotation.set(0, 0, 0);
    }
    setPetrifyImmediate(1.0);
    setGhostFade(false);
  }

  const warrior = {
    root,
    type,
    color,
    height,
    radius: plinthR,
    baseYaw: isWhite ? Math.PI : 0,
    joints: {
      body,
      horse,
      cannon,
      tower,
      siegeWheels,
      ramGroup,
      floatingBlades,
      queenRuneRing,
      queenOrbRing,
      weapon,
      crown: crownRef,
      paladin,
    },
    setBladesVisible,
    setTargetPetrify,
    setPetrifyImmediate,
    getPetrify: () => currentPetrify,
    playAnim,
    freezeStatuePose,
    setPoseOverride: (p) => { poseOverride = p; },
    setGhostFade,
    update,
    resetPose,
  };

  root.rotation.y = warrior.baseYaw;
  root.userData.piece = warrior;
  root.traverse((c) => { c.userData.piece = warrior; });
  applyBonePoseOverrides();
  return warrior;
}
