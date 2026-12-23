import { Chess } from 'chess.js';

/**
 * Stockfish bridge worker.
 *
 * Keeps the game-side protocol ({id, fen, level} -> {id, move}) while the
 * engine itself runs as its own classic worker — public/stockfish-19-lite-single.js —
 * speaking UCI over postMessage. One search runs at a time; anything asked
 * for while the engine is busy waits in a small queue.
 */

/** Engine script; its .wasm (same base name) is fetched from the same folder.
 * Overridden by the main thread with a page-relative URL when the app is
 * served from a static subpath (GitHub Pages). */
let ENGINE_URL = '/stockfish-19-lite-single.js';

/** Per-level tuning: UCI Skill Level (0-20) plus a wall-clock think budget. */
const LEVELS = {
  easy: { skill: 2, movetime: 250 },
  medium: { skill: 9, movetime: 600 },
  hard: { skill: 18, movetime: 1200 },
};

/** Give up on a stalled engine boot after this long (ms). */
const BOOT_TIMEOUT_MS = 10000;

/** Search watchdog: movetime is a hard budget, so allow a generous margin. */
const searchTimeoutMs = (movetime) => Math.max(movetime * 4, 8000);

let engine = null;
/** 'unbooted' | 'booting' | 'ready' | 'dead' */
let phase = 'unbooted';
let bootTimer = 0;
/** In-flight search: { id, fen, resolve, timer } or null. */
let search = null;
/** Requests waiting for an idle engine: { id, fen, level, resolve }. */
const queue = [];

/** Random legal move from a FEN — the safety net if the engine fails. */
function fallbackMove(fen) {
  try {
    const moves = new Chess(fen).moves({ verbose: true });
    if (!moves.length) return null;
    const m = moves[(Math.random() * moves.length) | 0];
    return { from: m.from, to: m.to, promotion: m.promotion };
  } catch {
    return null;
  }
}

/** Parse "bestmove e2e4" / "bestmove e7e8q" into a chess.js move argument. */
function parseBestmove(line) {
  const m = line.match(/^bestmove\s+(\S+)/);
  if (!m || m[1] === '(none)') return null;
  const uci = m[1];
  return {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci.slice(4) : undefined,
  };
}

/** Resolve the in-flight request and clear its watchdog. */
function finishSearch(move) {
  if (!search) return;
  const { id, resolve, timer } = search;
  search = null;
  clearTimeout(timer);
  resolve({ id, move });
}

/** Tear the engine down and answer everything pending with fallback moves. */
function killEngine(reason) {
  console.error('stockfish bridge:', reason);
  phase = 'dead';
  clearTimeout(bootTimer);
  if (engine) {
    engine.onmessage = null;
    engine.onerror = null;
    engine.terminate();
    engine = null;
  }
  if (search) finishSearch(fallbackMove(search.fen));
  while (queue.length) {
    const req = queue.shift();
    req.resolve({ id: req.id, move: fallbackMove(req.fen) });
  }
}

/** Handle one line of engine output (UCI strings via postMessage). */
function onEngineLine(line) {
  if (line === 'uciok') {
    if (phase !== 'booting') return;
    clearTimeout(bootTimer);
    phase = 'ready';
    drain();
    return;
  }
  if (search && line.startsWith('bestmove')) {
    finishSearch(parseBestmove(line));
    phase = 'ready';
    drain();
  }
  // Everything else (info lines, option dumps, stderr) is ignored.
}

/** Spawn the engine worker (once) and start the UCI handshake. */
function ensureEngine() {
  if (phase !== 'unbooted') return;
  phase = 'booting';
  engine = new Worker(ENGINE_URL);
  engine.onmessage = (e) => onEngineLine(String(e.data));
  engine.onerror = (e) => killEngine(e.message || 'engine worker error');
  bootTimer = setTimeout(() => killEngine('boot timeout'), BOOT_TIMEOUT_MS);
  engine.postMessage('uci');
}

/** Feed queued requests to the engine whenever it is idle. */
function drain() {
  ensureEngine();
  if (phase !== 'ready' || search || !queue.length) return;
  const req = queue.shift();
  const { skill, movetime } = LEVELS[req.level] || LEVELS.medium;
  search = {
    id: req.id,
    fen: req.fen,
    resolve: req.resolve,
    timer: setTimeout(
      () => killEngine(`search timeout (movetime ${movetime}ms)`),
      searchTimeoutMs(movetime)
    ),
  };
  engine.postMessage(`setoption name Skill Level value ${skill}`);
  engine.postMessage(`position fen ${req.fen}`);
  engine.postMessage(`go movetime ${movetime}`);
}

self.onmessage = (e) => {
  const { id, fen, level, type, engineUrl } = e.data;
  if (type === 'init') {
    if (engineUrl) ENGINE_URL = engineUrl;
    return;
  }
  if (phase === 'dead') {
    self.postMessage({ id, move: fallbackMove(fen) });
    return;
  }
  queue.push({ id, fen, level, resolve: (msg) => self.postMessage(msg) });
  drain();
};