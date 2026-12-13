// rules.js — turn-based rules: movement, telegraphed enemy intent, gear gates, permadeath.
import { GEAR, MAP, PACK_LIMIT, PLAYER } from './config.js';
import { createRandom } from './random.js';
import { applyReturnChanges, generateWorld, inMap, key, regionAt } from './world.js';

export function createGame(seed) {
  const world = generateWorld(seed);
  const state = {
    seed: String(seed), world, rng: createRandom(`${seed}-play`),
    player: { x: world.start.x, y: world.start.y, hp: PLAYER.hp, maxHp: PLAYER.hp,
      stamina: PLAYER.stamina, maxStamina: PLAYER.stamina, cold: 0,
      stones: PLAYER.stones, rations: PLAYER.rations, gear: [], braced: false },
    turn: 0, phase: 'play', objectiveDone: false, clueRead: false, banner: null, help: false,
    log: [`Seed ${seed} — ${world.quest.verb}: ${world.quest.target}. The trailhead (<) is home.`],
    stats: { kills: 0, damageTaken: 0, gearSwaps: 0, stonesThrown: 0, regionsSeen: new Set([1]) },
  };
  if (world.quest.id === 'beast') {
    world.enemies.push({ id: world.nextEnemyId++, kind: 'yeti', glyph: 'Y', name: 'Summit Yeti',
      x: world.target.x, y: world.target.y, hp: 16, maxHp: 16, dmg: 4, intent: null, intentTiles: [], stunned: 0, awake: false, homeX: world.target.x, homeY: world.target.y, cooldown: 0 });
  }
  return state;
}

export const hasGear = (state, id) => state.player.gear.includes(id);
export const tileAt = (state, x, y) => (inMap(x, y) ? state.world.tiles[y][x] : '#');
export const enemyAt = (state, x, y) => state.world.enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);
export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export function log(state, message) { if (state.log[state.log.length - 1] !== message) state.log.push(message); if (state.log.length > 40) state.log.shift(); }

/** Can the adventurer stand here? Gear opens the broken bridge; the rest is terrain. */
export function passable(state, x, y) {
  if (!inMap(x, y)) return false;
  const tile = tileAt(state, x, y);
  if (tile === 'X') return hasGear(state, 'rope') && x === state.world.bridgeGap.x && y === state.world.bridgeGap.y;
  return !['#', '^', 'T'].includes(tile);
}

function enemyPassable(state, enemy, x, y) {
  if (!inMap(x, y) || enemyAt(state, x, y)) return false;
  const tile = tileAt(state, x, y);
  if (enemy.kind === 'wraith') return tile !== '#' && tile !== '^' && tile !== 'X';
  if (enemy.kind === 'crow') return tile !== '#' && tile !== '^';
  return !['#', '^', 'T', 'X', '~'].includes(tile);
}

export function objectiveText(state) {
  const quest = state.world.quest;
  if (state.phase === 'won') return 'Home. The pass lets you go — this time.';
  if (state.phase === 'dead') return 'The mountain keeps you. Death ends the run.';
  if (state.objectiveDone) return 'Quest done — RETURN to the trailhead (<) in Region 1, through the changed pass.';
  return `${quest.verb}: ${quest.target} at the Summit Shrine (Region 9), then return home.`;
}

function damagePlayer(state, amount, source, attacker = null) {
  const p = state.player;
  let dealt = amount;
  if (p.braced) {
    dealt = Math.max(0, Math.floor(amount / 2));
    log(state, `You brace: ${source} deals ${dealt} instead of ${amount}.`);
    if (attacker && dist(p, attacker) <= 1) damageEnemy(state, attacker, 3, 'Your counter-blow');
  } else log(state, `${source} hits you for ${dealt}.`);
  p.hp -= dealt; state.stats.damageTaken += dealt;
  if (p.hp <= 0) { p.hp = 0; state.phase = 'dead'; log(state, 'You fall in the snow. Death ends the run — no reload, only a new seed.'); }
}

