// What can really be seen of this page. An app can show a page larger than the screen, then its edges are cut off:
// everything moves into the part that is left. The styles know that part as --vw and --vh, and what is missing as --ct --cr --cb --cl.
export const seen = { w: innerWidth, h: innerHeight, t: 0, r: 0, b: 0, l: 0 };
const root = document.documentElement, todo = [], glass = matchMedia('(pointer: coarse)').matches;
export const onSeen = (f) => { todo.push(f); };
function tell() {
  seen.w = innerWidth - seen.l - seen.r; seen.h = innerHeight - seen.t - seen.b; const s = root.style;
  for (const [k, v] of [['--ct', seen.t], ['--cr', seen.r], ['--cb', seen.b], ['--cl', seen.l]]) s.setProperty(k, v + 'px');
  if (seen.t || seen.r || seen.b || seen.l) { s.setProperty('--vw', seen.w + 'px'); s.setProperty('--vh', seen.h + 'px'); } else { s.removeProperty('--vw'); s.removeProperty('--vh'); }
  if (glass) s.setProperty('--b', (seen.b ? 6 : seen.h > seen.w ? 18 : 6) + 'px');                    // a bit of room for the bar at the lower edge of a phone
  root.classList.toggle('phone', seen.w <= 620 || (seen.h <= 520 && seen.w > seen.h)); for (const n of [1020, 760, 700, 560, 440]) root.classList.toggle('w' + n, seen.w <= n);
  root.classList.toggle('low', seen.h <= 520 && seen.w > seen.h); root.classList.toggle('flat', seen.w > 760 && seen.h <= 1000); root.classList.toggle('short', seen.w > 760 && seen.h <= 800 && seen.h > 520);
  for (const f of todo) f();
}
export function look() {
  tell(); addEventListener('resize', tell); const z = window.visualViewport, big = () => root.classList.toggle('enlarged', z.scale > 1.02); if (z) { z.addEventListener('resize', big); big(); }      // an enlarged page can always be made small again
  if (!glass || !window.IntersectionObserver || window.parent === window) return;
  const e = document.createElement('div'); e.setAttribute('aria-hidden', 'true'); e.style.cssText = 'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:-1'; document.body.append(e); let io = null, last = '', n = 0;
  const see = (l) => {
    const q = l[l.length - 1], a = q.boundingClientRect, b = q.intersectionRect; if (!q.isIntersecting || b.width < 240 || b.height < 240) return;
    const c = [b.top - a.top, a.right - b.right, a.bottom - b.bottom, b.left - a.left].map((v) => (v > 3 ? Math.round(v) : 0)), k = c.join(); if (k !== last) { last = k; n = 0; return; }      // it has to stay like this for a moment
    if (++n === 1 && k !== [seen.t, seen.r, seen.b, seen.l].join()) { [seen.t, seen.r, seen.b, seen.l] = c; tell(); }
  };
  const go = () => { if (io) io.disconnect(); io = new IntersectionObserver(see); io.observe(e); }; go(); setInterval(go, 400);
}
