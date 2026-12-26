// Everybody on their own device. The device that opened the room runs the match (Host). The others (Guest) send what they press and draw what the host tells them.
// On the web site it all goes through webroom.js. Inside Claude it goes through the page's own room: whoever has this page open right now and is let in, that is the owner and people who were invited by email
// (somebody who only has the public link gets no room there, getRoom() gives null).
import { DT, newRun, stepOne, stepFloors, setCell } from './sim.js?v=458df77b';
import { levelById } from './levels.js?v=458df77b';
import { pickCursor, placeCursor, bits, unbits, BOX } from './game.js?v=458df77b';
import { fits, usedCells } from './bots.js?v=458df77b';

const now = () => performance.now() / 1000, KEEP = 26;                      // how many ticks of keys are sent every time, in case something gets lost
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ', BAD = /^(ASS|FUC|FUK|SHI|SEX|CUM|FAG|NIG|KKK|TIT|DIC|COC|PIS|GAY|NAZ|HOE|SLU|WTF|DIE|KIL|RAP|SUC|POR|GUN)|(ASS|FUC|SEX|CUM|FAG|NIG|KKK|TIT|FUK|HOE|NAZ|DIE|RAP)$/;
export const newCode = () => { for (;;) { let s = ''; for (let i = 0; i < 4; i++) s += LETTERS[Math.floor(Math.random() * LETTERS.length)]; if (!BAD.test(s)) return s; } };

// ------------------------------------------------------------------ the page's room
let main = null;
/** the room everybody with this page open is in. null: not possible here */
export const getRoom = () => main || (main = window.claude && window.claude.use ? window.claude.use('room').catch(() => null) : import('./webroom.js?v=458df77b').then((m) => m.webRooms()).catch(() => null));
/** matches that are open right now on other devices: [{code, name, n}] */
export function watchRooms(room, cb, end) { let was = ''; return room.onPeers((c) => { const l = []; for (const p of c.peers) { const q = !p.sameTab && p.presence && p.presence.npl; if (q && typeof q.r === 'string' && /^[A-Z]{4}$/.test(q.r) && !l.some((e) => e.code === q.r)) l.push({ code: q.r, name: String(q.n || '').slice(0, 12), n: Math.max(1, Math.min(8, q.c | 0)) }); } const s = JSON.stringify(l); if (s !== was) { was = s; cb(l); } }, () => { if (end) end(); }); }

