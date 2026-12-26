// Computer players. They look for a way to the flag by trying moves ahead of time with the real rules (sim.js), then play it back.
import { moveP, hurt, solid, DT, P, TIME } from './sim.js?v=458df77b';
import { ITEMS, ITEM_IDS, cellsOf, turnsOf } from './items.js?v=458df77b';

/** how far every cell is from the flag, walking round walls */
export function field(W, noise = 0, rnd = Math.random) {
  const w = W.w, h = W.h + 6, D = new Float64Array(w * h).fill(1e9), [gx, gy] = W.L.goal, q = [[0, gx, gy - 1]]; const cost = new Float32Array(w * h); for (let i = 0; i < cost.length; i++) cost[i] = 1 + (noise ? rnd() * noise : 0);
  const id = (x, y) => (y + 6) * w + x; D[id(gx, gy - 1)] = 0;
  while (q.length) {                                                       // small world: a bucket-free Dijkstra is fine
    let b = 0; for (let i = 1; i < q.length; i++) if (q[i][0] < q[b][0]) b = i; const [d, x, y] = q[b]; q[b] = q[q.length - 1]; q.pop(); if (d > D[id(x, y)]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= w || ny < -6 || ny >= W.h) continue; if (solid(W, nx, ny) === 1 || (dx && dy && (solid(W, x + dx, y) === 1 || solid(W, x, y + dy) === 1))) continue; const nd = d + Math.hypot(dx, dy) * cost[id(nx, ny)] * (dy > 0 ? 1.25 : 1); if (nd < D[id(nx, ny)] - 1e-4) { D[id(nx, ny)] = nd; q.push([nd, nx, ny]); } }
  }
  return (x, y) => { const cx = Math.max(0, Math.min(w - 1, Math.floor(x))), cy = Math.max(-6, Math.min(W.h - 1, Math.floor(y - .5))); return D[id(cx, cy)]; };
}

const ACTS = [[1, 0], [1, 1], [-1, 0], [-1, 1], [0, 0], [0, 1]], LEN = 7;
class Heap { constructor() { this.a = []; } push(f, v) { const a = this.a; let i = a.length; a.push([f, v]); while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } } pop() { const a = this.a, r = a[0], l = a.pop(); if (a.length) { a[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[i][0] <= a[c][0]) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return r && r[1]; } get size() { return this.a.length; } }

