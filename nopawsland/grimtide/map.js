// The map: a canvas you can drag and zoom, with the pins on top of it. It starts on Grimtide; zoom out for the islands and the mainland.
// Grimtide itself is described in data.js and geo.js, the rest of the world in world.js. Pictures of the ground are in img/world.
window.MAP = (() => {
  const D = window.GRIMTIDE, G = window.GRIMTIDE_GEO, W = window.WORLD, O = W.geo, GX = O.gx, GY = O.gy;
  const $ = (id) => document.getElementById(id), box = $('mapbox'), cv = $('map'), c = cv.getContext('2d'), over = $('over'), legend = $('legend');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const root = getComputedStyle(document.documentElement), COL = {}; for (const k of ['sea', 'night', 'paper', 'pink', 'mountains', 'jungle', 'swamp', 'grassland', 'desert', 'beaches', 'robots']) COL[k] = root.getPropertyValue('--' + k).trim();
  const DISPLAY = root.getPropertyValue('--display').trim(), BODY = root.getPropertyValue('--body').trim();
  const FULL = [28 + GX, 18 + GY, 352, 314];                              // what the page shows first: Grimtide, like always
  const GRID = { x0: 30 + GX, y0: 20 + GY, cell: 40, cols: 'ABCDEFGHI', rows: 8 };

  // ---------- shapes ----------
  const at = new DOMMatrix([1, 0, 0, 1, GX, GY]), shift = (d) => { const p = new Path2D(); p.addPath(new Path2D(d), at); return p; };
  const REG = Object.fromEntries(['mountains', 'grassland', 'jungle', 'swamp', 'desert'].map((k) => [k, shift(G.regions[k])])); REG.beaches = shift(G.beach);
  const coast = shift(G.coast), island = shift(G.island), river = shift(G.river), LAND = new Path2D(), ZONE = {};
  const poly = (l, p = new Path2D()) => { for (const q of l) { for (let i = 0; i < q.length; i += 2) p[i ? 'lineTo' : 'moveTo'](q[i], q[i + 1]); p.closePath(); } return p; };
  const bound = (l) => { let a = 1e9, b = 1e9, e = -1e9, f = -1e9; for (const q of l) for (let i = 0; i < q.length; i += 2) { a = Math.min(a, q[i]); e = Math.max(e, q[i]); b = Math.min(b, q[i + 1]); f = Math.max(f, q[i + 1]); } a = Math.max(0, a); b = Math.max(0, b); return [a, b, Math.min(O.w, e) - a, Math.min(O.h, f) - b]; };
  for (const [id, l] of Object.entries(O.zones)) { ZONE[id] = { path: poly(l), box: bound(l) }; LAND.addPath(ZONE[id].path); }
  const gsvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); gsvg.style.cssText = 'position:absolute;width:0;height:0'; document.body.appendChild(gsvg);
  const gbox = (d) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); gsvg.appendChild(p); const b = p.getBBox(); p.remove(); return [b.x + GX, b.y + GY, b.width, b.height]; };
  const GBOX = { island: gbox(G.coast), beaches: gbox(G.beach) }; for (const k in G.regions) GBOX[k] = gbox(G.regions[k]); gsvg.remove();
  const isle = (z) => /^i\d+$/.test(z), ISLES = Object.keys(O.isles), AREAS = Object.keys(W.zones).filter((z) => !isle(z));
  const EAST = O.w - 2200, ISLEBOX = [420 + EAST, 200, 780, 1010], MAINBOX = [1230 + EAST, 0, 970, 1400], WORLDBOX = [0, 0, O.w, O.h];
  const PLACE = {}; for (const [id, p] of Object.entries(D.places)) PLACE[id] = { ...p, x: p.x + GX, y: p.y + GY, home: 1 }; for (const [id, p] of Object.entries(W.places)) PLACE[id] = p;

  // ---------- state ----------
  const S = { area: '', place: '', homes: null }; let on = {};
  const cam = { x: 274, y: 575, s: 1 }; let vw = 1, vh = 1, dpr = 1, all = .3, s0 = 1, MAX = 6, dirty = false, anim = 0, flying = false, dim = 0, odd = 0, last = 0;
  const lights = () => (S.homes || (S.area && !['robots', 'world', 'isles', 'mainland', 'ocean'].includes(S.area) ? [S.area] : null)); let lit = null;
  const inWorld = () => cam.s < s0 * .6 || (cam.x > 520 && S.area !== '');

  // ---------- pictures: a plain one of everything first, the details when you get closer ----------
  const url = window.PIC || ((n) => `img/${n}.webp?v=5`);
  const pic = (src) => { const i = new Image(), u = url('world/' + src); if (!u) return i; i.decoding = 'async'; i.onload = () => { i.ok = performance.now(); draw(); }; i.src = u; return i; };
  const OWN = new Set(O.own), far = pic('far'), T = {}, get = (src) => (T[src] && T[src].src ? T[src] : (T[src] = pic(src)));
  let busy = false;                                                       // a picture is still fading in
  const show = (src, r, a, view) => { if (r[0] > view[2] || r[1] > view[3] || r[0] + r[2] < view[0] || r[1] + r[3] < view[1]) return; const t = get(src); if (!t.ok) return; const f = calm ? 1 : clamp((performance.now() - t.ok) / 260, 0, 1); if (f < 1) busy = true; c.globalAlpha = a * f; c.drawImage(t, ...r); c.globalAlpha = 1; };

  function hold() {
    cam.s = clamp(cam.s, all, MAX); const hw = vw / 2 / cam.s, hh = vh / 2 / cam.s, m = 60;      // a little sea past the edge on the west side
    cam.x = hw * 2 >= O.w + m ? O.w / 2 : clamp(cam.x, hw - m, O.w - hw); cam.y = hh * 2 >= O.h ? O.h / 2 : clamp(cam.y, hh, O.h - hh);
  }
  const draw = () => { if (!dirty) { dirty = true; requestAnimationFrame(paint); } };
  const sx = (x) => (x - cam.x) * cam.s + vw / 2, sy = (y) => (y - cam.y) * cam.s + vh / 2;
  const ease = (v, to, dt) => (calm || Math.abs(to - v) < .02 ? to : v + (to - v) * Math.min(1, dt / 90));
  function paint(now) {
    dirty = false; busy = false; const dt = Math.min(50, now - last); last = now; const s = cam.s, k = s * dpr, X0 = cam.x - vw / 2 / s, Y0 = cam.y - vh / 2 / s, view = [X0, Y0, X0 + vw / s, Y0 + vh / s];
    const hs = lights(), w1 = hs ? 1 : 0, o1 = S.area === 'robots' ? 1 : 0; if (hs) lit = hs; dim = ease(dim, w1, dt); odd = ease(odd, o1, dt); if (dim !== w1 || odd !== o1) busy = true;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = COL.night; c.fillRect(0, 0, cv.width, cv.height); c.imageSmoothingQuality = 'high'; c.setTransform(k, 0, 0, k, (vw / 2 - cam.x * s) * dpr, (vh / 2 - cam.y * s) * dpr);
    c.fillStyle = COL.sea; c.fillRect(...O.out); c.save(); c.beginPath(); c.rect(...O.out); c.clip();
    if (X0 < O.far[0] || Y0 < O.far[1] || view[2] > O.far[0] + O.far[2] || view[3] > O.far[1] + O.far[3]) { const t = get('out'); if (t.ok) c.drawImage(t, ...O.out); }   // it goes on past every edge, so that no window shows an end
    if (far.ok) c.drawImage(far, ...O.far);
    const out = Math.max(-Y0, view[3] - O.h, view[2] - O.w, O.far[0] - X0, 0), a = clamp((s - .5) / .3, 0, 1) * clamp(1 - out / 50, 0, 1);   // far away the map stays plain, and so does everything past the edge
    if (a > 0) for (let j = 0; j < 5; j++) for (let i = Math.floor(X0 / 275); i <= Math.floor(view[2] / 275) && i < 14; i++) show(OWN.has(`${i}-${j}`) ? `t/${i}-${j}` : `t/sea${((i % 2) + 2) % 2}`, [i * 275, j * 280, 275.2, 280.2], a, view);   // open water is the same two pictures over and over
    if (k > 2.6) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) show(`g/${i}${j}`, [76 + i * 176, 403 + j * 171, 1127 / 6.4, 1095 / 6.4], a, view);
    if (k > 4) for (const id in O.close) if (id === S.place || k > 5) show('p/' + id, O.close[id], 1, view);
    grid(s, odd);
    if (dim > 0 && lit) {                                                  // everything you didn't pick steps back
      const p = new Path2D(); p.rect(O.out[0] - 90, O.out[1] - 90, O.out[2] + 180, O.out[3] + 180); for (const z of lit) p.addPath(ZONE[z] ? ZONE[z].path : z === 'ocean' ? new Path2D() : REG[z]);
      c.save(); const land = new Path2D(); land.addPath(LAND); land.addPath(island); land.addPath(REG.beaches); c.clip(land); c.globalAlpha = dim * .58; c.fillStyle = COL.night; c.fill(p, 'evenodd'); c.restore();
      c.lineJoin = 'round'; for (const z of lit) { const q = ZONE[z] ? ZONE[z].path : REG[z]; if (!q) continue; c.globalAlpha = dim; c.lineWidth = clamp(4.6 / s, .6, 9); c.strokeStyle = COL.night; c.stroke(q); c.lineWidth *= .55; c.strokeStyle = COL.paper; c.stroke(q); } c.globalAlpha = 1;
    }
    if (odd > 0) {                                                         // the ??? tab: the whole map goes dark
      c.globalAlpha = odd; c.fillStyle = '#1e2027'; c.fillRect(...O.out); c.fillStyle = '#30333c'; c.fill(LAND); c.strokeStyle = '#17181d'; c.lineWidth = .8; c.stroke(LAND);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3.2; c.stroke(coast); c.fillStyle = '#17181d'; c.fill(island);
      for (const [z, q] of [['beaches', '#6a6d7a'], ['mountains', '#454955'], ['grassland', '#4d515e'], ['jungle', '#3a3d48'], ['swamp', '#30333c'], ['desert', '#424550']]) { c.fillStyle = q; c.fill(REG[z]); c.strokeStyle = 'rgba(23,24,29,.5)'; c.lineWidth = .7; c.stroke(REG[z]); }
      c.strokeStyle = '#1e2027'; c.lineWidth = 3.4; c.stroke(river); grid(s, 0); c.font = `900 118px ${DISPLAY}`; c.textAlign = 'center'; c.fillStyle = COL.robots; c.fillText(D.robots.name, 183 + GX, 222 + GY); c.globalAlpha = 1;
    }
    c.restore(); c.setTransform(dpr, 0, 0, dpr, 0, 0); names(s); pins(s); if (busy) draw();
  }
  function grid(s, hide) {                                                 // the squares A1 to I8, only close to Grimtide
    const a = clamp((s / s0 - .55) / .3, 0, 1) * (1 - hide); if (a <= 0) return; const g = GRID, x1 = g.x0 + g.cols.length * g.cell, y1 = g.y0 + g.rows * g.cell; c.globalAlpha *= a; c.lineWidth = .5; c.strokeStyle = 'rgba(255,255,255,.2)'; c.beginPath();
    for (let i = 0; i <= g.cols.length; i++) { c.moveTo(g.x0 + i * g.cell, g.y0); c.lineTo(g.x0 + i * g.cell, y1); } for (let j = 0; j <= g.rows; j++) { c.moveTo(g.x0, g.y0 + j * g.cell); c.lineTo(x1, g.y0 + j * g.cell); } c.stroke();
    c.font = `700 6px ${BODY}`; c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < g.cols.length; i++) c.fillText(g.cols[i], g.x0 + (i + .5) * g.cell, g.y0 + 7); for (let j = 0; j < g.rows; j++) c.fillText(j + 1, g.x0 + 5, g.y0 + (j + .5) * g.cell + 2); c.globalAlpha = 1;
  }
  const LBL = { ...Object.fromEntries(Object.entries(G.centers).map(([k, [x, y]]) => [k, [x, y, 15]])), beaches: [92, 318, 11], ocean: [342, 300, 13] }, NAME = Object.fromEntries(D.areas.map((q) => [q.id, q.name.replace('The ', '')]));
  function names(s) {
    c.textAlign = 'center'; c.lineJoin = 'round'; const z = s / s0, ga = clamp((z - .5) / .15, 0, 1) * (1 - odd), hs = lights();
    const put = (t, x, y, size, fill, line, a) => { if (a <= 0) return; c.globalAlpha = a; c.font = `900 ${size}px ${DISPLAY}`; c.lineWidth = size * .2; c.strokeStyle = line; c.strokeText(t, sx(x), sy(y)); c.fillStyle = fill; c.fillText(t, sx(x), sy(y)); c.globalAlpha = 1; };
    const f = s0 * Math.min(z ** .4, z);                                   // the names on Grimtide grow a bit slower than the map
    for (const [id, [x, y, size]] of Object.entries(LBL)) put(NAME[id], x + GX, y + GY, size * f, id === 'swamp' ? COL.paper : COL.night, id === 'swamp' ? COL.night : id === 'ocean' ? COL.sea : COL[id], ga * (hs && !hs.includes(id) ? .4 : 1));
    if (s < .34 || odd > .5) return; const wa = clamp((s - .34) / .08, 0, 1), F = clamp(17 + (s - .4) * 15, 16, 32), dimmed = (id) => wa * (hs && !hs.includes(id) ? .45 : 1);
    for (const id of AREAS) { const q = W.zones[id]; if (s < 2.4 || S.area === id) put(q.name.replace('The ', ''), q.lx, q.ly, F, COL.paper, COL.night, dimmed(id)); }
    if (z < .5) put('Grimtide Island', 262, GBOX.island[1] + GBOX.island[3] + 26 / s, F * 1.05, COL.paper, COL.night, wa);
    if (s > .4) for (const id of ISLES) { const b = ZONE[id].box; put(s > .62 ? W.zones[id].name : String(W.zones[id].no), b[0] + b[2] / 2, b[1] + b[3] + 21 / s, F * .8, COL.paper, COL.night, dimmed(id)); }
  }

  // ---------- pins ----------
  const make = (cls, label, html, go) => { const b = document.createElement('button'); b.className = cls; b.setAttribute('aria-label', label); b.innerHTML = html; b.onclick = (e) => { e.stopPropagation(); if (!moved) go(); }; over.appendChild(b); return b; };
  const PIN = {}, BIG = [], wide = {}; for (const [id, p] of Object.entries(PLACE)) { PIN[id] = make('pin' + (id === 'blast-site' ? ' blast' : ''), p.name, '<i></i><b></b>', () => on.place(id)); PIN[id].lastElementChild.textContent = p.name; }
  for (const [n, x, y, go] of [['Grimtide', 262, 584, () => on.area('')], ['12 islands', 740 + EAST, 360, () => on.area('isles')], ['Mainland', 1720 + EAST, 640, () => on.area('mainland')]]) BIG.push({ x, y, b: make('far', n, `<span>${n}</span>`, go) });
  const FACES = W.faces, ROWS = Math.ceil(FACES.length / 10); let bubbles = [];
  function homes(who) {                                                    // a creature's face at every place where it lives
    for (const q of bubbles) q.b.remove(); bubbles = []; if (!who) return; const f = FACES.indexOf(who), style = f < 0 ? '' : ` style="background-position:${f % 10 / 9 * 100}% ${Math.floor(f / 10) / (ROWS - 1) * 100}%"`;
    for (const z of S.homes) { const b = ZONE[z] ? ZONE[z].box : GBOX[z] || [FULL[0] + 300, FULL[1] + 250, 40, 40], q = W.zones[z]; bubbles.push({ x: q ? q.x : b[0] + b[2] / 2, y: q ? q.y : b[1] + b[3] / 2, g: !q, b: make('cl', q ? q.name : NAME[z], `<i class="face"${style}></i>`, () => on.area(z)) }); }
  }
  function pins(s) {
    const z = s / s0, taken = []; for (const q of BIG) { q.b.hidden = s >= .36 || !!S.homes || odd > .5; const h = (q.w = q.w || q.b.firstElementChild.offsetWidth) / 2 + 6, x = sx(q.x); q.b.style.transform = `translate(${x < -h || x > vw + h ? x : clamp(x, h, vw - h)}px,${sy(q.y)}px)`; }   // a name never sticks out at the side
    const ord = Object.keys(PIN).sort((p, q) => (q === S.place) - (p === S.place) || (PLACE[q].area === S.area) - (PLACE[p].area === S.area) || PLACE[p].name.length - PLACE[q].name.length), vis = {};
    for (const id of ord) { const p = PLACE[id], x = sx(p.x), y = sy(p.y); if (odd < .5 && !S.homes && (p.home ? z > .55 : s > .44) && x > -90 && x < vw + 90 && y > -20 && y < vh + 60) vis[id] = [x, y]; }
    for (const id of ord) {
      const b = PIN[id], v = vis[id], p = PLACE[id]; b.hidden = !v; if (!v) continue; const [x, y] = v, cur = id === S.place, mine = !S.area || S.area === p.area || !lights();
      b.style.transform = `translate(${x}px,${y}px)`; b.classList.toggle('tiny', !p.home && s < .75 && !cur); b.style.opacity = mine || cur || id === 'blast-site' ? 1 : .35; b.classList.toggle('on', cur); const w = (wide[id] || (wide[id] = b.lastElementChild.offsetWidth)) || 90, r = [x - w / 2 - 3, y - 40, x + w / 2 + 3, y - 11];
      const free = !taken.some((t) => t[0] < r[2] && t[2] > r[0] && t[1] < r[3] && t[3] > r[1]) && !ord.some((o) => o !== id && vis[o] && vis[o][0] > r[0] - 6 && vis[o][0] < r[2] + 6 && vis[o][1] > r[1] - 6 && vis[o][1] < r[3] + 6);
      const name = cur || id === 'blast-site' || (free && mine && (S.area === p.area || z > 1.7 || (!p.home && s > .62))); b.classList.toggle('show', name); if (name) taken.push(r);
    }
    for (const q of bubbles) { q.b.hidden = odd > .5 || (q.g && z < .3 && q !== bubbles[0]); q.b.classList.toggle('sm', s < .3); q.b.style.transform = `translate(${sx(q.x)}px,${sy(q.y)}px)`; }
  }

  // ---------- moving around ----------
  const pad = () => (getComputedStyle(legend).position === 'absolute' ? legend.offsetHeight + 18 : 0);
  const target = (b, p = 1.1, top = MAX) => { const f = pad(), s = clamp(Math.min(vw / (b[2] * p), Math.max(80, vh - f) / (b[3] * p)), all, top); return { x: b[0] + b[2] / 2, y: b[1] + b[3] / 2 + f / 2 / s, s }; };
  function fly(to, now) {
    cancelAnimationFrame(anim); if (calm || now) { Object.assign(cam, to); hold(); flying = false; draw(); return on.moved && on.moved(false); }
    const from = { ...cam }, t0 = performance.now(), far_ = Math.hypot(to.x - from.x, to.y - from.y) * Math.min(from.s, to.s) / Math.max(vw, vh), T_ = clamp(520 + Math.abs(Math.log(to.s / from.s)) * 180 + far_ * 200, 520, 1100); flying = true;
    const step = (n) => { const t = Math.min(1, (n - t0) / T_), e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2; cam.s = from.s * (to.s / from.s) ** e; const m = Math.abs(to.s - from.s) < 1e-4 ? e : (1 / from.s - 1 / cam.s) / (1 / from.s - 1 / to.s); cam.x = from.x + (to.x - from.x) * m; cam.y = from.y + (to.y - from.y) * m; hold(); draw(); if (t < 1) anim = requestAnimationFrame(step); else { flying = false; on.moved && on.moved(false); } };
    anim = requestAnimationFrame(step);
  }
  const boxOf = (z) => {
    if (z === 'world') return target(WORLDBOX, 1); if (z === 'isles') return target(ISLEBOX, 1.03); if (z === 'mainland') return target(MAINBOX, 1); if (W.zones[z]) return target(ZONE[z].box, isle(z) ? 2.1 : 1.12, 2.6);
    if (!z || z === 'ocean' || z === 'robots') return target(FULL, 1.02);
    let [x, y, w, h] = GBOX[z], x1 = x + w, y1 = y + h; for (const p of Object.values(PLACE)) if (p.area === z) { x = Math.min(x, p.x - 8); y = Math.min(y, p.y - 12); x1 = Math.max(x1, p.x + 8); y1 = Math.max(y1, p.y + 4); }
    return target([x, y, x1 - x, y1 - y], 1.5, s0 * 2.3);
  };
  const goal = () => { const p = PLACE[S.place]; if (p) return p.home ? target([p.x - 30, p.y - 30, 60, 60], 1.5, s0 * 2.3) : target(O.close[S.place], 1.25, 4.4);
    if (S.homes) { const b = S.homes.map((z) => (ZONE[z] ? ZONE[z].box : GBOX[z] || FULL)), x = Math.min(...b.map((q) => q[0])), y = Math.min(...b.map((q) => q[1])); return target([x, y, Math.max(...b.map((q) => q[0] + q[2])) - x, Math.max(...b.map((q) => q[1] + q[3])) - y], 1.12, s0 * 1.6); } return boxOf(S.area); };
  const user = () => on.moved && on.moved(true);
  const zoomAt = (f, x = vw / 2, y = vh / 2) => { cancelAnimationFrame(anim); flying = false; const wx = (x - vw / 2) / cam.s + cam.x, wy = (y - vh / 2) / cam.s + cam.y; cam.s = clamp(cam.s * f, all, MAX); cam.x = wx - (x - vw / 2) / cam.s; cam.y = wy - (y - vh / 2) / cam.s; hold(); draw(); user(); };
  const glide = (f, x = vw / 2, y = vh / 2) => { if (calm) return zoomAt(f, x, y); cancelAnimationFrame(anim); let t = 1, n0 = performance.now(); const L = Math.log(f), step = (n) => { const q = Math.min(1, (n - n0) / 240), e = q * (2 - q), g = Math.exp(L * e); const r = g / t; t = g; zoomAt(r, x, y); if (q < 1) anim = requestAnimationFrame(step); }; anim = requestAnimationFrame(step); };
  const P = new Map(); let moved = false, start = null, vel = null, lastTap = 0;
  const pos = (e) => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  box.addEventListener('pointerdown', (e) => { if (e.target.closest('.zoom,.flip') || (e.pointerType === 'mouse' && e.button)) return; cancelAnimationFrame(anim); flying = false; P.set(e.pointerId, pos(e)); if (P.size === 1) { moved = false; start = pos(e); vel = null; } else moved = true; });
  addEventListener('pointermove', (e) => {
    const a = P.get(e.pointerId); if (!a) return; const b = pos(e), others = [...P.entries()].filter(([i]) => i !== e.pointerId);
    if (others.length) { const o = others[0][1], d0 = Math.hypot(a.x - o.x, a.y - o.y) || 1, d1 = Math.hypot(b.x - o.x, b.y - o.y) || 1; cam.x -= (b.x - a.x) / 2 / cam.s; cam.y -= (b.y - a.y) / 2 / cam.s; zoomAt(d1 / d0, (b.x + o.x) / 2, (b.y + o.y) / 2); }
    else { if (!moved && Math.hypot(b.x - start.x, b.y - start.y) < 7) return; if (!moved) { moved = true; box.classList.add('drag'); } cam.x -= (b.x - a.x) / cam.s; cam.y -= (b.y - a.y) / cam.s; const n = performance.now(), dt = Math.max(4, n - (vel ? vel.t : n - 16)); vel = { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt, t: n }; hold(); draw(); }
    P.set(e.pointerId, b);
  });
  const up = (e) => {
    if (!P.delete(e.pointerId)) return; box.classList.remove('drag');
    if (moved) { if (!P.size) { if (vel && !calm && performance.now() - vel.t < 60) { let { x, y } = vel; const step = () => { x *= .93; y *= .93; cam.x -= x * 16 / cam.s; cam.y -= y * 16 / cam.s; hold(); draw(); if (Math.hypot(x, y) > .02) anim = requestAnimationFrame(step); else user(); }; anim = requestAnimationFrame(step); } else user(); setTimeout(() => { moved = false; }, 0); } return; }
    if (e.type === 'pointercancel' || !e.target.closest || e.target.closest('.pin,.cl,.far')) return; const p = pos(e), n = performance.now();
    if (n - lastTap < 300) { lastTap = 0; return glide(1.9, p.x, p.y); } lastTap = n; tap(p);
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  box.addEventListener('wheel', (e) => { e.preventDefault(); const p = pos(e); zoomAt(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -160, 160) * (e.ctrlKey ? .01 : .0026)), p.x, p.y); }, { passive: false });
  for (const n of ['gesturestart', 'gesturechange']) box.addEventListener(n, (e) => e.preventDefault());
  $('zin').onclick = () => glide(1.7); $('zout').onclick = () => glide(1 / 1.7);
  cv.addEventListener('keydown', (e) => { const q = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (q) { e.preventDefault(); cam.x += q[0] * 70 / cam.s; cam.y += q[1] * 70 / cam.s; hold(); draw(); user(); } else if (e.key === '+' || e.key === '=') glide(1.4); else if (e.key === '-') glide(1 / 1.4); });
  function tap(p) {
    const x = (p.x - vw / 2) / cam.s + cam.x, y = (p.y - vh / 2) / cam.s + cam.y; if (y < 0 || x > O.w || y > O.h) return; c.setTransform(1, 0, 0, 1, 0, 0);
    if (S.area === 'robots') return on.area('');
    const hit = (q) => c.isPointInPath(q, x, y), z = Object.keys(ZONE).find((id) => hit(ZONE[id].path)); if (z) return on.area(z);
    const g = Object.keys(REG).find((id) => hit(REG[id])); if (g || hit(island)) return on.area(inWorld() ? '' : g || 'beaches'); on.sea(inWorld());
  }
  const base = () => { s0 = Math.min(vw / (FULL[2] * 1.02), Math.max(80, vh - pad()) / (FULL[3] * 1.02)); MAX = Math.max(4.6, s0 * 2.6); };
  const size = () => {
    const r = box.getBoundingClientRect(); if (!r.width) return; const first = vw === 1, stay = !first && Math.abs(r.width - vw) < 1; vw = r.width; vh = r.height; dpr = Math.min(devicePixelRatio || 1, 2.5); cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    all = Math.max(Math.min(vw / O.w, vh / O.h), vw / O.out[2], vh / O.out[3]); base(); if (first || !stay) fly(goal(), true); else { hold(); draw(); }
  };
  new ResizeObserver(size).observe(box); if (document.fonts) document.fonts.ready.then(() => { for (const k in wide) delete wide[k]; draw(); });
  return {
    on: (h) => { on = h; size(); }, set: (area, place, who, h, still) => { S.area = area; S.place = place; S.homes = who ? h : null; homes(who); if (!still) base(); if (!still) fly(goal(), still === null); else draw(); }, world: () => cam.s < s0 * .6 || cam.x > 520,
    near: () => cam.s > s0 * .7 && cam.x < 470 && cam.y > 380 && cam.y < 780, draw, ISLES, AREAS, isle, gridRef: (x, y) => GRID.cols[Math.floor((x + GX - GRID.x0) / GRID.cell)] + (Math.floor((y + GY - GRID.y0) / GRID.cell) + 1), cam, get flying() { return flying; },
  };
})();