/** this tab's own name. The host knows by it who comes back after the connection was lost */
export const TOK = (() => { const n = () => Math.random().toString(36).slice(2, 12); try { let t = sessionStorage.getItem('npl-party.tab'); if (!t) sessionStorage.setItem('npl-party.tab', (t = n())); return t; } catch (e) { return n(); } })();
// ------------------------------------------------------------------ talking. My "presence" is one small object that everybody in the room always has in its newest version. In it:
// c the letters of the match, r who I am in it (h host, g guest), f the newest fast state [number, state], q pieces of important messages until everybody has them, a which pieces I have from whom, p a time stamp, e other people's time stamps sent back
const LIMIT = 3900, PIECE = 800;
class Talk {
  constructor(room, code, role, on) { this.room = room; this.code = code; this.role = role; this.on = on; this.k = 0; this.f = null; this.q = []; this.n = 0; this.ps = new Map(); this.was = ''; this.stamp = 0; this.stop = room.onPeers((c) => this.look(c), () => { if (on.end) on.end(); }); this.timer = setInterval(() => this.push(), 34); }
  get me() { const p = this.room.peers().find((q) => q.sameTab); return p ? p.peer : ''; }
  /** important: arrives in order, sooner or later */
  say(o) { const s = JSON.stringify(o).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); for (let i = 0; i < s.length; i += PIECE) this.q.push([++this.n, (i ? 0 : 1) | (i + PIECE >= s.length ? 2 : 0), s.slice(i, i + PIECE)]); this.push(true); }
  /** fast: only the newest one matters. It goes out at once */
  fast(o) { this.f = [++this.k, o]; this.push(true); }
  push(at) {
    const t = now(); if (this.dead || (!at && t - (this.last || 0) < .03)) return; this.last = t; let low = Infinity; for (const p of this.ps.values()) low = Math.min(low, p.ack === undefined ? -1 : p.ack); if (!this.ps.size) this.q.length = 0; else while (this.q.length && this.q[0][0] <= low) this.q.shift();
    if (this.role === 'g' && t - this.stamp > .3) this.stamp = t; const a = {}, e = {}; for (const [id, p] of this.ps) { if (p.next) a[id] = p.next - 1; if (p.p !== undefined) e[id] = p.p; }
    const st = { c: this.code, r: this.role, k: TOK, f: this.f, q: [], a, e, p: Math.round(this.stamp * 1000) }; let len = JSON.stringify(st).length; if (len > LIMIT && this.f) { const o = { ...this.f[1] }; for (const k of ['V']) if (len > LIMIT && o[k]) { o[k] = []; st.f = [this.f[0], o]; len = JSON.stringify(st).length; } }
    for (const q of this.q) { const l = JSON.stringify(q).length + 1; if (len + l > LIMIT) break; st.q.push(q); len += l; }
    const s = JSON.stringify(st); if (s === this.was) return; this.was = s; const r = this.room.presence(st); if (r && r.catch) r.catch(() => { this.was = ''; });
  }
  look(c) {
    if (this.dead) return; const here = new Set(), other = this.role === 'h' ? 'g' : 'h', me = this.me;
    for (const p of c.peers) {
      const d = p.presence; if (p.sameTab || !d || d.r !== other || d.c !== this.code) continue; here.add(p.peer); let P = this.ps.get(p.peer); if (!P) { P = { k: 0, next: 0, buf: '', skip: false, at: now() }; this.ps.set(p.peer, P); if (this.on.come) this.on.come(p.peer, typeof d.k === 'string' ? d.k.slice(0, 16) : ''); } if (P.d === d) continue; P.d = d; P.at = now();
      if (d.a && Number.isFinite(d.a[me])) P.ack = d.a[me]; if (Number.isFinite(d.p)) P.p = d.p; if (d.e && d.e[me] !== undefined && d.e[me] !== P.e) { P.e = d.e[me]; if (this.on.echo) this.on.echo(performance.now() - P.e); }
      const q0 = Array.isArray(d.q) && d.q[0]; if (P.next && q0 && q0[0] > P.next) { P.next = q0[0]; P.skip = !(q0[1] & 1); P.buf = ''; if (this.on.gap) this.on.gap(p.peer); }
      for (const w of Array.isArray(d.q) ? d.q : []) { const [n, fl, s] = w; if (!P.next) { P.next = n; P.skip = !(fl & 1); } if (n !== P.next || typeof s !== 'string') continue; P.next++; if (fl & 1) { P.buf = ''; P.skip = false; } if (P.skip) continue; P.buf += s; if (P.buf.length > 60000) P.buf = ''; if (fl & 2) { let o = null; try { o = JSON.parse(P.buf); } catch (x) { /* broken: ignore */ } P.buf = ''; if (o) this.on.hear(p.peer, o); } }
      if (Array.isArray(d.f) && d.f[0] !== P.k && d.f[1]) { P.k = d.f[0]; this.on.fast(p.peer, d.f[1]); }
    }
    for (const id of [...this.ps.keys()]) if (!here.has(id)) { this.ps.delete(id); if (this.on.go) this.on.go(id); }
    if (document.hidden && !this.dead) { this.push(); if (this.on.pulse) this.on.pulse(); }                  // in the background the clocks of a page hardly run, but news still arrives
  }
  close() { if (this.dead) return; this.dead = true; clearInterval(this.timer); if (this.stop) this.stop(); const o = {}; for (const k of 'crkfqaep') o[k] = null; this.room.presence(o).catch(() => {}); }
}