function completeObjective(state) {
  if (state.objectiveDone) return;
  state.objectiveDone = true;
  log(state, state.world.quest.done);
  const notes = applyReturnChanges(state.world);
  state.banner = { title: 'THE PASS HAS CHANGED — now get home', notes, untilTurn: state.turn + 6 };
  notes.forEach((note) => log(state, note));
}

function damageEnemy(state, enemy, amount, source) {
  const bonus = enemy.stunned > 0 ? 2 : 0;
  enemy.hp -= amount + bonus; enemy.awake = true;
  log(state, `${source} hits the ${enemy.name} for ${amount + bonus}${bonus ? ' (stunned — vulnerable!)' : ''}.`);
  if (enemy.kind === 'yeti' && enemy.hp <= 8 && enemy.hp > 0) {
    enemy.hp = 0; log(state, 'Bloodied, the Yeti breaks and flees over the ridge — driven out!');
    completeObjective(state); return;
  }
  if (enemy.hp <= 0) {
    state.stats.kills++;
    log(state, `The ${enemy.name} is defeated.`);
    if (state.rng.chance(0.4)) state.world.pickups.push({ kind: 'ration', glyph: '%', x: enemy.x, y: enemy.y, taken: false });
  }
}

function interactTarget(state) {
  const { quest, target } = state.world;
  if (quest.id === 'relic') { log(state, 'You take the Sun Bell from the shrine.'); completeObjective(state); }
  else if (quest.id === 'curse') {
    target.hp -= 3; log(state, `You strike the Curse Stone (${Math.max(0, target.hp)} strength left).`);
    if (target.hp <= 0) completeObjective(state);
  }
}

function enterTile(state, dx, dy) {
  const p = state.player, tile = tileAt(state, p.x, p.y);
  const region = regionAt(p.x, p.y);
  if (!state.stats.regionsSeen.has(region.n)) {
    state.stats.regionsSeen.add(region.n);
    log(state, `Region ${region.n}/9 — ${region.name}.`);
  }
  if (tile === '?' && !state.clueRead) {
    state.clueRead = true;
    log(state, `TRUE CLUE: ${state.world.quest.clue}`);
    log(state, 'Clue: pack holds 2 of 3 gear — spikes for ice, lantern for blizzard, rope for the chasm.');
  }
  for (const pickup of state.world.pickups) {
    if (!pickup.taken && pickup.x === p.x && pickup.y === p.y) {
      pickup.taken = true;
      if (pickup.kind === 'ration') { p.rations++; log(state, 'Picked up a ration (%). Press R to eat.'); }
      else { p.stones += 2; log(state, 'Picked up 2 throwing stones (o). Press F to throw.'); }
    }
  }
  if (tile === '*' && !hasGear(state, 'spikes')) {
    p.cold += 1;
    let slid = 0;
    while (tileAt(state, p.x, p.y) === '*' && passable(state, p.x + dx, p.y + dy) && !enemyAt(state, p.x + dx, p.y + dy) && slid < 4) {
      p.x += dx; p.y += dy; slid++;
    }
    if (slid) log(state, `Ice! Without Ice Spikes you slide ${slid} tile${slid > 1 ? 's' : ''} and chill (+1 cold).`);
  }
  if (tile === '~') { p.cold += 2; log(state, 'Meltwater soaks your boots (+2 cold). Ice Spikes would keep your footing.'); }
  if (tile === '+') { p.cold = 0; if (p.hp < p.maxHp) { p.hp++; log(state, 'Campfire warmth: cold cleared, +1 HP.'); } }
  if (tile === '<') {
    if (state.objectiveDone) { state.phase = 'won'; log(state, 'You reach the trailhead. The mountain called; you answered — and came home.'); }
    else log(state, 'Home is here, but the quest is not done. The mountain still calls.');
  }
}

