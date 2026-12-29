import { SoundEngine } from './audio/sound-engine.js';
import { LanClient } from './engine/network.js';
import { WizardChessController } from './scene/game-controller.js';

const PIECE_UNICODE = {
  w: { p: '♙', r: '♖', n: '♘', b: '♗', q: '♕', k: '♔' },
  b: { p: '♟', r: '♜', n: '♞', b: '♝', q: '♛', k: '♚' },
};

const $ = (id) => document.getElementById(id);

const canvas = $('scene-canvas');
const sound = new SoundEngine();
const lan = new LanClient();

let lastGameConfig = { mode: 'ai', humanColor: 'w', aiLevel: 2 };
let toastTimer = null;

function showToast(msg, ms = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

function getSegValue(groupId) {
  const active = document.querySelector(`#${groupId} .seg-btn.active`);
  return active ? active.dataset.val : null;
}

function wireSegmentedGroups() {
  document.querySelectorAll('.seg-group').forEach((grp) => {
    grp.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      grp.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
}

function renderMoveLog(history) {
  const list = $('move-log-list');
  list.innerHTML = '';
  for (let i = 0; i < history.length; i += 2) {
    const li = document.createElement('li');
    const w = history[i] || '';
    const b = history[i + 1] || '';
    li.textContent = `${w.padEnd(7, ' ')} ${b}`;
    list.appendChild(li);
  }
  list.scrollTop = list.scrollHeight;
}

function renderCaptured(state) {
  $('captured-white').textContent = state.capturedByWhite
    .map((p) => PIECE_UNICODE.b[p] || '')
    .join(' ');
  $('captured-black').textContent = state.capturedByBlack
    .map((p) => PIECE_UNICODE.w[p] || '')
    .join(' ');
}

function showEndgameBanner(state) {
  const endBanner = $('endgame-banner');
  $('endgame-tag').textContent = state.isCheckmate ? '✦ ĐẠI CHIẾN THẮNG • CHIẾU HẾT ✦' : '✦ KẾT THÚC ✦';
  $('endgame-title').textContent = state.statusText;
  $('endgame-reason').textContent = state.reason || '';
  const totalCaps = state.capturedByWhite.length + state.capturedByBlack.length;
  $('endgame-stats').textContent = `⚔ ${state.history.length} nước đi  •  💥 ${totalCaps} tượng bị nghiền nát`;
  endBanner.classList.remove('hidden');
}

function updateHud(state) {
  const statusEl = $('hud-status-text');
  const banner = $('hud-status-banner');
  const dot = $('turn-dot');

  statusEl.textContent = state.statusText;
  banner.classList.toggle('in-check', state.isCheck || state.isCheckmate);
  dot.className = `turn-dot ${state.turn === 'w' ? 'white' : 'black'}`;

  renderMoveLog(state.history);
  renderCaptured(state);

  // On Checkmate / Timeout Finale, let the 2.4s Lightning -> Sword Drop -> Kneel -> Cheer cutscene play unobstructed first!
  const endBanner = $('endgame-banner');
  if (state.gameOver && !state.isCheckmate && !state.hasFinale) {
    showEndgameBanner(state);
  } else if (!state.gameOver) {
    endBanner.classList.add('hidden');
  }
}

let checkCalloutTimer = null;
function triggerCheckCallout() {
  const el = $('check-callout');
  if (!el) return;
  el.classList.remove('hidden');
  clearTimeout(checkCalloutTimer);
  checkCalloutTimer = setTimeout(() => el.classList.add('hidden'), 1850);
}

function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function updateClockUi({ w, b, active, enabled }) {
  const bar = $('clock-bar');
  if (!bar) return;
  bar.classList.toggle('hidden', !enabled);
  if (!enabled) return;
  const cw = $('clock-w');
  const cb = $('clock-b');
  cw.textContent = `♔ ${formatClock(w)}`;
  cb.textContent = `♚ ${formatClock(b)}`;
  cw.classList.toggle('active', active === 'w');
  cb.classList.toggle('active', active === 'b');
  cw.classList.toggle('low', w <= 30);
  cb.classList.toggle('low', b <= 30);
}

const controller = new WizardChessController(canvas, sound, {
  onStateChange: (state) => updateHud(state),
  onShowEndgameBanner: (state) => showEndgameBanner(state),
  onCheckCallout: () => triggerCheckCallout(),
  onClockTick: (info) => updateClockUi(info),
  onLoadProgress: (loaded, total, label) => {
    const pct = Math.round((loaded / Math.max(1, total)) * 100);
    const fill = $('loader-fill');
    const txt = $('loader-text');
    const box = $('asset-loader');
    if (fill) fill.style.width = `${Math.max(8, pct)}%`;
    if (txt) txt.textContent = pct >= 100 ? 'Đội quân đá đã sẵn sàng! (100%)' : `${label} (${pct}%)`;
    if (pct >= 100 && box) {
      setTimeout(() => box.classList.add('hidden'), 500);
    }
  },
  onPromotionNeeded: () => {
    $('promo-modal').classList.remove('hidden');
  },
  onCameraMode: ({ isPov }) => {
    $('btn-pov').classList.toggle('active', isPov);
    $('btn-overview').classList.toggle('active', !isPov);
  },
  onCombatActive: (active) => {
    $('cinema-bars')?.classList.toggle('active', Boolean(active));
  },
  onLanSendMove: async (from, to, promotion) => {
    await lan.sendMove(from, to, promotion);
  },
  onToast: (m) => showToast(m),
});

function enterHud(modeLabel, mode) {
  $('menu-overlay').classList.add('hidden');
  $('hud').classList.remove('hidden');
  $('endgame-banner').classList.add('hidden');
  $('hud-mode-label').textContent = modeLabel;

  const isLan = mode === 'lan';
  const isAiVsAi = mode === 'aivsai';
  $('hud-lan-badge').classList.toggle('hidden', !isLan);
  $('btn-copy-radmin').classList.toggle('hidden', !isLan);
  $('btn-undo').classList.toggle('hidden', isLan || isAiVsAi);
  $('btn-hint')?.classList.toggle('hidden', isLan || isAiVsAi);
  $('btn-resign').classList.toggle('hidden', !isLan);
  $('aivai-controls').classList.toggle('hidden', !isAiVsAi);
}

// ===================== MENU TABS & ACTIONS =====================
wireSegmentedGroups();

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mode;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    $(`panel-${mode}`).classList.add('active');
    if (mode === 'lan') refreshLiveRooms();
  });
});

