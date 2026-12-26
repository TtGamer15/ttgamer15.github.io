// The rules of a run: moving, traps, toys. No drawing in here, so the same code runs on every device, in the bots' heads and in the tests.
// 1 unit = one cell, y grows downwards, a player's (x, y) is the middle of its feet.
import { ITEMS, cellsOf, DIR } from './items.js?v=6058e4e3';

export const DT = 1 / 60;
export const P = { w: .8, h: 1.15, run: 7.8, accG: 66, accA: 46, fric: 62, drag: 11, g: 42, jump: 16.4, cut: .45, fall: 18, slide: 5, wx: 8.6, wy: 14, climb: 9.6, hold: .17, again: .23, coyote: .09, buffer: .11 };      // climb: a tap on a wall. hold: keep the button down this long and it is a leap off the wall instead
export const TIME = 60;
const HW = P.w / 2, E = 1e-4;
const hash = (a, b) => { let x = (a * 374761393 + b * 668265263) | 0; x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const toward = (v, t, d) => (v < t ? Math.min(v + d, t) : Math.max(v - d, t));

// ------------------------------------------------------------------ the world
const SOLID = { '#': 1, m: 1, w: 1, b: 1, o: 1, '=': 2, p: 2, L: 2, e: 2, c: 2 };
export function makeWorld(level, items = [], seed = 1) {
  const w = level.w, h = level.h, W = { L: level, w, h, seed, items, OY: 10, GW: w, GH: h + 10, haz: [], mov: [], fans: [], mud: [], mines: [], corks: [], bould: [], drums: [], holes: [], shiny: [], pads: [], planks: [], belts: [], mach: new Map(), broke: [], toys: (level.toys || []).map((q) => ({ ...q, t: -99, by: -1, hit: -99, done: true })), honk: -99, own: new Int16Array(w * (h + 10)).fill(-1) };
  W.S = new Uint8Array(W.GW * W.GH); W.F = new Uint8Array(W.GW * W.GH);
  const ix = (x, y) => (y + W.OY) * w + x;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = level.g[y * w + x], i = ix(x, y); W.S[i] = SOLID[c] || 0;
    if (c === 'o') W.F[i] = 7; if (c === 'e') W.F[i] = 8; if (c === 'c') W.F[i] = 9;
    if (c === 'p') W.planks.push({ x, y, t: -1 });
    if (c === 'L') W.pads.push({ x, y, t: -1, back: -1 });
    if (c === '^') W.haz.push({ k: 'box', b: [x + .08, y + .45, x + .92, y + 1], by: -1, why: 'wire' });
  }
  items.forEach((it, n) => {
    const d = ITEMS[it.id], c = cellsOf(it.id, it.r), [dx, dy] = DIR[((it.r || 0) + 4) % 4];
    if (d.solid) for (const [a, b] of c) { const x = it.x + a, y = it.y + b; if (x >= 0 && x < w && y >= -W.OY && y < h) { W.S[ix(x, y)] = d.solid; W.own[ix(x, y)] = n; if (it.id === 'leaf') W.F[ix(x, y)] = 1 + ((it.r || 0) & 3); if (it.id === 'belt') W.F[ix(x, y)] = it.r & 1 ? 6 : 5; } }
  });
  items.forEach((it, n) => {
    const x = it.x, y = it.y, r = (it.r || 0) & 3, [dx, dy] = DIR[r], ph = hash(seed, n * 7 + 3);
    switch (it.id) {
      case 'spikes': W.haz.push({ k: 'box', by: n, why: 'spikes', b: r === 0 ? [x + .12, y + .42, x + .88, y + 1] : r === 1 ? [x, y + .12, x + .58, y + .88] : r === 2 ? [x + .12, y, x + .88, y + .58] : [x + .42, y + .12, x + 1, y + .88] }); break;
      case 'club': W.haz.push({ k: 'club', by: n, why: 'club', x: x + .5, y: y + .5, l: 3.1, a: 1.25, T: 2.7, ph, r: .5 }); break;
      case 'saw': W.haz.push({ k: 'saw', by: n, why: 'saw', x: x + (r & 1 ? .5 : 2), y: y + (r & 1 ? 2 : .5), ax: r & 1 ? 0 : 1.5, ay: r & 1 ? 1.5 : 0, T: 2.9, ph, r: .58 }); break;
      case 'turret': { let len = 0; while (len < 18 && solid(W, x + dx * (len + 1), y + dy * (len + 1)) !== 1) len++; W.haz.push({ k: 'bul', by: n, why: 'turret', x: x + .5 + dx * .5, y: y + .5 + dy * .5, dx, dy, len: len + .5, v: 11.5, T: 2, ph, r: .17 }); break; }
      case 'vent': { let len = 0; while (len < 2 && solid(W, x + dx * (len + 1), y + dy * (len + 1)) !== 1) len++; const L = Math.min(2.3, len + .3); W.haz.push({ k: 'fire', by: n, why: 'vent', dx, dy, x: x + .5, y: y + .5, len: L, T: 2.8, on: .95, ph, b: dx ? [Math.min(x + .5, x + .5 + dx * (.5 + L)), y + .16, Math.max(x + .5, x + .5 + dx * (.5 + L)), y + .84] : [x + .16, Math.min(y + .5, y + .5 + dy * (.5 + L)), x + .84, Math.max(y + .5, y + .5 + dy * (.5 + L))] }); break; }
      case 'barrel': W.haz.push({ k: 'fish', by: n, why: 'barrel', x: x + .5, y: y + .3, up: 3.4, T: 2.7, air: 1.0, ph, r: .36 }); break;
      case 'lift': W.mov.push(r & 1 ? { n, w: 2, x: x + 1, y: y + .5, ax: 1, ay: 0, T: 4.2, ph: 0 } : { n, w: 2, x, y: y + 1.6, ax: 0, ay: -1.5, T: 4.6, ph: 0 }); break;
      case 'fan': { let len = 0; while (len < 5 && solid(W, x + dx * (len + 1), y + dy * (len + 1)) !== 1) len++; W.fans.push({ n, dx, dy, x: x + .5, y: y + .5, len, b: dx ? [dx > 0 ? x + 1 : x - len, y, dx > 0 ? x + 1 + len : x, y + 1] : [x, dy > 0 ? y + 1 : y - len, x + 1, dy > 0 ? y + 1 + len : y] }); break; }
      case 'mud': W.mud.push([x, y + .6, x + 2, y + 1]); break;
      case 'mine': W.mines.push({ n, x: x + .5, y: y + 1, t: -1, gone: false }); break;
      case 'corks': W.corks.push({ n, x: x + .5, y: y + 1, t: -9, shut: -9 }); break;
      case 'boulder': W.bould.push({ n, x: x + 1, y: y + 2, y0: y + 2, vy: 0, t: -1, st: 0 }); break;
      case 'belt': W.belts.push({ n }); break;
      case 'drum': W.drums.push({ n, x, y, gone: false, t: -1 }); break;
      case 'hole': if (it.x2 !== undefined) W.holes.push({ n, a: [x + .5, y + 1], b: [it.x2 + .5, it.y2 + 1] }); break;
      case 'shiny': W.shiny.push({ n, x: x + .5, y: y + .62, by: -1, done: false }); break;
      default:
    }
  });
  for (const z of [...W.haz, ...W.mov, ...W.fans, ...W.belts]) { const n = z.by !== undefined ? z.by : z.n; if (n >= 0 && z.k !== 'box') { z.hu = -1; z.ha = 0; W.mach.set(n, z); } }          // machines can be stopped
  const tw = level.twist;
  for (const [x, w2] of level.rafts || []) W.mov.push({ n: -1, raft: true, w: 2, x, ph: w2, T: 1, ax: 0, ay: 0, y: 0 });
  for (const m of level.movs || []) W.mov.push({ n: -1, T: 1, ph: 0, ax: 0, ay: 0, ...m });
  for (const [x, y, len] of level.vents || []) { let l = 0; while (l < len && solid(W, Math.floor(x), y - 1 - l) !== 1) l++; W.fans.push({ n: -1, steam: true, dx: 0, dy: -1, x, y, len: l, b: [x - .75, y - l, x + .75, y] }); }
  if (level.tiles) W.tiles = level.tiles.map(([x, vx, d]) => { let v = .3; const at = (k) => [x + vx * k, 5.1 + 11 * k * k - 1.5 * k]; while (v < 2) { const [a, b] = at(v); if (solid(W, Math.floor(a), Math.floor(b)) === 1) break; v += .02; } const [a, b] = at(v); return { x, vx, d, v, at, hit: v < 2 ? [a, Math.floor(b)] : null }; });      // where every roof tile will land
  if (tw.k === 'swamp') for (const [x, p] of tw.leaps) W.haz.push({ k: 'fish', by: -1, why: 'pirhino', x, y: tw.water + .5, up: tw.up, T: tw.every, air: 1.35, ph: p / tw.every, r: .4 });
  if (tw.k === 'mortar') {
    W.shells = []; const top = (x) => { for (let y = -2; y < h; y++) if (solid(W, x, y) === 1) return y; return h; };
    for (let k = 0; k < 40; k++) { const x = 6.5 + hash(seed, 900 + k) * (w - 13.5); W.shells.push({ x, y: top(Math.floor(x)), t: 2.4 + k * tw.every }); }
  }
  return W;
}
export const solid = (W, x, y) => { if (x < 0 || x >= W.w) return 1; const j = y + W.OY; if (j < 0 || j >= W.GH) return 0; return W.S[j * W.w + x]; };
const feat = (W, x, y) => { const j = y + W.OY; return x < 0 || x >= W.w || j < 0 || j >= W.GH ? 0 : W.F[j * W.w + x]; };
export const ownAt = (W, x, y) => { const j = y + W.OY; return x < 0 || x >= W.w || j < 0 || j >= W.GH ? -1 : W.own[j * W.w + x]; };
export const setCell = (W, x, y, v) => { const j = y + W.OY; if (x >= 0 && x < W.w && j >= 0 && j < W.GH) { W.S[j * W.w + x] = v; if (!v) W.F[j * W.w + x] = 0; } };

