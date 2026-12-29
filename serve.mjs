import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8766);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const rooms = new Map();
const ROOM_TTL_MS = 1000 * 60 * 60 * 6;
const EMPTY_ROOM_TTL_MS = 1000 * 60 * 15;
const MAX_ACTIVE_ROOMS = 200;
const CREATE_LIMIT_PER_MIN = 8;
const createRateByIp = new Map();

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function genToken() {
  return crypto.randomBytes(16).toString('hex');
}

function getNetworkUrls(port = PORT) {
  const nets = os.networkInterfaces();
  const entries = [];
  for (const [name, list] of Object.entries(nets)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (info.address.startsWith('169.254.')) continue;
      const isRadmin =
        info.address.startsWith('26.') || /radmin/i.test(name);
      entries.push({
        name,
        ip: info.address,
        isRadmin,
        url: `http://${info.address}:${port}/`,
      });
    }
  }
  entries.sort((a, b) => Number(b.isRadmin) - Number(a.isRadmin));
  return {
    port,
    localUrl: `http://localhost:${port}/`,
    preferredUrl: entries[0]?.url || `http://localhost:${port}/`,
    radminUrl: entries.find((e) => e.isRadmin)?.url || null,
    interfaces: entries,
  };
}

function publicRoomState(room) {
  const chess = room.chess;
  const lastMove = room.history[room.history.length - 1] || null;
  let status = 'waiting';
  if (room.winner) status = 'finished';
  else if (room.players.w && room.players.b) status = 'playing';

  return {
    code: room.code,
    createdAt: room.createdAt,
    fen: chess.fen(),
    turn: chess.turn(),
    status,
    result: room.result,
    winner: room.winner,
    reason: room.reason,
    lastMove,
    history: room.history,
    players: {
      w: room.players.w ? { name: room.players.w.name, joinedAt: room.players.w.joinedAt } : null,
      b: room.players.b ? { name: room.players.b.name, joinedAt: room.players.b.joinedAt } : null,
    },
    spectators: room.spectators,
    isCheck: chess.isCheck(),
    isCheckmate: chess.isCheckmate(),
    isDraw: chess.isDraw(),
    isStalemate: chess.isStalemate(),
    seq: room.seq,
  };
}

function broadcast(room, event, payload) {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of room.clients) {
    try {
      res.write(data);
    } catch {
      room.clients.delete(res);
    }
  }
}

function cleanupRooms() {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.clients.size === 0) {
      const ttl = room.history.length === 0 ? EMPTY_ROOM_TTL_MS : ROOM_TTL_MS;
      if (now - room.updatedAt > ttl) {
        rooms.delete(code);
      }
    }
  }
  for (const [ip, hits] of createRateByIp.entries()) {
    const recent = hits.filter((t) => now - t < 60_000);
    if (recent.length === 0) createRateByIp.delete(ip);
    else createRateByIp.set(ip, recent);
  }
}
setInterval(cleanupRooms, 60_000).unref();

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 64) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function checkGameOver(room) {
  const c = room.chess;
  if (c.isCheckmate()) {
    room.winner = c.turn() === 'w' ? 'b' : 'w';
    room.result = room.winner === 'w' ? '1-0' : '0-1';
    room.reason = 'checkmate';
  } else if (c.isStalemate()) {
    room.winner = 'draw';
    room.result = '1/2-1/2';
    room.reason = 'stalemate';
  } else if (c.isThreefoldRepetition()) {
    room.winner = 'draw';
    room.result = '1/2-1/2';
    room.reason = 'repetition';
  } else if (c.isInsufficientMaterial()) {
    room.winner = 'draw';
    room.result = '1/2-1/2';
    room.reason = 'insufficient';
  } else if (c.isDraw()) {
    room.winner = 'draw';
    room.result = '1/2-1/2';
    room.reason = 'draw';
  }
}