// Start AI
$('btn-start-ai').addEventListener('click', async () => {
  sound.unlock();
  await controller.readyPromise;
  let color = getSegValue('ai-color-group') || 'w';
  if (color === 'random') color = Math.random() < 0.5 ? 'w' : 'b';
  const level = Number(getSegValue('ai-level-group') || 2);
  const timeControlSec = Number(getSegValue('ai-clock-group') || 0);
  const levelName = level === 1 ? 'Tập Sự' : level === 2 ? 'Học Viên' : 'Đại Pháp Sư';
  lastGameConfig = { mode: 'ai', humanColor: color, aiLevel: level, timeControlSec };
  enterHud(`Đấu Máy (${levelName})`, 'ai');
  controller.startNewGame(lastGameConfig);
});

// Start 2P Offline
$('btn-start-local').addEventListener('click', async () => {
  sound.unlock();
  await controller.readyPromise;
  const timeControlSec = Number(getSegValue('local-clock-group') || 0);
  lastGameConfig = { mode: 'local', timeControlSec };
  enterHud('2 Người Offline', 'local');
  controller.startNewGame(lastGameConfig);
  showToast('Chế độ 2 Người: Camera giữ cố định — bấm Xoay Góc (V) để đổi phía!');
});

// Start AI vs AI
$('btn-start-aivsai').addEventListener('click', async () => {
  sound.unlock();
  await controller.readyPromise;
  const lw = Number(getSegValue('aivai-w-group') || 2);
  const lb = Number(getSegValue('aivai-b-group') || 2);
  lastGameConfig = { mode: 'aivsai', aiLevelWhite: lw, aiLevelBlack: lb };
  enterHud('Đại Chiến AI vs AI', 'aivsai');
  $('btn-ai-pause').textContent = '⏸ Tạm Dừng';
  controller.startNewGame(lastGameConfig);
});

