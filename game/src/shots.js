// shots.js — screenshot scenes (?shot=cover|gear|return|end) staged by an autopilot
// that plays the real rules: reads the clue, chooses gear, sidesteps telegraphed
// intents, completes the quest and walks home through the changed pass.
import { act, dist, enemyAt, findPath, lineOfSight, passable } from './rules.js';

function intentDanger(state) {
  const p = state.player;
  return state.world.enemies.some((e) => e.hp > 0 && e.intentTiles.some(([x, y]) => x === p.x && y === p.y));
}

function sidestep(state, tx, ty) {
  const p = state.player;
  const danger = new Set(state.world.enemies.flatMap((e) => e.intentTiles.map(([x, y]) => `${x},${y}`)));
  const options = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = p.x + dx, ny = p.y + dy;
    if (passable(state, nx, ny) && !enemyAt(state, nx, ny) && !danger.has(`${nx},${ny}`)) {
      const tile = state.world.tiles[ny][nx];
      const hazard = tile === '~' || tile === '*' ? 12 : 0;
      const crowded = state.world.enemies.filter((e) => e.hp > 0 && Math.max(Math.abs(e.x - nx), Math.abs(e.y - ny)) <= 2).length * 3;
      options.push([Math.max(Math.abs(tx - nx), Math.abs(ty - ny)) + hazard + crowded, dx, dy]);
    }
  }
  options.sort((a, b) => a[0] - b[0]);
  if (options.length) return act(state, { type: 'move', dx: options[0][1], dy: options[0][2] });
  return act(state, { type: state.player.stamina >= 1 ? 'brace' : 'wait' });
}

/** One autopilot turn toward a tile: heal, dodge intent, fight what blocks, else follow the path. */
export function autopilotStep(state, tx, ty) {
  const p = state.player;
  if (state.phase !== 'play') return false;
  if ((p.hp <= 11 || p.cold >= 7) && p.rations > 0) return act(state, { type: 'ration' });
  const path = findPath(state, tx, ty);
  const danger = new Set(state.world.enemies.flatMap((e) => e.intentTiles.map(([x, y]) => `${x},${y}`)));
  const adjacent = state.world.enemies.find((e) => e.hp > 0 && dist(p, e) <= 1);
  if (intentDanger(state)) {
    const threat = state.world.enemies.filter((e) => e.hp > 0 && e.intent)
      .sort((a, b) => dist(p, a) - dist(p, b))[0];
    if (threat && dist(p, threat) <= 1 && (threat.kind === 'wolf' || threat.kind === 'crow')) {
      return act(state, { type: 'move', dx: Math.sign(threat.x - p.x), dy: Math.sign(threat.y - p.y) });
    }
    // Walking the path already steps off the marked tile: keep going.
    if (path && path.length && !danger.has(`${path[0][0]},${path[0][1]}`) && !adjacent) {
      const [nx, ny] = path[0];
      return act(state, { type: 'move', dx: Math.sign(nx - p.x), dy: Math.sign(ny - p.y) });
    }
    if (threat && threat.kind !== 'goat' && threat.kind !== 'yeti' && p.stones > 0
        && dist(p, threat) <= 5 && lineOfSight(state, p, threat)) {
      return act(state, { type: 'throw' }); // interrupt the intent, then close in
    }
    return sidestep(state, tx, ty);
  }
  if (adjacent) {
    return act(state, { type: 'move', dx: Math.sign(adjacent.x - p.x), dy: Math.sign(adjacent.y - p.y) });
  }
  if (!path || path.length === 0) {
    const dx = Math.sign(tx - p.x), dy = Math.sign(ty - p.y);
    if ((dx || dy) && passable(state, p.x + dx, p.y + dy) && !enemyAt(state, p.x + dx, p.y + dy)) {
      return act(state, { type: 'move', dx, dy });
    }
    return act(state, { type: 'wait' });
  }
  const [nx, ny] = path[0];
  return act(state, { type: 'move', dx: Math.sign(nx - p.x), dy: Math.sign(ny - p.y) });
}

export function walkTo(state, tx, ty, maxSteps = 900) {
  for (let i = 0; i < maxSteps && state.phase === 'play'; i++) {
    if (state.player.x === tx && state.player.y === ty) return true;
    autopilotStep(state, tx, ty);
  }
  return state.player.x === tx && state.player.y === ty;
}

function takeGearById(state, id) {
  const item = state.world.gearItems.find((g) => g.id === id && !g.taken);
  if (!item) return;
  walkTo(state, item.x, item.y);
  act(state, { type: 'take' });
}

/** Finish the quest objective, chasing the Yeti itself on a beast seed. */
export function completeQuest(state) {
  for (let i = 0; i < 16 && !state.objectiveDone && state.phase === 'play'; i++) {
    const yeti = state.world.enemies.find((e) => e.kind === 'yeti' && e.hp > 0);
    const target = yeti || state.world.target;
    walkTo(state, target.x, target.y, 500);
    if (!state.objectiveDone && state.phase === 'play') {
      const p = state.player;
      const dx = Math.sign(target.x - p.x), dy = Math.sign(target.y - p.y);
      if (dx || dy) act(state, { type: 'move', dx, dy });
      else if (yeti) act(state, { type: 'throw' });
    }
  }
  return state.objectiveDone;
}

/** Play the whole run: clue, two gear choices, quest, changed pass, home. */
export function autopilotWin(state) {
  walkTo(state, state.world.cluePos.x, state.world.cluePos.y);
  takeGearById(state, 'spikes');
  takeGearById(state, 'lantern');
  completeQuest(state);
  walkTo(state, state.world.exit.x, state.world.exit.y, 900);
  return state.phase === 'won';
}

/** Stage a named screenshot scene by playing the real game to that moment. */
export function stageShot(name, state) {
  if (name === 'end') { autopilotWin(state); return state; }
  walkTo(state, state.world.cluePos.x, state.world.cluePos.y);
  takeGearById(state, 'spikes');
  takeGearById(state, 'lantern');
  if (name === 'gear') {
    const rope = state.world.gearItems.find((g) => g.id === 'rope');
    walkTo(state, rope.x, rope.y); // pack full: the swap-or-leave choice is on screen
    act(state, { type: 'wait' });
    return state;
  }
  if (name === 'return') {
    completeQuest(state);
    // Walk home as far as the changed Region 7→6 crossing, banner still up.
    const b6 = state.world.bounds[5];
    walkTo(state, b6.cx + 4, b6.cy + 4, 500);
    if (state.banner) state.banner.untilTurn = state.turn + 99;
    return state;
  }
  // cover: an ordinary encounter — stand where a beast's intent is telegraphed on you.
  const beast = state.world.enemies
    .filter((e) => e.hp > 0 && (e.kind === 'goat' || e.kind === 'wolf'))
    .sort((a, b) => dist(state.player, a) - dist(state.player, b))[0];
  if (beast) {
    walkTo(state, beast.x - 2, beast.y, 300);
    for (let i = 0; i < 8 && state.phase === 'play'; i++) {
      const threat = state.world.enemies.find((e) => e.hp > 0 && e.intent);
      if (threat) break;
      const near = state.world.enemies.filter((e) => e.hp > 0).sort((a, b) => dist(state.player, a) - dist(state.player, b))[0];
      if (near && dist(state.player, near) > 1) autopilotStep(state, near.x, near.y);
      else act(state, { type: 'wait' });
    }
  }
  return state;
}
