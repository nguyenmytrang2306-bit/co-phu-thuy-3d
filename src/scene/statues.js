import * as THREE from 'three';

function enableShadows(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return obj;
}

function makeMesh(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  return m;
}

// Heavy stepped battle-chipped octagonal plinth with armored corner studs
function buildPlinth(pal, radius = 0.64, height = 0.26, isRoyal = false) {
  const g = new THREE.Group();
  const base = makeMesh(
    new THREE.CylinderGeometry(radius * 0.94, radius * 1.06, height * 0.56, 8),
    pal.stone,
    [0, height * 0.28, 0],
    [0, Math.PI / 8, 0]
  );
  const step = makeMesh(
    new THREE.CylinderGeometry(radius * 0.80, radius * 0.92, height * 0.44, 8),
    pal.accent,
    [0, height * 0.78, 0],
    [0, Math.PI / 8, 0]
  );
  const band = makeMesh(
    new THREE.CylinderGeometry(radius * 0.88, radius * 0.90, 0.044, 8),
    pal.inlay,
    [0, height * 0.56, 0],
    [0, Math.PI / 8, 0]
  );
  g.add(base, step, band);

  // 8 iron/metal armor studs anchoring plinth
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    g.add(makeMesh(
      new THREE.OctahedronGeometry(0.036, 0),
      pal.inlay,
      [Math.sin(a) * radius * 0.96, height * 0.28, Math.cos(a) * radius * 0.96]
    ));
  }

  if (isRoyal) {
    const upperStep = makeMesh(
      new THREE.CylinderGeometry(radius * 0.72, radius * 0.80, 0.10, 8),
      pal.stone,
      [0, height + 0.05, 0],
      [0, Math.PI / 8, 0]
    );
    const upperBand = makeMesh(
      new THREE.CylinderGeometry(radius * 0.76, radius * 0.77, 0.034, 8),
      pal.inlay,
      [0, height + 0.095, 0],
      [0, Math.PI / 8, 0]
    );
    g.add(upperStep, upperBand);
  }
  return g;
}

// Angular layered Gothic spiked shoulder pauldron (replaces soft rounded balls!)
function buildGothicPauldron(pal, side = 1, scale = 1.0) {
  const g = new THREE.Group();
  const topPlate = makeMesh(
    new THREE.CylinderGeometry(0.11, 0.20, 0.14, 6),
    pal.stone,
    [0, 0.04, 0],
    [0, 0, -side * 0.42]
  );
  const midLame = makeMesh(
    new THREE.CylinderGeometry(0.18, 0.23, 0.11, 6),
    pal.accent,
    [side * 0.05, -0.05, 0],
    [0, 0, -side * 0.35]
  );
  const rimTrim = makeMesh(
    new THREE.CylinderGeometry(0.225, 0.235, 0.038, 6),
    pal.inlay,
    [side * 0.07, -0.10, 0],
    [0, 0, -side * 0.35]
  );
  // Menacing Gothic armor crest flange / ridge spike
  const ridge = makeMesh(
    new THREE.ConeGeometry(0.052, 0.22, 4),
    pal.inlay,
    [side * 0.06, 0.14, 0],
    [0, Math.PI / 4, -side * 0.58]
  );
  g.add(topPlate, midLame, rimTrim, ridge);
  g.scale.setScalar(scale);
  return g;
}

// Heavy Broad Executioner / Knight Gothic Greatsword
function buildGothicSword(pal, { bladeLen = 1.25, bladeW = 0.16, guardW = 0.50, gripLen = 0.32 } = {}) {
  const sword = new THREE.Group();
  const bladeShaftLen = bladeLen * 0.76;
  const bladeTipLen = bladeLen * 0.24;

  const shaft = makeMesh(
    new THREE.CylinderGeometry(bladeW * 0.44, bladeW * 0.62, bladeShaftLen, 4),
    pal.blade,
    [0, gripLen * 0.5 + 0.06 + bladeShaftLen * 0.5, 0],
    [0, Math.PI / 4, 0],
    [1.0, 1.0, 0.30]
  );
  const tip = makeMesh(
    new THREE.ConeGeometry(bladeW * 0.44, bladeTipLen, 4),
    pal.blade,
    [0, gripLen * 0.5 + 0.06 + bladeShaftLen + bladeTipLen * 0.5, 0],
    [0, Math.PI / 4, 0],
    [1.0, 1.0, 0.30]
  );
  // Deep blood-groove / fuller inlaid ridge
  const fuller = makeMesh(
    new THREE.BoxGeometry(bladeW * 0.22, bladeShaftLen * 0.86, 0.045),
    pal.inlay,
    [0, gripLen * 0.5 + 0.06 + bladeShaftLen * 0.46, 0]
  );

  // Heavy Gothic flanged crossguard with wicked tips
  const guard = makeMesh(new THREE.BoxGeometry(guardW, 0.075, 0.095), pal.inlay, [0, gripLen * 0.5 + 0.035, 0]);
  const guardCenter = makeMesh(new THREE.OctahedronGeometry(0.075, 0), pal.inlay, [0, gripLen * 0.5 + 0.035, 0]);
  const guardL = makeMesh(new THREE.ConeGeometry(0.054, 0.16, 4), pal.inlay, [-guardW * 0.5 - 0.04, gripLen * 0.5 + 0.07, 0], [0, 0, Math.PI * 0.38]);
  const guardR = makeMesh(new THREE.ConeGeometry(0.054, 0.16, 4), pal.inlay, [guardW * 0.5 + 0.04, gripLen * 0.5 + 0.07, 0], [0, 0, -Math.PI * 0.38]);

  const grip = makeMesh(new THREE.CylinderGeometry(0.042, 0.046, gripLen, 8), pal.iron, [0, 0, 0]);
  const pommel = makeMesh(new THREE.OctahedronGeometry(0.088, 0), pal.inlay, [0, -gripLen * 0.5 - 0.06, 0]);

  sword.add(shaft, tip, fuller, guard, guardCenter, guardL, guardR, grip, pommel);
  return sword;
}

// Stern, menacing carved stone Gothic face with deep hollow dark eye sockets & chiseled forked beard
function buildCarvedBeardedFace(pal, scale = 1.0) {
  const g = new THREE.Group();
  const cranium = makeMesh(new THREE.CylinderGeometry(0.16, 0.145, 0.26, 8), pal.stone, [0, 0.04, 0]);
  // Heavy angular frowning brow ridge
  const brow = makeMesh(new THREE.BoxGeometry(0.27, 0.068, 0.16), pal.stone, [0, 0.10, 0.105]);
  // Deep ominous hollow dark eye sockets!
  const eyeSocket = makeMesh(new THREE.BoxGeometry(0.22, 0.052, 0.06), pal.abyss, [0, 0.055, 0.14]);
  const nose = makeMesh(new THREE.BoxGeometry(0.048, 0.11, 0.09), pal.stone, [0, 0.03, 0.16]);
  const cheekL = makeMesh(new THREE.BoxGeometry(0.085, 0.10, 0.13), pal.accent, [-0.095, 0.01, 0.09]);
  const cheekR = makeMesh(new THREE.BoxGeometry(0.085, 0.10, 0.13), pal.accent, [0.095, 0.01, 0.09]);
  // Chiseled twin-forked Lewis Chessmen war-beard
  const beardL = makeMesh(new THREE.ConeGeometry(0.085, 0.28, 5), pal.accent, [-0.055, -0.14, 0.09], [Math.PI, 0, 0.08]);
  const beardR = makeMesh(new THREE.ConeGeometry(0.085, 0.28, 5), pal.accent, [0.055, -0.14, 0.09], [Math.PI, 0, -0.08]);
  const mustache = makeMesh(new THREE.BoxGeometry(0.24, 0.056, 0.08), pal.stone, [0, -0.03, 0.155]);
  g.add(cranium, brow, eyeSocket, nose, cheekL, cheekR, beardL, beardR, mustache);
  g.scale.setScalar(scale);
  return g;
}