function shove(state, enemy, dx, dy) {
  const p = state.player;
  if (p.stamina < 2) { log(state, 'Too winded to shove (needs 2 stamina — wait with .).'); return false; }
  p.stamina -= 2;
  const nx = enemy.x + dx, ny = enemy.y + dy, tile = tileAt(state, nx, ny);
  if (!enemyPassable(state, enemy, nx, ny)) {
    log(state, `You slam the ${enemy.name} into the ${tile === 'T' ? 'pines' : 'rock'} — stunned!`);
    enemy.stunned = 2; damageEnemy(state, enemy, 1, 'The shove');
  } else {
    const fromX = enemy.x, fromY = enemy.y;
    enemy.x = nx; enemy.y = ny; p.x = fromX; p.y = fromY;
    if (tile === '*' || tile === '~') { enemy.stunned = 2; log(state, `Shoved onto ${tile === '*' ? 'ice' : 'meltwater'} — the ${enemy.name} sprawls, stunned!`); damageEnemy(state, enemy, 1, 'The fall'); }
    else log(state, `You shove the ${enemy.name} back and take its ground.`);
    enterTile(state, dx, dy);
  }
  return true;
}

function throwStone(state) {
  const p = state.player;
  if (p.stones <= 0) { log(state, 'No stones left. Find o piles.'); return false; }
  const targets = state.world.enemies.filter((e) => e.hp > 0 && dist(p, e) <= 5 && lineOfSight(state, p, e))
    .sort((a, b) => dist(p, a) - dist(p, b));
  if (!targets.length) { log(state, 'No beast in stone range (5 tiles, clear line).'); return false; }
  p.stones--; state.stats.stonesThrown++;
  const target = targets[0];
  if (target.intent) { log(state, `Your stone interrupts the ${target.name}'s ${target.intent}!`); target.intent = null; target.intentTiles = []; target.stunned = Math.max(target.stunned, 1); }
  damageEnemy(state, target, 2, 'Your stone');
  return true;
}

export function lineOfSight(state, a, b) {
  let x = a.x, y = a.y;
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  for (let i = 1; i < steps; i++) {
    x = Math.round(a.x + ((b.x - a.x) * i) / steps); y = Math.round(a.y + ((b.y - a.y) * i) / steps);
    if (['#', '^', 'T'].includes(tileAt(state, x, y))) return false;
  }
  return true;
}

/** Take gear underfoot, swapping a pack slot when full — the gear decision, made explicit. */
export function takeGear(state, slot = null) {
  const p = state.player;
  const item = state.world.gearItems.find((g) => !g.taken && g.x === p.x && g.y === p.y);
  if (!item) { log(state, 'No gear here to take.'); return false; }
  if (p.gear.length < PACK_LIMIT) {
    p.gear.push(item.id); item.taken = true;
    log(state, `Took ${item.name}. ${GEAR[item.id].line} Pack ${p.gear.length}/${PACK_LIMIT}.`);
    return true;
  }
  if (slot === null || slot < 0 || slot >= p.gear.length) {
    log(state, `Pack full (${PACK_LIMIT}/${PACK_LIMIT}). Press 1 or 2 to swap out that slot for ${item.name}, or walk away.`);
    return false;
  }
  const dropped = p.gear[slot];
  p.gear[slot] = item.id; item.taken = true; state.stats.gearSwaps++;
  state.world.gearItems.push({ ...GEAR[dropped], x: p.x, y: p.y, taken: false });
  log(state, `Swapped ${GEAR[dropped].name} for ${item.name}. The ${GEAR[dropped].name} stays here if you backtrack.`);
  return true;
}

