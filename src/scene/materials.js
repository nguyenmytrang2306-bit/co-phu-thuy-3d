import * as THREE from 'three';
import {
  createStoneTextureSet,
  createBoardTileTextureSet,
  createVaultMasonryTextureSet,
} from './textures.js';

// Adds subtle damp Fresnel chiaroscuro rim reflection (cool silver top + warm fire sides)
// Safe for Three.js r188 standard shader
function applyWetRimPatch(material, { rimColorTop = 0x8bb6e8, rimColorSide = 0xe88b42, power = 2.6, strength = 0.28 } = {}) {
  const cTop = new THREE.Color(rimColorTop);
  const cSide = new THREE.Color(rimColorSide);

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimTop = { value: cTop };
    shader.uniforms.uRimSide = { value: cSide };
    shader.uniforms.uRimPow = { value: power };
    shader.uniforms.uRimStr = { value: strength };

    shader.fragmentShader =
      `uniform vec3 uRimTop;\nuniform vec3 uRimSide;\nuniform float uRimPow;\nuniform float uRimStr;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        vec3 nrmView = normalize(normal);
        vec3 viewDir = normalize(vViewPosition);
        float fres = pow(1.0 - clamp(abs(dot(nrmView, viewDir)), 0.0, 1.0), uRimPow);
        float upMix = clamp(nrmView.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 rimTint = mix(uRimSide, uRimTop, upMix);
        reflectedLight.directSpecular += rimTint * fres * uRimStr;
      }`
    );
  };
  material.customProgramCacheKey = () => `wetrim_${rimColorTop}_${rimColorSide}_${power}_${strength}`;
  return material;
}