// =========================================================================
// 1. PAWN — Battle-Scarred Norse-Gothic Vanguard Warrior with Heavy Greatsword & Back Shield
// =========================================================================
function createPawnStatue(pal) {
  const root = new THREE.Group();
  root.add(buildPlinth(pal, 0.62, 0.25, false));

  const body = new THREE.Group();
  body.position.y = 0.25;
  root.add(body);

  // Heavy flared armored surcoat & scale apron
  const skirtPts = [
    new THREE.Vector2(0.45, 0.0),
    new THREE.Vector2(0.41, 0.24),
    new THREE.Vector2(0.35, 0.50),
    new THREE.Vector2(0.29, 0.68),
  ];
  body.add(makeMesh(new THREE.LatheGeometry(skirtPts, 8), pal.accent, [0, 0, 0]));

  // 8 thick beveled armor tassets / stone folds
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    body.add(makeMesh(
      new THREE.BoxGeometry(0.085, 0.64, 0.075),
      pal.stone,
      [Math.sin(a) * 0.36, 0.32, Math.cos(a) * 0.36],
      [0, a, 0]
    ));
  }

  // Heavy iron-studded war belt & armored groin tasset
  const belt = makeMesh(new THREE.CylinderGeometry(0.32, 0.34, 0.11, 8), pal.iron, [0, 0.68, 0]);
  const buckle = makeMesh(new THREE.BoxGeometry(0.17, 0.13, 0.10), pal.inlay, [0, 0.68, 0.31]);
  body.add(belt, buckle);

  // Broad ridged cuirass + iron gorget + round Norse war-shield strapped to back!
  const torso = makeMesh(new THREE.CylinderGeometry(0.36, 0.29, 0.48, 8), pal.stone, [0, 0.94, 0], [0, Math.PI / 8, 0]);
  const chestPlate = makeMesh(new THREE.BoxGeometry(0.48, 0.40, 0.30), pal.stone, [0, 0.96, 0.14]);
  const chestRidge = makeMesh(new THREE.BoxGeometry(0.10, 0.42, 0.08), pal.inlay, [0, 0.96, 0.29]);
  const chestCross = makeMesh(new THREE.BoxGeometry(0.34, 0.07, 0.07), pal.inlay, [0, 1.04, 0.29]);
  const gorget = makeMesh(new THREE.CylinderGeometry(0.22, 0.34, 0.15, 8), pal.inlay, [0, 1.18, 0.02]);

  // Heavy iron-rimmed round Norse war-shield strapped on back!
  const backShield = makeMesh(new THREE.CylinderGeometry(0.38, 0.38, 0.07, 10), pal.accent, [0, 0.88, -0.32], [Math.PI / 2 - 0.14, 0, 0]);
  const backShieldRim = makeMesh(new THREE.TorusGeometry(0.37, 0.036, 6, 12), pal.inlay, [0, 0.88, -0.35], [-0.14, 0, 0]);
  const backShieldBoss = makeMesh(new THREE.ConeGeometry(0.10, 0.14, 6), pal.inlay, [0, 0.87, -0.41], [-Math.PI / 2 - 0.14, 0, 0]);
  body.add(torso, chestPlate, chestRidge, chestCross, gorget, backShield, backShieldRim, backShieldBoss);

  // Angular Spiked Gothic Layered Pauldrons!
  const pL = buildGothicPauldron(pal, -1, 1.05);
  pL.position.set(-0.40, 1.10, 0.02);
  const pR = buildGothicPauldron(pal, 1, 1.05);
  pR.position.set(0.40, 1.10, 0.02);
  body.add(pL, pR);

  // Menacing Ridged Conical Nasal War-Helmet with Deep Hollow Black Eye Slit!
  const head = new THREE.Group();
  head.position.set(0, 1.28, 0.02);
  body.add(head);

  const helmVisorCore = makeMesh(new THREE.CylinderGeometry(0.15, 0.14, 0.22, 8), pal.abyss, [0, 0.05, 0.03]);
  const helmDome = makeMesh(new THREE.ConeGeometry(0.23, 0.38, 8), pal.stone, [0, 0.28, 0], [0, Math.PI / 8, 0]);
  const helmCrest = makeMesh(new THREE.BoxGeometry(0.05, 0.26, 0.36), pal.inlay, [0, 0.28, -0.02]);
  const helmRim = makeMesh(new THREE.CylinderGeometry(0.24, 0.25, 0.068, 8), pal.inlay, [0, 0.12, 0], [0, Math.PI / 8, 0]);
  const browGuard = makeMesh(new THREE.BoxGeometry(0.32, 0.065, 0.12), pal.inlay, [0, 0.11, 0.18]);
  const nasal = makeMesh(new THREE.BoxGeometry(0.055, 0.22, 0.08), pal.inlay, [0, 0.01, 0.21]);
  const cheekL = makeMesh(new THREE.BoxGeometry(0.075, 0.20, 0.17), pal.stone, [-0.155, 0.01, 0.09], [0, 0.25, 0]);
  const cheekR = makeMesh(new THREE.BoxGeometry(0.075, 0.20, 0.17), pal.stone, [0.155, 0.01, 0.09], [0, -0.25, 0]);
  head.add(helmVisorCore, helmDome, helmCrest, helmRim, browGuard, nasal, cheekL, cheekR);

  // Articulated arms & Broad Two-Handed Executioner Greatsword planted point-down!
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, 1.06, 0.12);
  body.add(weaponGroup);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 0.0, -0.06);
  leftArm.add(
    makeMesh(new THREE.CylinderGeometry(0.095, 0.082, 0.36, 6), pal.stone, [0.06, -0.14, 0.10], [0.55, 0, -0.35]),
    makeMesh(new THREE.CylinderGeometry(0.082, 0.072, 0.34, 6), pal.accent, [0.22, -0.24, 0.24], [0.75, 0, -0.95]),
    makeMesh(new THREE.BoxGeometry(0.13, 0.12, 0.13), pal.inlay, [0.34, -0.25, 0.31])
  );

  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 0.0, -0.06);
  rightArm.add(
    makeMesh(new THREE.CylinderGeometry(0.095, 0.082, 0.36, 6), pal.stone, [-0.06, -0.14, 0.10], [0.55, 0, 0.35]),
    makeMesh(new THREE.CylinderGeometry(0.082, 0.072, 0.34, 6), pal.accent, [-0.22, -0.24, 0.24], [0.75, 0, 0.95]),
    makeMesh(new THREE.BoxGeometry(0.13, 0.12, 0.13), pal.inlay, [-0.34, -0.15, 0.31])
  );

  const sword = buildGothicSword(pal, { bladeLen: 1.04, bladeW: 0.16, guardW: 0.48, gripLen: 0.30 });
  sword.rotation.x = Math.PI;
  sword.position.set(0, -0.18, 0.34);
  weaponGroup.add(leftArm, rightArm, sword);

  const resetPose = () => {
    body.position.set(0, 0.25, 0);
    body.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    weaponGroup.position.set(0, 1.06, 0.12);
    weaponGroup.rotation.set(0, 0, 0);
  };

  return {
    root: enableShadows(root),
    joints: { body, head, leftArm, rightArm, weaponGroup, sword },
    height: 1.98,
    radius: 0.64,
    resetPose,
  };
}

