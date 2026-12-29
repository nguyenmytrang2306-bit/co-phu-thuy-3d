import * as THREE from 'three';
import { createSoftDustTexture, createSparkTexture } from './textures.js';

// Physics Stone Shatter Engine (60+ bouncing jagged stone shards), Dust Clouds,
// Friction Sparks, Shockwaves, and King Greatsword Checkmate Drop Physics!
export class EffectsEngine {
  constructor(scene, materials) {
    this.scene = scene;
    this.materials = materials;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.dustTex = createSoftDustTexture();
    this.sparkTex = createSparkTexture();

    // Pre-built jagged chipped stone debris polyhedra for authentic shattered statue fragments
    this.shardGeos = [
      this._makeJaggedShard(0.16, 1),
      this._makeJaggedShard(0.12, 2),
      this._makeJaggedShard(0.20, 3),
    ];

    this.shards = [];
    this.dustPuffs = [];
    this.sparks = [];
    this.rings = [];
    this.scorchDecals = [];
    this.projectiles = [];
    this.slashArcs = [];
    this.beams = [];
    this.lightningBolts = [];
    this.fallingWeapons = [];
    this.flyingBlades = [];
    this.arcaneCircles = [];
    this.totalShatteredShards = 0;

    // Dynamic high-intensity Combat Impact Flash PointLight (illuminates chamber on parry & shatter!)
    this.impactLight = new THREE.PointLight(0xffb454, 0, 22, 1.5);
    this.impactLight.position.set(0, 2.0, 0);
    this.group.add(this.impactLight);
    this.impactFlashIntensity = 0;

    this.scorchTex = this._makeScorchCrackTexture();
  }

