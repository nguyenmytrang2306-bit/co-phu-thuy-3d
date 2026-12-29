import { Chess } from 'chess.js';
import { computeBestMove } from './ai-core.js';

export function chooseBestMove(fen, level = 2) {
  return computeBestMove(Chess, fen, level);
}

let worker = null;
let workerFailed = false;
let reqSeq = 0;
const pending = new Map();

function getWorker() {
  if (workerFailed || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (ev) => {
      const { id, move, error } = ev.data || {};
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (error) entry.resolve(chooseBestMove(entry.fen, entry.level));
      else entry.resolve(move);
    };
    worker.onerror = () => {
      workerFailed = true;
      for (const [, entry] of pending) {
        entry.resolve(chooseBestMove(entry.fen, entry.level));
      }
      pending.clear();
      try { worker.terminate(); } catch {}
      worker = null;
    };
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

export function chooseBestMoveAsync(fen, level = 2) {
  const w = getWorker();
  if (!w) {
    return Promise.resolve(chooseBestMove(fen, level));
  }
  return new Promise((resolve) => {
    const id = ++reqSeq;
    pending.set(id, { resolve, fen, level });
    w.postMessage({ id, fen, level });
  });
}
