// input.js — keyboard (and click-to-step) mapping. One keypress, one turn.

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
  y: [-1, -1], u: [1, -1], b: null, n: null, // b/n are commands below; y/u are vi diagonals
};

/** Translate a key event into a game action, or null. Shift+move shoves. */
export function actionForKey(event) {
  const key = event.key;
  if (key === '.' || key === ' ') return { type: 'wait' };
  if (key === 'B' || key === 'b') return { type: 'brace' };
  if (key === 'F' || key === 'f') return { type: 'throw' };
  if (key === 'R' || key === 'r') return { type: 'ration' };
  if (key === 'G' || key === 'g') return { type: 'take' };
  if (key === '1' || key === '2') return { type: 'take', slot: Number(key) - 1 };
  if (key === '?') return { type: 'help' };
  if (key === 'N') return { type: 'new-seed' };
  const move = MOVES[key] || MOVES[key.toLowerCase()];
  if (move) return { type: 'move', dx: move[0], dy: move[1], shove: event.shiftKey };
  return null;
}

/** Attach keyboard input; the callback receives one action per keypress. */
export function attachInput(onAction) {
  window.addEventListener('keydown', (event) => {
    const action = actionForKey(event);
    if (!action) return;
    event.preventDefault();
    onAction(action);
  });
}