// ------------------------------------------------------------------ what travels
const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000, r4 = (v) => Math.round(v * 1e4) / 1e4, pos = (v) => (v > 0 ? r3(v) : 0);
const packP = (p) => [r4(p.x), r4(p.y), r3(p.vx), r3(p.vy), (p.f > 0 ? 1 : 0) | (p.gr ? 2 : 0) | ((p.wl + 1) << 2) | (p.jh ? 16 : 0) | (p.up ? 32 : 0) | ((p.ws + 1) << 6) | ((p.lw + 1) << 8), pos(p.cy), pos(p.bf), pos(p.lk), pos(p.wh), pos(p.wc), pos(p.ck), pos(p.wt), pos(p.drop), p.on, pos(p.tp), pos(p.bo), pos(p.land), p.cr, r2(p.q), p.st, r2(p.fin), pos(p.cn)];      // 17 what it carries, 18 giving up, 19 in, there or out
const unpackP = (p, a) => { [p.x, p.y, p.vx, p.vy] = a; const f = a[4]; p.f = f & 1 ? 1 : -1; p.gr = !!(f & 2); p.wl = ((f >> 2) & 3) - 1; p.jh = !!(f & 16); p.up = f & 32 ? 1 : 0; p.ws = ((f >> 6) & 3) - 1; p.lw = ((f >> 8) & 3) - 1; [p.cy, p.bf, p.lk, p.wh, p.wc, p.ck, p.wt, p.drop, p.on, p.tp, p.bo, p.land, p.cr, p.q, p.st, p.fin, p.cn] = a.slice(5); return p; };
const packW = (R, V, M, K) => {
  const W = R.W, l = (a, f, g) => { const o = []; a.forEach((k, n) => { if (f(k)) o.push([n, ...g(k)]); }); return o; }, jam = []; for (const [n, z] of W.mach) if (z.hu >= 0) jam.push([n, r3(z.hu), r3(z.ha)]);
  return { t: 'W', n: R.n || 0, P: R.P.map(packP), O: R.order, V, M, K, D: [l(W.planks, (k) => k.t >= 0, (k) => [r2(k.t)]), l(W.pads, (k) => k.t >= 0 || k.off, (k) => [r3(k.t), r3(k.back), k.off ? 1 : 0]), l(W.mines, (k) => k.t >= 0 || k.gone, (k) => [r3(k.t), k.gone ? 1 : 0]), l(W.drums, (k) => k.t >= 0 || k.gone, (k) => [r3(k.t), k.gone ? 1 : 0]), l(W.corks, (k) => k.t > -9 || k.shut > -9, (k) => [r3(k.t), r3(k.shut)]), l(W.bould, (k) => k.st || k.t >= 0, (k) => [k.st, r3(k.y), r3(k.t)]), l(W.shiny, (k) => k.by >= 0 || k.done, (k) => [k.by, k.done ? 1 : 0]), jam, W.broke, W.toys.map((k) => (k.t > -90 ? [r3(k.t), k.by, r3(k.hit)] : 0))] };
};
const packB = (G) => ({ t: 'B', ph: G.phase, T: r2(G.t), rd: G.round, pl: G.players.map((p) => [p.score, p.bot ? 1 : 0, p.name, p.c]), it: G.items.map((q) => (q.x2 === undefined ? [q.id, q.x, q.y, q.r, q.by] : [q.id, q.x, q.y, q.r, q.by, q.x2, q.y2])), of: G.offer.map((o) => [o.id, r2(o.x), r2(o.y), o.by]), hd: G.hand, pd: G.placed || [], cu: cursors(G), re: G.result || null, la: !!G.last, rk: G.rank || null, sd: G.runSeed || 0, sa: G.say });
const cursors = (G) => G.cur.map((c) => [r2(c.x), r2(c.y), c.r, c.ok ? 1 : 0, c.two || 0]);
const packE = (e) => { const o = {}; for (const k in e) { const v = e[k]; if (v !== undefined) o[k] = typeof v === 'number' ? r2(v) : v; } return o; };

