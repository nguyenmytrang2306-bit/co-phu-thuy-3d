import { Chess } from 'chess.js';

const PIECE_VALUES = { p: 100, n: 320, b: 335, r: 500, q: 920, k: 20000 };

// Piece-square tables from White's perspective (rank 8 -> rank 1, a -> h)
const PST = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    12, 12, 22, 32, 32, 22, 12, 12,
    6, 6, 12, 27, 27, 12, 6, 6,
    0, 0, 4, 24, 24, 4, 0, 0,
    5, -4, -8, 2, 2, -8, -4, 5,
    5, 10, 10, -22, -22, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 2, 2, 0, -20, -40,
    -30, 4, 12, 18, 18, 12, 4, -30,
    -30, 6, 18, 24, 24, 18, 6, -30,
    -30, 2, 16, 22, 22, 16, 2, -30,
    -30, 5, 12, 16, 16, 12, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 2, 8, 12, 12, 8, 2, -10,
    -10, 6, 8, 14, 14, 8, 6, -10,
    -10, 2, 12, 14, 14, 12, 2, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 6, 0, 0, 0, 0, 6, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 2, 2, 0, 0, 0,
    6, 12, 12, 12, 12, 12, 12, 6,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 2, 8, 8, 2, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 6, 6, 6, 6, 0, -10,
    -5, 0, 6, 8, 8, 6, 0, -5,
    0, 0, 6, 8, 8, 6, 0, -5,
    -10, 4, 6, 6, 6, 6, 0, -10,
    -10, 0, 4, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 22, 0, 0, 0, 0, 22, 20,
    20, 32, 12, 0, 0, 12, 32, 20,
  ],
};

function evaluateBoard(chess) {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;
  let wBishops = 0;
  let bBishops = 0;

  for (let r = 0; r < 8; r++) {
    const row = board[r];
    for (let c = 0; c < 8; c++) {
      const piece = row[c];
      if (!piece) continue;
      const base = PIECE_VALUES[piece.type] || 0;
      const table = PST[piece.type];
      if (piece.color === 'w') {
        const pst = table ? table[r * 8 + c] : 0;
        score += base + pst;
        if (piece.type === 'b') wBishops++;
      } else {
        const pst = table ? table[(7 - r) * 8 + c] : 0;
        score -= base + pst;
        if (piece.type === 'b') bBishops++;
      }
    }
  }

  if (wBishops >= 2) score += 30;
  if (bBishops >= 2) score -= 30;
  if (chess.isCheck()) {
    score += chess.turn() === 'w' ? -22 : 22;
  }
  return score;
}

function scoreMoveOrder(m) {
  let s = 0;
  if (m.captured) {
    s += 10 * (PIECE_VALUES[m.captured] || 100) - (PIECE_VALUES[m.piece] || 100);
  }
  if (m.promotion) s += 850;
  if (m.san && m.san.includes('+')) s += 45;
  if (m.flags && (m.flags.includes('k') || m.flags.includes('q'))) s += 35;
  return s;
}

function orderMoves(moves) {
  return moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
}

export function chooseBestMove(fen, level = 2) {
  const chess = new Chess(fen);
  const legal = chess.moves({ verbose: true });
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0];

  const isMax = chess.turn() === 'w';
  const depth = level <= 1 ? 1 : level === 2 ? 2 : 3;
  const maxNodes = level >= 3 ? 24000 : level === 2 ? 9000 : 1200;
  const useQuiescence = level >= 3;
  let nodes = 0;

  function quiescence(alpha, beta, maximizing, qDepth) {
    nodes++;
    const stand = evaluateBoard(chess);
    if (qDepth <= 0 || nodes >= maxNodes) return stand;

    if (maximizing) {
      if (stand >= beta) return beta;
      if (stand > alpha) alpha = stand;
      const caps = orderMoves(chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion));
      for (const m of caps) {
        chess.move(m);
        const val = quiescence(alpha, beta, false, qDepth - 1);
        chess.undo();
        if (val >= beta) return beta;
        if (val > alpha) alpha = val;
        if (nodes >= maxNodes) break;
      }
      return alpha;
    } else {
      if (stand <= alpha) return alpha;
      if (stand < beta) beta = stand;
      const caps = orderMoves(chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion));
      for (const m of caps) {
        chess.move(m);
        const val = quiescence(alpha, beta, true, qDepth - 1);
        chess.undo();
        if (val <= alpha) return alpha;
        if (val < beta) beta = val;
        if (nodes >= maxNodes) break;
      }
      return beta;
    }
  }

  function alphabeta(d, alpha, beta, maximizing) {
    nodes++;
    if (chess.isGameOver()) {
      const ev = evaluateBoard(chess);
      if (ev > 90000) return ev + d * 10;
      if (ev < -90000) return ev - d * 10;
      return ev;
    }
    if (d <= 0 || nodes >= maxNodes) {
      return useQuiescence ? quiescence(alpha, beta, maximizing, 2) : evaluateBoard(chess);
    }

    const moves = orderMoves(chess.moves({ verbose: true }));
    if (maximizing) {
      let best = -Infinity;
      for (const m of moves) {
        chess.move(m);
        const val = alphabeta(d - 1, alpha, beta, false);
        chess.undo();
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha || nodes >= maxNodes) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of moves) {
        chess.move(m);
        const val = alphabeta(d - 1, alpha, beta, true);
        chess.undo();
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha || nodes >= maxNodes) break;
      }
      return best;
    }
  }

  const ordered = orderMoves(legal);
  const scored = [];
  let alpha = -Infinity;
  let beta = Infinity;

  for (const m of ordered) {
    chess.move(m);
    const val = alphabeta(depth - 1, alpha, beta, !isMax);
    chess.undo();
    scored.push({ move: m, val });
    if (isMax) {
      if (val > alpha) alpha = val;
    } else {
      if (val < beta) beta = val;
    }
  }

  scored.sort((a, b) => (isMax ? b.val - a.val : a.val - b.val));

  // Level 1: occasional inaccuracy among top moves so novices can enjoy
  if (level <= 1) {
    const topK = scored.slice(0, Math.min(4, scored.length));
    // Prefer captures slightly if available for cinematic fun
    const weighted = topK.filter((x) => Math.abs(x.val - topK[0].val) < 160);
    return weighted[Math.floor(Math.random() * weighted.length)].move;
  }

  // Level 2 & 3: pick best, break near-ties randomly for variety
  const bestVal = scored[0].val;
  const margin = level === 2 ? 18 : 6;
  const ties = scored.filter((x) => Math.abs(x.val - bestVal) <= margin);
  return ties[Math.floor(Math.random() * ties.length)].move;
}
