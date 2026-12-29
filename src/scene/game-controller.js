import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Chess } from 'chess.js';
import { createChamberEnvMap } from './textures.js';
import { createMaterialLibrary } from './materials.js';
import { loadWarriorAssetPack, createPetrifiedWarrior } from './petrified-warriors.js';
import { buildGothicChamber, squareToWorld } from './chamber.js';
import { EffectsEngine } from './effects.js';
import { chooseBestMove, chooseBestMoveAsync } from '../engine/chess-ai.js';

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function easeOutQuad(t) {
  return 1 - (1 - t) * (1 - t);
}
function easeInExpo(t) {
  return t === 0 ? 0 : Math.pow(2, 10 * t - 10);
}

const CAMERA_PRESETS = {
  white: { pos: new THREE.Vector3(0, 14.0, 16.4), target: new THREE.Vector3(0, 0.7, 0.4) },
  black: { pos: new THREE.Vector3(0, 14.0, -16.4), target: new THREE.Vector3(0, 0.7, -0.4) },
  povWhite: { pos: new THREE.Vector3(1.1, 2.85, 11.4), target: new THREE.Vector3(0, 1.55, -2.5) },
  povBlack: { pos: new THREE.Vector3(-1.1, 2.85, -11.4), target: new THREE.Vector3(0, 1.55, 2.5) },
};

const BASE_FOV = 44;
const COMBAT_FOV = 51;

export class WizardChessController {
  constructor(canvas, sound, callbacks = {}) {
    this.canvas = canvas;
    this.sound = sound;
    this.cb = callbacks;

    this.chess = new Chess();
    this.statues = new Map();
    this.warriorPack = null;
    this.assetsReady = false;
    this.selectedSquare = null;
    this.legalMovesForSelected = [];

    this.mode = 'menu';
    this.humanColor = 'w';
    this.aiLevelWhite = 2;
    this.aiLevelBlack = 2;
    this.aiPaused = false;
    this.aiSpeedMs = 950;
    this.lanColor = null;

    // Camera & Smart Occlusion-Free Combat Director
    this.cinematicEnabled = true;
    this.viewSide = 'w';
    this.isPov = false;
    this.cameraTween = null;
    this.targetFov = BASE_FOV;
    this.shakeTime = 0;
    this.shakeStrength = 0;
    this.hitStopTimer = 0;

    // Animation queue & state
    this.isAnimating = false;
    this.activeAnim = null;
    this.pendingRemoteMoves = [];
    this.pendingPromotion = null;
    this.capturedByWhite = [];
    this.capturedByBlack = [];
    this.moveHistorySan = [];
    this.aiTimer = null;
    this.checkmateTriggered = false;
    this.victoryFinale = null;
    this._shadowTick = 0;

    // Optional Chess Clock (0 = unlimited)
    this.timeControlSec = 0;
    this.clockSec = { w: 0, b: 0 };
    this.flaggedWinner = null;
    this._clockUiAccum = 0;

    this._initThree();
    this._bindPointer();
    this._startLoop();

    // Load real 3D Paladin + Cannon + Warhorse + Medieval Weapons asynchronously
    this.readyPromise = loadWarriorAssetPack((loaded, total, label) => {
      if (this.cb.onLoadProgress) this.cb.onLoadProgress(loaded, total, label);
    }).then((pack) => {
      this.warriorPack = pack;
      this.assetsReady = true;
      this.syncStatuesFromChess();
      if (this.cb.onAssetsReady) this.cb.onAssetsReady();
      return pack;
    });

    if (typeof window !== 'undefined') {
      window.__wizardChess = this;
    }
  }