function setIntent(state, enemy) {
  const p = state.player, d = dist(p, enemy);
  enemy.intent = null; enemy.intentTiles = [];
  if (enemy.stunned > 0 || enemy.cooldown > 0 || d > 9) return;
  if (enemy.kind === 'goat' && (enemy.x === p.x || enemy.y === p.y) && d >= 2 && d <= 5 && lineOfSight(state, enemy, p)) {
    enemy.intent = 'charge';
    const dx = Math.sign(p.x - enemy.x), dy = Math.sign(p.y - enemy.y);
    for (let i = 1; i <= d + 1; i++) enemy.intentTiles.push([enemy.x + dx * i, enemy.y + dy * i]);
  } else if (enemy.kind === 'wolf' && d >= 1 && d <= 3) {
    enemy.intent = 'lunge'; enemy.intentTiles = [[p.x, p.y]];
  } else if (enemy.kind === 'crow' && d <= 2) {
    enemy.intent = 'steal'; enemy.intentTiles = [[p.x, p.y]];
  } else if (enemy.kind === 'wraith' && d <= 4) {
    enemy.intent = 'phase'; enemy.intentTiles = [[p.x, p.y]];
  } else if (enemy.kind === 'yeti' && d <= 2) {
    enemy.intent = 'slam'; // a cross of marked snow: a diagonal sidestep escapes it
    enemy.intentTiles = [[p.x, p.y], [p.x + 1, p.y], [p.x - 1, p.y], [p.x, p.y + 1], [p.x, p.y - 1]];
  } else if (d === 1) {
    enemy.intent = enemy.kind === 'crow' ? 'steal' : 'bite'; enemy.intentTiles = [[p.x, p.y]];
  }
}

function resolveIntent(state, enemy) {
  const p = state.player, intent = enemy.intent;
  if (!intent) return;
  enemy.intent = null; enemy.cooldown = 1; // a spent intent leaves a beat to punish it
  const tiles = enemy.intentTiles; enemy.intentTiles = [];
  const onTile = tiles.some(([x, y]) => x === p.x && y === p.y);
  if (intent === 'lunge' || intent === 'bite') {
    const [tx, ty] = tiles[0];
    if (onTile) damagePlayer(state, enemy.dmg, `The ${enemy.name}'s ${intent}`, enemy);
    else {
      log(state, `The ${enemy.name} ${intent === 'bite' ? 'snaps' : 'lunges'} at empty snow — you read the intent and stepped aside.`);
      if (enemyPassable(state, enemy, tx, ty) && !(tx === p.x && ty === p.y)) { enemy.x = tx; enemy.y = ty; }
      if (tileAt(state, enemy.x, enemy.y) === '*') { enemy.stunned = 2; log(state, `It skids on the ice — stunned and vulnerable!`); }
    }
  } else if (intent === 'charge') {
    const dx = Math.sign(tiles[0][0] - enemy.x), dy = Math.sign(tiles[0][1] - enemy.y);
    let hit = false;
    for (let i = 0; i < 6; i++) {
      const nx = enemy.x + dx, ny = enemy.y + dy;
      if (nx === p.x && ny === p.y) {
        hit = true; damagePlayer(state, enemy.dmg, `The ${enemy.name}'s charge`, enemy);
        if (!hasGear(state, 'spikes') && passable(state, p.x + dx, p.y + dy) && !enemyAt(state, p.x + dx, p.y + dy)) {
          p.x += dx; p.y += dy; log(state, 'Knocked back a tile (Ice Spikes would hold your ground).');
        } else if (hasGear(state, 'spikes')) log(state, 'Your Ice Spikes hold your ground.');
        break;
      }
      if (!enemyPassable(state, enemy, nx, ny)) { enemy.stunned = 2; log(state, `The ${enemy.name} charges past and crashes — stunned! Sidestepping a charge is free damage.`); break; }
      enemy.x = nx; enemy.y = ny;
    }
    if (!hit && enemy.stunned === 0) log(state, `The ${enemy.name} charges through where you stood.`);
  } else if (intent === 'steal') {
    if (dist(p, enemy) <= 1) {
      if (p.rations > 0) { p.rations--; log(state, 'The crow snatches a ration and flaps off! A stone (F) would have stopped it.'); }
      else if (p.stones > 0) { p.stones--; log(state, 'The crow steals a throwing stone!'); }
      else damagePlayer(state, 1, "The crow's peck", enemy);
      enemy.x += Math.sign(enemy.x - p.x) || 1; enemy.y -= 1;
      if (!enemyPassable(state, enemy, enemy.x, enemy.y)) { enemy.x = p.x + 2; enemy.y = p.y - 2; }
    } else log(state, 'The crow dives at where you were and misses.');
  } else if (intent === 'phase') {
    if (hasGear(state, 'lantern')) {
      log(state, 'Lantern light bars the wraith — it cannot phase beside you and recoils, scorched.');
      damageEnemy(state, enemy, 1, 'Lantern light');
    } else if (dist(p, enemy) <= 4) {
      const spots = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [p.x + dx, p.y + dy])
        .filter(([x, y]) => enemyPassable(state, enemy, x, y));
      if (spots.length) { [enemy.x, enemy.y] = spots[0]; }
      p.cold += 2; damagePlayer(state, enemy.dmg, "The wraith's chill touch", enemy);
      log(state, 'Its touch adds +2 cold. A Storm Lantern would bar this entirely.');
    }
  } else if (intent === 'slam') {
    if (onTile) damagePlayer(state, enemy.dmg, "The Yeti's slam", enemy);
    else log(state, 'The Yeti slams the marked snow flat — you were already gone.');
  }
}

