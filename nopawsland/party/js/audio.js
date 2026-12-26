// All sound: one file with the effects, a few loops of music. Nothing plays before the first tap or key.
import { SFX, LOOP } from './sounds.js?v=6058e4e3';
import { WAKE, LINES } from './voice.js?v=6058e4e3';
import { BEFORE } from './eye.js?v=6058e4e3';
const AT = .2;                                                    // the loops have a bit of extra music on both ends
export class Sound {
  constructor(store) { this.store = store; this.on = store.get('sound', true); this.vs = store.get('vs', .8); this.vm = store.get('vm', .55); this.buf = {}; this.last = {}; this.want = 'menu'; this.cur = null; this.n = 0; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.hidden) this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = (this.ctx = new A()); this.out = c.createDynamicsCompressor(); this.out.threshold.value = -10; this.out.ratio.value = 5; this.out.attack.value = .003; this.out.release.value = .16; this.master = c.createGain(); this.master.gain.value = this.on ? 1 : 0; this.out.connect(this.master).connect(c.destination); this.gs = c.createGain(); this.gs.gain.value = this.vs; this.gs.connect(this.out); this.gm = c.createGain(); this.gm.gain.value = this.vm; this.gm.connect(this.out);
    try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(); } catch (e) { /* only needed on old phones */ } if (c.state === 'suspended') c.resume();
    this.load('sfx').then((b) => { if (!b) return; const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < .3 && i < b.sampleRate * .5) i++; this.shift = Math.max(-.05, Math.min(.12, i / b.sampleRate - .1)); this.sfx = b; }); this.music(this.want, true); for (const m of ['build', 'run', 'win', 'voice']) this.load(m);
  }
  /** the voice says a line. at: seconds since it got dark. The music steps back while it talks */
  talk(i, at = 0) {
    this.hush(true); const no = (this.tn = (this.tn || 0) + 1), t0 = performance.now(); this.duck(.16); if (!this.ctx || !this.on) return;
    this.load('voice').then((b) => {
      if (!b || no !== this.tn || !this.on || this.hidden) return; const c = this.ctx, d = b.getChannelData(0), g = c.createGain(), late = at + (performance.now() - t0) / 1000; let k = 0; while (k < d.length && Math.abs(d[k]) < .3 && k < b.sampleRate * .5) k++; const off = Math.max(-.05, Math.min(.12, k / b.sampleRate - .1)); g.connect(this.gs); this.voice = { g, l: [] };
      for (const [when, [from, len], v] of [[.3, WAKE, .8], [BEFORE, [LINES[i].at, LINES[i].len], 1.15]]) { const skip = Math.max(0, late - when); if (skip > len - .1) continue; const s = c.createBufferSource(), q = c.createGain(); s.buffer = b; q.gain.value = v; s.connect(q).connect(g); s.start(c.currentTime + Math.max(0, when - late), from + off + skip, len - skip + .05); this.voice.l.push(s); }
    });
  }
  /** he stops, and the music comes back */
  hush(keep) { this.tn = (this.tn || 0) + 1; if (!keep) this.duck(1); const v = this.voice; if (!v) return; this.voice = null; const t = this.ctx.currentTime; v.g.gain.setTargetAtTime(0, t, .05); for (const s of v.l) try { s.stop(t + .3); } catch (e) { /* already over */ } }
  duck(k) { this.dk = k; if (this.gm) this.gm.gain.setTargetAtTime(this.vm * k, this.ctx.currentTime, k < 1 ? .12 : .35); }
  load(n) { return this.buf[n] || (this.buf[n] = fetch(`snd/${n}.mp3?v=34330e2f`).then((r) => r.arrayBuffer()).then((a) => new Promise((ok, no) => { const p = this.ctx.decodeAudioData(a, ok, no); if (p && p.catch) p.catch(() => {}); })).catch(() => null)); }
  play(n, { vol = 1, rate = 1, pan = 0, wait = 0 } = {}) {
    if (!this.sfx || !this.on || !SFX[n] || this.hidden) return; const c = this.ctx, t = c.currentTime; if (t - (this.last[n] || -1) < .045 || this.n > 28) return; this.last[n] = t; const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.sfx; s.playbackRate.value = rate; g.gain.value = vol; let e = s.connect(g); if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; e = e.connect(p); } e.connect(this.gs); this.n++; s.onended = () => { this.n--; }; s.start(t + wait, SFX[n][0] + (this.shift || 0), SFX[n][1] + .02);
  }
  ui(n) { this.play(n, { rate: n === 'hover' || n === 'tap' ? .95 + Math.random() * .1 : 1 }); }
  /** change the music, with a short crossfade */
  music(n, force) {
    if (!force && this.want === n) return; this.want = n; if (!this.ctx) return; const c = this.ctx; if (this.cur && this.cur.n === n) return; if (this.cur) { const o = this.cur; o.g.gain.cancelScheduledValues(c.currentTime); o.g.gain.setValueAtTime(o.g.gain.value, c.currentTime); o.g.gain.linearRampToValueAtTime(0, c.currentTime + .5); try { o.s.stop(c.currentTime + .55); } catch (e) { /* already over */ } this.cur = null; }
    this.load(n).then((b) => { if (!b || this.want !== n || (this.cur && this.cur.n === n)) return; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; if (LOOP[n]) { s.loop = true; s.loopStart = AT; s.loopEnd = AT + LOOP[n]; } g.gain.setValueAtTime(.0001, c.currentTime); g.gain.linearRampToValueAtTime(1, c.currentTime + (n === 'win' ? .02 : .35)); s.connect(g).connect(this.gm); s.start(c.currentTime + .02, LOOP[n] ? AT + .05 : 0); this.cur = { n, s, g }; });
  }
  vol(k, v) { this['v' + k] = v; this.store.set('v' + k, v); const g = k === 's' ? this.gs : this.gm; if (g) g.gain.setTargetAtTime(k === 'm' ? v * (this.dk || 1) : v, this.ctx.currentTime, .03); if (v > 0 && !this.on) this.toggle(true); }
  toggle(on) { this.on = on; this.store.set('sound', on); if (this.master) this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, .03); document.documentElement.classList.toggle('quietly', !on); }
  hide(h) { this.hidden = h; if (!this.ctx) return; if (h) this.ctx.suspend(); else this.ctx.resume(); }
}
const r = (a = .07) => 1 - a + Math.random() * a * 2;
/** which sound belongs to something that happened in the match */
export function soundFor(e, G, mine) {
  const me = e.i === undefined || !mine.length || mine.includes(e.i), v = me ? 1 : .4;
  switch (e.k) {
    case 'jump': return ['jump', { vol: v, rate: r(.09) }]; case 'wjump': return ['wjump', { vol: v, rate: r() }]; case 'climb': return ['wjump', { vol: v * .55, rate: 1.3 * r(.09) }]; case 'fuse': return ['flame', { rate: 2.1, vol: .5 }]; case 'land': return e.v > 6 ? ['land', { vol: v * .8 * Math.min(1, e.v / 14), rate: r() }] : null;
    case 'boing': return ['boing', { rate: r(.1) }];
    case 'hit': return ['bonk', { rate: r(.12) }]; case 'shiny': return ['coin', {}]; case 'hole': return ['hole', {}]; case 'creak': return ['creak', { rate: r(.15) }]; case 'plank': return ['plank', { rate: r(.12), vol: .6 }]; case 'sink': return ['splash', { vol: .5, rate: 1.3 }]; case 'crack': return ['snap', {}]; case 'slam': return ['slam', {}];
    case 'dive': return ['honk', { rate: .62, vol: .55 }]; case 'rise': return ['splash', { vol: .5, rate: .8 }]; case 'strike': return ['bell', { rate: .5, vol: .8 }]; case 'tile': return ['plank', { rate: r(.15), vol: .6 }]; case 'engine': return ['boom', { rate: .7 }];
    case 'bolt': return ['zap', {}]; case 'cheer': return e.w ? ['bonk', { rate: .8 + ((e.i * 3) % 7) * .12 }] : ['honk', { rate: .8 + ((e.i * 5) % 8) * .13, vol: .7 }]; case 'jam': return ['jam', { rate: r() }]; case 'crash': return ['crash', { rate: r(.1) }]; case 'thump': return ['thump', { rate: r() }]; case 'seat': return ['seat', { rate: r(.05) }]; case 'load': return ['load', {}]; case 'cannon': return ['cannon', { rate: r(.05) }];
    case 'toy': return { log: ['lever', {}], horn: ['honk', { rate: r(.04) }], zap: ['charge', {}], tank: ['tank', { wait: .25 }], brake: ['lever', {}], bell: ['bell', { rate: .55 }], engine: ['charge', { rate: .8 }] }[e.toy] || null; case 'rustle': return ['rustle', {}]; case 'chomp': return ['chomp', { rate: r() }]; case 'corksoff': return ['chomp', { rate: 1.7, vol: .6 }]; case 'click': return ['click', {}]; case 'boom': return ['boom', { rate: r(.1) }]; case 'blast': return ['boom', { rate: e.r > 1 ? .7 : .88 }];
    case 'ko': return [e.why === 'water' || e.why === 'pirhino' ? 'splash' : e.why === 'gaveup' ? 'flap' : 'ko', { rate: r(.1) }]; case 'flag': return ['flag', { vol: e.n === 1 ? 1 : .8 }]; case 'white': return ['flap', {}];
    case 'take': return ['take', { rate: r() }]; case 'put': case 'half': return ['put', { rate: r() }]; case 'turn': return ['turn', { vol: me ? 1 : .4 }]; case 'no': return me ? ['no', {}] : null; case 'shell': return ['shell', { vol: .8 }]; case 'gust': return ['wind', {}]; case 'hum': return ['hum', {}];
    case 'phase': return { pick: ['drop', {}], place: ['tap', {}], ready: ['roll', {}], run: ['whistle', {}], score: ['horn', { vol: .8 }] }[e.ph] || null; default: return null;
  }
}
