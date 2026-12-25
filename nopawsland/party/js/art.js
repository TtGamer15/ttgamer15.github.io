// The creatures: pictures made from their real models, seen exactly from the side. Feet at (0, 0), facing right, 1 unit = one cell.
import { SPR } from './sprites.js?v=c5a3aadf';

export const CREATURES = ['glama', 'norkleian', 'hakopper', 'crabbit', 'dodillo', 'crassus', 'scrumbling', 'arachey'];
export const INFO = {
  glama: { name: 'Glama', col: '#ffc53d' }, norkleian: { name: 'Norkleian', col: '#a6da5c' }, hakopper: { name: 'Hakopper', col: '#4fd06a' }, crabbit: { name: 'Crabbit', col: '#ff5a44' },
  dodillo: { name: 'Dodillo', col: '#7fa4ef' }, crassus: { name: 'Crassus', col: '#ff5f9a' }, scrumbling: { name: 'Scrumbling', col: '#b45ae8' }, arachey: { name: 'Arachey', col: '#dfe3f0' },
};
export const MOBS = ['corks', 'pirhino', 'bolf'];                 // the trap creatures
const img = {}; let base = 'img/c/';
/** loads the pictures; cb(done, all) */
export function loadArt(ids = CREATURES, path = base, cb = () => {}) { base = path; let n = 0; return Promise.all(ids.map((id) => new Promise((ok) => { if (img[id]) { cb(++n, ids.length); return ok(); } const m = new Image(); m.onload = () => { img[id] = m; cb(++n, ids.length); ok(); }; m.onerror = () => { cb(++n, ids.length); ok(); }; m.src = path + id + '.webp?v=92f719fd'; }))); }
export const artReady = (id) => !!img[id];
// on a wall they turn with their feet to it: angle, and where the feet go. Sliding down it, and running up it
const WALL = { glama: [-80, .36, -.5], norkleian: [-74, .36, -.45], crabbit: [-80, .34, -.45], crassus: [-82, .36, -.5], scrumbling: [-80, .36, -.55], hakopper: [-34, -.06, -.02], dodillo: [-34, -.06, -.02], arachey: [-14, -.06, -.02] };
const UP = { glama: [-84, .37, -.5], norkleian: [-80, .37, -.45], crabbit: [-84, .35, -.45], crassus: [-86, .37, -.5], scrumbling: [-84, .37, -.55], hakopper: [-80, .37, -.45], dodillo: [-80, .37, -.45], arachey: [-80, .37, -.45] };
export const SIZE = { glama: .90, norkleian: .88, hakopper: .92, crabbit: 1.04, dodillo: .86, crassus: .84, scrumbling: .84, arachey: .86 };

const frame = (S, st, o) => {
  const A = S.a, t = o.t || 0, vy = o.vy || 0; let l = A[st] || A.idle, n = 0;
  if (st === 'run' || st === 'climb') { l = A.run; n = Math.floor((((o.ph || 0) % 1) + 1) * l.length) % l.length; }
  else if (st === 'air') { if (A.air) { l = A.air; n = vy < -8 ? 0 : vy < -1 ? 1 : vy < 7 ? 2 : 3; } else l = vy < 1.5 ? A.jump : A.fall; }
  else if (st === 'idle') { const k = Math.floor(t * 10), turn = Math.floor(k / 28); n = k % 28; const b = n === 3 || n === 4 ? 25 : n === 11 || n === 12 ? 19 : 0; if (b && (turn * 7 + b) % 5 < 3) n += b; if (n >= l.length) n %= l.length; }              // looks ahead, turns to you, looks back. Pictures 28 to 31 are 3, 4, 11 and 12 with the eyes shut
  else if (l.length > 1) n = Math.floor(t * 14) % l.length;
  return S.f[l[n % l.length]];
};
/** o: st (idle run climb air win ko wall), t seconds, ph run cycle, vy up or down, roll, full: real size */
export function drawCreature(c, id, o = {}) {
  const S = SPR[id], im = img[id]; if (!S || !im) return; const st = o.st || 'idle', F = frame(S, st, o), u = S.u; c.save(); if (!o.full) c.scale(SIZE[id], SIZE[id]);
  if (st === 'wall' || st === 'climb') { const w = (st === 'wall' ? WALL : UP)[id]; c.translate(w[1], w[2]); c.rotate((w[0] * Math.PI) / 180); }
  if (st === 'air' && id === 'dodillo' && (o.vy || 0) < 1.5) { c.translate(-.02, -.56); c.rotate(o.roll === undefined ? (o.t || 0) * 13 : o.roll); c.translate(.02, .56); }
  c.drawImage(im, F[0], F[1], F[2], F[3], -F[4], -F[5], F[2] / u, F[3] / u); c.restore();
}
export function drawMob(c, id, o = {}) { const S = SPR[id], im = img[id]; if (!S || !im) return; const l = S.a[o.st || 'idle'] || S.a.idle, F = S.f[l[Math.floor(o.n === undefined ? (o.t || 0) * 12 : o.n) % l.length]], u = S.u; c.drawImage(im, F[0], F[1], F[2], F[3], -F[4], -F[5], F[2] / u, F[3] / u); }
// the middle of every face while it looks at you, and how much of it a round picture shows
export const FACE = { glama: [.50, -1.42, .46], norkleian: [.42, -1.42, .42], hakopper: [.35, -1.30, .37], crabbit: [.24, -.82, .46], dodillo: [.55, -1.22, .48], crassus: [.05, -1.33, .36], scrumbling: [.62, -.79, .50], arachey: [.52, -1.36, .44] };
export function drawFace(c, id, x, y, r, o = {}) { const f = FACE[id], k = r / f[2]; c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.translate(x, y); c.scale(k, k); c.translate(-f[0], -f[1]); drawCreature(c, id, { full: true, t: .8, ...o }); c.restore(); }