// =========================================================================
// 2. ROOK — Dread Gothic Citadel Tower with Gargoyle Spires & Furnace Portcullis
// =========================================================================
function createRookStatue(pal) {
  const root = new THREE.Group();
  root.add(buildPlinth(pal, 0.74, 0.26, false));

  const body = new THREE.Group();
  body.position.y = 0.26;
  root.add(body);

  const lowerKeep = makeMesh(new THREE.CylinderGeometry(0.52, 0.63, 0.74, 8), pal.stone, [0, 0.37, 0], [0, Math.PI / 8, 0]);
  const upperKeep = makeMesh(new THREE.CylinderGeometry(0.47, 0.52, 0.82, 8), pal.stone, [0, 1.12, 0], [0, Math.PI / 8, 0]);
  const midCourse = makeMesh(new THREE.CylinderGeometry(0.57, 0.57, 0.095, 8), pal.inlay, [0, 0.76, 0], [0, Math.PI / 8, 0]);
  body.add(lowerKeep, upperKeep, midCourse);

  // 4 Massive Spiked Corner Buttresses
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const bx = Math.sin(a) * 0.56;
    const bz = Math.cos(a) * 0.56;
    body.add(
      makeMesh(new THREE.BoxGeometry(0.22, 1.24, 0.28), pal.accent, [bx, 0.60, bz], [0, a, 0]),
      makeMesh(new THREE.ConeGeometry(0.16, 0.30, 4), pal.inlay, [bx, 1.34, bz], [0, a + Math.PI / 4, 0])
    );
  }

  // Deeply Recessed Gothic Gatehouse Arch + Smoldering Inner Core + Forged Portcullis!
  body.add(
    makeMesh(new THREE.BoxGeometry(0.13, 0.72, 0.22), pal.accent, [-0.23, 0.36, 0.49]),
    makeMesh(new THREE.BoxGeometry(0.13, 0.72, 0.22), pal.accent, [0.23, 0.36, 0.49]),
    makeMesh(new THREE.BoxGeometry(0.28, 0.13, 0.24), pal.accent, [-0.11, 0.76, 0.49], [0, 0, 0.52]),
    makeMesh(new THREE.BoxGeometry(0.28, 0.13, 0.24), pal.accent, [0.11, 0.76, 0.49], [0, 0, -0.52]),
    makeMesh(new THREE.BoxGeometry(0.36, 0.68, 0.10), pal.abyss, [0, 0.35, 0.43]),
    // Eerie glowing furnace/arcane slit deep inside the gatehouse!
    makeMesh(new THREE.BoxGeometry(0.24, 0.44, 0.05), pal.coreGlow, [0, 0.32, 0.445])
  );

  // Animated Forged Iron Portcullis Gate with Lethal Bottom Spikes
  const gate = new THREE.Group();
  gate.position.set(0, 0.04, 0.53);
  body.add(gate);
  for (let gx = -0.14; gx <= 0.141; gx += 0.07) {
    gate.add(makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.66, 6), pal.iron, [gx, 0.36, 0]));
    gate.add(makeMesh(new THREE.ConeGeometry(0.028, 0.10, 4), pal.blade, [gx, 0.01, 0], [Math.PI, 0, 0]));
  }
  for (let gy = 0.16; gy <= 0.56; gy += 0.18) {
    gate.add(makeMesh(new THREE.BoxGeometry(0.34, 0.036, 0.035), pal.iron, [0, gy, 0]));
  }

  // Deep Arrow-Slit Lancets on all 4 sides
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    body.add(
      makeMesh(new THREE.BoxGeometry(0.075, 0.40, 0.07), pal.abyss, [Math.sin(a) * 0.48, 1.14, Math.cos(a) * 0.48], [0, a, 0]),
      makeMesh(new THREE.BoxGeometry(0.22, 0.065, 0.07), pal.abyss, [Math.sin(a) * 0.48, 1.20, Math.cos(a) * 0.48], [0, a, 0])
    );
  }

  // Heavy Siege Turret Crown with Machicolations, Deep Battlements & 4 Projecting Gargoyle Spires!
  const turret = new THREE.Group();
  turret.position.y = 1.52;
  body.add(turret);

  turret.add(
    makeMesh(new THREE.CylinderGeometry(0.66, 0.48, 0.26, 8), pal.accent, [0, 0.13, 0], [0, Math.PI / 8, 0]),
    makeMesh(new THREE.CylinderGeometry(0.67, 0.66, 0.15, 8), pal.stone, [0, 0.32, 0], [0, Math.PI / 8, 0]),
    makeMesh(new THREE.CylinderGeometry(0.69, 0.69, 0.052, 8), pal.inlay, [0, 0.25, 0], [0, Math.PI / 8, 0]),
    makeMesh(new THREE.CylinderGeometry(0.52, 0.52, 0.10, 8), pal.abyss, [0, 0.36, 0])
  );

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const mx = Math.sin(a) * 0.54;
    const mz = Math.cos(a) * 0.54;
    turret.add(
      makeMesh(new THREE.BoxGeometry(0.25, 0.34, 0.18), pal.stone, [mx, 0.53, mz], [0, a, 0]),
      makeMesh(new THREE.BoxGeometry(0.28, 0.06, 0.21), pal.inlay, [mx, 0.71, mz], [0, a, 0]),
      makeMesh(new THREE.BoxGeometry(0.13, 0.18, 0.16), pal.stone, [Math.sin(a) * 0.56, 0.08, Math.cos(a) * 0.56], [0, a, 0])
    );
    // 4 Wicked Projecting Gargoyle / Siege Horns on diagonal battlements!
    if (i % 2 === 1) {
      turret.add(makeMesh(
        new THREE.ConeGeometry(0.085, 0.42, 4),
        pal.inlay,
        [Math.sin(a) * 0.72, 0.66, Math.cos(a) * 0.72],
        [Math.cos(a) * 0.75, a, -Math.sin(a) * 0.75]
      ));
    }
  }

  const resetPose = () => {
    body.position.set(0, 0.26, 0);
    body.rotation.set(0, 0, 0);
    turret.position.set(0, 1.52, 0);
    turret.rotation.set(0, 0, 0);
    gate.position.set(0, 0.04, 0.53);
  };

  return {
    root: enableShadows(root),
    joints: { body, turret, gate },
    height: 2.46,
    radius: 0.74,
    resetPose,
  };
}