// ------------------------------------------------------------------ things that only depend on the clock
/** a machine's own clock. It stands still while it is jammed. hu: until when, ha: where it stopped */
export const own = (z, t) => (!(z.hu >= 0) ? t : t < z.hu ? z.ha : z.ha + t - z.hu);
export const jammed = (z, t) => z.hu > t;
export const HONK = 5;
export const tideAt = (W, t) => { const q = W.L.twist; return q.k === 'tide' ? q.mid + q.amp * Math.cos((t / q.every) * Math.PI * 2) : q.k === 'swamp' || q.k === 'sub' ? q.water : q.k === 'ride' ? q.low - .4 : 99; };
/** how deep the submarine is right now: 0 up, 1 under water. below 0: it is about to dive */
export const subAt = (W, t) => { const q = W.L.twist, u = t % q.every, s = (v) => v * v * (3 - 2 * v); return u < q.up - 1.8 ? 0 : u < q.up ? -.001 : u < q.up + 1.5 ? s((u - q.up) / 1.5) : u < q.every - 1.5 ? 1 : 1 - s((u - q.every + 1.5) / 1.5); };
/** somebody pulled the brake: everybody slides */
export const brakeAt = (W, t) => { for (const q of W.toys) if (q.k === 'brake') { const u = t - q.t; if (u >= .12 && u < 1) return Math.min(1, (u - .12) * 8, (1 - u) * 5); } return 0; };
/** somebody rang the bell: loose roof tiles slide off the church tower. [x, y, seconds since it let go, who rang, tile] */
export const tilesAt = (W, t) => { const l = []; if (!W.tiles) return l; for (const z of W.toys) if (z.k === 'bell' && z.t > -9) for (const q of W.tiles) { const v = t - z.t - W.L.twist.warn - q.d; if (v < -W.L.twist.warn - q.d || v > q.v) continue; const [x, y] = v > 0 ? q.at(v) : [q.x, 5.1]; l.push([x, y, v, z.by, q]); } return l; };
export const ENGINE = [1.3, 3];
export const moverAt = (W, m, t) => { if (m.sub) return [m.x, m.y + Math.max(0, subAt(W, t)) * W.L.twist.down]; if (m.raft) return [m.x + .25 * Math.sin(t * .9 + m.ph), tideAt(W, t) - .35 + .06 * Math.sin(t * 2.1 + m.ph)]; const s = Math.sin((own(m, t) / m.T + m.ph) * Math.PI * 2 - Math.PI / 2); return [m.x + m.ax * s, m.y + m.ay * s]; };
export const clubAt = (z, t) => { const a = z.a * Math.sin((own(z, t) / z.T + z.ph) * Math.PI * 2); return [z.x + Math.sin(a) * z.l, z.y + Math.cos(a) * z.l, a]; };
export const sawAt = (z, t) => { const s = Math.sin((own(z, t) / z.T + z.ph) * Math.PI * 2); return [z.x + z.ax * s, z.y + z.ay * s]; };
export const bulAt = (z, t) => { const q = ((own(z, t) / z.T + z.ph) % 1) * z.T * z.v; return q < z.len && !jammed(z, t) ? [z.x + z.dx * q, z.y + z.dy * q, q] : null; };
export const fireAt = (z, t) => { const q = ((own(z, t) / z.T + z.ph) % 1) * z.T; return jammed(z, t) ? 0 : q < z.on ? 1 : q > z.T - .4 ? -1 : 0; };            // 1 burning, -1 about to
export const fishAt = (z, t) => { const q = (((own(z, t) / z.T + z.ph) % 1) * z.T) / z.air; return q < 1 && !jammed(z, t) ? [z.x, z.y - z.up * 4 * q * (1 - q), q] : null; };
export const boltAt = (W, t) => { const q = W.L.twist; if (q.k !== 'bolts') return null; const k = Math.floor(t / q.every), u = t - k * q.every, n = W.L.bolts.length, b = W.L.bolts[Math.floor(hash(W.seed, 500 + k) * n) % n]; return u > q.every - .2 ? [b, 1, k] : u > q.every - .2 - q.warn ? [b, (u - (q.every - .2 - q.warn)) / q.warn - 1, k] : null; };   // [beam, below 0 warning, 1 strike]
/** every beam that sparks or strikes right now: the storm's own, and all of them after somebody pressed the button */
export const boltsAt = (W, t) => { const b = boltAt(W, t), l = b ? [b] : []; for (const q of W.toys) if (q.k === 'zap') { const u = t - q.t; if (u >= 0 && u < 1.3) for (const e of W.L.bolts) l.push([e, u < 1.1 ? u / 1.1 - 1 : 1, 'z' + q.t.toFixed(2), q.by]); } return l; };
/** the log in the jungle: it hangs pulled back, swings twice and is caught again */
export const logAt = (q, t) => { const u = t - q.t, a = u >= 0 && u < q.T * 2 ? -q.A * Math.cos((u / q.T) * Math.PI * 2) : -q.A; return [q.x + Math.sin(a) * q.l, q.y + Math.cos(a) * q.l, a, u >= 0 && u < q.T * 2 ? Math.sign(Math.sin((u / q.T) * Math.PI * 2)) : 0]; };
/** the tank's shell, from the moment somebody lands on its hatch */
export const shellAt = (q, t) => { const u = t - q.t - .25; return u < 0 || u > 2 || (q.hit > q.t && t >= q.hit) ? null : [q.gun[0] + q.v[0] * u, q.gun[1] + q.v[1] * u + .5 * q.g * u * u, Math.atan2(q.v[1] + q.g * u, q.v[0])]; };
export const windAt = (W, t) => { const q = W.L.twist; if (q.k !== 'wind') return 0; const k = Math.floor(t / q.every), u = t - k * q.every - (q.every - q.on); if (u < -1) return 0; const d = hash(W.seed, 700 + k) < .5 ? -1 : 1; return u < 0 ? d * .001 : d * Math.min(1, u * 3, (q.on - u) * 3); };   // tiny = about to blow

