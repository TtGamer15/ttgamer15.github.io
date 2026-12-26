// The places. Four painted layers each (far, mid, main, front), and everything in them that moves, swings, bends or flies away.
import { LAYER } from './places.js?v=458df77b';
import { put, puff, glow, cord, light, shade, fire } from './gfx.js?v=458df77b';
import { drawMob } from './art.js?v=458df77b';
import { solid, tideAt, moverAt, logAt, shellAt, windAt, HONK, subAt, brakeAt, tilesAt, ENGINE } from './sim.js?v=458df77b';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** colours of dust and chips, the light the loose pieces stand in, and how dark it is (lamps shine more) */
export const PAL = {
  jungle: { dust: '#e6f2c8', chip: '#8f6248', earthD: '#78583f', tint: null, lamp: .5, deep: 'rgba(62,38,30,A)' },
  desert: { dust: '#ffeccb', chip: '#c98a5a', earthD: '#a96f4b', tint: null, lamp: .45, deep: 'rgba(98,56,36,A)' },
  beaches: { dust: '#fff2d6', chip: '#cfa67c', earthD: '#ab8357', tint: null, lamp: .45, deep: 'rgba(16,56,104,A)' },
  mountains: { dust: '#ffffff', chip: '#7f88a6', earthD: '#5c6282', tint: null, lamp: .85, deep: 'rgba(34,38,68,A)' },
  swamp: { dust: '#dcefe0', chip: '#7a6384', earthD: '#574566', tint: null, lamp: 1, deep: 'rgba(34,24,54,A)' },
  grassland: { dust: '#eef2cc', chip: '#8f6248', earthD: '#7c5741', tint: null, lamp: .45, deep: 'rgba(62,38,30,A)' },
  farmland: { dust: '#fff6dc', chip: '#8f6248', earthD: '#875c4b', tint: null, lamp: .4, deep: 'rgba(70,42,40,A)' },
  harbor: { dust: '#e8f0ff', chip: '#7f8bb5', earthD: '#7e89b0', tint: null, lamp: .5, deep: 'rgba(52,62,120,A)' },
  city: { dust: '#fff0e0', chip: '#d9684a', earthD: '#96858f', tint: null, lamp: .5, deep: 'rgba(74,54,74,A)' },
  highlands: { dust: '#f0ecff', chip: '#8f86b8', earthD: '#8d83b6', tint: null, lamp: .5, deep: 'rgba(58,44,112,A)' },
};
/** small things that react: birds [x, y, kind], bells [x, y, rope], lamps [x, y, length of the rope], the wind sock. Few of them, so the way stays easy to see */
const PROPS = {
  bridge: { sign: [6.5, 12], birds: [[29, 8], [18.2, 5]], lamps: [[17.4, 5.40, .35], [25.3, 8.45, .3]] },
  plane: { sign: [6.5, 17], birds: [[13, 6], [34.6, 10]], sock: [36.7, 14] },
  wreck: { sign: [6.4, 14], birds: [[17.4, 4, 1], [28.4, 9, 1]], bells: [[17.2, 8.42, 1]] },
  tower: { sign: [8.5, 24], birds: [[13.4, 13], [30.4, 9]], lamps: [[5.6, 16.35, .3], [15, 19.35, .35], [28.6, 9.35, .4]] },
  swamp: { sign: [6.4, 14], birds: [[9.4, 10], [29.2, 9]], lamps: [[11.6, 10.40, .4], [29.6, 9.45, .45]] },
  trench: { sign: [5.5, 14], birds: [[13.2, 10], [35.8, 10]], bells: [[14.6, 10.42, 0]] },
  train: { sign: [7.4, 14], birds: [[23.4, 13], [36.8, 15]] },
  dock: { sign: [4.1, 13], birds: [[32.5, 9, 1], [41.8, 11, 1]] },
  town: { sign: [5.0, 13], birds: [[33.4, 10], [19.6, 5]] },
  silo: { sign: [4.1, 13], birds: [] },
};
// what floats through the air: kind, how many, drift to the right, fall
const AIR = { bridge: ['leaf', 3, .5, .7], plane: ['sand', 8, 2.6, .12], tower: ['snow', 16, -.4, .9] };
const FAC = { far: [12, 9, 7, .25], mid: [9, 7, 6, .6], main: [6, 5, 4, 1], front: [6, 5, 4, 1] };       // margins (left and right, top, bottom) and how fast a layer moves

// ------------------------------------------------------------------ loading. The two places used last stay in memory
const pics = new Map(); let where = 'img/p/';
export function loadStage(id, cb = () => {}) {
  let q = pics.get(id); if (q) { pics.delete(id); pics.set(id, q); return q.done; }
  q = { im: {} }; pics.set(id, q); let n = 0; const Z = LAYER[id] || {}, list = ['far', 'mid', 'main', ...(Z.parts ? ['parts'] : []), ...(Z.track ? ['track'] : [])], one = (k) => new Promise((ok) => { const m = new Image(); m.decoding = 'async'; const fin = () => { cb(++n, list.length); ok(); }; m.onload = () => { const go = () => { q.im[k] = m; fin(); }; let once = false; const go1 = () => { if (!once) { once = true; go(); } }; if (m.decode) { m.decode().then(go1, go1); setTimeout(go1, 2500); } else go(); }; let tries = 0; m.onerror = () => { if (++tries > 4) return fin(); setTimeout(() => { m.src = `${where}${id}-${k}.webp?v=34330e2f`; }, 300 * tries * tries); }; m.src = `${where}${id}-${k}.webp?v=34330e2f`; });          // the internet had a hiccup: it tries again
  q.done = Promise.all(list.map(one)).then(() => { q.ok = true; while (pics.size > 2) { const o = [...pics.keys()].find((e) => e !== id); pics.delete(o); } });
  return q.done;
}
export const stageReady = (id) => !!(pics.get(id) && pics.get(id).ok);