// =========================================================================
// 3. KNIGHT — Ferocious Armored Warhorse + Horned Dark-Gothic Rider with Colossal War-Axe!
// =========================================================================
function createKnightStatue(pal) {
  const root = new THREE.Group();
  root.add(buildPlinth(pal, 0.74, 0.25, false));

  const body = new THREE.Group();
  body.position.y = 0.25;
  root.add(body);

  const horse = new THREE.Group();
  horse.position.set(0, 0.12, -0.24);
  body.add(horse);

  // Muscular Armored Warhorse Barrel & Barding
  horse.add(
    makeMesh(new THREE.CapsuleGeometry(0.27, 0.54, 6, 10), pal.stone, [0, 0.84, 0.26], [Math.PI / 2 - 0.18, 0, 0]),
    makeMesh(new THREE.SphereGeometry(0.31, 10, 8), pal.stone, [0, 0.92, 0.56], [0, 0, 0], [0.94, 1.10, 1.06]),
    makeMesh(new THREE.SphereGeometry(0.29, 10, 8), pal.stone, [0, 0.80, -0.02], [0, 0, 0], [0.96, 1.04, 1.10]),
    // Heavy steel-plated horse barding + draped studded caparison!
    makeMesh(new THREE.CylinderGeometry(0.31, 0.36, 0.48, 8, 1, false, -Math.PI * 0.46, Math.PI * 0.92), pal.accent, [0, 0.74, 0.48], [0.16, 0, 0]),
    makeMesh(new THREE.BoxGeometry(0.07, 0.46, 0.66), pal.accent, [-0.28, 0.70, 0.22], [0, 0, 0.12]),
    makeMesh(new THREE.BoxGeometry(0.07, 0.46, 0.66), pal.accent, [0.28, 0.70, 0.22], [0, 0, -0.12]),
    makeMesh(new THREE.BoxGeometry(0.085, 0.055, 0.68), pal.inlay, [-0.30, 0.50, 0.22], [0, 0, 0.12]),
    makeMesh(new THREE.BoxGeometry(0.085, 0.055, 0.68), pal.inlay, [0.30, 0.50, 0.22], [0, 0, -0.12]),
    makeMesh(new THREE.CylinderGeometry(0.30, 0.26, 0.28, 8, 1, false, -Math.PI * 0.42, Math.PI * 0.84), pal.inlay, [0, 0.90, 0.58], [0.22, 0, 0]),
    // Breastplate spike on horse chest!
    makeMesh(new THREE.ConeGeometry(0.065, 0.24, 4), pal.blade, [0, 0.88, 0.88], [Math.PI / 2, 0, 0]),
    makeMesh(new THREE.ConeGeometry(0.12, 0.68, 6), pal.accent, [0, 0.56, -0.36], [0.48, 0, 0])
  );

  function makeHorseLeg(isFront, side) {
    const leg = new THREE.Group();
    leg.add(
      makeMesh(new THREE.CylinderGeometry(0.10, 0.076, 0.42, 6), pal.stone, [0, -0.18, 0], [isFront ? -0.35 : 0.22, 0, 0]),
      makeMesh(new THREE.OctahedronGeometry(0.082, 0), pal.inlay, [0, -0.37, isFront ? 0.08 : -0.05]),
      makeMesh(new THREE.CylinderGeometry(0.068, 0.060, 0.40, 6), pal.stone, [0, -0.55, isFront ? 0.02 : -0.06], [isFront ? 0.30 : -0.10, 0, 0]),
      makeMesh(new THREE.CylinderGeometry(0.076, 0.105, 0.11, 6), pal.inlay, [0, -0.76, isFront ? -0.03 : -0.04])
    );
    leg.position.set(side * 0.20, isFront ? 0.76 : 0.72, isFront ? 0.56 : -0.05);
    return leg;
  }

  const frontLeftLeg = makeHorseLeg(true, -1);
  const frontRightLeg = makeHorseLeg(true, 1);
  const backLeftLeg = makeHorseLeg(false, -1);
  const backRightLeg = makeHorseLeg(false, 1);
  frontRightLeg.rotation.x = -0.36;
  horse.add(frontLeftLeg, frontRightLeg, backLeftLeg, backRightLeg);

  // Arched Muscular Neck + Blade-Like Chiseled Stone Mane + Fierce Shaffron Head!
  const neck = new THREE.Group();
  neck.position.set(0, 1.04, 0.62);
  horse.add(neck);
  neck.add(makeMesh(new THREE.CylinderGeometry(0.15, 0.26, 0.64, 8), pal.stone, [0, 0.26, 0.04], [0.28, 0, 0]));

  // Razor-sharp serrated stone mane plates
  for (let i = 0; i < 6; i++) {
    neck.add(makeMesh(
      new THREE.ConeGeometry(0.07, 0.22, 4),
      pal.inlay,
      [0, 0.08 + i * 0.10, -0.11 + i * 0.02],
      [-1.05, 0, 0]
    ));
  }

  const horseHead = new THREE.Group();
  horseHead.position.set(0, 0.58, 0.16);
  horseHead.rotation.x = 0.44;
  neck.add(horseHead);

  horseHead.add(
    makeMesh(new THREE.BoxGeometry(0.24, 0.25, 0.36), pal.stone, [0, 0.02, 0.08]),
    makeMesh(new THREE.BoxGeometry(0.17, 0.17, 0.36), pal.stone, [0, -0.03, 0.36], [0.12, 0, 0]),
    makeMesh(new THREE.BoxGeometry(0.14, 0.09, 0.28), pal.accent, [0, -0.11, 0.28]),
    // Heavy Armored Shaffron Faceplate + Lethal Forehead Spike!
    makeMesh(new THREE.BoxGeometry(0.19, 0.055, 0.50), pal.inlay, [0, 0.12, 0.26], [0.16, 0, 0]),
    makeMesh(new THREE.ConeGeometry(0.048, 0.28, 4), pal.blade, [0, 0.22, 0.18], [0.55, 0, 0]),
    // Glowing fierce warhorse eye slits!
    makeMesh(new THREE.BoxGeometry(0.03, 0.036, 0.07), pal.coreGlow, [-0.122, 0.04, 0.16]),
    makeMesh(new THREE.BoxGeometry(0.03, 0.036, 0.07), pal.coreGlow, [0.122, 0.04, 0.16]),
    makeMesh(new THREE.ConeGeometry(0.046, 0.18, 4), pal.stone, [-0.095, 0.20, -0.02], [-0.18, 0, 0.20]),
    makeMesh(new THREE.ConeGeometry(0.046, 0.18, 4), pal.stone, [0.095, 0.20, -0.02], [-0.18, 0, -0.20])
  );

  // ========= HORNED GOTHIC KNIGHT RIDER WITH COLOSSAL DOUBLE-BITTED WAR-AXE =========
  const rider = new THREE.Group();
  rider.position.set(0, 1.08, 0.18);
  horse.add(rider);

  rider.add(
    makeMesh(new THREE.BoxGeometry(0.38, 0.26, 0.11), pal.inlay, [0, 0.07, -0.19], [-0.22, 0, 0]),
    makeMesh(new THREE.BoxGeometry(0.36, 0.20, 0.10), pal.inlay, [0, 0.05, 0.19], [0.22, 0, 0]),
    makeMesh(new THREE.CylinderGeometry(0.085, 0.07, 0.50, 6), pal.stone, [-0.28, -0.12, 0.04], [0.22, 0, 0.18]),
    makeMesh(new THREE.CylinderGeometry(0.085, 0.07, 0.50, 6), pal.stone, [0.28, -0.12, 0.04], [0.22, 0, -0.18]),
    makeMesh(new THREE.CylinderGeometry(0.27, 0.21, 0.56, 8), pal.stone, [0, 0.35, 0], [0, Math.PI / 8, 0]),
    makeMesh(new THREE.BoxGeometry(0.40, 0.42, 0.27), pal.stone, [0, 0.39, 0.08]),
    makeMesh(new THREE.BoxGeometry(0.08, 0.42, 0.06), pal.inlay, [0, 0.39, 0.22]),
    makeMesh(new THREE.BoxGeometry(0.44, 0.72, 0.09), pal.accent, [0, 0.28, -0.24], [0.30, 0, 0])
  );

  const rpL = buildGothicPauldron(pal, -1, 0.95);
  rpL.position.set(-0.33, 0.56, 0.0);
  const rpR = buildGothicPauldron(pal, 1, 0.95);
  rpR.position.set(0.33, 0.56, 0.0);
  rider.add(rpL, rpR);

  // Winged / Horned Dread Great Helm!
  const helm = new THREE.Group();
  helm.position.set(0, 0.76, 0.03);
  rider.add(helm);
  helm.add(
    makeMesh(new THREE.CylinderGeometry(0.165, 0.175, 0.32, 8), pal.stone, [0, 0.06, 0]),
    makeMesh(new THREE.ConeGeometry(0.17, 0.18, 8), pal.stone, [0, 0.28, 0]),
    makeMesh(new THREE.BoxGeometry(0.055, 0.26, 0.34), pal.inlay, [0, 0.26, -0.04]),
    makeMesh(new THREE.BoxGeometry(0.24, 0.042, 0.05), pal.abyss, [0, 0.08, 0.162]),
    makeMesh(new THREE.BoxGeometry(0.042, 0.16, 0.05), pal.abyss, [0, 0.02, 0.162]),
    makeMesh(new THREE.CylinderGeometry(0.178, 0.178, 0.05, 8), pal.inlay, [0, 0.17, 0]),
    // Twin curved Gothic helm horns/wings!
    makeMesh(new THREE.ConeGeometry(0.048, 0.34, 4), pal.inlay, [-0.18, 0.26, -0.02], [-0.25, 0, 0.65]),
    makeMesh(new THREE.ConeGeometry(0.048, 0.34, 4), pal.inlay, [0.18, 0.26, -0.02], [-0.25, 0, -0.65])
  );

  // Left arm + Heavy Spiked Gothic Heater Shield
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.32, 0.54, 0.04);
  rider.add(leftArm);
  leftArm.add(
    makeMesh(new THREE.CylinderGeometry(0.078, 0.068, 0.36, 6), pal.stone, [-0.04, -0.14, 0.08], [0.45, 0, 0.2]),
    makeMesh(new THREE.BoxGeometry(0.08, 0.60, 0.44), pal.stone, [-0.15, -0.22, 0.18], [0.1, 0.22, 0]),
    makeMesh(new THREE.ConeGeometry(0.22, 0.28, 4), pal.stone, [-0.15, -0.62, 0.18], [Math.PI, Math.PI / 4 + 0.22, 0], [0.22, 1, 1]),
    makeMesh(new THREE.BoxGeometry(0.10, 0.48, 0.075), pal.inlay, [-0.16, -0.24, 0.18], [0.1, 0.22, 0]),
    makeMesh(new THREE.BoxGeometry(0.10, 0.075, 0.34), pal.inlay, [-0.16, -0.14, 0.18], [0.1, 0.22, 0]),
    makeMesh(new THREE.ConeGeometry(0.06, 0.16, 4), pal.blade, [-0.22, -0.14, 0.18], [0, 0, Math.PI / 2])
  );

  // Right arm + COLOSSAL DOUBLE-BLADED GOTHIC BATTLE-AXE / HALBERD!
  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 0.56, 0.02);
  rider.add(rightArm);
  rightArm.add(
    makeMesh(new THREE.CylinderGeometry(0.082, 0.072, 0.36, 6), pal.stone, [0.05, -0.10, 0.12], [-0.55, 0, -0.2]),
    makeMesh(new THREE.CylinderGeometry(0.038, 0.044, 1.32, 8), pal.iron, [0.12, 0.22, 0.30], [0.32, 0, 0]),
    // Spearhead top spike
    makeMesh(new THREE.ConeGeometry(0.068, 0.28, 4), pal.blade, [0.12, 0.90, 0.52], [0.32, 0, 0]),
    // Heavy crescent double axe blades!
    makeMesh(new THREE.BoxGeometry(0.048, 0.42, 0.36), pal.blade, [0.12, 0.66, 0.60], [0.32, 0, 0]),
    makeMesh(new THREE.BoxGeometry(0.048, 0.34, 0.24), pal.blade, [0.12, 0.62, 0.34], [0.32, 0, 0]),
    makeMesh(new THREE.BoxGeometry(0.08, 0.16, 0.16), pal.inlay, [0.12, 0.64, 0.46], [0.32, 0, 0])
  );

  const resetPose = () => {
    body.position.set(0, 0.25, 0);
    body.rotation.set(0, 0, 0);
    horse.position.set(0, 0.12, -0.24);
    horse.rotation.set(0, 0, 0);
    neck.rotation.set(0, 0, 0);
    frontLeftLeg.rotation.set(0, 0, 0);
    frontRightLeg.rotation.set(-0.36, 0, 0);
    rider.rotation.set(0, 0, 0);
    rightArm.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0);
  };

  return {
    root: enableShadows(root),
    joints: { body, horse, neck, frontLeftLeg, frontRightLeg, rider, rightArm, leftArm },
    height: 2.86,
    radius: 0.74,
    resetPose,
  };
}