/** touching something deadly? returns the hazard */
export function hurt(W, x, y, t, gr) {
  const x0 = x - .28, x1 = x + .28, y0 = y - 1.0, y1 = y - .08;
  for (const z of W.haz) {
    if (z.hu > t || (z.k === 'fish' && t < W.honk + HONK)) continue;
    if (z.k === 'box') { const b = z.b; if (x1 > b[0] && x0 < b[2] && y1 > b[1] && y0 < b[3]) return z; continue; }
    let q; if (z.k === 'fire') { if (fireAt(z, t) === 1) { const b = z.b; if (x1 > b[0] && x0 < b[2] && y1 > b[1] && y0 < b[3]) return z; } continue; }
    if (Math.abs(x - z.x) > 19 || Math.abs(y - z.y) > 19) continue;
    q = z.k === 'club' ? clubAt(z, t) : z.k === 'saw' ? sawAt(z, t) : z.k === 'bul' ? bulAt(z, t) : fishAt(z, t); if (!q) continue;
    const dx = q[0] - clamp(q[0], x0, x1), dy = q[1] - clamp(q[1], y0, y1); if (dx * dx + dy * dy < z.r * z.r) return z;
  }
  const T = W.L.twist; if (y - .4 > tideAt(W, t)) return { by: -1, why: T.k === 'ride' ? 'track' : 'water' };
  if (W.tiles) for (const q of tilesAt(W, t)) if (q[2] > 0 && Math.abs(q[0] - x) < .66 && q[1] > y0 - .2 && q[1] < y1 + .2) return { by: -1, why: 'tile', who: q[3] };
  for (const q of W.toys) if (q.k === 'engine' && t - q.t > ENGINE[0] && t - q.t < ENGINE[1]) { const b = q.box; if (x1 > b[0] && x0 < b[2] && y1 > b[1] && y0 < b[3]) return { by: -1, why: 'engine', who: q.by }; }
  if (gr && W.L.bolts) for (const b of boltsAt(W, t)) if (b[1] === 1 && Math.abs(y - b[0][1]) < .05 && x > b[0][0] - .3 && x < b[0][0] + b[0][2] + .3) return { by: -1, why: 'bolt', who: b[3] };
  return null;
}

