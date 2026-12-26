// The match: supply drop, building, running, points. Runs on the device that hosts; knows nothing about screens or keys.
import { LEVELS, levelById } from './levels.js?v=458df77b';
import { ITEMS, ITEM_IDS, cellsOf, turnsOf, blastAt } from './items.js?v=458df77b';
import { newRun, step, scoreRun, DT, TIME, makeWorld } from './sim.js?v=458df77b';
import { Bot, Planner, field, fits, usedCells, settle, choosePlace } from './bots.js?v=458df77b';
import { lineAt, lineTime } from './eye.js?v=458df77b';

export const INTRO = 9;                                          // seconds the map is shown before the first crate comes, if nobody presses anything
export const BOX = { w: 16, h: 9 };                              // the supply crate everybody picks from
/** what somebody presses during a run, as one small number (it also travels over the network) */
export const bits = (q) => { const x = Math.abs(q.x || 0) > .3 ? Math.sign(q.x) * Math.min(1, Math.abs(q.x) * 1.15) : 0; return (Math.round(x * 4) + 4) * 8 + (q.j ? 1 : 0) + ((q.y || 0) > .6 || q.d ? 2 : 0) + (q.s ? 4 : 0); };
export const unbits = (b) => ({ x: ((b >> 3) - 4) / 4, j: !!(b & 1), d: !!(b & 2), s: !!(b & 4) });
const pickOne = (l, r) => l[Math.floor(r() * l.length)];
export const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** moving the paw over the crate, and the item over the level. pos: already worked out on another device */
export function pickCursor(c, q, dt) { if (q.pos) { c.x = q.pos[0]; c.y = q.pos[1]; } else if (q.at) { c.x = q.at[0]; c.y = q.at[1]; } else { c.x += (q.x || 0) * 15 * dt; c.y += (q.y || 0) * 13 * dt; } c.x = Math.max(0, Math.min(BOX.w, c.x)); c.y = Math.max(0, Math.min(BOX.h + .5, c.y)); }
export function placeCursor(c, q, o, dt, id, L) {
  if (q.pos) { c.x = q.pos[0]; c.y = q.pos[1]; } else if (q.at) { const cs = cellsOf(id, c.r), mx = Math.max(...cs.map((v) => v[0])) / 2, my = Math.max(...cs.map((v) => v[1])) / 2; c.x = q.at[0] - .5 - mx; c.y = q.at[1] - .5 - my; }
  else { const fast = 1 + Math.min(1.6, (c.held || 0) * 1.6); if (q.x || q.y) { c.held = (c.held || 0) + dt; c.x += (q.x || 0) * 9 * fast * dt; c.y += (q.y || 0) * 9 * fast * dt; if (q.x && !o.x) c.x = Math.round(c.x) + Math.sign(q.x) * .51; if (q.y && !o.y) c.y = Math.round(c.y) + Math.sign(q.y) * .51; } else c.held = 0; }
  c.x = Math.max(-.4, Math.min(L.w - .6, c.x)); c.y = Math.max(0, Math.min(L.h - 1, c.y));
}
export class Game {
  /** players: [{name, c, bot, skill}]. talk: how many matches the voice has opened on this device already; without it, it stays away */
  constructor({ level, players, goal = 20, seed = (Math.random() * 1e9) | 0, rounds = 14, talk = -1 }) {
    this.talk = talk; this.say = -1;
    this.level = typeof level === 'string' ? levelById(level) : level; this.players = players.map((p, i) => ({ i, score: 0, ...p })); this.goal = goal; this.max = rounds; this.seed = seed; this.rnd = mulberry(seed);
    this.items = []; this.round = 0; this.ev = []; this.phase = ''; this.t = 0; this.R = null; this.bots = this.players.map((p, i) => (p.bot ? new Bot(i, p.skill, this.rnd) : null)); this.dry = this.ease = 0; this.way = []; this.log = []; this.prev = this.players.map(() => ({}));
    this.cur = this.players.map(() => ({ x: BOX.w / 2, y: BOX.h / 2, r: 0, on: true })); this.hand = this.players.map(() => null); this.offer = []; this.mind = this.players.map(() => null); this.nextRound();
  }
  /** go on with a match that was interrupted, from the start of its round. The map may have changed since: what does not fit any more is gone */
  resume(k) { this.items = []; for (const q of k.items) if (q && ITEMS[q.id] && fits(this.level, this.items, q.id, q.x, q.y, q.r) && (q.x2 === undefined || fits(this.level, this.items, q.id, q.x2, q.y2, q.r))) this.items.push(q); k.scores.forEach((v, i) => { if (this.players[i]) this.players[i].score = v; }); this.round = k.round - 1; this.ev.length = 0; this.nextRound(); }
  go(ph) { this.phase = ph; this.t = 0; this.ev.push({ k: 'phase', ph, round: this.round }); }
  /** players can leave or be taken over by a bot */
  drop(i) { const p = this.players[i]; if (!p || p.gone) return; p.bot = true; p.skill = 'normal'; p.name = p.name || 'Bot'; this.bots[i] = new Bot(i, 'normal', this.rnd); if (this.phase === 'run' && this.R && this.R.P[i].st === 0) this.bots[i].start(this.R); this.mind[i] = null; }