export class Planner {
  /** blind: hazards this bot does not notice */
  constructor(W, p, t, { greed = 1.5, noise = 0, blind = null, rnd = Math.random, max = 26000, F = null } = {}) {
    this.W = W; this.F = F || field(W, noise, rnd); this.heap = new Heap(); this.seen = new Set(); this.max = max; this.n = 0; this.greed = greed; this.blind = blind; this.done = false; this.found = false;
    const s = { p: { ...p, st: 0 }, t, a: null, up: null, h: this.F(p.x, p.y) }; this.best = s; this.heap.push(0, s);
  }
  key(p, t) { return `${Math.round(p.x * 2.2)},${Math.round(p.y * 2.2)},${Math.round(p.vx / 4)},${Math.round(p.vy / 5)},${p.jh ? 1 : 0}${p.ws ? 'w' : ''},${Math.floor(t * 1.6)}${p.cn > 0 ? 'c' + Math.ceil(p.cn * 9) : ''}`; }
  work(ms) {
    const end = performance.now() + ms, W = this.W, [gx, gy] = W.L.goal, wasH = W.haz; if (this.blind) W.haz = W.haz.filter((z) => !this.blind.has(z)); let c = 0;
    while (!this.done) {
      if ((++c & 7) === 0 && performance.now() > end) break; const s = this.heap.pop(); if (!s || this.n > this.max) { this.done = true; break; }
      for (const a of ACTS) {
        const p = { ...s.p }; let t = s.t, ok = true, won = false; const inp = { x: a[0], j: a[1], d: false };
        for (let k = 0; k < LEN; k++) { t += DT; moveP(W, p, inp, t); if (p.y > W.h + 1 || hurt(W, p.x, p.y, t, p.gr) || this.extra(p, t)) { ok = false; break; } if (Math.abs(p.x - gx - .5) < .9 && p.y > gy - 1.5 && p.y < gy + .5) { won = true; break; } }
        this.n++; if (!ok || t > TIME - 2) continue; const k = this.key(p, t); if (!won && this.seen.has(k)) continue; this.seen.add(k);
        const h = this.F(p.x, p.y), q = { p, t, a, up: s, h }; if (h > 1e8) continue; if (won) { this.best = q; this.found = this.done = true; break; } if (h < this.best.h - .01) this.best = q; this.heap.push((t - s.t0 || t) + (h / P.run) * this.greed + (p.gr ? 0 : .02), q);
      }
    }
    W.haz = wasH; return this.done;
  }
  /** things with a memory: boulders, bushes, mines */
  extra(p, t) {
    const W = this.W, B = this.blind; for (const k of W.mines) if (!k.gone && !(B && B.has(k)) && Math.abs(p.x - k.x) < .7 && p.y > k.y - .5 && p.y < k.y + .1) return true;
    for (const k of W.corks) if (!(B && B.has(k)) && Math.hypot(p.x - k.x, p.y - .55 - (k.y - .75)) < 1.2) return true;
    for (const k of W.bould) if (k.st < 2 && !(B && B.has(k)) && Math.abs(p.x - k.x) < 1.2 && p.y > k.y && p.y < k.y + 12 && Math.abs(p.vx) < 6) return true;
    if (W.shells) for (const k of W.shells) if (Math.abs(t - k.t) < .1 && Math.hypot(p.x - k.x, p.y - .55 - k.y) < W.L.twist.r + .45) return true;
    return false;
  }
  path() { const l = []; for (let s = this.best; s && s.a; s = s.up) l.push(s); return l.reverse(); }
}

const SKILL = { easy: { blind: .50, wait: [.5, 1.6], greed: 2.2 }, normal: { blind: .30, wait: [.15, .9], greed: 1.8 }, hard: { blind: .12, wait: [.02, .3], greed: 1.4 } };
/** one bot during a run */
export class Bot {
  constructor(i, skill = 'normal', rnd = Math.random) { this.i = i; this.k = SKILL[skill] || SKILL.normal; this.rnd = rnd; this.plan = null; this.acts = null; this.reset(); }
  reset() { this.acts = null; this.plan = null; this.at = 0; this.t0 = 0; this.exp = null; this.tries = 0; this.last = 0; this.blind = null; this.lost = 0; }
  start(R) {
    this.reset(); const W = R.W, r = this.rnd; this.blind = new Set([...W.haz.filter((z) => z.by >= 0), ...W.mines, ...W.corks, ...W.bould].filter(() => r() < this.k.blind)); this.t0 = this.k.wait[0] + r() * (this.k.wait[1] - this.k.wait[0]); this.t0 = Math.round(this.t0 / DT) * DT; this.F = field(W, 1.1, r); this.go(R.P[this.i], this.t0, W);
  }
  go(p, t, W) { this.plan = new Planner(W, p, t, { greed: this.k.greed, blind: this.blind, rnd: this.rnd, F: this.F, max: W.L.think || 26000 }); this.t0 = t; this.acts = null; }
  /** give the bot some time to think; returns true when it has a plan */
  think(ms) { if (!this.plan || this.acts) return true; if (this.plan.work(ms)) { this.acts = this.plan.path(); this.ok = this.plan.found; return true; } return false; }
  input(R) {
    const p = R.P[this.i], o = { x: 0, j: false, d: false, s: false }; if (!p || p.st) return o; const t = R.t;
    if (this.acts) {
      const n = Math.round((t - this.t0) / DT);
      if (n >= 0) {
        let k = 0, q = null; const i = Math.floor(n / LEN); q = this.acts[i];
        if (n % LEN === 0 && i > 0 && this.acts[i - 1]) { const e = this.acts[i - 1].p; if (Math.abs(e.x - p.x) + Math.abs(e.y - p.y) > .35) this.off = true; }   // pushed off course
        if (q && !this.off) { o.x = q.a[0]; o.j = !!q.a[1]; this.stuck = 0; }
        else if (p.gr || p.wl || this.off) { this.off = false; this.tries++; if (this.plan && this.plan.done && !this.plan.found) this.lost = (this.lost || 0) + 1; if (this.tries < 14 && (this.lost || 0) < 5) this.go(p, Math.round((t + .1) / DT) * DT, R.W); else { this.acts = null; this.plan = null; } }
      }
    } else if (this.plan) this.think(3); else if (t > 3) { o.d = true; return o; }                 // no way out: white flag
    return o;
  }
}

