import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

function loadGltf(url) {
  return new Promise((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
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

// Builds REAL PolyHaven 1K CC0 PBR Stone Materials (marble_01 for Ivory White Marble, dark_rock_02 for Wet Obsidian Black)
export function createPolyHavenStoneMaterials() {
  const wDiff = loadTex('/assets/textures/pale_stone/diff.jpg', true, 1.5);
  const wNor = loadTex('/assets/textures/pale_stone/nor.jpg', false, 1.5);
  const wRough = loadTex('/assets/textures/pale_stone/rough.jpg', false, 1.5);

  const bDiff = loadTex('/assets/textures/dark_rock_02/diff.jpg', true, 2);
  const bNor = loadTex('/assets/textures/dark_rock_02/nor.jpg', false, 2);
  const bRough = loadTex('/assets/textures/dark_rock_02/rough.jpg', false, 2);

  const whiteStone = new THREE.MeshStandardMaterial({
    color: 0xece3d2,
    map: wDiff,
    normalMap: wNor,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: wRough,
    roughness: 0.56,
    metalness: 0.08,
    envMapIntensity: 1.25,
  });

  const blackStone = new THREE.MeshStandardMaterial({
    color: 0x3b424f,
    map: bDiff,
    normalMap: bNor,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: bRough,
    roughness: 0.34,
    metalness: 0.24,
    envMapIntensity: 1.75,
  });

  const whiteInlay = new THREE.MeshStandardMaterial({
    color: 0xd4ba84,
    roughness: 0.28,
    metalness: 0.90,
    envMapIntensity: 1.5,
  });

  const blackInlay = new THREE.MeshStandardMaterial({
    color: 0xb87638,
    roughness: 0.30,
    metalness: 0.88,
    envMapIntensity: 1.55,
  });

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd2dc,
    roughness: 0.22,
    metalness: 0.94,
    envMapIntensity: 1.7,
  });

  return {
    white: { stone: whiteStone, inlay: whiteInlay, blade: bladeMat, abyss: new THREE.MeshStandardMaterial({ color: 0x050608 }) },
    black: { stone: blackStone, inlay: blackInlay, blade: bladeMat, abyss: new THREE.MeshStandardMaterial({ color: 0x050608 }) },
  };
}

// Normalizes a cloned mesh so its bottom rests at y=0, centered on X/Z, and scaled to targetHeight
function normalizeModel(obj, targetHeight) {
  const wrapper = new THREE.Group();
  const clone = obj.clone(true);
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);
  clone.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const h = Math.max(0.0001, size.y);
  const s = targetHeight / h;
  clone.scale.setScalar(s);
  clone.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  wrapper.add(clone);
  return wrapper;
}

function applyMaterial(obj, mat) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.material = mat;
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

// Loads PolyHaven CC0 sculpted models for BOTH Hướng A1 (Royal Chess Set) and Hướng A2 (Museum Gothic Statues + Weapons)
export async function loadSculptedAssetPack() {
  const [chessGltf, gothicGltf, horseGltf, swordGltf, hammerGltf, maceGltf, shieldGltf] = await Promise.all([
    loadGltf('/assets/models/chess_set/chess_set_1k.gltf'),
    loadGltf('/assets/models/gothic_statue/gothic_statue_1k.gltf'),
    loadGltf('/assets/models/horse_statue_01/horse_statue_01_1k.gltf'),
    loadGltf('/assets/models/antique_estoc/antique_estoc_1k.gltf'),
    loadGltf('/assets/models/ornate_war_hammer/ornate_war_hammer_1k.gltf'),
    loadGltf('/assets/models/ornate_medieval_mace/ornate_medieval_mace_1k.gltf'),
    loadGltf('/assets/models/kite_shield/kite_shield_1k.gltf'),
  ]);

  // Extract individual sculpted pieces from PolyHaven chess_set
  const royalTemplates = {
    p: chessGltf.scene.getObjectByName('piece_pawn_white_01'),
    r: chessGltf.scene.getObjectByName('piece_rook_white_01'),
    n: chessGltf.scene.getObjectByName('piece_knight_white_01'),
    b: chessGltf.scene.getObjectByName('piece_bishop_white_01'),
    q: chessGltf.scene.getObjectByName('piece_queen_white'),
    k: chessGltf.scene.getObjectByName('piece_king_white'),
  };

  return {
    royalTemplates,
    gothicStatue: gothicGltf.scene,
    horseStatue: horseGltf.scene,
    sword: swordGltf.scene,
    hammer: hammerGltf.scene,
    mace: maceGltf.scene,
    shield: shieldGltf.scene,
  };
}

