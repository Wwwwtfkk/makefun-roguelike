// world.js — generates the seeded nine-region mountain pass and how it changes on the way back.
import { ENEMIES, GEAR, MAP, QUESTS, REGIONS } from './config.js';
import { createRandom, hashSeed } from './random.js';

export const key = (x, y) => `${x},${y}`;
export const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP.width && y < MAP.height;

/** Which of the nine regions a tile belongs to. */
export function regionAt(x, y) {
  const col = Math.min(2, Math.max(0, Math.floor(x / MAP.regionW)));
  const row = Math.min(2, Math.max(0, Math.floor(y / MAP.regionH)));
  return REGIONS.find((r) => r.col === col && r.row === row);
}

function regionBounds(region) {
  return {
    x0: region.col * MAP.regionW, y0: region.row * MAP.regionH,
    x1: region.col * MAP.regionW + MAP.regionW - 1, y1: region.row * MAP.regionH + MAP.regionH - 1,
    cx: region.col * MAP.regionW + Math.floor(MAP.regionW / 2),
    cy: region.row * MAP.regionH + Math.floor(MAP.regionH / 2),
  };
}

const THEME_SCATTER = {
  pines: [['T', 0.16], ['^', 0.03]], ford: [['T', 0.06], ['~', 0.10], ['^', 0.03]],
  ledges: [['^', 0.14], ['T', 0.04]], wolves: [['T', 0.12], ['^', 0.05]],
  ice: [['*', 0.30], ['^', 0.05]], blizzard: [[':', 0.22], ['T', 0.05], ['^', 0.04]],
  chasm: [['^', 0.10], ['T', 0.03]], steps: [['^', 0.08], ['T', 0.05], ['*', 0.06]],
  summit: [['^', 0.10], ['*', 0.08], [':', 0.06]],
};

function makeEnemy(kind, x, y, id) {
  const base = ENEMIES[kind];
  return { id, kind, glyph: base.glyph, name: base.name, x, y, hp: base.hp, maxHp: base.hp,
    dmg: base.dmg, intent: null, intentTiles: [], stunned: 0, awake: false, homeX: x, homeY: y, cooldown: 0 };
}

/**
 * Build the whole pass from a seed: nine connected regions, exactly one quest,
 * a true clue stone, three pieces of gating gear and the beasts that guard them.
 */