export function makeStage(L) {
  const p = PROPS[L.id], z = LAYER[L.id] || { live: [] }, S = { L, q: z, id: L.id, sq: {}, sw: [], birds: [], flies: [], fx: {}, P: PAL[L.area], say: null };
  S.wire = []; for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.g[y * L.w + x] === '^') { S.wire.push([x, y]); x++; }
  const sw = (o) => S.sw.push({ a: 0, v: 0, hot: 0, ...o });
  for (const [x, y, l] of p.lamps || []) sw({ k: 'lamp', x, y, l: l + .55, K: 26, C: .9, w: .32 }); for (const [x, y, r] of p.bells || []) sw({ k: 'bell', x, y, l: .55, K: 38, C: .7, w: .5, r });
  if (p.sign) sw({ k: 'sign', x: p.sign[0], y: p.sign[1], l: -.9, K: 170, C: 5, w: .5 }); for (const [n, x, y, f] of p.plants || []) sw({ k: 'plant', n, x, y, l: -.45, K: 70, C: 4.2, w: .55, f, s: .82 + ((x * 7.3) % 1) * .3, m: (x * 3.1) % 1 > .5 ? -1 : 1 });
  if (p.sock) sw({ k: 'sock', x: p.sock[0], y: p.sock[1], l: -1, K: 60, C: 5, w: 0 });
  S.birds = p.birds.map(([x, y, n], i) => ({ x, y, x0: x, y0: y, n: n ? 'gull' : 'bird', f: i % 2 ? -1 : 1, st: 0, t: i * 1.7 })); S.flies = (p.flies || []).map(([x, y, n], i) => ({ x, y, x0: x, y0: y, n, t: i * 2.3 }));
  S.dots = Array.from({ length: p.glows || 0 }, (_, i) => ({ x: ((i * 7.91) % 1) * L.w, y: 6 + ((i * 3.37) % 1) * 11, p: i * 1.3 }));
  const [k, n] = AIR[L.id] || ['', 0]; S.air = Array.from({ length: n }, (_, i) => ({ k, x: ((i * 7.713 + 1.3) % 1) * (L.w + 12) - 6 + ((i * 3.1) % 5), y: ((i * 4.377) % 1) * (L.h + 6) - 5, p: i * 1.93, s: .7 + ((i * 2.71) % 1) * .6 }));
  return S;
}
/** birds come back when a round is over */
export const calmStage = (S) => { for (const b of S.birds) if (b.st) { b.st = 0; b.x = b.x0; b.y = b.y0; } S.sq = {}; S.fx = {}; };
/** a bang: everything near it swings, birds leave */
export function shock(S, x, y, r = 3) { for (const s of S.sw) { const d = Math.hypot(s.x - x, s.y + s.l - y); if (d < r * 2.2) kick(S, s, (Math.sign(s.x - x) || 1) * (7 - d) * .9); } for (const b of S.birds) if (!b.st && Math.hypot(b.x - x, b.y - y) < r * 3) leave(b, x); }
const kick = (S, s, v) => { if (s.hot > 0) return; s.hot = .28; s.v += clamp(v, -9, 9) * (s.k === 'sign' ? .7 : s.k === 'plant' ? .9 : 1); if (s.k === 'bell' && Math.abs(v) > 1 && S.say) S.say('bell', s.x); };
const leave = (b, x) => { b.st = 1; b.t = 0; b.f = b.x < x ? -1 : 1; b.vx = b.f * (4 + Math.random() * 3); b.vy = -4.5 - Math.random() * 3; b.gone = true; };

export function stepStage(S, R, t, dt) {
  const w = R ? windAt(R.W, t) : 0, P = R ? R.P : []; if (S.q.track) { const to = R && brakeAt(R.W, t) > 0 ? .1 : 1; S.go = (S.go === undefined ? 1 : S.go) + (to - (S.go === undefined ? 1 : S.go)) * Math.min(1, dt * 7); S.way = (S.way || 0) + dt * S.go * SPEED; }
  for (const s of S.sw) {
    s.hot -= dt; const yc = s.y + s.l; if (s.w) for (const p of P) if (p && p.st === 0 && Math.abs(p.x - s.x) < s.w + .3 && Math.abs(p.y - .55 - yc) < (s.k === 'plant' ? .7 : .95) && Math.abs(p.vx) + Math.abs(p.vy) > 2) { kick(S, s, (s.l > 0 ? 1 : 1) * (p.vx * .55 + (s.k === 'lamp' || s.k === 'bell' ? Math.sign(p.vx || 1) * Math.abs(p.vy) * .15 : 0))); }
    const pull = s.k === 'sign' ? 0 : Math.abs(w) > .01 ? w * (s.k === 'lamp' || s.k === 'bell' ? 16 : 26) * (.8 + .4 * Math.sin(t * 7 + s.x)) : Math.sin(t * 1.3 + s.x) * (s.k === 'plant' ? 2.2 : .5); s.v += (-s.a * s.K - s.v * s.C + pull) * dt; s.a = clamp(s.a + s.v * dt, -1.2, 1.2);
  }
  const [ak, , ax, ay] = AIR[S.id] || []; for (const q of S.air) { q.p += dt; q.x += (ax * q.s + Math.sin(q.p * 1.3) * (ak === 'leaf' ? .9 : ak === 'snow' ? .35 : .3) + w * (ak === 'mist' ? 0 : 15)) * dt; q.y += (ay * q.s + Math.cos(q.p * 1.7) * (ak === 'leaf' ? .35 : .15)) * dt; const X = S.L.w + 7, Y = S.L.h + 2; if (q.x > X) q.x -= X + 7; if (q.x < -7) q.x += X + 7; if (q.y > Y) q.y -= Y + 6; if (q.y < -6) q.y += Y + 6; }
  for (const b of S.birds) { b.t += dt; if (!b.st) { for (const p of P) if (p && p.st === 0 && Math.hypot(p.x - b.x, p.y - b.y) < 2.5) { leave(b, p.x); if (S.say) S.say('birds', b.x); break; } } else if (b.st === 1) { b.vy += Math.sin(b.t * 9) * dt * 6; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y < -7 || b.x < -8 || b.x > S.L.w + 8) b.st = 2; } }
  for (const f of S.flies) { f.t += dt; const X = f.x0 + Math.sin(f.t * .7) * 1.6 + Math.sin(f.t * 1.9) * .5, Y = f.y0 + Math.sin(f.t * 1.1 + 2) * .7 + Math.sin(f.t * 3.1) * .2; let ox = 0, oy = 0; for (const p of P) if (p && p.st === 0) { const d = Math.hypot(p.x - X, p.y - .5 - Y); if (d < 2) { ox += ((X - p.x) / (d || 1)) * (2 - d); oy -= (2 - d) * .8; } } f.ox = (f.ox || 0) + (ox - (f.ox || 0)) * Math.min(1, dt * 5); f.oy = (f.oy || 0) + (oy - (f.oy || 0)) * Math.min(1, dt * 5); f.d = X + f.ox - f.x; f.x = X + f.ox; f.y = Y + f.oy; }
}