// =========================================================================
// 4. BISHOP — Austere Dark-Gothic Prelate Inquisitor with Spiked Mitre & Arcane Crosier
// =========================================================================
function createBishopStatue(pal) {
  const root = new THREE.Group();
  root.add(buildPlinth(pal, 0.65, 0.25, false));

  const body = new THREE.Group();
  body.position.y = 0.25;
  root.add(body);

  body.add(makeMesh(new THREE.CylinderGeometry(0.27, 0.48, 1.40, 12), pal.accent, [0, 0.70, 0]));
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    body.add(makeMesh(
      new THREE.CylinderGeometry(0.048, 0.078, 1.38, 6),
      pal.stone,
      [Math.sin(a) * 0.35, 0.69, Math.cos(a) * 0.35],
      [Math.cos(a) * -0.10, 0, Math.sin(a) * 0.10]
    ));
  }

  body.add(
    makeMesh(new THREE.CylinderGeometry(0.32, 0.46, 0.58, 10), pal.stone, [0, 1.26, 0]),
    makeMesh(new THREE.BoxGeometry(0.16, 1.32, 0.09), pal.inlay, [0, 0.76, 0.37], [-0.10, 0, 0]),
    makeMesh(new THREE.BoxGeometry(0.30, 0.07, 0.10), pal.inlay, [0, 1.20, 0.36]),
    makeMesh(new THREE.TorusGeometry(0.23, 0.062, 7, 12), pal.inlay, [0, 1.54, 0], [Math.PI / 2, 0, 0])
  );

  // Armored Gothic Shoulder Mantle Plates
  const bpL = buildGothicPauldron(pal, -1, 0.85);
  bpL.position.set(-0.36, 1.46, 0.0);
  const bpR = buildGothicPauldron(pal, 1, 0.85);
  bpR.position.set(0.36, 1.46, 0.0);
  body.add(bpL, bpR);

  // Stern Hollow-Eyed Bearded Prelate + Spiked Crowned Mitre!
  const head = new THREE.Group();
  head.position.set(0, 1.68, 0.02);
  body.add(head);
  head.add(buildCarvedBeardedFace(pal, 1.0));

  head.add(
    makeMesh(new THREE.CylinderGeometry(0.21, 0.20, 0.085, 10), pal.inlay, [0, 0.16, 0]),
    makeMesh(new THREE.ConeGeometry(0.205, 0.62, 6), pal.stone, [0, 0.48, 0.06], [0.10, 0, 0], [1.0, 1.0, 0.54]),
    makeMesh(new THREE.ConeGeometry(0.205, 0.60, 6), pal.stone, [0, 0.47, -0.06], [-0.10, 0, 0], [1.0, 1.0, 0.54]),
    makeMesh(new THREE.BoxGeometry(0.044, 0.48, 0.05), pal.inlay, [0, 0.40, 0.175]),
    makeMesh(new THREE.BoxGeometry(0.20, 0.044, 0.05), pal.inlay, [0, 0.42, 0.175]),
    makeMesh(new THREE.BoxGeometry(0.06, 0.38, 0.035), pal.inlay, [-0.075, 0.02, -0.19], [0.24, 0, 0.12]),
    makeMesh(new THREE.BoxGeometry(0.06, 0.38, 0.035), pal.inlay, [0.075, 0.02, -0.19], [0.24, 0, -0.12])
  );
  // Crown spikes ringing the mitre base
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    head.add(makeMesh(new THREE.ConeGeometry(0.036, 0.14, 4), pal.inlay, [Math.sin(a) * 0.20, 0.24, Math.cos(a) * 0.20]));
  }

  // Left arm cradling Iron-Bound Relic Grimoire
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.35, 1.40, 0.04);
  body.add(leftArm);
  leftArm.add(
    makeMesh(new THREE.ConeGeometry(0.14, 0.50, 8), pal.stone, [0.08, -0.20, 0.18], [0.75, 0, -0.45]),
    makeMesh(new THREE.BoxGeometry(0.27, 0.34, 0.12), pal.stone, [0.18, -0.26, 0.36], [0.25, 0.45, -0.15]),
    makeMesh(new THREE.BoxGeometry(0.21, 0.26, 0.135), pal.inlay, [0.18, -0.26, 0.36], [0.25, 0.45, -0.15])
  );

  // Right arm wielding Razor-Curved Arcane Crosier with Bright Glowing Gem!
  const rightArm = new THREE.Group();
  rightArm.position.set(0.37, 1.42, 0.04);
  body.add(rightArm);
  rightArm.add(
    makeMesh(new THREE.ConeGeometry(0.14, 0.50, 8), pal.stone, [0.04, -0.18, 0.16], [0.62, 0, 0.18]),
    makeMesh(new THREE.SphereGeometry(0.078, 7, 6), pal.inlay, [0.11, -0.22, 0.30])
  );

  const staff = new THREE.Group();
  staff.position.set(0.13, -0.22, 0.33);
  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.00, 0),
    new THREE.Vector3(0, 1.30, 0.05),
    new THREE.Vector3(0, 1.50, 0.22),
    new THREE.Vector3(0, 1.44, 0.40),
    new THREE.Vector3(0, 1.24, 0.42),
    new THREE.Vector3(0, 1.14, 0.28),
    new THREE.Vector3(0, 1.24, 0.20),
  ]);
  staff.add(
    makeMesh(new THREE.CylinderGeometry(0.038, 0.044, 2.12, 8), pal.inlay, [0, 0.04, 0]),
    makeMesh(new THREE.ConeGeometry(0.052, 0.22, 4), pal.blade, [0, -1.08, 0], [Math.PI, 0, 0]),
    makeMesh(new THREE.OctahedronGeometry(0.095, 0), pal.inlay, [0, 1.00, 0]),
    makeMesh(new THREE.TubeGeometry(hookCurve, 22, 0.042, 7, false), pal.inlay),
    makeMesh(new THREE.OctahedronGeometry(0.11, 0), pal.gem, [0, 1.29, 0.26]),
    // Razor blade spur on back of crosier head!
    makeMesh(new THREE.ConeGeometry(0.048, 0.28, 4), pal.blade, [0, 1.38, -0.08], [-1.1, 0, 0])
  );
  rightArm.add(staff);

  const resetPose = () => {
    body.position.set(0, 0.25, 0);
    body.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    rightArm.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0);
  };

  return {
    root: enableShadows(root),
    joints: { body, head, rightArm, leftArm, staff },
    height: 2.84,
    radius: 0.65,
    resetPose,
  };
}

