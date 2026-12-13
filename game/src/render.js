// render.js — draws the ASCII pass on canvas: terrain, region labels, intent tiles, beasts, @.
import { MAP, PALETTE, PLAYER, TILE_COLORS } from './config.js';
import { hasGear, tileAt } from './rules.js';
import { regionAt } from './world.js';

export const TILE = { w: 12, h: 19 };
const REGION_TINT = ['#10182b', '#121a2e', '#10182b', '#131b30', '#16233c', '#182238', '#121a2e', '#10182b', '#1a2440'];

/** Sight range: the trail map (terrain) is known, but beasts hide — badly so in a blizzard. */
export function sightRange(state) {
  const region = regionAt(state.player.x, state.player.y);
  if (state.world.blizzardRegions.has(region.n) && !hasGear(state, 'lantern')) return 5;
  return PLAYER.sight;
}

function glyph(ctx, char, x, y, color, font = 'bold 16px ui-monospace, Menlo, Consolas, monospace') {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(char, x * TILE.w + TILE.w / 2, y * TILE.h + TILE.h / 2 + 1);
}

/** Draw the whole nine-region pass, readable at a glance, with danger telegraphed in red. */
export function renderMap(ctx, state) {
  const { world, player } = state;
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, MAP.width * TILE.w, MAP.height * TILE.h);

  for (let y = 0; y < MAP.height; y++) for (let x = 0; x < MAP.width; x++) {
    const region = regionAt(x, y);
    ctx.fillStyle = REGION_TINT[region.n - 1];
    ctx.fillRect(x * TILE.w, y * TILE.h, TILE.w, TILE.h);
    if (world.blizzardRegions.has(region.n)) { ctx.fillStyle = 'rgba(190,215,255,0.10)'; ctx.fillRect(x * TILE.w, y * TILE.h, TILE.w, TILE.h); }
    const tile = tileAt(state, x, y);
    if (tile !== '.' && tile !== ',') glyph(ctx, tile === 'X' ? 'X' : tile, x, y, TILE_COLORS[tile] || PALETTE.snow);
    else if (tile === ',') glyph(ctx, '·', x, y, '#a9bde0', 'bold 14px ui-monospace, monospace');
    else glyph(ctx, '·', x, y, '#3d4c6b', '12px ui-monospace, monospace');
  }

  // Region frames and numbers so the nine regions read instantly.
  ctx.strokeStyle = 'rgba(120,150,210,0.35)'; ctx.lineWidth = 1;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(i * MAP.regionW * TILE.w, 0); ctx.lineTo(i * MAP.regionW * TILE.w, MAP.height * TILE.h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * MAP.regionH * TILE.h); ctx.lineTo(MAP.width * TILE.w, i * MAP.regionH * TILE.h); ctx.stroke();
  }
  world.bounds.forEach((b, i) => {
    ctx.font = 'bold 11px ui-monospace, monospace'; ctx.fillStyle = '#cfe0ff'; ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}`, b.x0 * TILE.w + 3, b.y0 * TILE.h + 8);
  });

  // Pickups, gear and the quest target are marked on the trail map.
  for (const pickup of world.pickups) if (!pickup.taken) glyph(ctx, pickup.glyph, pickup.x, pickup.y, pickup.kind === 'ration' ? PALETTE.good : '#d8c9a3');
  for (const item of world.gearItems) if (!item.taken) {
    ctx.fillStyle = 'rgba(242,201,76,0.25)'; ctx.fillRect(item.x * TILE.w, item.y * TILE.h, TILE.w, TILE.h);
    glyph(ctx, item.glyph, item.x, item.y, PALETTE.gear);
  }
  if (!state.objectiveDone && world.quest.id !== 'beast') glyph(ctx, world.target.glyph, world.target.x, world.target.y, PALETTE.quest, 'bold 19px ui-monospace, monospace');

  // Telegraphed intent: red tiles with ! — where the beast will strike next turn.
  for (const enemy of world.enemies) {
    if (enemy.hp <= 0) continue;
    for (const [x, y] of enemy.intentTiles) {
      ctx.fillStyle = 'rgba(255,60,40,0.70)'; ctx.fillRect(x * TILE.w, y * TILE.h, TILE.w, TILE.h);
      glyph(ctx, '!', x, y, '#fff', 'bold 14px ui-monospace, monospace');
    }
  }

  const sight = sightRange(state);
  for (const enemy of world.enemies) {
    if (enemy.hp <= 0) continue;
    const seen = Math.max(Math.abs(enemy.x - player.x), Math.abs(enemy.y - player.y)) <= sight || enemy.intent;
    if (!seen) continue;
    ctx.fillStyle = enemy.stunned > 0 ? 'rgba(126,226,160,0.35)' : 'rgba(255,107,94,0.22)';
    ctx.fillRect(enemy.x * TILE.w, enemy.y * TILE.h, TILE.w, TILE.h);
    glyph(ctx, enemy.glyph, enemy.x, enemy.y, enemy.kind === 'yeti' ? '#ffffff' : PALETTE.enemy, enemy.kind === 'yeti' ? 'bold 19px ui-monospace, monospace' : undefined);
    if (enemy.stunned > 0) glyph(ctx, 'z', enemy.x, enemy.y - 0.55, PALETTE.good, 'bold 10px ui-monospace, monospace');
  }

  ctx.fillStyle = 'rgba(255,224,102,0.55)';
  ctx.fillRect(player.x * TILE.w - 1, player.y * TILE.h - 1, TILE.w + 2, TILE.h + 2);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
  ctx.strokeRect(player.x * TILE.w - 1, player.y * TILE.h - 1, TILE.w + 2, TILE.h + 2);
  glyph(ctx, '@', player.x, player.y, PALETTE.player, 'bold 19px ui-monospace, monospace');

  if (state.banner && state.turn <= state.banner.untilTurn) drawBanner(ctx, state.banner.title, state.banner.notes);
  if (state.help) drawBanner(ctx, 'HOW TO PLAY', [
    'Cross Regions 1→9, do the one quest, then return to < in Region 1.',
    'Beasts telegraph intent with red ! tiles a turn ahead: sidestep, brace (B),',
    'throw a stone (F), shove (Shift+move) onto ice/rock, or eat (R).',
    'Pack holds 2 of 3 gear: Ice Spikes, Storm Lantern, Rope & Pitons.',
    'The clue stone (?) in Region 2 always tells the truth. Death ends the run.',
  ]);
  if (state.phase !== 'play') {
    drawBanner(ctx, state.phase === 'won' ? 'HOME — THE MOUNTAIN LETS YOU GO' : 'DEAD — THE MOUNTAIN KEEPS YOU',
      ['Outcome and stats are in the panel. Press N for a new seed.']);
  }
}

function drawBanner(ctx, title, lines) {
  const w = MAP.width * TILE.w, h = MAP.height * TILE.h;
  const boxW = Math.min(w - 60, 700), boxH = 64 + lines.length * 22;
  const x = (w - boxW) / 2, y = 26;
  ctx.fillStyle = 'rgba(10,14,26,0.93)'; ctx.fillRect(x, y, boxW, boxH);
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 2; ctx.strokeRect(x, y, boxW, boxH);
  ctx.textAlign = 'center'; ctx.fillStyle = PALETTE.gold;
  ctx.font = 'bold 21px ui-monospace, monospace'; ctx.fillText(title, w / 2, y + 30);
  ctx.font = '15px ui-monospace, monospace'; ctx.fillStyle = PALETTE.text;
  lines.forEach((line, i) => ctx.fillText(line, w / 2, y + 60 + i * 22));
}