function resolveStaticPath(urlPath) {
  let clean = decodeURIComponent(urlPath.split('?')[0]);
  if (clean === '/') clean = '/index.html';

  // Mount vendor assets cleanly from local node_modules
  if (clean.startsWith('/vendor/three/')) {
    const rel = clean.slice('/vendor/three/'.length);
    const full = path.resolve(__dirname, 'node_modules/three', rel);
    const root = path.resolve(__dirname, 'node_modules/three');
    if (full.startsWith(root)) return full;
    return null;
  }
  if (clean.startsWith('/vendor/chess.js/')) {
    const rel = clean.slice('/vendor/chess.js/'.length);
    const full = path.resolve(__dirname, 'node_modules/chess.js', rel);
    const root = path.resolve(__dirname, 'node_modules/chess.js');
    if (full.startsWith(root)) return full;
    return null;
  }

  const full = path.resolve(__dirname, '.' + clean);
  if (!full.startsWith(__dirname)) return null;
  // Block serving server scripts, launchers, tools, tests, or dotfiles over public tunnel
  const relFromRoot = path.relative(__dirname, full).replace(/\\/g, '/');
  const firstSeg = relFromRoot.split('/')[0];
  if (
    firstSeg === 'node_modules' ||
    firstSeg === 'tests' ||
    firstSeg === 'tools' ||
    relFromRoot.startsWith('.') ||
    /^(serve\.mjs|share-online\.(mjs|bat)|run\.bat|package(-lock)?\.json)$/i.test(relFromRoot)
  ) {
    return null;
  }
  return full;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }

  try {
    // API: network info
    if (pathname === '/api/network' && req.method === 'GET') {
      return sendJson(res, 200, getNetworkUrls(PORT));
    }

    // API: live rooms lobby (for spectating or joining open matches)
    if (pathname === '/api/rooms' && req.method === 'GET') {
      cleanupRooms();
      const now = Date.now();
      const list = [];
      for (const room of rooms.values()) {
        // Hide stale empty rooms that have no connected clients for > 10 minutes
        if (room.clients.size === 0 && now - room.updatedAt > 10 * 60_000) continue;
        let status = 'waiting';
        if (room.winner) status = 'finished';
        else if (room.players.w && room.players.b) status = 'playing';
        list.push({
          code: room.code,
          status,
          white: room.players.w?.name || null,
          black: room.players.b?.name || null,
          moves: room.history.length,
          online: room.clients.size,
          updatedAt: room.updatedAt,
        });
      }
      const rank = { playing: 0, waiting: 1, finished: 2 };
      list.sort((a, b) => rank[a.status] - rank[b.status] || b.updatedAt - a.updatedAt);
      return sendJson(res, 200, { rooms: list.slice(0, 20) });
    }

    // API: create room (protected against spam/OOM on public cloud hosts)
    if (pathname === '/api/room' && req.method === 'POST') {
      cleanupRooms();
      const now = Date.now();
      const ip = getClientIp(req);
      const hits = (createRateByIp.get(ip) || []).filter((t) => now - t < 60_000);
      if (hits.length >= CREATE_LIMIT_PER_MIN) {
        return sendJson(res, 429, { error: 'Tạo phòng quá nhanh — vui lòng đợi ít giây rồi thử lại.' });
      }
      if (rooms.size >= MAX_ACTIVE_ROOMS) {
        // Evict oldest room with 0 connected clients if available
        let oldestCode = null;
        let oldestTime = Infinity;
        for (const [c, rm] of rooms.entries()) {
          if (rm.clients.size === 0 && rm.updatedAt < oldestTime) {
            oldestTime = rm.updatedAt;
            oldestCode = c;
          }
        }
        if (oldestCode) rooms.delete(oldestCode);
        else return sendJson(res, 503, { error: 'Sảnh phòng đang đầy — vui lòng thử lại sau ít phút.' });
      }
      hits.push(now);
      createRateByIp.set(ip, hits);

      const body = await readJsonBody(req);
      let code = genCode();
      while (rooms.has(code)) code = genCode();

      const chosenColor = body.color === 'b' ? 'b' : body.color === 'random'
        ? (Math.random() < 0.5 ? 'w' : 'b')
        : 'w';
      const token = genToken();
      const name = String(body.name || 'Phù Thủy Chủ Phòng').slice(0, 28);

      const room = {
        code,
        chess: new Chess(),
        history: [],
        players: { w: null, b: null },
        spectators: 0,
        clients: new Set(),
        winner: null,
        result: null,
        reason: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        seq: 1,
      };
      room.players[chosenColor] = { token, name, joinedAt: Date.now() };
      rooms.set(code, room);

      return sendJson(res, 201, {
        code,
        color: chosenColor,
        token,
        state: publicRoomState(room),
        network: getNetworkUrls(PORT),
      });
    }

    // Match room endpoints
    const roomMatch = pathname.match(/^\/api\/room\/([A-Z0-9]{4,10})(?:\/(join|move|resign|rematch|events|state))?$/i);
    if (roomMatch) {
      const code = roomMatch[1].toUpperCase();
      const action = (roomMatch[2] || 'state').toLowerCase();
      const room = rooms.get(code);
      if (!room) return sendJson(res, 404, { error: 'Không tìm thấy phòng cờ này.' });

      if (action === 'state' && req.method === 'GET') {
        return sendJson(res, 200, { state: publicRoomState(room), network: getNetworkUrls(PORT) });
      }

      if (action === 'events' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'Access-Control-Allow-Origin': '*',
          'X-Accel-Buffering': 'no',
        });
        res.write(`event: state\ndata: ${JSON.stringify(publicRoomState(room))}\n\n`);
        room.clients.add(res);
        const ping = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            clearInterval(ping);
            room.clients.delete(res);
          }
        }, 15_000);
        req.on('close', () => {
          clearInterval(ping);
          room.clients.delete(res);
        });
        return;
      }

      if (action === 'join' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const name = String(body.name || 'Phù Thủy Khách').slice(0, 28);
        // Reconnect by existing token
        if (body.token) {
          if (room.players.w?.token === body.token) {
            return sendJson(res, 200, { code, color: 'w', token: body.token, state: publicRoomState(room) });
          }
          if (room.players.b?.token === body.token) {
            return sendJson(res, 200, { code, color: 'b', token: body.token, state: publicRoomState(room) });
          }
        }
        let assigned = null;
        if (!room.players.w) assigned = 'w';
        else if (!room.players.b) assigned = 'b';

        if (!assigned) {
          room.spectators++;
          room.updatedAt = Date.now();
          broadcast(room, 'state', publicRoomState(room));
          return sendJson(res, 200, { code, color: 'spectator', token: null, state: publicRoomState(room) });
        }

        const token = genToken();
        room.players[assigned] = { token, name, joinedAt: Date.now() };
        room.seq++;
        room.updatedAt = Date.now();
        const st = publicRoomState(room);
        broadcast(room, 'state', st);
        return sendJson(res, 200, { code, color: assigned, token, state: st });
      }

      if (action === 'move' && req.method === 'POST') {
        const body = await readJsonBody(req);
        if (room.winner) return sendJson(res, 409, { error: 'Ván cờ đã kết thúc.' });
        const turn = room.chess.turn();
        const player = room.players[turn];
        if (!player || player.token !== body.token) {
          return sendJson(res, 403, { error: 'Chưa tới lượt bạn hoặc token không hợp lệ.' });
        }
        let mv;
        try {
          mv = room.chess.move({
            from: body.from,
            to: body.to,
            promotion: body.promotion || undefined,
          });
        } catch {
          return sendJson(res, 400, { error: 'Nước đi không hợp lệ.' });
        }
        if (!mv) return sendJson(res, 400, { error: 'Nước đi không hợp lệ.' });

        room.history.push({
          from: mv.from,
          to: mv.to,
          san: mv.san,
          color: mv.color,
          piece: mv.piece,
          captured: mv.captured || null,
          promotion: mv.promotion || null,
          flags: mv.flags,
          at: Date.now(),
        });
        checkGameOver(room);
        room.seq++;
        room.updatedAt = Date.now();
        const st = publicRoomState(room);
        broadcast(room, 'move', { move: room.history[room.history.length - 1], state: st });
        return sendJson(res, 200, { move: room.history[room.history.length - 1], state: st });
      }

      if (action === 'resign' && req.method === 'POST') {
        const body = await readJsonBody(req);
        if (room.winner) return sendJson(res, 409, { error: 'Ván cờ đã kết thúc.' });
        let side = null;
        if (room.players.w?.token === body.token) side = 'w';
        if (room.players.b?.token === body.token) side = 'b';
        if (!side) return sendJson(res, 403, { error: 'Chỉ người chơi trong bàn mới có thể xin thua.' });
        room.winner = side === 'w' ? 'b' : 'w';
        room.result = room.winner === 'w' ? '1-0' : '0-1';
        room.reason = 'resign';
        room.seq++;
        room.updatedAt = Date.now();
        const st = publicRoomState(room);
        broadcast(room, 'state', st);
        return sendJson(res, 200, { state: st });
      }

      if (action === 'rematch' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const isPlayer =
          room.players.w?.token === body.token || room.players.b?.token === body.token;
        if (!isPlayer) return sendJson(res, 403, { error: 'Token không hợp lệ.' });
        room.chess = new Chess();
        room.history = [];
        room.winner = null;
        room.result = null;
        room.reason = null;
        // Swap sides fairly for rematch
        const prevW = room.players.w;
        room.players.w = room.players.b;
        room.players.b = prevW;
        room.seq++;
        room.updatedAt = Date.now();
        const st = publicRoomState(room);
        broadcast(room, 'rematch', { state: st });
        return sendJson(res, 200, { state: st });
      }
    }

    // Static files
    const filePath = resolveStaticPath(pathname);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not Found');
    }
    const ext = path.extname(filePath).toLowerCase();
    const stat = fs.statSync(filePath);
    const compressible = new Set(['.html', '.css', '.js', '.mjs', '.json', '.gltf', '.bin', '.svg']);
    const acceptsGzip = /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
    const isStaticAsset = pathname.startsWith('/assets/') || pathname.startsWith('/vendor/');
    const cacheControl = ext === '.html'
      ? 'no-store'
      : isStaticAsset
        ? 'public, max-age=604800'
        : 'public, max-age=300';

    // Support HTTP Range (206) streaming for audio/media files so OST starts playing instantaneously!
    const rangeHeader = req.headers.range;
    if (rangeHeader && !compressible.has(ext)) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(stat.size - 1, parseInt(m[2], 10)) : stat.size - 1;
        if (start <= end && start < stat.size) {
          res.writeHead(206, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Cache-Control': cacheControl,
            'Accept-Ranges': 'bytes',
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Content-Length': end - start + 1,
          });
          if (req.method === 'HEAD') return res.end();
          return fs.createReadStream(filePath, { start, end }).pipe(res);
        }
      }
    }

    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': cacheControl,
      'Accept-Ranges': 'bytes',
    };
    if (acceptsGzip && compressible.has(ext)) {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
      res.writeHead(200, headers);
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(filePath).pipe(zlib.createGzip({ level: 6 })).pipe(res);
    } else {
      headers['Content-Length'] = stat.size;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (err) {
    console.error('[server error]', err);
    sendJson(res, 500, { error: err?.message || 'Internal Server Error' });
  }
});

server.listen(PORT, HOST, () => {
  const net = getNetworkUrls(PORT);
  console.log('\n=== CO PHU THUY 3D (WIZARD CHESS) ===');
  console.log(`Local:      ${net.localUrl}`);
  if (net.radminUrl) {
    console.log(`Radmin VPN: ${net.radminUrl}  <-- Gui link nay cho ban!`);
  }
  for (const iface of net.interfaces) {
    if (iface.url !== net.radminUrl) {
      console.log(`LAN (${iface.name}): ${iface.url}`);
    }
  }
  console.log(`Listening on ${HOST}:${PORT}\n`);
});
