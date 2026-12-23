import { createScene } from './scene.js';
import { loadTemplates } from './pieces.js';
import { Game } from './game.js';

const ctx = createScene(document.getElementById('scene'));
const templates = await loadTemplates();

let game = null;

// --- Start menu -----------------------------------------------------------
const menu = document.getElementById('menu');
const choice = { mode: 'pvp', side: 'w', level: 'medium' };

/** Toggle the .sel class on a button row and record the choice. */
function pick(rowId, attr, key) {
  document.querySelectorAll(`#${rowId} button`).forEach((b) => {
    b.addEventListener('click', () => {
      choice[key] = b.dataset[attr];
      document
        .querySelectorAll(`#${rowId} button`)
        .forEach((o) => o.classList.toggle('sel', o === b));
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
  const human =
    choice.side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice.side;
  ctx.orientFor(human);
  game = new Game(ctx, templates, document.getElementById('hud'), {
    mode: choice.mode,
    humanColor: human,
    level: choice.level,
  });
  // Debug/test hook for smoke tests.
  window.__game = game;
  menu.classList.add('hidden');
});

document.getElementById('reset').addEventListener('click', () => location.reload());

// --- Render loop -----------------------------------------------------------
function loop(now) {
  if (game) game.update(now);
  ctx.render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);