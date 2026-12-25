// Keyboard, controllers, touch and mouse. Every player on this device has a source: k (whole keyboard), k1, k2, pad0..3, touch.
const K1 = { l: ['KeyA'], r: ['KeyD'], u: ['KeyW'], d: ['KeyS'], j: ['Space'], s: ['KeyF', 'KeyE', 'KeyR', 'ShiftLeft'] };
const K2 = { l: ['ArrowLeft'], r: ['ArrowRight'], u: ['ArrowUp'], d: ['ArrowDown'], j: ['Enter', 'ControlRight', 'Numpad0', 'NumpadEnter'], s: ['Slash', 'Period', 'ShiftRight', 'KeyL', 'NumpadDecimal'] };
const both = (k) => [...K1[k], ...K2[k]];
const MAP = { k1: K1, k2: K2, k: { l: both('l'), r: both('r'), u: both('u'), d: both('d'), j: both('j'), s: both('s') } };
const USED = new Set([...Object.values(K1).flat(), ...Object.values(K2).flat()]);
export const SRC = { k: 'Keyboard', k1: 'WASD and Space', k2: 'Arrow keys and Enter', touch: 'Touch', pad0: 'Controller 1', pad1: 'Controller 2', pad2: 'Controller 3', pad3: 'Controller 4' };

/** somebody who holds the phone upright but wants the match sideways: it is drawn turned by 90 degrees, so fingers have to be turned back */
export const turn = { on: false };
export const local = (e, el) => { const r = el.getBoundingClientRect(); return turn.on ? [e.clientY - r.top, r.right - e.clientX, r.height, r.width] : [e.clientX - r.left, e.clientY - r.top, r.width, r.height]; };
/** controllers can be switched off for a page inside another page */
let padsOff = false; const pads = () => { if (padsOff || !navigator.getGamepads) return []; try { return [...navigator.getGamepads()].filter(Boolean).slice(0, 4); } catch (e) { padsOff = true; return []; } };
export const padsWork = () => { pads(); if (padsOff || !navigator.getGamepads) return false; try { const p = document.permissionsPolicy || document.featurePolicy; return !(p && p.allowsFeature) || !p.features().includes('gamepad') || p.allowsFeature('gamepad'); } catch (e) { return true; } };

export class Input {
  constructor(isPlaying) {
    this.down = new Set(); this.latch = new Set(); this.pads = [null, null, null, null]; this.old = [{}, {}, {}, {}]; this.touch = { x: 0, j: false, s: false, d: false }; this.tl = {}; this.at = null; this.tapJ = false; this.tapS = false; this.onKey = null;
    addEventListener('keydown', (e) => { if (e.target.closest && e.target.closest('input,textarea,select')) return; if (isPlaying() && (USED.has(e.code) || e.code === 'Tab')) e.preventDefault(); if (e.repeat) return; this.down.add(e.code); this.latch.add(e.code); if (this.onKey) this.onKey(e); });
    addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); this.touch.x = 0; this.touch.j = this.touch.s = this.touch.d = false; });
  }
  has(l) { return l.some((k) => this.down.has(k) || this.latch.has(k)); }
  /** run: jumping with "up" counts, otherwise up moves the cursor */
  read(src, run) {
    if (MAP[src]) { const m = MAP[src], x = (this.has(m.r) ? 1 : 0) - (this.has(m.l) ? 1 : 0), u = this.has(m.u), d = this.has(m.d), q = { x, y: (d ? 1 : 0) - (u ? 1 : 0), j: this.has(m.j) || (run && u), s: this.has(m.s) }; if ((q.x || q.y) && src !== 'k2') this.at = null; return this.point(q, src); }
    if (src === 'touch') { const t = this.touch, q = { x: t.x, y: t.d ? 1 : 0, j: t.j || !!this.tl.j, s: t.s || !!this.tl.s }; return this.point(q, src); }
    const p = this.pads[+src.slice(3)]; return p ? { x: p.x, y: p.y, j: p.a, s: p.b } : {};
  }
  point(q, src) { if (src === 'k2') return q; if (this.at) q.at = this.at; if (this.tapJ) q.j = true; if (this.tapS) q.s = true; return q; }
  /** after every game tick */
  clear() { this.latch.clear(); this.tl = {}; this.tapJ = this.tapS = false; }
  poll() {
    const l = pads(); this.edge = [];
    for (let i = 0; i < 4; i++) { const g = l[i]; this.old[i] = this.pads[i] || {}; if (!g || !g.connected) { this.pads[i] = null; continue; } const b = (n) => !!(g.buttons[n] && (g.buttons[n].pressed || g.buttons[n].value > .5)), dz = (v) => (Math.abs(v || 0) < .28 ? 0 : v); let x = dz(g.axes[0]), y = dz(g.axes[1]); if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1; this.pads[i] = { x, y, a: b(0), b: b(2) || b(1) || b(5) || b(7), east: b(1), start: b(9), map: b(3) || b(8) }; const p = this.pads[i], o = this.old[i]; this.edge[i] = { a: p.a && !o.a, east: p.east && !o.east, start: p.start && !o.start, map: p.map && !o.map, l: x < -.5 && !((o.x || 0) < -.5), r: x > .5 && !((o.x || 0) > .5), u: y < -.5 && !((o.y || 0) < -.5), d: y > .5 && !((o.y || 0) > .5) }; }
  }
}

/** thumbs on glass: a left/right pad and one button */
export function touchPad(root, inp) {
  const mv = root.querySelector('.mv'), L = root.querySelector('.tl'), Rr = root.querySelector('.tr'), ids = new Map();
  const move = (e) => { const r = local(e, mv), x = r[0] / r[2], y = r[1] / r[3]; inp.touch.x = x < .5 ? -1 : 1; inp.touch.d = y > 1.12; L.classList.toggle('on', x < .5); Rr.classList.toggle('on', x >= .5); };
  mv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { mv.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } ids.set(e.pointerId, 1); move(e); }); mv.addEventListener('pointermove', (e) => { if (ids.has(e.pointerId)) move(e); });
  const end = (e) => { ids.delete(e.pointerId); if (!ids.size) { inp.touch.x = 0; inp.touch.d = false; L.classList.remove('on'); Rr.classList.remove('on'); } }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) mv.addEventListener(n, end);
  for (const [sel, k] of [['.tj', 'j']]) { const b = root.querySelector(sel); b.addEventListener('pointerdown', (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } inp.touch[k] = true; inp.tl[k] = true; b.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { inp.touch[k] = false; b.classList.remove('on'); }); }
  root.addEventListener('contextmenu', (e) => e.preventDefault());
}