export function generateWorld(seed) {
  const rng = createRandom(seed);
  const quest = QUESTS[hashSeed(seed) % QUESTS.length];
  const tiles = Array.from({ length: MAP.height }, () => Array(MAP.width).fill('#'));
  const bounds = REGIONS.map(regionBounds);

  // Carve each region, scatter its theme, then cut a readable trail cross through it.
  REGIONS.forEach((region, i) => {
    const b = bounds[i];
    // Open pass, not nine boxes: regions share edges and read by tint, frame and number.
    for (let y = Math.max(1, b.y0); y <= Math.min(MAP.height - 2, b.y1); y++)
    for (let x = Math.max(1, b.x0); x <= Math.min(MAP.width - 2, b.x1); x++) {
      tiles[y][x] = rng.chance(0.5) ? '.' : ',';
      for (const [glyph, p] of THEME_SCATTER[region.theme]) if (rng.chance(p)) tiles[y][x] = glyph;
    }
    for (let x = Math.max(1, b.x0); x <= Math.min(MAP.width - 2, b.x1); x++) tiles[b.cy][x] = ',';
    for (let y = Math.max(1, b.y0); y <= Math.min(MAP.height - 2, b.y1); y++) tiles[y][b.cx] = ',';
  });

  // Connect region 1->2->...->9 with L-shaped trails; remember each link for the return journey.
  const connections = [];
  for (let i = 0; i < 8; i++) {
    const a = bounds[i], b = bounds[i + 1], path = [];
    let x = a.cx, y = a.cy;
    while (x !== b.cx) { x += Math.sign(b.cx - x); tiles[y][x] = ','; path.push([x, y]); }
    while (y !== b.cy) { y += Math.sign(b.cy - y); tiles[y][x] = ','; path.push([x, y]); }
    connections.push({ from: i + 1, to: i + 2, path });
  }

  // Region borders are rock walls with wide trail openings only between consecutive
  // regions (1-2-...-9), so the ice, blizzard and chasm gates cannot be walked around.
  for (let y = 1; y < MAP.height - 1; y++) { tiles[y][MAP.regionW] = '#'; tiles[y][MAP.regionW * 2] = '#'; }
  for (let x = 1; x < MAP.width - 1; x++) { tiles[MAP.regionH][x] = '#'; tiles[MAP.regionH * 2][x] = '#'; }
  for (let i = 0; i < 8; i++) {
    const a = bounds[i], b = bounds[i + 1];
    if (a.cy === b.cy) { const x = Math.max(a.x0, b.x0); for (let dy = -1; dy <= 1; dy++) tiles[a.cy + dy][x] = ','; }
    else { const y = Math.max(a.y0, b.y0); for (let dx = -1; dx <= 1; dx++) tiles[y][a.cx + dx] = ','; }
  }

  const set = (x, y, glyph) => { tiles[y][x] = glyph; };
  const b1 = bounds[0], b2 = bounds[1], b5 = bounds[4], b7 = bounds[6], b9 = bounds[8];

  // Trailhead exit, clue stone, campfires.
  const start = { x: b1.x0 + 3, y: b1.cy };
  const exit = { x: b1.x0 + 1, y: b1.cy };
  set(exit.x, exit.y, '<');
  const cluePos = { x: b2.cx - 3, y: b2.cy };
  set(cluePos.x, cluePos.y, '?');
  set(bounds[2].cx + 2, bounds[2].cy - 1, '+');
  set(bounds[5].cx - 2, bounds[5].cy + 1, '+');
  set(bounds[7].cx, bounds[7].cy + 2, '+');

  // Gear gates: an ice band in Region 5, a broken chasm bridge in Region 7 (ledge detour below).
  for (let y = b5.y0 + 1; y < b5.y1; y++) { set(b5.cx - 1, y, '*'); set(b5.cx, y, '*'); set(b5.cx + 1, y, '*'); } // inside Region 5 only: never breaches the border wall
  for (let y = Math.max(1, b7.y0); y <= Math.min(MAP.height - 2, b7.y1); y++) set(b7.cx, y, 'X');
  set(b7.cx, b7.cy, '='); set(b7.cx, b7.cy - 1, 'X'); // the broken span: rope crosses, otherwise detour
  tiles[b7.cy][b7.cx] = 'X';
  for (let x = b7.x0 + 1; x < b7.x1; x++) if (tiles[b7.y1 - 1][x] === 'X') tiles[b7.y1 - 1][x] = ',';
  tiles[b7.y1 - 1][b7.cx] = ','; // narrow goat ledge under the chasm

  // Shrine platform and quest target in Region 9.
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) set(b9.cx + 4 + dx, b9.cy + dy, '=');
  const target = { x: b9.cx + 4, y: b9.cy, glyph: quest.glyph, name: quest.target, hp: quest.id === 'beast' ? ENEMIES.yeti.hp : 9 };

  // Gear lies before the danger it answers; consumables reward small detours.
  const gearItems = Object.values(GEAR).map((gear, i) => {
    const b = bounds[gear.region - 1];
    return { ...gear, x: b.cx + (i - 1) * 3, y: b.cy - 2, taken: false };
  });
  gearItems.forEach((g) => { tiles[g.y][g.x] = ','; });
  const pickups = [];
  REGIONS.forEach((region, i) => {
    const b = bounds[i];
    pickups.push({ kind: 'ration', glyph: '%', x: b.cx - 5, y: b.cy + 2, taken: false });
    pickups.push({ kind: 'stones', glyph: 'o', x: b.cx + 5, y: b.cy + 2, taken: false });
    tiles[b.cy + 2][b.cx - 5] = ','; tiles[b.cy + 2][b.cx + 5] = ',';
  });

  // Beasts by region: ordinary encounters everywhere, wraiths where the lantern matters.
  const roster = [[], ['crow'], ['goat', 'crow'], ['wolf', 'wolf'], ['wolf', 'goat'],
    ['wraith', 'wolf'], ['goat', 'goat'], ['wraith', 'crow'], quest.id === 'beast' ? ['wolf'] : ['wraith']];
  const enemies = [];
  let id = 1;
  roster.forEach((kinds, i) => {
    const b = bounds[i];
    kinds.forEach((kind, j) => {
      const x = b.cx + (j === 0 ? 6 : -6), y = b.cy + (j === 0 ? -3 : 3);
      tiles[y][x] = ',';
      enemies.push(makeEnemy(kind, x, y, id++));
    });
  });

  return {
    seed: String(seed), quest, tiles, bounds, connections, start, exit, cluePos,
    gearItems, pickups, enemies, target, nextEnemyId: id,
    blizzardRegions: new Set([6]), changed: false, changeNotes: [], bridgeGap: { x: b7.cx, y: b7.cy },
  };
}