// ------------------------------------------------------------------ the painted layers. c is in screen points; k = {x, y, s} is the camera
export function layer(c, S, n, k, W, H) {
  const e = pics.get(S.id), im = e && e.im[n], q = S.q[n], L = S.L; if (!im || !q) return false; const f = FAC[n][3]; let s = k.s; const cx = L.w / 2 + (k.x - L.w / 2) * f, cy = L.h / 2 + (k.y - L.h / 2) * f;
  if (n === 'far') s = Math.max(s, W / (L.w + 22), H / (L.h + 14)); const u = s / q[2];                      // points on the screen per point of the picture
  let X = W / 2 + (q[0] - cx) * s, Y = H / 2 + (q[1] - cy) * s; onward(c, im, u, X, Y, W, H, S.q.track && SLOW[n], n === 'main' && TRUNKS[S.id] && TRUNKS[S.id].map(([a, b]) => [a - q[0], b - q[0]]), S.id === 'train' ? false : s); if (S.q.track && SLOW[n]) { rolling(c, im, u, X, Y, (S.way || 0) * SLOW[n] * s, W, H); return true; } const x0 = Math.max(0, Math.floor(-X / u) - 1), y0 = Math.max(0, Math.floor(-Y / u) - 1), x1 = Math.min(im.width, Math.ceil((W - X) / u) + 1), y1 = Math.min(im.height, Math.ceil((H - Y) / u) + 1); if (x1 <= x0 || y1 <= y0) return true;
  c.drawImage(im, x0, y0, x1 - x0, y1 - y0, X + x0 * u, Y + y0 * u, (x1 - x0) * u, (y1 - y0) * u); if (S.id === 'train') return true; const over = X > 0 || X + im.width * u < W, my = Y + (im.height - MELT) * u; if (over) beside(c, im, u, X, Y, W, H); if (my < H) { const m = melt(im); c.drawImage(m, x0, 0, x1 - x0, MELT, X + x0 * u, my, (x1 - x0) * u, MELT * u); if (over) beside(c, m, u, X, my, W, H); } return true;
}
/** whatever stands at the edge of a picture goes on past it: walls, ground, beams, tree trunks. So nobody ever looks over the edge of the map. Below it is soft, one colour melts into the next */
const TRUNKS = { bridge: [[18.95, 21.1]], swamp: [[4.55, 5.7], [23.55, 25.05]] };
const feet = new WeakMap(); function foot(im) { let f = feet.get(im); if (!f) { f = document.createElement('canvas'); f.width = Math.max(2, Math.round(im.width / 170)); f.height = 1; const g = f.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, im.height - RIM - 14, im.width, 14, 0, 0, f.width, 1); feet.set(im, f); } return f; }
/** the last bit of the ground melts into that one colour, so there is no line where the picture ends. The outermost points of a picture (RIM) are darker, they don't show */
const RIM = 18, MELT = 110, melts = new WeakMap(); function melt(im) {
  let m = melts.get(im); if (m) return m; m = document.createElement('canvas'); m.width = im.width; m.height = MELT; const g = m.getContext('2d'), h = im.height, G = g.createLinearGradient(0, 0, 0, MELT); g.drawImage(im, 0, h - MELT, im.width, MELT - RIM, 0, 0, im.width, MELT - RIM); g.drawImage(im, 0, h - RIM - 2, im.width, 1, 0, MELT - RIM - 1, im.width, RIM + 1);
  g.globalCompositeOperation = 'source-in'; g.imageSmoothingEnabled = true; g.drawImage(foot(im), 0, 0, im.width, MELT); g.globalCompositeOperation = 'destination-in'; for (let i = 0; i <= 8; i++) { const t = i / 8; G.addColorStop(t * (MELT - RIM) / MELT, `rgba(0,0,0,${t * t * (3 - 2 * t)})`); } G.addColorStop(1, '#000'); g.fillStyle = G; g.fillRect(0, 0, im.width, MELT); melts.set(im, m); return m;
}
/** one row or column of a picture, taken out at its full size. Some graphics cards mix a few rows together when they shrink a picture, and then a roof just below the edge would be smeared all over the sky. null: there is nothing there */
const edges = new WeakMap(); function edge(im, k, x, y, w, h) {
  let m = edges.get(im); if (!m) edges.set(im, m = {}); if (m[k] !== undefined) return m[k]; const f = document.createElement('canvas'); f.width = w; f.height = h; const g = f.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; g.drawImage(im, x, y, w, h, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data; let any = false; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) { any = true; break; } return (m[k] = any ? f : null);
}
function onward(c, im, u, X, Y, W, H, wide, only, left) {
  const w = im.width, h = im.height, R = X + w * u, B = Y + h * u, x0 = Math.max(0, Math.floor(-X / u)), x1 = Math.min(w, Math.ceil((W - X) / u)), y0 = Math.max(0, Math.floor(-Y / u)), y1 = Math.min(h, Math.ceil((H - Y) / u)), put = (q, sx, sy, sw, sh, a, b, d, e) => { if (q && d > 0 && e > 0 && sw > 0 && sh > 0) c.drawImage(q, sx, sy, sw, sh, a, b, d, e); }, o = 1;
  if (B < H && left !== false) { const f = foot(im), n = f.width; if (wide) put(f, n >> 1, 0, 1, 1, 0, B - o, W, H - B + o); else { put(f, 0, 0, n, 1, X, B - o, w * u, H - B + o); put(f, 0, 0, 1, 1, 0, B - o, X + o, H - B + o); put(f, n - 1, 0, 1, 1, R - o, B - o, W - R + o, H - B + o); } }
  if (wide) return; if (Y > 0) { const t = edge(im, 't', 0, only ? 1 : 0, w, 1); if (only) for (const [a, b] of only) { const p = Math.max(x0, Math.round(a / u * left)), e = Math.min(x1, Math.round(b / u * left)); put(t, p, 0, e - p, 1, X + p * u, 0, (e - p) * u, Y + 2 * u); } else { put(t, x0, 0, x1 - x0, 1, X + x0 * u, 0, (x1 - x0) * u, Y + o); if (X > 0) put(t, 0, 0, 1, 1, 0, 0, X + o, Y + o); if (R < W) put(t, w - 1, 0, 1, 1, R - o, 0, W - R + o, Y + o); } }
  if (left === false) { if (X > 0) put(edge(im, 'l', 0, 0, 1, h), 0, y0, 1, y1 - y0, 0, Y + y0 * u, X + o, (y1 - y0) * u); if (R < W) put(edge(im, 'r', w - 1, 0, 1, h), 0, y0, 1, y1 - y0, R - o, Y + y0 * u, W - R + o, (y1 - y0) * u); return; }
}
/** the same at the sides, drawn after the picture itself, over its edge */
function beside(c, im, u, X, Y, W, H) {
  const w = im.width, h = im.height, R = X + w * u, y0 = Math.max(0, Math.floor(-Y / u)), y1 = Math.min(h, Math.ceil((H - Y) / u)), put = (q, sx, sy, sw, sh, a, b, d, e) => { if (d > 0 && e > 0 && sw > 0 && sh > 0) c.drawImage(q, sx, sy, sw, sh, a, b, d, e); };
  const e = 14;                                                                  // the outermost points are a little darker: they are left out
  if (X > 0) { const n = Math.min(w, Math.ceil(X / u) + 2 * e + 2) - e; c.save(); c.translate(X + 2 * e * u, 0); c.scale(-1, 1); put(im, e, y0, n, y1 - y0, e * u, Y + y0 * u, n * u, (y1 - y0) * u); c.restore(); }          // at the sides it goes on as in a mirror: ground stays ground
  if (R < W) { const n = Math.min(w, Math.ceil((W - R) / u) + 2 * e + 2) - e; c.save(); c.translate(R - 2 * e * u, 0); c.scale(-1, 1); put(im, w - e - n, y0, n, y1 - y0, -(n + e) * u, Y + y0 * u, n * u, (y1 - y0) * u); c.restore(); }
}
/** further down everything gets darker */
export function deep(c, S, k, W, H) { const y = H / 2 + (S.L.h + 1.5 - k.y) * k.s, l = 9 * k.s; if (y > H) return; const g = c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, S.P.deep.replace('A', '0')); g.addColorStop(1, S.P.deep.replace('A', '.9')); c.fillStyle = g; c.fillRect(0, y, W, H - y); }
/** the country rushes past the train: the same picture over and over */
function rolling(c, im, u, X, Y, off, W, H) { const w = im.width * u, y0 = Math.max(0, Math.floor(-Y / u) - 1), y1 = Math.min(im.height, Math.ceil((H - Y) / u) + 1); if (y1 <= y0) return; let x = X - off; x -= Math.ceil(x / w) * w; for (; x < W; x += w) c.drawImage(im, 0, y0, im.width, y1 - y0, x, Y + y0 * u, w + .7, (y1 - y0) * u); }
const SPEED = 13, SLOW = { far: .05, mid: .30 };
/** a piece that moves on its own (img/p/<place>-parts.webp?v=34330e2f). x, y: where its zero point goes, in cells */
export function part(c, S, n, x, y, sx = 1, sy = sx, a = 0) { const e = pics.get(S.id), im = e && e.im.parts, F = S.q.parts && S.q.parts[n]; if (!im || !F) return; const k = 1 / S.q.ppc; c.save(); c.translate(x, y); if (a) c.rotate(a); c.scale(sx * k, sy * k); c.drawImage(im, F[0], F[1], F[2], F[3], -F[4], -F[5], F[2], F[3]); c.restore(); }