// ===================== RADMIN VPN / LAN SYNC =====================
async function refreshLanNetworkInfo() {
  const box = $('lan-net-info');
  try {
    const info = await lan.fetchNetworkInfo();
    if (lan.isPublicOrigin()) {
      box.textContent = `🌐 Link Online công khai sẵn sàng: ${window.location.origin}/`;
    } else if (info.radminUrl) {
      box.textContent = `Radmin VPN sẵn sàng: ${info.radminUrl}`;
    } else if (info.preferredUrl) {
      box.textContent = `Địa chỉ LAN sẵn sàng: ${info.preferredUrl}`;
    } else {
      box.textContent = `Localhost: ${info.localUrl}`;
    }
  } catch {
    box.textContent = 'Không kết nối được API mạng (hãy chạy serve.mjs).';
  }
}
refreshLanNetworkInfo();

function renderLiveRooms(rooms) {
  const listEl = $('live-rooms-list');
  if (!listEl) return;
  listEl.innerHTML = '';
  if (!rooms.length) {
    const empty = document.createElement('div');
    empty.className = 'live-rooms-empty';
    empty.textContent = 'Chưa có phòng nào đang đấu — hãy tạo phòng mới!';
    listEl.appendChild(empty);
    return;
  }

  for (const r of rooms) {
    const row = document.createElement('div');
    row.className = 'live-room-row';

    const info = document.createElement('div');
    info.className = 'live-room-info';

    const players = document.createElement('div');
    players.className = 'live-room-players';
    if (r.white && r.black) {
      players.textContent = `♔ ${r.white}  vs  ♚ ${r.black}`;
    } else if (r.white) {
      players.textContent = `♔ ${r.white} (đang chờ đối thủ)`;
    } else if (r.black) {
      players.textContent = `♚ ${r.black} (đang chờ đối thủ)`;
    } else {
      players.textContent = `Phòng ${r.code}`;
    }

    const meta = document.createElement('div');
    meta.className = 'live-room-meta';
    const statusLabel =
      r.status === 'playing' ? '🔴 Đang đấu' : r.status === 'waiting' ? '⏳ Đang chờ' : '🏁 Đã xong';
    meta.textContent = `${statusLabel} • Mã ${r.code} • ${r.moves} nước • ${r.online} đang xem/chơi`;

    info.append(players, meta);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = r.status === 'waiting' ? 'live-room-btn join-play' : 'live-room-btn';
    btn.textContent = r.status === 'waiting' ? '⚔ Vào Đấu' : '👁 Xem Trực Tiếp';
    btn.addEventListener('click', async () => {
      sound.unlock();
      try {
        const name = $('lan-guest-name')?.value.trim() || 'Khán Giả';
        const data = await lan.joinRoom(r.code, { name });
        await startLanSession(data);
        showToast(
          data.color === 'spectator'
            ? `👁 Đang xem trực tiếp phòng ${data.code}!`
            : `⚔ Đã vào đấu phòng ${data.code}!`
        );
      } catch (err) {
        showToast(err.message || 'Không vào được phòng.');
      }
    });

    row.append(info, btn);
    listEl.appendChild(row);
  }
}

async function refreshLiveRooms() {
  try {
    const rooms = await lan.fetchRooms();
    renderLiveRooms(rooms);
  } catch {
    const listEl = $('live-rooms-list');
    if (listEl) listEl.innerHTML = '<div class="live-rooms-empty">Không tải được sảnh phòng.</div>';
  }
}

$('btn-refresh-rooms')?.addEventListener('click', () => refreshLiveRooms());
refreshLiveRooms();
setInterval(() => {
  const menuOpen = !$('menu-overlay').classList.contains('hidden');
  const lanActive = $('panel-lan')?.classList.contains('active');
  if (menuOpen && lanActive) refreshLiveRooms();
}, 6000);

