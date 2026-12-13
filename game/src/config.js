// config.js — every tuning number, name and colour for When the Mountain Calls.
// The pass is one fixed-size ASCII map; the renderer scales it, rules never read pixels.

export const MAP = { width: 69, height: 33, regionW: 23, regionH: 11 };

/** Nine connected regions in a snake from the trailhead (1, south-west) to the summit (9, north-east). */
export const REGIONS = [
  { n: 1, name: 'Trailhead Pines', col: 0, row: 2, theme: 'pines' },
  { n: 2, name: 'Meltwater Ford', col: 1, row: 2, theme: 'ford' },
  { n: 3, name: 'Goat Ledges', col: 2, row: 2, theme: 'ledges' },
  { n: 4, name: 'Wolf Hollow', col: 2, row: 1, theme: 'wolves' },
  { n: 5, name: 'The Icefall', col: 1, row: 1, theme: 'ice' },
  { n: 6, name: 'Blizzard Shelf', col: 0, row: 1, theme: 'blizzard' },
  { n: 7, name: 'Chasm Bridge', col: 0, row: 0, theme: 'chasm' },
  { n: 8, name: 'Shrine Steps', col: 1, row: 0, theme: 'steps' },
  { n: 9, name: 'Summit Shrine', col: 2, row: 0, theme: 'summit' },
];

export const QUESTS = [
  {
    id: 'relic', verb: 'Recover the relic', target: 'the Sun Bell', glyph: 'Ω',
    clue: 'The Sun Bell rests on the Summit Shrine (Region 9). Take it, then carry it home.',
    done: 'You lift the Sun Bell. It rings once — and the mountain answers.',
  },
  {
    id: 'curse', verb: 'Break the curse', target: 'the Curse Stone', glyph: '◆',
    clue: 'The Curse Stone stands on the Summit Shrine (Region 9). Strike it until it cracks.',
    done: 'The Curse Stone splits. Cold air rushes out — and the mountain answers.',
  },
  {
    id: 'beast', verb: 'Drive out the beast', target: 'the Summit Yeti', glyph: 'Y',
    clue: 'The Summit Yeti lairs at the Summit Shrine (Region 9). Drive it from the pass.',
    done: 'The Yeti flees over the ridge. Its roar shakes snow loose — the mountain answers.',
  },
];

/** Gear gates danger. The pack holds only two, so which danger you walk into bare is a decision. */
export const GEAR = {
  spikes: { id: 'spikes', glyph: '♠', name: 'Ice Spikes', region: 2,
    line: 'Ice Spikes: cross ice (*) without sliding; stand firm vs charges.' },
  lantern: { id: 'lantern', glyph: '☼', name: 'Storm Lantern', region: 3,
    line: 'Storm Lantern: see through blizzard; wraiths cannot phase in its light.' },
  rope: { id: 'rope', glyph: '§', name: 'Rope & Pitons', region: 4,
    line: 'Rope & Pitons: cross the chasm (=) safely; climb the frozen falls shortcut.' },
};
export const PACK_LIMIT = 2;

export const PLAYER = { hp: 20, stamina: 6, attack: 3, stones: 3, rations: 2, sight: 10 };

/** Ordinary enemies telegraph their intent a turn ahead — the tactical choice is the game. */
export const ENEMIES = {
  wolf: { kind: 'wolf', glyph: 'w', name: 'Wolf', hp: 6, dmg: 3,
    intent: 'lunges at the ! tile next turn' },
  goat: { kind: 'goat', glyph: 'g', name: 'Mountain Goat', hp: 7, dmg: 3,
    intent: 'charges along the ! line next turn' },
  crow: { kind: 'crow', glyph: 'c', name: 'Thieving Crow', hp: 3, dmg: 1,
    intent: 'dives to steal a ration or stone' },
  wraith: { kind: 'wraith', glyph: 's', name: 'Snow Wraith', hp: 8, dmg: 2,
    intent: 'phases beside you and chills you' },
  yeti: { kind: 'yeti', glyph: 'Y', name: 'Summit Yeti', hp: 16, dmg: 4,
    intent: 'slams the ! tiles next turn' },
};

export const PALETTE = {
  bg: '#0d1220', panel: '#141b2e', panelEdge: '#2c3a5e', text: '#eef2f8', muted: '#9fb0cc',
  gold: '#f2c94c', danger: '#ff6b5e', good: '#7ee2a0', ice: '#a8dcff', water: '#4fa8e0',
  pine: '#3f9e63', rock: '#8b93a8', snow: '#d7e2f2', path: '#b8a888', fire: '#ff9f43',
  player: '#ffe066', enemy: '#ff8a7a', gear: '#ffd166', quest: '#f6e27a',
};

export const TILE_COLORS = {
  '#': '#66708c', '^': '#aab6d3', '.': '#54627f', ',': '#7d8cab', 'T': '#3f9e63',
  '~': '#4fa8e0', '*': '#a8dcff', '=': '#c9a06a', ':': '#e8eef8', 'x': '#c98a5a',
  '<': '#7ee2a0', '+': '#ff9f43', '?': '#f2c94c',
};

export const CONTROLS = 'Move WASD/arrows/hjkl · diagonals QEZC · . wait · B brace · F throw stone · Shift+move shove · R ration · G take/swap gear · ? help · N new seed';
export const CREDITS = 'Original ASCII art & code for this entry — every glyph drawn in code; no third-party art pack used.';
