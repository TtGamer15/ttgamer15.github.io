// The match that plays itself behind the title.
import { LEVELS } from './levels.js?v=6058e4e3';
import { ITEM_IDS, ITEMS } from './items.js?v=6058e4e3';
import { newRun, step, makeWorld, DT } from './sim.js?v=6058e4e3';
import { Bot, Planner, choosePlace, settle } from './bots.js?v=6058e4e3';
import { CREATURES } from './art.js?v=6058e4e3';
import { loadStage, stageReady } from './stage.js?v=6058e4e3';
export class Demo {
  constructor(n = 5, first = LEVELS[0]) { this.n = n; this.level = first; this.k = LEVELS.indexOf(first) + 1; this.turns = 0; this.players = []; this.ev = []; this.cur = []; this.hand = []; this.placed = []; this.offer = []; this.goal = 20; this.round = 1; this.next(); }
  next() {
    const up = LEVELS[this.k % LEVELS.length]; if (this.turns++ > 1) { if (stageReady(up.id)) { this.level = up; this.k++; this.turns = 1; } else loadStage(up.id); }           // the next place, as soon as its pictures are here
    const L = this.level, who = CREATURES.filter((c) => c !== 'arachey').sort(() => Math.random() - .5).slice(0, this.n); this.items = [];
    this.players = who.map((c, i) => ({ i, c, bot: true, name: '', score: 0 })); const pool = ITEM_IDS.filter((q) => ITEMS[q].kind !== 'extra' && q !== 'hole'); this.todo = 9; this.pool = pool; this.phase = 'ready'; this.t = 0; this.set();
  }
  /** another place, right now */
  goTo(L) { this.level = L; this.k = LEVELS.indexOf(L) + 1; this.turns = 0; this.w = 0; this.ev.length = 0; this.next(); }
  set() { this.R = newRun(this.level, this.items, this.players.map((p) => p.c), (Math.random() * 1e6) | 0); this.bots = this.players.map((p, i) => new Bot(i, 'normal')); }
  tick() {
    this.t += DT;
    if (this.phase === 'ready') {
      if (this.todo > 0) { const id = this.pool[Math.floor(Math.random() * this.pool.length)], q = choosePlace(this.level, this.items, id)[0]; this.todo--; if (q) { const W = makeWorld(this.level, [...this.items, q], 1), P = new Planner(W, newRun(this.level, [], ['glama'], 1).P[0], 0, { greed: 2.2, max: 5000 }); if (P.work(9) && P.found) { this.items.push({ ...q, by: 0 }); this.ev.push({ k: 'put', id: q.id, x: q.x, y: q.y, r: q.r }); } } if (!this.todo) { this.items = settle(this.level, this.items); this.set(); this.bots.forEach((b) => b.start(this.R)); } return; }
      this.bots.forEach((b) => b.think(3)); if (this.t > 2) { this.phase = 'run'; this.t = 0; } return;
    }
    const R = this.R; step(R, this.bots.map((b) => b.input(R))); for (const e of R.ev) this.ev.push(e); R.ev.length = 0; if (R.over || R.t > 24) { this.w = (this.w || 0) + DT; if (this.w > 1.6) { this.w = 0; this.next(); } }
  }
}
