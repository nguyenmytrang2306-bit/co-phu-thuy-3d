import * as THREE from 'three';

// Hướng B: Monolithic Carved Gothic Stone Chess (Zero Lego cylinder limbs!)
// High-resolution LatheGeometry + ExtrudeGeometry Gothic architectural silhouettes

function enableShadows(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  return obj;
}

function lathe(points, mat, segs = 28) {
  const pts = points.map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts, segs);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// Shared carved Staunton-Gothic stone pedestal profile
function makeStoneBase(pal, scaleR = 1.0, segs = 28) {
  const g = new THREE.Group();
  const body = lathe([
    [0.0, 0.0],
    [0.64 * scaleR, 0.0],
    [0.66 * scaleR, 0.08],
    [0.58 * scaleR, 0.16],
    [0.56 * scaleR, 0.22],
    [0.44 * scaleR, 0.34],
    [0.46 * scaleR, 0.39],
    [0.36 * scaleR, 0.45],
  ], pal.stone, segs);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.55 * scaleR, 0.026, 8, 28),
    pal.inlay
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.20;
  g.add(body, ring);
  return g;
}

export function createMonolithStatue(type, color, materials) {
  const pal = color === 'w' ? materials.white : materials.black;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  if (type === 'p') {
    body.add(makeStoneBase(pal, 0.86));
    const shaft = lathe([
      [0.31, 0.44],
      [0.24, 0.72],
      [0.19, 1.06],
      [0.29, 1.16],
      [0.18, 1.24],
      [0.22, 1.38],
      [0.24, 1.54],
      [0.18, 1.72],
      [0.08, 1.86],
      [0.0, 1.92],
    ], pal.stone, 28);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.028, 8, 24), pal.inlay);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.16;
    body.add(shaft, collar);
  } else if (type === 'r') {
    body.add(makeStoneBase(pal, 1.0));
    const tower = lathe([
      [0.38, 0.44],
      [0.35, 0.88],
      [0.33, 1.46],
      [0.46, 1.66],
      [0.48, 1.88],
      [0.34, 1.88],
      [0.34, 1.72],
      [0.0, 1.72],
    ], pal.stone, 28);
    body.add(tower);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.032, 8, 24), pal.inlay);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.66;
    body.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 0.14), pal.stone);
      m.position.set(Math.sin(a) * 0.41, 2.02, Math.cos(a) * 0.41);
      m.rotation.y = a;
      body.add(m);
    }
  } else if (type === 'n') {
    body.add(makeStoneBase(pal, 0.98));
    // Sculpted extruded Gothic stone horse profile with crisp chamfered bevel!
    const shape = new THREE.Shape();
    shape.moveTo(-0.34, 0.42);
    shape.bezierCurveTo(-0.40, 0.85, -0.44, 1.38, -0.26, 1.86);
    shape.bezierCurveTo(-0.14, 2.18, 0.02, 2.38, 0.14, 2.48); // crest & ears
    shape.lineTo(0.22, 2.26);
    shape.bezierCurveTo(0.38, 2.10, 0.50, 1.86, 0.56, 1.68); // snout bridge
    shape.lineTo(0.44, 1.56);
    shape.lineTo(0.24, 1.66); // jaw tuck
    shape.bezierCurveTo(0.18, 1.52, 0.28, 1.24, 0.34, 0.92); // arched muscular chest
    shape.lineTo(0.32, 0.42);
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.075,
      bevelSegments: 4,
      curveSegments: 18,
    });
    extrudeGeo.translate(0, 0, -0.17);
    extrudeGeo.rotateY(-Math.PI / 2); // face +Z
    const horseMesh = new THREE.Mesh(extrudeGeo, pal.stone);
    // Inlay bridle collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 8, 24), pal.inlay);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.48;
    body.add(horseMesh, collar);
  } else if (type === 'b') {
    body.add(makeStoneBase(pal, 0.95));
    const shaft = lathe([
      [0.36, 0.44],
      [0.27, 0.92],
      [0.22, 1.44],
      [0.36, 1.56],
      [0.22, 1.66],
      [0.32, 1.92],
      [0.34, 2.16],
      [0.22, 2.46],
      [0.06, 2.66],
      [0.0, 2.74],
    ], pal.stone, 28);
    // Deep diagonal Gothic mitre cleft + finial orb
    const cleft = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.08, 0.26), pal.abyss);
    cleft.position.set(0, 2.18, 0.14);
    cleft.rotation.x = 0.55;
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), pal.inlay);
    finial.position.y = 2.80;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.032, 8, 24), pal.inlay);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.56;
    body.add(shaft, cleft, finial, collar);
  } else if (type === 'q') {
    body.add(makeStoneBase(pal, 1.04));
    const shaft = lathe([
      [0.40, 0.44],
      [0.29, 1.06],
      [0.23, 1.72],
      [0.40, 1.88],
      [0.25, 1.98],
      [0.36, 2.28],
      [0.46, 2.58],
      [0.32, 2.58],
      [0.24, 2.74],
      [0.0, 2.84],
    ], pal.stone, 32);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), pal.inlay);
    orb.position.y = 2.94;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.034, 8, 28), pal.inlay);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.88;
    body.add(shaft, orb, collar);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 6), pal.inlay);
      sp.position.set(Math.sin(a) * 0.39, 2.68, Math.cos(a) * 0.39);
      body.add(sp);
    }
  } else {
    // King — Tallest Sovereign Monolith with Imperial Cross
    body.add(makeStoneBase(pal, 1.1));
    const shaft = lathe([
      [0.43, 0.44],
      [0.32, 1.15],
      [0.25, 1.92],
      [0.44, 2.08],
      [0.28, 2.18],
      [0.38, 2.52],
      [0.46, 2.86],
      [0.30, 2.96],
      [0.0, 3.04],
    ], pal.stone, 32);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.036, 8, 28), pal.inlay);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 2.08;
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.50, 0.10), pal.inlay);
    crossV.position.y = 3.28;
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 0.10), pal.inlay);
    crossH.position.y = 3.34;
    body.add(shaft, collar, crossV, crossH);
  }

  return { root: enableShadows(root), type, color };
}