// ------------------------------------------------------------------ moving one player for one tick
export const newPlayer = (i, c, x, y) => ({ i, c, x, y, vx: 0, vy: 0, f: 1, gr: true, wl: 0, cy: 0, bf: 0, jh: true, lk: 0, ws: 0, wh: 0, wc: 0, ck: 0, lw: 0, wt: 0, drop: 0, on: -1, st: 0, up: 0, tp: 0, hb: -1, ht: 0, cr: -1, fin: 0, q: 0, bo: 0, land: 0, cn: 0 });   // st: 0 running, 1 at the flag, 2 out
const blockX = (W, x, y, d) => { const cx = Math.floor(x + d * HW), a = Math.floor(y - P.h + E * 50), b = Math.floor(y - E * 50); for (let j = a; j <= b; j++) if (solid(W, cx, j) === 1) return [cx, j]; return null; };
function goX(W, p, dx) {
  if (!dx) return null; const d = Math.sign(dx), nx = p.x + dx, hit = blockX(W, nx + d * E, p.y, d);
  if (!hit) { p.x = nx; return null; } p.x = d > 0 ? hit[0] - HW - E * 2 : hit[0] + 1 + HW + E * 2; return hit;
}
function goY(W, p, dy, t) {
  if (!dy) return null; const a = Math.floor(p.x - HW + E * 60), b = Math.floor(p.x + HW - E * 60);
  if (dy > 0) {
    const y1 = p.y + dy, r = Math.floor(y1); let hit = null;
    for (let i = a; i <= b; i++) { const s = solid(W, i, r); if (s === 1 || (s === 2 && p.y <= r + .02 && p.drop <= 0)) if (!hit || Math.abs(i + .5 - p.x) < Math.abs(hit[0] + .5 - p.x)) hit = [i, r, s]; }
    if (hit) { p.y = r; return hit; } p.y = y1; return null;
  }
  const y1 = p.y + dy, r = Math.floor(y1 - P.h); let hit = null; for (let i = a; i <= b; i++) if (solid(W, i, r) === 1) hit = [i, r];
  if (!hit) { p.y = y1; return null; }
  for (const s of [.12, .24, -.12, -.24]) { const q = p.x + s, a2 = Math.floor(q - HW + E * 60), b2 = Math.floor(q + HW - E * 60); let ok = true; for (let i = a2; i <= b2; i++) if (solid(W, i, r) === 1) ok = false; if (ok && !blockX(W, q, p.y, 1) && !blockX(W, q, p.y, -1)) { p.x = q; p.y = y1; return null; } }   // slip round a corner
  p.y = r + 1 + P.h; return hit;
}
/** is there room for a player here? */
export const clear = (W, x, y) => { const a = Math.floor(x - HW + .05), b = Math.floor(x + HW - .05), c = Math.floor(y - P.h + .05), d = Math.floor(y - .05); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) if (solid(W, i, j) === 1) return false; return true; };
const OUT = [[0, -1], [-1, 0], [1, 0], [0, 1], [-.7, -.7], [.7, -.7]];
/** something solid came down on a player: out to the nearest free spot */
function unstick(W, p) { if (clear(W, p.x, p.y)) return; for (let r = .06; r < 4; r += .06) for (const [u, v] of OUT) if (clear(W, p.x + u * r, p.y + v * r)) { p.x += u * r; p.y += v * r; p.on = -1; return; } }
const SUB = 2;
function leap(p, w, ev) { p.vx = -w * P.wx; p.vy = -P.wy; p.f = -w; p.lk = .12; p.up = 1; p.ws = 0; p.ck = 0; p.wt = 0; if (ev) ev.push({ k: 'wjump', i: p.i, x: p.x + w * .4, y: p.y - .4, d: w }); p.wl = 0; }
/** inp: x -1..1, j jump held, d down held. ev: optional list for sounds */
export function moveP(W, p, inp, t, ev) {
  if (p.cn > 0) { p.cn -= DT; p.jh = !!inp.j; if (p.cn <= 0) { const q = W.toys.find((e) => e.k === 'cannon'); p.cn = 0; p.x = q.x + .95; p.y = q.y - 1.75; p.vx = q.v[0]; p.vy = q.v[1]; p.f = 1; p.up = 0; p.lk = .1; p.gr = false; p.on = -1; if (ev) ev.push({ k: 'cannon', i: p.i, x: p.x, y: p.y }); } return null; }
  let ax = inp.x || 0; const press = inp.j && !p.jh; p.jh = !!inp.j; p.cy -= DT; p.bf = press ? P.buffer : p.bf - DT; p.drop -= DT; p.wc -= DT; p.ck -= DT; p.tp -= DT; p.bo -= DT; p.land -= DT;
  if (inp.d && p.gr && p.on < 0) { const r = Math.floor(p.y + .01), a = Math.floor(p.x - HW + .01), b = Math.floor(p.x + HW - .01); let thin = true; for (let i = a; i <= b; i++) if (solid(W, i, r) === 1) thin = false; if (thin) { p.drop = .16; p.gr = false; } }
  // standing on something that moves
  if (p.on >= 0) { const m = W.mov[p.on], [mx, my] = moverAt(W, m, t), [ox] = moverAt(W, m, t - DT); goX(W, p, mx - ox); if (p.x + HW < mx || p.x - HW > mx + m.w) p.on = -1; else { const up = p.y - my; if (up > 0) { const r = Math.floor(my - P.h), a = Math.floor(p.x - HW + .01), b = Math.floor(p.x + HW - .01); let head = false; for (let i = a; i <= b; i++) if (solid(W, i, r) === 1) head = true; if (head) { p.on = -1; p.drop = .3; p.gr = false; } else p.y = my; } else p.y = my; } }
  let sp = P.run, jp = P.jump, mud = false;
  if (p.gr) { for (const b of W.mud) if (p.x > b[0] - .2 && p.x < b[2] + .2 && Math.abs(p.y - b[3]) < .1) mud = true; if (mud) { sp *= .42; jp *= .7; } }
  if (p.lk > 0) { p.lk -= DT; ax = 0; }
  // the ground carries you
  let gv = 0; if (p.gr && p.on < 0) { const f = feat(W, Math.floor(p.x), Math.floor(p.y + .01)); if (f === 5 || f === 6) { const z = W.mach.get(ownAt(W, Math.floor(p.x), Math.floor(p.y + .01))); if (!z || !(z.hu > t)) gv = f === 5 ? 3.6 : -3.6; } }
  {
    if (p.lk <= 0) { const tg = ax * sp; if (Math.abs(p.vx) > sp + .1 && (!ax || Math.sign(ax) === Math.sign(p.vx))) p.vx = toward(p.vx, tg, (p.gr ? 40 : 13) * DT); else p.vx = toward(p.vx, tg, (p.gr ? (ax ? P.accG : P.fric) : ax ? P.accA : P.drag) * DT); }
    if (ax) p.f = ax > 0 ? 1 : -1;
    const wind = windAt(W, t); if (Math.abs(wind) > .01 && openSky(W, p)) p.vx += wind * W.L.twist.force * DT * (p.gr ? 1 : 1.25) * (p.gr && ax ? 1.2 : 1);
    const br = W.L.twist.k === 'ride' ? brakeAt(W, t) : 0; if (br > 0 && p.gr && p.vx < 8) p.vx += 80 * br * DT;
    for (const q of W.fans) { const b = q.b; if (q.hu > t) continue; if (p.x + .3 > b[0] && p.x - .3 < b[2] && p.y - .1 > b[1] && p.y - P.h + .1 < b[3]) { if (q.dy) { p.vy = clamp(p.vy + q.dy * 95 * DT, -10.5, 24); if (q.dy < 0 && p.gr) { p.gr = false; p.on = -1; } } else p.vx = clamp(p.vx + q.dx * 78 * DT, -14, 14); } }
    if (!p.gr) { const slide = p.wl && p.vy > 0 && (Math.sign(ax) === p.wl || (!ax && p.ck > 0)); p.vy = Math.min(p.vy + P.g * (p.vy > 0 ? 1.1 : 1) * DT, slide ? Math.max(P.slide, p.vy - 60 * DT) : P.fall); }
    if (!inp.j && p.up && p.vy < 0) { p.vy *= P.cut; p.up = 0; }
    if (p.bf > 0) {
      if (p.gr || p.cy > 0) { p.vy = -jp; p.vx += gv; p.gr = false; p.on = -1; p.cy = 0; p.bf = 0; p.up = 1; if (ev) ev.push({ k: 'jump', i: p.i, x: p.x, y: p.y }); }
      else if ((p.wl || p.wt > 0) && p.wc <= 0) {                    // on a wall: a tap is a hop straight up, so tapping climbs. Steering away leaps right off, even a moment too late
        if (ax && Math.sign(ax) === -(p.wl || p.lw)) { p.bf = 0; leap(p, p.wl || p.lw, ev); }
        else if (p.wl) { p.bf = 0; p.vy = -P.climb; p.vx = 0; p.f = p.wl; p.ws = p.wl; p.wh = 0; p.wc = P.again; p.ck = .5; p.up = 0; if (ev) ev.push({ k: 'climb', i: p.i, x: p.x + p.wl * .4, y: p.y - .2, d: p.wl }); }
      }
    }
    if (p.ws) { if (!inp.j) p.ws = 0; else if ((p.wh += DT) >= P.hold) { if (p.wl === p.ws) leap(p, p.ws, ev); p.ws = 0; } }        // the button is still down: leap off the wall
  }
  if (p.vy > 0) p.up = 0;
  const was = p.gr, vy0 = p.vy; p.gr = false; p.wl = 0; let floor = null;
  const y0 = p.y; if (p.on >= 0) p.gr = true;
  for (let s = 0; s < SUB; s++) {
    const hx = goX(W, p, ((p.vx + gv) * DT) / SUB);
    if (hx) { const f = feat(W, hx[0], hx[1]); if (f === 2 && p.vx < 0) { p.vx = 15; p.vy = Math.min(p.vy, -9); p.lk = .16; p.f = 1; bounce(W, p, hx, ev); } else if (f === 4 && p.vx > 0) { p.vx = -15; p.vy = Math.min(p.vy, -9); p.lk = .16; p.f = -1; bounce(W, p, hx, ev); } else p.vx = 0; }
    if (p.on >= 0) continue;
    const dy = was && p.vy >= 0 && p.vy < 2 ? .02 : (p.vy * DT) / SUB, hy = goY(W, p, dy, t);
    if (hy) {
      const f = feat(W, hy[0], hy[1]);
      if (dy > 0) { if ((f === 1 || f === 7 || f === 9) && !mud) { p.vy = f === 7 ? -23 : f === 9 ? -21.5 : -21; p.gr = false; p.up = 0; p.cy = 0; bounce(W, p, hy, ev); break; } if (f === 8) { p.vy = -23.5; p.vx = 9.5; p.f = 1; p.lk = .22; p.gr = false; p.up = 0; p.cy = 0; p.bo = .3; if (ev) ev.push({ k: 'seat', i: p.i, x: p.x, y: p.y }); break; } floor = hy; p.gr = true; p.vy = 0; } else if (f === 3) { p.vy = 15; bounce(W, p, hy, ev); } else p.vy = Math.max(p.vy, 0);
    }
  }
  // lifts and rafts: solid on top only
  if (!p.gr && p.vy >= 0 && p.drop <= 0) for (let i = 0; i < W.mov.length; i++) { const m = W.mov[i], [mx, my] = moverAt(W, m, t), [, oy] = moverAt(W, m, t - DT); if (p.x + HW > mx + .05 && p.x - HW < mx + m.w - .05 && y0 <= oy + .12 && p.y >= my - .02) { p.on = i; p.y = my; p.gr = true; p.vy = 0; break; } }
  let side = 0; for (const m of W.mov) if (m.hard && W.mov[p.on] !== m) side = side || boxHit(W, p, m, t);
  for (const q of W.toys) if (q.k === 'cannon' && p.vy > 0 && !p.gr && Math.abs(p.x - q.x - .52) < .62 && p.y > q.y - 1.75 && p.y < q.y - .95) { p.cn = .62; p.x = q.x; p.y = q.y - .1; p.vx = p.vy = 0; p.wl = p.ws = 0; if (ev) ev.push({ k: 'load', i: p.i, x: p.x, y: p.y }); return null; }
  if (p.gr) { p.cy = P.coyote; p.wt = 0; if (!was) { p.land = .16; if (ev) ev.push({ k: 'land', i: p.i, x: p.x, y: p.y, v: vy0 }); } if (gv && !was) p.vx = clamp(p.vx, -P.run, P.run); }
  else { if (blockX(W, p.x + .06, p.y - .1, 1)) p.wl = 1; else if (blockX(W, p.x - .06, p.y - .1, -1)) p.wl = -1; if (p.wl && (p.x < .6 || p.x > W.w - .6)) p.wl = 0; if (side) p.wl = side; if (p.wl) { p.lw = p.wl; p.wt = .1; } else p.wt -= DT; }
  return floor;
}
/** a solid thing that moves (the container, the submarine's tower). 1 or -1: the player touches its side */
function boxHit(W, p, m, t) {
  const [x0, y0] = moverAt(W, m, t), x1 = x0 + m.w, y1 = y0 + m.h, l = p.x + HW - x0, r = x1 - p.x + HW, u = p.y - y0, d = y1 - p.y + P.h; if (u <= .02 || d <= .02 || l < -.03 || r < -.03) return 0;
  if (l > 0 && r > 0) { if (d < .5 && d < l && d < r && p.vy <= 0) { p.y = y1 + P.h; p.vy = Math.max(p.vy, 0); return 0; } if (l < r) { p.x = x0 - HW - E; p.vx = Math.min(p.vx, 0); } else { p.x = x1 + HW + E; p.vx = Math.max(p.vx, 0); } }
  return u > .3 ? (l < r ? 1 : -1) : 0;
}
const bounce = (W, p, c, ev) => { p.bo = .3; if (ev) ev.push({ k: 'boing', i: p.i, x: p.x, y: p.y, c }); };
const openSky = (W, p) => { const x = Math.floor(p.x), y = Math.floor(p.y - .5); for (let j = y; j > y - 9; j--) if (solid(W, x, j) === 1) return false; return true; };