  /** somebody is back and takes over from the bot again */
  back(i) { const p = this.players[i]; if (!p || !p.bot) return; p.bot = false; this.bots[i] = null; this.mind[i] = null; }

  // ---------------------------------------------------------------- supply drop
  nextRound() {
    this.round++; const n = this.players.length, r = this.rnd, cnt = Math.min(n + (n < 3 ? 3 : 2), 10), out = []; const count = (k) => out.filter((o) => ITEMS[o].kind === k).length;
    if (this.dry && this.items.length > 2) { out.push('bomb'); if (this.dry > 1 && this.items.length > 7) out.push('bigbomb'); }          // nobody made it: something to clear the way with
    for (let k = out.length; k < cnt; k++) {
      const l = []; for (const id of ITEM_IDS) { const d = ITEMS[id]; let w = d.n; if (out.includes(id)) w *= .03; if (d.blast) w = this.items.length < (id === 'bomb' ? 4 : 9) ? 0 : w * (this.dry ? 3 : 1 + this.items.length / 11); if (d.kind === 'trap') w *= this.dry ? .5 : (this.round < 2 ? 1 : 1.5) * (1 + Math.min(3, this.ease) * 1.1); if (d.kind === 'build') w *= this.dry ? 1.5 : (this.round < 3 ? 1.1 : .7) / (1 + this.ease * .8); if (id === 'shiny' && this.items.some((q) => q.id === 'shiny')) w = 0; if (k === cnt - 1 && !count('trap') && d.kind !== 'trap') w = 0; if (k === cnt - 2 && !count('build') && d.kind !== 'build') w = 0; if (w > 0) l.push([id, w]); }
      let s = l.reduce((a, q) => a + q[1], 0) * r(), id = l[0][0]; for (const q of l) { s -= q[1]; if (s <= 0) { id = q[0]; break; } } out.push(id);
    }
    const cols = cnt <= 4 ? cnt : cnt <= 8 ? Math.ceil(cnt / 2) : 5, rows = Math.ceil(cnt / cols);
    this.offer = out.sort(() => r() - .5).map((id, k) => { const row = Math.floor(k / cols), inRow = row === rows - 1 ? cnt - cols * (rows - 1) : cols; return { id, x: BOX.w * (((k % cols) + .5) / inRow), y: BOX.h * ((row + .5) / rows), by: -1 }; });
    this.cur.forEach((c, i) => { c.x = BOX.w * ((i + 1) / (n + 1)); c.y = BOX.h + .4; c.r = 0; c.ok = false; c.two = null; }); this.hand = this.players.map(() => null); this.placed = this.players.map(() => false); this.mind = this.players.map((p, i) => (p.bot ? { at: .9 + r() * 2.4 + i * .15 } : null)); if (this.talk >= 0 && this.round === 1) { this.say = lineAt(this.talk); this.go('eye'); } else this.go(this.round === 1 ? 'intro' : 'pick');          // the voice only opens the match
  }
  /** the match begins: it is dark and somebody has a word to say. Jump skips it */
  tickEye(inp) { if (this.t > lineTime(this.say) || (this.t > .5 && this.players.some((p, i) => !p.bot && inp[i] && inp[i].j && !this.prev[i].j))) this.go('intro'); }
  /** the whole map, its name and what is special about it. It goes on when everybody has seen enough */
  tickIntro(inp) { this.read = this.read || {}; const l = this.players.filter((p) => !p.bot); l.forEach((p) => { const i = p.i, q = inp[i]; if (this.t > .5 && q && q.j && !this.prev[i].j) this.read[i] = true; }); if (this.t > INTRO || (l.length && l.every((p) => this.read[p.i]))) this.go('pick'); }
  take(i, k) { const o = this.offer[k]; if (!o || o.by >= 0 || this.hand[i]) return false; o.by = i; this.hand[i] = o.id; this.ev.push({ k: 'take', i, id: o.id }); return true; }
  near(i, d = 1.5) { const c = this.cur[i]; let b = -1, m = d * d; this.offer.forEach((o, k) => { if (o.by >= 0) return; const q = (o.x - c.x) ** 2 + (o.y - c.y) ** 2; if (q < m) { m = q; b = k; } }); return b; }
  tickPick(inp, dt) {
    this.players.forEach((p, i) => {
      if (this.hand[i]) return; const c = this.cur[i], q = inp[i] || {}, o = this.prev[i];
      if (p.bot) { const m = this.mind[i]; if (!m) { this.mind[i] = { at: this.t + .5 }; return; } if (m.k === undefined && this.t > m.at) { let free = this.offer.map((v, k) => (v.by < 0 ? k : -1)).filter((k) => k >= 0); if (!free.length) return; const boom = free.filter((k) => ITEMS[this.offer[k].id].blast), rest = free.filter((k) => !boom.includes(k)), wait = this.players.some((q, k) => !q.bot && !this.hand[k]); if (boom.length && !wait && this.dry) free = boom; else if (rest.length) free = rest; m.k = pickOne(free, this.rnd); } if (m.k !== undefined) { const v = this.offer[m.k]; if (v.by >= 0) { m.k = undefined; m.at = this.t + .25; return; } const dx = v.x - c.x, dy = v.y - c.y, d = Math.hypot(dx, dy); if (d < .35) this.take(i, m.k); else { const s = Math.min(d, 15 * dt); c.x += (dx / d) * s; c.y += (dy / d) * s; } } return; }
      pickCursor(c, q, dt);
      if (q.j && !o.j) { const k = this.near(i, 1.9); if (k >= 0) this.take(i, k); else this.ev.push({ k: 'no', i }); }
    });
    if (this.t > 20) this.players.forEach((p, i) => { if (!this.hand[i]) this.take(i, this.offer.findIndex((o) => o.by < 0)); });
    if (this.hand.every(Boolean)) { if ((this.wait = (this.wait || 0) + dt) > .7) { this.wait = 0; this.startPlace(); } }
  }