const TARGET_HEIGHTS = { p: 1.75, r: 2.10, n: 2.25, b: 2.45, q: 2.80, k: 3.15 };

// Hướng A1: PolyHaven Sculpted Royal Chess recast into giant cracked PBR Stone + Inlay plinth!
export function buildRoyalSculptedPiece(pack, type, color, stoneMats) {
  const pal = color === 'w' ? stoneMats.white : stoneMats.black;
  const root = new THREE.Group();
  const tpl = pack.royalTemplates[type];
  if (tpl) {
    const piece = normalizeModel(tpl, TARGET_HEIGHTS[type]);
    applyMaterial(piece, pal.stone);
    // Add thin metallic crown/base trim ring for regal chiaroscuro sparkle
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(type === 'p' ? 0.44 : 0.56, 0.025, 8, 28),
      pal.inlay
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    root.add(piece, ring);
  }
  return root;
}

// Hướng A2: Museum Gothic Stone Statue Kit (Real sculpted Gothic Statue, Horse Statue, Medieval Sword/Hammer/Mace/Shield!)
export function buildGothicMuseumPiece(pack, type, color, stoneMats) {
  const pal = color === 'w' ? stoneMats.white : stoneMats.black;
  const root = new THREE.Group();

  // Heavy beveled octagonal pedestal
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.68, 0.24, 8), pal.stone);
  ped.position.y = 0.12;
  ped.castShadow = true;
  ped.receiveShadow = true;
  const pedRim = new THREE.Mesh(new THREE.CylinderGeometry(0.63, 0.64, 0.04, 8), pal.inlay);
  pedRim.position.y = 0.23;
  root.add(ped, pedRim);

  if (type === 'n') {
    // REAL Sculpted Stone Warhorse Statue + Medieval Mace!
    const horse = normalizeModel(pack.horseStatue, 2.25);
    horse.position.y = 0.24;
    applyMaterial(horse, pal.stone);
    const mace = normalizeModel(pack.mace, 1.35);
    mace.position.set(0.45, 0.85, 0.15);
    mace.rotation.set(0.25, 0, -0.22);
    applyMaterial(mace, pal.inlay);
    root.add(horse, mace);
  } else if (type === 'r') {
    // PolyHaven Sculpted Rook Tower augmented with Real Kite Shields on flanks!
    const rook = normalizeModel(pack.royalTemplates.r, 2.25);
    rook.position.y = 0.22;
    applyMaterial(rook, pal.stone);
    const sh = normalizeModel(pack.shield, 1.05);
    sh.position.set(0, 0.55, 0.48);
    applyMaterial(sh, pal.inlay);
    root.add(rook, sh);
  } else {
    // REAL Sculpted Gothic Stone Statue scaled by royal rank + REAL Medieval Weapons & Crowns!
    const hMap = { p: 1.72, b: 2.32, q: 2.65, k: 2.95 };
    const statue = normalizeModel(pack.gothicStatue, hMap[type] || 2.1);
    statue.position.y = 0.24;
    applyMaterial(statue, pal.stone);
    root.add(statue);

    if (type === 'p') {
      const sh = normalizeModel(pack.shield, 0.95);
      sh.position.set(-0.34, 0.55, 0.22);
      sh.rotation.y = -0.35;
      applyMaterial(sh, pal.inlay);
      const sw = normalizeModel(pack.sword, 1.45);
      sw.position.set(0.32, 0.24, 0.22);
      applyMaterial(sw, pal.blade);
      root.add(sh, sw);
    } else if (type === 'b') {
      const hm = normalizeModel(pack.hammer, 2.15);
      hm.position.set(0.40, 0.26, 0.18);
      applyMaterial(hm, pal.inlay);
      root.add(hm);
    } else if (type === 'q') {
      const sw = normalizeModel(pack.sword, 2.15);
      sw.position.set(0.44, 0.34, 0.22);
      sw.rotation.z = -0.18;
      applyMaterial(sw, pal.blade);
      // Regal Gothic crown halo
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 20), pal.inlay);
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 2.75;
      root.add(sw, crown);
    } else if (type === 'k') {
      const sw = normalizeModel(pack.sword, 2.55);
      sw.position.set(0.0, 0.26, 0.44);
      applyMaterial(sw, pal.blade);
      const crown = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.05, 8, 20), pal.inlay);
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 3.04;
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.08), pal.inlay);
      crossV.position.y = 3.28;
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.08), pal.inlay);
      crossH.position.y = 3.34;
      root.add(sw, crown, crossV, crossH);
    }
  }
  return root;
}

