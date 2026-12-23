import { createScene } from './scene.js';
import { loadTemplates, STYLE_IDS } from './pieces.js';
import { Game } from './game.js';
import * as sfx from './sound.js';

const ctx = createScene(document.getElementById('scene'));

// Preload both piece sets so the style picker updates the backdrop instantly.
const templateCache = {};
await Promise.all(
  STYLE_IDS.map((style) => loadTemplates(style).then((t) => (templateCache[style] = t)))
);

let game = null;
const choice = { mode: 'pvp', side: 'w', level: 'medium', style: 'staunton', palette: 'classic' };

/** Human-readable names for the appearance caption. */
const STYLE_NAMES = { staunton: 'Staunton', modern: 'Modern' };
const PALETTE_NAMES = {
  classic: 'Classic — ivory & onyx',
  gold: 'Gold & obsidian',
  emerald: 'Emerald & pearl',
  sapphire: 'Sapphire & amber',
  crimson: 'Crimson & ivory',
};

/** Show the current style + palette pick under the appearance row. */
function syncCaption() {
  document.getElementById('pick-caption').textContent =
    `${STYLE_NAMES[choice.style]} · ${PALETTE_NAMES[choice.palette]}`;
}

/** Placeholder game used as the backdrop behind the menu. */
let attractGame = new Game(ctx, templateCache[choice.style], document.getElementById('hud'), {
  mode: 'pvp',
  humanColor: 'w',
  style: choice.style,
  entrance: false,
});

/** Swap the backdrop group for the chosen style (menu live preview). */
function restartAttract() {
  attractGame.dispose();
  attractGame = new Game(ctx, templateCache[choice.style], document.getElementById('hud'), {
    mode: 'pvp',
    humanColor: 'w',
    style: choice.style,
    palette: choice.palette,
    entrance: false,
  });
}

// --- Sound toggle ---
const muteBtn = document.getElementById('mute');
function syncMuteBtn() {
  muteBtn.classList.toggle('muted', sfx.getMuted());
}
muteBtn.addEventListener('click', () => {
  sfx.setMuted(!sfx.getMuted());
  syncMuteBtn();
  if (!sfx.getMuted()) sfx.click();
});
syncMuteBtn();

// --- Fullscreen toggle ---
const fsBtn = document.getElementById('fullscreen');
fsBtn.addEventListener('click', () => {
  sfx.click();
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
});
document.addEventListener('fullscreenchange', () => {
  fsBtn.classList.toggle('on', !!document.fullscreenElement);
});

// Soft sounds on every menu button interaction.
document.querySelectorAll('#menu .btn, #menu #start, #menu .swatch, .pill-btn, #promo-buttons button').forEach((b) => {
  b.addEventListener('mouseenter', () => sfx.hover());
});

// --- Start menu ---
const menu = document.getElementById('menu');

// Gentle drift behind the menu so the scene feels alive.
ctx.setAutoRotate(true);

/** Toggle the .sel class on a button row and record the choice. */
function pick(rowId, attr, key, onChange) {
  document.querySelectorAll(`#${rowId} button`).forEach((b) => {
    b.addEventListener('click', () => {
      choice[key] = b.dataset[attr];
      document
        .querySelectorAll(`#${rowId} button`)
        .forEach((o) => o.classList.toggle('sel', o === b));
      sfx.click();
      syncMenu();
      syncCaption();
      if (onChange) onChange();
    });
  });
}
pick('mode-row', 'mode', 'mode');
pick('style-row', 'style', 'style', restartAttract);
pick('palette-row', 'palette', 'palette', restartAttract);
pick('side-row', 'side', 'side');
pick('level-row', 'level', 'level');

/** Side/difficulty rows only make sense against the CPU. */
function syncMenu() {
  const cpu = choice.mode === 'cpu';
  document.getElementById('side-row').classList.toggle('hidden', !cpu);
  document.getElementById('level-row').classList.toggle('hidden', !cpu);
  document.getElementById('side-label').classList.toggle('hidden', !cpu);
  document.getElementById('level-label').classList.toggle('hidden', !cpu);
}
syncMenu();
syncCaption();

document.getElementById('start').addEventListener('click', () => {
  sfx.start();
  sfx.startAmbient();
  const human =
    choice.side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice.side;
  // Glide from the menu orbit to the player's side.
  ctx.setAutoRotate(false);
  ctx.orientFor(human);
  if (attractGame) {
    attractGame.dispose();
    attractGame = null;
  }
  game = new Game(ctx, templateCache[choice.style], document.getElementById('hud'), {
    mode: choice.mode,
    humanColor: human,
    level: choice.level,
    style: choice.style,
    palette: choice.palette,
  });
  ctx.flyTo(human, 1100);
  // Debug/test hook for smoke tests.
  window.__game = game;
  menu.classList.add('hidden');
  document.getElementById('hud').classList.add('on');
});

document.getElementById('reset').addEventListener('click', () => {
  sfx.click();
  sfx.stopAmbient();
  location.reload();
});

// --- Render loop ---
function loop(now) {
  if (game) game.update(now);
  else if (attractGame) attractGame.update(now);
  ctx.render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