  _initThree() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090c12);
    scene.fog = new THREE.FogExp2(0x0b0e16, 0.021);
    scene.environment = createChamberEnvMap(renderer);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(BASE_FOV, window.innerWidth / window.innerHeight, 0.15, 130);
    camera.position.copy(CAMERA_PRESETS.white.pos);
    this.camera = camera;

    const controls = new OrbitControls(camera, this.canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minPolarAngle = 0.18;
    controls.minDistance = 4.2;
    controls.maxDistance = 30.0;
    controls.target.copy(CAMERA_PRESETS.white.target);
    this.controls = controls;

    this.materials = createMaterialLibrary();
    this.chamber = buildGothicChamber(scene, this.materials);
    try {
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const gpuStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      if (/swiftshader/i.test(gpuStr)) {
        scene.traverse((o) => {
          if (o.isDirectionalLight && o.shadow) o.shadow.mapSize.set(1024, 1024);
        });
      }
    } catch {}
    this.effects = new EffectsEngine(scene, this.materials);

    this.pieceGroup = new THREE.Group();
    scene.add(this.pieceGroup);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.clock = new THREE.Clock();

    window.addEventListener('resize', () => this.onResize());
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  syncStatuesFromChess() {
    if (!this.warriorPack) return;
    for (const st of this.statues.values()) {
      this.pieceGroup.remove(st.root);
      if (st.dispose) st.dispose();
    }
    this.statues.clear();
    this.effects.clearAll();
    this.checkmateTriggered = false;
    this.victoryFinale = null;

    const board = this.chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        const sq = cell.square;
        const warrior = createPetrifiedWarrior(this.warriorPack, cell.type, cell.color);
        const pos = squareToWorld(sq);
        warrior.root.position.copy(pos);
        warrior.square = sq;
        this.pieceGroup.add(warrior.root);
        this.statues.set(sq, warrior);
      }
    }
    this._updateCheckHighlight();
    this.renderer.shadowMap.needsUpdate = true;
  }

  // ===================== PUBLIC GAME MODE API =====================

  startNewGame({
    mode = 'ai',
    humanColor = 'w',
    aiLevel = 2,
    aiLevelWhite = 2,
    aiLevelBlack = 2,
    fen = null,
    lanColor = null,
    timeControlSec = 0,
  } = {}) {
    clearTimeout(this.aiTimer);
    this.activeAnim = null;
    this.victoryFinale = null;
    this.pendingRemoteMoves = [];
    this.isAnimating = false;
    this.pendingPromotion = null;
    this.targetFov = BASE_FOV;
    this._clearAllGhostFades();
    if (this.cb.onCombatActive) this.cb.onCombatActive(false);

    this.mode = mode;
    this.humanColor = humanColor;
    this.lanColor = lanColor;
    this.aiLevelWhite = mode === 'aivsai' ? aiLevelWhite : aiLevel;
    this.aiLevelBlack = mode === 'aivsai' ? aiLevelBlack : aiLevel;
    this.aiPaused = false;
    this.capturedByWhite = [];
    this.capturedByBlack = [];
    this.moveHistorySan = [];

    this.timeControlSec = Math.max(0, Number(timeControlSec) || 0);
    this.clockSec = { w: this.timeControlSec, b: this.timeControlSec };
    this.flaggedWinner = null;
    this._clockUiAccum = 0;

    if (fen) this.chess.load(fen);
    else this.chess.reset();

    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this.chamber.setSelectedSquare(null);
    this.chamber.setLegalMoves([]);
    this.chamber.setLastMove(null, null);
    this.chamber.setHintMove(null, null);

    if (this.cb.onClockTick) {
      this.cb.onClockTick({
        w: this.clockSec.w,
        b: this.clockSec.b,
        active: this.chess.turn(),
        enabled: this.timeControlSec > 0,
      });
    }

    this.syncStatuesFromChess();

    if (mode === 'ai') this.viewSide = humanColor;
    else if (mode === 'lan') this.viewSide = lanColor === 'b' ? 'b' : 'w';
    else this.viewSide = 'w';

    this.isPov = false;
    this.goToOverview(this.viewSide, 0.85);
    this._notifyState();
    this._maybeTriggerAiTurn();
  }

  // ===================== SMART OCCLUSION-FREE COMBAT CAMERA DIRECTOR =====================

  tweenCamera(pos, target, duration = 0.78, fov = null) {
    if (fov !== null) this.targetFov = fov;
    this.cameraTween = {
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos: pos.clone(),
      endTarget: target.clone(),
      elapsed: 0,
      duration: Math.max(0.05, duration),
    };
  }

  goToOverview(side = this.viewSide, duration = 0.78) {
    this.viewSide = side;
    this.isPov = false;
    const p = side === 'b' ? CAMERA_PRESETS.black : CAMERA_PRESETS.white;
    this.tweenCamera(p.pos, p.target, duration, BASE_FOV);
    if (this.cb.onCameraMode) this.cb.onCameraMode({ isPov: false, viewSide: this.viewSide });
  }

  flipView() {
    this.viewSide = this.viewSide === 'w' ? 'b' : 'w';
    if (this.isPov) this.setPov(true);
    else this.goToOverview(this.viewSide, 0.75);
  }

  setPov(enabled) {
    this.isPov = Boolean(enabled);
    if (this.isPov) {
      const p = this.viewSide === 'b' ? CAMERA_PRESETS.povBlack : CAMERA_PRESETS.povWhite;
      this.tweenCamera(p.pos, p.target, 0.82, 48);
    } else {
      this.goToOverview(this.viewSide, 0.82);
    }
    if (this.cb.onCameraMode) this.cb.onCameraMode({ isPov: this.isPov, viewSide: this.viewSide });
  }

  setCinematicEnabled(enabled) {
    this.cinematicEnabled = Boolean(enabled);
  }

  setCameraImmediate(posArr, targetArr, fov = BASE_FOV) {
    this.cameraTween = null;
    this.targetFov = fov;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(posArr[0], posArr[1], posArr[2]);
    this.controls.target.set(targetArr[0], targetArr[1], targetArr[2]);
    this.controls.update();
  }

  addCameraShake(strength = 0.32, duration = 0.36) {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  // Evaluates 12 wide spacious 3/4 candidate camera positions around the duelists
  // Penalizes any bystander pieces blocking sightlines so the view is ALWAYS wide, clear & epic!
  _chooseBestCombatCamera(attackerPos, victimPos, attacker, victim, isRangedCannon = false) {
    const mid = attackerPos.clone().lerp(victimPos, 0.52);
    const duelSpan = attackerPos.distanceTo(victimPos);
    const focus = new THREE.Vector3(mid.x, 1.35, mid.z);

    const duelDir = victimPos.clone().sub(attackerPos);
    duelDir.y = 0;
    if (duelDir.lengthSq() < 0.001) duelDir.set(0, 0, 1);
    duelDir.normalize();
    const perp = new THREE.Vector3(-duelDir.z, 0, duelDir.x);

    // Wide cinematic distance so BOTH full-body warriors + shatter debris fit comfortably!
    const baseDist = isRangedCannon ? Math.max(9.2, duelSpan * 0.92 + 4.8) : 8.2;
    const baseHeight = isRangedCannon ? 5.6 : 4.7;

    // 12 candidate angles around the perpendicular 3/4 flanks (avoiding straight behind either back!)
    const angleOffsets = [
      0.0, 0.28, -0.28, 0.52, -0.52,
      Math.PI, Math.PI + 0.28, Math.PI - 0.28, Math.PI + 0.52, Math.PI - 0.52,
      0.82, Math.PI - 0.82,
    ];

    let bestScore = -Infinity;
    let bestPos = null;
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();

    for (let i = 0; i < angleOffsets.length; i++) {
      const ang = angleOffsets[i];
      const radial = perp
        .clone()
        .multiplyScalar(Math.cos(ang))
        .addScaledVector(duelDir, Math.sin(ang))
        .normalize();

      const cand = focus
        .clone()
        .addScaledVector(radial, baseDist)
        .add(new THREE.Vector3(0, baseHeight - focus.y, 0));

      let score = 100;
      // Keep cleanly inside Gothic vault walls
      if (Math.abs(cand.x) > 13.5 || Math.abs(cand.z) > 14.5) score -= 90;
      cand.x = Math.max(-13.2, Math.min(13.2, cand.x));
      cand.z = Math.max(-14.2, Math.min(14.2, cand.z));

      // Prefer slight bias toward current camera side so camera doesn't whip 180 deg disorientingly
      const curSide = this.camera.position.clone().sub(focus).normalize();
      score += curSide.dot(radial) * 18;

      // Prefer clean 3/4 flank framing (both faces visible, neither warrior's back hiding the other!)
      const flankAlign = Math.abs(radial.dot(perp));
      score += flankAlign * 28;

      // CRITICAL: Check obstruction against EVERY bystander piece on the chessboard!
      for (const st of this.statues.values()) {
        if (st === attacker || st === victim) continue;
        const p = st.root.position;
        // Distance from bystander column to line segment (cand -> attacker) and (cand -> victim)
        for (const targetPt of [attackerPos, victimPos, mid]) {
          tmpA.subVectors(targetPt, cand);
          const segLen = tmpA.length();
          if (segLen < 0.1) continue;
          tmpB.subVectors(p, cand);
          const proj = tmpB.dot(tmpA) / (segLen * segLen);
          if (proj > 0.05 && proj < 0.96) {
            const closest = cand.clone().addScaledVector(tmpA, proj);
            const horizDist = Math.hypot(closest.x - p.x, closest.z - p.z);
            const clearY = closest.y - (st.height || 2.3);
            if (horizDist < 1.35 && clearY < 0.45) {
              // Massive penalty for blocking camera sightline!
              score -= 130 * (1.35 - horizDist);
            }
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestPos = cand;
      }
    }

    // Subtle secondary closer angle (still spacious: 6.8u!) for finisher push-in
    const finisherPos = bestPos
      .clone()
      .lerp(focus, isRangedCannon ? 0.08 : 0.16);
    finisherPos.y = Math.max(3.8, bestPos.y - 0.55);

    return { combatCamPos: bestPos, finisherCamPos: finisherPos, combatCamTarget: focus };
  }

  // Smoothly ghosts any bystander piece that still sits between camera & duelists (XCOM / BG3 technique!)
  _updateCombatOcclusionFade(camPos, targetPos, attacker, victim) {
    const seg = targetPos.clone().sub(camPos);
    const segLenSq = seg.lengthSq();
    if (segLenSq < 0.1) return;

    for (const st of this.statues.values()) {
      if (st === attacker || st === victim) {
        st.setGhostFade(false);
        continue;
      }
      const p = st.root.position;
      const toP = p.clone().sub(camPos);
      const t = toP.dot(seg) / segLenSq;
      if (t > 0.04 && t < 0.94) {
        const closest = camPos.clone().addScaledVector(seg, t);
        const horizDist = Math.hypot(closest.x - p.x, closest.z - p.z);
        const underTop = closest.y < (st.height || 2.5) + 0.6;
        st.setGhostFade(horizDist < 1.95 && underTop);
      } else {
        st.setGhostFade(false);
      }
    }
  }

  _clearAllGhostFades() {
    for (const st of this.statues.values()) {
      st.setGhostFade(false);
    }
  }

  // ===================== POINTER & SELECTION =====================

  _bindPointer() {
    let downX = 0;
    let downY = 0;

    this.canvas.addEventListener('pointerdown', (e) => {
      downX = e.clientX;
      downY = e.clientY;
      if (this.victoryFinale) this.victoryFinale.userDragged = true;
      this.sound.unlock();
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode === 'menu' || this.isAnimating) return;
      this.chamber.setHoverSquare(this._pickSquare(e));
    });

    this.canvas.addEventListener('pointerup', (e) => {
      if (e.button !== 0) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return;
      this._handleBoardClick(e);
    });
  }

  _pickSquare(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const pieceHits = this.raycaster.intersectObjects(this.pieceGroup.children, true);
    for (const h of pieceHits) {
      const st = h.object.userData.piece;
      if (st && st.square) return st.square;
    }

    const tileHits = this.raycaster.intersectObjects(this.chamber.tileMeshes, false);
    return tileHits.length > 0 ? tileHits[0].object.userData.square : null;
  }

  canHumanInteract() {
    if (!this.assetsReady || this.isAnimating || this.chess.isGameOver() || this.flaggedWinner || this.pendingPromotion) return false;
    if (this.mode === 'menu' || this.mode === 'aivsai') return false;
    if (this.mode === 'ai') return this.chess.turn() === this.humanColor;
    if (this.mode === 'lan') return this.lanColor === this.chess.turn();
    return true;
  }

  async showAiHint() {
    if (!this.canHumanInteract()) return null;
    const expectedFen = this.chess.fen();
    const best = await chooseBestMoveAsync(expectedFen, 3);
    if (!best || !this.canHumanInteract() || this.chess.fen() !== expectedFen) return null;
    this.chamber.setHintMove(best.from, best.to);
    this.sound.playSelectClick();
    if (this.cb.onToast) {
      this.cb.onToast(`💡 Gợi ý AI: ${best.from.toUpperCase()} → ${best.to.toUpperCase()} (${best.san || best.to})`);
    }
    return best;
  }

  _handleBoardClick(e) {
    if (!this.canHumanInteract()) return;
    const sq = this._pickSquare(e);
    if (!sq) { this._clearSelection(); return; }

    if (this.selectedSquare) {
      const matching = this.legalMovesForSelected.filter((m) => m.to === sq);
      if (matching.length > 0) {
        if (matching.some((m) => m.promotion)) {
          this.pendingPromotion = { from: this.selectedSquare, to: sq, color: this.chess.turn() };
          if (this.cb.onPromotionNeeded) this.cb.onPromotionNeeded(this.pendingPromotion);
          else this.completePromotion('q');
          return;
        }
        this.requestMove(matching[0].from, matching[0].to);
        return;
      }
    }

    const piece = this.chess.get(sq);
    if (piece && piece.color === this.chess.turn()) {
      this.selectedSquare = sq;
      this.legalMovesForSelected = this.chess.moves({ square: sq, verbose: true });
      this.chamber.setSelectedSquare(sq);
      this.chamber.setLegalMoves(this.legalMovesForSelected);
      this.sound.playSelectClick();
    } else {
      this._clearSelection();
    }
  }

  _clearSelection() {
    this.selectedSquare = null;
    this.legalMovesForSelected = [];
    this.chamber.setSelectedSquare(null);
    this.chamber.setLegalMoves([]);
  }

  completePromotion(pieceType = 'q') {
    if (!this.pendingPromotion) return;
    const { from, to } = this.pendingPromotion;
    this.pendingPromotion = null;
    this.requestMove(from, to, pieceType);
  }

  cancelPromotion() {
    this.pendingPromotion = null;
    this._clearSelection();
  }

  // ===================== MOVE EXECUTION & LIVING-WARRIOR CHOREOGRAPHY =====================

  async requestMove(from, to, promotion = undefined) {
    this._clearSelection();
    if (this.mode === 'lan' && this.cb.onLanSendMove) {
      try {
        await this.cb.onLanSendMove(from, to, promotion);
      } catch (err) {
        if (this.cb.onToast) this.cb.onToast(err.message || 'Nước đi bị từ chối!');
      }
      return;
    }
    return this.executeMove({ from, to, promotion });
  }

  enqueueMove(moveSpec) {
    if (this.isAnimating) {
      this.pendingRemoteMoves.push(moveSpec);
      return true;
    }
    return this.executeMove(moveSpec);
  }

  executeMove(moveSpec) {
    if (this.isAnimating || !this.assetsReady) return false;
    let move;
    try { move = this.chess.move(moveSpec); } catch { return false; }
    if (!move) return false;

    this.moveHistorySan.push(move.san);
    if (move.captured) {
      if (move.color === 'w') this.capturedByWhite.push(move.captured);
      else this.capturedByBlack.push(move.captured);
    }

    this.chamber.setHintMove(null, null);
    this.chamber.setLastMove(move.from, move.to);
    this._startMoveAnimation(move);
    return true;
  }

  _startMoveAnimation(move) {
    const attacker = this.statues.get(move.from);
    if (!attacker) {
      this.syncStatuesFromChess();
      this._afterMoveComplete(move);
      return;
    }

    let victimSquare = move.to;
    if (move.flags.includes('e')) {
      const capRank = move.color === 'w' ? parseInt(move.to[1], 10) - 1 : parseInt(move.to[1], 10) + 1;
      victimSquare = move.to[0] + capRank;
    }
    const victim = move.captured ? this.statues.get(victimSquare) : null;

    let castleRook = null;
    let castleRookFrom = null;
    let castleRookTo = null;
    if (move.flags.includes('k')) {
      castleRookFrom = move.color === 'w' ? 'h1' : 'h8';
      castleRookTo = move.color === 'w' ? 'f1' : 'f8';
      castleRook = this.statues.get(castleRookFrom);
    } else if (move.flags.includes('q')) {
      castleRookFrom = move.color === 'w' ? 'a1' : 'a8';
      castleRookTo = move.color === 'w' ? 'd1' : 'd8';
      castleRook = this.statues.get(castleRookFrom);
    }

    const startPos = squareToWorld(move.from);
    const endPos = squareToWorld(move.to);
    const dir = endPos.clone().sub(startPos);
    const dist = dir.length();
    const normDir = dist > 0.001 ? dir.clone().normalize() : new THREE.Vector3(0, 0, 1);
    const moveYaw = Math.atan2(normDir.x, normDir.z);
    const victimFaceYaw = Math.atan2(-normDir.x, -normDir.z);

    const savedCamPos = this.camera.position.clone();
    const savedCamTarget = this.controls.target.clone();
    const isCapture = Boolean(victim);
    const isCannonShot = isCapture && attacker.type === 'b';

    this.isAnimating = true;

    // AWAKEN FROM STONE -> LIVING ARMORED HUMAN!
    attacker.setTargetPetrify(0.0);
    this.effects.spawnUnpetrifyFlakes(startPos, attacker.color, isCapture ? 20 : 12);
    if (castleRook) {
      castleRook.setTargetPetrify(0.0);
      castleRook.playAnim('walk', { loop: true, timeScale: 1.1 });
      this.sound.playWarHorn(0.62);
    }
    if (isCapture && victim) {
      victim.setTargetPetrify(0.0);
      this.effects.spawnUnpetrifyFlakes(endPos, victim.color, 18);
    }

    // Play real Mixamo skeletal animations (King marches with heavy sovereign poise — NEVER runs frantically!)
    if (attacker.type === 'n') {
      attacker.freezeStatuePose();
      attacker.setPoseOverride('guard');
    } else if (attacker.type === 'k') {
      attacker.playAnim('walk', { loop: true, timeScale: 0.68 });
    } else if (attacker.type === 'q' || attacker.type === 'r' || isCannonShot) {
      attacker.playAnim('powerup', { loop: false, timeScale: 1.0 });
    } else {
      attacker.playAnim(isCapture ? 'run' : 'walk', { loop: true, timeScale: isCapture ? 1.25 : 1.05 });
    }

    // Engage distance right before melee strike (wider runway for Rook Siege Ram, Queen Blade Storm, Bishop Cannon!)
    const standoffGap = isCannonShot ? 4.2 : attacker.type === 'q' ? 2.95 : attacker.type === 'r' ? 2.35 : 1.62;
    const engageDist = Math.min(dist, Math.max(0.01, dist - standoffGap));
    const engagePos = startPos.clone().addScaledVector(normDir, engageDist);

    // SMART OCCLUSION-FREE WIDE COMBAT CAMERA (12 candidates + bystander occlusion fade!)
    let combatCam = null;
    if (isCapture && this.cinematicEnabled) {
      combatCam = this._chooseBestCombatCamera(
        isCannonShot ? startPos : engagePos,
        endPos,
        attacker,
        victim,
        isCannonShot
      );
      this.tweenCamera(combatCam.combatCamPos, combatCam.combatCamTarget, 0.52, COMBAT_FOV);
      if (this.cb.onCombatActive) this.cb.onCombatActive(true);
    }

    const baseSlideDur = isCannonShot ? 0.58 : Math.max(0.48, Math.min(1.05, 0.36 + dist * 0.08));
    const slideDur = attacker.type === 'k' ? baseSlideDur * 1.42 : baseSlideDur;
    if (isCapture) {
      this.sound.playCombatStinger(slideDur + 1.2);
    } else {
      this.sound.playUnpetrify();
      this.sound.playStoneSlide(slideDur);
    }

    this.activeAnim = {
      move,
      attacker,
      victim,
      victimSquare,
      victimStartPos: victim ? victim.root.position.clone() : null,
      victimStartYaw: victim ? victim.root.rotation.y : 0,
      victimFaceYaw,
      castleRook,
      castleRookFrom,
      castleRookTo,
      startPos,
      endPos,
      engagePos,
      dir: normDir,
      startYaw: attacker.root.rotation.y,
      moveYaw,
      isCapture,
      isCannonShot,
      phase: isCannonShot ? 'cannonAim' : 'slide',
      t: 0,
      slideDur,
      standoffDur: attacker.type === 'k' ? 0.36 : 0.30,
      clashDur: attacker.type === 'k' ? 0.42 : 0.36,
      windupDur: attacker.type === 'r' ? 0.56 : attacker.type === 'n' ? 0.52 : attacker.type === 'q' ? 0.50 : attacker.type === 'k' ? 0.58 : 0.46,
      strikeDur: attacker.type === 'q' ? 0.86 : attacker.type === 'r' ? 0.36 : attacker.type === 'k' ? 0.22 : 0.30,
      cannonAimDur: 0.68,
      cannonFired: false,
      cannonHit: false,
      fuseAccum: 0,
      stepAccum: 0,
      flurryCount: 0,
      queenBound: false,
      queenBlinked: false,
      skyStruck: false,
      parried: false,
      whooshed: false,
      shattered: false,
      trailAccum: 0,
      settleDur: isCapture ? 0.84 : 0.42,
      savedCamPos,
      savedCamTarget,
      combatCam,
      usedCinematic: isCapture && this.cinematicEnabled,
    };
  }

  _updateActiveAnimation(dt) {
    const a = this.activeAnim;
    if (!a) return;

    const { attacker, victim } = a;
    const j = attacker.joints;

    const lerpAngle = (from, to, t) => {
      let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return from + diff * t;
    };

    if (a.usedCinematic && a.combatCam) {
      this._updateCombatOcclusionFade(this.camera.position, a.combatCam.combatCamTarget, attacker, victim);
    }

    // ==================== 1. BISHOP: ARTILLERY CANNON BARRAGE ====================
    if (a.phase === 'cannonAim') {
      a.t += dt / a.cannonAimDur;
      const p = Math.min(1, a.t);
      attacker.root.rotation.y = lerpAngle(a.startYaw, a.moveYaw, easeOutQuad(Math.min(1, p * 2.0)));
      if (victim) {
        victim.root.rotation.y = lerpAngle(a.victimStartYaw, a.victimFaceYaw, easeOutQuad(Math.min(1, p * 1.5)));
        victim.setPoseOverride('guard');
      }
      // Visible sizzling sparks lighting the cannon fuse at breech before blast!
      a.fuseAccum += dt;
      if (p > 0.32 && a.fuseAccum > 0.05) {
        a.fuseAccum = 0;
        const breech = attacker.root.position.clone().addScaledVector(a.dir, -0.25);
        breech.y = 0.85;
        this.effects.spawnSparks(breech, 5, 0.7);
      }

      if (p >= 1 && !a.cannonFired) {
        a.cannonFired = true;
        this.sound.playCannonBlast();
        this.addCameraShake(0.48, 0.40);

        const muzzle = attacker.root.position.clone().addScaledVector(a.dir, 1.05);
        muzzle.y = 0.72;
        const hitTarget = a.endPos.clone();
        hitTarget.y = 1.25;

        // Cannon carriage violent recoil kickback!
        if (j.cannon) j.cannon.position.z = -0.28;

        this.effects.spawnCannonProjectile(muzzle, hitTarget, a.dir, () => {
          if (!a.shattered && victim) {
            a.shattered = true;
            const vPos = victim.root.position.clone();
            const vColor = victim.color;
            const vHeight = victim.height || 2.3;
            this.pieceGroup.remove(victim.root);
            if (victim.dispose) victim.dispose();
            this.statues.delete(a.victimSquare);

            this.hitStopTimer = 0.14;
            this.addCameraShake(0.72, 0.55);
            this.effects.shatterStatue(vPos, vColor, a.dir, vHeight);
            this.sound.playShatterBurst(1.3);
            a.cannonHit = true;
          }
        });
        a.phase = 'cannonWait';
        a.t = 0;
      }
    } else if (a.phase === 'cannonWait') {
      a.t += dt;
      if (j.cannon) j.cannon.position.z = THREE.MathUtils.lerp(j.cannon.position.z, 0.08, dt * 5);
      // Failsafe: NEVER hangs even if tab throttled!
      if (!a.cannonHit && a.t > 1.35) {
        if (!a.shattered && victim) {
          a.shattered = true;
          const vPos = victim.root.position.clone();
          const vColor = victim.color;
          const vHeight = victim.height || 2.3;
          this.pieceGroup.remove(victim.root);
          if (victim.dispose) victim.dispose();
          this.statues.delete(a.victimSquare);
          this.effects.shatterStatue(vPos, vColor, a.dir, vHeight);
          this.sound.playShatterBurst(1.2);
        }
        a.cannonHit = true;
      }
      if (a.cannonHit && a.t > 0.55) {
        a.t = 0;
        attacker.playAnim('walk', { loop: true, timeScale: 1.15 });
        this.sound.playStoneSlide(0.65);
        a.phase = 'settle';
      }
    } else if (a.phase === 'slide') {
      a.t += dt / a.slideDur;
      const p = Math.min(1, a.t);
      const e = easeInOutCubic(p);

      const targetPos = a.isCapture ? a.engagePos : a.endPos;
      attacker.root.position.lerpVectors(a.startPos, targetPos, e);
      if (attacker.type === 'n') {
        // KNIGHT: Straighten horse forward (0 deg — NO sideways tipping!) & vault high cleanly over pieces!
        attacker.root.position.y = Math.sin(p * Math.PI) * 2.15;
        if (j.horse) {
          j.horse.rotation.y = THREE.MathUtils.lerp(j.horse.rotation.y, 0.0, Math.min(1, dt * 10));
          j.horse.rotation.x = -Math.cos(p * Math.PI) * 0.16;
        }
      } else if (attacker.type === 'r') {
        // ROOK: 4 Giant Iron Siege Wheels roll smoothly across the stone board!
        attacker.root.position.y = Math.abs(Math.sin(p * Math.PI * 8)) * 0.035;
        if (j.siegeWheels) {
          for (const w of j.siegeWheels) w.rotation.x += dt * 11.5;
        }
      } else if (attacker.type === 'q') {
        // QUEEN: Mystical Levitation Glide above the tiles (never trudging on foot!)
        attacker.root.position.y = 0.26 + Math.sin(p * Math.PI) * 0.38;
        if (Math.random() < 0.35) {
          this.effects.spawnSparks(attacker.root.position.clone().add(new THREE.Vector3(0, 0.25, 0)), 2, 0.6);
        }
      } else if (attacker.type === 'k') {
        // KING: Heavy, measured, earth-shaking Sovereign stride (subtle footsteps shake stone tiles!)
        attacker.root.position.y = Math.abs(Math.sin(p * Math.PI * 3)) * 0.04;
        a.stepAccum += dt;
        if (a.stepAccum >= 0.34) {
          a.stepAccum = 0;
          this.sound.playStoneThud(0.82);
          this.addCameraShake(0.09, 0.12);
          this.effects.spawnDustCloud(attacker.root.position, 5, attacker.color === 'w' ? 0xd8cbb4 : 0x6f7785, 0.55);
        }
      } else {
        attacker.root.position.y = Math.sin(p * Math.PI) * 0.05;
      }
      attacker.root.rotation.y = lerpAngle(a.startYaw, a.moveYaw, Math.min(1, p * 2.4));

      if (a.isCapture && victim) {
        victim.root.rotation.y = lerpAngle(a.victimStartYaw, a.victimFaceYaw, easeOutQuad(Math.min(1, p * 1.4)));
        if (p > 0.35) victim.setPoseOverride('guard');
      }

      if (a.castleRook) {
        const rf = squareToWorld(a.castleRookFrom);
        const rt = squareToWorld(a.castleRookTo);
        a.castleRook.root.position.lerpVectors(rf, rt, e);
        if (a.castleRook.joints?.siegeWheels) {
          for (const w of a.castleRook.joints.siegeWheels) w.rotation.x += dt * 11.0;
        }
      }

      a.trailAccum += dt;
      if (a.trailAccum > 0.055 && attacker.root.position.y < 0.25) {
        a.trailAccum = 0;
        this.effects.spawnSlideTrail(attacker.root.position, attacker.color === 'w' ? 0xd4cab8 : 0x767f8c);
      }

      if (p >= 1) {
        if (attacker.type !== 'q' || !a.isCapture) attacker.root.position.y = 0;
        if (j.horse) j.horse.rotation.x = 0;
        a.t = 0;
        if (a.isCapture) {
          this.sound.playStoneThud(attacker.type === 'r' ? 1.25 : attacker.type === 'n' ? 1.0 : 0.75);
          this.addCameraShake(attacker.type === 'r' ? 0.26 : attacker.type === 'n' ? 0.22 : 0.10, 0.18);
          if (attacker.type === 'n') {
            this.effects.spawnDustCloud(attacker.root.position, 10, 0xd4cab8, 0.9);
          }
          attacker.setPoseOverride('guard');
          a.phase = 'standoff';
        } else {
          this.sound.playStoneThud(attacker.type === 'n' ? 0.9 : 0.55);
          this.effects.spawnDustCloud(a.endPos, attacker.type === 'n' ? 12 : 6, attacker.color === 'w' ? 0xd4cab8 : 0x7c8490, attacker.type === 'n' ? 0.95 : 0.55);
          attacker.setTargetPetrify(1.0);
          if (a.castleRook) a.castleRook.setTargetPetrify(1.0);
          a.phase = 'settle';
        }
      }
    } else if (a.phase === 'standoff') {
      a.t += dt / a.standoffDur;
      const p = Math.min(1, a.t);
      if (victim) {
        victim.root.rotation.y = a.victimFaceYaw;
        victim.setPoseOverride('guard');
      }
      if (attacker.type === 'q') {
        attacker.root.position.y = THREE.MathUtils.lerp(0.26, 0.95, easeOutQuad(p));
      }
      attacker.setPoseOverride('windup');
      if (p >= 1) {
        a.t = 0;
        a.phase = 'clash';
      }
    } else if (a.phase === 'clash') {
      // OPENING CLASH — Unique Dramatic Opener per Piece!
      a.t += dt / a.clashDur;
      const p = Math.min(1, a.t);

      if (attacker.type === 'q') {
        // QUEEN: Telekinesis Bind & Levitate Enemy helplessly into mid-air!
        attacker.root.position.y = 0.95 + easeOutQuad(p) * 0.45;
        if (!a.queenBound && victim) {
          a.queenBound = true;
          const qCol = attacker.color === 'w' ? 0xffe49c : 0xff5430;
          this.effects.spawnArcaneCircle(a.endPos, qCol, 2.55, 1.85);
          this.sound.playQueenDraw();
          this.addCameraShake(0.22, 0.24);
          victim.playAnim('impact', { loop: false, timeScale: 0.85 });
          victim.setPoseOverride('stagger');
          if (a.usedCinematic && a.combatCam?.finisherCamPos) {
            this.tweenCamera(a.combatCam.finisherCamPos, a.combatCam.combatCamTarget, 0.55, COMBAT_FOV);
          }
        }
        if (victim) {
          victim.root.position.y = easeOutQuad(p) * 1.15;
          if (Math.random() < 0.4) {
            this.effects.spawnSparks(victim.root.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 3, 0.9);
          }
        }
      } else if (attacker.type === 'k') {
        // KING: Authoritative Sovereign Command — stands immovable & unleashes regal shockwave + cathedral bell forcing enemy back!
        attacker.setPoseOverride('guard');
        if (!a.parried && p >= 0.30 && victim) {
          a.parried = true;
          const kCol = attacker.color === 'w' ? 0xffe296 : 0xff5a22;
          this.sound.playCheckBell();
          this.effects.spawnShockwave(attacker.root.position, kCol, 3.6);
          this.effects.triggerImpactFlash(attacker.root.position.clone().add(new THREE.Vector3(0, 1.8, 0)), kCol, 150);
          this.addCameraShake(0.28, 0.25);
          victim.playAnim('impact', { loop: false, timeScale: 0.95 });
          victim.setPoseOverride('stagger');
          if (a.usedCinematic && a.combatCam?.finisherCamPos) {
            this.tweenCamera(a.combatCam.finisherCamPos, a.combatCam.combatCamTarget, 0.48, COMBAT_FOV);
          }
        }
        if (a.parried && victim) {
          const stag = Math.min(1, (p - 0.30) / 0.70);
          victim.root.position.copy(a.victimStartPos).addScaledVector(a.dir, stag * 0.34);
        }
      } else if (attacker.type === 'r') {
        // ROOK: Siege Fortress revs up furnace & unleashes rattling war-horn shockwave!
        if (!a.parried && p >= 0.35 && victim) {
          a.parried = true;
          this.sound.playWarHorn(0.75);
          this.effects.spawnShockwave(attacker.root.position, 0xffa64a, 2.8);
          this.effects.spawnSparks(attacker.root.position.clone().addScaledVector(a.dir, 0.95).add(new THREE.Vector3(0, 0.65, 0)), 22, 1.3);
          this.addCameraShake(0.28, 0.26);
          victim.playAnim('impact', { loop: false, timeScale: 1.1 });
          victim.setPoseOverride('stagger');
          if (a.usedCinematic && a.combatCam?.finisherCamPos) {
            this.tweenCamera(a.combatCam.finisherCamPos, a.combatCam.combatCamTarget, 0.52, COMBAT_FOV);
          }
        }
      } else {
        const lunge = Math.sin(p * Math.PI);
        attacker.root.position.lerpVectors(a.engagePos, a.endPos, lunge * 0.30);
        attacker.setPoseOverride(p < 0.45 ? 'windup' : 'strike');
        if (j.horse) j.horse.rotation.y = 0;

        if (p >= 0.44 && !a.parried && victim) {
          a.parried = true;
          const clashPt = a.engagePos.clone().lerp(a.endPos, 0.55);
          clashPt.y = 1.45;
          this.sound.playParryClash();
          this.effects.spawnParryBurst(clashPt);
          this.addCameraShake(0.30, 0.24);
          this.hitStopTimer = 0.075;

          if (attacker.type === 'p') {
            this.effects.spawnShockwave(a.endPos, 0x9fd2ff, 2.2);
          }

          victim.playAnim('impact', { loop: false, timeScale: 1.15 });
          victim.setPoseOverride('stagger');

          if (attacker.type === 'n') this.sound.playHorseNeigh();
          else if (attacker.type === 'k') this.sound.playCheckBell();

          if (a.usedCinematic && a.combatCam?.finisherCamPos) {
            this.tweenCamera(a.combatCam.finisherCamPos, a.combatCam.combatCamTarget, 0.52, COMBAT_FOV);
          }
        }

        if (a.parried && victim) {
          const stag = Math.min(1, (p - 0.44) / 0.56);
          victim.root.position.copy(a.victimStartPos).addScaledVector(a.dir, stag * 0.28);
        }
      }

      if (p >= 1) {
        a.t = 0;
        if (attacker.type === 'p') {
          attacker.playAnim('jump', { loop: false, timeScale: 1.25 });
        } else if (attacker.type !== 'n') {
          attacker.playAnim('powerup', { loop: false, timeScale: 1.15 });
        }
        a.phase = 'windup';
      }
    } else if (a.phase === 'windup') {
      // PIECE-UNIQUE SIGNATURE FINISHER WINDUP!
      a.t += dt / a.windupDur;
      const p = Math.min(1, a.t);
      const e = easeOutQuad(p);
      attacker.setPoseOverride('windup');

      if (attacker.type === 'p') {
        // PAWN: Leaping Execution Jump!
        attacker.root.position.y = Math.sin(p * Math.PI * 0.5) * 1.15;
      } else if (attacker.type === 'r') {
        // ROOK: Armored Siege Fortress pulls back coiling Battering Ram while furnace sprays hot sparks!
        attacker.root.position.copy(a.engagePos).addScaledVector(a.dir, -e * 0.65);
        if (j.siegeWheels) {
          for (const w of j.siegeWheels) w.rotation.x -= dt * 8.0;
        }
        if (j.ramGroup) j.ramGroup.position.z = 0.28 - e * 0.24;
        if (Math.random() < 0.55) {
          const ramTip = attacker.root.position.clone().addScaledVector(a.dir, 0.9).add(new THREE.Vector3(0, 0.58, 0));
          this.effects.spawnSparks(ramTip, 4, 1.0);
        }
      } else if (attacker.type === 'n') {
        // KNIGHT: Dead-straight rearing Thunder Hoof Windup (keeps horse plinth cleanly grounded!)
        attacker.root.position.copy(a.engagePos).addScaledVector(a.dir, -e * 0.55);
        attacker.root.position.y = e * 0.78;
        if (j.horse) {
          j.horse.rotation.y = 0;
          j.horse.rotation.x = -e * 0.24;
        }
      } else if (attacker.type === 'q') {
        // QUEEN: Hovers majestically high while holding suspended enemy in telekinesis & charging her 4 Floating Blades!
        attacker.root.position.y = 1.40 + Math.sin(p * Math.PI) * 0.16;
        if (victim) {
          victim.root.position.y = 1.15 + Math.sin(p * Math.PI * 4) * 0.06;
          victim.root.rotation.y = a.victimFaceYaw + Math.sin(p * Math.PI * 6) * 0.12;
        }
        if (Math.random() < 0.55) {
          this.effects.spawnSparks(attacker.root.position.clone().add(new THREE.Vector3(0, 2.0, 0)), 4, 1.0);
        }
      } else if (attacker.type === 'k') {
        // KING: Summons Sovereign Sky-Strike Pillar onto his raised Greatsword!
        if (p >= 0.55 && !a.skyStruck) {
          a.skyStruck = true;
          this.effects.spawnSkyStrike(attacker.root.position, attacker.color === 'w' ? 0xffe296 : 0xff6424);
          this.addCameraShake(0.28, 0.25);
        }
      }

      if (p >= 1) {
        a.t = 0;
        a.phase = 'strike';
      }
    } else if (a.phase === 'strike') {
      // PIECE-UNIQUE SIGNATURE FINISHING BLOW!
      a.t += dt / a.strikeDur;
      const p = Math.min(1, a.t);
      const e = easeInExpo(p);
      attacker.setPoseOverride('strike');

      if (!a.whooshed) {
        a.whooshed = true;
        this.sound.playHeavyWhoosh(attacker.type === 'k' || attacker.type === 'r' ? 0.78 : 1.08);
        const swingPt = a.endPos.clone().add(new THREE.Vector3(0, 1.35, 0));
        if (attacker.type === 'p') {
          this.effects.spawnSlashArc(swingPt, a.moveYaw, 1.18, attacker.color === 'w' ? 0xdceeff : 0xff9248);
        } else if (attacker.type === 'n') {
          this.effects.spawnSlashArc(swingPt, a.moveYaw, 1.25, attacker.color === 'w' ? 0xffe4a0 : 0xff7030);
        } else if (attacker.type === 'k') {
          this.effects.spawnSlashArc(swingPt, a.moveYaw, 1.48, attacker.color === 'w' ? 0xfff0b0 : 0xff5a22);
        }
      }

      if (attacker.type === 'p') {
        // PAWN: Downward leaping sword cleave!
        attacker.root.position.lerpVectors(a.engagePos, a.endPos, e * 0.62);
        attacker.root.position.y = (1 - e) * 1.15;
      } else if (attacker.type === 'r') {
        // ROOK: ARMORED SIEGE RAM CHARGE — entire fortress rams forward at full speed & punches flaming Battering Ram straight through enemy!
        const ramStart = a.engagePos.clone().addScaledVector(a.dir, -0.65);
        attacker.root.position.lerpVectors(ramStart, a.endPos, e * 0.88);
        if (j.siegeWheels) {
          for (const w of j.siegeWheels) w.rotation.x += dt * 28.0;
        }
        if (j.ramGroup) {
          j.ramGroup.position.z = 0.04 + e * 0.84;
        }
        if (Math.random() < 0.7) {
          this.effects.spawnSlideTrail(attacker.root.position, 0xffa64a);
        }
      } else if (attacker.type === 'n') {
        // KNIGHT: THUNDER HOOF STOMP — horse leaps forward & slams BOTH front hooves + mace straight down onto enemy!
        const leapStart = a.engagePos.clone().addScaledVector(a.dir, -0.55);
        attacker.root.position.lerpVectors(leapStart, a.endPos, e * 0.82);
        attacker.root.position.y = (1 - e) * 0.78;
        if (j.horse) {
          j.horse.rotation.y = 0;
          j.horse.rotation.x = -0.24 + e * 0.34;
        }
      } else if (attacker.type === 'q') {
        // QUEEN: 4-BLADE TELEKINESIS STORM — launches her 4 Floating Swords one-by-one into the mid-air suspended enemy!
        const qCol = attacker.color === 'w' ? 0xffe69c : 0xff4828;
        const hitCenter = a.endPos.clone().add(new THREE.Vector3(0, 2.05, 0));
        const fireTimes = [0.08, 0.25, 0.42, 0.59];
        const slashTilts = [0.55, -0.55, 1.35, 0.0];
        for (let bIdx = 0; bIdx < 4; bIdx++) {
          if (p >= fireTimes[bIdx] && a.flurryCount <= bIdx) {
            a.flurryCount = bIdx + 1;
            const fb = j.floatingBlades?.[bIdx];
            const launchOrigin = new THREE.Vector3();
            if (fb) {
              fb.getWorldPosition(launchOrigin);
              fb.visible = false;
            } else {
              launchOrigin.copy(attacker.root.position).add(new THREE.Vector3(0, 2.5, 0));
            }
            this.sound.playHeavyWhoosh(1.22 + bIdx * 0.06);
            this.effects.spawnFlyingBlade(launchOrigin, hitCenter, qCol, () => {
              this.effects.spawnSlashArc(hitCenter, a.moveYaw, slashTilts[bIdx], qCol);
              this.sound.playParryClash();
              this.addCameraShake(0.24, 0.16);
            });
          }
        }
      } else if (attacker.type === 'k') {
        // KING: Sovereign Thunder Cleave slams Sky-Strike pillar straight onto victim!
        attacker.root.position.lerpVectors(a.engagePos, a.endPos, e * 0.58);
      }

      const shatterThreshold = attacker.type === 'q' ? 0.84 : 0.62;
      if (p >= shatterThreshold && !a.shattered && victim) {
        a.shattered = true;
        const vPos = victim.root.position.clone();
        const vColor = victim.color;
        const vHeight = victim.height || 2.3;
        this.pieceGroup.remove(victim.root);
        if (victim.dispose) victim.dispose();
        this.statues.delete(a.victimSquare);

        this.hitStopTimer = 0.15;
        this.addCameraShake(0.68, 0.54);

        if (attacker.type === 'r' || attacker.type === 'n') {
          this.effects.spawnMeteorSlam(vPos, attacker.color === 'w' ? 0xffe296 : 0xff7824);
        } else if (attacker.type === 'k') {
          this.effects.spawnSkyStrike(vPos, attacker.color === 'w' ? 0xffe296 : 0xff5418);
          this.effects.spawnLightningBolt(vPos, attacker.color === 'w' ? 0xd8f0ff : 0xff8030);
        } else if (attacker.type === 'q') {
          this.effects.spawnShockwave(a.endPos, attacker.color === 'w' ? 0xffe69c : 0xff4828, 4.0);
        }
        this.effects.shatterStatue(vPos, vColor, a.dir, vHeight);
        this.sound.playShatterBurst(attacker.type === 'r' ? 1.38 : 1.25);
      }

      if (p >= 1) {
        if (attacker.type !== 'q') attacker.root.position.y = 0;
        a.t = 0;
        attacker.setPoseOverride(null);
        if (attacker.type === 'n') {
          attacker.freezeStatuePose();
        } else if (attacker.type !== 'q' && attacker.type !== 'r') {
          attacker.playAnim('walk', { loop: true, timeScale: 1.0 });
        }
        a.phase = 'settle';
      }
    } else if (a.phase === 'settle') {
      a.t += dt / a.settleDur;
      const p = Math.min(1, a.t);
      const e = easeInOutCubic(p);

      // QUEEN: Instant Arcane Blink from mid-air hover straight onto the conquered square!
      if (attacker.type === 'q' && a.isCapture && !a.queenBlinked) {
        a.queenBlinked = true;
        const qCol = attacker.color === 'w' ? 0xffe69c : 0xff5430;
        this.effects.spawnArcaneBlink(attacker.root.position, qCol);
        attacker.root.position.set(a.endPos.x, 0.55, a.endPos.z);
        this.effects.spawnArcaneBlink(a.endPos, qCol);
        this.sound.playQueenDraw();
        attacker.setBladesVisible(true);
      }

      attacker.root.position.x = THREE.MathUtils.lerp(attacker.root.position.x, a.endPos.x, Math.min(1, dt * 6.5 + p * 0.25));
      attacker.root.position.z = THREE.MathUtils.lerp(attacker.root.position.z, a.endPos.z, Math.min(1, dt * 6.5 + p * 0.25));
      attacker.root.position.y = THREE.MathUtils.lerp(attacker.root.position.y, 0, Math.min(1, dt * 7.5 + p * 0.3));
      attacker.root.rotation.y = lerpAngle(attacker.root.rotation.y, attacker.baseYaw, e);
      if (j.horse) {
        j.horse.rotation.x *= 1 - e;
        j.horse.rotation.y = THREE.MathUtils.lerp(j.horse.rotation.y, 0.34, e);
      }
      if (j.ramGroup) {
        j.ramGroup.position.z = THREE.MathUtils.lerp(j.ramGroup.position.z, 0.28, e);
      }

      // Halfway through settle, begin RE-PETRIFYING living warrior back into a silent stone statue!
      if (p > 0.35) {
        attacker.setTargetPetrify(1.0);
      }

      if (p >= 1) {
        attacker.root.position.copy(a.endPos);
        attacker.root.rotation.y = attacker.baseYaw;
        attacker.resetPose();
        attacker.setPetrifyImmediate(1.0);

        this.statues.delete(a.move.from);
        attacker.square = a.move.to;
        this.statues.set(a.move.to, attacker);

        if (a.castleRook) {
          a.castleRook.root.position.copy(squareToWorld(a.castleRookTo));
          a.castleRook.resetPose();
          a.castleRook.setPetrifyImmediate(1.0);
          this.statues.delete(a.castleRookFrom);
          a.castleRook.square = a.castleRookTo;
          this.statues.set(a.castleRookTo, a.castleRook);
        }

        if (a.move.promotion) {
          this.pieceGroup.remove(attacker.root);
          if (attacker.dispose) attacker.dispose();
          const promoted = createPetrifiedWarrior(this.warriorPack, a.move.promotion, a.move.color);
          promoted.root.position.copy(a.endPos);
          promoted.square = a.move.to;
          this.pieceGroup.add(promoted.root);
          this.statues.set(a.move.to, promoted);
          const promoColor = a.move.color === 'w' ? 0xffe69c : 0xff8036;
          this.effects.spawnSkyStrike(a.endPos, promoColor);
          this.effects.spawnLightningBolt(a.endPos, promoColor);
          this.effects.spawnDustCloud(a.endPos, 24, 0xe8d5a8, 1.4);
          this.effects.spawnSparks(a.endPos.clone().add(new THREE.Vector3(0, 1.5, 0)), 34, 1.4);
          this.addCameraShake(0.38, 0.34);
          this.sound.playWarHorn(0.9);
          this.sound.playCheckBell();
        }

        const usedCinematic = a.usedCinematic;
        const savedPos = a.savedCamPos;
        const savedTarget = a.savedCamTarget;
        const finishedMove = a.move;

        this.activeAnim = null;
        this.isAnimating = false;
        this._clearAllGhostFades();

        if (usedCinematic) {
          if (this.cb.onCombatActive) this.cb.onCombatActive(false);
          if (!this.chess.isCheckmate()) {
            this.tweenCamera(savedPos, savedTarget, 0.85, BASE_FOV);
          }
        }

        this._afterMoveComplete(finishedMove);
      }
    }
  }

  _updateCheckHighlight() {
    if (!this.chess.isCheck()) {
      this.chamber.setCheckSquare(null);
      return;
    }
    const turn = this.chess.turn();
    for (const [sq, st] of this.statues.entries()) {
      if (st.type === 'k' && st.color === turn) {
        this.chamber.setCheckSquare(sq);
        return;
      }
    }
  }

  _triggerCheckmateSurrender() {
    if (this.checkmateTriggered) return;
    this.checkmateTriggered = true;

    const loserColor = this.chess.turn();
    const winnerColor = loserColor === 'w' ? 'b' : 'w';
    let losingKing = null;
    let winningKing = null;
    let winningQueen = null;

    for (const st of this.statues.values()) {
      if (st.type === 'k' && st.color === loserColor) losingKing = st;
      if (st.type === 'k' && st.color === winnerColor) winningKing = st;
      if (st.type === 'q' && st.color === winnerColor) winningQueen = st;
    }
    if (!losingKing) return;

    // 1. Activate 2.35:1 Cinema Letterbox & sweep camera cleanly in front of the checkmated King!
    if (this.cb.onCombatActive) this.cb.onCombatActive(true);
    losingKing.setTargetPetrify(0.0);
    this.effects.spawnUnpetrifyFlakes(losingKing.root.position, losingKing.color, 22);

    const kPos = losingKing.root.position.clone();
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(losingKing.root.quaternion).normalize();

    if (this.cinematicEnabled) {
      const camPos = kPos
        .clone()
        .addScaledVector(fwd, 5.8)
        .add(new THREE.Vector3(2.4, 3.4, 0));
      camPos.x = Math.max(-13, Math.min(13, camPos.x));
      camPos.z = Math.max(-13, Math.min(13, camPos.z));
      this.tweenCamera(camPos, new THREE.Vector3(kPos.x, 1.15, kPos.z + fwd.z * 0.4), 0.72, 48);
    }

    this.sound.playKingSurrender();

    // 3-ACT HOLLYWOOD CHECKMATE FINALE:
    // Act 1 (0.35s): Jagged branching 3D Lightning strikes + King drops his gilded Estoc greatsword clanging to the floor!
    // Act 2 (0.65s): King drops smoothly to ONE KNEE in solemn defeat (head bowed, arms limp)!
    // Act 3 (1.75s): Camera pulls wide -> ENTIRE WINNING ARMY un-petrifies, leaps & cheers + Bishops fire celebratory cannon salutes + golden fireworks!
    const victoryColorHex = winnerColor === 'w' ? 0xffe494 : 0xff7b36;
    this.victoryFinale = {
      losingKing,
      winnerColor,
      victoryColorHex,
      center: kPos.clone(),
      winningKing,
      winningQueen,
      elapsed: 0,
      lightningStruck: false,
      swordDropped: false,
      kneelStarted: false,
      celebrationStarted: false,
      bannerShown: false,
      fireworkTimer: 0,
      orbitAngle: Math.atan2(this.camera.position.x - kPos.x, this.camera.position.z - kPos.z),
      userDragged: false,
    };
  }

  _updateVictoryFinale(dt) {
    const vf = this.victoryFinale;
    if (!vf) return;
    vf.elapsed += dt;

    // ACT 1 (0.35s): REAL JAGGED BRANCHING LIGHTNING BOLT + SWORD DROP!
    if (!vf.lightningStruck && vf.elapsed >= 0.35) {
      vf.lightningStruck = true;
      this.effects.spawnLightningBolt(vf.center, vf.winnerColor === 'w' ? 0xcce8ff : 0xff8a3c);
      this.addCameraShake(0.62, 0.50);
    }
    if (!vf.swordDropped && vf.elapsed >= 0.45) {
      vf.swordDropped = true;
      this.effects.dropKingSword(vf.losingKing, () => {
        this.addCameraShake(0.14, 0.14);
      });
    }

    // ACT 2 (0.65s): DEFEATED KING DROPS TO ONE KNEE IN DEFEAT!
    if (!vf.kneelStarted && vf.elapsed >= 0.65) {
      vf.kneelStarted = true;
      vf.losingKing.freezeStatuePose();
      vf.losingKing.setPoseOverride('kneel');
    }

    // ACT 3 (1.75s): ENTIRE WINNING ARMY AWAKENS & REO HÒ CHIẾN THẮNG!
    if (!vf.celebrationStarted && vf.elapsed >= 1.75) {
      vf.celebrationStarted = true;
      this.sound.playVictoryCheer();
      let idx = 0;
      for (const st of this.statues.values()) {
        if (st.color === vf.winnerColor) {
          st.setTargetPetrify(0.0);
          st.playAnim(idx % 2 === 0 ? 'jump' : 'powerup', { loop: true, timeScale: 1.0 + (idx % 3) * 0.14 });
          if (idx < 8) this.effects.spawnUnpetrifyFlakes(st.root.position, st.color, 8);
          // Winning Bishops fire celebratory muzzle flashes into the air!
          if (st.type === 'b') {
            const mp = st.root.position.clone().add(new THREE.Vector3(0, 1.2, 0));
            this.effects.spawnSparks(mp, 24, 1.6);
            this.effects.spawnDustCloud(mp, 10, 0xd8d4cc, 1.15);
          }
          idx++;
        }
      }
      // Pull camera wider to frame BOTH kneeling defeated King & cheering victorious army!
      if (this.cinematicEnabled && !vf.userDragged) {
        const winSideZ = vf.winnerColor === 'w' ? 4.5 : -4.5;
        const widePos = new THREE.Vector3(
          vf.center.x > 0 ? -9.5 : 9.5,
          6.8,
          vf.center.z * 0.4 + (vf.winnerColor === 'w' ? -8.5 : 8.5)
        );
        this.tweenCamera(widePos, new THREE.Vector3(0, 1.45, winSideZ * 0.35), 1.35, 52);
        vf.orbitAngle = Math.atan2(widePos.x, widePos.z);
      }
      for (const [bx, bz] of [[-9.5, -9.5], [9.5, -9.5], [-9.5, 9.5], [9.5, 9.5]]) {
        this.effects.spawnVictoryFirework(new THREE.Vector3(bx, 4.5, bz), vf.victoryColorHex);
      }
    }

    // Show Victory Banner cleanly AFTER player has watched the sword drop & kneeling!
    if (!vf.bannerShown && vf.elapsed >= 2.4) {
      vf.bannerShown = true;
      if (this.cb.onShowEndgameBanner) this.cb.onShowEndgameBanner(this.getGameState());
    }

    // Ongoing celebratory golden magic fireworks over battlefield
    if (vf.celebrationStarted && vf.elapsed < 16.0) {
      vf.fireworkTimer += dt;
      if (vf.fireworkTimer >= 0.90) {
        vf.fireworkTimer = 0;
        const rx = (Math.random() - 0.5) * 14;
        const rz = (Math.random() - 0.5) * 14;
        const ry = 3.2 + Math.random() * 3.8;
        this.effects.spawnVictoryFirework(new THREE.Vector3(rx, ry, rz), vf.victoryColorHex);
      }
    }

    // Slow majestic 360° Victory Orbit after wide pull-back finishes
    if (this.cinematicEnabled && vf.elapsed > 3.2 && !this.cameraTween && !vf.userDragged) {
      vf.orbitAngle += dt * 0.20;
      const rad = 14.2;
      this.camera.position.set(
        Math.sin(vf.orbitAngle) * rad,
        6.4 + Math.sin(vf.elapsed * 0.45) * 0.5,
        Math.cos(vf.orbitAngle) * rad
      );
      this.controls.target.set(0, 1.4, 0);
    }
  }

  _afterMoveComplete(move) {
    this._updateCheckHighlight();
    if (this.chess.isCheckmate()) {
      this._triggerCheckmateSurrender();
    } else if (this.chess.isCheck()) {
      this.sound.playCheckBell();
      const turn = this.chess.turn();
      for (const st of this.statues.values()) {
        if (st.type === 'k' && st.color === turn) {
          const kp = st.root.position.clone();
          this.effects.triggerImpactFlash(new THREE.Vector3(kp.x, 1.8, kp.z), 0xff2a1e, 190);
          this.effects.spawnShockwave(kp, 0xff3b2a, 3.2);
          break;
        }
      }
      this.addCameraShake(0.24, 0.25);
      if (this.cb.onCheckCallout) this.cb.onCheckCallout(turn);
    }
    this._notifyState(move);
    if (this.pendingRemoteMoves.length > 0 && !this.chess.isGameOver()) {
      const nextRemote = this.pendingRemoteMoves.shift();
      this.executeMove(nextRemote);
      return;
    }
    this._maybeTriggerAiTurn();
  }

  _maybeTriggerAiTurn() {
    clearTimeout(this.aiTimer);
    if (this.chess.isGameOver() || this.isAnimating) return;

    const turn = this.chess.turn();
    const shouldAiPlay =
      (this.mode === 'ai' && turn !== this.humanColor) ||
      (this.mode === 'aivsai' && !this.aiPaused);

    if (!shouldAiPlay) return;

    const level = turn === 'w' ? this.aiLevelWhite : this.aiLevelBlack;
    const delay = this.mode === 'aivsai' ? this.aiSpeedMs : 380;
    const expectedFen = this.chess.fen();
    this.aiTimer = setTimeout(async () => {
      if (this.isAnimating || this.chess.isGameOver() || this.flaggedWinner) return;
      if (this.mode === 'aivsai' && this.aiPaused) return;
      if (this.chess.fen() !== expectedFen) return;
      const best = await chooseBestMoveAsync(expectedFen, level);
      if (!best || this.isAnimating || this.chess.isGameOver() || this.flaggedWinner) return;
      if (this.mode === 'aivsai' && this.aiPaused) return;
      if (this.chess.fen() !== expectedFen) return;
      this.executeMove({ from: best.from, to: best.to, promotion: best.promotion });
    }, delay);
  }

  setAiPaused(paused) {
    this.aiPaused = Boolean(paused);
    if (!this.aiPaused) this._maybeTriggerAiTurn();
  }

  undoMove() {
    if (this.isAnimating || this.mode === 'lan' || this.mode === 'aivsai') return false;
    clearTimeout(this.aiTimer);
    const histLen = this.chess.history().length;
    if (histLen === 0 && !this.flaggedWinner) return false;
    const steps = this.mode === 'ai' && histLen >= 2 ? 2 : 1;
    for (let i = 0; i < steps; i++) {
      const popped = this.chess.undo();
      if (!popped) break;
      this.moveHistorySan.pop();
      if (popped.captured) {
        if (popped.color === 'w') this.capturedByWhite.pop();
        else this.capturedByBlack.pop();
      }
    }
    this.flaggedWinner = null;
    this.checkmateTriggered = false;
    this.victoryFinale = null;
    if (this.cb.onCombatActive) this.cb.onCombatActive(false);
    this._clearSelection();
    this.chamber.setHintMove(null, null);
    const remaining = this.chess.history({ verbose: true });
    const prev = remaining[remaining.length - 1];
    this.chamber.setLastMove(prev ? prev.from : null, prev ? prev.to : null);
    this.syncStatuesFromChess();
    this._notifyState();
    return true;
  }

  getGameState() {
    let statusText = '';
    const turnName = this.chess.turn() === 'w' ? 'Trắng (Đá Cẩm Thạch)' : 'Đen (Đá Bazan)';
    let gameOver = false;
    let winner = null;
    let reason = null;

    if (this.flaggedWinner) {
      gameOver = true;
      winner = this.flaggedWinner;
      reason = 'Hết giờ thi đấu — Đế Vương buông kiếm đầu hàng!';
      statusText = winner === 'w' ? 'Quân Trắng Chiến Thắng!' : 'Quân Đen Chiến Thắng!';
    } else if (this.chess.isCheckmate()) {
      gameOver = true;
      winner = this.chess.turn() === 'w' ? 'b' : 'w';
      reason = 'Chiếu Hết — Đế Vương giải ấn buông kiếm đầu hàng!';
      statusText = winner === 'w' ? 'Quân Trắng Chiến Thắng!' : 'Quân Đen Chiến Thắng!';
    } else if (this.chess.isStalemate()) {
      gameOver = true;
      winner = 'draw';
      reason = 'Hòa cờ (Hết nước đi hợp lệ)';
      statusText = 'Hòa Cờ';
    } else if (this.chess.isDraw()) {
      gameOver = true;
      winner = 'draw';
      reason = 'Hòa cờ theo luật quốc tế';
      statusText = 'Hòa Cờ';
    } else if (this.chess.isCheck()) {
      statusText = `CHIẾU TƯỚNG! Lượt ${turnName}`;
    } else {
      statusText = `Lượt ${turnName}`;
    }

    return {
      mode: this.mode,
      assetsReady: this.assetsReady,
      fen: this.chess.fen(),
      turn: this.chess.turn(),
      statusText,
      isCheck: this.chess.isCheck(),
      isCheckmate: this.chess.isCheckmate(),
      hasFinale: Boolean(this.victoryFinale),
      gameOver,
      winner,
      reason,
      history: this.moveHistorySan,
      capturedByWhite: this.capturedByWhite,
      capturedByBlack: this.capturedByBlack,
      viewSide: this.viewSide,
      isPov: this.isPov,
      cinematicEnabled: this.cinematicEnabled,
      activeShards: this.effects.shards.length,
      totalShatteredShards: this.effects.totalShatteredShards,
    };
  }

  _notifyState(lastMove = null) {
    if (this.cb.onStateChange) this.cb.onStateChange(this.getGameState(), lastMove);
  }

  // ===================== MAIN RENDER LOOP =====================

  _startLoop() {
    const tick = () => {
      requestAnimationFrame(tick);
      const rawDt = Math.min(0.18, this.clock.getDelta());
      const elapsed = this.clock.elapsedTime;

      let simDt = rawDt;
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= rawDt;
        simDt = rawDt * 0.06;
      }

      // Update every warrior's Petrify shader wave, SkinnedMesh mixer, and Ghost Occlusion Fade!
      for (const st of this.statues.values()) {
        st.update(simDt);
      }

      const subSteps = simDt > 0.045 ? Math.ceil(simDt / 0.04) : 1;
      const stepDt = simDt / subSteps;
      for (let s = 0; s < subSteps; s++) {
        if (this.activeAnim) this._updateActiveAnimation(stepDt);
        this.effects.update(stepDt);
      }
      if (this.victoryFinale) this._updateVictoryFinale(rawDt);

      // Optional Chess Clock tick (paused during animations, before move 1, or when game over)
      if (
        this.timeControlSec > 0 &&
        this.mode !== 'menu' &&
        !this.isAnimating &&
        !this.chess.isGameOver() &&
        !this.flaggedWinner &&
        this.moveHistorySan.length > 0
      ) {
        const activeSide = this.chess.turn();
        this.clockSec[activeSide] = Math.max(0, this.clockSec[activeSide] - rawDt);
        this._clockUiAccum += rawDt;
        if (this.clockSec[activeSide] <= 0) {
          this.flaggedWinner = activeSide === 'w' ? 'b' : 'w';
          clearTimeout(this.aiTimer);
          if (this.cb.onClockTick) {
            this.cb.onClockTick({ w: this.clockSec.w, b: this.clockSec.b, active: activeSide, enabled: true });
          }
          this._triggerCheckmateSurrender();
          this._notifyState();
        } else if (this._clockUiAccum >= 0.2) {
          this._clockUiAccum = 0;
          if (this.cb.onClockTick) {
            this.cb.onClockTick({ w: this.clockSec.w, b: this.clockSec.b, active: activeSide, enabled: true });
          }
        }
      }

      this.chamber.update(elapsed, Math.min(0.05, rawDt));

      // Smooth FOV interpolation (wide 51 deg during combat, crisp 44 deg in overview!)
      if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
        this.camera.fov += (this.targetFov - this.camera.fov) * Math.min(1, rawDt * 6.5);
        this.camera.updateProjectionMatrix();
      }

      if (this.cameraTween) {
        const tw = this.cameraTween;
        tw.elapsed += rawDt;
        const p = Math.min(1, tw.elapsed / tw.duration);
        const e = easeInOutCubic(p);
        this.camera.position.lerpVectors(tw.startPos, tw.endPos, e);
        this.controls.target.lerpVectors(tw.startTarget, tw.endTarget, e);
        if (p >= 1) this.cameraTween = null;
      }

      if (this.mode === 'menu' && !this.cameraTween) {
        const angle = elapsed * 0.12;
        this.camera.position.set(Math.sin(angle) * 18.2, 11.4 + Math.sin(elapsed * 0.25) * 0.6, Math.cos(angle) * 18.2);
        this.controls.target.set(0, 1.3, 0);
      }

      this.controls.update();

      let shakeOx = 0, shakeOy = 0;
      if (this.shakeTime > 0) {
        this.shakeTime -= rawDt;
        const mag = this.shakeStrength * Math.max(0, this.shakeTime * 2.5);
        shakeOx = (Math.random() - 0.5) * mag;
        shakeOy = (Math.random() - 0.5) * mag;
        this.camera.position.x += shakeOx;
        this.camera.position.y += shakeOy;
        if (this.shakeTime <= 0) this.shakeStrength = 0;
      }

      // Update shadow map cleanly every 3rd animation frame (60% faster on SwiftShader & laptops!)
      if (this.activeAnim || this.effects.shards.length > 0 || this.effects.fallingWeapons.length > 0) {
        if (++this._shadowTick % 3 === 0) {
          this.renderer.shadowMap.needsUpdate = true;
        }
      }

      this.renderer.render(this.scene, this.camera);

      if (shakeOx || shakeOy) {
        this.camera.position.x -= shakeOx;
        this.camera.position.y -= shakeOy;
      }
    };
    tick();
  }
}
