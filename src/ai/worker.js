import { bestMove } from './search.js';

// Runs the search off the main thread so the UI never freezes.
self.onmessage = (e) => {
  const { id, fen, level } = e.data;
  self.postMessage({ id, move: bestMove(fen, level) });
};