// =========================================================================
// 5. QUEEN — Dread Warrior-Queen on Spiked Cathedral Throne (Stands & Cleaves!)
// =========================================================================
function createQueenStatue(pal) {
  const root = new THREE.Group();
  root.add(buildPlinth(pal, 0.74, 0.25, true));
  const baseY = 0.35;

  // --------- SPIKED CATHEDRAL STONE THRONE ---------
  const throne = new THREE.Group();
  throne.position.set(0, baseY, -0.06);
  root.add(throne);

  throne.add(
    makeMesh(new THREE.BoxGeometry(0.88, 0.58, 0.70), pal.accent, [0, 0.29, -0.02]),
    makeMesh(new THREE.BoxGeometry(0.80, 0.10, 0.64), pal.stone, [0, 0.62, 0.02]),
    makeMesh(new THREE.BoxGeometry(0.90, 0.06, 0.72), pal.inlay, [0, 0.58, -0.02]),
    makeMesh(new THREE.BoxGeometry(0.16, 0.44, 0.68), pal.stone, [-0.42, 0.78, -0.02]),
    makeMesh(new THREE.BoxGeometry(0.16, 0.44, 0.68), pal.stone, [0.42, 0.78, -0.02]),
    // Carved angular gargoyle/lion armrest finials
    makeMesh(new THREE.OctahedronGeometry(0.11, 0), pal.inlay, [-0.42, 0.99, 0.32]),
    makeMesh(new THREE.OctahedronGeometry(0.11, 0), pal.inlay, [0.42, 0.99, 0.32]),
    // Soaring Cathedral Backrest + Carved Front & Rear Gothic Relief
    makeMesh(new THREE.BoxGeometry(0.96, 1.80, 0.15), pal.stone, [0, 1.42, -0.35]),
    makeMesh(new THREE.BoxGeometry(0.70, 1.42, 0.06), pal.accent, [0, 1.42, -0.26]),
    makeMesh(new THREE.BoxGeometry(0.78, 0.07, 0.07), pal.inlay, [0, 2.08, -0.25]),
    // Rear Gothic pilasters & relief cross
    makeMesh(new THREE.BoxGeometry(0.12, 1.82, 0.09), pal.accent, [-0.43, 1.42, -0.43]),
    makeMesh(new THREE.BoxGeometry(0.12, 1.82, 0.09), pal.accent, [0.43, 1.42, -0.43]),
    makeMesh(new THREE.BoxGeometry(0.09, 1.60, 0.07), pal.inlay, [0, 1.40, -0.43]),
    makeMesh(new THREE.BoxGeometry(0.70, 0.08, 0.07), pal.inlay, [0, 1.82, -0.43]),
    makeMesh(new THREE.BoxGeometry(1.00, 0.15, 0.24), pal.inlay, [0, 0.56, -0.36]),
    // 5 Razor Gothic Cathedral Spires!
    makeMesh(new THREE.ConeGeometry(0.19, 0.60, 4), pal.stone, [0, 2.60, -0.35], [0, Math.PI / 4, 0]),
    makeMesh(new THREE.ConeGeometry(0.12, 0.48, 4), pal.stone, [-0.42, 2.52, -0.35], [0, Math.PI / 4, 0]),
    makeMesh(new THREE.ConeGeometry(0.12, 0.48, 4), pal.stone, [0.42, 2.52, -0.35], [0, Math.PI / 4, 0]),
    makeMesh(new THREE.ConeGeometry(0.08, 0.36, 4), pal.inlay, [-0.22, 2.46, -0.35], [0, Math.PI / 4, 0]),
    makeMesh(new THREE.ConeGeometry(0.08, 0.36, 4), pal.inlay, [0.22, 2.46, -0.35], [0, Math.PI / 4, 0]),
    makeMesh(new THREE.OctahedronGeometry(0.085, 0), pal.inlay, [0, 2.90, -0.35]),
    makeMesh(new THREE.OctahedronGeometry(0.06, 0), pal.inlay, [-0.42, 2.76, -0.35]),
    makeMesh(new THREE.OctahedronGeometry(0.06, 0), pal.inlay, [0.42, 2.76, -0.35])
  );

  // --------- ARTICULATED WARRIOR QUEEN ---------
  const queenBody = new THREE.Group();
  queenBody.position.set(0, baseY + 0.58, 0.02);
  root.add(queenBody);

  queenBody.add(
    makeMesh(new THREE.CylinderGeometry(0.25, 0.44, 0.98, 10), pal.stone, [0, -0.06, 0.14], [-0.14, 0, 0]),
    makeMesh(new THREE.BoxGeometry(0.52, 0.25, 0.45), pal.stone, [0, 0.12, 0.18]),
    makeMesh(new THREE.BoxGeometry(0.12, 0.92, 0.09), pal.inlay, [0, -0.05, 0.37], [-0.14, 0, 0]),
    makeMesh(new THREE.CylinderGeometry(0.24, 0.19, 0.60, 8), pal.stone, [0, 0.56, 0.0]),
    makeMesh(new THREE.BoxGeometry(0.36, 0.42, 0.22), pal.accent, [0, 0.60, 0.08]),
    makeMesh(new THREE.TorusGeometry(0.19, 0.038, 6, 10), pal.inlay, [0, 0.84, 0.04], [Math.PI / 2, 0, 0]),
    // High spiked Gothic Queen's collar!
    makeMesh(new THREE.CylinderGeometry(0.28, 0.22, 0.28, 8, 1, true, Math.PI * 0.60, Math.PI * 0.80), pal.inlay, [0, 0.94, -0.05])
  );

  const qpL = buildGothicPauldron(pal, -1, 0.78);
  qpL.position.set(-0.29, 0.82, 0.0);
  const qpR = buildGothicPauldron(pal, 1, 0.78);
  qpR.position.set(0.29, 0.82, 0.0);
  queenBody.add(qpL, qpR);

  // Fierce Carved Queen Head + 7-Spike Jagged Gothic Crown
  const head = new THREE.Group();
  head.position.set(0, 1.02, 0.02);
  queenBody.add(head);

  head.add(
    makeMesh(new THREE.CylinderGeometry(0.14, 0.12, 0.25, 8), pal.stone, [0, 0.04, 0]),
    makeMesh(new THREE.BoxGeometry(0.22, 0.048, 0.13), pal.stone, [0, 0.10, 0.085]),
    makeMesh(new THREE.BoxGeometry(0.18, 0.04, 0.05), pal.abyss, [0, 0.055, 0.118]),
    makeMesh(new THREE.BoxGeometry(0.038, 0.09, 0.07), pal.stone, [0, 0.03, 0.13]),
    makeMesh(new THREE.CylinderGeometry(0.16, 0.20, 0.40, 8), pal.accent, [0, -0.04, -0.05]),
    makeMesh(new THREE.CylinderGeometry(0.05, 0.042, 0.40, 6), pal.accent, [-0.15, -0.08, 0.03]),
    makeMesh(new THREE.CylinderGeometry(0.05, 0.042, 0.40, 6), pal.accent, [0.15, -0.08, 0.03]),
    makeMesh(new THREE.CylinderGeometry(0.175, 0.155, 0.11, 10), pal.inlay, [0, 0.19, 0])
  );
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7;
    const h = i === 0 ? 0.32 : 0.22;
    head.add(makeMesh(new THREE.ConeGeometry(0.044, h, 4), pal.inlay, [Math.sin(a) * 0.15, 0.23 + h * 0.46, Math.cos(a) * 0.15]));
  }

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.28, 0.80, 0.02);
  queenBody.add(leftArm);
  leftArm.add(
    makeMesh(new THREE.CylinderGeometry(0.07, 0.06, 0.46, 6), pal.stone, [-0.08, -0.18, 0.12], [0.55, 0, 0.28]),
    makeMesh(new THREE.OctahedronGeometry(0.095, 0), pal.inlay, [-0.12, -0.34, 0.28])
  );

  // Right arm wielding Broad Royal Executioner Longsword!
  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 0.80, 0.02);
  queenBody.add(rightArm);
  rightArm.add(makeMesh(new THREE.CylinderGeometry(0.07, 0.06, 0.46, 6), pal.stone, [0.06, -0.18, 0.16], [0.68, 0, -0.20]));

  const sword = buildGothicSword(pal, { bladeLen: 1.38, bladeW: 0.14, guardW: 0.44, gripLen: 0.28 });
  sword.position.set(-0.04, -0.34, 0.35);
  sword.rotation.set(0.15, 0.0, 1.32);
  rightArm.add(sword);

  const resetPose = () => {
    throne.position.set(0, baseY, -0.06);
    throne.rotation.set(0, 0, 0);
    queenBody.position.set(0, baseY + 0.58, 0.02);
    queenBody.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0);
    rightArm.rotation.set(0, 0, 0);
    sword.position.set(-0.04, -0.34, 0.35);
    sword.rotation.set(0.15, 0.0, 1.32);
  };

  return {
    root: enableShadows(root),
    joints: { body: queenBody, throne, queenBody, head, leftArm, rightArm, sword },
    height: 3.24,
    radius: 0.74,
    resetPose,
  };
}

