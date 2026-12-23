import { createScene } from './scene.js';
import { loadTemplates } from './pieces.js';
import { Game } from './game.js';
import * as sfx from './sound.js';

const ctx = createScene(document.getElementById('scene'));
const templates = await loadTemplates();

let game = null;
let attractGame = new Game(ctx, templates, document.getElementById('hud'), {
  mode: 'pvp',
  humanColor: 'w',
  entrance: false,
});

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

// Soft sounds on every menu button interaction.
document.querySelectorAll('#menu .btn, #menu #start, .pill-btn, #promo-buttons button').forEach((b) => {
  b.addEventListener('mouseenter', () => sfx.hover());
});

// --- Start menu ---
const menu = document.getElementById('menu');
const choice = { mode: 'pvp', side: 'w', level: 'medium' };

// Gentle drift behind the menu so the scene feels alive.
ctx.setAutoRotate(true);

/** Toggle the .sel class on a button row and record the choice. */
function pick(rowId, attr, key) {
  document.querySelectorAll(`#${rowId} button`).forEach((b) => {
    b.addEventListener('click', () => {
      choice[key] = b.dataset[attr];
      document
        .querySelectorAll(`#${rowId} button`)
        .forEach((o) => o.classList.toggle('sel', o === b));
      sfx.click();
      syncMenu();
    });
  });
}
pick('mode-row', 'mode', 'mode');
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
  game = new Game(ctx, templates, document.getElementById('hud'), {
    mode: choice.mode,
    humanColor: human,
    level: choice.level,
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
