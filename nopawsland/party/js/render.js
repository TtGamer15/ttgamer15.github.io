// Draws a match. Reads the game (or what a host sent over the network); never changes the rules.
import { INK, LW, TAU, use, part, solidPart, flat, line, oval, box, lite, dark } from './draw.js?v=6058e4e3';
import { drawCreature, drawMob, drawFace, INFO, SIZE } from './art.js?v=6058e4e3';
import { put, puff, glow, light, shade, fire, cord, box as box3 } from './gfx.js?v=6058e4e3';
import { drawItem, still, chain, hang, beltPic, fanPic, coinPic, gunPic, GUN_AT, sizeOf } from './itemart.js?v=6058e4e3';
import { makeStage, loadStage, stageReady, stepStage, calmStage, shock, layer, deep, backThings, frontThings, water, PAL, behind } from './stage.js?v=6058e4e3';
import { ITEMS, cellsOf, blastAt } from './items.js?v=6058e4e3';
import { own, jammed, tideAt, moverAt, clubAt, sawAt, bulAt, fireAt, fishAt, boltsAt, windAt, TIME } from './sim.js?v=6058e4e3';
import { BOX } from './game.js?v=6058e4e3';
import { field } from './bots.js?v=6058e4e3';
import { BEFORE, textOf, loud, said, lineTime } from './eye.js?v=6058e4e3';

const NIGHT = '#1c0b55', NIGHT2 = '#28136f', NIGHT3 = '#341c88', PAPER = '#fff5d9', MUTED = '#c7bdf0', PINK = '#ff2e7e';
export const LANES = ['#19b3e6', '#ffb412', '#14d19c', '#ff5a7a', '#9d5ee8', '#8de79c', '#ff8a3d', '#fff0ae'];
export const pcol = (i) => LANES[i % LANES.length];
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t)), pop = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mixn = (a, b, t) => a + (b - a) * t;
const WORDS = { club: 'BONK!', mine: 'BOOM!', drum: 'KABOOM!', mortar: 'KABOOM!', corks: 'CHOMP!', spikes: 'OUCH!', wire: 'OUCH!', water: 'SPLASH!', boulder: 'SQUASH!', turret: 'RATATA!', saw: 'BZZZT!', vent: 'TOASTY!', bolt: 'ZAP!', tank: 'KABOOM!', barrel: 'CHOMP!', pirhino: 'CHOMP!', gaveup: 'NOPE!', time: 'TOO SLOW!', signal: 'CLONK!', track: 'BUMP!', tile: 'BONK!', engine: 'TOASTY!' };
const quick = (k, dt) => 1 - Math.exp(-dt * k);
const CYCLE = { glama: 2.3, norkleian: 2.0, hakopper: 2.6, crabbit: 1.9, dodillo: 1.9, crassus: 2.0, scrumbling: 1.9, arachey: 2.2 };
let c;

export class View {
  constructor(cv) { this.cv = cv; this.c = cv.getContext('2d'); this.panes = []; this.parts = []; this.words = []; this.rags = []; this.vis = []; this.mine = []; this.flash = 0; this.time = 0; this.sc = null; this.low = false; this.max = 2; this.resize(); }
  resize() { const d = Math.min(window.devicePixelRatio || 1, this.low ? 1.15 : this.max || 2), w = Math.max(300, this.cv.offsetWidth || innerWidth), h = Math.max(180, this.cv.offsetHeight || innerHeight); this.W = w; this.H = h; this.d = d; const pw = Math.round(w * d), ph = Math.round(h * d); if (this.cv.width !== pw || this.cv.height !== ph) { this.cv.width = pw; this.cv.height = ph; } }
  setLevel(L) { if (this.level === L && this.sc) return; this.level = L; this.sc = makeStage(L); this.sc.say = (n, x) => { if (this.onLive) this.onLive(n, x, L); }; this.panes = []; this.F = null; loadStage(L.id); }
  /** a screen that is taller than wide: a phone held upright */
  get tall() { return this.H > this.W * 1.15; }
  get cam() { return this.panes[0] && this.panes[0].cam; }
  paneAt(px, py) { return this.panes.find((q) => px >= q.x && px < q.x + q.w && py >= q.y && py < q.y + q.h) || this.panes[0]; }
  toLevel(px, py, q = this.paneAt(px, py)) { const k = q && q.cam; return k ? [(px - q.x - q.w / 2) / k.s + k.x, (py - q.y - q.h / 2) / k.s + k.y] : [0, 0]; }

  // ---------------------------------------------------------------- windows: one for everybody who plays on this screen, and a map of the whole place if there is room left
  layout(l) {
    const W = this.W, H = this.H, n = l.length, key = l.join() + '|' + W + 'x' + H; if (this.lay === key && this.panes.length) return; this.lay = key;
    const cols = n < 2 ? 1 : n === 2 ? (this.tall ? 1 : 2) : n < 5 ? 2 : this.tall ? 2 : n < 7 ? 3 : 4, rows = Math.max(1, Math.ceil(n / cols)), w = W / cols, h = H / rows, old = this.panes, L = n < 2 ? [n ? l[0] : -1] : l.concat(Array(cols * rows - n).fill(-1));
    this.panes = L.map((i, k) => { const o = old.find((q) => q.i === i); return { i, lx: 0, gy: null, out: 0, w8: -1, map: false, shake: 0, ...(o || {}), x: (k % cols) * w, y: Math.floor(k / cols) * h, w, h, n }; });
  }
  /** how big a cell is: close enough to see what is going on, on a phone as well as on a big screen */
  zoom(q) { return Math.max(Math.sqrt((q.w * q.h) / (q.n > 2 ? 250 : 300)), Math.min(38, q.w / 10.6)); }
  whole(q, top) { const L = this.level; return Math.max(Math.min(q.w / (L.w + .6), (q.h - top * .6) / (L.h + .2)), Math.min(q.w / (L.w + 11.4), q.h / 9)); }
  /** somebody who is out looks at another player: the one closest to the flag, or the next one */
  watch(i, dir) { const q = this.panes.find((v) => v.i === i), R = this.R; if (!q || !R || !R.P[i] || R.P[i].st === 0) return false; const l = R.P.filter((p) => p && p.st === 0).map((p) => p.i); if (!l.length) return false; const k = l.indexOf(q.w8); q.w8 = l[(k + dir + l.length) % l.length]; q.out = Math.max(q.out, 9); return true; }
  camera(G, q, dt, o) {
    const L = this.level, W = q.w, H = q.h, top = o.bare ? 0 : Math.min(54, this.H * .1) * (q.y ? 0 : 1), pad = o.pad || 0, R = G.R, on = (G.phase === 'run' || G.phase === 'ready') && R, all = this.whole(q, top); let x = L.w / 2, y = L.h / 2 - (top * .3) / all + pad * .5 / all, s = all, sp = 4.5, tight = 0;
    if (o.demo) {                                                  // behind the title: close to whoever is in front, in the upper part of the picture
      const l = R ? R.P.filter((p) => p && p.st === 0).sort((a, b) => this.ahead(b) - this.ahead(a)) : [], f = l.filter((p) => Math.abs(p.x - l[0].x) < 9 && Math.abs(p.y - l[0].y) < 6).slice(0, 3), m = (k) => f.reduce((a, p) => a + p[k], 0) / f.length; s = Math.max(W / 27, H / 20, all); const vw = W / s / 2, vh = H / s / 2;
      if (f.length) { q.hx = m('x') + 1.5; q.hy = m('y') - .7; } else if (q.hx === undefined) { q.hx = L.w * .3; q.hy = L.h * .5; } x = clamp(q.hx, vw - .3, L.w + .3 - vw); y = Math.max(q.hy + H * (o.under ? (H < 640 ? -.30 : -.23) : .15) / s, vh - (o.under ? 9 : 3.6)); y = Math.min(y, Math.max(vh - 3.6, L.h + H * (o.under ? .02 : .24) / s - vh)); sp = G.phase === 'run' ? 1.7 : 3.4;
    } else if (!o.bare && (G.phase === 'intro' || G.phase === 'eye')) { const b = this.introBox(G); s = b.s; x = L.w / 2; y = L.h / 2 + (H / 2 - b.my) / s; sp = G.phase === 'eye' ? 99 : 6;
    } else if (o.cam) { x = o.cam[0]; y = o.cam[1]; s = o.cam[2] ? W / o.cam[2] : all; } else if (q.i >= 0 && !q.map && !o.bare) {
      let tx = null, ty = 0, z = this.zoom(q); const eh = H - top - pad;
      if (on) {
        const me = R.P[q.i]; let p = me && me.st === 0 ? me : null; if (p) { q.w8 = -1; q.out = 0; } else { q.out += dt; const l = R.P.filter((v) => v && v.st === 0); if (q.out > (me && me.st === 1 ? 1.6 : 1.1) && l.length) { if (!l.some((v) => v.i === q.w8)) q.w8 = l.reduce((a, b) => (this.ahead(b) > this.ahead(a) ? b : a)).i; p = R.P[q.w8]; } }
        if (p) {
          const X = p.rx === undefined ? p.x : p.rx, Y = p.ry === undefined ? p.y : p.ry, vw = W / z / 2, vh = eh / z / 2; q.lx += (clamp(p.vx * .34, -3.4, 3.4) + p.f * 1.1 - q.lx) * quick(2.8, dt); if (q.gy === null || G.phase === 'ready') q.gy = Y;
          if (p.gr || p.wl || p.cn > 0) q.gy = Y; else q.gy = clamp(q.gy, Y - vh * .30, Y + vh * .42);           // up and down it waits until somebody stands again, so jumping does not shake the picture
          tx = X + q.lx * Math.min(1, vw / 9.5); ty = q.gy - 1.1 + (p.vy > 13 ? (p.vy - 13) * .28 : 0); sp = G.phase === 'ready' ? 4 : 5.2; q.hx = tx; q.hy = ty;
        } else if (q.hx !== undefined) { tx = q.hx; ty = q.hy; }
      } else if (G.phase === 'place' && !G.placed[q.i] && G.hand[q.i] && G.cur[q.i]) {
        z = Math.max(z * .8, all); const k = G.cur[q.i], [w, h] = sizeOf(G.hand[q.i], k.r), X = k.x + w / 2, Y = k.y + h / 2, vw = W / z / 2, vh = eh / z / 2; q.gy = null; sp = 4.6;
        if (o.point && q.cam) { const cy = q.cam.y + (top - pad) / 2 / z, mx = vw * .6, my = vh * .55; tx = clamp(q.cam.x, X - mx, X + mx); ty = clamp(cy, Y - my, Y + my); if (Math.abs(q.cam.s / z - 1) > .12) { tx = X; ty = Y; } } else { tx = X; ty = Y; }
      }
      if (tx !== null) { s = Math.max(z, Math.min(all, z)); const vw = W / s / 2, vh = eh / s / 2; x = vw * 2 > L.w + 1 ? L.w / 2 : clamp(tx, vw - .3, L.w + .3 - vw); y = clamp(ty, vh - 3.6, Math.max(vh - 3.6, L.h + .4 - vh)) - (top - pad) / 2 / s; tight = 1; }
    }
    const k = q.cam; if (!k) q.cam = { x, y, s }; else { const f = quick(sp, dt); k.x += (x - k.x) * f; k.y += (y - k.y) * f; k.s *= Math.pow(s / k.s, f); } void tight;
  }
  /** how far somebody is on the way to the flag, 0 to 1 */
  ahead(p) { if (!p) return 0; if (p.st === 1) return 1; const f = this.F, d = f ? f(p.x, p.y) : 1e9, v = this.v(p.i); if (d < 1e8 && this.F0) v.go = clamp(1 - d / this.F0, 0, .97); return v.go || 0; }
  /** is this spot near what a window shows? */
  near(x, y, m = 4) { return this.panes.some((q) => q.cam && Math.abs(x - q.cam.x) < q.w / q.cam.s / 2 + m && Math.abs(y - q.cam.y) < q.h / q.cam.s / 2 + m); }
  sees(x, y, m = 3) { const q = this.q, k = q.cam; return Math.abs(x - k.x) < q.w / k.s / 2 + m && Math.abs(y - k.y) < q.h / k.s / 2 + m; }
  /** a jolt, only in the windows that are close to it */
  jolt(v, x, y) { for (const q of this.panes) { if (!q.cam) continue; const far = x === undefined ? 0 : Math.max(Math.abs(x - q.cam.x) / (q.w / q.cam.s / 2), Math.abs(y - q.cam.y) / (q.h / q.cam.s / 2)); if (far < 1.5) q.shake = Math.max(q.shake || 0, v * (far > 1 ? .5 : 1)); } }
  /** how loud something at x, y is here, and from which side */
  hear(x, y) { if (x === undefined || !this.panes.length || !this.panes[0].cam) return { vol: 1, pan: 0 }; let b = null, m = 9; for (const q of this.panes) { if (!q.cam) continue; const d = Math.max(Math.abs(x - q.cam.x) / (q.w / q.cam.s / 2), y === undefined ? 0 : Math.abs(y - q.cam.y) / (q.h / q.cam.s / 2)); if (d < m) { m = d; b = q; } } const pan = b ? clamp((x - b.cam.x) / (b.w / b.cam.s / 2), -1, 1) * .7 : 0; return { vol: m < 1.05 ? 1 : Math.max(.12, 1 - (m - 1) * .85), pan }; }