let lanOpponentJoined = false;

function formatLanBadge(roomState) {
  const seatLabel = lan.color === 'w' ? 'Trắng' : lan.color === 'b' ? 'Đen' : 'Khán giả';
  const wName = roomState?.players?.w?.name;
  const bName = roomState?.players?.b?.name;
  if (wName && bName) {
    return `Phòng ${roomState.code} • ♔ ${wName} vs ♚ ${bName} (Bạn: ${seatLabel})`;
  }
  return `Phòng ${roomState?.code || lan.code} • Bạn: ${seatLabel}`;
}

function bindLanCallbacks() {
  lan.onState = (roomState) => {
    if (controller.mode !== 'lan') return;
    const oppReady = Boolean(roomState.players.w && roomState.players.b);
    $('hud-lan-badge').textContent = formatLanBadge(roomState);
    if (!oppReady) {
      lanOpponentJoined = false;
      $('hud-status-text').textContent = `Đang chờ đối thủ vào phòng ${roomState.code}...`;
    } else {
      if (!lanOpponentJoined) {
        lanOpponentJoined = true;
        const oppName = lan.color === 'w' ? roomState.players.b?.name : roomState.players.w?.name;
        if (oppName && lan.color !== 'spectator') {
          sound.playWarHorn(0.65);
          showToast(`⚔ ${oppName} đã vào phòng — Trận chiến bắt đầu!`);
        }
        updateHud(controller.getGameState());
      }
      if (roomState.winner && !controller.chess.isGameOver()) {
        // Handle resign from LAN
        const winnerLabel = roomState.winner === 'w' ? 'Quân Trắng Chiến Thắng!' : 'Quân Đen Chiến Thắng!';
        $('endgame-tag').textContent = '✦ ĐẦU HÀNG ✦';
        $('endgame-title').textContent = winnerLabel;
        $('endgame-reason').textContent = 'Đối thủ đã xin thua.';
        $('endgame-banner').classList.remove('hidden');
      }
    }
  };

  lan.onConnectionChange = (state) => {
    if (controller.mode !== 'lan') return;
    if (state === 'reconnecting') {
      showToast('⚠ Mất kết nối tạm thời — đang tự nối lại phòng...');
    }
  };

  lan.onMove = ({ move, state: roomState }) => {
    if (controller.mode !== 'lan' || !move) return;
    // Queue remote move cleanly so fast replies animate smoothly after current animation finishes!
    const ok = controller.enqueueMove({
      from: move.from,
      to: move.to,
      promotion: move.promotion || undefined,
    });
    if (!ok && roomState?.fen) {
      controller.chess.load(roomState.fen);
      controller.syncStatuesFromChess();
      updateHud(controller.getGameState());
    }
  };

  lan.onRematch = ({ state: roomState }) => {
    if (controller.mode !== 'lan') return;
    controller.startNewGame({
      mode: 'lan',
      lanColor: lan.color,
      fen: roomState.fen,
    });
    showToast('Ván tái đấu đã bắt đầu (đã đổi bên Trắng/Đen)!');
  };
}
bindLanCallbacks();

async function startLanSession(resData) {
  await controller.readyPromise;
  lanOpponentJoined = Boolean(resData.state?.players?.w && resData.state?.players?.b);
  enterHud('Online / LAN', 'lan');
  $('btn-resign').classList.toggle('hidden', lan.color === 'spectator');
  $('hud-lan-badge').textContent = formatLanBadge(resData.state || { code: resData.code });

  // Update browser URL cleanly so refresh preserves room
  const u = new URL(window.location.href);
  u.searchParams.set('room', resData.code);
  window.history.replaceState({}, '', u.toString());

  controller.startNewGame({
    mode: 'lan',
    lanColor: lan.color,
    fen: resData.state?.fen || null,
  });
  if (resData.state?.history?.length) {
    controller.moveHistorySan = resData.state.history.map((h) => h.san);
    updateHud(controller.getGameState());
  }
}