/**
 * The pass changed: once the quest is done, an avalanche seals the old 7->6 trail,
 * a new ice bridge forms below it, meltwater floods Region 2, the blizzard moves
 * to Regions 4-5 and wolves migrate to guard the way home. Never a soft-lock:
 * every change leaves a harder, gear-shaped way through.
 */
export function applyReturnChanges(world) {
  if (world.changed) return world.changeNotes;
  world.changed = true;
  const { tiles, bounds } = world;
  const link = world.connections.find((c) => c.from === 6 && c.to === 7);
  const mid = link.path[Math.floor(link.path.length / 2)];
  for (const [x, y] of link.path.slice(Math.floor(link.path.length / 2) - 1, Math.floor(link.path.length / 2) + 2)) {
    tiles[y][x] = 'x'; // avalanche rubble
  }
  // New ice bridge: a frozen crossing through the Region 6/7 border wall, east of the rubble.
  const bridgeX = bounds[5].cx + 7;
  for (let y = MAP.regionH - 3; y <= MAP.regionH + 3; y++) tiles[y][bridgeX] = y === MAP.regionH ? '*' : ',';
  tiles[MAP.regionH][bridgeX - 1] = '*'; tiles[MAP.regionH][bridgeX + 1] = '*';
  // Meltwater flood in Region 2, blizzard moves, wolves migrate home-ward.
  const b2 = bounds[1];
  for (let y = b2.y0 + 1; y < b2.y1; y++) for (let x = b2.x0 + 1; x < b2.x1; x++) {
    if ((x + y) % 3 === 0 && tiles[y][x] !== '?' && tiles[y][x] !== ',') tiles[y][x] = '~';
  }
  for (let x = b2.x0 + 1; x < b2.x1; x += 2) if (tiles[b2.cy + 1][x] === ',') tiles[b2.cy + 1][x] = '~';
  world.blizzardRegions = new Set([4, 5, 6]);
  const b3 = bounds[2], b2b = bounds[1];
  world.enemies.push(makeEnemy('wolf', b3.cx - 4, b3.cy - 2, world.nextEnemyId++));
  world.enemies.push(makeEnemy('wolf', b2b.cx + 6, b2b.cy - 3, world.nextEnemyId++));
  world.changeNotes = [
    'Avalanche: the old Region 7→6 trail is buried under rubble (x).',
    'A new ice bridge (*) formed south of it — Ice Spikes earn their keep.',
    'Meltwater floods Region 2 (~); the blizzard now covers Regions 4–6.',
    'Wolves have migrated down to Regions 2–3, between you and home.',
  ];
  return world.changeNotes;
}