  _makeScorchCrackTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 118);
    g.addColorStop(0, 'rgba(10, 8, 6, 0.78)');
    g.addColorStop(0.55, 'rgba(22, 18, 14, 0.36)');
    g.addColorStop(1, 'rgba(10, 8, 6, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.fill();

    // Radial fracture cracks radiating from shatter epicenter
    ctx.strokeStyle = 'rgba(5, 4, 3, 0.92)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      let ang = (i * Math.PI * 2) / 14 + (i % 3) * 0.14;
      let x = 128, y = 128;
      ctx.lineWidth = 3.2 - (i % 3) * 0.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        const step = 15 + ((i * 7 + s * 13) % 14);
        ang += ((s % 2 === 0 ? 1 : -1) * 0.24);
        x += Math.cos(ang) * step;
        y += Math.sin(ang) * step;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  triggerImpactFlash(pos, colorHex = 0xffaa44, intensity = 140) {
    this.impactLight.color.setHex(colorHex);
    this.impactLight.position.set(pos.x, Math.max(1.2, pos.y), pos.z);
    this.impactFlashIntensity = Math.max(this.impactFlashIntensity, intensity);
    this.impactLight.intensity = this.impactFlashIntensity;
  }

  // Fierce steel-on-stone PARRY spark explosion during first duel clash!
  spawnParryBurst(pos) {
    this.triggerImpactFlash(pos, 0xffe29a, 110);
    this.spawnSparks(pos, 34, 1.45);
    this.spawnShockwave(new THREE.Vector3(pos.x, 0, pos.z), 0xffc878, 1.85);
    this.spawnDustCloud(new THREE.Vector3(pos.x, 0.5, pos.z), 8, 0xd8cdb8, 0.72);
  }

  spawnScorchCrack(pos) {
    const geo = new THREE.PlaneGeometry(2.15, 2.15);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      map: this.scorchTex,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, 0.014, pos.z);
    m.rotation.y = Math.random() * Math.PI * 2;
    this.group.add(m);
    this.scorchDecals.push({ mesh: m, age: 0, maxAge: 18.0 });
    // Keep at most 8 lingering scorch marks on board
    while (this.scorchDecals.length > 8) {
      const old = this.scorchDecals.shift();
      this.group.remove(old.mesh);
      old.mesh.geometry.dispose();
      old.mesh.material.dispose();
    }
  }

  _makeJaggedShard(radius, seed) {
    const geo = new THREE.DodecahedronGeometry(radius, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = Math.sin(vx * 29 + seed * 7) * Math.cos(vy * 37 + vz * 19);
      const s = 0.78 + Math.abs(n) * 0.45;
      pos.setXYZ(i, vx * s * 1.15, vy * s * 0.82, vz * s);
    }
    geo.computeVertexNormals();
    return geo;
  }

  // Explodes a captured warrior into 52 crisp bouncing stone & steel shards (60 FPS smooth, zero freeze!)
  shatterStatue(worldPos, victimColor, impactDir = new THREE.Vector3(0, 0, 1), statueHeight = 2.4) {
    const pal = victimColor === 'w' ? this.materials.white : this.materials.black;
    const count = 52;
    const dir = impactDir.clone();
    if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
    dir.y = 0;
    dir.normalize();

    for (let i = 0; i < count; i++) {
      const geo = this.shardGeos[i % this.shardGeos.length];
      const mat =
        i % 9 === 0 ? pal.blade :
        i % 6 === 0 ? pal.inlay :
        i % 3 === 0 ? pal.accent : pal.stone;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = false; // Keeps explosion 60 FPS smooth with zero shadow-map stutter!
      mesh.receiveShadow = true;

      const isHeavyChunk = i < 14;
      const scale = isHeavyChunk ? 1.15 + Math.random() * 0.72 : 0.45 + Math.random() * 0.88;
      mesh.scale.set(
        scale * (0.7 + Math.random() * 0.7),
        scale * (0.55 + Math.random() * 0.7),
        scale * (0.7 + Math.random() * 0.7)
      );

      const hFrac = Math.random();
      const spreadR = 0.14 + Math.random() * 0.44;
      const ang = Math.random() * Math.PI * 2;
      mesh.position.set(
        worldPos.x + Math.cos(ang) * spreadR,
        Math.max(0.18, hFrac * statueHeight * 0.94),
        worldPos.z + Math.sin(ang) * spreadR
      );
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);

      const radialSpeed = (isHeavyChunk ? 2.2 : 3.2) + Math.random() * 6.4;
      const blastBoost = 3.0 + Math.random() * 4.8;
      const vx = Math.cos(ang) * radialSpeed + dir.x * blastBoost;
      const vz = Math.sin(ang) * radialSpeed + dir.z * blastBoost;
      const vy = 3.2 + Math.random() * 7.2 + hFrac * 2.0;

      this.group.add(mesh);
      this.shards.push({
        mesh,
        vel: new THREE.Vector3(vx, vy, vz),
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16
        ),
        radius: 0.11 * scale,
        restitution: 0.38 + Math.random() * 0.24,
        bounces: 0,
        age: 0,
        maxAge: 7.5 + Math.random() * 2.5,
      });
    }
    this.totalShatteredShards += count;

    const impactCenter = new THREE.Vector3(worldPos.x, statueHeight * 0.48, worldPos.z);
    this.triggerImpactFlash(impactCenter, victimColor === 'w' ? 0xffe4aa : 0xff842a, 165);
    const dustColor = victimColor === 'w' ? 0xd9cfc0 : 0x7b838f;
    this.spawnDustCloud(worldPos, 22, dustColor, 1.55);
    this.spawnSparks(impactCenter, 36, 1.55);
    this.spawnShockwave(worldPos, dustColor, 3.3);
    this.spawnShockwave(worldPos, 0xffa64a, 2.1);
    this.spawnScorchCrack(worldPos);
  }

  spawnDustCloud(pos, count = 14, colorHex = 0xcac0b0, scaleBoost = 1.0) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.dustTex,
        color: colorHex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.random() * 0.55 * scaleBoost;
      sp.position.set(
        pos.x + Math.cos(ang) * rad,
        Math.max(0.18, pos.y + Math.random() * 1.15 * scaleBoost),
        pos.z + Math.sin(ang) * rad
      );
      const startSize = (0.65 + Math.random() * 0.75) * scaleBoost;
      sp.scale.setScalar(startSize);
      this.group.add(sp);

      this.dustPuffs.push({
        sprite: sp,
        vel: new THREE.Vector3(
          Math.cos(ang) * (0.9 + Math.random() * 2.1) * scaleBoost,
          0.55 + Math.random() * 1.35,
          Math.sin(ang) * (0.9 + Math.random() * 2.1) * scaleBoost
        ),
        startSize,
        growRate: (1.5 + Math.random() * 1.4) * scaleBoost,
        age: 0,
        maxAge: 1.15 + Math.random() * 0.95,
      });
    }
  }

  spawnSlideTrail(pos, colorHex = 0xb8b0a0) {
    // Low stone dust puff + 2-3 hot friction sparks under sliding pedestal
    const mat = new THREE.SpriteMaterial({
      map: this.dustTex,
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(
      pos.x + (Math.random() - 0.5) * 0.75,
      0.16 + Math.random() * 0.14,
      pos.z + (Math.random() - 0.5) * 0.75
    );
    sp.scale.setScalar(0.45);
    this.group.add(sp);
    this.dustPuffs.push({
      sprite: sp,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.35 + Math.random() * 0.35, (Math.random() - 0.5) * 0.5),
      startSize: 0.42,
      growRate: 0.9,
      age: 0,
      maxAge: 0.65,
    });

    if (Math.random() < 0.75) {
      this.spawnSparks(new THREE.Vector3(pos.x, 0.08, pos.z), 3, 0.55);
    }
  }

  spawnSparks(pos, count = 16, speedScale = 1.0) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.sparkTex,
        color: Math.random() < 0.35 ? 0xfff0c2 : 0xff9834,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos);
      const sz = (0.14 + Math.random() * 0.16) * Math.min(1.3, speedScale);
      sp.scale.setScalar(sz);
      this.group.add(sp);

      const ang = Math.random() * Math.PI * 2;
      const spd = (1.6 + Math.random() * 4.5) * speedScale;
      this.sparks.push({
        sprite: sp,
        vel: new THREE.Vector3(
          Math.cos(ang) * spd,
          (1.8 + Math.random() * 4.2) * speedScale,
          Math.sin(ang) * spd
        ),
        age: 0,
        maxAge: 0.32 + Math.random() * 0.36,
      });
    }
  }

  spawnShockwave(pos, colorHex = 0xd8cbb4, maxScale = 2.6) {
    const geo = new THREE.RingGeometry(0.32, 0.58, 28);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, 0.045, pos.z);
    this.group.add(m);
    this.rings.push({ mesh: m, age: 0, maxAge: 0.55, maxScale });
  }

  // Detaches the checkmated King's colossal greatsword into realistic bouncing floor physics!
  dropKingSword(kingStatue, onBounce = null) {
    const weapon = kingStatue.joints.weapon;
    if (!weapon) return;
    kingStatue.root.updateMatrixWorld(true);
    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();
    weapon.getWorldPosition(worldPos);
    weapon.getWorldQuaternion(worldQuat);
    weapon.getWorldScale(worldScale);

    // Move sword into effects group preserving exact world transform INCLUDING scale!
    this.group.add(weapon);
    weapon.position.copy(worldPos);
    weapon.quaternion.copy(worldQuat);
    weapon.scale.copy(worldScale);

    // Forward direction the King is facing
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(kingStatue.root.quaternion).normalize();
    this.fallingWeapons.push({
      mesh: weapon,
      vel: new THREE.Vector3(fwd.x * 1.15 + 0.35, 0.65, fwd.z * 1.15 + 0.18),
      angVel: new THREE.Vector3(2.8, 1.4, -3.4),
      settled: false,
      bounces: 0,
      onBounce,
    });
  }

  // Stone crust flakes shedding off warrior armor during Un-Petrify transformation!
  spawnUnpetrifyFlakes(worldPos, victimColor = 'w', count = 18) {
    const pal = victimColor === 'w' ? this.materials.white : this.materials.black;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.shardGeos[i % this.shardGeos.length], i % 2 === 0 ? pal.stone : pal.accent);
      mesh.scale.setScalar(0.24 + Math.random() * 0.34);
      const ang = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 0.32;
      mesh.position.set(
        worldPos.x + Math.cos(ang) * r,
        0.35 + Math.random() * 1.9,
        worldPos.z + Math.sin(ang) * r
      );
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.group.add(mesh);
      this.shards.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * (1.2 + Math.random() * 1.6), 0.6 + Math.random() * 1.6, Math.sin(ang) * (1.2 + Math.random() * 1.6)),
        angVel: new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10),
        radius: 0.06,
        restitution: 0.35,
        bounces: 0,
        age: 0,
        maxAge: 2.2 + Math.random() * 1.0,
      });
    }
    this.spawnDustCloud(worldPos, 8, victimColor === 'w' ? 0xdcd2c2 : 0x767f8c, 0.78);
  }

  // Roaring Artillery Cannonball with BIG 3D Muzzle Flame Cone, Gunpowder Smoke & Clearly Visible Blazing Orb!
  spawnCannonProjectile(muzzlePos, targetPos, fireDir, onHit) {
    this.triggerImpactFlash(muzzlePos, 0xffaa38, 210);
    this.spawnSparks(muzzlePos, 32, 1.65);
    this.spawnDustCloud(muzzlePos, 18, 0xd4d0c8, 1.45);

    // Dramatic 3D Muzzle Flash Flame Cone shooting straight out of the barrel!
    const coneGeo = new THREE.ConeGeometry(0.46, 1.85, 10, 1, true);
    coneGeo.rotateX(Math.PI / 2);
    coneGeo.translate(0, 0, 0.92);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffb84d,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const flashCone = new THREE.Mesh(coneGeo, coneMat);
    flashCone.position.copy(muzzlePos);
    flashCone.lookAt(muzzlePos.clone().add(fireDir));
    this.group.add(flashCone);
    this.beams.push({ mesh: flashCone, age: 0, maxAge: 0.24, kind: 'muzzle' });

    // Clearly visible blazing molten iron cannonball + fiery aura!
    const ballGroup = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe49e })
    );
    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 12, 10),
      new THREE.MeshBasicMaterial({
        color: 0xff6218,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ballGroup.add(core, aura);
    ballGroup.position.copy(muzzlePos);
    this.group.add(ballGroup);

    const dist = muzzlePos.distanceTo(targetPos);
    // Slow enough to clearly watch the flaming cannonball scream across the board (0.48–0.72s)!
    const duration = Math.max(0.46, Math.min(0.75, 0.34 + dist * 0.042));
    this.projectiles.push({
      mesh: ballGroup,
      start: muzzlePos.clone(),
      end: targetPos.clone(),
      age: 0,
      duration,
      trailAccum: 0,
      onHit,
    });
  }

  // Queen's Signature 3D Glowing Arcane Blade Slash Crescent!
  spawnSlashArc(centerPos, yaw, tiltZ = 0.45, colorHex = 0xffe296) {
    const geo = new THREE.RingGeometry(0.95, 1.85, 24, 1, -Math.PI * 0.48, Math.PI * 0.96);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(centerPos);
    m.rotation.set(Math.PI / 2 + tiltZ * 0.35, yaw, tiltZ);
    this.group.add(m);
    this.slashArcs.push({ mesh: m, age: 0, maxAge: 0.42 });
    this.triggerImpactFlash(centerPos, colorHex, 130);
    this.spawnSparks(centerPos, 18, 1.35);
  }

  // King's Signature Sovereign Sky-Strike Vertical Beam Pillar!
  spawnSkyStrike(pos, colorHex = 0xffd27a) {
    const geo = new THREE.CylinderGeometry(0.45, 1.35, 18, 16, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, 9.0, pos.z);
    this.group.add(m);
    this.beams.push({ mesh: m, age: 0, maxAge: 0.48, kind: 'pillar' });
    this.triggerImpactFlash(new THREE.Vector3(pos.x, 2.2, pos.z), colorHex, 220);
    this.spawnShockwave(pos, colorHex, 4.2);
  }

  // Rook's Signature Multi-Ring Earthquake Meteor Slam!
  spawnMeteorSlam(pos, colorHex = 0xffa64a) {
    this.triggerImpactFlash(new THREE.Vector3(pos.x, 1.2, pos.z), colorHex, 185);
    this.spawnShockwave(pos, 0xdfd4c0, 4.5);
    this.spawnShockwave(pos, colorHex, 3.0);
    this.spawnShockwave(pos, 0xffffff, 1.8);
    this.spawnDustCloud(pos, 24, 0xc8bfb0, 1.8);
    this.spawnSparks(new THREE.Vector3(pos.x, 0.5, pos.z), 30, 1.6);
  }

  // REAL Jagged Branching 3D Lightning Bolt descending from vault ceiling!
  spawnLightningBolt(targetPos, colorHex = 0xd6ecff) {
    const boltGroup = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const pts = [];
    const segs = 12;
    const topY = 19.5;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const y = THREE.MathUtils.lerp(topY, 0.2, f);
      const jitter = (1 - Math.abs(f - 0.5) * 1.4) * 1.35;
      const x = targetPos.x + (i === 0 || i === segs ? 0 : (Math.random() - 0.5) * jitter);
      const z = targetPos.z + (i === 0 || i === segs ? 0 : (Math.random() - 0.5) * jitter);
      pts.push(new THREE.Vector3(x, y, z));
    }

    const mainCurve = new THREE.CatmullRomCurve3(pts);
    boltGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 26, 0.095, 6, false), coreMat),
      new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 26, 0.28, 6, false), glowMat)
    );

    // 4 Jagged Side Branches forking outward!
    for (let b = 0; b < 4; b++) {
      const startIdx = 2 + b * 2;
      const origin = pts[Math.min(pts.length - 2, startIdx)];
      const bPts = [origin.clone()];
      const ang = Math.random() * Math.PI * 2;
      let cur = origin.clone();
      for (let s = 1; s <= 4; s++) {
        cur = cur.clone().add(new THREE.Vector3(
          Math.cos(ang) * (0.65 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.5,
          -(0.85 + Math.random() * 0.75),
          Math.sin(ang) * (0.65 + Math.random() * 0.6) + (Math.random() - 0.5) * 0.5
        ));
        bPts.push(cur);
      }
      const bCurve = new THREE.CatmullRomCurve3(bPts);
      boltGroup.add(
        new THREE.Mesh(new THREE.TubeGeometry(bCurve, 10, 0.048, 5, false), coreMat),
        new THREE.Mesh(new THREE.TubeGeometry(bCurve, 10, 0.14, 5, false), glowMat)
      );
    }

    this.group.add(boltGroup);
    this.lightningBolts.push({ group: boltGroup, coreMat, glowMat, age: 0, maxAge: 0.68 });
    this.triggerImpactFlash(new THREE.Vector3(targetPos.x, 3.0, targetPos.z), colorHex, 260);
    this.spawnSparks(new THREE.Vector3(targetPos.x, 1.4, targetPos.z), 38, 1.8);
    this.spawnShockwave(targetPos, colorHex, 4.2);
  }

  // Grand Victory Celebratory Golden Magic Firework Burst!
  spawnVictoryFirework(pos, colorHex = 0xffe082) {
    this.triggerImpactFlash(pos, colorHex, 150);
    this.spawnSparks(pos, 32, 1.85);
    this.spawnSparks(pos, 18, 1.15);
    this.spawnShockwave(new THREE.Vector3(pos.x, 0, pos.z), colorHex, 3.6);
  }

  // Queen's Signature Homing 3D Floating Arcane Blade Projectile!
  spawnFlyingBlade(startPos, targetPos, colorHex = 0xffe69c, onHit = null) {
    const bladeGroup = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    // Sleek glowing double-edged arcane greatsword pointing along +Z
    const bladeCore = new THREE.Mesh(new THREE.ConeGeometry(0.065, 1.55, 4), coreMat);
    bladeCore.rotation.x = Math.PI / 2;
    const bladeAura = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.75, 4), glowMat);
    bladeAura.rotation.x = Math.PI / 2;
    const crossGuard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.08), glowMat);
    crossGuard.position.z = -0.62;
    bladeGroup.add(bladeCore, bladeAura, crossGuard);

    bladeGroup.position.copy(startPos);
    bladeGroup.lookAt(targetPos);
    this.group.add(bladeGroup);

    this.flyingBlades.push({
      mesh: bladeGroup,
      start: startPos.clone(),
      end: targetPos.clone(),
      colorHex,
      onHit,
      age: 0,
      duration: 0.24,
      hitFired: false,
      trailAccum: 0,
    });
  }

  // Queen's Glowing Rotating Magic Summoning Circle on the Stone Floor!
  spawnArcaneCircle(pos, colorHex = 0xffe296, maxScale = 2.4, maxAge = 1.45) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.86, 0.98, 32), mat);
    outer.rotation.x = -Math.PI / 2;
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 6), mat);
    inner.rotation.x = -Math.PI / 2;
    const star = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 3), mat);
    star.rotation.x = -Math.PI / 2;
    g.add(outer, inner, star);
    g.position.set(pos.x, 0.055, pos.z);
    g.scale.setScalar(0.2);
    this.group.add(g);
    this.arcaneCircles.push({ group: g, mat, age: 0, maxAge, maxScale });
  }

  // Queen's Instant Arcane Blink Teleport Flash!
  spawnArcaneBlink(pos, colorHex = 0xffe296) {
    this.triggerImpactFlash(new THREE.Vector3(pos.x, 1.8, pos.z), colorHex, 195);
    this.spawnSparks(new THREE.Vector3(pos.x, 1.25, pos.z), 30, 1.55);
    this.spawnShockwave(new THREE.Vector3(pos.x, 0, pos.z), colorHex, 3.1);
    this.spawnArcaneCircle(pos, colorHex, 1.85, 0.65);
  }

  _disposeTree(obj) {
    if (!obj) return;
    const mats = new Set();
    obj.traverse((c) => {
      if (!c.isMesh) return;
      if (c.geometry) c.geometry.dispose();
      if (Array.isArray(c.material)) c.material.forEach((m) => m && mats.add(m));
      else if (c.material) mats.add(c.material);
    });
    for (const m of mats) m.dispose();
  }

  clearAll() {
    for (const s of this.shards) this.group.remove(s.mesh);
    this.shards.length = 0;
    for (const d of this.dustPuffs) {
      this.group.remove(d.sprite);
      d.sprite.material.dispose();
    }
    this.dustPuffs.length = 0;
    for (const sp of this.sparks) {
      this.group.remove(sp.sprite);
      sp.sprite.material.dispose();
    }
    this.sparks.length = 0;
    for (const r of this.rings) {
      this.group.remove(r.mesh);
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
    }
    this.rings.length = 0;
    for (const sc of this.scorchDecals) {
      this.group.remove(sc.mesh);
      sc.mesh.geometry.dispose();
      sc.mesh.material.dispose();
    }
    this.scorchDecals.length = 0;
    for (const pr of this.projectiles) {
      this.group.remove(pr.mesh);
      this._disposeTree(pr.mesh);
    }
    this.projectiles.length = 0;
    for (const sa of this.slashArcs) {
      this.group.remove(sa.mesh);
      sa.mesh.geometry.dispose();
      sa.mesh.material.dispose();
    }
    this.slashArcs.length = 0;
    for (const bm of this.beams) {
      this.group.remove(bm.mesh);
      bm.mesh.geometry.dispose();
      bm.mesh.material.dispose();
    }
    this.beams.length = 0;
    for (const lb of this.lightningBolts) {
      this.group.remove(lb.group);
      this._disposeTree(lb.group);
    }
    this.lightningBolts.length = 0;
    for (const fw of this.fallingWeapons) {
      this.group.remove(fw.mesh);
    }
    this.fallingWeapons.length = 0;
    for (const fb of this.flyingBlades) {
      this.group.remove(fb.mesh);
      this._disposeTree(fb.mesh);
    }
    this.flyingBlades.length = 0;
    for (const ac of this.arcaneCircles) {
      this.group.remove(ac.group);
      this._disposeTree(ac.group);
    }
    this.arcaneCircles.length = 0;
    this.impactFlashIntensity = 0;
    this.impactLight.intensity = 0;
  }

  update(dt) {
    const g = -22.5;

    // Rapid decay of combat impact flash light
    if (this.impactFlashIntensity > 0.1) {
      this.impactFlashIntensity *= Math.max(0, 1 - dt * 7.5);
      this.impactLight.intensity = this.impactFlashIntensity;
    } else if (this.impactLight.intensity > 0) {
      this.impactFlashIntensity = 0;
      this.impactLight.intensity = 0;
    }

    // Fade lingering battle scorch cracks very gradually
    for (let i = this.scorchDecals.length - 1; i >= 0; i--) {
      const sc = this.scorchDecals[i];
      sc.age += dt;
      if (sc.age >= sc.maxAge) {
        this.group.remove(sc.mesh);
        sc.mesh.geometry.dispose();
        sc.mesh.material.dispose();
        this.scorchDecals.splice(i, 1);
      } else if (sc.age > sc.maxAge - 3.0) {
        sc.mesh.material.opacity = 0.82 * ((sc.maxAge - sc.age) / 3.0);
      }
    }

    // 1. Stone Shards rigid-body bounce & roll
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.group.remove(s.mesh);
        this.shards.splice(i, 1);
        continue;
      }

      // Gently sink into stone dust at very end of lifetime
      if (s.age > s.maxAge - 1.2) {
        const fade = (s.maxAge - s.age) / 1.2;
        s.mesh.scale.multiplyScalar(Math.max(0.82, 0.96 + fade * 0.04));
        s.mesh.position.y -= dt * 0.16;
        continue;
      }

      s.vel.y += g * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.angVel.x * dt;
      s.mesh.rotation.y += s.angVel.y * dt;
      s.mesh.rotation.z += s.angVel.z * dt;

      // Floor collision with chessboard top (y = 0) or lower vault floor outside board
      const onBoard = Math.abs(s.mesh.position.x) < 9.2 && Math.abs(s.mesh.position.z) < 9.2;
      const floorY = (onBoard ? 0.0 : -0.66) + s.radius;

      if (s.mesh.position.y < floorY) {
        s.mesh.position.y = floorY;
        if (Math.abs(s.vel.y) > 0.85) {
          s.vel.y = -s.vel.y * s.restitution;
          s.vel.x *= 0.72;
          s.vel.z *= 0.72;
          s.angVel.multiplyScalar(0.68);
          s.bounces++;
        } else {
          s.vel.y = 0;
          s.vel.x *= Math.max(0, 1 - dt * 5.2);
          s.vel.z *= Math.max(0, 1 - dt * 5.2);
          s.angVel.multiplyScalar(Math.max(0, 1 - dt * 6.5));
        }
      }
    }

    // 2. Dust clouds
    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      const d = this.dustPuffs[i];
      d.age += dt;
      if (d.age >= d.maxAge) {
        this.group.remove(d.sprite);
        d.sprite.material.dispose();
        this.dustPuffs.splice(i, 1);
        continue;
      }
      const t = d.age / d.maxAge;
      d.vel.multiplyScalar(Math.max(0, 1 - dt * 2.2));
      d.sprite.position.addScaledVector(d.vel, dt);
      d.sprite.scale.setScalar(d.startSize + d.growRate * t);
      d.sprite.material.opacity = (1 - t) * (1 - t) * 0.56;
    }

    // 3. Sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        this.group.remove(sp.sprite);
        sp.sprite.material.dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      const t = sp.age / sp.maxAge;
      sp.vel.y += g * 0.65 * dt;
      sp.sprite.position.addScaledVector(sp.vel, dt);
      if (sp.sprite.position.y < 0.04) {
        sp.sprite.position.y = 0.04;
        sp.vel.y = Math.abs(sp.vel.y) * 0.45;
      }
      sp.sprite.material.opacity = 1 - t;
    }

    // 4. Shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.group.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.age / r.maxAge;
      r.mesh.scale.setScalar(0.5 + t * r.maxScale);
      r.mesh.material.opacity = (1 - t) * 0.55;
    }

    // 4b. Artillery Cannonballs streaking across the board!
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.age += dt;
      const t = Math.min(1, pr.age / pr.duration);
      pr.mesh.position.lerpVectors(pr.start, pr.end, t);
      pr.mesh.position.y += Math.sin(t * Math.PI) * 0.85;
      pr.trailAccum += dt;
      if (pr.trailAccum > 0.022) {
        pr.trailAccum = 0;
        this.spawnSparks(pr.mesh.position, 5, 0.78);
        this.spawnDustCloud(pr.mesh.position, 2, 0xc4beb4, 0.65);
      }
      if (t >= 1) {
        const cb = pr.onHit;
        this.group.remove(pr.mesh);
        this._disposeTree(pr.mesh);
        this.projectiles.splice(i, 1);
        if (cb) cb();
      }
    }

    // 4c. Queen's 3D Arcane Slash Arcs
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      const sa = this.slashArcs[i];
      sa.age += dt;
      if (sa.age >= sa.maxAge) {
        this.group.remove(sa.mesh);
        sa.mesh.geometry.dispose();
        sa.mesh.material.dispose();
        this.slashArcs.splice(i, 1);
        continue;
      }
      const t = sa.age / sa.maxAge;
      sa.mesh.scale.setScalar(0.85 + t * 0.85);
      sa.mesh.rotation.z += dt * 4.5;
      sa.mesh.material.opacity = (1 - t) * 0.92;
    }

    // 4d. Muzzle Flame Cones & Sovereign Sky-Strike Pillars
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const bm = this.beams[i];
      bm.age += dt;
      if (bm.age >= bm.maxAge) {
        this.group.remove(bm.mesh);
        bm.mesh.geometry.dispose();
        bm.mesh.material.dispose();
        this.beams.splice(i, 1);
        continue;
      }
      const t = bm.age / bm.maxAge;
      if (bm.kind === 'muzzle') {
        bm.mesh.scale.set(1 + t * 0.9, 1 + t * 0.9, 1 + t * 0.6);
      } else {
        bm.mesh.scale.set(1 - t * 0.55, 1, 1 - t * 0.55);
      }
      bm.mesh.material.opacity = (1 - t) * 0.9;
    }

    // 4e. Jagged Branching 3D Lightning Bolts (flickers intensely 3 times then fades!)
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const lb = this.lightningBolts[i];
      lb.age += dt;
      if (lb.age >= lb.maxAge) {
        this.group.remove(lb.group);
        this._disposeTree(lb.group);
        this.lightningBolts.splice(i, 1);
        continue;
      }
      const t = lb.age / lb.maxAge;
      const flicker = t < 0.65 ? (Math.sin(lb.age * 52) > -0.25 ? 1.0 : 0.28) : (1 - t) / 0.35;
      lb.coreMat.opacity = flicker;
      lb.glowMat.opacity = flicker * 0.72;
    }

    // 4f. Queen's Homing Flying Arcane Blades
    for (let i = this.flyingBlades.length - 1; i >= 0; i--) {
      const fb = this.flyingBlades[i];
      fb.age += dt;
      const t = Math.min(1, fb.age / fb.duration);
      const ease = t * t * (2 - t);
      fb.mesh.position.lerpVectors(fb.start, fb.end, ease);
      fb.mesh.rotation.z += dt * 14;
      fb.trailAccum += dt;
      if (fb.trailAccum > 0.03) {
        fb.trailAccum = 0;
        this.spawnSparks(fb.mesh.position, 2, 0.55);
      }
      if (t >= 1) {
        if (!fb.hitFired) {
          fb.hitFired = true;
          this.spawnSparks(fb.end, 16, 1.3);
          this.triggerImpactFlash(fb.end, fb.colorHex, 130);
          if (fb.onHit) fb.onHit();
        }
        this.group.remove(fb.mesh);
        this._disposeTree(fb.mesh);
        this.flyingBlades.splice(i, 1);
      }
    }

    // 4g. Queen's Rotating Arcane Summoning Circles
    for (let i = this.arcaneCircles.length - 1; i >= 0; i--) {
      const ac = this.arcaneCircles[i];
      ac.age += dt;
      if (ac.age >= ac.maxAge) {
        this.group.remove(ac.group);
        this._disposeTree(ac.group);
        this.arcaneCircles.splice(i, 1);
        continue;
      }
      const t = ac.age / ac.maxAge;
      const grow = Math.min(1, t * 4.5);
      ac.group.scale.setScalar(ac.maxScale * (0.25 + 0.75 * grow));
      ac.group.rotation.y += dt * 2.4;
      ac.mat.opacity = t > 0.72 ? ((1 - t) / 0.28) * 0.85 : 0.85;
    }

    // 5. King's falling greatsword physics (Checkmate Surrender!)
    for (const fw of this.fallingWeapons) {
      if (fw.settled) continue;
      fw.vel.y += g * 0.88 * dt;
      fw.mesh.position.addScaledVector(fw.vel, dt);

      // Lay flat toward X = PI/2 so blade rests dramatically across stone tiles
      fw.mesh.rotation.x += fw.angVel.x * dt;
      fw.mesh.rotation.y += fw.angVel.y * dt;
      fw.mesh.rotation.z += fw.angVel.z * dt;

      if (fw.mesh.position.y <= 0.14) {
        fw.mesh.position.y = 0.14;
        if (Math.abs(fw.vel.y) > 0.75 && fw.bounces < 4) {
          fw.vel.y = -fw.vel.y * 0.42;
          fw.vel.x *= 0.65;
          fw.vel.z *= 0.65;
          fw.angVel.multiplyScalar(0.5);
          fw.bounces++;
          this.spawnSparks(fw.mesh.position, 10, 0.7);
          if (fw.onBounce) fw.onBounce(fw.bounces);
        } else {
          fw.settled = true;
          fw.vel.set(0, 0, 0);
          // Snap neatly flat on the stone floor
          fw.mesh.rotation.x = Math.PI / 2;
          fw.mesh.position.y = 0.08;
        }
      }
    }
  }
}
