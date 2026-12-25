// How everything from the supply drop looks. (0, 0) is the upper left corner of its cells.
import { put, fire, glow, cord } from './gfx.js?v=c5a3aadf';
import { drawMob } from './art.js?v=c5a3aadf';
import { cellsOf } from './items.js?v=c5a3aadf';
export const GUN_AT = [.5, .44];                                  // the sentry gun turns about this point
/** which picture for which direction: the gun was painted pointing right */
export const gunPic = (r) => 'gun' + ((r + 3) & 3);
export const beltPic = (r, t) => 'belt' + (r & 1) + (Math.floor(t * 44) & 3);
export const fanPic = (r, t) => 'fan' + (r & 3) + (Math.floor(t * 38) & 3);
export const coinPic = (t) => 'coin' + (Math.floor(t * 9) & 7);
/** the chain and the ball of the club, from its axle to x, y */
export function chain(c, x0, y0, x, y, a) { const d = Math.hypot(x - x0, y - y0) - .46, n = Math.max(1, Math.round(d / .2)), s = d / n; for (let k = 0; k < n; k++) { const u = (k * s) / (d + .46); put(c, 'link' + (k & 1), x0 + (x - x0) * u, y0 + (y - y0) * u, 1, (s / .2) * 1.12, -a); } put(c, 'ball', x, y, 1, 1, -a); }
export function hang(c, x, y0, y1) { cord(c, [[x, y0], [x, y1]], .085); put(c, 'link1', x, y0 - .02, 1.4); }

const STILL = { crate: 'crate', bridge: 'bridge', block: 'block', hole: 'hole', club: 'club', drum: 'drum', barrel: 'barrel', mud: 'mud', bomb: 'bomb', bigbomb: 'bigbomb', turret: 'turret' }, TWO = { stack: 1, plank: 1, saw: 1 }, FOUR = { bags: 1, leaf: 1, spikes: 1, vent: 1 };
/** the parts that never move */
export function still(c, id, r = 0) {
  if (id === 'lift') { if (r & 1) put(c, 'rail1', 0, .17); else put(c, 'rail0', .5, 0); return; }
  if (STILL[id]) put(c, STILL[id]); else if (TWO[id]) put(c, id + (r & 1)); else if (FOUR[id]) put(c, id + (r & 3));
}
/** the end of a fuse */
const spark = (c, x, y, k, t) => { const f = .75 + .25 * Math.sin(t * 41) * Math.sin(t * 23); glow(c, x, y, .46 * k * f, '#ffb02e', .85); glow(c, x, y, .17 * k, '#fff6d0', 1); for (let i = 0; i < 3; i++) { const u = (t * 2.7 + i / 3) % 1, a = i * 2.4 + Math.floor(t * 2.7 + i / 3) * 1.7; glow(c, x + Math.cos(a) * u * .42 * k, y + Math.sin(a) * u * .42 * k + u * u * .2, .08 * k, '#ffd86a', 1 - u); } };
/** what moves, in its resting place: for the supply crate, the ghost and the menu */
const REST = {
  lift: (c, r) => put(c, 'deck', r & 1 ? 1 : 0, r & 1 ? .5 : 1.6), belt: (c, r, t) => put(c, beltPic(r, t)), fan: (c, r, t) => put(c, fanPic(r, t)), mine: (c, r, t) => put(c, Math.sin(t * 5) > 0 ? 'mine1' : 'mine0'), turret: (c, r) => put(c, gunPic(r), ...GUN_AT),
  club: (c) => chain(c, .5, .5, 1.25, 1.75, .54), saw: (c, r, t) => put(c, 'blade', r & 1 ? .5 : 2, r & 1 ? 2 : .5, 1, 1, t * 7), vent: (c, r, t) => { const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][r & 3]; fire(c, .5 + d[0] * .5, .5 + d[1] * .5, Math.atan2(d[1], d[0]), .7, .2, t); },
  corks: (c, r, t) => { c.save(); c.translate(.5, 1); drawMob(c, 'corks', { st: 'idle', t }); c.restore(); }, barrel: (c, r, t) => { c.save(); c.beginPath(); c.rect(-1, -2, 3, 2.14); c.clip(); c.translate(.48, .10 + Math.sin(t * 2) * .05); c.rotate(-1.1); c.scale(.6, .6); drawMob(c, 'pirhino', { st: 'idle', t }); c.restore(); },
  boulder: (c) => { hang(c, 1, 0, .8); c.save(); c.translate(.95, 2); c.scale(.92, .92); drawMob(c, 'bolf', { st: 'idle' }); c.restore(); }, shiny: (c, r, t) => put(c, coinPic(t), .5, .52), bomb: (c, r, t) => spark(c, .82, -.21, 1, t), bigbomb: (c, r, t) => spark(c, 1.01, -.61, 1.5, t),
};
export function drawItem(c, id, r = 0, { live = false, t = 0 } = {}) { still(c, id, r); if (live && REST[id]) REST[id](c, r, t); }
export const sizeOf = (id, r) => { const l = cellsOf(id, r); return [Math.max(...l.map((v) => v[0])) + 1, Math.max(...l.map((v) => v[1])) + 1]; };
