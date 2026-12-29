import { Chess } from '/vendor/chess.js/dist/esm/chess.js';
import { computeBestMove } from './ai-core.js';

self.onmessage = (ev) => {
  const { id, fen, level } = ev.data || {};
  try {
    const move = computeBestMove(Chess, fen, level);
    self.postMessage({ id, move });
  } catch (err) {
    self.postMessage({ id, move: null, error: err?.message || 'AI error' });
  }
};