const READY = 115;                                                 // the run starts that many ticks after 'ready' (game.js: tickReady)
// ------------------------------------------------------------------ the device with the match
export class Host {
  constructor(code, room, cb) {
    this.me = 'me'; this.code = code; this.cb = cb; this.main = room; this.links = new Map(); this.state = 'wait'; this.k = 0; this.V = []; this.vn = 0;
    this.talk = new Talk(room, code, 'h', { come: (id, tok) => { this.links.set(id, { pos: {}, press: {}, run: {} }); cb.hello(id, tok); }, go: (id) => this.lose(id), pulse: () => { if (cb.pulse) cb.pulse(); }, hear: (id, m) => this.hear(id, m), fast: (id, m) => this.hear(id, m), end: () => { this.state = 'bad'; cb.state(); } });
    this.off = room.onConnection((ok) => { if (this.dead) return; this.state = ok ? 'ok' : 'wait'; this.sign(); cb.state(); });
    let was = now(); this.beat = setInterval(() => { if (!this.talk) return; const t = now(); if (t - was > 4) for (const P of this.talk.ps.values()) P.at = t; was = t; for (const [id, P] of this.talk.ps) if (t - P.at > 9) { this.talk.ps.delete(id); this.lose(id); } }, 1000);
  }
  /** lets other devices see that there is a match to join */
  sign(name, n) { if (name !== undefined) { this.nm = name; this.cnt = n; } if (this.state === 'ok') this.main.presence({ npl: { r: this.code, n: this.nm || '', c: this.cnt || 1 } }).catch(() => {}); }
  /** true when everybody is on a direct line: then the news can come more often */
  get brisk() { const r = this.main; return !!(r.near && r.near()) && this.links.size < 5; }
  hear(id, m) {
    const L = this.links.get(id), own = (i) => this.own && this.own[i] === id; if (!L || !m) return;
    if (m.t === 'A') { if (m.a && m.a.k === 'sync') this.cb.hello(id, ''); else if (m.a && typeof m.a === 'object') this.cb.act(id, m.a); } else if (m.t === 'I') { for (const [i, n, s] of m.l || []) if (own(i) && typeof s === 'string') { const R = L.run[i] || (L.run[i] = { m: new Map(), last: 32, top: 0 }); for (let k = 0; k < s.length; k++) { const q = n - s.length + 1 + k; if (q > R.top - 90) { R.m.set(q, Math.max(0, Math.min(71, s.charCodeAt(k) - 48))); if (q > R.top) R.top = q; } } } }
    else if (m.t === 'c') { for (const [i, x, y] of m.l || []) if (own(i)) L.pos[i] = [+x || 0, +y || 0]; } else if (m.t === 'b') { if (own(m.i) && Array.isArray(m.p)) { L.pos[m.i] = [+m.p[0] || 0, +m.p[1] || 0]; (L.press[m.i] = L.press[m.i] || []).push(m.k === 's' ? 's' : 'j'); } } else if (m.t === 'bye') this.lose(id);
  }
  lose(id) { if (!this.links.has(id)) return; this.links.delete(id); this.cb.gone(id); }
  say(o) { if (this.talk && this.links.size) this.talk.say(o); }
  lobby(l) { this.say({ t: 'L', l }); }
  start(m, G) { this.own = m.dev; for (const L of this.links.values()) { L.pos = {}; L.press = {}; L.run = {}; } this.say({ t: 'S', m }); this.ph = ''; this.G = G; this.V = []; }
  /** somebody came while a match is running */
  catchUp(G, m) { this.say({ t: 'S', m }); this.say(packB(G)); }
  stop() { this.say({ t: 'E' }); this.G = null; }
  /** what the other devices press, for the tick that comes next */
  inputs(l, q) {
    const G = this.G; if (!G) return; const run = G.phase === 'run', n = ((G.R && G.R.n) || 0) + 1;
    for (const { i, dev } of l) { const L = this.links.get(dev); if (!L) { q[i] = {}; continue; } if (run) { const R = L.run[i]; if (!R) { q[i] = { b: 32 }; continue; } const g = L.spare || (L.spare = {}); if (R.top) g[i] = Math.min(g[i] === undefined ? 99 : g[i], R.top - n); if (R.m.has(n)) { R.last = R.m.get(n); R.m.delete(n); } else L.late = (L.late || 0) + 1; for (const k of R.m.keys()) if (k < n) R.m.delete(k); q[i] = { b: R.last }; } else { const p = L.press[i], to = L.pos[i], e = { pos: to }; if (p && p.length && !L.gap) { const k = p.shift(); e[k] = true; L.gap = true; } else { L.gap = false; const a = G.cur[i]; if (to && Math.abs(to[0] - a.x) + Math.abs(to[1] - a.y) < 9) e.pos = [a.x + (to[0] - a.x) * .3, a.y + (to[1] - a.y) * .3]; } if (G.phase !== 'pick' && G.phase !== 'place') { q[i] = { j: e.j }; L.pos = {}; } else q[i] = e; } }
  }
  /** after every tick of the match */
  tick(G) {
    this.k++; if (!this.talk || !this.links.size) return; const t = now(), big = G.phase !== this.ph || G.ev.some((e) => ['take', 'put', 'half', 'blast'].includes(e.k)); if (G.phase !== this.ph) { this.ph = G.phase; for (const L of this.links.values()) { if (G.phase !== 'run') L.run = {}; L.spare = {}; L.pos = {}; L.press = {}; } }
    if (big) this.talk.say(packB(G)); for (const e of G.ev) this.V.push([++this.vn, packE(e), t]); while (this.V.length && (t - this.V[0][2] > .9 || this.V.length > 16)) this.V.shift(); const V = () => this.V.map((e) => [e[0], e[1]]);
    const every = this.brisk ? 2 : 3;
    if (G.phase === 'run' && G.R) { if (this.k % every === 0) { const M = []; for (const L of this.links.values()) { for (const i in L.spare) M.push([+i, L.spare[i]]); L.spare = {}; } const all = G.R.P.map((p) => [r2(p.x), r2(p.y)]); this.talk.fast(packW(G.R, V(), M, this.brisk ? undefined : (this.trail = (this.trail || []).filter((e) => e[0] < G.R.n && e[0] > G.R.n - 8)).slice())); this.trail = [...(this.trail || []), [G.R.n, all]]; } } else if (G.phase === 'ready') { if (this.k % every === 0) this.talk.fast({ t: 'C', c: 0, n: Math.round(G.t / DT) - READY, V: V() }); } else if (this.k % 4 === 0) this.talk.fast({ t: 'C', c: G.phase === 'pick' || G.phase === 'place' ? cursors(G) : 0, V: V() });
  }
  close(quiet) { this.dead = true; if (!quiet) this.say({ t: 'bye' }); clearInterval(this.beat); if (this.off) this.off(); this.main.presence({ npl: null }).catch(() => {}); const k = this.talk, r = this.main; if (k) setTimeout(() => k.close(), 400); if (r.leave) setTimeout(() => r.leave(), 700); this.links.clear(); }
}

