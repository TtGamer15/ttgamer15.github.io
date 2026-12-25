// Drawing helpers for everything that is not a creature: items, guns, scenery. 1 unit = one grid cell, y grows downwards.
export const INK = '#1c0b4a', LW = .052, TAU = Math.PI * 2;
let c;                                                   // the canvas being drawn on
export const use = (ctx) => { c = ctx; c.lineJoin = 'round'; c.lineCap = 'round'; return c; };

// ---------- drawing helpers ----------
export const curve = (p, closed = true, k = 1) => {      // a smooth line through the points
  const n = p.length, at = (i) => (closed ? p[(i + n * 2) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  c.moveTo(p[0][0], p[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2);
    c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6 * k, b[1] + (d[1] - a[1]) / 6 * k, d[0] - (e[0] - b[0]) / 6 * k, d[1] - (e[1] - b[1]) / 6 * k, d[0], d[1]);
  }
  if (closed) c.closePath();
};
export const poly = (p) => { c.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]); c.closePath(); };
export const oval = (x, y, rx, ry = rx, r = 0) => { c.moveTo(x + rx * Math.cos(r), y + rx * Math.sin(r)); c.ellipse(x, y, rx, ry, r, 0, TAU); };
export const box = (x, y, w, h, r = .08) => c.roundRect(x, y, w, h, r);
export const part = (path, fill, inner, lw = LW) => {    // filled shape with an outline; inner is drawn inside the shape only
  c.beginPath(); path(); c.fillStyle = fill; c.fill();
  if (inner) { c.save(); c.clip(); inner(); c.restore(); c.beginPath(); path(); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
};
export const flat = (path, fill) => { c.beginPath(); path(); c.fillStyle = fill; c.fill(); };
export const line = (pts, w = LW, col = INK, smooth = true) => { c.beginPath(); if (smooth) curve(pts, false); else { c.moveTo(...pts[0]); for (const q of pts.slice(1)) c.lineTo(...q); } c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
export const limb = (pts, w, fill, lw = LW) => { line(pts, w + lw * 2, INK); line(pts, w, fill); };
export const taper = (pts, w0, w1, fill, inner, lw = Math.min(LW, w0 * .42)) => {     // horn, tail, leaf: gets thinner along the way
  const q = [], n = 12, m = pts.length - 1;
  for (let i = 0; i <= n; i++) { const t = i / n * m, k = Math.min(m - 1, Math.floor(t)), u = t - k, a = pts[Math.max(0, k - 1)], b = pts[k], d = pts[k + 1], e = pts[Math.min(m, k + 2)], f = (j) => .5 * (2 * b[j] + (d[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * u * u + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * u * u * u); q.push([f(0), f(1)]); }
  const L = [], R = [];
  q.forEach((s, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = (w0 + (w1 - w0) * i / n) / 2; L.push([s[0] - dy / l * w, s[1] + dx / l * w]); R.unshift([s[0] + dy / l * w, s[1] - dx / l * w]); });
  part(() => curve([...L, ...R], true, .9), fill, inner, lw);
};
export const leaf = (x, y, a, l, w, fill, vein) => {     // pointed leaf from (x, y) in direction a
  c.save(); c.translate(x, y); c.rotate(a);
  part(() => { c.moveTo(0, 0); c.quadraticCurveTo(l * .45, -w, l, 0); c.quadraticCurveTo(l * .45, w, 0, 0); c.closePath(); }, fill, null, Math.min(LW, w * .34));
  if (vein) line([[l * .12, 0], [l * .72, 0]], LW * .5, vein); c.restore();
};

/** colours: mix two hex colours, darken, lighten */
const h2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => { const p = h2(a), q = h2(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const dark = (a, t = .22) => mix(a, '#2a1170', t);
export const lite = (a, t = .3) => mix(a, '#ffffff', t);
/** a filled shape with a softer shadow side (light comes from the upper left) and a small highlight */
export const solidPart = (path, fill, { dx = .07, dy = .09, sh = dark(fill), hi = null, inner = null, lw = LW } = {}) => {
  c.beginPath(); path(); c.fillStyle = sh; c.fill(); c.save(); c.clip(); c.save(); c.translate(-dx, -dy); c.beginPath(); path(); c.fillStyle = fill; c.fill(); c.restore(); if (hi) { c.save(); c.translate(dx * 1.2, dy * 1.2); c.beginPath(); c.rect(-99, -99, 198, 198); path(); c.fillStyle = hi; c.fill('evenodd'); c.restore(); } if (inner) inner(); c.restore();
  if (lw) { c.beginPath(); path(); c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
};
/** repeatable random numbers */
export const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const wob = (t, f, a) => Math.sin(t * TAU * f) * a;
