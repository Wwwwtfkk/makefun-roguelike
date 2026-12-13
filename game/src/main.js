// main.js — boots When the Mountain Calls, wires input to rules, and paints map + HUD.
import { act, createGame, findPath, log } from './rules.js';
import { renderHud } from './hud.js';
import { TILE, renderMap } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || String(Math.floor(Math.random() * 900000) + 100000);
let state = createGame(seed);
if (params.get('shot')) stageShot(params.get('shot'), state);

const canvas = document.getElementById('map');
const ctx = canvas.getContext('2d');
const elements = {
  title: document.getElementById('title'), subtitle: document.getElementById('subtitle'),
  quest: document.getElementById('quest'), hero: document.getElementById('hero'),
  gear: document.getElementById('gear'), choice: document.getElementById('choice'),
  log: document.getElementById('log'), outcome: document.getElementById('outcome'),
};
const status = document.getElementById('status');

function draw() {
  renderMap(ctx, state);
  renderHud(state, elements);
  status.textContent = state.log[state.log.length - 1] || '';
  // Scale the fixed 1280x720 stage to the window without changing the layout.
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  document.getElementById('app').style.transform = `scale(${scale})`;
}

attachInput((action) => {
  if (action.type === 'help') { state.help = !state.help; draw(); return; }
  if (action.type === 'new-seed') {
    const next = window.prompt('Seed for the next pass (blank = random):', '');
    if (next !== null) location.search = `?seed=${encodeURIComponent(next || Math.floor(Math.random() * 900000) + 100000)}`;
    return;
  }
  state.help = false;
  act(state, action);
  draw();
});

// Mouse: click a tile to take one turn stepping toward it along the safest path.
canvas.addEventListener('click', (event) => {
  const rect = canvas.getBoundingClientRect();
  const tx = Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width / TILE.w);
  const ty = Math.floor(((event.clientY - rect.top) / rect.height) * canvas.height / TILE.h);
  const path = findPath(state, tx, ty);
  if (path && path.length) {
    const [nx, ny] = path[0];
    act(state, { type: 'move', dx: Math.sign(nx - state.player.x), dy: Math.sign(ny - state.player.y) });
  } else log(state, 'No safe path steps that way.');
  draw();
});

window.addEventListener('resize', draw);
draw();
