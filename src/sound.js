/**
 * WebAudio sound engine — all effects are synthesized (no assets).
 * Lazily creates the AudioContext on the first user gesture.
 */

let ctx = null;
let master = null;
let noiseBuffer = null;
let ambientNodes = null;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem('chess3d-muted') === '1';

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.knee.value = 22;
  comp.ratio.value = 8;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(comp);
  // 1s of white noise, reused by every percussive hit.
  const len = ctx.sampleRate * 1;
  noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

function noiseHit({ when = 0, dur = 0.05, freq = 1800, q = 1.4, peak = 0.5, type = 'bandpass' }) {
  if (!ensureCtx()) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t, Math.random() * 0.5, dur + 0.05);
}

function tone({ when = 0, dur = 0.2, from = 440, to = null, type = 'sine', peak = 0.2, attack = 0.006 }) {
  if (!ensureCtx()) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to !== null) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function chord(when, notes, peak, dur, type = 'sine') {
  notes.forEach((n, i) => tone({ when: when + i * 0.05, dur, from: n, type, peak: peak / (1 + i * 0.4) }));
}

/** Piece drop / simple move — short wooden clack. */
export function move() {
  noiseHit({ dur: 0.045, freq: 2100, q: 1.6, peak: 0.5 });
  tone({ dur: 0.1, from: 150, to: 68, type: 'sine', peak: 0.5 });
}

/** Piece capture — heavier thud plus a small metallic ping. */
export function capture() {
  noiseHit({ dur: 0.09, freq: 700, q: 0.9, peak: 0.65, type: 'lowpass' });
  tone({ dur: 0.16, from: 88, to: 42, type: 'sine', peak: 0.75 });
  tone({ dur: 0.05, from: 2350, type: 'triangle', peak: 0.12 });
}

/** Castling — two clacks a hair apart. */
export function castle() {
  move();
  tone({ when: 0.1, dur: 0.1, from: 140, to: 64, type: 'sine', peak: 0.4 });
  noiseHit({ when: 0.1, dur: 0.04, freq: 1900, q: 1.6, peak: 0.35 });
}

/** Check — bright warm chime. */
export function check() {
  tone({ dur: 0.55, from: 1046.5, type: 'sine', peak: 0.22 });
  tone({ when: 0.07, dur: 0.6, from: 1568, type: 'sine', peak: 0.14 });
  noiseHit({ dur: 0.12, freq: 5200, q: 2, peak: 0.05 });
}

/** Promotion — quick rising arpeggio. */
export function promote() {
  chord(0, [659.3, 830.6, 987.8, 1318.5], 0.2, 0.32, 'triangle');
}

/** Game over — low swell with a bell on top. */
export function gameOver() {
  tone({ dur: 2.4, from: 196, type: 'sine', peak: 0.22, attack: 0.35 });
  tone({ when: 0.12, dur: 2.2, from: 246.9, type: 'sine', peak: 0.16, attack: 0.4 });
  tone({ when: 0.35, dur: 1.6, from: 392, type: 'sine', peak: 0.12, attack: 0.05 });
  tone({ when: 0.4, dur: 1.8, from: 1174.7, type: 'sine', peak: 0.09, attack: 0.02 });
}

/** Start / menu confirm — warm chime. */
export function start() {
  tone({ dur: 0.7, from: 523.3, type: 'sine', peak: 0.2 });
  tone({ when: 0.09, dur: 0.7, from: 784, type: 'sine', peak: 0.16 });
  tone({ when: 0.18, dur: 0.9, from: 1046.5, type: 'sine', peak: 0.14 });
}

/** Menu blip — soft tick. */
export function click() {
  tone({ dur: 0.05, from: 780, type: 'sine', peak: 0.1 });
}

/** Selection tick — tiny. */
export function select() {
  tone({ dur: 0.045, from: 1175, type: 'triangle', peak: 0.07 });
}

/** Hover shimmer — very soft. */
export function hover() {
  tone({ dur: 0.035, from: 1568, type: 'sine', peak: 0.035 });
}

/**
 * Very low warm ambient drone (detuned low sines through a slow-breathing
 * filter) once the game starts. Stopped/settled by setMuted().
 */
export function startAmbient() {
  if (!ensureCtx() || ambientNodes) return;
  const t = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  filter.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.055, t + 2.5);
  const o1 = ctx.createOscillator();
  o1.type = 'sine';
  o1.frequency.value = 110;
  const o2 = ctx.createOscillator();
  o2.type = 'sine';
  o2.frequency.value = 164.81;
  o2.detune.value = 6;
  const o3 = ctx.createOscillator();
  o3.type = 'triangle';
  o3.frequency.value = 220.0;
  o3.detune.value = -9;
  const g3 = ctx.createGain();
  g3.gain.value = 0.3;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.055;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 180;
  lfo.connect(lfoGain).connect(filter.frequency);
  o1.connect(filter);
  o2.connect(filter);
  o3.connect(g3).connect(filter);
  filter.connect(g).connect(master);
  o1.start(); o2.start(); o3.start(); lfo.start();
  ambientNodes = { g, o1, o2, o3, lfo };
}

export function stopAmbient() {
  if (!ambientNodes || !ctx) return;
  const t = ctx.currentTime;
  ambientNodes.g.gain.cancelScheduledValues(t);
  ambientNodes.g.gain.setValueAtTime(ambientNodes.g.gain.value, t);
  ambientNodes.g.gain.linearRampToValueAtTime(0, t + 0.8);
  const nodes = ambientNodes;
  setTimeout(() => {
    try { nodes.o1.stop(); nodes.o2.stop(); nodes.o3.stop(); nodes.lfo.stop(); } catch (e) { /* already stopped */ }
  }, 900);
  ambientNodes = null;
}

export function getMuted() {
  return muted;
}

export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('chess3d-muted', m ? '1' : '0'); } catch (e) { /* ignored */ }
  if (!ensureCtx()) return;
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setValueAtTime(master.gain.value, t);
  master.gain.linearRampToValueAtTime(m ? 0 : 0.9, t + 0.25);
}