// ------------------------------------------------------------------ a whole run
export function newRun(level, items, who, seed) {
  const W = makeWorld(level, items, seed), [sx, sy, sw] = level.start, n = who.length;
  return { W, t: 0, P: who.map((c, i) => c && newPlayer(i, c, sx + .5 + (sw - 1) * ((i + .5) / n), sy)), ev: [], order: [], kos: [], over: false };
}
const alive = (p) => p && p.st === 0;
export function sees(W, x0, y0, x1, y1) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 5); for (let i = 1; i < n; i++) if (solid(W, Math.floor(x0 + ((x1 - x0) * i) / n), Math.floor(y0 + ((y1 - y0) * i) / n)) === 1) return false; return true; }

function ko(R, p, z) {
  if (p.st !== 0) return; p.st = 2; const by = z.by === undefined ? -1 : z.by, it = by >= 0 ? R.W.items[by] : null; let shooter = -1; if (p.hb >= 0 && R.t - p.ht < 2 && p.hb !== p.i) shooter = p.hb;
  if (p.cr >= 0) { R.W.shiny[p.cr].by = -1; p.cr = -1; } R.kos.push({ i: p.i, item: by, trap: it ? it.by : -1, shooter, why: z.why, t: R.t }); R.ev.push({ k: 'ko', i: p.i, x: p.x, y: p.y, why: z.why, vx: p.vx, vy: p.vy, trap: it ? it.by : -1, shooter });
}
function boom(R, x, y, r, by, why, who = -1, shove = true) {
  for (const p of R.P) if (alive(p) && p.cn > 0) p.safe = true; else if (p) p.safe = false;
  const W = R.W; R.ev.push({ k: 'boom', x, y, r }); const fx = Math.floor(x), fy = Math.floor(y);
  for (const p of R.P) if (alive(p) && !p.safe) { const cy = p.y - .55, d = Math.hypot(p.x - x, cy - y); if (d < r + .25 && sees(W, x, y - .15, p.x, cy)) { if (who >= 0) { p.hb = who; p.ht = R.t; } ko(R, p, { by, why }); } else if (shove && d < r + 1.6) { p.vx += ((p.x - x) / (d || 1)) * 9; p.vy -= 6; p.gr = false; p.on = -1; } }
  if (why !== 'mortar') for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (Math.hypot(i + .5 - x, j + .5 - y) < r) crash(R, i, j);          // wood does not survive that
  for (const q of W.drums) if (!q.gone && (q.t < 0 || q.t > R.t + .14) && Math.hypot(q.x + .5 - x, q.y + .5 - y) < r + .7) { q.t = R.t + .14; q.who = who; }
  for (const q of W.mines) if (!q.gone && q.t < 0 && Math.hypot(q.x - x, q.y - y) < r + .5) q.t = R.t - .22;
  for (const q of W.bould) if (q.st === 0 && Math.hypot(q.x - x, q.y - 1 - y) < r + 1) q.t = R.t - 1;
}
const push = (R, p, by, vx, vy) => { p.vx = vx; p.vy = Math.min(p.vy, vy); p.gr = false; p.on = -1; p.lk = Math.max(p.lk, .14); p.hb = by; p.ht = R.t; R.ev.push({ k: 'hit', i: p.i, x: p.x, y: p.y - .6 }); };

