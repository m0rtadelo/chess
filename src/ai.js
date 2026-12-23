/**
 * Main-thread client for the AI search worker.
 * Keeps one worker alive and multiplexes requests by id.
 */
let worker = null;
let nextId = 1;
const pending = new Map();

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./ai/worker.js', import.meta.url), {
    type: 'module',
  });
  // The vendored Stockfish build ships next to index.html; resolve it against
  // the page URL so the app also works from a static subpath (GitHub Pages).
  worker.postMessage({
    type: 'init',
    engineUrl: new URL('stockfish-19-lite-single.js', document.baseURI).href,
  });
  worker.onmessage = (e) => {
    const { id, move } = e.data;
    const resolve = pending.get(id);
    if (resolve) {
      pending.delete(id);
      resolve(move);
    }
  };
  return worker;
}

/**
 * Ask the CPU for its best move.
 * @param {string} fen position to search
 * @param {'easy'|'medium'|'hard'} level
 * @returns {Promise<{from: string, to: string, promotion?: string}|null>}
 */
export function requestMove(fen, level) {
  const w = ensureWorker();
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    w.postMessage({ id, fen, level });
  });
}