// Rooms on the web site. There is no game server: the devices in a room talk through free public message servers (MQTT over secure WebSockets), the same way Noodle Bots does it.
// What open() gives back works like the room of a page inside Claude: every device has one small object, and all the others in the room always get its newest version.
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://public:public@public.cloud.shiftr.io'];
const TOPIC = 'nopawslandparty/v1/', EVERY = 55, IDLE = 900, STALE = 9000, BIG = 6000;                   // milliseconds between two messages: while playing, and while nobody is there yet
const here = location.hostname === 'localhost' ? new URLSearchParams(location.search).get('relays') : null;      // only for tests
/** some servers let only 10 messages a second through and throw the rest away */
const pace = (u) => (/emqx|:9001/.test(u) ? 106 : EVERY);
const relays = () => (here ? here.split(',') : RELAYS);
const TE = typeof TextEncoder === 'function' ? new TextEncoder() : null, TD = typeof TextDecoder === 'function' ? new TextDecoder() : null;
const rid = () => 'p' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

// ------------------------------------------------------------------ just enough MQTT 3.1.1
const str = (s) => { const b = TE.encode(s), o = new Uint8Array(2 + b.length); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; };
const cat = (...l) => { let n = 0; for (const x of l) n += x.length; const o = new Uint8Array(n); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; };
const packet = (head, body) => { const l = []; let x = body.length; do { let d = x % 128; x = Math.floor(x / 128); if (x > 0) d |= 128; l.push(d); } while (x > 0); return cat(new Uint8Array([head, ...l]), body); };
function connect(url, { id, will, hear, gone, wait = 9000 }) {
  return new Promise((yes, no) => {
    let ws, to = url, user = '', pass = ''; try { const u = new URL(url); if (u.username) { user = decodeURIComponent(u.username); pass = decodeURIComponent(u.password); u.username = u.password = ''; to = u.href; } } catch (e) { /* as it is */ }
    try { ws = new WebSocket(to, ['mqtt']); } catch (e) { no(e); return; } ws.binaryType = 'arraybuffer'; let buf = new Uint8Array(0), ready = false, shut = false, n = 1, ping = 0, last = Date.now();
    const send = (b) => { if (ws.readyState === 1) try { ws.send(b); } catch (e) { /* closing */ } }, timer = setTimeout(() => { if (!ready) { shut = true; try { ws.close(); } catch (e) { /* never opened */ } no(new Error('timeout')); } }, wait);
    const api = {
      url, get open() { return ready && !shut && ws.readyState === 1; }, get full() { return ws.bufferedAmount > 40000; }, publish(topic, text) { send(packet(0x30, cat(str(topic), TE.encode(text)))); },
      subscribe(...f) { const k = (n++ % 65535) + 1; send(packet(0x82, cat(new Uint8Array([k >> 8, k & 255]), ...f.map((q) => cat(str(q), new Uint8Array([0])))))); }, check() { if (ready && !shut && ws.readyState > 1) ws.onclose(); },
      close() { if (shut) return; shut = true; clearInterval(ping); send(new Uint8Array([0xe0, 0])); setTimeout(() => { try { ws.close(); } catch (e) { /* is closed */ } }, 60); },
    };
    ws.onopen = () => { const w = TE.encode('1'), p = [str('MQTT'), new Uint8Array([4, 0x06 | (user ? 0x80 : 0) | (pass ? 0x40 : 0), 0, 30]), str(id), str(will), new Uint8Array([0, w.length]), w]; if (user) p.push(str(user)); if (pass) p.push(str(pass)); send(packet(0x10, cat(...p))); };
    ws.onmessage = (e) => {
      last = Date.now(); const c = new Uint8Array(e.data); buf = buf.length ? cat(buf, c) : c;
      while (buf.length >= 2) {
        let mul = 1, len = 0, i = 1, b; do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128; } while (b & 128 && i < 5); if (buf.length < i + len) return; const head = buf[0], kind = head >> 4, q = buf.subarray(i, i + len); buf = buf.subarray(i + len);
        if (kind === 2) { clearTimeout(timer); if (q[1]) { shut = true; try { ws.close(); } catch (x) { /* is closed */ } no(new Error('refused')); return; } ready = true; ping = setInterval(() => { send(new Uint8Array([0xc0, 0])); if (Date.now() - last > 50000) try { ws.close(); } catch (x) { /* is closed */ } }, 20000); yes(api); }
        else if (kind === 3 && q.length > 1) { const tl = (q[0] << 8) | q[1], off = 2 + tl + ((head >> 1) & 3 ? 2 : 0); if (off <= q.length) try { hear(api, TD.decode(q.subarray(2, 2 + tl)), TD.decode(q.subarray(off))); } catch (x) { /* not ours */ } }
      }
    };
    ws.onerror = () => {}; ws.onclose = () => { clearInterval(ping); clearTimeout(timer); const lost = ready && !shut; shut = true; if (!ready) no(new Error('closed')); else if (lost) gone(api); };
  });
}