export const JAM = 3;
/** stops a machine for a moment. It goes on where it stopped */
function jam(R, z, x, y) { if (z.hu > R.t + JAM - .3) return; z.ha = own(z, R.t); z.hu = R.t + JAM; R.ev.push({ k: 'jam', x, y }); }
/** a wooden crate bursts */
function crash(R, cx, cy) {
  const W = R.W, n = ownAt(W, cx, cy), id = n >= 0 && W.items[n].id; if (id !== 'crate' && id !== 'stack') return false;
  setCell(W, cx, cy, 0); W.own[(cy + W.OY) * W.w + cx] = -1; W.broke.push([cx, cy]); R.ev.push({ k: 'crash', x: cx + .5, y: cy + .5 }); return true;
}
/** the tank's shell hits a cell: crates burst, machines stop */
function hitItem(R, cx, cy) { const n = ownAt(R.W, cx, cy); if (n < 0 || crash(R, cx, cy)) return; const z = R.W.mach.get(n); if (z) jam(R, z, cx + .5, cy + .5); }
/** somebody came down on something: machines jam under their feet, and a fuel drum starts to hiss */
const STOMP = new Set(['turret', 'vent', 'fan', 'barrel']);
function landOn(R, p) {
  const W = R.W, y = Math.floor(p.y + .02); let n = -1, x = 0; for (const a of [0, -HW + .06, HW - .06]) { x = Math.floor(p.x + a); n = ownAt(W, x, y); if (n >= 0) break; } if (n < 0) return; const id = W.items[n].id;
  if (STOMP.has(id)) { const z = W.mach.get(n); if (z) jam(R, z, x + .5, y + .3); }
  else if (id === 'drum') for (const k of W.drums) if (k.n === n && !k.gone && k.t < 0) { k.t = R.t + 1; k.who = p.i; R.ev.push({ k: 'fuse', x: k.x + .5, y: k.y }); }
}
/** somebody set off a toy of the level. false: it is still busy */
function toy(R, n, who) { const q = R.W.toys[n]; if (!q || R.t - q.t < q.cd) return false; q.t = R.t; q.by = who; q.done = false; if (q.k === 'horn') R.W.honk = R.t; R.ev.push({ k: 'toy', n, toy: q.k, x: q.at ? q.at[0] : q.x, y: q.at ? q.at[1] : q.y, i: who }); return true; }
function stepToys(R) {
  const W = R.W, t = R.t;
  W.toys.forEach((q, n) => {
    if (q.at) for (const p of R.P) if (alive(p) && p.gr && Math.abs(p.x - q.at[0]) < .5 && Math.abs(p.y - q.at[1]) < .06) { if (q.on !== p.i && toy(R, n, p.i)) q.on = p.i; } else if (q.on === p.i) q.on = -1;       // step on it. Standing still does it only once
    if (q.k === 'log') {
      const [x, y, , d] = logAt(q, t); if (d) for (const p of R.P) if (alive(p) && !(p.cn > 0) && t - (p.lg === undefined ? -9 : p.lg) > .7 && Math.abs(p.x - x) < 1.5 && p.y > y - .42 && p.y - 1.05 < y + .42) { p.lg = t; push(R, p, q.by === p.i ? -1 : q.by, d * 17, -9); R.ev.push({ k: 'thump', x: p.x, y: p.y - .5 }); }
    } else if (q.k === 'tank' && !q.done && t > q.t) {
      const s = shellAt(q, t); if (!s) { if (t - q.t > 2) q.done = true; } else { const hit = solid(W, Math.floor(s[0]), Math.floor(s[1])) === 1 || R.P.some((p) => alive(p) && Math.hypot(p.x - s[0], p.y - .55 - s[1]) < .75 && !(p.cn > 0)); if (hit || s[0] > W.w - .2) { q.hit = t; q.done = true; hitItem(R, Math.floor(s[0]), Math.floor(s[1])); boom(R, s[0], s[1], 1.7, -1, 'tank', q.by); } }
    } else if (q.k === 'engine') { if (!q.done && t - q.t >= ENGINE[0]) { q.done = true; R.ev.push({ k: 'engine', x: (q.box[0] + q.box[2]) / 2, y: q.box[3] }); }
    } else if (q.k === 'zap') { const u = t - q.t; if (u >= 1.1 && !q.done) { q.done = true; for (const b of W.L.bolts) R.ev.push({ k: 'bolt', b }); } }
  });
}
/** the part of a tick that only concerns one player. People on another device use it to move their own creature right away */
export function stepOne(R, p, q, t, ev) {
  const W = R.W; if (!(p.cn > 0)) unstick(W, p); const floor = moveP(W, p, q, t, ev);
  if (floor && floor[2] === 2) for (const k of W.planks) if (k.t < 0 && k.y === floor[1] && k.x + 1 > p.x - .3 && k.x < p.x + .3) { k.t = t; if (ev) ev.push({ k: 'creak', x: k.x + .5, y: k.y }); }
  if (floor) for (const k of W.pads) if (k.t < 0 && k.back < t && k.y === floor[1] && k.x + 1 > p.x - .3 && k.x < p.x + .3) k.t = t;
  // foxholes
  if (p.tp <= 0) for (const k of W.holes) for (const [a, b] of [[k.a, k.b], [k.b, k.a]]) if (p.tp <= 0 && Math.abs(p.x - a[0]) < .42 && Math.abs(p.y - a[1]) < .35 && clear(W, b[0], b[1] - .05)) { if (ev) ev.push({ k: 'hole', x: a[0], y: a[1], x2: b[0], y2: b[1], i: p.i }); p.x = b[0]; p.y = b[1] - .05; p.vy = -10.5; p.gr = false; p.on = -1; p.cy = 0; p.tp = .9; }
}
/** loose planks and lily pads give way */
export function stepFloors(R, t, ev) {
  const W = R.W;
  for (const k of W.planks) if (k.t >= 0 && !k.gone && t - k.t > .42) { k.gone = true; setCell(W, k.x, k.y, 0); if (ev) ev.push({ k: 'plank', x: k.x + .5, y: k.y }); }
  for (const k of W.pads) { if (k.t >= 0 && t - k.t > .5) { k.t = -1; k.back = t + 2.2; k.off = true; setCell(W, k.x, k.y, 0); if (ev) ev.push({ k: 'sink', x: k.x + .5, y: k.y }); } else if (k.off && t > k.back) { k.off = false; setCell(W, k.x, k.y, 2); } }
}
/** one tick. inp[i] = {x, j, d} */
export function step(R, inp) {
  const W = R.W, t = (R.t += DT), ev = R.ev;
  for (const p of R.P) {
    if (!alive(p)) continue; const q = inp[p.i] || {}, air = !p.gr; stepOne(R, p, q, t, ev); if (air && p.gr && p.on < 0) landOn(R, p);
    if (q.d && !q.x && !q.j) { p.q += DT; if (p.q > 1.7) { ev.push({ k: 'white', i: p.i, x: p.x, y: p.y }); ko(R, p, { by: -1, why: 'gaveup' }); continue; } } else p.q = 0;
    W.shiny.forEach((k, n) => { if (k.by < 0 && !k.done && p.cr < 0 && Math.abs(p.x - k.x) < .75 && Math.abs(p.y - .6 - k.y) < .85) { k.by = p.i; p.cr = n; ev.push({ k: 'shiny', i: p.i, x: k.x, y: k.y }); } });
    if (p.cn > 0) continue; const z = p.y > W.h + 1.6 ? { by: -1, why: 'fall' } : hurt(W, p.x, p.y, t, p.gr); if (z) { if (z.who >= 0) { p.hb = z.who; p.ht = t; } ko(R, p, z); continue; }
    const [gx, gy] = W.L.goal; if (Math.abs(p.x - gx - .5) < 1 && p.y > gy - 1.6 && p.y < gy + .6) { p.st = 1; p.fin = t; R.order.push(p.i); if (p.cr >= 0) { W.shiny[p.cr].done = true; W.shiny[p.cr].by = p.i; } ev.push({ k: 'flag', i: p.i, x: p.x, y: p.y, n: R.order.length }); }
  }
  if (W.toys.length) stepToys(R);
  stepFloors(R, t, ev);
  for (const k of W.mines) { if (k.gone) continue; if (k.t < 0) { for (const p of R.P) if (alive(p) && Math.abs(p.x - k.x) < .62 && p.y > k.y - .42 && p.y < k.y + .1) { k.t = t; ev.push({ k: 'click', x: k.x, y: k.y }); break; } } else if (t - k.t > .36) { k.gone = true; boom(R, k.x, k.y - .2, 1.7, k.n, 'mine', k.who === undefined ? -1 : k.who); } }
  for (const k of W.drums) if (!k.gone && k.t >= 0 && t >= k.t) { k.gone = true; setCell(W, k.x, k.y, 0); boom(R, k.x + .5, k.y + .5, 2.2, k.n, 'drum', k.who === undefined ? -1 : k.who); }
  for (const k of W.corks) {
    if (t < k.shut) continue; if (t - k.t > 1.25) { for (const p of R.P) if (alive(p) && Math.abs(p.x - k.x) < 1.55 && p.y > k.y - 1.7 && p.y < k.y + 1) { k.t = t; ev.push({ k: 'rustle', x: k.x, y: k.y }); break; } }
    const u = t - k.t; if (u > .3 && u < .52) { if (u - DT <= .3) ev.push({ k: 'chomp', x: k.x, y: k.y }); for (const p of R.P) if (alive(p) && Math.hypot(p.x - k.x, p.y - .55 - (k.y - .75)) < 1.12) ko(R, p, { by: k.n, why: 'corks' }); }
  }
  for (const k of W.bould) {
    if (k.st === 0) { if (k.t < 0) { for (const p of R.P) if (alive(p) && Math.abs(p.x - k.x) < 1.25 && p.y > k.y && p.y < k.y + 13 && sees(W, k.x, k.y + .1, p.x, p.y - .5)) { k.t = t; ev.push({ k: 'crack', x: k.x, y: k.y }); break; } } else if (t - k.t > .3) k.st = 1; }
    else if (k.st === 1) {
      k.vy = Math.min(k.vy + 46 * DT, 19); const y1 = k.y + k.vy * DT, r = Math.floor(y1); let hit = false; for (const a of [k.x - 1, k.x]) if (solid(W, a, r) === 1 && Math.floor(k.y) < r + (k.y === r ? 0 : 0)) hit = true; if (solid(W, k.x - 1, r) === 1 || solid(W, k.x, r) === 1) hit = true;
      for (const p of R.P) if (alive(p) && Math.abs(p.x - k.x) < 1.2 && p.y > k.y - 1.6 && p.y - P.h < y1) { if (k.who >= 0) { p.hb = k.who; p.ht = t; } ko(R, p, { by: k.n, why: 'boulder' }); }
      if (hit) { k.y = r; k.st = 2; for (const a of [k.x - 1, k.x]) for (const b of [r - 1, r - 2]) if (!solid(W, a, b)) setCell(W, a, b, 1); ev.push({ k: 'slam', x: k.x, y: k.y }); for (const q of W.mines) if (Math.abs(q.x - k.x) < 1.4 && Math.abs(q.y - k.y) < .5) q.t = t - .36; } else { k.y = y1; if (k.y > W.h + 6) k.st = 3; }
    }
  }
  if (W.shells) for (const k of W.shells) if (!k.said && t >= k.t - 1.2) { k.said = true; ev.push({ k: 'shell', x: k.x, y: k.y }); }
  const T = W.L.twist, was = t - DT;
  if (T.k === 'sub') { const u = t % T.every, v = was % T.every; if (u >= T.up - 1.8 && v < T.up - 1.8) ev.push({ k: 'dive', x: 20, y: 15 }); if (u >= T.every - 1.5 && v < T.every - 1.5) ev.push({ k: 'rise', x: 20, y: 17 }); }
  if (W.tiles) for (const q of W.toys) if (q.k === 'bell') for (const z of W.tiles) { const at = q.t + T.warn + z.d + z.v; if (z.hit && q.t > 0 && t >= at && was < at) ev.push({ k: 'tile', x: z.hit[0], y: z.hit[1] }); }
  if (W.L.twist.k === 'wind') { const n = Math.floor(t / W.L.twist.every); if (R.wk !== n && windAt(W, t)) { R.wk = n; ev.push({ k: 'gust' }); } }
  if (W.shells) for (const k of W.shells) if (!k.done && t >= k.t) { k.done = true; boom(R, k.x, k.y - .1, W.L.twist.r, -1, 'mortar', -1, false); }
  const bo = boltAt(W, t); if (bo && bo[1] < 0 && R.hk !== bo[2]) { R.hk = bo[2]; ev.push({ k: 'hum', x: bo[0][0] + bo[0][2] / 2, y: bo[0][1] }); } if (bo && bo[1] === 1 && R.bk !== bo[2]) { R.bk = bo[2]; ev.push({ k: 'bolt', b: bo[0] }); }
  if (t > TIME) for (const p of R.P) if (alive(p)) ko(R, p, { by: -1, why: 'time' });
  if (!R.P.some(alive)) R.over = true;
}