$('btn-lan-create').addEventListener('click', async () => {
  sound.unlock();
  try {
    const name = $('lan-host-name').value.trim() || 'Chủ Phòng';
    const color = getSegValue('lan-color-group') || 'w';
    const data = await lan.createRoom({ name, color });
    await startLanSession(data);
    showToast(`Đã tạo phòng ${data.code}! Bấm Copy Link Mời gửi bạn bè.`);
  } catch (err) {
    showToast(err.message || 'Lỗi tạo phòng.');
  }
});

$('btn-lan-join').addEventListener('click', async () => {
  sound.unlock();
  try {
    const name = $('lan-guest-name').value.trim() || 'Phù Thủy Khách';
    const code = $('lan-room-code').value.trim().toUpperCase();
    const data = await lan.joinRoom(code, { name });
    await startLanSession(data);
    showToast(`Đã vào phòng ${data.code}!`);
  } catch (err) {
    showToast(err.message || 'Không vào được phòng.');
  }
});

$('btn-copy-radmin').addEventListener('click', async () => {
  const url = lan.getShareUrl();
  try {
    await navigator.clipboard.writeText(url);
    showToast(`Đã copy link phòng: ${url}`);
  } catch {
    prompt('Copy link gửi bạn qua Radmin VPN / LAN:', url);
  }
});

// Auto-join if URL has ?room=XXXX
(async function checkUrlRoom() {
  const params = new URLSearchParams(window.location.search);
  const room = params.get('room');
  if (!room) return;
  try {
    const data = await lan.joinRoom(room, { name: 'Phù Thủy Khách' });
    await startLanSession(data);
    showToast(`Đã tự động kết nối phòng ${data.code}!`);
  } catch (err) {
    showToast(`Không vào được phòng ${room}: ${err.message}`);
  }
})();

// ===================== HUD CONTROLS =====================
$('btn-cinematic').addEventListener('click', () => {
  const next = !controller.cinematicEnabled;
  controller.setCinematicEnabled(next);
  $('btn-cinematic').classList.toggle('active', next);
  $('btn-cinematic').textContent = next ? '🎬 Điện Ảnh: BẬT' : '🎬 Điện Ảnh: TẮT';
});

$('btn-pov').addEventListener('click', () => {
  sound.unlock();
  controller.setPov(!controller.isPov);
});

$('btn-overview').addEventListener('click', () => {
  controller.goToOverview(controller.viewSide, 0.75);
});

$('btn-flip').addEventListener('click', () => {
  controller.flipView();
});

$('btn-undo').addEventListener('click', () => {
  if (controller.undoMove()) showToast('Đã đi lại nước trước.');
});

$('btn-hint')?.addEventListener('click', () => {
  const best = controller.showAiHint();
  if (best) {
    showToast(`💡 Gợi ý AI: ${best.from.toUpperCase()} → ${best.to.toUpperCase()} (${best.san})`);
  }
});

$('btn-resign').addEventListener('click', async () => {
  if (controller.mode === 'lan') {
    await lan.resign();
  }
});

$('btn-menu').addEventListener('click', () => {
  lan.leave();
  controller.mode = 'menu';
  $('hud').classList.add('hidden');
  $('endgame-banner').classList.add('hidden');
  $('menu-overlay').classList.remove('hidden');
});

$('btn-toggle-log').addEventListener('click', () => {
  $('move-log-drawer').classList.toggle('hidden');
});
$('btn-close-log').addEventListener('click', () => {
  $('move-log-drawer').classList.add('hidden');
});

// Audio Drawer & MP3 OST Loader
$('btn-audio').addEventListener('click', () => {
  sound.unlock();
  $('audio-drawer').classList.toggle('hidden');
});
$('btn-close-audio').addEventListener('click', () => {
  $('audio-drawer').classList.add('hidden');
});

sound.onTrackChange = ({ key, label }) => {
  const sel = $('select-ost-track');
  if (sel && sel.value !== key) sel.value = key;
  const nameEl = $('ost-current-name');
  if (nameEl) nameEl.textContent = `Đang phát: ${label}`;
};