// ------------------------------------------------------------------ a device that joined
export class Guest {
  constructor(code, room, cb) {
    this.me = ''; this.code = code; this.cb = cb; this.state = 'wait'; this.G = null; this.up = false; this.rtt = .12; this.vn = 0; this.giveUp = setTimeout(() => { if (!this.up && !this.dead) cb.slow(); }, 6000); this.room = room;
    this.talk = new Talk(room, code, 'g', { come: () => { this.me = this.talk.me; this.up = true; this.state = 'ok'; clearTimeout(this.giveUp); cb.ready(); }, go: () => { if (!this.dead) { this.close(); cb.gone(false); } }, gap: () => this.say({ t: 'A', a: { k: 'sync' } }), hear: (id, m) => this.hear(m), fast: (id, m) => this.hear(m), echo: (ms) => { const q = ms / 1000; this.rl = [...(this.rl || []).slice(-8), q]; const s = [...this.rl].sort((a, b) => a - b); this.rtt = s[0]; this.jit = Math.min(.12, s[Math.floor(s.length * .75)] - s[0]); }, end: () => { if (this.dead) return; if (room.web) { if (!this.up) cb.off(); return; } const no = !this.up; this.close(); if (no) cb.fail(); else cb.gone(false); } });          // on the web it goes on trying by itself
  }
  hear(m) {
    if (this.dead || !m) return; const G = this.G; if (m.V) { const l = m.V.filter((e) => e[0] > this.vn); if (l.length) { this.vn = l[l.length - 1][0]; if (G) G.events(l.map((e) => e[1])); } }
    if (m.t === 'L') this.cb.lobby(m.l); else if (m.t === 'S') this.cb.start(m.m); else if (m.t === 'E') { this.G = null; this.cb.end(); } else if (m.t === 'bye') { this.close(); this.cb.gone(true); } else if (G) { if (m.t === 'B') G.big(m); else if (m.t === 'C') { if (m.c) G.cursors(m.c); else if (m.n !== undefined) G.clock(m.n); } else if (m.t === 'W') G.world(m); }
  }
  say(o) { if (this.talk) this.talk.say(o); } quick(o) { if (this.talk) this.talk.fast(o); }
  act(a) { this.say({ t: 'A', a }); }
  game(m) { this.G = new RemoteGame(this, m); return this.G; }
  close() { if (this.dead) return; this.say({ t: 'bye' }); this.dead = true; clearTimeout(this.giveUp); const k = this.talk, r = this.room; if (k) setTimeout(() => k.close(), 300); if (r && r.leave) setTimeout(() => r.leave(), 600); }
}