  // ---------------------------------------------------------------- things that happen
  add(o) { const few = { dust: .75, puff: .55, chip: .5, spark: .5, wood: .6, conf: .55, fire: .75 }[o.k]; if (few && Math.random() > few) return; if (this.parts.length < (this.low ? 160 : 420)) this.parts.push({ t: 0, life: .6, g: 0, vx: 0, vy: 0, r: .1, rot: 0, vr: 0, drag: 1, k: 'dot', col: '#fff', ...o }); }
  puff(x, y, n, col, sp = 2, r = .16, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = sp * (.4 + Math.random() * .8); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .7 - .6, r: r * (.6 + Math.random() * .8), col, life: .35 + Math.random() * .35, drag: 4, k: 'dust', ...o }); } }
  word(s, x, y, col = PAPER, size = 1) { if (this.words.some((w) => w.s === s && w.t < .7 && Math.abs(w.x - x) < 4 && Math.abs(w.y - y) < 2.5)) return; this.words.push({ s, x, y, col, t: 0, size, a: (Math.random() - .5) * .3 }); }
  events(G, ev) {
    if (!this.level) this.setLevel(G.level);
    const P = PAL[this.level.area], S = this.sc;
    for (const e of ev) switch (e.k) {
      case 'phase': if (e.ph === 'eye' || e.ph === 'intro' || e.ph === 'pick' || e.ph === 'place') { this.rags = []; this.bits = []; if (S) calmStage(S); } if (e.ph === 'ready') { this.vis = []; this.rags = []; this.bits = []; if (S) { S.sq = {}; S.fx = {}; } } break;
      case 'jump': this.puff(e.x, e.y, 5, P.dust, 1.6, .13); break;
      case 'wjump': this.puff(e.x, e.y, 6, P.dust, 2, .13); break;
      case 'climb': this.puff(e.x, e.y, 3, P.dust, 1.5, .11); for (let i = 0; i < 3; i++) this.add({ x: e.x, y: e.y - Math.random() * .4, vx: -e.d * (1 + Math.random() * 2), vy: 1 - Math.random() * 2, g: 22, r: .05, k: 'chip', col: P.chip, vr: 8, life: .5 }); break;
      case 'fuse': break;
      case 'land': if (e.v > 7) this.puff(e.x, e.y, 4 + Math.min(8, e.v / 2), P.dust, 1.4 + e.v * .08, .14); break;
      case 'boing': this.puff(e.x, e.y, 7, '#e3a3ff', 3, .12); if (e.c) { this.sc.sq[e.c[0] + ',' + e.c[1]] = this.rt; } break;
      case 'boom': { this.jolt(.5, e.x, e.y); shock(S, e.x, e.y, e.r); this.add({ x: e.x, y: e.y, r: e.r * 1.05, k: 'flash', life: .16, col: '#fff8d8' }); for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, v = e.r * (1.2 + Math.random() * 2.2); this.add({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: .25 + Math.random() * .4, k: 'puff', col: ['#75656c', '#a39590', '#584c58', '#c2b4aa'][i % 4], life: .55 + Math.random() * .5, drag: 3.2 }); } for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, v = e.r * (1 + Math.random() * 2.6); this.add({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: .5 + Math.random() * .5, k: 'fire', life: .22 + Math.random() * .3, drag: 3 }); } for (let i = 0; i < 9; i++) { const a = -Math.random() * Math.PI, v = 6 + Math.random() * 8; this.add({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 26, r: .07 + Math.random() * .1, k: 'chip', col: P.chip, vr: 9, life: 1 }); } break; }
      case 'blast': this.jolt(.7); { const z = (e.r || 1) + .6; this.add({ x: e.x, y: e.y, r: z * 1.6, k: 'flash', life: .26, col: '#fff8d8' }); for (let i = 0; i < 16 + z * 12; i++) { const a = Math.random() * TAU, v = z * (2 + Math.random() * 3.4); this.add({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: .3 + Math.random() * .35 * z, k: 'puff', col: ['#75656c', '#a39590', '#ffb65a', '#c2b4aa'][i % 4], life: .6 + Math.random() * .6, drag: 3 }); } for (let i = 0; i < 10 + z * 6; i++) { const a = Math.random() * TAU, v = z * (1.5 + Math.random() * 3); this.add({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: .6 + Math.random() * .5, k: 'fire', life: .3 + Math.random() * .3, drag: 3 }); } for (let i = 0; i < (e.n || 0) * 6 && i < 40; i++) { const a = -Math.random() * Math.PI, v = 5 + Math.random() * 9; this.add({ x: e.x + (Math.random() - .5) * z * 2, y: e.y + (Math.random() - .5) * z * 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 26, r: .10 + Math.random() * .12, k: 'wood', col: ['#e0a055', '#c98242', '#8b8a99'][i % 3], vr: (Math.random() - .5) * 18, life: 1 + Math.random() * .4 }); } shock(S, e.x, e.y, z * 1.6); this.word(e.n ? 'KABOOM!' : 'FZZZT', e.x, e.y - 1, '#ffd23a', 1.2); break; }
      case 'jam': { for (let i = 0; i < 12; i++) this.add({ x: e.x, y: e.y, vx: (Math.random() - .5) * 11, vy: (Math.random() - .7) * 9, g: 16, r: .06, k: 'spark', col: i % 2 ? '#ffe684' : '#8fe8ff', life: .4 }); this.puff(e.x, e.y, 4, '#6a6480', 1.4, .18); break; }
      case 'crash': { this.jolt(.16, e.x, e.y); this.puff(e.x, e.y, 6, '#e8c48c', 2.6, .2); for (let i = 0; i < 11; i++) { const a = Math.random() * TAU, v = 3 + Math.random() * 6; this.add({ x: e.x + Math.cos(a) * .3, y: e.y + Math.sin(a) * .3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, g: 26, r: .10 + Math.random() * .12, k: 'wood', col: ['#e0a055', '#c98242', '#9d5f33'][i % 3], vr: (Math.random() - .5) * 18, life: .9 + Math.random() * .3 }); } break; }
      case 'cheer': { const v = this.v(e.i); v.hop = 1; if (G.players[e.i].bot) break; (this.cheers = this.cheers || []).push({ i: e.i, t: 0, w: e.w, at: e.at, s: (e.w ? ['Boo!', 'Ha!', 'Oof!'] : e.at ? ['Yay!', 'Go!', 'Hey!'] : ['Go!', 'Hey!', 'Run!'])[Math.floor(Math.random() * 3)] }); if (this.cheers.length > 9) this.cheers.shift(); break; }
      case 'thump': this.jolt(.3, e.x, e.y); this.add({ x: e.x, y: e.y, k: 'star', r: .7, life: .3, col: '#ffd23a' }); this.puff(e.x, e.y, 6, P.dust, 3, .2); break;
      case 'seat': S.fx.seat = this.rt; this.puff(e.x, e.y, 9, '#ffffff', 3.4, .2); for (let i = 0; i < 8; i++) this.add({ x: e.x + (Math.random() - .5) * 1.6, y: e.y, vx: (Math.random() - .5) * 6, vy: -3 - Math.random() * 6, g: 16, r: .06, k: 'spark', col: '#ffe684', life: .4 }); break;
      case 'load': S.fx.load = this.rt; this.puff(e.x + .5, e.y - 1.4, 4, P.dust, 1.4, .13); break;
      case 'cannon': S.fx.cannon = this.rt; this.jolt(.42, e.x, e.y); shock(S, e.x, e.y, 2); for (let i = 0; i < 10; i++) { const a = -.95 + (Math.random() - .5) * .9, v = 4 + Math.random() * 9; this.add({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: .3 + Math.random() * .35, k: i < 6 ? 'puff' : 'fire', col: '#cfc7d8', life: .5 + Math.random() * .5, drag: 3.6 }); } break;
      case 'toy': if (e.toy === 'horn') this.word('HONK!', e.x, e.y - 2.2, '#ffd23a', 1); shock(S, e.x, e.y, e.toy === 'horn' ? 3 : 1); break;
      case 'hit': this.add({ x: e.x, y: e.y, k: 'star', r: .5, life: .25, col: '#ffd23a' }); this.v(e.i).hit = 1; break;
      case 'shiny': for (let i = 0; i < 12; i++) this.add({ x: e.x, y: e.y, vx: Math.cos(i * .52) * 3.4, vy: Math.sin(i * .52) * 3.4, k: 'spark', r: .09, col: '#ffe684', life: .5, drag: 2 }); break;
      case 'hole': for (const [x, y] of [[e.x, e.y], [e.x2, e.y2]]) this.puff(x, y - .3, 7, '#c68a55', 2.6, .15); break;
      case 'plank': case 'crack': for (let i = 0; i < 6; i++) this.add({ x: e.x + (Math.random() - .5), y: e.y, vx: (Math.random() - .5) * 4, vy: -Math.random() * 3, g: 22, r: .08, k: 'chip', col: e.k === 'plank' ? '#d99a55' : '#e9c987', vr: 8, life: .7 }); break;
      case 'sink': case 'splash': this.splash(e.x, e.y); break;
      case 'slam': this.jolt(.55, e.x, e.y); this.puff(e.x - .9, e.y, 8, P.dust, 3.4, .25); this.puff(e.x + .9, e.y, 8, P.dust, 3.4, .25); break;
      case 'bolt': { const [x, y, w] = e.b; this.jolt(.5, x + w / 2, y); if (this.near(x + w / 2, y, 0)) this.flash = 1; (this.bolts = this.bolts || []).push({ x, y, w, t: 0, s: Math.random() * 99 }); shock(S, x + w / 2, y, 2); for (let i = 0; i < 14; i++) this.add({ x: x + Math.random() * w, y, vx: (Math.random() - .5) * 5, vy: -Math.random() * 7, g: 14, k: 'spark', r: .09, col: '#fff3a0', life: .5 }); break; }
      case 'strike': break;
      case 'dive': this.word('DIVE!', 21.5, 9.9, '#ff6a78', 1.5); break;
      case 'rise': for (let i = 0; i < 16; i++) this.add({ x: 10 + Math.random() * 23, y: 17.7, vx: (Math.random() - .5) * 2, vy: -1 - Math.random() * 3, g: 6, r: .12 + Math.random() * .16, k: 'dust', col: '#e8fbff', life: .7 + Math.random() * .5 }); break;
      case 'tile': this.puff(e.x, e.y, 4, '#ffe0cf', 2, .13); for (let i = 0; i < 7; i++) this.add({ x: e.x, y: e.y - .1, vx: (Math.random() - .5) * 7, vy: -2 - Math.random() * 4, g: 24, r: .09, k: 'chip', col: '#d9684a', vr: 9, life: .6 }); break;
      case 'engine': this.jolt(.7, e.x, e.y); shock(S, e.x, e.y, 5); break;
      case 'corksoff': this.puff(e.x, e.y - .6, 9, '#4fbf4a', 3, .13); break;
      case 'chomp': this.jolt(.15, e.x, e.y); break;
      case 'flag': { for (let i = 0; i < 34; i++) this.add({ x: e.x, y: e.y - .8, vx: (Math.random() - .5) * 11, vy: -5 - Math.random() * 9, g: 16, r: .09 + Math.random() * .06, k: 'conf', col: LANES[i % 8], vr: (Math.random() - .5) * 16, life: 1.5 + Math.random(), drag: .9 }); this.word(['1st!', '2nd!', '3rd!'][e.n - 1] || e.n + 'th!', e.x, e.y - 1.9, pcol(e.i), 1.1); break; }
      case 'ko': {
        const p = G.players[e.i], wet = e.why === 'water', me = this.mine.includes(e.i); this.jolt(me ? .4 : .15, e.x, e.y); if (e.why !== 'fall' && !p.bot) this.word(WORDS[e.why] || 'OOF!', clamp(e.x, 1.5, this.level.w - 1.5), Math.max(1.5, e.y - 1.7), e.why === 'gaveup' ? PAPER : '#ffd23a', me ? 1.1 : .72); if (wet) this.splash(e.x, tideAt(G.R.W, G.R.t)); this.add({ x: e.x, y: e.y - .6, k: 'star', r: .9, life: .3, col: '#fff' });
        this.rags.push({ id: p.c, i: e.i, x: e.x, y: Math.min(e.y, this.level.h + 1), vx: clamp(e.vx * .5, -6, 6) + (Math.random() - .5) * 5, vy: e.why === 'fall' ? -16 : wet ? -6 : -12.5, rot: 0, vr: (Math.random() < .5 ? -1 : 1) * (6 + Math.random() * 6), t: 0, white: e.why === 'gaveup', f: this.v(e.i).f || 1, zap: e.why === 'bolt', burnt: e.why === 'vent' || e.why === 'engine' }); break;
      }
      case 'put': { const [w, h] = sizeOf(e.id, e.r); this.puff(e.x + w / 2, e.y + h, 9, PAPER, 3, .16); (this.fresh = this.fresh || new Map()).set(e.x + ',' + e.y, this.time); break; }
      default:
    }
  }
  splash(x, y) { for (let i = 0; i < 16; i++) { const a = -Math.PI * (.15 + Math.random() * .7), v = 4 + Math.random() * 6; this.add({ x: x + (Math.random() - .5) * .6, y, vx: Math.cos(a) * v * .6, vy: Math.sin(a) * v, g: 24, r: .07 + Math.random() * .1, col: '#c8f4ff', life: .8 }); } }
  v(i) { return this.vis[i] || (this.vis[i] = { ph: Math.random(), kick: 0, hit: 0, bl: Math.random() * 3, f: 1, roll: 0, lx: .3, ly: 0 }); }

  // ---------------------------------------------------------------- the frame
  frame(G, dt, o = {}) {
    c = this.c; use(c); this.time += dt; if (this.level !== G.level || !this.sc) this.setLevel(G.level); const S = this.sc, L = this.level, W = this.W, H = this.H, R = (G.phase === 'run' || G.phase === 'ready' || G.phase === 'score') ? G.R : null, t = (this.rt = R ? R.t : this.time), whole = o.demo || o.bare || o.cam; this.mine = o.mine || []; this.R = R; this.pad = o.pad || 0;
    if (R && this.FR !== R && !whole) { this.FR = R; this.F = field(R.W); this.F0 = this.F(L.start[0] + L.start[2] / 2, L.start[1] - .5); for (const v of this.vis) if (v) v.go = 0; }
    this.layout(whole || (this.mine.length > 1 && ['eye', 'intro', 'pick', 'score', 'end'].includes(G.phase)) ? [] : this.mine); for (const q of this.panes) { if (!q.cam && q.i >= 0) q.cam = { x: L.w / 2, y: L.h / 2, s: this.whole(q, 40) }; this.camera(G, q, dt, o); }
    c.setTransform(this.d, 0, 0, this.d, 0, 0); c.imageSmoothingQuality = 'medium'; if (!stageReady(L.id)) { c.fillStyle = NIGHT; c.fillRect(0, 0, W, H); } this.update(G, R, t, dt, o); for (const q of this.panes) { this.q = q; this.scene(G, R, t, q, o); } this.q = this.panes[0];
    if (this.panes.length > 1) { c.fillStyle = NIGHT; for (const q of this.panes) { if (q.x) c.fillRect(q.x - 2, q.y, 4, q.h); if (q.y) c.fillRect(q.x, q.y - 2, q.w, 4); } }
    if (this.flash > 0) { c.fillStyle = `rgba(255,255,255,${this.flash * .16})`; c.fillRect(0, 0, W, H); this.flash -= dt * 5; }
    if (G.phase === 'pick') this.crate(G, o); if (G.phase === 'score' || G.phase === 'end') this.race(G, dt, o); else if (!o.demo && !o.bare && G.phase !== 'eye') { if (G.phase === 'intro') this.intro(G, o); else { const q = this.panes[0], on = q && q.map && this.panes.length < 2 && G.phase !== 'pick'; this.lb = clamp((this.lb || 0) + (on ? dt * 3 : -dt * 7), 0, 1); if (this.lb > .4) this.labels(q.cam, (this.lb - .4) / .6, G.phase === 'place' ? 100 : this.W < 760 ? 54 : 50); if (R) this.strip(G, R, dt, o); else this.hud(G, o); } } if ((G.phase === 'ready' || (G.phase === 'run' && R && R.t < 3.4)) && !o.demo && !o.bare) this.count(G, R); if (o.hint) this.hint(o.hint); if (G.phase !== 'end') this.rain = null; if (!o.demo && !o.bare) this.eye(G, dt, o);
  }
  /** the match opens: everything gets dark, one round yellow light, and his line under it. Then the dark goes away and the match is there */
  eye(G, dt, o) {
    const on = G.phase === 'eye' && G.say >= 0, was = this.dk || 0; this.dk = clamp(was + (on ? dt / .55 : -dt / .75), 0, 1); if (!this.dk) { this.lo = 0; return; } if (on) { this.sy = G.say; this.sT = G.t; }
    const W = this.W, H = this.H, T = this.sT, d = ease(this.dk), l = on ? loud(this.sy, T - BEFORE) : 0; this.lo = (this.lo || 0) + (l - (this.lo || 0)) * quick(15, dt); c.fillStyle = `rgba(6,3,19,${.965 * d})`; c.fillRect(0, 0, W, H);
    const end = on ? clamp((lineTime(this.sy) - T) / .4, 0, 1) : (this.gone = Math.max(0, (this.gone || 0) - dt / .22)); if (on) this.gone = end; const lit = end * (!on ? 1 : T < .42 ? 0 : T < .50 ? .8 : T < .56 ? .08 : T < .62 ? .6 : T < .70 ? .1 : clamp((T - .70) / .3, 0, 1)), k = this.lo, r = clamp(Math.min(W, H) * .062, 19, 56), x = W / 2 + Math.sin(this.time * .63) * r * .16, y = H * (this.tall ? .40 : .36) + Math.sin(this.time * .97) * r * .12;
    if (lit > 0) { glow(c, x, y, r * (6 + 4 * k), '#ffae10', lit * (.20 + .26 * k)); glow(c, x, y, r * (2.5 + 1.2 * k), '#ffc21e', lit * (.34 + .34 * k)); const q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, '#ffe95c'); q.addColorStop(.75, '#ffdf3a'); q.addColorStop(1, '#ffcf22'); c.globalAlpha = lit * (.86 + .14 * k); c.fillStyle = q; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.globalAlpha = 1; }
    // what he says, letter by letter as he says it
    const s = clamp(W * .034, 25, 44), key = this.sy + '|' + W; if (this.sk !== key) { this.sk = key; const max = Math.min(W * .86, 860); this.sl = []; let q = ''; for (const w of textOf(this.sy).split(' ')) { if (q && this.textW(q + ' ' + w, s) > max) { this.sl.push(q + ' '); q = w; } else q = q ? q + ' ' + w : w; } this.sl.push(q); }
    let n = on ? said(this.sy, T - BEFORE) : 1e3; const y0 = y + r + clamp(H * .11, 46, 104); c.globalAlpha = end; this.sl.forEach((q, i) => { const p = q.slice(0, Math.max(0, n)); n -= q.length; if (p) this.txt(p, W / 2 - this.textW(q.trimEnd(), s) / 2, y0 + i * s * 1.16, s, PAPER, { al: 'left' }); }); if (on && T > 1 && o.skip) { c.globalAlpha = clamp(T - 1, 0, .62) * end; this.txt(o.skip, W / 2, H - clamp(H * .06, 22, 46), 15, MUTED, { f: 'b' }); } c.globalAlpha = 1;
  }
  /** what one window shows. (0, 0) is its upper left corner */
  scene(G, R, t, q, o) {
    const S = this.sc, L = this.level, Q = R && R.W, W = q.w, H = q.h, sh = o.calm ? 0 : (q.shake || 0) ** 2 * 11, k = { x: q.cam.x - ((Math.random() - .5) * sh) / q.cam.s, y: q.cam.y - ((Math.random() - .5) * sh) / q.cam.s, s: q.cam.s }; c.save(); if (this.panes.length > 1) { c.beginPath(); c.rect(q.x, q.y, W, H); c.clip(); c.translate(q.x, q.y); }
    light(S.P.tint); if (!layer(c, S, 'far', k, W, H)) { c.fillStyle = S.P.dust; c.fillRect(0, 0, W, H); } layer(c, S, 'mid', k, W, H); S.now = this.rt; behind(c, S, Q, t, k, W, H); layer(c, S, 'main', k, W, H); deep(c, S, k, W, H);
    const world = () => { c.save(); c.translate(W / 2, H / 2); c.scale(k.s, k.s); c.translate(-k.x, -k.y); };
    world(); put(c, 'flag' + (Math.floor(this.time * 9) & 7), L.goal[0] + .5, L.goal[1]); backThings(c, S, Q, t); this.items(G, R, t); if (R) this.players(G, R, o, t); this.over(G, R, t); this.ragdolls(); water(c, S, Q, t, R); if (Q) this.leaps(Q, t); c.restore();
    world(); frontThings(c, S, Q, t); this.particles(); if (R) this.weather(R, t); if (G.phase === 'place') this.ghosts(G, o); if (!o.demo) this.sayings(); c.restore(); light(null);
    if (!o.demo && !o.bare) this.signs(G, R, q, o); c.restore();
  }
  /** everything that moves on its own, once for every picture, however many windows there are */
  update(G, R, t, dt, o) {
    stepStage(this.sc, G.phase === 'run' ? R : null, t, Math.min(dt, .05)); for (const q of this.panes) q.shake = Math.max(0, (q.shake || 0) - dt * 1.6);
    if (R) for (const p of R.P) if (p && p.st !== 2) { const v = this.v(p.i), sp = Math.abs(p.vx), run = p.gr && sp > .5; v.hit = Math.max(0, v.hit - dt * 4); v.f = p.f; v.up = !p.gr && p.wl && p.ck > 0 && p.vy < 2; v.ph += ((run ? p.vx * p.f : v.up ? Math.max(1.5, -p.vy) : 0) / CYCLE[G.players[p.i].c]) * dt; v.roll += dt * (12 + sp); if (p.gr) v.roll = 0; v.bl -= dt; if (v.bl < -.16) v.bl = 1.5 + Math.random() * 3.5; if (p.st === 1) v.hop = Math.max(0, (v.hop || 0) - dt * 2.4); }
    for (const p of this.parts) { p.t += dt; p.vy += p.g * dt; if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= p.k === 'wind' ? 1 : f; p.vy *= p.k === 'conf' ? .985 : p.g ? 1 : f; } p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; } this.parts = this.parts.filter((p) => p.t < p.life);
    this.rags = this.rags.filter((q) => q.t < 3.2 && q.y < this.level.h + 9); for (const q of this.rags) { q.t += dt; q.vy += 34 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt; if (q.white) { q.vy -= 34 * dt; q.vy = Math.min(1, q.vy + 14 * dt); q.vr *= .97; } }
    for (const w of this.words) w.t += dt; this.words = this.words.filter((w) => w.t < 1.05); if (this.bolts) { for (const q of this.bolts) q.t += dt; this.bolts = this.bolts.filter((q) => q.t < .24); if (!this.bolts.length) this.bolts = null; }
    if (R) { const L = this.level, w = windAt(R.W, t); if (w) for (const q of this.panes) if (Math.random() < (Math.abs(w) > .01 ? .9 : .25)) this.add({ x: q.cam.x - Math.sign(w) * (q.w / q.cam.s / 2 + 1), y: q.cam.y + (Math.random() - .5) * (q.h / q.cam.s), vx: Math.sign(w) * (Math.abs(w) > .01 ? 26 : 12), r: .05 + Math.random() * .05, k: 'wind', life: 2.2, col: '#fff3c4', len: 1.6 + Math.random() * 2 }); if (L.bolts) for (const b of boltsAt(R.W, t)) if (b[1] < 0) { const [x, y, n] = b[0]; for (let i = 0; i < 2; i++) this.add({ x: x + Math.random() * n, y: y + Math.random() * .8, vx: (Math.random() - .5) * 3, vy: -2 - Math.random() * 3, k: 'spark', r: .08, col: '#fff3a0', life: .3 }); } } void o;
  }
  items(G, R, t) {
    const W = R && R.W, broke = W && W.broke;
    G.items.forEach((it, n) => {
      if (!this.sees(it.x + 1, it.y + 1, 5) && (it.x2 === undefined || !this.sees(it.x2, it.y2, 2))) return; const f = this.fresh && this.fresh.get(it.x + ',' + it.y); let s = 1; if (f !== undefined) { const u = (this.time - f) / .35; if (u < 1) s = pop(u); else this.fresh.delete(it.x + ',' + it.y); }
      const d = it.id === 'drum' && W ? W.drums.find((v) => v.n === n) : it.id === 'mine' && W ? W.mines.find((v) => v.n === n) : null; if (d && d.gone) return;
      const gone = broke && broke.length ? cellsOf(it.id, it.r).filter(([a, b]) => broke.some((q) => q[0] === it.x + a && q[1] === it.y + b)) : null; if (gone && gone.length && gone.length === cellsOf(it.id, it.r).length) return;
      const [w, h] = sizeOf(it.id, it.r); c.save(); c.translate(it.x, it.y);
      if (s !== 1) { c.translate(w / 2, h / 2); c.scale(s, s); c.translate(-w / 2, -h / 2); } if (d && d.t >= 0 && it.id === 'drum') { c.translate(Math.sin(t * 90) * .05, 0); glow(c, .5, .4, 1, '#ff5a2a', .6); }
      if (gone && gone.length) { const [a, b] = cellsOf(it.id, it.r).find((q) => !gone.some((v) => v[0] === q[0] && v[1] === q[1])); c.beginPath(); c.rect(a - (a ? 0 : .2), b - (b ? .0 : .2), 1.2, 1.2); c.clip(); }
      still(c, it.id, it.r); if (it.id === 'hole' && it.x2 !== undefined) put(c, 'hole', it.x2 - it.x, it.y2 - it.y); this.live(it, n, W, t); c.restore();
    });
  }
  /** what moves on an item. (0, 0) is its upper left corner */
  live(it, n, W, t) {
    const { x, y } = it, r = (it.r || 0) & 3, z = W && W.mach.get(n), T = W ? t : this.time, off = z && jammed(z, T), U = z ? own(z, T) : T;
    switch (it.id) {
      case 'belt': put(c, beltPic(r, U)); break;
      case 'fan': { put(c, fanPic(r, U)); if (W && !off) { const f = z; if (f && f.len) for (let k = 0; k < 6; k++) { const u = (T * 1.7 + k / 6) % 1, d = .5 + u * (f.len + .3), s = Math.sin(k * 2.3 + T * 2) * .32, X = .5 + f.dx * d + (f.dy ? s : 0), Y = .5 + f.dy * d + (f.dx ? s : 0); puff(c, X, Y, .10 + u * .22, '#ffffff', .30 * (1 - u) * Math.min(1, u * 5), .2); } } break; }
      case 'lift': { const p = z ? moverAt(W, z, T) : r & 1 ? [x + 1, y + .5] : [x, y + 1.6]; put(c, 'deck', p[0] - x, p[1] - y); if (off) this.dizzy(p[0] - x + 1, p[1] - y - .3, T); break; }
      case 'mine': { const m = W && W.mines.find((v) => v.n === n), hot = m && m.t >= 0, on = hot ? Math.sin(T * 60) > 0 : T % 1.1 < .3; put(c, on ? 'mine1' : 'mine0'); if (on) glow(c, .5, .72, hot ? .9 : .5, '#ff3040', .8); break; }
      case 'turret': { let k = 0; if (z) { const u = ((U / z.T + z.ph) % 1) * z.T; k = off ? 0 : Math.max(0, 1 - u * 6); } const a = [[0, -1], [1, 0], [0, 1], [-1, 0]][r]; put(c, gunPic(r), GUN_AT[0] - a[0] * k * .12, GUN_AT[1] - a[1] * k * .12, 1, 1, off ? .16 : 0); if (z && k > .9 && !off && it.shot !== (it.shot = Math.floor(U / z.T + z.ph)) && this.onLive) this.onLive('shot', x, this.level, .4); if (k > .4) glow(c, .5 + a[0] * .85, .44 + a[1] * .85, .8 * k, '#ffd070', 1); break; }
      case 'club': { const q = z ? clubAt(z, T) : [x + .5 + Math.sin(.6) * 3.1, y + .5 + Math.cos(.6) * 3.1, .6]; chain(c, .5, .5, q[0] - x, q[1] - y, q[2]); if (off) this.dizzy(q[0] - x, q[1] - y - .7, T); break; }
      case 'saw': { const q = z ? sawAt(z, T) : [x + (r & 1 ? .5 : 2), y + (r & 1 ? 2 : .5)]; put(c, 'blade', q[0] - x, q[1] - y, 1, 1, U * 13); if (z && !off && Math.random() < .25) this.add({ x: q[0], y: q[1] + .4, vx: (Math.random() - .5) * 6, vy: -Math.random() * 4, g: 18, k: 'spark', r: .05, col: '#ffe684', life: .35 }); if (off) this.dizzy(q[0] - x, q[1] - y - .7, T); break; }
      case 'vent': { const f = z ? fireAt(z, T) : 0; glow(c, .5 + (z ? z.dx * .4 : 0), .5 + (z ? z.dy * .4 : -.4), .8, '#ff8a2a', off ? 0 : f ? .8 : .3); if (f === 1 && it.shot !== (it.shot = Math.floor(U / z.T + z.ph)) && this.onLive) this.onLive('flame', x, this.level, .5); if (f === -1) for (const s of [-.15, .1]) this.add({ x: x + .5 + z.dx * .5 + (z.dy ? s : 0), y: y + .5 + z.dy * .5 + (z.dx ? s : 0), vx: z.dx * 2, vy: z.dy * 2, k: 'puff', r: .08, col: '#ffb81f', life: .2 }); break; }
      case 'corks': { const k = W && W.corks.find((v) => v.n === n), u = k ? T - k.t : 9, down = k && T < k.shut; c.save(); c.translate(.5, 1); const near = k && this.R && this.R.P.find((p) => p && p.st === 0 && Math.abs(p.x - k.x) < 5); if (near && near.x < x + .5) c.scale(-1, 1); if (u < .3 && u >= 0) { c.translate(Math.sin(u * 90) * .05, 0); c.scale(1.05, .95); } if (u >= .3 && u < .75) { const w = u < .42 ? (u - .3) / .12 : 1 - Math.max(0, (u - .55) / .2); c.translate(0, -w * .12); drawMob(c, 'corks', { st: 'run', n: u < .37 ? 0 : u < .6 ? 1 : 2 }); } else { c.scale(1, 1 + Math.sin(T * 2 + x) * .02); drawMob(c, 'corks', { st: 'idle' }); if (down) this.dizzy(0, -1.1, T); } c.restore(); break; }
      case 'barrel': { const q = z && fishAt(z, T); if (q) { const u = q[2]; c.save(); c.beginPath(); c.rect(-1.5, -8, 4, 8.13); c.clip(); c.translate(q[0] - x, q[1] - y + .1); c.rotate(u < .5 ? -1.2 + u * .9 : -.75 + (u - .5) * 4.2); c.scale(.74, .74); c.translate(0, .55); drawMob(c, 'pirhino', { st: u > .2 && u < .75 ? 'jump' : 'run', t: T }); c.restore(); if (u < .06 || u > .94) for (let i = 0; i < 2; i++) this.add({ x: x + .5 + (Math.random() - .5) * .5, y, vx: (Math.random() - .5) * 4, vy: -3 - Math.random() * 4, g: 24, r: .07, col: '#c8f4ff', life: .5 }); } if (off) this.dizzy(.5, -.35, T); break; }
      case 'boulder': { const k = W && W.bould.find((v) => v.n === n); if (k && k.st === 3) break; const Y = (k ? k.y : y + 2) - y; if (!k || k.st === 0) hang(c, 1, 0, .8); c.save(); c.translate(.95, Y); if (k && k.st === 0 && k.t >= 0) c.translate(Math.sin(T * 80) * .05, 0); if (k && k.st === 2) c.scale(1.04, .96); c.scale(.92, .92); drawMob(c, 'bolf', { st: k && k.st === 1 ? 'jump' : 'idle' }); c.restore(); break; }
      case 'shiny': { const k = W && W.shiny.find((v) => v.n === n); if (k && (k.by >= 0 || k.done)) break; glow(c, .5, .52, .75, '#ffd84a', .35 + .12 * Math.sin(T * 5)); put(c, coinPic(T), .5, .52 + Math.sin(T * 2.6) * .05); break; }
      default:
    }
    if (off && ['turret', 'vent', 'belt', 'fan'].includes(it.id)) this.dizzy(it.id === 'belt' ? 1.5 : .5, -.2, T);
  }
  /** little stars that go round something that was just stopped */
  dizzy(x, y, t) { for (let i = 0; i < 3; i++) { const a = t * 4 + (i * TAU) / 3; star(x + Math.cos(a) * .5, y + Math.sin(a) * .14, .19, '#ffd23a', INK); } }
  /** flames, bullets and mud lie over the players */
  over(G, R, t) {
    const W = R && R.W; G.items.forEach((it, n) => { const z = W && W.mach.get(n);
      if (it.id === 'vent' && z && fireAt(z, t) === 1) { const u = ((own(z, t) / z.T + z.ph) % 1) * z.T, l = z.len * Math.min(1, u * 9) * (u > z.on - .15 ? (z.on - u) / .15 : 1); fire(c, z.x + z.dx * .46, z.y + z.dy * .46, Math.atan2(z.dy, z.dx), Math.max(.1, l), .36, t); }
      if (it.id === 'turret' && z) { const b = bulAt(z, t); if (b && b[2] > .35) { const a = Math.atan2(z.dy, z.dx); c.save(); c.translate(b[0], b[1]); c.rotate(a); c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(-1.1, 0, 0, 0); g.addColorStop(0, 'rgba(255,190,60,0)'); g.addColorStop(1, 'rgba(255,214,110,.75)'); c.fillStyle = g; c.fillRect(-1.1, -.09, 1.1, .18); c.globalCompositeOperation = 'source-over'; c.restore(); glow(c, b[0], b[1], .42, '#ffcf5a', .9); bullet(b[0], b[1], a); } }
      if (it.id === 'mud') { c.save(); c.beginPath(); c.rect(it.x - .4, it.y + .93, 2.8, .5); c.clip(); put(c, 'mud', it.x, it.y); c.restore(); }
    });
  }
  leaps(W, t) { for (const z of W.haz) if (z.k === 'fish' && z.by < 0 && !(t < W.honk + 5)) { const q = fishAt(z, t); if (q) { const u = q[2]; c.save(); c.beginPath(); c.rect(q[0] - 3, -9, 6, tideAt(W, t) + 9.12); c.clip(); c.translate(q[0], q[1]); c.rotate(u < .5 ? -1.2 + u * .9 : -.75 + (u - .5) * 4.2); c.scale(.86, .86); c.translate(0, .55); drawMob(c, 'pirhino', { st: u > .15 && u < .8 ? 'jump' : 'run', t }); c.restore(); if (t > 0 && (u < .04 || u > .96)) this.splash(q[0], tideAt(W, t)); } } }
  players(G, R, o, t) {
    const own = (i) => (this.mine.includes(i) ? 1 : 0), l = R.P.filter((p) => p && p.st !== 2 && !(p.cn > 0)).sort((a, b) => own(a.i) - own(b.i) || a.y - b.y || a.i - b.i);
    for (const p of l) {
      const v = this.v(p.i), id = G.players[p.i].c; let x = p.x, y = p.y; if (p.rx !== undefined) { x = p.rx; y = p.ry; } if (!this.sees(x, y, 3)) continue; const sp = Math.abs(p.vx), run = p.gr && sp > .5;
      const st = p.st === 1 ? 'win' : run ? 'run' : p.gr ? 'idle' : v.up ? 'climb' : p.wl && p.vy > 1 && p.wl === p.f ? 'wall' : 'air';
      let sx = 1, sy = 1; if (st === 'idle' || st === 'win') { const b = Math.sin(this.time * 3.6 + p.i * 1.7) * .012; sy += b; sx -= b * .6; } if (p.land > 0) { const q = p.land / .16; sy -= q * .16; sx += q * .13; } if (st === 'air' && p.vy < -4) { const q = Math.min(1, -p.vy / 18); sy += q * .1; sx -= q * .08; } if (p.st === 1) { x = this.level.goal[0] + .5 - ((R.order ? R.order.indexOf(p.i) : 0) * .75 - .6) - 1.0; y = this.level.goal[1] - Math.sin(Math.min(1, v.hop || 0) * Math.PI) * .8; }
      if (p.gr && p.st === 0) shade(c, x, y + .01, .8 * SIZE[id], .42);
      c.save(); c.translate(x, y); c.scale(p.f * sx, sy); drawCreature(c, id, { st, t: this.time + p.i * 1.31, ph: v.ph, blink: v.bl < 0, roll: v.roll, vy: p.vy }); c.restore();
      if (p.cr >= 0) { glow(c, x, y - 1.95, .8, '#ffd84a', .5); put(c, coinPic(this.time), x, y - 1.95 + Math.sin(this.time * 2.6) * .05); }
      if (p.q > .25 && p.st === 0) { const u = Math.min(1, p.q / 1.7); c.save(); c.translate(x + .5, y - 1.3); line([[0, .7], [0, -.5]], .1, INK, false); part(() => { c.moveTo(0, -.5); c.lineTo(.75 * u, -.42 + Math.sin(t * 9) * .05); c.lineTo(.7 * u, .02); c.lineTo(0, 0); c.closePath(); }, '#fff', null, LW * .8); c.restore(); }
      this.tag(G, p, x, y - (id === 'glama' ? 2 : id === 'crabbit' ? 1.75 : 1.72) * SIZE[id] - (p.cr >= 0 ? .55 : .1), o, t);
    }
  }
  /** a little arrow in the player's colour, and the names of real people. Bots stay without one, or it gets too full */
  tag(G, p, x, y, o, t) { const q = G.players[p.i], me = this.mine.includes(p.i); if (p.st || o.demo || o.bare || q.bot) return; const k = 1 / Math.max(1, this.q.cam.s / 46), s = k * (1 + (me && t < 4 ? .12 * Math.sin(this.time * 5) : 0)); c.save(); c.translate(x, y); c.scale(s, s); part(() => { c.moveTo(-.24, -.26); c.lineTo(.24, -.26); c.lineTo(0, .06); c.closePath(); }, pcol(p.i), null, LW * .9); if (!me || t < 3) { c.globalAlpha = me ? clamp((3 - t) * 2, 0, 1) : 1; this.txt(q.name || INFO[q.c].name, 0, -.46, .46, PAPER, { st: .14, f: 'b' }); } c.restore(); }
  ragdolls() { for (const q of this.rags) { c.save(); c.translate(q.x, q.y - .55); c.rotate(q.rot); c.translate(0, .55); c.scale(q.f, 1); if (q.zap && q.t < .5 && Math.floor(q.t * 24) % 2) c.filter = 'invert(1)'; if (q.burnt) c.filter = 'brightness(.35)'; drawCreature(c, q.id, { st: 'ko', t: q.t }); c.restore(); } }

  weather(R, t) {
    const L = this.level; if (L.bolts) for (const b of boltsAt(R.W, t)) if (b[1] < 0) { const [x, y, n] = b[0], g = .25 + .22 * Math.sin(t * 40) + (1 + b[1]) * .3; for (let i = 0; i <= n; i++) glow(c, x + i, y + .3, 1.1, '#fff08a', g); }
    if (this.bolts) for (const q of this.bolts) { const r = rng(Math.floor(q.s + q.t * 30)), p = []; let X = q.x + q.w / 2 + 2; for (let y = -9; y < q.y; y += 1.2) p.push([X + (r() - .5) * 1.7, y]); p.push([q.x + q.w / 2, q.y]); c.globalCompositeOperation = 'lighter'; line(p, .9, 'rgba(255,220,110,.35)', false); line(p, .42, 'rgba(255,240,160,.9)', false); line(p, .17, '#ffffff', false); c.globalCompositeOperation = 'source-over'; for (let i = 0; i <= q.w; i++) glow(c, q.x + i, q.y, 1.8, '#fff3b0', 1 - q.t * 4); }
    if (R.W.shells) for (const s of R.W.shells) { const u = s.t - t; if (u > L.twist.warn || u < 0) continue; const a = 1 - u / L.twist.warn; c.save(); c.globalAlpha = .35 + a * .5; c.beginPath(); c.ellipse(s.x, s.y - .02, L.twist.r * (1.3 - a * .3), .22, 0, 0, TAU); c.fillStyle = 'rgba(255,46,72,.35)'; c.fill(); c.lineWidth = .09; c.strokeStyle = '#ff2e48'; c.stroke(); c.restore(); if (u < .5) { const y = s.y - u * 40; put(c, 'shell', s.x, y - .5); for (let i = 1; i < 5; i++) puff(c, s.x + Math.sin(i * 9) * .06, y - .9 - i * .45, .12 + i * .04, '#d8d0e0', .5 - i * .1, .4); } }
  }
  particles() {
    for (const p of this.parts) {
      const u = p.t / p.life; if (u >= 1 || !this.sees(p.x, p.y, 2)) continue;
      if (p.k === 'dust') glow(c, p.x, p.y, p.r * (1.9 + u * 1.9), p.col, (1 - u) * .85, false); else if (p.k === 'puff') puff(c, p.x, p.y, p.r * (1.1 + u * 1.1), p.col, (1 - u * u) * .92, .55); else if (p.k === 'fire') { glow(c, p.x, p.y, p.r * (1 + u) * 1.5, u < .35 ? '#fff0b0' : u < .7 ? '#ffa02e' : '#ff4a1a', 1 - u); } else if (p.k === 'flash') { glow(c, p.x, p.y, p.r * (1.6 + u * .6), '#ffe9a8', 1 - u); glow(c, p.x, p.y, p.r * (.9 + u * .4), '#ffffff', 1 - u); } else if (p.k === 'wood') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.globalAlpha = Math.min(1, (1 - u) * 4); c.fillStyle = dark(p.col, .5); c.fillRect(-p.r * 1.7, -p.r * .55, p.r * 3.4, p.r * 1.1); c.fillStyle = p.col; c.fillRect(-p.r * 1.6, -p.r * .45, p.r * 3.2, p.r * .72); c.restore(); } else if (p.k === 'star') { star(p.x, p.y, p.r * pop(Math.min(1, u * 2)) * (1 - Math.max(0, u - .6) * 2), p.col, INK); } else if (p.k === 'spark') { glow(c, p.x, p.y, p.r * 4, p.col, .55 * (1 - u)); line([[p.x, p.y], [p.x - p.vx * .045, p.y - p.vy * .045]], p.r, p.col, false); } else if (p.k === 'chip' || p.k === 'conf') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); if (p.k === 'conf') c.scale(1, Math.cos(p.t * 9 + p.rot)); c.globalAlpha = Math.min(1, (1 - u) * 3); c.fillStyle = p.col; c.fillRect(-p.r, -p.r * .7, p.r * 2, p.r * 1.4); c.restore(); } else if (p.k === 'wind') { c.globalAlpha = .55; line([[p.x, p.y], [p.x - Math.sign(p.vx) * p.len, p.y + Math.sin(p.x) * .1]], p.r, p.col, false); c.globalAlpha = 1; } else { c.globalAlpha = Math.min(1, (1 - u) * 2.5); flat(() => oval(p.x, p.y, p.r), p.col); c.globalAlpha = 1; }
    }
  }
  sayings() { const k = Math.min(1.15, 60 / this.q.cam.s); for (const w of this.words) { const u = w.t / 1.05; if (u > 1) continue; c.save(); c.translate(w.x, w.y - u * .7); c.rotate(w.a); const s = pop(Math.min(1, w.t * 5)) * (u > .8 ? (1 - u) * 5 : 1) * w.size * k; c.scale(s, s); this.txt(w.s, 0, 0, 1, w.col, { st: .26 }); c.restore(); } }
  txt(s, x, y, size, col, { st = 0, al = 'center', f = 'd', base = 'middle' } = {}) { c.save(); c.translate(x, y); const k = size / 100; c.scale(k, k); c.font = f === 'd' ? '900 100px "Big Shoulders Display", "HelveticaNeue-CondensedBlack", "AvenirNextCondensed-Heavy", "Arial Narrow", sans-serif' : '700 100px "Atkinson Hyperlegible", system-ui, sans-serif'; c.textAlign = al; c.textBaseline = base; if (st) { c.lineWidth = st / k; c.strokeStyle = INK; c.lineJoin = 'round'; c.strokeText(s, 0, 0); } c.fillStyle = col; c.fillText(s, 0, 0); c.restore(); }
  /** the size at which some words fit into a width, at most the one that is wanted */
  fit(s, size, max, f = 'd') { return Math.min(size, (size * max) / Math.max(1, this.textW(s, size, f))); }
  textW(s, size, f = 'd') { c.save(); c.font = f === 'd' ? '900 100px "Big Shoulders Display", "HelveticaNeue-CondensedBlack", "AvenirNextCondensed-Heavy", "Arial Narrow", sans-serif' : '700 100px "Atkinson Hyperlegible", system-ui, sans-serif'; const w = (c.measureText(s).width * size) / 100; c.restore(); return w; }

  // ---------------------------------------------------------------- building
  ghosts(G, o) {
    const L = this.level, [sx, sy, sw] = L.start, [gx, gy] = L.goal; c.save(); c.globalAlpha = .16; c.fillStyle = '#fff'; for (let y = 1; y < L.h; y++) for (let x = 1; x < L.w; x++) c.fillRect(x - .035, y - .035, .07, .07); c.globalAlpha = .2; c.fillStyle = PINK; c.fillRect(-6, sy - 4, sx + sw + 1 + 6, 4); c.fillRect(gx - 1, gy - 3, 3, 3); c.restore();
    const order = G.players.map((p, i) => i).sort((a, b) => (this.mine.includes(a) ? 1 : 0) - (this.mine.includes(b) ? 1 : 0)), many = this.mine.length > 1;
    order.forEach((i) => {
      const p = G.players[i]; if (G.placed[i] || !G.hand[i]) return; const k = G.cur[i], id = G.hand[i], x = Math.round(k.x), y = Math.round(k.y), mine = this.mine.includes(i) && (!many || this.q.i === i || this.q.i < 0), cs = cellsOf(id, k.r), w = Math.max(...cs.map((v) => v[0])) + 1, h = Math.max(...cs.map((v) => v[1])) + 1, X = k.x + (x - k.x) * .75, Y = k.y + (y - k.y) * .75, b = ITEMS[id].blast;
      // the others: only a hint of what they are up to
      if (!mine) { c.save(); c.globalAlpha = .5; c.translate(X, Y); drawItem(c, id, k.r, { live: true, t: this.time }); c.globalAlpha = .95; this.face(p.c, w / 2, -.55, .36, pcol(i)); c.restore(); if (k.two) { c.save(); c.globalAlpha = .5; c.translate(...k.two); drawItem(c, id, 0, { live: true, t: this.time }); c.restore(); } return; }
      if (k.two) { c.globalAlpha = .9; c.save(); c.translate(...k.two); drawItem(c, id, 0, { live: true, t: this.time }); c.restore(); c.setLineDash([.2, .16]); line([[k.two[0] + .5, k.two[1] + .5], [X + .5, Y + .5]], .08, pcol(i), false); c.setLineDash([]); c.globalAlpha = 1; }
      if (b) {                                                     // a bomb shows what it will take with it
        const f = .5 + .5 * Math.sin(this.time * 9); for (const q of blastAt(G.items, id, x, y)) for (const [ox, oy, l] of [[q.x, q.y, cellsOf(q.id, q.r)], ...(q.x2 === undefined ? [] : [[q.x2, q.y2, [[0, 0]]]])]) for (const [a, d] of l) { c.fillStyle = `rgba(255,60,70,${.35 + f * .35})`; c.beginPath(); c.roundRect(ox + a + .02, oy + d + .02, .96, .96, .14); c.fill(); }
        c.save(); c.translate(X, Y); c.beginPath(); c.roundRect(-b, -b, 1 + b * 2, 1 + b * 2, .3); c.fillStyle = 'rgba(255,170,40,.16)'; c.fill(); c.setLineDash([.3, .22]); c.lineDashOffset = -this.time * 1.2; c.lineWidth = .1; c.strokeStyle = '#ffd23a'; c.stroke(); c.setLineDash([]); c.restore();
      }
      c.save(); c.translate(X, Y); if (!b) for (const [a, d] of cs) { c.fillStyle = k.ok ? 'rgba(40,230,140,.38)' : 'rgba(255,46,72,.42)'; c.beginPath(); c.roundRect(a + .04, d + .04, .92, .92, .14); c.fill(); }
      if (id === 'turret' || id === 'fan') { const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][k.r & 3]; c.setLineDash([.22, .18]); line([[.5 + d[0] * .8, .5 + d[1] * .8], [.5 + d[0] * 5, .5 + d[1] * 5]], .08, '#fff', false); c.setLineDash([]); }
      if (id === 'club') { c.setLineDash([.22, .18]); c.beginPath(); c.arc(.5, .5, 3.1, Math.PI / 2 - 1.25, Math.PI / 2 + 1.25); c.lineWidth = .08; c.strokeStyle = '#fff'; c.stroke(); c.setLineDash([]); }
      c.globalAlpha = .95; drawItem(c, id, k.r, { live: true, t: this.time }); c.globalAlpha = 1; if (id === 'belt') this.arrow(1.5, -.42, k.r & 1 ? -1 : 1); if (!b) { c.beginPath(); c.roundRect(-.12, -.12, w + .24, h + .24, .2); c.lineWidth = .11; c.strokeStyle = INK; c.stroke(); c.lineWidth = .06; c.strokeStyle = pcol(i); c.stroke(); } c.restore();
    });
  }

  confettiRain(dt) { const W = this.W, H = this.H; this.rain = this.rain || Array.from({ length: this.low ? 60 : 130 }, () => ({ x: Math.random() * W, y: -Math.random() * H * 1.2, v: 90 + Math.random() * 150, r: 4 + Math.random() * 5, a: Math.random() * 9, k: Math.floor(Math.random() * 8), s: 2 + Math.random() * 6 })); for (const p of this.rain) { p.y += p.v * dt; p.a += p.s * dt; if (p.y > H + 20) { p.y = -20; p.x = Math.random() * W; } c.save(); c.translate(p.x + Math.sin(p.a * .7) * 14, p.y); c.rotate(p.a); c.scale(1, Math.cos(p.a * 1.7)); c.fillStyle = LANES[p.k]; c.fillRect(-p.r, -p.r * .6, p.r * 2, p.r * 1.2); c.restore(); } }
  /** what the keys do, only in the first round */
  hint(s) { const W = this.W, f = Math.min(19, Math.max(14, W * .03)), w = this.textW(s, f, 'b') + f * 2.2, y = this.H - this.pad * .92 - f * 2.1; c.beginPath(); c.roundRect(W / 2 - w / 2, y - f * .95, w, f * 1.9, f); c.fillStyle = 'rgba(28,11,85,.88)'; c.fill(); this.txt(s, W / 2, y + 1, f, PAPER, { f: 'b' }); }
  arrow(x, y, d) { c.save(); c.translate(x, y); c.scale(d, 1); part(() => { c.moveTo(-.5, -.09); c.lineTo(.12, -.09); c.lineTo(.12, -.26); c.lineTo(.5, 0); c.lineTo(.12, .26); c.lineTo(.12, .09); c.lineTo(-.5, .09); c.closePath(); }, '#ffd23a', null, LW * .8); c.restore(); }

  // ---------------------------------------------------------------- the supply crate
  crateRect() { const W = this.W, H = this.H, low = H < 520, T = this.tall, bw = T ? BOX.h : BOX.w, bh = T ? BOX.w : BOX.h, s = Math.min((W - 14) / (bw + 2), (H - (low ? 72 : T ? 170 : 118)) / (bh + 2)), w = bw * s, h = bh * s; return { x: (W - w) / 2, y: (H - h) / 2 + (low ? 6 : T ? 22 : 14), s, w, h, T, bw, bh }; }
  /** a spot on the screen as a spot in the crate. On an upright phone the crate stands on its end */
  inCrate(px, py) { const q = this.crateRect(), a = (px - q.x) / q.s, b = (py - q.y) / q.s; return q.T ? [b, a] : [a, b]; }
  crate(G, o) {
    const W = this.W, H = this.H, q = this.crateRect(), u = pop(Math.min(1, G.t * 2.2)); c.fillStyle = `rgba(28,11,85,${.62 * Math.min(1, G.t * 4)})`; c.fillRect(0, 0, W, H); const dy = (1 - ease(G.t * 2.4)) * -H * .9; c.save(); c.translate(0, dy);
    // the box itself, hanging on the strings of its parachute
    for (const [a, b] of [[-.5, -.5], [q.bw + .5, -.5]]) for (const k of [-3.4, -.6, 2.2]) cord(c, [[q.x + a * q.s, q.y + b * q.s], [q.x + (a + (a < 1 ? k : -k)) * q.s, q.y - q.s * 9]], Math.max(2, q.s * .06)); const im = q.T ? box3.tall : box3.im; if (im) { const m = box3.m; c.drawImage(im, q.x - m * q.s, q.y - m * q.s, (q.bw + 2 * m) * q.s, (q.bh + 2 * m) * q.s); } else { c.fillStyle = NIGHT2; c.fillRect(q.x, q.y, q.w, q.h); }
    c.save(); c.translate(q.x, q.y); c.scale(q.s, q.s); use(c); const at = (v) => (q.T ? [v.y, v.x] : [v.x, v.y]), lines = q.T ? new Set(G.offer.map((v) => Math.round(v.x * 10))).size : 0, tallest = q.T ? Math.min(3.4, q.bh / lines - 1.5) : G.offer.length > 4 ? 2.7 : 3.4;
    G.offer.forEach((it, n) => {
      const d = ITEMS[it.id], z = SEEN[it.id] || [0, 0, ...sizeOf(it.id, d.first || 0)], w = z[2] - z[0], h = z[3] - z[1], fit = Math.min(1.75, 3.6 / w, tallest / h), near = G.players.some((p, i) => !p.bot && !G.hand[i] && this.nearest(G, i) === n), s = fit * (near ? 1.13 : 1) * (it.by >= 0 ? .8 : 1); const [ix, iy] = at(it); c.save(); c.translate(ix, iy - .35); if (near) glow(c, 0, 0, 3.4, '#ffd98a', .62); c.globalAlpha = it.by >= 0 ? .32 : 1; c.save(); c.rotate(near ? Math.sin(this.time * 7) * .05 : 0); c.scale(s, s); c.translate(-(z[0] + z[2]) / 2, -(z[1] + z[3]) / 2); drawItem(c, it.id, d.first || 0, { live: true, t: this.time }); c.restore(); this.txt(d.name, 0, Math.min(1.9, (h * fit) / 2 + .52), q.T ? .60 : .54, near ? '#ffd23a' : PAPER, { f: 'b', st: .13 }); c.globalAlpha = 1; if (it.by >= 0) { c.save(); c.scale(.95, .95); this.face(G.players[it.by].c, 0, 0, .8, pcol(it.by)); c.restore(); } c.restore();
    });
    G.players.forEach((p, i) => { if (G.hand[i]) return; this.paw(...at(G.cur[i]), i, p); }); c.restore(); c.restore();
    if (o.bare) return; const top = q.y - q.s * .45 + dy; if (top - q.s * .5 < 104) this.txt(`Round ${G.round}`, 16, H < 520 ? 25 : 31, H < 520 ? 25 : 34, PAPER, { st: 6, al: 'left' }); else this.txt(`Round ${G.round}`, W / 2, Math.max(66, top - q.s * .5 - 20), Math.min(40, W * .07), PAPER, { st: 7 }); const mine = (o.mine || G.players.map((p, i) => i)).filter((i) => !G.players[i].bot), one = mine.length === 1 && !G.hand[mine[0]] ? this.nearest(G, mine[0]) : -1; const y = Math.min(H - 16, q.y + q.h + q.s * 1.0 + 20); if (one >= 0) o.hint = ''; if (!o.hint) this.txt(one >= 0 ? ITEMS[G.offer[one].id].says : G.hand.every(Boolean) ? 'Now put it somewhere mean.' : 'Everybody grabs one thing.', W / 2, y, Math.min(21, W * .034), one >= 0 ? '#ffd23a' : PAPER, { f: 'b', st: 5 }); if (G.t > 10) this.txt(String(Math.max(0, Math.ceil(20 - G.t))), W - 40, 44, 34, G.t > 16 ? PINK : PAPER, { st: 6 });
  }
  nearest(G, i) { const k = G.cur[i]; let b = -1, m = 1.9 * 1.9; G.offer.forEach((v, n) => { if (v.by >= 0) return; const d = (v.x - k.x) ** 2 + (v.y - k.y) ** 2; if (d < m) { m = d; b = n; } }); return b; }
  paw(x, y, i, p) { c.save(); c.translate(x, y); c.rotate(-.35); part(() => { oval(0, .32, .34, .29); }, pcol(i), null, LW); for (const [a, b] of [[-.36, -.02], [-.13, -.22], [.13, -.22], [.36, -.02]]) part(() => oval(a, b, .13, .17), pcol(i), null, LW * .9); c.restore(); if (!p.bot) { this.txt(p.name || '', x, y + .95, .42, PAPER, { f: 'b', st: .13 }); } }
  /** a round picture of a creature's face */
  face(id, x, y, r, bg) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = bg; c.fill(); drawFace(c, id, x, y, r * .97); c.beginPath(); c.arc(x, y, r, 0, TAU); c.lineWidth = r * .13; c.strokeStyle = INK; c.stroke(); }
  // ---------------------------------------------------------------- top of the screen
  hud(G, o) {
    const n = G.players.length, W = this.W, small = W < 760, h = small ? 30 : 38, gap = small ? 5 : 8, side = small ? 104 : 120, one = small && n > 4 ? 4 : n; let w = small ? 58 : 76; w = Math.min(w, (W - side) / one - gap);
    G.players.forEach((p, i) => { const line = Math.floor(i / one), m = Math.min(one, n - line * one), x = (small ? 12 : (W - m * (w + gap) + gap) / 2) + (i % one) * (w + gap), y = 8 + line * (h + 5), wait = G.phase === 'place' && G.placed[i]; c.save(); c.globalAlpha = wait ? .55 : 1; c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fillStyle = NIGHT; c.fill(); c.lineWidth = 2; c.strokeStyle = this.mine.includes(i) ? pcol(i) : NIGHT3; c.stroke(); this.face(p.c, x + h / 2, y + h / 2, h / 2 - 1, pcol(i)); this.txt(String(p.score), x + h + (w - h) * .42, y + h / 2 + 1, small ? 19 : 24, PAPER); c.restore(); });
    if (G.phase !== 'place') return; const y = 8 + Math.ceil(n / one) * (h + 5), left = G.players.filter((p, i) => !G.placed[i]).length, mine = this.mine.filter((i) => !G.placed[i] && G.hand[i]), f = Math.min(20, Math.max(13, W * .032)), y1 = y + f * 1.1;
    if (this.panes.length < 2) { const id = mine.length && G.hand[mine[0]], s = id ? (G.cur[mine[0]].two ? 'Now the other end' : ITEMS[id].says) : left ? `Waiting for ${left} more` : ''; if (id) this.txt(ITEMS[id].name, W / 2, y1, f * 1.35, '#ffd23a', { st: 6 }); this.txt(s, W / 2, y1 + (id ? f * 1.45 : 0), f, PAPER, { f: 'b', st: 5 }); }
    if (G.t > 28) this.txt(String(Math.max(0, Math.ceil(40 - G.t))), W - 40, 84, 34, G.t > 35 ? PINK : PAPER, { st: 6 }); void o;
  }
  /** during a run: how far everybody is on the way to the flag */
  strip(G, R, dt, o) {
    const W = this.W, small = W < 760, r = small ? 13 : 15, n = G.players.length, x0 = small ? 28 : W / 2 - Math.min(W - 310, 520) / 2, w = small ? W - 28 - 146 : Math.min(W - 310, 520), y = small ? 28 : 30;
    c.beginPath(); c.roundRect(x0 - r - 5, y - r - 3, w + r * 2 + (small ? 25 : 32), r * 2 + 6, r + 3); c.fillStyle = 'rgba(28,11,85,.55)'; c.fill(); c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + w, y); c.lineWidth = 5; c.strokeStyle = NIGHT3; c.stroke(); this.pennant(x0 + w + (small ? 13 : 17), y, r * .95);
    const l = G.players.map((p, i) => { const q = R.P[i], v = this.v(i); if (!q) return null; const u = q.st === 2 ? v.go || 0 : this.ahead(q); v.sh = v.sh === undefined || this.sR !== R ? u : v.sh + (u - v.sh) * quick(7, dt); return { i, p, q, u: v.sh }; }).filter(Boolean); this.sR = R; l.sort((a, b) => a.u - b.u || a.i - b.i); for (const e of l) e.x = x0 + e.u * w; const gap = Math.min(r * 1.25, w / Math.max(1, l.length)); for (let k = 0; k < 9; k++) { for (let j = 1; j < l.length; j++) { const d = gap - (l[j].x - l[j - 1].x); if (d > 0) { l[j].x += d / 2; l[j - 1].x -= d / 2; } } for (const e of l) e.x = clamp(e.x, x0, x0 + w); }
    const own = (e) => (this.mine.includes(e.i) ? 2 : e.q.st === 2 ? 0 : 1); for (const e of [...l].sort((a, b) => own(a) - own(b) || a.u - b.u)) { const out = e.q.st === 2, z = own(e) === 2 ? r * 1.16 : r * .92; c.save(); c.globalAlpha = out ? .55 : 1; this.face(e.p.c, e.x, y, z, pcol(e.i)); if (own(e) === 2) { c.beginPath(); c.arc(e.x, y, z + 1.5, 0, TAU); c.lineWidth = 2.5; c.strokeStyle = PAPER; c.stroke(); } if (out) { c.globalAlpha = .9; c.strokeStyle = PINK; c.lineWidth = 3; c.beginPath(); c.moveTo(e.x - z * .6, y - z * .6); c.lineTo(e.x + z * .6, y + z * .6); c.moveTo(e.x + z * .6, y - z * .6); c.lineTo(e.x - z * .6, y + z * .6); c.stroke(); } c.restore(); }
    this.crowd(G, dtOf(this)); if (G.phase === 'run' && TIME - R.t < 11) this.txt(String(Math.max(0, Math.ceil(TIME - R.t))), W / 2, y + r + 44, 54, TIME - R.t < 5 ? PINK : PAPER, { st: 9 }); void n; void o;
  }
  pennant(x, y, r) { c.save(); c.translate(x, y); c.lineCap = 'round'; c.beginPath(); c.moveTo(-r * .55, r * .85); c.lineTo(-r * .55, -r * .85); c.lineWidth = Math.max(2, r * .16); c.strokeStyle = PAPER; c.stroke(); c.beginPath(); c.moveTo(-r * .5, -r * .82); c.lineTo(r * .75, -r * .36); c.lineTo(-r * .5, r * .12); c.closePath(); c.fillStyle = PINK; c.fill(); c.restore(); }
  /** what lies on top of one window: where the flag is, whose window it is, and who is being watched */
  signs(G, R, q, o) {
    if (q.i < 0 || q.map || !(R || G.phase === 'place') || G.phase === 'score') return; const L = this.level, W = q.w, H = q.h, k = q.cam, small = this.W < 760, low = (this.pad || 0) * (R ? 1 : .5), r = small ? 17 : 21, top = (q.y ? 8 : small ? 62 : 66) + r, X = (L.goal[0] + .5 - k.x) * k.s + W / 2, Y = (L.goal[1] - 1.3 - k.y) * k.s + H / 2;
    if (X < 10 || X > W - 10 || Y < top - r || Y > H - low - 6) { const x = clamp(X, r + 13, W - r - 13), y = clamp(Y, top + 4, H - low - r - 14), a = Math.atan2(Y - y, X - x); c.save(); c.translate(x, y); c.save(); c.rotate(a); c.beginPath(); c.moveTo(r + 10, 0); c.lineTo(r * .62, -r * .78); c.lineTo(r * .62, r * .78); c.closePath(); c.fillStyle = PAPER; c.fill(); c.restore(); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fillStyle = NIGHT; c.fill(); c.lineWidth = 3; c.strokeStyle = PAPER; c.stroke(); this.pennant(r * .06, 0, r * .66); c.restore(); }
    const f = small ? 14 : 17; if (q.n > 1) { const p = G.players[q.i], nm = p.name || INFO[p.c].name, w = this.textW(nm, f, 'b') + f * 3.1; c.beginPath(); c.roundRect(10, H - f * 2.4 - 10, w, f * 2.1, f * 1.05); c.fillStyle = 'rgba(28,11,85,.8)'; c.fill(); this.face(p.c, 10 + f * 1.05, H - f * 1.35 - 10, f * .98, pcol(q.i)); this.txt(nm, 10 + f * 2.35, H - f * 1.35 - 9, f, PAPER, { f: 'b', al: 'left' }); if (G.phase === 'place' && G.hand[q.i] && !G.placed[q.i]) this.txt(ITEMS[G.hand[q.i]].name, W / 2, H - f * 2.2, f * 1.3, '#ffd23a', { st: 5 }); }
    const me = R && R.P[q.i]; if (G.phase === 'run' && me && me.st !== 0 && q.w8 >= 0 && R.P[q.w8] && R.P[q.w8].st === 0) { const p = G.players[q.w8], s = `Watching ${p.name || INFO[p.c].name}`, w = this.textW(s, f, 'b') + f * 3.6, y = H - low * .3 - f * (o.sub ? 3.4 : 2) - (q.n > 1 ? f * 2 : 0); c.beginPath(); c.roundRect(W / 2 - w / 2, y - f * 1.1, w, f * 2.2, f * 1.1); c.fillStyle = 'rgba(28,11,85,.86)'; c.fill(); this.face(p.c, W / 2 - w / 2 + f * 1.1, y, f, pcol(q.w8)); this.txt(s, W / 2 + f * .9, y + 1, f, PAPER, { f: 'b' }); if (o.sub && q.n < 2) this.txt(o.sub, W / 2, y + f * 2, f * .92, MUTED, { f: 'b', st: 4 }); }
  }
  /** the ones who are out pop up at the lower edge and shout */
  crowd(G, dt) { if (!this.cheers || !this.cheers.length) return; const W = this.W, H = this.H, r = Math.min(34, H * .06); for (const q of this.cheers) { q.t += dt; const u = q.t / 1.3; if (u > 1) continue; const p = G.players[q.i], x = W * (.5 + (q.i - (G.players.length - 1) / 2) * .085), y = H - this.pad - r * .9 + (1 - pop(Math.min(1, u * 4))) * r * 2.4 + (u > .8 ? (u - .8) * r * 12 : 0); if (!q.at) this.face(p.c, x, y, r, pcol(q.i)); c.save(); c.translate(x, y - r * 1.75 - u * 14); c.rotate((q.i % 2 ? 1 : -1) * .1); this.txt(q.s, 0, 0, r * .95, q.w ? '#ff9db8' : '#ffd23a', { st: 6 }); c.restore(); } this.cheers = this.cheers.filter((q) => q.t < 1.3); }
  /** words in rows that fit into a width */
  rows(s, size, max) { const l = []; let q = ''; for (const w of s.split(' ')) { if (q && this.textW(q + ' ' + w, size, 'b') > max) { l.push(q); q = w; } else q = q ? q + ' ' + w : w; } l.push(q); return l; }
  /** before the first round: where the map and the words under it go */
  introBox() {
    const L = this.level, W = this.W, H = this.H, key = L.id + W + 'x' + H; if (this.ib && this.ib.key === key) return this.ib; const low = H < 480, w = Math.min(W - 24, 780), f = low ? 15 : clamp(W * .042, 16.5, 21), n = low ? 30 : clamp(W * .1, 38, 54), pad = low ? 11 : 17, A = this.rows(L.says, f, w - pad * 2 - 8), B = this.rows(L.tip, f, w - pad * 2 - 8);
    const h = pad * 1.7 + n + (A.length + B.length) * f * 1.36 + f * .35 + (low ? 0 : f * 1.7), s = Math.min(W / (L.w + 1), (H - h - 26) / (L.h + .4)), mh = L.h * s, g = Math.max(0, (H - mh - h - 26) / 2);
    return (this.ib = { key, w, h, f, n, pad, A, B, low, s, my: g + mh / 2, x: (W - w) / 2, y: Math.min(H - h - 12, g + mh + 12) });
  }
  intro(G, o) {
    const b = this.introBox(), W = this.W, u = ease(clamp((G.t - .12) * 3.2, 0, 1)), k = { x: this.panes[0].cam.x, y: this.panes[0].cam.y, s: this.panes[0].cam.s }, L = this.level; c.save(); c.globalAlpha = u; c.translate(0, (1 - u) * 26);
    c.beginPath(); c.roundRect(b.x, b.y, b.w, b.h, 20); c.fillStyle = 'rgba(28,11,85,.94)'; c.fill(); c.lineWidth = 3; c.strokeStyle = NIGHT3; c.stroke(); let y = b.y + b.pad + b.n * .46; this.txt(L.name, W / 2, y, this.fit(L.name, b.n, b.w - 30), PAPER); y += b.n * .5 + b.f * .92; for (const s of b.A) { this.txt(s, W / 2, y, b.f, PAPER, { f: 'b' }); y += b.f * 1.36; } y += b.f * .35; for (const s of b.B) { this.txt(s, W / 2, y, b.f, '#ffd23a', { f: 'b' }); y += b.f * 1.36; }
    const got = this.mine.length && this.mine.every((i) => G.read && G.read[i]); if (o.skip && !b.low && G.t > .5) this.txt(got ? 'Waiting for the others' : o.skip.replace('skip', 'start'), W / 2, y + b.f * .42, b.f * .82, MUTED, { f: 'b' }); c.restore();
    this.labels(k, ease(clamp((G.t - .5) * 3, 0, 1)));
  }
  /** little signs that say what does what. None of them covers another one. On the intro, and whenever somebody opens the map */
  labels(k, v, top = 0) {
    if (v <= 0) return; const W = this.W, f = clamp(W * .03, 12, 16), at = []; c.save(); c.globalAlpha = v;
    for (const [mx, my, s] of this.level.marks || []) {
      const X = W / 2 + (mx - k.x) * k.s, Y = this.H / 2 + (my - k.y) * k.s, w = this.textW(s, f, 'b') + f * 1.5, h = f * 1.8, up = h * .5 + f * 1.05, side = (v) => clamp(X + v, w / 2 + 6, W - w / 2 - 6); let best = null;
      for (const [dx, dy] of [[0, -up], [0, -up - h - 6], [-w * .6, -up], [w * .6, -up], [0, -up - 2 * h - 12], [-w * .6, -up - h - 6], [w * .6, -up - h - 6], [-w * .75, -h * .2], [w * .75, -h * .2], [0, up + f], [-w * .75, up], [w * .75, up]]) {
        const x = side(dx), q = Y + dy, out = Math.max(0, h / 2 + 6 + top - q) * 3, over = at.reduce((n, e) => n + Math.max(0, (e[2] + w) / 2 + 5 - Math.abs(e[0] - x)) * Math.max(0, h + 4 - Math.abs(e[1] - q)), 0), bad = out + over; if (!best || bad < best[2] - .5) best = [x, q, bad]; if (!bad) break;
      }
      const x = best[0], q = Math.max(best[1], h / 2 + 6 + top);
      c.beginPath(); c.moveTo(X, Y); c.lineTo(clamp(X - f * .5, x - w / 2 + f * .7, x + w / 2 - f * 1.4), q); c.lineTo(clamp(X + f * .5, x - w / 2 + f * 1.4, x + w / 2 - f * .7), q); c.closePath(); c.fillStyle = '#ffd23a'; c.fill(); at.push([x, q, w, s, h]); }
    for (const [x, q, w, s, h] of at) { c.beginPath(); c.roundRect(x - w / 2, q - h / 2, w, h, h / 2); c.fillStyle = '#ffd23a'; c.fill(); this.txt(s, x, q + 1, f, NIGHT, { f: 'b' }); } c.restore();
  }
  count(G, R) {
    if (G.round < 3) { const v = G.phase === 'ready' ? clamp(G.t * 4, 0, 1) : clamp((3.4 - R.t) * 2.5, 0, 1), W = this.W, f = clamp(W * .036, 14, 19), l = this.rows(this.level.says, f, Math.min(W - 60, 720)), w = Math.max(...l.map((s) => this.textW(s, f, 'b'))) + f * 2.2, h = l.length * f * 1.35 + f * .9, y = W < 760 ? 106 : 62; c.save(); c.globalAlpha = v; c.beginPath(); c.roundRect((W - w) / 2, y, w, h, Math.min(h / 2, 18)); c.fillStyle = 'rgba(28,11,85,.88)'; c.fill(); l.forEach((s, i) => this.txt(s, W / 2, y + f * .45 + f * 1.35 * (i + .5) + 1, f, PAPER, { f: 'b' })); c.restore(); } if (G.phase !== 'ready') return;
    const u = G.t, W = this.W, H = this.H; const s = u < 1.25 ? 'Ready' : 'Go!'; const k = u < 1.25 ? pop(Math.min(1, u * 3)) : pop(Math.min(1, (u - 1.25) * 6)) * (u > 1.75 ? Math.max(0, (1.95 - u) * 5) : 1); c.save(); c.translate(W / 2, H * .36); c.scale(k, k); this.txt(s, 0, 0, Math.min(130, W * .17), s === 'Go!' ? '#ffd23a' : PAPER, { st: 20 }); c.restore(); }

  // ---------------------------------------------------------------- points: a race along lanes
  race(G, dt, o) {
    const W = this.W, H = this.H, res = G.result, n = G.players.length, t = G.phase === 'end' ? 99 : G.t; c.fillStyle = `rgba(28,11,85,${.86 * Math.min(1, t * 3)})`; c.fillRect(0, 0, W, H); if (!res) return;
    const head = { ok: '', easy: 'Everybody made it, so nobody gets points.', none: 'Nobody made it. No points at all.' }[res.verdict]; const mw = Math.min(W - 28, 1080), x0 = (W - mw) / 2, nr = mw < 560 ? (n > 5 ? 19 : 24) : 0, below = Math.max(nr ? 70 : 45, G.last || G.phase === 'end' ? o.below || 0 : 0), lh = Math.min(92 + nr, (H - (nr ? 118 : 97) - below) / n), bh = lh - nr, y0 = nr ? (H - below - lh * n) / 2 + 38 : Math.min((H - lh * n) / 2 + 30, H - below - lh * n), zero = Math.min(bh * 1.75, mw * .2), track = mw - zero - bh * 1.75, X = (s) => x0 + zero + (track * Math.min(s, G.goal + .6)) / G.goal;
    const ti = G.phase === 'end' ? `${G.players[G.rank[0]].name || INFO[G.players[G.rank[0]].c].name} wins!` : res.verdict === 'easy' ? 'Too easy!' : res.verdict === 'none' ? 'Ouch.' : `Round ${G.round}`; this.txt(ti, W / 2, y0 - 46, this.fit(ti, Math.min(54, W * (nr ? .115 : .08)), W - (nr && y0 < 124 ? 128 : 36)), PAPER, { st: 0 }); if (head) this.txt(head, W / 2, y0 - 12, this.fit(head, Math.min(19, Math.max(15, W * .032)), W - 28, 'b'), MUTED, { f: 'b' });
    const start = 1.0, each = .5, cnt = G.players.map(() => 0); const seen = Math.floor((t - start) / each); if (res.list.length && seen !== this.seen && seen >= 0 && seen < res.list.length && G.phase === 'score') { this.seen = seen; this.tick = res.list[seen]; if (this.onPoint) this.onPoint(res.list[seen]); } if (t < start) this.seen = -1;
    // finish line
    const fx = X(G.goal) + bh * .42; G.players.forEach((p, i) => { const a = y0 + lh * i + nr + 4; c.save(); c.beginPath(); c.roundRect(x0, a, mw, bh - 8, 14); c.fillStyle = NIGHT2; c.fill(); c.clip(); for (let y = a, j = 0; y < a + bh - 8; y += 9, j++) for (let k = 0; k < 2; k++) { c.fillStyle = (j + k) % 2 ? PAPER : NIGHT3; c.fillRect(fx + k * 9, y, 9, 9); } c.restore(); });
    G.players.forEach((p, i) => {
      const y = y0 + lh * i + nr, base = res.before[i]; let s = base; const mine = []; res.list.forEach((q, k) => { const u = (t - start - k * each) / .4; if (q.i !== i) return; if (u > 0) { s += q.n * ease(u); mine.push([q, k, u]); } }); if (G.phase === 'end') s = p.score;
      c.save(); c.beginPath(); c.roundRect(x0, y + 4, mw, bh - 8, 14); c.clip(); c.fillStyle = pcol(i); c.fillRect(x0, y, X(s) - x0, bh); c.globalAlpha = .16; c.fillStyle = '#000'; c.fillRect(x0, y + bh * .74, X(s) - x0, bh); c.restore();
      const mv = mine.some((q) => q[2] < 1), z = bh * .56; c.save(); c.translate(X(s), y + bh - 11); c.scale(z, z); const made = res.made.includes(i); drawCreature(c, p.c, { st: mv ? 'run' : G.phase === 'end' && G.rank && G.rank[0] === i ? 'win' : 'idle', ph: this.time * 1.7, t: this.time + i, look: [.3, 0] }); c.restore();
      if (nr) this.txt(p.name || INFO[p.c].name, x0 + 4, y - nr * .42 + 1, n > 5 ? 14 : 16, PAPER, { f: 'b', al: 'left' }); else this.txt(p.name || INFO[p.c].name, x0 + 14, y + bh * (bh < 46 ? .5 : .3), Math.min(20, Math.max(11, bh * .27)), INK, { f: 'b', al: 'left' }); this.txt(String(Math.round(s)), x0 + mw - 16, y + bh / 2 + 1, bh * .5, PAPER, { al: 'right' });
      // what the points were for, in two or three rows next to the creature
      const own = res.list.filter((q) => q.i === i), three = nr && own.length > 2 && bh > 66, f = Math.min(three ? 13 : 16, Math.max(10, bh * (three ? .15 : .2))), flat = !nr && bh < 46, xe = X(base + own.reduce((q, z_) => q + z_.n, 0)), left = nr ? xe - bh * .62 - x0 > f * 7 && fx - xe - bh * .46 < f * 7 : X(s) > x0 + mw * .56, rowX = three ? [0, 0, 0] : flat ? [0] : [0, 0]; mine.forEach(([q, , u], j) => { const nm = { made: 'Made it', first: 'First', only: 'Only one', trap: 'Trap', shiny: 'Shiny', shot: 'Gotcha', under: 'Underdog' }[q.k], a = pop(Math.min(1, u * 1.4)), w = this.textW(`${nm} +${q.n}`, f, 'b') + 18, r = rowX.indexOf(Math.min(...rowX)), bx = left ? Math.max(x0 + 5, X(s) - bh * .62 - w - rowX[r]) : Math.max(Math.min(X(s) + bh * .68, fx - 5 - w), X(s) + bh * .46) + rowX[r]; rowX[r] += w + 6; c.save(); c.translate(bx + w / 2, y + bh * (three ? .22 + r * .28 : flat ? .5 : .32 + r * .36)); c.scale(a, a); c.beginPath(); c.roundRect(-w / 2, -f * .85, w, f * 1.7, f * .85); c.fillStyle = q.k === 'made' ? '#ffd23a' : PAPER; c.fill(); this.txt(`${nm} +${q.n}`, 0, 1, f, NIGHT, { f: 'b' }); c.restore(); });
      if (t > .3 && !made && G.phase === 'score' && res.kos) { const ko = res.kos.find((q) => q.i === i); if (ko && !mine.length) { const w = OUT[ko.why] || 'Knocked out', back = X(s) > x0 + mw * .6, at = back ? X(s) - bh * .7 : X(s) + bh * (nr ? .60 : .7), room = back ? at - x0 - 8 : fx - 8 - at, f1 = Math.min(16, Math.max(11, bh * .2)), l = this.textW(w, f1, 'b') > room && bh > 40 ? halves(w) : [w], f2 = Math.min(...l.map((q) => this.fit(q, f1, room, 'b'))); l.forEach((q, j) => this.txt(q, at, y + bh / 2 + (j - (l.length - 1) / 2) * f2 * 1.22, f2, back ? INK : MUTED, { f: 'b', al: back ? 'right' : 'left' })); } }
    });
    if (G.phase === 'end' && !o.calm) this.confettiRain(dt);
    if (G.phase === 'score') this.txt(G.last ? 'That was the last round!' : `First to ${G.goal} points wins`, W / 2, y0 + lh * n + 24, Math.min(18, Math.max(15, W * .03)), MUTED, { f: 'b' });
  }
}
const SEEN = { club: [.1, .1, 1.75, 2.3], barrel: [0, -.75, 1, 1], vent: [0, -.7, 1, 1], corks: [-.2, 0, 1.2, 1], bridge: [0, -.1, 4, .7], bomb: [.05, -.3, .95, .9], bigbomb: [-.18, -.72, 1.18, 1.14], turret: [0, 0, 1.3, 1], shiny: [.1, .1, .9, .95], mine: [0, .3, 1, 1], hole: [-.1, .3, 1.1, 1.05], mud: [0, .5, 2, 1.1] };        // what can be seen of some things is not the size of their cells
/** words in two rows of about the same length */
const halves = (s) => { const w = s.split(' '); let o = [s], m = 1e9; for (let i = 1; i < w.length; i++) { const p = [w.slice(0, i).join(' '), w.slice(i).join(' ')], d = Math.max(p[0].length, p[1].length); if (d < m) { m = d; o = p; } } return o; };
const OUT = { track: 'Fell off the train', tile: 'Hit by a roof tile', engine: 'Too close to the engine', fall: 'Fell off', water: 'Went for a swim', pirhino: 'Eaten by a Pirhino', barrel: 'Eaten by a Pirhino', corks: 'Bitten by a bush', spikes: 'Sat on the spikes', wire: 'Stuck in the wire', turret: 'Shot by the sentry gun', club: 'Hit by the club', saw: 'Sawn', vent: 'Well done', mine: 'Found the mine', drum: 'Blown up', mortar: 'Blown up', boulder: 'Squashed by Bolf', bolt: 'Struck by lightning', tank: 'Hit by the tank', gaveup: 'Gave up', time: 'Ran out of time' };
const star = (x, y, r, col, st) => { if (r <= 0) return; c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * .48 : r; i ? c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fillStyle = col; c.fill(); if (st) { c.lineWidth = LW; c.strokeStyle = st; c.stroke(); } };
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const dtOf = (V) => { const n = V.time - (V.ct || V.time); V.ct = V.time; return Math.min(.1, n); };
function bullet(x, y, a) { c.save(); c.translate(x, y); c.rotate(a); const g = c.createLinearGradient(0, -.12, 0, .12); g.addColorStop(0, '#fff0b8'); g.addColorStop(.45, '#f0b440'); g.addColorStop(1, '#a8641e'); c.beginPath(); c.moveTo(-.2, -.11); c.lineTo(.06, -.11); c.quadraticCurveTo(.28, -.06, .3, 0); c.quadraticCurveTo(.28, .06, .06, .11); c.lineTo(-.2, .11); c.closePath(); c.fillStyle = g; c.fill(); c.lineWidth = .03; c.strokeStyle = '#4a2410'; c.stroke(); c.restore(); }