export function createMaterialLibrary() {
  const whiteTex = createStoneTextureSet({
    seed: 112,
    size: 512,
    baseRGB: [204, 193, 173],
    spread: 32,
    crackColor: '#241e17',
    crackCount: 38,
    roughBase: 172,
    wetPuddles: 5,
    dustBottom: true,
  });

  const blackTex = createStoneTextureSet({
    seed: 334,
    size: 512,
    baseRGB: [32, 36, 44],
    spread: 24,
    crackColor: '#050609',
    crackCount: 34,
    roughBase: 82,
    wetPuddles: 14,
    dustBottom: true,
  });

  const lightTileTex = createBoardTileTextureSet(true);
  const darkTileTex = createBoardTileTextureSet(false);
  const vaultTex = createVaultMasonryTextureSet();

  const whiteStone = applyWetRimPatch(
    new THREE.MeshStandardMaterial({
      color: 0xddd0b8,
      map: whiteTex.map,
      bumpMap: whiteTex.bumpMap,
      bumpScale: 0.098,
      roughnessMap: whiteTex.roughnessMap,
      roughness: 0.80,
      metalness: 0.07,
      envMapIntensity: 0.95,
    }),
    { rimColorTop: 0xb6d4ff, rimColorSide: 0xff9a44, power: 2.3, strength: 0.36 }
  );

  // Deeper recessed battle-worn ivory stone (robes/crevices) for dramatic high-contrast relief
  const whiteStoneDark = new THREE.MeshStandardMaterial({
    color: 0xa4947c,
    map: whiteTex.map,
    bumpMap: whiteTex.bumpMap,
    bumpScale: 0.105,
    roughness: 0.88,
    metalness: 0.06,
    envMapIntensity: 0.72,
  });

  // Tarnished ancient silver-gold inlay for White statues
  const whiteInlay = new THREE.MeshStandardMaterial({
    color: 0xc8ae78,
    roughness: 0.30,
    metalness: 0.88,
    envMapIntensity: 1.5,
  });

  const whiteBlade = new THREE.MeshStandardMaterial({
    color: 0xd4dae2,
    roughness: 0.22,
    metalness: 0.92,
    envMapIntensity: 1.7,
  });

  // Wet obsidian / dark volcanic basalt for Black statues — ferocious fire-glinting edges!
  const blackStone = applyWetRimPatch(
    new THREE.MeshStandardMaterial({
      color: 0x2d333f,
      map: blackTex.map,
      bumpMap: blackTex.bumpMap,
      bumpScale: 0.105,
      roughnessMap: blackTex.roughnessMap,
      roughness: 0.38,
      metalness: 0.20,
      envMapIntensity: 1.65,
    }),
    { rimColorTop: 0x90beff, rimColorSide: 0xff8224, power: 1.95, strength: 0.62 }
  );

  // Slightly lighter weathered iron-slate accent for Black armor plates/trim so dark silhouettes pop sharply
  const blackStoneAccent = applyWetRimPatch(
    new THREE.MeshStandardMaterial({
      color: 0x454e5e,
      map: blackTex.map,
      bumpMap: blackTex.bumpMap,
      bumpScale: 0.095,
      roughness: 0.38,
      metalness: 0.26,
      envMapIntensity: 1.6,
    }),
    { rimColorTop: 0xa6ceff, rimColorSide: 0xff9438, power: 2.0, strength: 0.56 }
  );

  // Oxidized fiery antique bronze inlay for Black statues
  const blackInlay = new THREE.MeshStandardMaterial({
    color: 0xba7a3c,
    roughness: 0.32,
    metalness: 0.86,
    envMapIntensity: 1.55,
  });

  const blackBlade = new THREE.MeshStandardMaterial({
    color: 0x7b8594,
    roughness: 0.20,
    metalness: 0.94,
    envMapIntensity: 1.75,
  });

  // Hollow ominous shadowed recesses (eye sockets / helmet visors / fortress depths)
  const abyssDark = new THREE.MeshStandardMaterial({
    color: 0x050608,
    roughness: 0.95,
    metalness: 0.05,
  });

  // Smoldering ember core inside Rook portcullis & warhorse eyes
  const emberGlow = new THREE.MeshStandardMaterial({
    color: 0xff5a18,
    emissive: 0xe63b08,
    emissiveIntensity: 1.85,
    roughness: 0.3,
  });

  // Cold spectral arcane core for White fortress / eyes
  const moonGlow = new THREE.MeshStandardMaterial({
    color: 0x9ed4ff,
    emissive: 0x4d9ce8,
    emissiveIntensity: 1.65,
    roughness: 0.25,
  });

  // Subtle faceted gems for Bishop crosier
  const whiteGem = new THREE.MeshStandardMaterial({
    color: 0xb6e0ff,
    emissive: 0x55a8f0,
    emissiveIntensity: 1.65,
    roughness: 0.12,
    metalness: 0.2,
  });

  const blackGem = new THREE.MeshStandardMaterial({
    color: 0xf2642a,
    emissive: 0xd6360e,
    emissiveIntensity: 1.75,
    roughness: 0.14,
    metalness: 0.2,
  });

  // Forged iron for Rook portcullis & braziers
  const forgedIron = new THREE.MeshStandardMaterial({
    color: 0x26282e,
    roughness: 0.48,
    metalness: 0.86,
    envMapIntensity: 1.25,
  });

  // Board tiles
  const boardLight = new THREE.MeshStandardMaterial({
    color: 0xd8cbb4,
    map: lightTileTex.map,
    bumpMap: lightTileTex.bumpMap,
    bumpScale: 0.045,
    roughnessMap: lightTileTex.roughnessMap,
    roughness: 0.76,
    metalness: 0.04,
    envMapIntensity: 0.85,
  });

  const boardDark = new THREE.MeshStandardMaterial({
    color: 0x2c323d,
    map: darkTileTex.map,
    bumpMap: darkTileTex.bumpMap,
    bumpScale: 0.05,
    roughnessMap: darkTileTex.roughnessMap,
    roughness: 0.34,
    metalness: 0.14,
    envMapIntensity: 1.55,
  });

  const curbStone = new THREE.MeshStandardMaterial({
    color: 0x5c5b58,
    map: vaultTex.map,
    bumpMap: vaultTex.bumpMap,
    bumpScale: 0.065,
    roughnessMap: vaultTex.roughnessMap,
    roughness: 0.82,
    metalness: 0.06,
    envMapIntensity: 0.7,
  });

  const vaultStone = new THREE.MeshStandardMaterial({
    color: 0x42464f,
    map: vaultTex.map,
    bumpMap: vaultTex.bumpMap,
    bumpScale: 0.08,
    roughnessMap: vaultTex.roughnessMap,
    roughness: 0.85,
    metalness: 0.05,
    envMapIntensity: 0.65,
  });

  const brassTrim = new THREE.MeshStandardMaterial({
    color: 0x9b7e48,
    roughness: 0.42,
    metalness: 0.78,
    envMapIntensity: 1.1,
  });

  return {
    white: {
      stone: whiteStone,
      accent: whiteStoneDark,
      inlay: whiteInlay,
      blade: whiteBlade,
      gem: whiteGem,
      iron: forgedIron,
      abyss: abyssDark,
      coreGlow: moonGlow,
    },
    black: {
      stone: blackStone,
      accent: blackStoneAccent,
      inlay: blackInlay,
      blade: blackBlade,
      gem: blackGem,
      iron: forgedIron,
      abyss: abyssDark,
      coreGlow: emberGlow,
    },
    boardLight,
    boardDark,
    curbStone,
    vaultStone,
    forgedIron,
    brassTrim,
  };
}