function enemyPhase(state) {
  const p = state.player;
  for (const enemy of state.world.enemies) {
    if (state.phase !== 'play') break;
    if (enemy.hp <= 0) continue;
    const homeDist = Math.max(Math.abs(p.x - enemy.homeX), Math.abs(p.y - enemy.homeY));
    if (dist(p, enemy) <= 7 && homeDist <= 9) enemy.awake = true;
    if (dist(p, enemy) > 9 || homeDist > 10) { enemy.awake = false; enemy.intent = null; enemy.intentTiles = []; }
    if (!enemy.awake) continue;
    if (enemy.cooldown > 0 && !enemy.intent) enemy.cooldown--;
    if (enemy.stunned > 0) { enemy.stunned--; enemy.intent = null; enemy.intentTiles = []; continue; }
    resolveIntent(state, enemy);
    if (state.phase !== 'play' || enemy.hp <= 0) continue;
    // Move toward the adventurer unless already telegraphing from a good spot.
    setIntent(state, enemy);
    if (!enemy.intent && dist(p, enemy) > 1 && dist(p, enemy) <= 7 && Math.max(Math.abs(enemy.x-enemy.homeX),Math.abs(enemy.y-enemy.homeY)) <= 7) {
      const options = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = enemy.x + dx, ny = enemy.y + dy;
        if (enemyPassable(state, enemy, nx, ny) && !(nx === p.x && ny === p.y)) {
          options.push([Math.max(Math.abs(p.x - nx), Math.abs(p.y - ny)), nx, ny]);
        }
      }
      options.sort((a, b) => a[0] - b[0]);
      if (options.length && options[0][0] < dist(p, enemy)) { enemy.x = options[0][1]; enemy.y = options[0][2]; }
      setIntent(state, enemy);
    }
  }
  // Weather and stamina bookkeeping.
  const region = regionAt(p.x, p.y);
  if (state.world.blizzardRegions.has(region.n) && !hasGear(state, 'lantern')) {
    p.cold += 1;
    if (state.turn % 4 === 0) log(state, `Blizzard in Region ${region.n}: +1 cold a turn without a Storm Lantern, and beasts hide until close.`);
  }
  if (p.cold >= 10) { p.cold = 5; damagePlayer(state, 2, 'The cold itself'); log(state, 'Cold bites: eat (R), find a campfire (+), or carry the lantern.'); }
  p.braced = false;
}

