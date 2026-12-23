import * as THREE from 'three';
import { Chess } from 'chess.js';
import { spawnPiece } from './pieces.js';
import { requestMove } from './ai.js';
import * as sfx from './sound.js';

const FILES = 'abcdefgh';
/** chess.js single-letter type -> template name. */
const LETTER = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
/** Template name -> chess.js single-letter type. */
const LETTER_INV = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };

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
   * @param {{scene: THREE.Scene, camera: THREE.Camera, renderer: THREE.WebGLRenderer, plane: THREE.Mesh, flyTo: (c: string, d?: number) => void}} ctx
   * @param {Record<string, THREE.Object3D>} templates
   * @param {HTMLElement} hud
   * @param {{mode?: 'pvp'|'cpu', humanColor?: 'w'|'b', level?: 'easy'|'medium'|'hard', style?: string, palette?: string}} opts
   */
  constructor(ctx, templates, hud, opts = {}) {
    this._promoButtonHandlers = [];
    this._newGameHandler = null;
    this._promoBackdropHandler = null;
    this._keyHandler = null;
    this._pointerHandlers = [];
    this.ctx = ctx;
    this.templates = templates;
    this.hud = hud;
    this.mode = opts.mode || 'pvp';
    this.humanColor = opts.humanColor || 'w';
    this.level = opts.level || 'medium';
    this.style = opts.style || 'staunton';
    this.palette = opts.palette || 'classic';
    this.cpuColor = this.mode === 'cpu' ? (this.humanColor === 'w' ? 'b' : 'w') : null;
    this.cpuThinking = false;
    this.chess = new Chess();
    this.pieces = new Map(); // square -> mesh group
    this.selected = null;
    this.legalTargets = new Set();
    this.hints = new THREE.Group();
    ctx.scene.add(this.hints);
    this.anims = [];
    this.fx = [];
    this.moveSeq = 0;
    this.ray = new THREE.Raycaster();
    this.pendingPromotion = null;
    this.overShown = false;
    this.promoEl = document.getElementById('promo');
    this.promoTitle = document.getElementById('promo-title');
    this.promoEl.querySelectorAll('button').forEach((b) => {
      const h = () => this.choosePromotion(b.dataset.piece);
      b.addEventListener('click', h);
      this._promoButtonHandlers.push([b, h]);
    });
    this._promoBackdropHandler = (e) => {
      if (e.target === this.promoEl) this.cancelPromotion();
    };
    this.promoEl.addEventListener('click', this._promoBackdropHandler);
    this._keyHandler = (e) => {
      if (e.key === 'Escape') this.cancelPromotion();
    };
    addEventListener('keydown', this._keyHandler);
    this.overEl = document.getElementById('over');
    this.overTitle = document.getElementById('over-title');
    this.overSub = document.getElementById('over-sub');
    this._newGameHandler = () => location.reload();
    if (this.overEl) {
      this.overEl.querySelector('#new-game')?.addEventListener('click', this._newGameHandler);
      this.overEl.classList.remove('show');
    }
    this.promoEl.classList.add('hidden');
    // Pulse ring under the in-check king (hidden until check).
    this.checkRing = new THREE.Mesh(
      new THREE.RingGeometry(0.36, 0.52, 48),
      new THREE.MeshBasicMaterial({ color: 0xff4028, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
    );
    this.checkRing.rotation.x = -Math.PI / 2;
    this.checkRing.position.y = 0.035;
    this.checkRing.visible = false;
    ctx.scene.add(this.checkRing);
    // Warm red floodlight over the checked king for drama.
    this.checkLight = new THREE.PointLight(0xff3a1e, 0, 5.5, 2);
    this.checkLight.position.y = 1.1;
    ctx.scene.add(this.checkLight);
    this.entranceLeft = 0;
    this.setupInitial();
    this.bindPointer();
    this.updateHud();
    if (opts.entrance !== false) {
      this.playEntrance();
      this.maybeCpuMove();
    } else {
      this.entranceLeft = 0;
    }
  }

  /** Detach every listener and remove scene objects this game created. */
  dispose() {
    for (const [b, h] of this._promoButtonHandlers) b.removeEventListener('click', h);
    this._promoButtonHandlers = [];
    if (this._promoBackdropHandler) this.promoEl.removeEventListener('click', this._promoBackdropHandler);
    this._promoBackdropHandler = null;
    if (this._keyHandler) removeEventListener('keydown', this._keyHandler);
    this._keyHandler = null;
    if (this.overEl) {
      const btn = this.overEl.querySelector('#new-game');
      if (btn && this._newGameHandler) btn.removeEventListener('click', this._newGameHandler);
      this.overEl.classList.remove('show');
    }
    this._newGameHandler = null;
    this.promoEl.classList.add('hidden');
    for (const [el, type, h] of this._pointerHandlers) el.removeEventListener(type, h);
    this._pointerHandlers = [];
    for (const [, mesh] of this.pieces) {
      this.ctx.scene.remove(mesh);
    }
    this.pieces.clear();
    this.anims = [];
    this.fx.forEach((f) => {
      this.ctx.scene.remove(f.mesh);
      f.mesh.geometry.dispose();
      f.mesh.material.dispose();
    });
    this.fx = [];
    this.hints.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    this.ctx.scene.remove(this.hints);
    this.checkRing.geometry.dispose();
    this.checkRing.material.dispose();
    this.ctx.scene.remove(this.checkRing);
    this.ctx.scene.remove(this.checkLight);
    this.entranceLeft = 0;
    this.cpuThinking = false;
  }

  /** True when clicks should be ignored (CPU mode, not the human's turn, dealing in progress). */
  get inputLocked() {
    if (this.entranceLeft > 0) return true;
    return this.mode === 'cpu' && (this.chess.turn() !== this.humanColor || this.cpuThinking);
  }

  /** Schedule the CPU move when it is its turn and the game is live. */
  maybeCpuMove() {
    if (this.mode !== 'cpu' || this.cpuThinking) return;
    if (this.entranceLeft > 0) {
      // Still dealing the initial position — retry once the cascade lands.
      setTimeout(() => this.maybeCpuMove(), 250);
      return;
    }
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
   */
  addPiece(type, color, square) {
    const mesh = spawnPiece(this.templates, type, color, this.style, this.palette);
    mesh.position.copy(pos(square));
    mesh.userData.square = square;
    mesh.userData.color = color;
    mesh.userData.type = type;
    mesh.userData.baseScale = mesh.scale.x;
    this.ctx.scene.add(mesh);
    this.pieces.set(square, mesh);
    return mesh;
  }

  /** Staggered drop-in of the initial position (with landing clacks). */
  playEntrance() {
    const entries = [...this.pieces.values()];
    this.entranceLeft = entries.length;
    entries.forEach((mesh, i) => {
      const target = mesh.position.clone();
      mesh.position.set(target.x, 5.6 + Math.random() * 1.4, target.z);
      this.animate(mesh, target, {
        dur: 430,
        delay: 100 + i * 42,
        ease: 'gravity',
        entrance: true,
        onDone: () => sfx.move(),
      });
    });
  }

  bindPointer() {
    const el = this.ctx.renderer.domElement;
    let down = null;
    const onDown = (e) => (down = [e.clientX, e.clientY]);
    const onUp = (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) {
        this.handleClick(e);
      }
      down = null;
    };
    const onMove = (e) => this.updateCursor(e);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointermove', onMove);
    this._pointerHandlers.push([el, 'pointerdown', onDown], [el, 'pointerup', onUp], [el, 'pointermove', onMove]);
  }

  /** Keep the cursor honest over pieces/hinted squares. */
  updateCursor(e) {
    if (this.inputLocked || this.pendingPromotion) {
      this.ctx.renderer.domElement.style.cursor = 'default';
      return;
    }
    const square = this.squareAt(e);
    if (!square) {
      this.ctx.renderer.domElement.style.cursor = 'default';
      return;
    }
    const piece = this.pieces.get(square);
    const own = piece && this.chess.turn() === piece.userData.color;
    this.ctx.renderer.domElement.style.cursor =
      this.legalTargets.has(square) || own ? 'pointer' : 'default';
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
    sfx.select();
    this.selected = square;
    this.legalTargets = new Set();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.035, 12, 40),
      new THREE.MeshBasicMaterial({ color: 0xffc857, transparent: true, opacity: 0.95 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos(square)).setY(0.03);
    ring.userData.pulsing = true;
    this.hints.add(ring);
    for (const m of this.chess.moves({ square, verbose: true })) {
      this.legalTargets.add(m.to);
      const cap = !!m.captured;
      const dot = new THREE.Mesh(
        new THREE.CylinderGeometry(cap ? 0.4 : 0.12, cap ? 0.4 : 0.12, 0.05, 24),
        new THREE.MeshBasicMaterial({
          color: cap ? 0xe05138 : 0x86d167,
          transparent: true,
          opacity: 0.85,
        })
      );
      dot.position.copy(pos(m.to)).setY(0.03);
      dot.userData.square = m.to;
      dot.userData.pulsing = true;
      this.hints.add(dot);
    }
  }

  clearSelection() {
    this.selected = null;
    this.legalTargets = new Set();
    // Dispose hint geometry/materials to avoid leaking on every select.
    this.hints.children.forEach((c) => {
      c.geometry.dispose();
      c.material.dispose();
    });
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
    this.overShown = false;
    this.promoEl.classList.add('hidden');
    this.doMove(from, to, piece);
  }

  /** Dismiss the selector without moving (Esc or backdrop click). */
  cancelPromotion() {
    if (!this.pendingPromotion) return;
    this.pendingPromotion = null;
    this.overShown = false;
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
        this.pieces.delete(capSq);
        this.animate(cap, new THREE.Vector3(cap.position.x, -0.12, cap.position.z), {
          dur: 240,
          shrink: true,
          onDone: () => this.ctx.scene.remove(cap),
        });
        this.spawnShockwave(pos(capSq), 0xffb347);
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
      this.animate(rook, pos(rTo), { dur: 380 });
    }

    // Promotion: swap the pawn mesh for a new piece sliding in from the pawn's square.
    if (mv.promotion) {
      this.ctx.scene.remove(mesh);
      mesh = this.addPiece(LETTER[mv.promotion], mv.color, to);
      mesh.position.copy(pos(from));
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
    const isCastle = mv.flags.includes('k') || mv.flags.includes('q');
    const isCapture = !!mv.captured;
    this.animate(mesh, pos(to), {
      dur: 330,
      onDone: () => {
        if (seq !== this.moveSeq) return;
        if (mv.promotion) sfx.promote();
        else if (isCapture) sfx.capture();
        else if (isCastle) sfx.castle();
        else sfx.move();
        if (this.chess.inCheck()) sfx.check();
        if (seq === this.moveSeq && this.mode === 'pvp') this.ctx.flyTo(turn);
        this.maybeShowOver();
        // Let the CPU reply only once the moved piece has landed, so the two
        // slides never overlap mid-air.
        this.maybeCpuMove();
      },
    });
  }

  /** Expanding gold ring at a square — the capture "shockwave". */
  spawnShockwave(p, color) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.42, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.x, 0.04, p.z);
    this.ctx.scene.add(ring);
    this.fx.push({ mesh: ring, start: performance.now(), dur: 420 });
  }

  /** Slide (with a small hop) a piece to a board position. */
  animate(mesh, to, opts = {}) {
    const dur = opts.dur ?? 300;
    const delay = opts.delay ?? 0;
    this.anims.push({
      mesh,
      from: mesh.position.clone(),
      to: to.clone(),
      start: performance.now() + delay,
      dur,
      onDone: opts.onDone,
      shrink: opts.shrink ?? false,
      ease: opts.ease ?? 'hop',
      entrance: opts.entrance ?? false,
    });
  }

  /** Advance in-flight animations; fire onDone when one lands. */
  update(now) {
    // Piece hops / drops
    this.anims = this.anims.filter((a) => {
      if (now < a.start) return true;
      const t = Math.min((now - a.start) / a.dur, 1);
      if (a.ease === 'gravity') {
        const kx = t * t * (3 - 2 * t);
        a.mesh.position.x = THREE.MathUtils.lerp(a.from.x, a.to.x, kx);
        a.mesh.position.z = THREE.MathUtils.lerp(a.from.z, a.to.z, kx);
        a.mesh.position.y = THREE.MathUtils.lerp(a.from.y, a.to.y, t * t);
      } else {
        const k = t * t * (3 - 2 * t);
        a.mesh.position.lerpVectors(a.from, a.to, k);
        a.mesh.position.y = Math.sin(Math.PI * t) * 0.35;
      }
      if (a.shrink) {
        const s = (a.mesh.userData.baseScale ?? 1) * (1 - t * 0.92);
        a.mesh.scale.setScalar(Math.max(s, 0.001));
      }
      if (t >= 1) {
        if (a.ease === 'gravity') a.mesh.position.copy(a.to);
        if (a.entrance) this.entranceLeft--;
        if (a.onDone) a.onDone();
        return false;
      }
      return true;
    });

    // Capture shockwaves
    this.fx = this.fx.filter((f) => {
      const t = Math.min((now - f.start) / f.dur, 1);
      const s = 0.6 + t * 1.7;
      f.mesh.scale.setScalar(s);
      f.mesh.material.opacity = 0.85 * (1 - t);
      if (t >= 1) {
        this.ctx.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        f.mesh.material.dispose();
        return false;
      }
      return true;
    });

    // Pulse hints
    const pulse = 0.72 + 0.28 * Math.sin(now / 150);
    this.hints.children.forEach((c) => {
      if (c.userData.pulsing) c.material.opacity = pulse;
    });

    // King-in-check ring
    const inCheck = this.chess.inCheck() && !this.chess.isGameOver();
    const ring = this.checkRing;
    if (inCheck) {
      const king = this.findKing(this.chess.turn());
      if (king) {
        ring.visible = true;
        ring.position.set(king.position.x, 0.035, king.position.z);
        ring.material.opacity = 0.62 + 0.34 * Math.sin(now / 150);
        ring.scale.setScalar(1 + 0.09 * Math.sin(now / 150));
        this.checkLight.position.set(king.position.x, 1.25, king.position.z);
        this.checkLight.intensity = 5 + 2.2 * Math.sin(now / 150);
        return;
      }
    }
    ring.visible = false;
    this.checkLight.intensity = 0;
  }

  /** Find the king mesh of a given color, or null. */
  findKing(color) {
    for (const mesh of this.pieces.values()) {
      if (mesh.userData.type === 'king' && mesh.userData.color === color) return mesh;
    }
    return null;
  }

  /** Game-over banner + flourish, once. */
  maybeShowOver() {
    if (this.overShown) return;
    if (!this.chess.isGameOver()) return;
    this.overShown = true;
    const over = this.overEl;
    if (!over) return;
    let title;
    let status;
    if (this.chess.isCheckmate()) {
      const winner = this.chess.turn() === 'w' ? 'Black' : 'White';
      title = 'Checkmate';
      status = `${winner} wins`;
    } else if (this.chess.isStalemate()) {
      title = 'Stalemate';
      status = 'Draw — no legal moves';
    } else if (this.chess.isInsufficientMaterial()) {
      title = 'Insufficient material';
      status = 'Draw';
    } else if (this.chess.isThreefoldRepetition()) {
      title = 'Threefold repetition';
      status = 'Draw';
    } else {
      title = 'Fifty-move rule';
      status = 'Draw';
    }
    this.overTitle.textContent = title;
    this.overSub.textContent = status;
    over.classList.add('show');
    sfx.gameOver();
  }

  updateHud() {
    if (this.cpuThinking) {
      this.hud.className = 'hud-thinking';
      this.hud.innerHTML = '<span class="hud-dot"></span><span>CPU thinking…</span>';
      return;
    }
    const side = this.chess.turn() === 'w' ? 'White' : 'Black';
    let status = 'to move';
    if (this.chess.isCheckmate()) status = `checkmate — ${side === 'White' ? 'Black' : 'White'} wins`;
    else if (this.chess.isStalemate()) status = 'stalemate';
    else if (this.chess.isDraw()) status = 'draw';
    else if (this.chess.inCheck()) status = 'check!';
    const cls = this.chess.inCheck() ? 'check' : this.chess.turn() === 'w' ? 'w' : 'b';
    this.hud.className = 'hud-' + cls;
    this.hud.innerHTML = `<span class="hud-dot"></span><span>${side} ${status}</span>`;
  }
}