// ------------------------------------------------------------------ loose things. c is in level cells from here on
const RUN = (L, y, x) => { let n = x; while (L.g[y * L.w + n] === 'L') n++; return n - x; };
/** a soft white cloud: smoke and steam. A little shade below, so it also shows in front of something bright */
let CLOUD = null;
function cloud(c, x, y, r, al) {
  if (al <= .02) return; if (!CLOUD) { CLOUD = document.createElement('canvas'); CLOUD.width = CLOUD.height = 96; const g = CLOUD.getContext('2d'), G = g.createRadialGradient(48, 48, 0, 48, 48, 47); for (const [p, a] of [[0, 1], [.45, .96], [.7, .66], [.88, .2], [1, 0]]) G.addColorStop(p, `rgba(255,255,255,${a})`); g.fillStyle = G; g.fillRect(0, 0, 96, 96); g.globalCompositeOperation = 'source-atop'; const H = g.createLinearGradient(20, 10, 60, 92); H.addColorStop(.35, 'rgba(255,255,255,0)'); H.addColorStop(1, 'rgba(150,160,205,.62)'); g.fillStyle = H; g.fillRect(0, 0, 96, 96); }
  const o = c.globalAlpha; c.globalAlpha = o * Math.min(1, al); c.drawImage(CLOUD, x - r, y - r, r * 2, r * 2); c.globalAlpha = o;
}
/** behind the painted place itself: the track, the posts of the signals, smoke, the crane */
export function behind(c, S, W, t, k, SW, SH) {
  const L = S.L, e = pics.get(S.id);
  if (S.q.track && e && e.im.track) {
    const im = e.im.track, u = k.s / S.q.track[2]; onward(c, im, u, 0, SH / 2 + (S.q.track[1] - k.y) * k.s, SW, SH, true); rolling(c, im, u, SW / 2 + (0 - k.x) * k.s, SH / 2 + (S.q.track[1] - k.y) * k.s, (S.way || 0) * k.s, SW, SH);
    c.save(); c.translate(SW / 2, SH / 2); c.scale(k.s, k.s); c.translate(-k.x, -k.y);
    const a0 = (S.way || 0); for (const b of BOGIES) for (const s of [-.86, .86]) part(c, S, 'wheel', b + s, 19.24, 1, 1, a0 / .76); part(c, S, 'smallwheel', 48.1, 19.36, 1, 1, a0 / .64);
    for (let i = 17; i >= 0; i--) { const a = ((t * 2.2) % 1 + i) / 18, x = 46.9 - a * a * 6 - a * 11 * (S.go || 1), y = 12.2 - 2.6 * Math.sqrt(a) - a * 1.4; cloud(c, x + Math.sin(i * 5 + Math.floor(t * 2.2 - i) * 0) * a * .6, y + Math.cos(i * 3) * a * .5, .34 + a * 1.35, .92 * (1 - a) ** .8); }
    c.restore();
  }
  if (L.id === 'dock') { c.save(); c.translate(SW / 2, SH / 2); c.scale(k.s, k.s); c.translate(-k.x, -k.y); const m = W ? moverAt(W, W.mov.find((v) => v.box), t) : [18.5, 7], x = m[0] + 3; for (const s of [-1, 1]) cord(c, [[x + s * .45, 1.72], [x + s * 2.35, m[1] - .04]], .07, '#6b7596'); part(c, S, 'trolley', x, .82); c.restore(); }
}
/** something is about to land here */
function spot(c, x, y, a, t) { const f = .5 + .5 * Math.sin(t * 13); c.save(); c.translate(x, y - .03); c.scale(1, .30); c.beginPath(); c.arc(0, 0, .95 - .12 * f, 0, TAU); c.fillStyle = `rgba(255,46,72,${.30 * a})`; c.fill(); c.lineWidth = .17; c.strokeStyle = `rgba(255,46,72,${(.7 + .3 * f) * a})`; c.stroke(); c.restore(); c.save(); c.translate(x, y - 1.15 - .16 * f); c.globalAlpha = a; c.beginPath(); c.moveTo(-.30, -.34); c.lineTo(.30, -.34); c.lineTo(0, .20); c.closePath(); c.fillStyle = '#ff2e48'; c.fill(); c.lineWidth = .07; c.strokeStyle = '#fff5d9'; c.stroke(); c.restore(); }
const BOGIES = [-4.7, 1.2, 6.6, 13.05, 16.95, 23.05, 26.95, 32.85, 36.15];
const spring = (u, a, f, d) => (u >= 0 && u < 6 ? a * Math.exp(-u * d) * Math.cos(u * f) : 0);
/** the big things that move: the submarine, the container, the bell, the laundry */
function big(c, S, W, t) {
  const L = S.L;
  if (L.id === 'dock') {
    const ms = W ? W.mov : (L.movs || []), at = (f, d) => { const m = ms.find(f); return W && m ? moverAt(W, m, t) : d; }, d = W ? subAt(W, t) : 0, s = at((m) => m.sub === 1, [10.4, 15]), sh = d < 0 ? Math.sin(t * 46) * .035 : 0; part(c, S, 'sub', s[0], s[1] + sh);
    if (d < 0) { const f = .5 + .5 * Math.sin(t * 16); for (const x of [s[0] + 1.2, s[0] + 21, s[0] + 9.6, s[0] + 12.6]) { const y = x > s[0] + 9 && x < s[0] + 13 ? s[1] - 2.55 : s[1] - .14; c.beginPath(); c.arc(x, y, .2, 0, TAU); c.fillStyle = '#ff3b4e'; c.fill(); glow(c, x, y, 1.5, '#ff4a5a', .35 + .55 * f); } } const b = at((m) => m.box, [18.5, 7]); part(c, S, 'box', b[0], b[1]);
  }
  if (L.id === 'town') {
    const q = W && W.toys.find((v) => v.k === 'bell'), u = q ? t - q.t : 99; part(c, S, 'bigbell', 21, 7.05, 1, 1, u < 7 ? .5 * Math.exp(-u * .75) * Math.sin(u * 6.2) : Math.sin(t * .9) * .015);
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.g[y * L.w + x] === 'c' && L.g[y * L.w + x - 1] !== 'c') {
      let n = 1; while (L.g[y * L.w + x + n] === 'c') n++; let hit = 99, hx = x + n / 2; for (let i = 0; i < n; i++) { const b = S.sq[x + i + ',' + y]; if (b !== undefined && (S.now === undefined ? t : S.now) - b < hit) { hit = (S.now === undefined ? t : S.now) - b; hx = x + i + .5; } }
      const a = x - 1.02, b = x + n + 1.02, dip = spring(hit, .75, 19, 4.2), Y = (v) => { const z = (v - a) / (b - a), w = Math.max(0, 1 - Math.abs(v - hx) / (b - a) * 1.7); return y - .34 + 1.7 * z * (1 - z) + dip * w; }, P = []; for (let i = 0; i <= 18; i++) { const v = a + (b - a) * i / 18; P.push([v, Y(v)]); }
      ['shirt', 'towel', 'pants', 'sock2'].forEach((k2, i) => { const v = a + (b - a) * [.18, .42, .64, .84][i]; part(c, S, k2, v, Y(v) + .02, .92, .92, Math.sin(t * 1.6 + i * 1.7) * .05 + spring(hit, .28, 17, 3.4) * (i % 2 ? 1 : -1)); }); cord(c, P, .055, '#f4e6cf'); for (const [v, d] of [[a, -1], [b, 1]]) {
        const yv = Y(v), wall = 'm#w'.includes(L.g[(y - 1) * L.w + (d < 0 ? x - 2 : x + n + 1)]); if (!wall) { const X = v + d * .16; c.lineCap = 'round'; for (const [w, col] of [[.26, '#5a3520'], [.17, '#c98a4a']]) { c.beginPath(); c.moveTo(X, y - .02); c.lineTo(X, yv - .20); c.lineWidth = w; c.strokeStyle = col; c.stroke(); } c.beginPath(); c.moveTo(X, yv); c.lineTo(v, yv); c.lineWidth = .055; c.strokeStyle = '#f4e6cf'; c.stroke(); continue; }          // on a roof it is tied to a post, on a wall to a hook
        c.beginPath(); c.arc(v, yv, .12, 0, TAU); c.fillStyle = '#5b6484'; c.fill(); c.beginPath(); c.arc(v, yv, .07, 0, TAU); c.fillStyle = '#c3cadb'; c.fill(); }
    }
    if (W) for (const z of tilesAt(W, t)) { const [x, y, v, , q] = z, e = q.vx < 0 ? -1 : 1; if (q.hit) spot(c, q.hit[0], q.hit[1], clamp((t - W.toys.find((d) => d.k === 'bell').t) / .35, 0, 1), t); part(c, S, 'tile', x + (v < 0 ? Math.sin(t * 50 + q.d * 9) * .05 + e * .12 : 0), y, 1, 1, v > 0 ? e * v * 5 : Math.sin(t * 44) * .10); }
  }
  if (L.id === 'train') { const a = (S.way || 0) / 1.02; for (const x of [41.3, 43.6, 45.9]) part(c, S, 'bigwheel', x, 18.98, 1, 1, a); part(c, S, 'rod', 43.6 + Math.cos(a) * .42, 18.98 + Math.sin(a) * .42); }
  if (L.id === 'silo') for (const z of W ? W.fans.filter((f) => f.steam) : L.vents.map(([x, y, len]) => ({ x, y, len }))) {
    // a wide, strong column, as wide as it lifts: puffs that grow on their way up, and blue arrows
    const n = Math.round(z.len * 3); for (let i = 0; i < n; i++) { const v = (t * 7 / z.len + i / n) % 1, e = (i * .618) % 1, y = v * (z.len + .5); cloud(c, z.x + (e - .5) * (.7 + v * .75) + Math.sin(i * 2.7 + t * 2.1) * .10, z.y - .05 - y, .42 + v * .36 + e * .12, .78 * (1 - v) ** .55); }
    c.lineJoin = 'miter'; for (let i = 0; i < 5; i++) { const v = (t * .42 + i / 5) % 1, y = z.y - .5 - v * (z.len - .8), a = Math.min(1, v * 7, (1 - v) * 5); c.beginPath(); c.moveTo(z.x - .52, y + .30); c.lineTo(z.x, y - .20); c.lineTo(z.x + .52, y + .30); c.lineTo(z.x + .52, y + .66); c.lineTo(z.x, y + .16); c.lineTo(z.x - .52, y + .66); c.closePath(); c.globalAlpha = a * .92; c.fillStyle = '#3d9be6'; c.fill(); c.globalAlpha = 1; }
  }
}
/** behind the players */
export function backThings(c, S, W, t) {
  const L = S.L, lamp = S.P.lamp; big(c, S, W, t);
  if (L.id === 'bridge') {
    for (let x = 0; x < L.w; x++) { if (L.g[12 * L.w + x] !== 'p') continue; const q = W && W.planks.find((v) => v.x === x); let d = .012 * Math.sin(x * 1.7 + t * 1.7), a = 0; if (q && q.t >= 0) { const u = t - q.t; if (u < .42) { d = Math.sin(u * 62) * .035; a = Math.sin(u * 47) * .05; } else { const f = u - .42; d = f * f * 21; a = f * (x % 2 ? 3 : -2.4); if (d > 13) continue; } } if (a) { c.save(); c.translate(x + .5, 12 + d); c.rotate(a); put(c, 'board' + (x % 3), -.5, 0); c.restore(); } else put(c, 'board' + (x % 3), x, 12 + d); }
  }
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const g = L.g[y * L.w + x]; if (g === 'o') { const b = S.sq[x + ',' + y], u = b === undefined ? 9 : t - b, q = u < 1 && u >= 0 ? Math.max(0, 1 - u * 2.4) * Math.cos(u * 21) : 0; put(c, 'shroom', x + .5 - .5 * (1 + q * .2), y + 1 - (1 - q * .34), 1 + q * .2, 1 - q * .34); }
    if (g === 'L' && L.g[y * L.w + x - 1] !== 'L') { const n = RUN(L, y, x); for (let i = 0; i < n; i += 2) { const w = Math.min(2, n - i), k = W && W.pads.filter((v) => v.y === y && v.x >= x + i && v.x < x + i + w); let d = Math.sin(t * 1.7 + x + i) * .03, al = 1; if (k && k.length) { const b = k.find((v) => v.t >= 0), o = k.every((v) => v.off); if (b) d += (t - b.t) * .34; if (o) { d += .9; al = .18; } } if (al < 1) { c.save(); c.globalAlpha = al; } put(c, 'lily' + w, x + i, y + .06 + d); if (al < 1) c.restore(); } }
  }
  for (const s of S.sw) if (s.k === 'plant' ? !s.f : s.k === 'sign' || s.k === 'sock') swinger(c, S, s, W, t);
  toys(c, S, W, t);
  for (const b of S.birds) if (b.st < 2) { if (b.st) put(c, b.n + (2 + (Math.floor(b.t * 16) % 3)), b.x, b.y, b.f, 1); else { const u = (b.t % 5.3); if (u > 4.9 && !b.turned) { b.f = -b.f; b.turned = true; } if (u < 1) b.turned = false; put(c, b.n + (u > 1.2 && u < 1.9 ? 1 : 0), b.x, b.y + (u > 3 && u < 3.3 ? -.05 : 0), b.f * .95, .95); } }
}
function swinger(c, S, s, W, t) {
  if (s.k === 'plant') { c.save(); c.translate(s.x, s.y); c.transform(1, 0, -s.a * 1.25, 1 - Math.abs(s.a) * .22, 0, 0); put(c, 'plant' + s.n, 0, 0, s.s * s.m, s.s); c.restore(); if (s.n === 6) glow(c, s.x, s.y - .4, 1, '#58f0d8', .30 * S.P.lamp); }
  else if (s.k === 'sign') put(c, 'sign', s.x, s.y, .92, .92, s.a);
  else if (s.k === 'sock') { const w = W ? windAt(W, t) : 0, on = Math.abs(w) > .1, soon = w && !on; put(c, on ? 'sock' + (1 + (Math.floor(t * 9) & 1)) : 'sock0', s.x, s.y, w < 0 ? -1 : 1, 1, soon ? Math.sin(t * 26) * .05 : s.a * .1); }
  else if (s.k === 'lamp') { const l = s.l - .55, x = s.x + Math.sin(-s.a) * l, y = s.y + Math.cos(s.a) * l; if (l > .05) cord(c, [[s.x, s.y], [x, y]], .05); put(c, 'lamp', x, y, 1, 1, s.a); const gx = x - Math.sin(s.a) * .72, gy = y + Math.cos(s.a) * .72, f = 1 + Math.sin(t * 9 + s.x * 5) * .05 + Math.sin(t * 23 + s.x) * .03; glow(c, gx, gy, 1.3 * f, '#ffae42', .26 * S.P.lamp); glow(c, gx, gy, .4, '#ffe2a0', .6); }
  else if (s.k === 'bell') put(c, 'bell', s.x, s.y, 1, 1, s.a);
}
function toys(c, S, W, t) {
  const T = W ? W.toys : (S.L.toys || []).map((q) => ({ ...q, t: -99, hit: -99 }));
  T.forEach((q) => {
    const u = t - q.t;
    if (q.k === 'log') {
      const [x, y, a] = logAt(q, t); for (const s of [-.72, .72]) { cord(c, [[q.x + s, q.y - .1], [x + s, y - .3]], .085); c.beginPath(); c.arc(q.x + s, q.y - .1, .115, 0, TAU); c.fillStyle = '#e2bd7c'; c.fill(); c.lineWidth = .045; c.strokeStyle = '#6e4a22'; c.stroke(); } put(c, 'log', x, y, 1, 1, a * .05); const on = u >= 0 && u < q.T * 2; put(c, on ? 'lever1' : 'lever0', q.at[0], q.at[1]); if (!on) glow(c, q.at[0] - .33, q.at[1] - .55, .5, '#ff5a4a', .25 + .2 * Math.sin(t * 4));
    } else if (q.k === 'seat') { const b = S.fx.seat, v = b === undefined ? 9 : t - b, up = v < .5 ? (v < .07 ? v / .07 : 1 - (v - .07) / .43) : 0; if (up > .06) { c.save(); c.beginPath(); c.rect(q.x - 2, q.y - 4, 4, 5); c.clip(); put(c, 'seat1', q.x, q.y + (1 - up) * 1.0); c.restore(); } else { put(c, 'seat0', q.x, q.y); glow(c, q.x - .8, q.y - .14, .45, '#ff4a4a', .35 + .3 * Math.sin(t * 6)); glow(c, q.x + .8, q.y - .14, .45, '#ffd23a', .35 - .3 * Math.sin(t * 6)); } }
    else if (q.k === 'brake') { const on = u >= 0 && u < 1.1; put(c, on ? 'lever1' : 'lever0', q.at[0], q.at[1]); if (u > q.cd) glow(c, q.at[0] - .33, q.at[1] - .55, .5, '#ff5a4a', .25 + .2 * Math.sin(t * 4)); if (on) for (const x of [41.3, 43.6, 45.9, ...BOGIES]) for (let i = 0; i < 3; i++) glow(c, x - .4 - Math.random() * 1.3, 19.9 - Math.random() * .3, .22, '#ffd070', .9 * Math.random()); }
    else if (q.k === 'bell') { /* drawn with the tower */ }
    else if (q.k === 'engine') {
      const off = u >= 0 && u < q.cd, on = u >= ENGINE[0] && u < ENGINE[1], [bx, by, bX, bY] = q.box, mx = (bx + bX) / 2; put(c, off ? 'button1' : 'button0', q.x, q.y); if (!off) glow(c, q.x, q.y - .32, .7, '#ff4a4a', .3 + .25 * Math.sin(t * 4));
      if (u >= 0 && u < ENGINE[0]) { const f = u / ENGINE[0]; c.save(); c.globalAlpha = .18 + .22 * Math.abs(Math.sin(u * 14)); c.fillStyle = '#ff2e48'; c.fillRect(bx, by, bX - bx, bY - by); c.restore(); glow(c, mx, 22.6, .8 + f * 1.4, '#ffd070', .4 + f * .5); for (let i = 0; i < 6; i++) cloud(c, mx + (Math.random() - .5) * 4, 23.6, .3 + Math.random() * .4, .6); }
      if (on) { const f = Math.min(1, (u - ENGINE[0]) * 7, (ENGINE[1] - u) * 5); glow(c, mx, 23, 6 * f, '#ffb050', .32); for (let i = 0; i < 5; i++) fire(c, mx - 1.2 + i * .6, 22.3, Math.PI / 2 + (i - 2) * .12, 2.0 * f, .62, t + i); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) fire(c, mx + s * (.6 + i * .3), 23.3 - i * .42, s > 0 ? .03 * i : Math.PI - .03 * i, 7.2 * f - i * .7, .62, t + i * 1.7 + s); for (let i = 0; i < 5; i++) cloud(c, mx + (Math.random() - .5) * 14 * f, 23.9 - Math.random() * .8, .4 + Math.random() * .6, .55); }
    }
    else if (q.k === 'cannon') { if (q.skin === 'tube') { const b = S.fx.cannon, l = S.fx.load, v = b === undefined ? 9 : t - b, r = v < .4 ? 1 - v / .4 : 0, w = l !== undefined && t - l < .62 && t >= l ? 1 : 0; part(c, S, 'tube', q.x - r * .22, q.y + r * .05, 1 + (w ? .05 + .03 * Math.sin(t * 60) : 0) - r * .06, 1 - (w ? .04 : 0) + r * .05, -r * .08); return; } const b = S.fx.cannon, l = S.fx.load, v = b === undefined ? 9 : t - b, r = v < .4 ? 1 - v / .4 : 0, w = l !== undefined && t - l < .62 && t >= l ? 1 : 0; put(c, 'cannon', q.x - r * .28, q.y + r * .05, 1 + (w ? .05 + .03 * Math.sin(t * 60) : 0) - r * .06, 1 - (w ? .04 : 0) + r * .05, -r * .10); if (w) for (let i = 0; i < 3; i++) glow(c, q.x - .62, q.y - .45, .35, '#ffb02e', .6 * Math.random()); }
    else if (q.k === 'zap') { const on = u >= 0 && u < 1.4, off = u >= 0 && u < q.cd; put(c, off ? 'button1' : 'button0', q.x, q.y); glow(c, q.x, q.y - .32, on ? 1.4 : .7, on ? '#fff3a0' : '#ff4a4a', off && !on ? 0 : on ? .8 : .3 + .25 * Math.sin(t * 4)); }
    else if (q.k === 'horn') { const h = u >= 0 && u < .9 ? Math.sin(u * 44) * (1 - u / .9) : 0; put(c, 'horn', q.x, q.y, 1 + h * .10, 1 - h * .08); if (u >= 0 && u < .7) for (let i = 0; i < 3; i++) { const v = u / .7 - i * .16; if (v > 0 && v < 1) { c.beginPath(); c.arc(q.x + .5, q.y - .3, .4 + v * 2.6, -.75, .75); c.lineWidth = .12 * (1 - v); c.strokeStyle = `rgba(255,244,200,${.8 * (1 - v)})`; c.stroke(); } } if (W && t < W.honk + HONK) { const f = (Math.floor(u * 5) & 1); glow(c, 16.75, 17.46, 1.5, '#fff0b0', f ? .8 : .25); } }
    else if (q.k === 'tank') { const d = u >= 0 && u < .2 ? .1 : 0; put(c, 'hatch', q.x, q.y + d); glow(c, q.x, q.y - .2, .6, '#ff4a4a', u > q.cd ? .28 + .2 * Math.sin(t * 4) : 0); const v = u - .25; if (v > 0 && v < .3) { glow(c, q.gun[0] + .3, q.gun[1], 1.8 * (1 - v / .3) + .3, '#ffd070', .95); } const s = u < 3 && u >= 0 ? shellAt(q, t) : null; if (s) { put(c, 'shell', s[0], s[1], .8, .8, s[2] - Math.PI / 2); for (let i = 1; i < 5; i++) { const b = shellAt(q, t - i * .035); if (b) puff(c, b[0], b[1], .10 + i * .05, '#cfc7d8', .5 - i * .09, .4); } } }
  });
}
/** in front of the players */
export function frontThings(c, S, W, t) {
  for (const [x, y] of S.wire) put(c, 'wire', x, y);
  for (const s of S.sw) if (s.k === 'plant' ? s.f : s.k === 'lamp' || s.k === 'bell') swinger(c, S, s, W, t);
  for (const f of S.flies) put(c, 'fly' + f.n + (Math.floor(f.t * 13) & 1), f.x, f.y, f.d < 0 ? -1.15 : 1.15, 1.15, Math.sin(f.t * 3) * .2);
  for (const q of S.air) {
    if (q.k === 'leaf') { const a = q.p * 1.6, w = .17 * q.s, f = Math.cos(q.p * 2.1); c.save(); c.translate(q.x, q.y); c.rotate(a); c.scale(1, .25 + .75 * Math.abs(f)); c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, -w * .85, w, 0); c.quadraticCurveTo(0, w * .85, -w, 0); c.fillStyle = f > 0 ? '#8ddb4f' : '#4fb04a'; c.fill(); c.beginPath(); c.moveTo(-w, 0); c.lineTo(w, 0); c.lineWidth = .018; c.strokeStyle = 'rgba(230,255,190,.8)'; c.stroke(); c.restore(); }
    else if (q.k === 'snow') { const r = .055 + .055 * q.s; glow(c, q.x, q.y, r * 2.4, '#ffffff', .75, false); }
    else if (q.k === 'fluff') { c.save(); c.translate(q.x, q.y); c.rotate(Math.sin(q.p) * .5); c.lineWidth = .014; c.strokeStyle = 'rgba(255,255,255,.85)'; c.beginPath(); for (let i = 0; i < 7; i++) { const a = -Math.PI * (.12 + (i / 6) * .76); c.moveTo(0, 0); c.lineTo(Math.cos(a) * .15 * q.s, Math.sin(a) * .15 * q.s); } c.moveTo(0, 0); c.lineTo(0, .13 * q.s); c.stroke(); glow(c, 0, -.07, .16 * q.s, '#ffffff', .45, false); c.restore(); }
    else if (q.k === 'sand') { const l = .5 + q.s * .5, w = W ? Math.abs(windAt(W, t)) : 0; if (w < .01) continue; c.beginPath(); c.moveTo(q.x - l, q.y); c.quadraticCurveTo(q.x, q.y + Math.sin(q.p * 2) * .12, q.x + l, q.y + .03); c.lineWidth = .035; c.lineCap = 'round'; c.strokeStyle = `rgba(255,236,190,${.16 + .14 * Math.sin(q.p)})`; c.stroke(); }
    else if (q.k === 'mist') { c.save(); c.translate(q.x, 15.6 + (q.y % 4) * .5); c.scale(1, .26); glow(c, 0, 0, 4.6 * q.s, '#a8c8f0', .13); c.restore(); }
  }
  for (const d of S.dots) { const a = .5 + .5 * Math.sin(t * 1.4 + d.p * 3), x = d.x + Math.sin(t * .5 + d.p) * 1.2, y = d.y + Math.sin(t * .8 + d.p * 2) * .7; glow(c, x, y, .30, '#d8ff7a', a * .8); glow(c, x, y, .10, '#ffffe0', a); }
}
/** the sea and the swamp */
export function water(c, S, W, t, R) {
  const L = S.L, tw = L.twist; if (tw.k !== 'tide' && tw.k !== 'swamp' && tw.k !== 'sub') return; const y = W ? tideAt(W, t) : tw.k === 'tide' ? tw.mid : tw.water, sw = tw.k === 'swamp', x0 = tw.k === 'sub' ? 8 : -46, x1 = tw.k === 'sub' ? 35 : L.w + 46;
  if (R && tw.k === 'tide') for (const [i, k] of [[0, 1], [1, -1], [2, 1]]) { const X = 23 + i * .6 + Math.sin(t * .5 + i * 2) * 4 * (i === 1 ? .5 : 1), Y = y + .9 + i * .4; c.save(); c.translate(X, Y); c.scale(Math.cos(t * .5 + i * 2) * k > 0 ? .55 : -.55, .55); drawMob(c, 'pirhino', { st: 'run', t: t + i }); c.restore(); }
  const top = (d, am, f = 1) => { for (let x = x0; x <= x1; x += .5) { const Y = y + d + Math.sin(x * 1.05 * f + t * 2.1) * am + Math.sin(x * .45 - t * 1.25) * am; x === x0 ? c.moveTo(x, Y) : c.lineTo(x, Y); } }, fill = (d, am, st, f) => { const g = c.createLinearGradient(0, y + d, 0, y + d + 4.5); st.forEach(([p, q]) => g.addColorStop(p, q)); c.beginPath(); top(d, am, f); c.lineTo(x1, L.h + 70); c.lineTo(x0, L.h + 70); c.closePath(); c.fillStyle = g; c.fill(); };
  if (sw) { fill(0, .05, [[0, 'rgba(126,206,184,.62)'], [.35, 'rgba(84,164,158,.78)'], [1, 'rgba(58,116,134,.92)']]); }
  else { fill(0, .075, [[0, 'rgba(120,214,240,.62)'], [.35, 'rgba(74,176,224,.76)'], [1, 'rgba(46,130,196,.90)']]); }
  c.lineCap = 'round'; c.beginPath(); top(0, sw ? .05 : .075); c.lineWidth = .11; c.strokeStyle = sw ? 'rgba(222,255,236,.85)' : 'rgba(255,255,255,.95)'; c.stroke();
  if (W && tw.k === 'tide') for (const m of W.mov) if (m.raft) { const [a, b] = moverAt(W, m, t); put(c, 'raft', a, b); }
}
export { light, shade };
void solid;