/** One keyboard turn. Returns true when the turn was spent. */
export function act(state, action) {
  if (state.phase !== 'play') return false;
  const p = state.player;
  let spent = true;
  if (action.type === 'move') {
    const nx = p.x + action.dx, ny = p.y + action.dy;
    const enemy = enemyAt(state, nx, ny);
    const target = state.world.target;
    if (enemy) {
      if (action.shove) spent = shove(state, enemy, action.dx, action.dy);
      else damageEnemy(state, enemy, PLAYER.attack, 'Your axe');
    } else if (nx === target.x && ny === target.y && state.world.quest.id !== 'beast' && !state.objectiveDone) {
      interactTarget(state);
    } else if (passable(state, nx, ny)) {
      p.x = nx; p.y = ny; enterTile(state, action.dx, action.dy);
    } else {
      log(state, tileAt(state, nx, ny) === 'X'
        ? 'The broken bridge span: Rope & Pitons cross here, or take the goat ledge below.'
        : 'Rock, pine or peak — no way through there.');
      spent = false;
    }
  } else if (action.type === 'wait') {
    p.stamina = Math.min(p.maxStamina, p.stamina + 3);
    log(state, 'You wait, breath steadying (+3 stamina). Intents resolve without you in them.');
  } else if (action.type === 'brace') {
    if (p.stamina < 1) { log(state, 'Too winded to brace.'); spent = false; }
    else { p.stamina -= 1; p.braced = true; log(state, 'You brace: halve the next hit and counter for 3.'); }
  } else if (action.type === 'throw') spent = throwStone(state);
  else if (action.type === 'ration') {
    if (p.rations <= 0) { log(state, 'No rations left.'); spent = false; }
    else { p.rations--; p.hp = Math.min(p.maxHp, p.hp + 6); p.cold = Math.max(0, p.cold - 4); log(state, 'You eat a ration: +6 HP, -4 cold. The beasts still move.'); }
  } else if (action.type === 'take') spent = takeGear(state, action.slot ?? null);
  else spent = false;

  if (!spent || state.phase !== 'play') return spent;
  state.turn++;
  if (action.type !== 'wait' && action.type !== 'brace') p.stamina = Math.min(p.maxStamina, p.stamina + 1);
  enemyPhase(state);
  return true;
}

/** Contextual tactical options for the HUD — the choice an ordinary encounter offers. */
export function tacticalChoices(state) {
  const p = state.player;
  const gearHere = state.world.gearItems.find((g) => !g.taken && g.x === p.x && g.y === p.y);
  if (gearHere) {
    return p.gear.length < PACK_LIMIT
      ? [`G — take ${gearHere.name} (pack ${p.gear.length}/${PACK_LIMIT})`, GEAR[gearHere.id].line]
      : [`Pack full: 1/2 — swap a slot for ${gearHere.name}`, `Or leave it and face its danger bare. Backtracking is allowed.`];
  }
  const threat = state.world.enemies.filter((e) => e.hp > 0 && e.intent)
    .sort((a, b) => dist(p, a) - dist(p, b))[0];
  if (threat) {
    const nearIce = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => ['*', '~'].includes(tileAt(state, threat.x + dx, threat.y + dy)));
    return [
      `${threat.name} intent: ${threat.intent} — ! tiles are where it lands.`,
      'Move — sidestep the ! tiles; a missed charge/lunge stuns it.',
      `B — brace: halve ${threat.dmg} dmg, counter for 3 (1 stamina).`,
      `F — throw a stone (${p.stones} left): 2 dmg and interrupt the intent.`,
      nearIce ? 'Shift+move — shove it onto ice/water: stunned, then +2 vulnerable.' : 'Shift+move — shove it into rock/pines: stunned, then +2 vulnerable.',
      p.rations > 0 ? `R — eat a ration (+6 HP) and let the intent resolve.` : 'Retreat behind pines (T) to break its line.',
    ];
  }
  const region = regionAt(p.x, p.y);
  if (state.world.blizzardRegions.has(region.n) && !hasGear(state, 'lantern')) {
    return ['Blizzard: beasts appear late, cold rises each turn.', 'The Storm Lantern (Region 3) negates both — worth a pack slot?'];
  }
  if (region.n === 5 && !hasGear(state, 'spikes')) return ['Icefall without Ice Spikes: you slide and chill.', 'Spikes are in Region 2 — backtrack, or slide and pay cold.'];
  if (region.n === 7 && !hasGear(state, 'rope')) return ['Broken bridge: the goat ledge below is free but guarded.', 'Rope & Pitons (Region 4) cross straight over.'];
  return ['No intent telegraphed. Beasts show ! a turn before they strike — plan around it.'];
}