// Hướng A3 (HYBRID ĐỈNH NHẤT): 6 quân điêu khắc dễ nhận diện 100% + Chiến Mã điêu khắc thật + Vũ Khí Trung Cổ Thật!
export function buildHybridRoyalGothicPiece(pack, type, color, stoneMats) {
  const pal = color === 'w' ? stoneMats.white : stoneMats.black;
  const root = new THREE.Group();

  // Heavy chamfered dark/ivory plinth
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.16, 12), pal.stone);
  ped.position.y = 0.08;
  ped.castShadow = true;
  ped.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.028, 8, 28), pal.inlay);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.15;
  root.add(ped, ring);

  if (type === 'n') {
    // REAL Sculpted Rearing Warhorse Statue!
    const horse = normalizeModel(pack.horseStatue, 2.38);
    horse.position.y = 0.16;
    applyMaterial(horse, pal.stone);
    root.add(horse);
  } else {
    const tpl = pack.royalTemplates[type];
    const h = TARGET_HEIGHTS[type];
    const piece = normalizeModel(tpl, h);
    piece.position.y = 0.15;
    applyMaterial(piece, pal.stone);
    root.add(piece);

    // Mount REAL sculpted PolyHaven medieval weapons cleanly beside each warrior!
    if (type === 'p') {
      const sh = normalizeModel(pack.shield, 0.92);
      sh.position.set(0.0, 0.32, 0.42);
      applyMaterial(sh, pal.inlay);
      root.add(sh);
    } else if (type === 'r') {
      const sh1 = normalizeModel(pack.shield, 0.96);
      sh1.position.set(0.0, 0.48, 0.50);
      applyMaterial(sh1, pal.inlay);
      root.add(sh1);
    } else if (type === 'b') {
      const hm = normalizeModel(pack.hammer, 2.15);
      hm.position.set(0.46, 0.20, 0.16);
      hm.rotation.z = -0.10;
      applyMaterial(hm, pal.inlay);
      root.add(hm);
    } else if (type === 'q') {
      const sw = normalizeModel(pack.sword, 2.30);
      sw.position.set(0.48, 0.24, 0.16);
      sw.rotation.z = -0.14;
      applyMaterial(sw, pal.blade);
      root.add(sw);
    } else if (type === 'k') {
      const sw = normalizeModel(pack.sword, 2.65);
      sw.position.set(0.0, 0.22, 0.50);
      applyMaterial(sw, pal.blade);
      root.add(sw);
    }
  }
  return root;
}