// =========================================================================
// 6. KING — Colossal Dread Gothic Sovereign with Monstrous Claymore (Drops on Mate!)
// =========================================================================
function createKingStatue(pal) {
  const root = new THREE.Group();
  root.add(buildPlinth(pal, 0.78, 0.27, true));

  const baseY = 0.37;
  const body = new THREE.Group();
  body.position.y = baseY;
  root.add(body);

  body.add(
    makeMesh(new THREE.CylinderGeometry(0.14, 0.15, 0.88, 8), pal.stone, [-0.19, 0.44, 0.04]),
    makeMesh(new THREE.CylinderGeometry(0.14, 0.15, 0.88, 8), pal.stone, [0.19, 0.44, 0.04]),
    makeMesh(new THREE.CylinderGeometry(0.34, 0.48, 0.94, 10), pal.accent, [0, 0.57, 0]),
    makeMesh(new THREE.CylinderGeometry(0.36, 0.38, 0.13, 10), pal.inlay, [0, 1.04, 0]),
    makeMesh(new THREE.BoxGeometry(0.19, 0.16, 0.11), pal.inlay, [0, 1.04, 0.36]),
    // Broad Armored Royal Cuirass + Embossed Crest + High Gorget
    makeMesh(new THREE.CylinderGeometry(0.45, 0.34, 0.74, 8), pal.stone, [0, 1.42, 0], [0, Math.PI / 8, 0]),
    makeMesh(new THREE.BoxGeometry(0.58, 0.60, 0.33), pal.stone, [0, 1.46, 0.15]),
    makeMesh(new THREE.BoxGeometry(0.11, 0.52, 0.07), pal.inlay, [0, 1.46, 0.33]),
    makeMesh(new THREE.BoxGeometry(0.38, 0.095, 0.07), pal.inlay, [0, 1.56, 0.33]),
    makeMesh(new THREE.CylinderGeometry(0.30, 0.48, 0.24, 8), pal.inlay, [0, 1.80, -0.02], [0, Math.PI / 8, 0])
  );

  // Heavy 5-fold Draped Stone Royal War-Mantle
  const cape = new THREE.Group();
  cape.position.set(0, 0.90, -0.28);
  cape.add(
    makeMesh(new THREE.BoxGeometry(0.60, 1.66, 0.13), pal.accent, [0, 0, -0.04], [0.10, 0, 0]),
    makeMesh(new THREE.CylinderGeometry(0.085, 0.15, 1.64, 6), pal.stone, [-0.26, -0.02, 0.01], [0.10, 0, -0.08]),
    makeMesh(new THREE.CylinderGeometry(0.085, 0.15, 1.64, 6), pal.stone, [0.26, -0.02, 0.01], [0.10, 0, 0.08]),
    makeMesh(new THREE.CylinderGeometry(0.075, 0.14, 1.66, 6), pal.stone, [0, -0.02, -0.09], [0.12, 0, 0]),
    makeMesh(new THREE.BoxGeometry(0.74, 0.09, 0.18), pal.inlay, [0, -0.80, -0.10])
  );
  body.add(cape);

  // Massive Layered Spiked Royal Gothic Pauldrons!
  const kpL = buildGothicPauldron(pal, -1, 1.32);
  kpL.position.set(-0.49, 1.72, 0.0);
  const kpR = buildGothicPauldron(pal, 1, 1.32);
  kpR.position.set(0.49, 1.72, 0.0);
  body.add(kpL, kpR);

  // Towering Hollow-Eyed Bearded Sovereign + Spiked Imperial Arched Crown + Tall Gothic Cross
  const head = new THREE.Group();
  head.position.set(0, 1.98, 0.03);
  body.add(head);
  head.add(buildCarvedBeardedFace(pal, 1.18));

  head.add(
    makeMesh(new THREE.CylinderGeometry(0.23, 0.215, 0.14, 12), pal.inlay, [0, 0.21, 0]),
    makeMesh(new THREE.SphereGeometry(0.195, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), pal.accent, [0, 0.25, 0]),
    makeMesh(new THREE.TorusGeometry(0.20, 0.030, 6, 14, Math.PI), pal.inlay, [0, 0.28, 0]),
    makeMesh(new THREE.TorusGeometry(0.20, 0.030, 6, 14, Math.PI), pal.inlay, [0, 0.28, 0], [0, Math.PI / 2, 0]),
    makeMesh(new THREE.OctahedronGeometry(0.082, 0), pal.inlay, [0, 0.51, 0]),
    makeMesh(new THREE.BoxGeometry(0.064, 0.32, 0.064), pal.inlay, [0, 0.72, 0]),
    makeMesh(new THREE.BoxGeometry(0.24, 0.064, 0.064), pal.inlay, [0, 0.76, 0])
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    head.add(makeMesh(new THREE.ConeGeometry(0.052, 0.22, 4), pal.inlay, [Math.sin(a) * 0.205, 0.36, Math.cos(a) * 0.205]));
  }

  // Articulated Massive Armored Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.48, 1.64, 0.04);
  body.add(leftArm);
  leftArm.add(
    makeMesh(new THREE.CylinderGeometry(0.105, 0.092, 0.46, 6), pal.stone, [0.06, -0.18, 0.14], [0.52, 0, -0.32]),
    makeMesh(new THREE.CylinderGeometry(0.090, 0.080, 0.44, 6), pal.accent, [0.24, -0.32, 0.34], [0.85, 0, -0.88]),
    makeMesh(new THREE.BoxGeometry(0.14, 0.13, 0.14), pal.inlay, [0.42, -0.34, 0.46])
  );

  const rightArm = new THREE.Group();
  rightArm.position.set(0.48, 1.64, 0.04);
  body.add(rightArm);
  rightArm.add(
    makeMesh(new THREE.CylinderGeometry(0.105, 0.092, 0.46, 6), pal.stone, [-0.06, -0.18, 0.14], [0.52, 0, 0.32]),
    makeMesh(new THREE.CylinderGeometry(0.090, 0.080, 0.44, 6), pal.accent, [-0.24, -0.32, 0.34], [0.85, 0, 0.88]),
    makeMesh(new THREE.BoxGeometry(0.14, 0.13, 0.14), pal.inlay, [-0.42, -0.24, 0.46])
  );

  // MONSTROUS TWO-HANDED ROYAL CLAYMORE (detaches & clangs across floor on Checkmate!)
  const weapon = new THREE.Group();
  weapon.position.set(0, 1.34, 0.52);
  body.add(weapon);
  const sword = buildGothicSword(pal, { bladeLen: 1.62, bladeW: 0.19, guardW: 0.62, gripLen: 0.40 });
  sword.rotation.x = Math.PI;
  weapon.add(sword);

  const resetPose = () => {
    body.position.set(0, baseY, 0);
    body.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0);
    rightArm.rotation.set(0, 0, 0);
    if (weapon.parent !== body) {
      body.add(weapon);
    }
    weapon.position.set(0, 1.34, 0.52);
    weapon.rotation.set(0, 0, 0);
    weapon.visible = true;
  };

  return {
    root: enableShadows(root),
    joints: { body, head, leftArm, rightArm, weapon, cape },
    height: 3.48,
    radius: 0.78,
    resetPose,
  };
}

export function createStatue(type, color, materials) {
  const pal = color === 'w' ? materials.white : materials.black;
  let built;
  switch (type) {
    case 'p': built = createPawnStatue(pal); break;
    case 'r': built = createRookStatue(pal); break;
    case 'n': built = createKnightStatue(pal); break;
    case 'b': built = createBishopStatue(pal); break;
    case 'q': built = createQueenStatue(pal); break;
    case 'k': built = createKingStatue(pal); break;
    default: built = createPawnStatue(pal); break;
  }
  built.type = type;
  built.color = color;
  built.baseYaw = color === 'w' ? Math.PI : 0;
  built.root.rotation.y = built.baseYaw;
  built.root.userData.piece = built;
  built.root.traverse((c) => {
    c.userData.piece = built;
  });
  return built;
}