// ------------------------------------------------------------------ what a round is worth
export const PTS = { made: 3, first: 1, only: 2, trap: 1, shiny: 2, shot: 1, under: 1 };
/** kos and order of a finished run -> list of {i, k, n} and a verdict */
export function scoreRun(R, who, totals) {
  const on = who.map((c, i) => (c ? i : -1)).filter((i) => i >= 0), made = R.order, out = []; const add = (i, k, n = PTS[k]) => out.push({ i, k, n }); let v = 'ok';
  if (!made.length) return { list: [], verdict: 'none' };
  if (made.length === on.length && on.length > 1) v = 'easy';
  if (v === 'ok') {
    for (const i of made) add(i, 'made'); if (made.length === 1 && on.length > 1) add(made[0], 'only'); else if (on.length > 1) add(made[0], 'first');
    const lead = Math.max(...on.map((i) => totals[i] || 0)); for (const i of made) if (lead - (totals[i] || 0) >= 8) add(i, 'under');
    for (const k of R.kos) { if (k.trap >= 0 && k.trap !== k.i && who[k.trap]) add(k.trap, 'trap'); else if (k.shooter >= 0 && k.shooter !== k.i && who[k.shooter]) add(k.shooter, 'shot'); }
  }
  for (const q of R.W.shiny) if (q.done && q.by >= 0) add(q.by, 'shiny');
  return { list: out, verdict: v };
}
