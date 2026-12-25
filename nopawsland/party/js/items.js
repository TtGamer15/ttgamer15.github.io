// Everything that can fall out of the supply drop. c: cells, solid 1 = block, 2 = thin platform. turn: how often it can be turned. ground: needs something under it.
const row = (n) => Array.from({ length: n }, (_, i) => [i, 0]);
export const ITEMS = {
  crate: { name: 'Crate', kind: 'build', c: [[0, 0]], solid: 1, says: 'Stand on it. That is all it does.', n: 9 },
  stack: { name: 'Two crates', kind: 'build', c: [[0, 0], [0, 1]], solid: 1, turn: 2, says: 'Twice the crate.', n: 9 },
  plank: { name: 'Plank', kind: 'build', c: row(3), solid: 1, turn: 2, says: 'A floor or a wall. You choose.', n: 10 },
  bridge: { name: 'Rope bridge', kind: 'build', c: row(4), solid: 2, says: 'Jump up through it from below.', n: 9 },
  bags: { name: 'Sandbags', kind: 'build', c: [[0, 0], [0, 1], [1, 1]], solid: 1, turn: 4, says: 'A corner to hide behind.', n: 8 },
  block: { name: 'Bunker', kind: 'build', c: [[0, 0], [1, 0], [0, 1], [1, 1]], solid: 1, says: 'Solid concrete.', n: 5 },
  leaf: { name: 'Bounce leaf', kind: 'move', c: row(2), solid: 1, turn: 4, says: 'Throws you wherever it faces.', n: 8 },
  lift: { name: 'Lift', kind: 'move', c: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2], [0, 3], [1, 3]], turn: 2, says: 'Goes back and forth, all day.', n: 7 },
  belt: { name: 'Ammo belt', kind: 'move', c: row(3), solid: 1, turn: 2, flip: true, says: 'Carries you along, or pushes you back.', n: 7 },
  fan: { name: 'Big fan', kind: 'move', c: [[0, 0]], solid: 1, turn: 4, says: 'Blows away anyone in front of it.', n: 6 },
  hole: { name: 'Foxholes', kind: 'move', c: [[0, 0]], two: true, ground: true, says: 'In one, out of the other. You place both.', n: 6 },
  spikes: { name: 'Bone spikes', kind: 'trap', c: [[0, 0]], turn: 4, says: 'Pointy side out.', n: 9 },
  mine: { name: 'Land mine', kind: 'trap', c: [[0, 0]], ground: true, says: 'Click. Boom.', n: 7 },
  turret: { name: 'Sentry gun', kind: 'trap', c: [[0, 0]], solid: 1, turn: 4, first: 1, says: 'Never stops shooting, unless you land on it.', n: 7 },
  club: { name: 'Swinging club', kind: 'trap', c: [[0, 0]], says: 'Mind your head.', n: 7 },
  saw: { name: 'Scrap saw', kind: 'trap', c: row(4), turn: 2, says: 'Slides along its rail.', n: 7 },
  drum: { name: 'Fuel drum', kind: 'trap', c: [[0, 0]], solid: 1, says: 'Starts to hiss when you land on it. Run.', n: 6 },
  vent: { name: 'Fire vent', kind: 'trap', c: [[0, 0]], solid: 1, turn: 4, says: 'Spits fire every few seconds.', n: 7 },
  corks: { name: 'Corks', kind: 'trap', c: [[0, 0]], ground: true, says: 'Looks like a bush. Is not a bush.', n: 7 },
  barrel: { name: 'Pirhino barrel', kind: 'trap', c: [[0, 0]], solid: 1, says: 'Something is living in there.', n: 6 },
  boulder: { name: 'Bolf boulder', kind: 'trap', c: [[0, 0], [1, 0], [0, 1], [1, 1]], says: 'Drops when you walk under it.', n: 6 },
  mud: { name: 'Mud', kind: 'trap', c: row(2), ground: true, says: 'Slow, sticky and hard to jump out of.', n: 6 },
  shiny: { name: 'Shiny', kind: 'extra', c: [[0, 0]], says: 'Carry it to the flag for 2 extra points.', n: 5 },
  bomb: { name: 'Bomb', kind: 'extra', c: [[0, 0]], over: true, blast: 1, says: 'Blows up everything that was built around it.', n: 9 },
  bigbomb: { name: 'Big bomb', kind: 'extra', c: [[0, 0]], over: true, blast: 2, says: 'Like a bomb, only much worse.', n: 3 },
};
export const ITEM_IDS = Object.keys(ITEMS);
/** cells of an item turned r quarter turns, starting at 0, 0 */
export const cellsOf = (id, r = 0) => {
  let c = ITEMS[id].c.map((q) => [...q]); const n = ITEMS[id].flip ? 0 : ((r % 4) + 4) % 4;                       // a belt only changes direction
  for (let k = 0; k < n; k++) c = c.map(([x, y]) => [-y, x]);
  const mx = Math.min(...c.map((q) => q[0])), my = Math.min(...c.map((q) => q[1])); return c.map(([x, y]) => [x - mx, y - my]);
};
export const turnsOf = (id) => ITEMS[id].turn || 1;
/** what a bomb at x, y would take with it */
export const blastAt = (items, id, x, y) => { const b = ITEMS[id].blast, near = (a, c) => Math.abs(a - x) <= b && Math.abs(c - y) <= b; return items.filter((q) => cellsOf(q.id, q.r).some(([a, c]) => near(q.x + a, q.y + c)) || (q.x2 !== undefined && near(q.x2, q.y2))); };
export const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]];