  // ---------------------------------------------------------------- building
  startPlace() {
    const L = this.level; this.used = usedCells(this.items); this.players.forEach((p, i) => { const c = this.cur[i]; c.x = Math.round(L.w * (.3 + (.4 * (i + .5)) / this.players.length)); c.y = Math.round(L.h * .38); c.r = ITEMS[this.hand[i]].first || 0; c.two = null; c.hx = c.hy = 0; this.mind[i] = p.bot ? { at: .6 + this.rnd() * 2 } : null; }); this.go('place');
  }
  fitsAt(i) { const c = this.cur[i], id = this.hand[i]; return !!id && fits(this.level, this.items, id, Math.round(c.x), Math.round(c.y), c.r, this.used); }
  put(i) {
    const c = this.cur[i], id = this.hand[i], L = this.level, x = Math.round(c.x), y = Math.round(c.y); if (!this.fitsAt(i)) { this.ev.push({ k: 'no', i }); return false; }
    if (ITEMS[id].two && !c.two) { c.two = [x, y]; this.used.set(x + ',' + y, id); this.ev.push({ k: 'half', i, x, y }); return true; }
    const it = { id, x, y, r: c.r & 3, by: i }; if (c.two) { it.x = c.two[0]; it.y = c.two[1]; it.x2 = x; it.y2 = y; }
    if (ITEMS[id].blast) { const n = this.items.length, kill = blastAt(this.items, id, x, y); this.items = settle(L, this.items.filter((q) => !kill.includes(q))); this.ev.push({ k: 'blast', i, x: x + .5, y: y + .5, r: ITEMS[id].blast, n: n - this.items.length }); }
    else { this.items.push(it); this.ev.push({ k: 'put', i, id, x, y, r: it.r }); }
    this.placed[i] = true; this.hand[i] = null; this.used = usedCells(this.items); this.players.forEach((_, k) => { if (this.cur[k].two && !this.placed[k]) this.used.set(this.cur[k].two.join(), 'hole'); }); return true;
  }
  tickPlace(inp, dt) {
    const L = this.level;
    this.players.forEach((p, i) => {
      if (this.placed[i]) return; const c = this.cur[i], q = inp[i] || {}, o = this.prev[i], id = this.hand[i];
      if (p.bot) return this.botPlace(i, dt);
      placeCursor(c, q, o, dt, id, L);
      if (q.s && !o.s) { const n = turnsOf(id); if (n > 1) { const f = ITEMS[id].first || 0; c.r = n === 2 ? (c.r === f ? f + 1 : f) : (c.r + 1) & 3; this.ev.push({ k: 'turn', i }); } else this.ev.push({ k: 'no', i }); }
      if (q.j && !o.j) this.put(i); c.ok = !this.placed[i] && this.fitsAt(i);
    });
    if (this.t > 40) this.players.forEach((p, i) => { if (!this.placed[i]) { const id = this.hand[i], l = choosePlace(L, this.items, id, this.rnd, this.way); this.cur[i].two = null; if (l.length) { const q = l[0]; Object.assign(this.cur[i], { x: q.x, y: q.y, r: q.r }); this.put(i); if (this.cur[i].two && !this.placed[i]) { const m = choosePlace(L, this.items, id, this.rnd, this.way)[0]; if (m) { Object.assign(this.cur[i], m); this.put(i); } } } if (!this.placed[i]) { this.placed[i] = true; this.hand[i] = null; } } });
    if (this.placed.every(Boolean)) { if ((this.wait = (this.wait || 0) + dt) > .6) { this.wait = 0; this.startRun(); } }
  }
  botPlace(i, dt) {
    const c = this.cur[i], id = this.hand[i], L = this.level, r = this.rnd; let m = this.mind[i]; if (!m) m = this.mind[i] = { at: this.t + .4 }; if (this.t < m.at) return;
    if (!m.list) { m.list = ITEMS[id].blast ? this.bombSpots(id) : choosePlace(L, this.items, id, r, this.way).slice(0, 7); m.k = 0; m.best = null; }
    // try the spots: a good one makes the way harder but still possible
    if (!m.go) {
      const bomb = ITEMS[id].blast; if (m.k < m.list.length && (bomb || ITEMS[id].kind !== 'extra')) {
        const q = m.list[m.k]; if (!m.pl) { const W = makeWorld(L, bomb ? settle(L, this.items.filter((e) => !blastAt(this.items, id, q.x, q.y).includes(e))) : [...this.items, { ...q, x2: q.x, y2: q.y }], this.seed), R0 = newRun(L, [], ['glama'], 1); m.pl = new Planner(W, R0.P[0], 0, { greed: 2, max: 7000, rnd: r }); }
        if (m.pl.work(2.5)) { const v = bomb ? (m.pl.found ? 60 - m.pl.best.t : -m.pl.best.h) : m.pl.found ? m.pl.best.t + r() * 1.2 : this.dry ? -9 : -2; if (!m.best || v > m.best.v) m.best = { v, q }; m.pl = null; m.k++; } return;
      }
      m.go = m.best ? m.best.q : m.list[0]; if (!m.go) { this.placed[i] = true; this.hand[i] = null; return; }
    }
    const q = m.go, dx = q.x - c.x, dy = q.y - c.y, d = Math.hypot(dx, dy); c.ok = this.fitsAt(i);
    if (d > .06) { const s = Math.min(d, (8 + d * 2.2) * dt); c.x += (dx / d) * s; c.y += (dy / d) * s; return; } if (c.r !== q.r) { c.r = q.r; this.ev.push({ k: 'turn', i }); m.at = this.t + .15; return; }
    if (!this.put(i)) { m.list = null; m.go = null; m.best = null; m.at = this.t + .2; m.n = (m.n || 0) + 1; if (m.n > 8) { this.placed[i] = true; this.hand[i] = null; } } else if (!this.placed[i]) { m.list = null; m.go = null; m.best = null; m.at = this.t + .4; }
  }
  /** a few traps to blow up. The bot tries which one helps the most */
  bombSpots(id) { const t = this.items.filter((q) => ITEMS[q.id].kind === 'trap'), l = [...(t.length ? t : this.items)].sort(() => this.rnd() - .5).slice(0, 7); return l.length ? l.map((q) => ({ id, x: q.x, y: q.y, r: 0 })) : [{ id, x: Math.floor(this.level.w / 2), y: 5, r: 0 }]; }

