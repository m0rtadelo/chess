import * as THREE from 'three';
import { Chess } from 'chess.js';
import { spawnPiece } from './pieces.js';
import { requestMove } from './ai.js';

const FILES = 'abcdefgh';
/** chess.js single-letter type -> template name. */
const LETTER = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** Square name from file/rank indices (0-based). */
const sq = (f, r) => FILES[f] + (r + 1);

/** Board-space center of a square name. */
function pos(s) {
  const f = s.charCodeAt(0) - 97;
  const r = parseInt(s[1], 10) - 1;
  return new THREE.Vector3(f - 3.5, 0, 3.5 - r);
}

export class Game {
  /**
   * @param {{scene: THREE.Scene, camera: THREE.Camera, renderer: THREE.WebGLRenderer, plane: THREE.Mesh}} ctx
   * @param {Record<string, THREE.Object3D>} templates
   * @param {HTMLElement} hud
   * @param {{mode?: 'pvp'|'cpu', humanColor?: 'w'|'b', level?: 'easy'|'medium'|'hard'}} opts
   */
  constructor(ctx, templates, hud, opts = {}) {
    this.ctx = ctx;
    this.templates = templates;
    this.hud = hud;
    this.mode = opts.mode || 'pvp';
    this.humanColor = opts.humanColor || 'w';
    this.level = opts.level || 'medium';
    this.cpuColor = this.mode === 'cpu' ? (this.humanColor === 'w' ? 'b' : 'w') : null;
    this.cpuThinking = false;
    this.chess = new Chess();
    this.pieces = new Map(); // square -> mesh group
    this.selected = null;
    this.legalTargets = new Set();
    this.hints = new THREE.Group();
    ctx.scene.add(this.hints);
    this.anims = [];
    this.moveSeq = 0;
    this.ray = new THREE.Raycaster();
    this.pendingPromotion = null;
    this.promoEl = document.getElementById('promo');
    this.promoTitle = document.getElementById('promo-title');
    this.promoEl.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => this.choosePromotion(b.dataset.piece))
    );
    this.promoEl.addEventListener('click', (e) => {
      if (e.target === this.promoEl) this.cancelPromotion();
    });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.cancelPromotion();
    });
    this.setupInitial();
    this.bindPointer();
    this.updateHud();
    this.maybeCpuMove();
  }

  /** True when clicks should be ignored (CPU mode, not the human's turn). */
  get inputLocked() {
    return this.mode === 'cpu' && (this.chess.turn() !== this.humanColor || this.cpuThinking);
  }

  /** Schedule the CPU move when it is its turn and the game is live. */
  maybeCpuMove() {
    if (this.mode !== 'cpu' || this.cpuThinking) return;
    if (this.chess.isGameOver() || this.chess.turn() !== this.cpuColor) return;
    this.cpuThinking = true;
    this.updateHud();
    requestMove(this.chess.fen(), this.level).then((mv) => {
      this.cpuThinking = false;
      if (mv && !this.chess.isGameOver()) this.doMove(mv.from, mv.to, mv.promotion);
      else this.updateHud();
    });
  }

  /** Place the 32 starting pieces from chess.board(). */
  setupInitial() {
    this.chess.board().forEach((row, i) => {
      row.forEach((cell, f) => {
        if (!cell) return;
        this.addPiece(LETTER[cell.type], cell.color, sq(f, 7 - i));
      });
    });
  }

  /**
   * Spawn a piece mesh at a square and track it.
   * @param {boolean} animate slide-in (unused, kept for API symmetry)
   */
  addPiece(type, color, square) {
    const mesh = spawnPiece(this.templates, type, color);
    mesh.position.copy(pos(square));
    mesh.userData.square = square;
    mesh.userData.color = color;
    this.ctx.scene.add(mesh);
    this.pieces.set(square, mesh);
    return mesh;
  }

  bindPointer() {
    const el = this.ctx.renderer.domElement;
    let down = null;
    el.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
    el.addEventListener('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) {
        this.handleClick(e);
      }
      down = null;
    });
  }

  /** Resolve the pointer ray to a square name, or null. */
  squareAt(e) {
    const ndc = new THREE.Vector2(
      (e.clientX / innerWidth) * 2 - 1,
      -(e.clientY / innerHeight) * 2 + 1
    );
    this.ray.setFromCamera(ndc, this.ctx.camera);
    const hits = this.ray.intersectObjects(
      [...this.pieces.values(), this.hints, this.ctx.plane],
      true
    );
    if (!hits.length) return null;
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.square) o = o.parent;
      if (o) return o.userData.square;
    }
    const p = hits[0].point;
    const f = Math.floor(p.x + 4);
    const r = Math.floor(4 - p.z);
    if (f < 0 || f > 7 || r < 0 || r > 7) return null;
    return sq(f, r);
  }

  /** Click entry point: select own piece, move to hinted square, or deselect. */
  trySquare(square) {
    if (!square || this.inputLocked) return;
    if (this.selected && this.legalTargets.has(square)) {
      // Pawn reaching the last rank: ask which piece to promote to.
      const promo = this.chess
        .moves({ square: this.selected, verbose: true })
        .find((m) => m.to === square && m.promotion);
      if (promo) this.askPromotion(this.selected, square);
      else this.doMove(this.selected, square);
      return;
    }
    const piece = this.pieces.get(square);
    if (piece && this.chess.turn() === piece.userData.color) {
      this.select(square);
      return;
    }
    this.clearSelection();
  }

  handleClick(e) {
    this.trySquare(this.squareAt(e));
  }

  /** Highlight a piece and its legal destinations. */
  select(square) {
    this.clearSelection();
    this.selected = square;
    this.legalTargets = new Set();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.035, 12, 40),
      new THREE.MeshBasicMaterial({ color: 0xffc857 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos(square)).setY(0.03);
    this.hints.add(ring);
    for (const m of this.chess.moves({ square, verbose: true })) {
      this.legalTargets.add(m.to);
      const cap = !!m.captured;
      const dot = new THREE.Mesh(
        new THREE.CylinderGeometry(cap ? 0.4 : 0.12, cap ? 0.4 : 0.12, 0.05, 24),
        new THREE.MeshBasicMaterial({ color: cap ? 0xd4553a : 0x7fb069, transparent: true, opacity: 0.85 })
      );
      dot.position.copy(pos(m.to)).setY(0.03);
      dot.userData.square = m.to;
      this.hints.add(dot);
    }
  }

  clearSelection() {
    this.selected = null;
    this.legalTargets = new Set();
    this.hints.clear();
  }

  /** A pawn move to the last rank: open the piece selector. */
  askPromotion(from, to) {
    this.pendingPromotion = { from, to };
    const color = this.pieces.get(from).userData.color;
    this.promoTitle.textContent = color === 'w' ? 'White promotion' : 'Black promotion';
    this.promoEl.classList.remove('hidden');
  }

  /** Player picked a promotion piece: apply the move. */
  choosePromotion(piece) {
    if (!this.pendingPromotion) return;
    const { from, to } = this.pendingPromotion;
    this.pendingPromotion = null;
    this.promoEl.classList.add('hidden');
    this.doMove(from, to, piece);
  }

  /** Dismiss the selector without moving (Esc or backdrop click). */
  cancelPromotion() {
    if (!this.pendingPromotion) return;
    this.pendingPromotion = null;
    this.promoEl.classList.add('hidden');
    this.clearSelection();
  }

  /** Apply a move to chess.js and the scene, with animation. */
  doMove(from, to, promotion) {
    const mv = this.chess.move(promotion ? { from, to, promotion } : { from, to });
    if (!mv) return;
    let mesh = this.pieces.get(from);
    this.pieces.delete(from);

    // Captured piece: en passant pawn sits beside the destination.
    const capSq = mv.flags.includes('e') ? to[0] + from[1] : mv.captured ? to : null;
    if (capSq) {
      const cap = this.pieces.get(capSq);
      if (cap) {
        this.ctx.scene.remove(cap);
        this.pieces.delete(capSq);
      }
    }

    // Castling: slide the rook along too.
    if (mv.flags.includes('k') || mv.flags.includes('q')) {
      const rank = from[1];
      const rFrom = (mv.flags.includes('k') ? 'h' : 'a') + rank;
      const rTo = (mv.flags.includes('k') ? 'f' : 'd') + rank;
      const rook = this.pieces.get(rFrom);
      this.pieces.delete(rFrom);
      this.pieces.set(rTo, rook);
      rook.userData.square = rTo;
      this.animate(rook, pos(rTo));
    }

    // Promotion: swap the pawn mesh for a queen of the same side.
    if (mv.promotion) {
      this.ctx.scene.remove(mesh);
      mesh = this.addPiece(LETTER[mv.promotion], mv.color, to);
    } else {
      this.pieces.set(to, mesh);
      mesh.userData.square = to;
    }

    this.clearSelection();
    this.updateHud();
    // 2-player mode: once the piece lands, glide the camera to its side.
    this.moveSeq++;
    const seq = this.moveSeq;
    const turn = this.chess.turn();
    this.animate(mesh, pos(to), () => {
      if (seq === this.moveSeq && this.mode === 'pvp') this.ctx.flyTo(turn);
    });
    this.maybeCpuMove();
  }

  /** Slide (with a small hop) a piece to a board position. */
  animate(mesh, to, onDone) {
    this.anims.push({
      mesh,
      from: mesh.position.clone(),
      to,
      start: performance.now(),
      dur: 300,
      onDone,
    });
  }

  /** Advance in-flight animations; fire onDone when one lands. */
  update(now) {
    this.anims = this.anims.filter((a) => {
      const t = Math.min((now - a.start) / a.dur, 1);
      const k = t * t * (3 - 2 * t);
      a.mesh.position.lerpVectors(a.from, a.to, k);
      a.mesh.position.y = Math.sin(Math.PI * t) * 0.35;
      if (t >= 1) {
        if (a.onDone) a.onDone();
        return false;
      }
      return true;
    });
  }

  updateHud() {
    if (this.cpuThinking) {
      this.hud.textContent = 'CPU thinking…';
      return;
    }
    const side = this.chess.turn() === 'w' ? 'White' : 'Black';
    let status = 'to move';
    if (this.chess.isCheckmate()) status = `checkmate — ${side === 'White' ? 'Black' : 'White'} wins`;
    else if (this.chess.isStalemate()) status = 'stalemate';
    else if (this.chess.isDraw()) status = 'draw';
    else if (this.chess.inCheck()) status = 'check!';
    this.hud.textContent = `${side} ${status}`;
  }
}