// ------------------------------------------------------------------ building
/** can this item stand here? taken: Set of "x,y" already used */
export function fits(level, items, id, x, y, r, taken = null) {
  const d = ITEMS[id], [sx, sy, sw] = level.start, [gx, gy] = level.goal; taken = taken || usedCells(items);
  for (const [a, b] of cellsOf(id, r)) {
    const cx = x + a, cy = y + b; if (cx < 0 || cy < 0 || cx >= level.w || cy >= level.h - 1) return false;
    if (d.over) continue;
    if (level.g[cy * level.w + cx] !== '.') return false; if (taken.has(cx + ',' + cy)) return false;
    if (cx <= sx + sw && cy < sy && cy > sy - 5) return false; if (Math.abs(cx - gx) <= 1 && cy < gy && cy > gy - 4) return false;
  }
  if (d.ground) for (const [a, b] of cellsOf(id, r)) if (!isFloor(level, taken, items, x + a, y + b + 1)) return false;
  return true;
}
const isFloor = (level, taken, items, x, y) => { if (y >= level.h) return false; const c = level.g[y * level.w + x]; if ('#mwb'.includes(c)) return true; const k = taken.get && taken.get(x + ',' + y); return !!k && ITEMS[k].solid === 1 && k !== 'drum'; };
export function usedCells(items) { const m = new Map(); for (const it of items) { for (const [a, b] of cellsOf(it.id, it.r)) m.set(it.x + a + ',' + (it.y + b), it.id); if (it.x2 !== undefined) m.set(it.x2 + ',' + it.y2, it.id); } return m; }
/** items that lost what they stood on */
export const settle = (level, items) => { for (;;) { const t = usedCells(items), n = items.filter((it) => { const d = ITEMS[it.id]; if (!d.ground) return true; const ok = (x, y) => cellsOf(it.id, it.r).every(([a, b]) => isFloor(level, t, items, x + a, y + b + 1)); return ok(it.x, it.y) && (it.x2 === undefined || ok(it.x2, it.y2)); }); if (n.length === items.length) return n; items = n; } };

/** where a bot puts its item: near the way people take, but never so that nobody can pass */
export function choosePlace(level, items, id, rnd = Math.random, way = null) {
  const d = ITEMS[id], T = usedCells(items), c = []; const pts = way && way.length ? way : null;
  for (let n = 0; n < 260 && c.length < 26; n++) {
    let x, y; const r = (d.first || 0) + Math.floor(rnd() * turnsOf(id)); if (pts && rnd() < .8) { const q = pts[Math.floor(rnd() * pts.length)]; x = Math.floor(q[0] + (rnd() - .5) * 5); y = Math.floor(q[1] - 1 + (rnd() - .6) * 5); } else { x = Math.floor(rnd() * level.w); y = Math.floor(3 + rnd() * (level.h - 5)); }
    if (d.ground) for (let k = 0; k < 9 && !fits(level, items, id, x, y, r, T); k++) y++;
    if (fits(level, items, id, x, y, r, T)) c.push({ id, x, y, r: r & 3 });
  }
  if (!c.length) for (let y = 2; y < level.h - 1; y++) for (let x = 0; x < level.w; x++) if (fits(level, items, id, x, y, d.first || 0, T)) c.push({ id, x, y, r: d.first || 0 });
  return c;
}