  // ---------------------------------------------------------------- running
  startRun() {
    this.items = settle(this.level, this.items); this.runSeed = (this.rnd() * 1e9) | 0; this.R = newRun(this.level, this.items, this.players.map((p) => p.c), this.runSeed); this.bots.forEach((b) => b && b.start(this.R)); this.track = []; this.go('ready');
  }
  tickReady(dt) { this.bots.forEach((b) => b && b.think(4)); if (this.t > 1.9) this.go('run'); }
  tickRun(inp) {
    const R = this.R; R.n = (R.n || 0) + 1; const q = this.players.map((p, i) => (p.bot ? this.bots[i].input(R) : (inp[i] || {}).b !== undefined ? unbits(inp[i].b) : unbits(bits(inp[i] || {}))));
    step(R, q); for (const e of R.ev) this.ev.push(e); R.ev.length = 0; this.cheer(R, q); if (Math.floor(R.t * 6) !== this.lt) { this.lt = Math.floor(R.t * 6); for (const p of R.P) if (p.st === 0) this.track.push([p.x, p.y, p.i]); }
    if (R.over) { this.wait = (this.wait || 0) + DT; if (this.wait > 1.3) { this.wait = 0; this.endRun(); } }
  }
  /** whoever is out or already at the flag can still make some noise */
  cheer(R, q) { this.noise = this.noise || []; this.players.forEach((p, i) => { const s = R.P[i].st, n = this.noise[i] || (this.noise[i] = { j: true, s: true, t: 0 }), a = q[i] || {}; if (s && !p.bot && R.t > n.t && ((a.j && !n.j) || (a.s && !n.s))) { n.t = R.t + .35; this.ev.push({ k: 'cheer', i, w: a.s && !n.s ? 1 : 0, at: s === 1 }); } n.j = !!a.j; n.s = !!a.s; if (!s) { n.j = n.s = true; n.t = R.t + .5; } }); }
  endRun() {
    const R = this.R, who = this.players.map((p) => p.c), tot = this.players.map((p) => p.score), s = scoreRun(R, who, tot); this.result = { ...s, before: tot, made: [...R.order], kos: R.kos.map((k) => ({ i: k.i, trap: k.trap, shooter: k.shooter, why: k.why })) };
    for (const q of s.list) this.players[q.i].score += q.n; const won = R.W.shiny.filter((k) => k.done).map((k) => k.n); this.items = this.items.filter((_, n) => !won.includes(n)); this.dry = R.order.length ? 0 : this.dry + 1; this.ease = s.verdict === 'easy' ? this.ease + 1 : 0;
    const w = this.track.filter((q) => R.order.includes(q[2])); this.way = (w.length ? w : this.track).map((q) => [q[0], q[1]]); this.log.push({ round: this.round, made: R.order.length, verdict: s.verdict });
    const best = Math.max(...this.players.map((p) => p.score)); this.last = best >= this.goal || this.round >= this.max; this.go('score');
  }
  scoreTime() { return 2.6 + Math.min(this.result.list.length, 10) * .5 + (this.result.verdict === 'ok' ? 1.2 : .6); }

  /** one tick of 1/60 s */
  tick(inp) {
    this.t += DT; const ph = this.phase;
    if (ph === 'eye') this.tickEye(inp); else if (ph === 'intro') this.tickIntro(inp); else if (ph === 'pick') this.tickPick(inp, DT); else if (ph === 'place') this.tickPlace(inp, DT); else if (ph === 'ready') this.tickReady(DT); else if (ph === 'run') this.tickRun(inp);
    else if (ph === 'score') { const skip = this.players.some((p, i) => !p.bot && inp[i] && inp[i].j && !this.prev[i].j); if (this.t > this.scoreTime() + 1.2 || (skip && this.t > this.scoreTime() * .6)) { if (this.last) { this.rank = [...this.players].sort((a, b) => b.score - a.score || a.i - b.i).map((p) => p.i); this.go('end'); } else this.nextRound(); } }
    this.players.forEach((p, i) => { this.prev[i] = { ...(inp[i] || {}) }; });
  }
}