/** looks like a Game to everything that draws; gets its news from the host and only works out its own creature itself */
class RemoteGame {
  constructor(net, m) {
    this.net = net; this.level = levelById(m.level); this.goal = m.goal; this.ids = m.ids; this.mine = m.dev.map((d, i) => (d === net.me ? i : -1)).filter((i) => i >= 0); this.players = m.players.map((p, i) => ({ i, score: 0, ...p })); const n = this.players.length; this.items = []; this.offer = []; this.ev = []; this.round = 1; this.phase = 'eye'; this.say = -1; this.at = now(); this.t = 0; this.cur = this.players.map(() => ({ x: BOX.w / 2, y: BOX.h, r: 0 })); this.hand = Array(n).fill(null); this.placed = Array(n).fill(false); this.R = null; this.result = null; this.prev = []; this.k = 0; this.buf = []; const near = !!(net.room.near && net.room.near()); this.lead = near ? 6 : 13; this.back = near ? 7 : 15; this.need = this.back - 1.5; this.ages = []; this.hold = this.easy = 0; this.low = 99;
  }
  big(m) {
    const ph = this.phase; this.round = m.rd; m.pl.forEach((p, i) => Object.assign(this.players[i], { score: p[0], bot: !!p[1], name: p[2], c: p[3] })); this.items = m.it.map(([id, x, y, r, by, x2, y2]) => (x2 === undefined ? { id, x, y, r, by } : { id, x, y, r, by, x2, y2 })); this.offer = m.of.map(([id, x, y, by]) => ({ id, x, y, by })); this.placed = m.pd; this.result = m.re; this.last = m.la; this.rank = m.rk; this.say = Number.isInteger(m.sa) ? m.sa : -1; const nw = m.ph !== ph || this.fresh === undefined; this.fresh = false;
    m.hd.forEach((h, i) => { this.hand[i] = h; }); this.used = null; if (nw) { this.phase = m.ph; this.t = m.T; this.at = now() - m.T; this.cur = m.cu.map(([x, y, r, ok, two]) => ({ x, y, r, ok: !!ok, two: two || null })); this.sent = {}; } else this.cursors(m.cu);
    if (m.ph === 'ready') this.early = false; if (nw && (m.ph === 'ready' || (m.ph === 'run' && !this.R) || (m.ph === 'score' && !this.R))) { this.R = newRun(this.level, this.items, this.players.map((p) => p.c), m.sd); this.R.n = 0; this.buf = []; this.m = undefined; this.sync = []; this.hist = this.mine.map(() => []); this.said = 0; }
  }
  cursors(l) { l.forEach(([x, y, r, ok, tw], i) => { const c = this.cur[i]; if (!c) return; const own = this.mine.includes(i); c.r = r; c.two = tw || null; if (!own) { if (Math.abs(x - c.x) + Math.abs(y - c.y) > 9) { c.x = x; c.y = y; } c.to = [x, y]; c.ok = !!ok; } }); }
  /** the host's clock counts down to the run: minus this many ticks */
  clock(n) { if (this.phase === 'ready') this.sync = [...this.sync.slice(-45), n * DT - now()]; }
  events(l) { if (this.early && l.some((e) => e.k === 'phase' && e.ph === 'run')) { l = l.filter((e) => e.k !== 'phase' || e.ph !== 'run'); this.early = false; } const own = this.phase === 'run' ? ['jump', 'wjump', 'climb', 'land', 'boing', 'hole', 'seat', 'load', 'cannon'] : []; for (const e of l) { if (own.includes(e.k) && this.mine.includes(e.i) && this.R && this.R.P[e.i].st === 0) continue; if ((e.k === 'creak' || e.k === 'plank' || e.k === 'gust' || e.k === 'shell') && this.dup(e)) continue; this.ev.push(e); } }
  dup(e) { const k = e.k + Math.round((e.x || 0) * 2) + (e.k === 'gust' ? Math.floor(((this.R && this.R.t) || 0) / 5) : ''); this.dd = (this.dd || []).slice(-24); if (this.dd.includes(k)) return true; this.dd.push(k); return false; }
  tick(q) {
    this.t += DT; this.k++; const ph = this.phase, me = this.mine; if (ph === 'eye') this.t = Math.max(this.t, now() - this.at);          // the voice talks at the same time everywhere, also where the pictures were still loading
    if (ph === 'pick' || ph === 'place') {
      this.cur.forEach((c, i) => { if (c.to && !me.includes(i)) { c.x += (c.to[0] - c.x) * .3; c.y += (c.to[1] - c.y) * .3; } }); const out = []; for (const i of me) { const c = this.cur[i], a = q[i] || {}, o = this.prev[i] || {}, id = this.hand[i]; if (ph === 'pick' ? id : this.placed[i] || !id) continue; if (ph === 'pick') pickCursor(c, a, DT); else { placeCursor(c, a, o, DT, id, this.level); this.used = this.used || usedCells(this.items); c.ok = fits(this.level, this.items, id, Math.round(c.x), Math.round(c.y), c.r, this.used); } const p = [r2(c.x), r2(c.y)]; if (a.j && !o.j) this.net.say({ t: 'b', i, k: 'j', p }); if (a.s && !o.s) this.net.say({ t: 'b', i, k: 's', p }); out.push([i, ...p]); } if (out.length && this.k % 3 === 0) this.net.quick({ t: 'c', l: out });
      // the run: my own creature starts a moment before the host's clock says so, then my keys are there in time
    } else if (ph === 'ready' && this.R) { if (this.sync.length && me.length && this.ahead(this.hostNow()) >= 1) { this.phase = 'run'; this.t = 0; this.m = 0; this.early = true; this.ev.push({ k: 'phase', ph: 'run', round: this.round }); this.runTick(q); } } else if (ph === 'run' && this.R) this.runTick(q); else if (ph === 'score' || ph === 'eye' || ph === 'intro') { for (const i of me) if ((q[i] || {}).j && !(this.prev[i] || {}).j) { if (ph === 'intro' && this.t > .5) (this.read = this.read || {})[i] = true; this.net.say({ t: 'b', i, k: 'j', p: [0, 0] }); } }
    for (const i of me) this.prev[i] = { ...(q[i] || {}) };
  }
  /** seconds on the host's clock, right now */
  hostNow() { return this.sync.length ? now() + Math.max(...this.sync) + this.net.rtt / 2 : 0; }
  /** the tick my own creature is at: far enough ahead that my keys get to the host before it needs them. How far, the host tells (it counts how many ticks of keys it still had) */
  ahead(H) { return Math.round((H + this.net.rtt / 2) / DT + this.lead); }
  spare(n) { const t = now(); if (n < 1.5) { if (t > this.hold) { this.lead = Math.min(32, this.lead + Math.max(1, Math.min(9, 3 - n))); this.hold = t + this.net.rtt + .15; this.low = 99; this.easy = t + 1.5; } } else { this.low = Math.min(this.low, n); if (t > this.easy) { if (this.low > 4) this.lead = Math.max(1, this.lead - Math.min(1.5, (this.low - 3) * .5)); this.low = 99; this.easy = t + 1.5; } } }
  runTick(q) {
    const R = this.R, me = this.mine, H = this.hostNow(); if (!this.sync.length) { for (const i of me) { this.hist[me.indexOf(i)] = []; } return; }
    const live = me.filter((i) => R.P[i].st === 0), want = this.ahead(H); if (this.m === undefined || Math.abs(want - this.m) > 40) this.m = want - 1; let n = want - this.m; n = n > 3 ? 2 : n < -1 ? 0 : n === 3 ? 2 : 1;
    for (; n > 0; n--) { this.m++; me.forEach((i, k) => { const p = R.P[i], b = bits(q[i] || {}); if (p.st === 0) stepOne(R, p, unbits(b), this.m * DT, this.ev); this.hist[k][this.m & 255] = { m: this.m, b, x: p.x, y: p.y, vx: p.vx, vy: p.vy }; }); }
    // the others and everything around them: as far in the past as the news needs to arrive in time, not further
    const B = this.buf; this.back += Math.max(-.03, Math.min(.12, this.need + 1.5 - this.back)); const T = H / DT - this.back;
    if (live.length) R.t = this.m * DT; else { const g = Math.max(0, T * DT); R.t = R.t > g ? R.t + DT * .35 : g; } stepFloors(R, R.t, this.ev); for (const p of R.P) if (p.ox || p.oy) { p.ox *= .82; p.oy *= .82; if (Math.abs(p.ox) + Math.abs(p.oy) < .01) p.ox = p.oy = 0; p.rx = p.x + p.ox; p.ry = p.y + p.oy; } else if (me.includes(p.i)) p.rx = undefined;
    let a = null, b = null; for (const w of B) { if (w.n <= T) a = w; else { b = w; break; } } if (!a) a = b; if (!b) b = a; if (a) R.P.forEach((p, i) => { if (me.includes(i) && p.st === 0) return; const u = b.n > a.n ? Math.max(0, Math.min(1, (T - a.n) / (b.n - a.n))) : 0, A = a.P[i], C = b.P[i], st = p.st; unpackP(p, C); if (Math.abs(A[0] - C[0]) + Math.abs(A[1] - C[1]) < 4) { p.x = A[0] + (C[0] - A[0]) * u; p.y = A[1] + (C[1] - A[1]) * u; } if (a === b && T > a.n && p.st === 0 && p.on < 0) { const k = Math.min(5, T - a.n) * DT, g = (v) => Math.max(-.5, Math.min(.5, v * k)); p.x += g(p.vx); if (!p.gr) p.y += g(p.vy); } if (st === 2) p.st = 2; });
    if (me.length && this.k % 2 === 0) this.net.quick({ t: 'I', l: me.map((i, k) => { let s = ''; for (let q = this.m - KEEP + 1; q <= this.m; q++) { const h = this.hist[k][q & 255]; s += String.fromCharCode(48 + (h && h.m === q ? h.b : 32)); } return [i, this.m, s]; }) });
  }
  world(w) {
    const R = this.R; if (w.M && this.phase === 'run') for (const [i, n] of w.M) if (this.mine.includes(i)) this.spare(n); if (!R || this.phase !== 'run' || (this.buf.length && w.n <= this.buf[this.buf.length - 1].n)) return; const o = this.buf[this.buf.length - 1]; if (o && this.sync.length) { this.ages = [...this.ages.slice(-59), Math.min(30, this.hostNow() / DT - o.n)]; if (this.ages.length > 8) this.need = [...this.ages].sort((a, b) => a - b)[Math.floor((this.ages.length - 1) * .95)]; }
    this.sync = [...this.sync.slice(-45), w.n * DT - now()]; for (const [n, l] of w.K || []) if (!o || n > o.n) this.buf.push({ n, P: w.P.map((a, i) => (l[i] ? [...l[i], ...a.slice(2)] : a)) }); this.buf = [...this.buf.slice(-24), w]; R.order = w.O; const W = R.W, D = w.D;
    for (const [n, t] of D[0]) { const k = W.planks[n]; if (k.t < 0) k.t = t; } for (const [n, t, back, off] of D[1]) { const k = W.pads[n]; if (k.t < 0 && !k.off) k.t = t; if (off && !k.off) { k.off = true; k.t = -1; k.back = back; setCell(W, k.x, k.y, 0); } } for (const [n, t, g] of D[2]) { const k = W.mines[n]; k.t = t; k.gone = !!g; } for (const [n, t, g] of D[3]) { const k = W.drums[n]; k.t = t; if (g && !k.gone) { k.gone = true; setCell(W, k.x, k.y, 0); } } for (const [n, t, s] of D[4]) { W.corks[n].t = t; W.corks[n].shut = s; } for (const [n, st, y, t] of D[5]) { const k = W.bould[n]; k.t = t; k.y = y; if (st === 2 && k.st !== 2) for (const a of [k.x - 1, k.x]) for (const b of [y - 1, y - 2]) setCell(W, a, b, 1); k.st = st; } W.shiny.forEach((k) => { k.by = -1; }); for (const [n, by, d] of D[6]) { W.shiny[n].by = by; W.shiny[n].done = !!d; }
    for (const [n, hu, ha] of D[7]) { const z = W.mach.get(n); if (z) { z.hu = hu; z.ha = ha; } } for (const [x, y] of D[8].slice(W.broke.length)) { W.broke.push([x, y]); setCell(W, x, y, 0); W.own[(y + W.OY) * W.w + x] = -1; } D[9].forEach((q, n) => { const k = W.toys[n]; if (k && q) { [k.t, k.by, k.hit] = q; if (k.k === 'horn') W.honk = k.t; } });
    // my own creature: was the host's result the same as mine? If not, start from the host's and play my last keys again
    this.mine.forEach((i, k) => { const p = R.P[i], a = w.P[i]; if (p.st) { return; } if (a[19]) { const x = p.x, y = p.y; unpackP(p, a); if (p.st === 1) { p.x = x; p.y = y; } return; } p.cr = a[17]; p.q = a[18]; const h = this.hist[k][w.n & 255]; if (this.m === undefined || !h || h.m !== w.n) { if (this.m === undefined || w.n > this.m) unpackP(p, a); return; } if (Math.abs(h.x - a[0]) + Math.abs(h.y - a[1]) < .02 && Math.abs(h.vx - a[2]) + Math.abs(h.vy - a[3]) < .25) return; const ox = p.x + (p.ox || 0), oy = p.y + (p.oy || 0); unpackP(p, a); h.x = p.x; h.y = p.y; h.vx = p.vx; h.vy = p.vy; for (let j = w.n + 1; j <= this.m; j++) { const e = this.hist[k][j & 255]; if (!e || e.m !== j) continue; stepOne(R, p, unbits(e.b), j * DT, null); e.x = p.x; e.y = p.y; e.vx = p.vx; e.vy = p.vy; } p.ox = ox - p.x; p.oy = oy - p.y; if (Math.abs(p.ox) + Math.abs(p.oy) > 3) p.ox = p.oy = 0; this.fix = (this.fix || 0) + 1; });
  }
}
export { RemoteGame, packW, packB };
