// Painted pieces and soft light. All pieces are in one picture, pieces.js says where.
import { PPC, PIECE } from './pieces.js?v=c5a3aadf';
import { lite, dark, mix } from './draw.js?v=c5a3aadf';
const TAU = Math.PI * 2; let sheet = null, cur = null; const tints = new Map(), softs = new Map(), glows = new Map();
const get = (src, f) => new Promise((ok) => { const m = new Image(); m.onload = () => { f(m); ok(); }; m.onerror = () => ok(); m.src = src; });
export const box = { im: null, tall: null, m: 1.3 };                          // the supply crate, and how far its picture reaches beyond its inside
export const loadPieces = (base = 'img/') => Promise.all([sheet ? 0 : get(base + 'items.webp?v=92f719fd', (m) => { sheet = cur = m; }), box.im ? 0 : get(base + 'crate.webp?v=92f719fd', (m) => { box.im = m; }), box.tall ? 0 : get(base + 'crate-tall.webp?v=92f719fd', (m) => { box.tall = m; })]);
/** the same pieces in the light of a place (a colour they are multiplied with). null: as painted */
export function light(col) {
  if (!col || !sheet) { cur = sheet; return; } let q = tints.get(col);
  if (!q) { q = document.createElement('canvas'); q.width = sheet.width; q.height = sheet.height; const x = q.getContext('2d'); x.drawImage(sheet, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, q.width, q.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(sheet, 0, 0); tints.clear(); tints.set(col, q); }
  cur = q;
}
/** draws a piece with its zero point at x, y */
export function put(c, n, x = 0, y = 0, sx = 1, sy = sx, a = 0) {
  const F = PIECE[n]; if (!cur || !F) return; const w = F[2] / PPC, h = F[3] / PPC;
  if (a || sx !== 1 || sy !== 1) { c.save(); c.translate(x, y); if (a) c.rotate(a); c.scale(sx, sy); c.drawImage(cur, F[0], F[1], F[2], F[3], -F[4], -F[5], w, h); c.restore(); } else c.drawImage(cur, F[0], F[1], F[2], F[3], x - F[4], y - F[5], w, h);
}
export const boxOf = (n) => { const F = PIECE[n]; return F && { x: -F[4], y: -F[5], w: F[2] / PPC, h: F[3] / PPC }; };
const pic = (s, f) => { const q = document.createElement('canvas'); q.width = q.height = s; f(q.getContext('2d'), s); return q; };
const full = (c) => (c.length === 4 ? '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c);          // #abc -> #aabbcc
const hex = (col, a) => { const n = parseInt(col.slice(1, 7), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
/** a round, softly lit puff: dust, smoke, slime */
export function puff(c, x, y, r, col, al = 1, hard = .72) {
  col = full(col); const k = col + hard; let q = softs.get(k); if (!q) { q = pic(72, (g, s) => { const m = s / 2, G = g.createRadialGradient(m * .74, m * .66, 1, m, m, m * .98); G.addColorStop(0, lite(col, .55)); G.addColorStop(.42, col); G.addColorStop(hard, dark(col, .2)); G.addColorStop(1, hex(dark(col, .25), 0)); g.fillStyle = G; g.beginPath(); g.arc(m, m, m, 0, TAU); g.fill(); }); if (softs.size > 60) softs.clear(); softs.set(k, q); }
  const o = c.globalAlpha; c.globalAlpha = o * al; c.drawImage(q, x - r * 1.18, y - r * 1.18, r * 2.36, r * 2.36); c.globalAlpha = o;
}
/** light that is added to what is behind it */
export function glow(c, x, y, r, col, al = 1, add = true) {
  col = full(col); let q = glows.get(col); if (!q) { q = pic(96, (g, s) => { const m = s / 2, G = g.createRadialGradient(m, m, 0, m, m, m); for (const [p, a] of [[0, 1], [.12, .82], [.25, .52], [.42, .25], [.62, .09], [.82, .02], [1, 0]]) G.addColorStop(p, hex(col, a)); g.fillStyle = G; g.fillRect(0, 0, s, s); }); if (glows.size > 40) glows.clear(); glows.set(col, q); }
  const o = c.globalAlpha, op = c.globalCompositeOperation; c.globalAlpha = Math.max(0, Math.min(1, o * al)); if (add) c.globalCompositeOperation = 'lighter'; c.drawImage(q, x - r, y - r, r * 2, r * 2); c.globalAlpha = o; if (add) c.globalCompositeOperation = op;
}
/** the soft shadow under somebody */
export const shade = (c, x, y, w, al = .4) => { c.save(); c.translate(x, y); c.scale(1, .17); glow(c, 0, 0, w, '#1a0a3a', al, false); c.restore(); };
/** fire that comes out at x, y in direction a. Made of glowing puffs that fly, cool down and vanish */
export function fire(c, x, y, a, len, w, t) {
  const ca = Math.cos(a), sa = Math.sin(a), n = 15; glow(c, x + ca * len * .4, y + sa * len * .4, len * .9 + .4, '#ff7a1a', .5);
  for (let i = 0; i < n; i++) { const u = (t * 2.6 + i / n + ((i * 7) % 5) * .03) % 1, s = Math.sin(i * 2.4 + t * 9) * w * (.12 + u * .5), d = u * len, X = x + ca * d - sa * s, Y = y + sa * d + ca * s, r = w * (.42 + u * .85) * (u > .8 ? (1 - u) * 5 : 1); if (u > .55) puff(c, X, Y, r * .9, mix('#ff5a1f', '#6a3a5a', Math.min(1, (u - .55) * 2)), .6 * (1 - u) * 2, .5); glow(c, X, Y, r * 1.35, u < .3 ? '#fff0b0' : u < .62 ? '#ffb02e' : '#ff5a1f', 1 - u * .8); }
  glow(c, x, y, w * 1.1, '#fff6d0', .95);
}
/** a rope from a to b: two strokes and a hint of its twist */
export function cord(c, pts, w = .07, col = '#d9b678') { c.beginPath(); c.moveTo(...pts[0]); for (const q of pts.slice(1)) c.lineTo(...q); c.lineJoin = c.lineCap = 'round'; c.lineWidth = w * 1.45; c.strokeStyle = dark(col, .72); c.stroke(); c.lineWidth = w; c.strokeStyle = col; c.stroke(); c.setLineDash([w * .8, w * 1.1]); c.lineCap = 'butt'; c.lineWidth = w * .8; c.strokeStyle = dark(col, .24); c.stroke(); c.setLineDash([]); }