/** Weighted BFS path for the screenshot autopilot (and proof the pass is traversable). */
export function findPath(state, tx, ty) {
  const p = state.player;
  const startKey = key(p.x, p.y);
  const prev = new Map([[startKey, null]]);
  const cost = new Map([[startKey, 0]]);
  const queue = [[0, p.x, p.y]];
  const push = (item) => { queue.push(item); let i = queue.length - 1;
    while (i > 0) { const parent = (i - 1) >> 1; if (queue[parent][0] <= queue[i][0]) break;
      [queue[parent], queue[i]] = [queue[i], queue[parent]]; i = parent; } };
  const pop = () => { const top = queue[0], last = queue.pop();
    if (queue.length) { queue[0] = last; let i = 0;
      for (;;) { const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < queue.length && queue[l][0] < queue[m][0]) m = l;
        if (r < queue.length && queue[r][0] < queue[m][0]) m = r;
        if (m === i) break; [queue[m], queue[i]] = [queue[i], queue[m]]; i = m; } }
    return top; };
  const intentTiles = new Set(state.world.enemies.flatMap((e) => e.intentTiles.map(([x, y]) => key(x, y))));
  while (queue.length) {
    const [c, x, y] = pop();
    if (x === tx && y === ty) break;
    if (c > (cost.get(key(x, y)) ?? Infinity)) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      const isTarget = nx === tx && ny === ty;
      if (!passable(state, nx, ny) && !isTarget) continue;
      if (enemyAt(state, nx, ny) && !isTarget) continue;
      const tile = tileAt(state, nx, ny);
      let step = (dx && dy ? 14 : 10) - (tile === ',' ? 3 : 0); // prefer the readable trail
      if (tile === '*' && !hasGear(state, 'spikes')) step += 30;
      if (tile === '~') step += 40;
      if (tile === ':') step += 10;
      if (intentTiles.has(k)) step += 60;
      const next = c + step;
      if (next < (cost.get(k) ?? Infinity)) { cost.set(k, next); prev.set(k, [x, y]); push([next, nx, ny]); }
    }
  }
  if (!prev.has(key(tx, ty))) return null;
  const path = [];
  let cur = [tx, ty];
  while (cur && !(cur[0] === p.x && cur[1] === p.y)) { path.unshift(cur); cur = prev.get(key(cur[0], cur[1])); }
  return path;
}

export function outcomeLines(state) {
  const p = state.player;
  return [
    state.phase === 'won' ? 'OUTCOME: HOME — quest complete' : 'OUTCOME: DEAD — the run ends here',
    `Seed ${state.seed} · Quest: ${state.world.quest.verb} (${state.world.quest.target})`,
    `Turns ${state.turn} · Regions seen ${state.stats.regionsSeen.size}/9 · Beasts defeated ${state.stats.kills}`,
    `HP ${p.hp}/${p.maxHp} · Damage taken ${state.stats.damageTaken} · Gear carried: ${p.gear.map((id) => GEAR[id].name).join(', ') || 'none'}`,
    `Gear swaps ${state.stats.gearSwaps} · Stones thrown ${state.stats.stonesThrown} · Permadeath: HP 0 ends the run.`,
  ];
}

export { MAP, regionAt };