$('btn-next-track')?.addEventListener('click', async () => {
  const info = await sound.nextTrack();
  if (info) {
    $('chk-music').checked = true;
    $('btn-clear-ost').classList.add('hidden');
    showToast(`🎵 Đổi nhạc: ${info.label}`);
  }
});

$('select-ost-track')?.addEventListener('change', async (e) => {
  const key = e.target.value;
  await sound.selectTrack(key);
  $('ost-current-name').textContent = `Đang phát: ${e.target.options[e.target.selectedIndex].text}`;
  $('btn-clear-ost').classList.add('hidden');
  $('chk-music').checked = true;
});

$('chk-music').addEventListener('change', (e) => {
  sound.unlock();
  sound.setMusicEnabled(e.target.checked);
});
$('chk-sfx').addEventListener('change', (e) => {
  sound.unlock();
  sound.setSfxEnabled(e.target.checked);
});
$('rng-music').addEventListener('input', (e) => {
  sound.setMusicVolume(parseFloat(e.target.value));
});
$('rng-sfx').addEventListener('input', (e) => {
  sound.setSfxVolume(parseFloat(e.target.value));
});

$('input-custom-ost').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const name = await sound.loadCustomTrack(file);
  $('ost-current-name').textContent = `Đang phát: ${name}`;
  $('btn-clear-ost').classList.remove('hidden');
  $('chk-music').checked = true;
  showToast(`Đã nạp nhạc OST: ${name}`);
});

$('btn-clear-ost').addEventListener('click', () => {
  sound.clearCustomTrack();
  const cur = sound.getCurrentTrackInfo();
  $('ost-current-name').textContent = `Đang phát: ${cur.label}`;
  $('btn-clear-ost').classList.add('hidden');
  $('input-custom-ost').value = '';
});

// AI vs AI controls
$('btn-ai-pause').addEventListener('click', () => {
  const next = !controller.aiPaused;
  controller.setAiPaused(next);
  $('btn-ai-pause').textContent = next ? '▶ Tiếp Tục' : '⏸ Tạm Dừng';
});

const AI_SPEEDS = [
  { label: 'Chậm', ms: 1650 },
  { label: 'Vừa', ms: 950 },
  { label: 'Nhanh', ms: 320 },
];
let speedIdx = 1;
$('btn-ai-speed').addEventListener('click', () => {
  speedIdx = (speedIdx + 1) % AI_SPEEDS.length;
  controller.aiSpeedMs = AI_SPEEDS[speedIdx].ms;
  $('btn-ai-speed').textContent = `⚡ Tốc độ: ${AI_SPEEDS[speedIdx].label}`;
});

// Promotion Modal
document.querySelectorAll('.promo-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    $('promo-modal').classList.add('hidden');
    controller.completePromotion(btn.dataset.piece);
  });
});

// Endgame actions
$('btn-rematch').addEventListener('click', async () => {
  $('endgame-banner').classList.add('hidden');
  if (controller.mode === 'lan') {
    await lan.rematch();
  } else {
    controller.startNewGame(lastGameConfig);
  }
});

$('btn-admire')?.addEventListener('click', () => {
  $('endgame-banner').classList.add('hidden');
  showToast('Kéo chuột xoay tự do ngắm đội quân khải hoàn! Bấm Menu để về màn hình chính.');
});

$('btn-end-menu').addEventListener('click', () => {
  $('endgame-banner').classList.add('hidden');
  $('btn-menu').click();
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'v') $('btn-flip').click();
  else if (k === 'p') $('btn-pov').click();
  else if (k === 'o') $('btn-overview').click();
  else if (k === 'c') $('btn-cinematic').click();
  else if (k === 'h') $('btn-hint')?.click();
  else if (k === 'n') $('btn-next-track')?.click();
  else if (k === 'm') {
    const chk = $('chk-music');
    chk.checked = !chk.checked;
    sound.setMusicEnabled(chk.checked);
    showToast(chk.checked ? 'Đã bật nhạc nền' : 'Đã tắt nhạc nền');
  }
});