// ------------------------------------------------------------------ a room
/** host: is there on every server, so everybody finds it. guest: listens on every server and stays with the one that brings the host's words first */
function open(code, host) {
  const me = rid(), base = TOPIC + code + '/', to = base + (host ? 'h/' : 'g/') + me, from = base + (host ? 'g/' : 'h/'), C = new Map(), P = new Map(), peerH = new Set(), connH = new Set(), errH = new Set(); let mine = Object.freeze({}), list = [], dead = false, up = false, lock = '', at = 0, due = 0, told = false, lastTick = Date.now();
  const make = () => { list = Object.freeze([{ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: mine, updatedAt: Date.now() }, ...[...P].map(([peer, q]) => ({ peer, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: q.d, updatedAt: q.t }))]); };
  const tell = () => { if (dead) return; make(); for (const f of peerH) f({ peers: list, joined: [], left: [], updated: [] }); };
  const state = () => { const now = [...C.values()].some((c) => c.api && c.api.open); if (now !== up) { up = now; for (const f of connH) f(up); } };
  const push = (all) => {
    if (dead) return; let more = false; const t = Date.now(), s = JSON.stringify(mine); at = t; clearTimeout(due); due = 0;
    for (const [url, c] of C) { if (!c.api || !c.api.open || (!host && lock !== url)) continue; const busy = !host || [...P.values()].some((q) => q.via === url); if (busy && !c.api.full && t - c.said < pace(url)) { more = true; continue; } if (busy ? c.api.full : !all && t - c.said < IDLE) continue; c.said = t; c.api.publish(to, s); }
    if (more && !due) due = setTimeout(() => push(), 40);
  };
  const hear = (api, topic, text) => {
    if (dead || !topic.startsWith(base)) return; const rest = topic.slice(base.length).split('/'), id = rest[1]; if (!id || id === me || id.length > 24) return;
    if (rest[0] === 'x') { const q = P.get(id); if (q && q.via === api.url) { P.delete(id); if (!host) lock = ''; tell(); } return; } if (!topic.startsWith(from) || text.length > BIG) return;
    let d; try { d = JSON.parse(text); } catch (e) { return; } if (!d || typeof d !== 'object') return; if (!host) { if (!lock) { lock = api.url; push(true); } if (lock !== api.url) return; }
    const q = P.get(id), fresh = !q; if (host && fresh && P.size > 11) return; P.set(id, { d: Object.freeze(d), t: Date.now(), via: api.url }); if (host && fresh) push(true); tell();
  };
  async function dial(url, k = 0) {
    if (dead) return; const c = C.get(url) || { said: 0, api: null }; C.set(url, c); if (c.api && c.api.open) return;
    try { const a = await connect(url, { id: 'npl' + me + rid().slice(1, 4), will: base + 'x/' + me, hear, gone: () => { state(); setTimeout(() => dial(url), 500); } }); if (dead) { a.close(); return; } c.api = a; c.bad = false; a.subscribe(from + '+', base + 'x/+'); state(); if (host || lock === url) push(true); }
    catch (e) { c.bad = true; if (!told && !up && [...C.values()].length === relays().length && [...C.values()].every((q) => q.bad)) { told = true; for (const f of errH) f({ code: 'network', message: 'no server could be reached' }); } if (k < 40) setTimeout(() => dial(url, k + 1), Math.min(12000, 1500 * (k + 1))); }
  }
  relays().forEach((u) => dial(u));
  const tick = setInterval(() => { const t = Date.now(); if (t - lastTick > 5000) for (const q of P.values()) q.t = t; lastTick = t; let gone = false; for (const [id, q] of P) if (t - q.t > STALE) { P.delete(id); if (!host) lock = ''; gone = true; } if (gone) tell(); if (t - at > IDLE) push(); }, 500);     // a page that slept for a while does not know who left meanwhile, so everybody gets another chance
  const wake = () => { if (!document.hidden) for (const [u, c] of C) { if (c.api) c.api.check(); if (!c.api || !c.api.open) dial(u); } }; document.addEventListener('visibilitychange', wake); addEventListener('online', wake); const bye = () => { for (const c of C.values()) if (c.api && c.api.open) c.api.publish(base + 'x/' + me, '1'); }; addEventListener('pagehide', bye); make();
  return {
    web: true, me, peers: () => list, connected: () => up,
    async presence(p) { const d = { ...mine }; for (const k in p) if (p[k] === null) delete d[k]; else d[k] = p[k]; mine = Object.freeze(d); make(); if (due) return; const w = EVERY - (Date.now() - at); if (w <= 0 || document.hidden) { if (w <= 0) push(); return; } due = setTimeout(() => push(), w); },
    onPeers(f, err) { peerH.add(f); if (err) errH.add(err); setTimeout(() => { if (!dead) f({ peers: list, joined: list, left: [], updated: [] }); }, 0); return () => { peerH.delete(f); errH.delete(err); }; },
    onConnection(f) { connH.add(f); setTimeout(() => { if (!dead) f(up); }, 0); return () => connH.delete(f); },
    leave() { if (dead) return; bye(); dead = true; clearInterval(tick); clearTimeout(due); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); removeEventListener('pagehide', bye); setTimeout(() => { for (const c of C.values()) if (c.api) c.api.close(); C.clear(); }, 120); },
  };
}
export const webRooms = () => (typeof WebSocket === 'function' && TE && TD ? { web: true, open } : null);
