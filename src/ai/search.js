import { Chess } from 'chess.js';

/** Material values (centipawns). */
const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 1000000;

// Simplified piece-square tables, row 0 = rank 8, white's perspective.
const PST = {
  p: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0,
  ],
  n: [
   -50,-40,-30,-30,-30,-30,-40,-50,
   -40,-20,  0,  0,  0,  0,-20,-40,
   -30,  0, 10, 15, 15, 10,  0,-30,
   -30,  5, 15, 20, 20, 15,  5,-30,
   -30,  0, 15, 20, 20, 15,  0,-30,
   -30,  5, 10, 15, 15, 10,  5,-30,
   -40,-20,  0,  5,  5,  0,-20,-40,
   -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  b: [
   -20,-10,-10,-10,-10,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  5, 10, 10,  5,  0,-10,
   -10,  5,  5, 10, 10,  5,  5,-10,
   -10,  0, 10, 10, 10, 10,  0,-10,
   -10, 10, 10, 10, 10, 10, 10,-10,
   -10,  5,  0,  0,  0,  0,  5,-10,
   -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  r: [
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10, 10, 10, 10, 10,  5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  5,  5,  0,  0,  0,
  ],
  q: [
   -20,-10,-10, -5, -5,-10,-10,-20,
   -10,  0,  0,  0,  0,  0,  0,-10,
   -10,  0,  5,  5,  5,  5,  0,-10,
    -5,  0,  5,  5,  5,  5,  0, -5,
     0,  0,  5,  5,  5,  5,  0, -5,
   -10,  5,  5,  5,  5,  5,  0,-10,
   -10,  0,  5,  0,  0,  0,  0,-10,
   -20,-10,-10, -5, -5,-10,-10,-20,
  ],
  k: [
    30, 40, 40, 20, 20, 40, 40, 30,
    30, 20, 10,  0,  0, 10, 20, 30,
   -30,-10,-20,-20,-20,-20,-10,-30,
   -30,-10,-40,-40,-40,-40,-10,-30,
   -30,-10,-40,-40,-40,-40,-10,-30,
   -30,-10,-20,-20,-20,-20,-10,-30,
    30, 30,  0,  0,  0,  0, 30, 30,
    30, 30,  0,  0,  0,  0, 30, 30,
  ],
};

/** Static evaluation in centipawns, positive = white better. */
function evaluate(chess) {
  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (!cell) continue;
      const idx = cell.color === 'w' ? r * 8 + f : (7 - r) * 8 + f;
      const v = VAL[cell.type] + (PST[cell.type] ? PST[cell.type][idx] : 0);
      score += cell.color === 'w' ? v : -v;
    }
  }
  return score;
}

/** Side-to-move perspective. */
function evalSide(chess) {
  return chess.turn() === 'w' ? evaluate(chess) : -evaluate(chess);
}

/** chess.js move() argument from a verbose move. */
function moveArg(m) {
  return m.promotion
    ? { from: m.from, to: m.to, promotion: m.promotion }
    : { from: m.from, to: m.to };
}

/** Captures first, by victim value (MVV-LVA-ish) — feeds alpha-beta. */
function orderMoves(moves) {
  moves.sort((a, b) => (VAL[b.captured] || 0) - (VAL[a.captured] || 0));
  return moves;
}

/** Capture-only extension at the horizon to avoid blunders on quiet leaves. */
function quiesce(chess, alpha, beta, ply, qdepth) {
  if (expired()) return 0;
  const stand = evalSide(chess);
  if (qdepth <= 0) return stand;
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  const caps = orderMoves(chess.moves({ verbose: true }).filter((m) => m.captured));
  for (const m of caps) {
    chess.move(moveArg(m));
    const score = -quiesce(chess, -beta, -alpha, ply + 1, qdepth - 1);
    chess.undo();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

// Search-time budget state: hard levels stop mid-depth and keep the last
// completed one instead of blowing up in sharp positions.
const state = { deadline: Infinity, aborted: false };

function expired() {
  if (!state.aborted && Date.now() > state.deadline) state.aborted = true;
  return state.aborted;
}

function negamax(chess, depth, alpha, beta, ply) {
  if (expired()) return 0;
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return chess.inCheck() ? -MATE + ply : 0;
  if (depth <= 0) return quiesce(chess, alpha, beta, ply, 4);
  orderMoves(moves);
  let best = -Infinity;
  for (const m of moves) {
    chess.move(moveArg(m));
    const score = -negamax(chess, depth - 1, -beta, -alpha, ply + 1);
    chess.undo();
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** One root ply at the given depth; null if the time budget cut it short. */
function rootSearch(chess, moves, depth) {
  orderMoves(moves);
  let best = -Infinity;
  let bestMoves = [];
  let alpha = -Infinity;
  for (const m of moves) {
    chess.move(moveArg(m));
    const score = -negamax(chess, depth - 1, -Infinity, -alpha, 1);
    chess.undo();
    if (state.aborted) return null;
    if (score > best) {
      best = score;
      bestMoves = [m];
    } else if (score === best) {
      bestMoves.push(m);
    }
    if (score > alpha) alpha = score;
  }
  return { score: best, moves: bestMoves };
}

/**
 * Best move for the side to move in `fen` at the given level.
 * easy = random; medium = depth 2; hard = iterative 2→3 with a time budget.
 * @param {string} fen
 * @param {'easy'|'medium'|'hard'} level
 * @returns {{from: string, to: string, promotion?: string}|null}
 */
export function bestMove(fen, level) {
  const chess = new Chess(fen);
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return null;
  if (level === 'easy') {
    const m = moves[(Math.random() * moves.length) | 0];
    return { from: m.from, to: m.to, promotion: m.promotion };
  }
  state.aborted = false;
  state.deadline = Date.now() + 2500;
  let result = rootSearch(chess, moves, 2);
  if (level === 'hard' && result) {
    state.deadline = Date.now() + 2500;
    state.aborted = false;
    const deeper = rootSearch(chess, moves, 3);
    if (deeper) result = deeper;
  }
  if (!result) result = { moves: [moves[0]] };
  const pick = result.moves[(Math.random() * result.moves.length) | 0];
  return { from: pick.from, to: pick.to, promotion: pick.promotion };
}