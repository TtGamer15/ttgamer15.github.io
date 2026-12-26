// Rooms on the web site. There is no game server. The devices in a room find each other through free public message servers (MQTT over secure WebSockets), the same way Noodle Bots does it.
// Then they talk to each other directly (WebRTC), which is a lot quicker. Where two devices can't reach each other like that, everything keeps going through the message servers.
// What open() gives back works like the room of a page inside Claude: every device has one small object, and all the others in the room always get its newest version.
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://public:public@public.cloud.shiftr.io'];
const FIND = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];             // these only tell a device its own address on the internet
const TOPIC = 'nopawslandparty/v2/', IDLE = 900, STALE = 9000, BIG = 6000, NEAR = 30, QUIET = 600;      // milliseconds: between two messages while nobody needs them, until somebody counts as gone, on a direct line, and how long a direct line may be silent before the servers help out
const Q = new URLSearchParams(location.search), test = location.hostname === 'localhost', here = test ? Q.get('relays') : null, noLine = test && Q.has('noline'), air = test && Q.get('air') ? Q.get('air').split(',').map(Number) : null;      // only for tests: other servers, no direct line, a slow or bad one
const relays = () => (here ? here.split(',') : RELAYS);
/** how often a server gets something while it is needed. The first one is the quickest, but it lets only 10 messages a second through and throws the rest away. The last ones are for networks where the good ones are blocked */
const pace = (u) => (/emqx|:9001/.test(u) ? 106 : /hivemq|:9002/.test(u) ? 55 : 110), good = (u) => /emqx|hivemq|:900[12]/.test(u);
const TE = typeof TextEncoder === 'function' ? new TextEncoder() : null, TD = typeof TextDecoder === 'function' ? new TextDecoder() : null;
const rid = () => 'p' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
/** the servers are public, so they only get to see a number made from the code, not the code */
const veil = (s) => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(36) + (a >>> 0).toString(36); };

// ------------------------------------------------------------------ what two devices tell each other to get a direct line is locked: only those two can read it
const EC = { name: 'ECDH', namedCurve: 'P-256' }, SUB = globalThis.crypto && crypto.subtle, lines = !noLine && SUB && typeof RTCPeerConnection === 'function';
const b64 = (b) => { let s = ''; for (const v of new Uint8Array(b)) s += String.fromCharCode(v); return btoa(s); }, unb = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const keys = async () => { const k = await SUB.generateKey(EC, false, ['deriveKey']); return { k, pub: b64(await SUB.exportKey('raw', k.publicKey)) }; };
const shared = async (me, pub) => SUB.deriveKey({ name: 'ECDH', public: await SUB.importKey('raw', unb(pub), EC, false, []) }, me.k.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
const shut = async (key, o) => { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(await SUB.encrypt({ name: 'AES-GCM', iv }, key, TE.encode(JSON.stringify(o)))); };
const unshut = async (key, s) => { const [a, b] = s.split('.'); return JSON.parse(TD.decode(await SUB.decrypt({ name: 'AES-GCM', iv: unb(a) }, key, unb(b)))); };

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
/** host: is there on every server, so everybody finds it. guest: listens on every server and stays with the first host it hears */
function open(code, host, direct = true) {
  const me = rid(), base = TOPIC + veil('npl party ' + code) + '/', to = base + (host ? 'h/' : 'g/') + me, from = base + (host ? 'g/' : 'h/'), C = new Map(), P = new Map(), D = new Map(), peerH = new Set(), connH = new Set(), errH = new Set();
  let mine = Object.freeze({}), ver = 1, said = '', saidV = 0, list = [], dead = false, up = false, boss = '', due = 0, told = false, lastTick = Date.now(), sigs = 0; const seen = new Set(), mk = lines ? keys().catch(() => null) : null;
  const make = () => { list = Object.freeze([{ peer: me, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: mine, updatedAt: Date.now() }, ...[...P].map(([peer, q]) => ({ peer, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: false, presence: q.d, updatedAt: q.t }))]); };
  const tell = () => { if (dead) return; make(); for (const f of peerH) f({ peers: list, joined: [], left: [], updated: [] }); };
  const state = () => { const now = [...C.values()].some((c) => c.api && c.api.open); if (now !== up) { up = now; for (const f of connH) f(up); } };
  // -- sending. Every version of my object has a number, and only a newer one counts, whichever way it came
  const words = () => { if (saidV !== ver) { const { c, npl, ...d } = mine; if (!direct) d.so = 1; said = ver + '|' + JSON.stringify(d); saidV = ver; } return said; };
  const near = (id, t = Date.now()) => { const L = D.get(id); return !!L && L.up && t - L.got < QUIET; };
  const flush = (all) => {
    if (dead) return; clearTimeout(due); due = 0; const t = Date.now(); let next = 1e9; const wait = (w) => { if (w < next) next = w; };
    for (const L of D.values()) if (L.up && L.ver !== ver) { const w = NEAR - (t - L.said); if (w > 4) wait(w); else if (L.dc.bufferedAmount > 24000) wait(25); else L.say(words(), t); }
    const use = new Set(); let any = false; for (const [id, q] of P) if (!near(id, t)) { const l = [...q.on].filter((e) => t - e[1] < 5000).map((e) => e[0]), g = l.filter(good); if (!l.length) any = true; for (const u of g.length ? g : l) use.add(u); }
    for (const [url, c] of C) { if (!c.api || !c.api.open || (c.ver === ver && !all && t - c.said < IDLE)) continue; const w = (any || use.has(url) ? pace(url) : IDLE) - (t - c.said); if (w > 4 && !all) { if (c.ver !== ver) wait(w); continue; } if (c.api.full) { wait(40); continue; } c.said = t; c.ver = ver; c.api.publish(to, words()); }
    if (next < 1e9) due = setTimeout(() => flush(), next);
  };
  // -- hearing
  const out = (id) => { if (!P.delete(id)) return; hang(id); D.delete(id); if (boss === id) boss = ''; tell(); };
  const take = (id, s, url) => {
    if (dead || s.length > BIG + 12) return; const t = Date.now(), q = P.get(id); if (s === 'bye') { out(id); return; } const k = s.indexOf('|'), n = +s.slice(0, k); if (k < 1 || !(n > 0) || (!host && boss && boss !== id)) return; if (q) { q.t = t; if (url) q.on.set(url, t); if (n <= q.n) return; }
    let d; try { d = JSON.parse(s.slice(k + 1)); } catch (e) { return; } if (!d || typeof d !== 'object' || (!q && host && P.size > 11)) return; const so = !!d.so; delete d.so; d.c = code; if (!host) boss = id; if (q) { q.d = Object.freeze(d); q.n = n; } else { P.set(id, { d: Object.freeze(d), t, n, so, on: new Map(url ? [[url, t]] : []) }); flush(true); if (!host) call(id); } if (q && q.so !== so) { q.so = so; if (so) cutLine(id); else if (!host) call(id); } tell(); if (document.hidden) beat();          // in the background the clocks of a page hardly run, but news still arrives
  };
  const hear = (api, topic, text) => {
    if (dead || !topic.startsWith(base)) return; const [kind, id, by] = topic.slice(base.length).split('/'); if (!id || id.length > 24) return; if (kind === 's') { if (id === me && by && by !== me && by.length < 25) signal(by, text); return; } if (id === me) return;
    if (kind === 'x') { const q = P.get(id); if (q && (text === 'bye' || Date.now() - q.t > 2500)) out(id); return; } if (topic.startsWith(from)) take(id, text, api.url);          // a server says it lost somebody: only true if nothing came from them any other way
  };
  // -- a direct line. The guest asks, the host offers, the guest answers. If it does not work out, it is tried a few more times, and the servers do the job meanwhile
  const hang = (id) => { const L = D.get(id); if (!L) return; L.up = false; L.off = true; clearTimeout(L.timer); clearTimeout(L.t2); try { if (L.dc) L.dc.close(); if (L.pc) L.pc.close(); } catch (e) { /* is closed */ } };
  const tellOne = async (id, L, o) => { const k = await mk; if (!k || dead || L.off) return; const m = { i: ++sigs, a: L.a, pub: k.pub }; if (o) { L.key = L.key || (await shared(k, L.pub)); m.x = await shut(L.key, o); } const s = JSON.stringify(m); for (const c of C.values()) if (c.api && c.api.open) c.api.publish(base + 's/' + id + '/' + me, s); };
  const cutLine = (id) => { hang(id); D.delete(id); };          // 'so' (servers only): one of the two does not want to give out an address, then neither side makes a line
  const call = (id, n = 0) => {
    if (!lines || !direct || dead || host || !P.has(id) || P.get(id).so) return; hang(id); const L = { a: rid(), n, said: 0, got: 0, ver: 0, ice: [], job: Promise.resolve() }; D.set(id, L); tellOne(id, L).catch(() => {});
    L.timer = setTimeout(() => { if (L.up || L.off || dead) return; if (n < 5) call(id, n + 1); }, 6000 + 3000 * n);
  };
  const dial2 = (id, L) => {
    const pc = (L.pc = new RTCPeerConnection({ iceServers: FIND })); const bag = []; pc.onicecandidate = (e) => { if (!e.candidate || !e.candidate.candidate) return; bag.push(e.candidate.toJSON ? e.candidate.toJSON() : e.candidate); clearTimeout(L.t2); L.t2 = setTimeout(() => { if (bag.length) tellOne(id, L, { ice: bag.splice(0) }).catch(() => {}); }, 60); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') lost(id, L); }; return pc;
  };
  const lost = (id, L) => { if (L.off || D.get(id) !== L) return; const was = L.up; hang(id); D.delete(id); flush(true); if (!host && P.has(id)) setTimeout(() => { if (!D.has(id)) call(id, was ? 0 : L.n + 1); }, was ? 300 : 4000); };
  const wire = (id, L, dc) => {
    L.dc = dc; L.say = (s, t) => { try { dc.send(s); L.said = t; L.ver = ver; } catch (e) { /* closing */ } };
    dc.onopen = () => { if (L.off) return; L.up = true; L.since = Date.now(); clearTimeout(L.timer); L.say(words(), L.since); }; const got = (e) => { if (L.off || typeof e.data !== 'string') return; L.got = Date.now(); take(id, e.data); }; dc.onmessage = air ? (e) => { if (Math.random() * 100 >= air[2]) setTimeout(got, air[0] + Math.random() * air[1], e); } : got; dc.onclose = () => lost(id, L); if (dc.readyState === 'open') dc.onopen();
  };
  const signal = (id, text) => {
    if (!lines || !direct || text.length > 9000 || !P.has(id) || P.get(id).so) return; let m; try { m = JSON.parse(text); } catch (e) { return; } if (!m || typeof m.a !== 'string' || typeof m.pub !== 'string') return; const tag = id + ':' + m.i; if (seen.has(tag)) return; seen.add(tag); if (seen.size > 400) seen.clear();
    let L = D.get(id); if (host && !m.x) { if (L && L.a === m.a) return; hang(id); L = { a: m.a, n: 0, said: 0, got: 0, ver: 0, ice: [], job: Promise.resolve(), pub: m.pub }; D.set(id, L); L.timer = setTimeout(() => { if (!L.up && D.get(id) === L) { hang(id); D.delete(id); } }, 20000); } if (!L || L.a !== m.a) return; if (!L.pub) L.pub = m.pub;
    L.job = L.job.then(async () => {
      if (L.off) return; const k = await mk; if (!k) return; L.key = L.key || (await shared(k, L.pub));
      if (!m.x) { const pc = dial2(id, L); wire(id, L, pc.createDataChannel('game', { ordered: false, maxRetransmits: 0 })); await pc.setLocalDescription(await pc.createOffer()); await tellOne(id, L, { sdp: { type: 'offer', sdp: pc.localDescription.sdp } }); return; }
      const o = await unshut(L.key, m.x); if (L.off) return;
      if (o.sdp && !host && !L.pc) { const pc = dial2(id, L); pc.ondatachannel = (e) => wire(id, L, e.channel); await pc.setRemoteDescription(o.sdp); await pc.setLocalDescription(await pc.createAnswer()); await tellOne(id, L, { sdp: { type: 'answer', sdp: pc.localDescription.sdp } }); }
      else if (o.sdp && host && L.pc && !L.pc.remoteDescription) await L.pc.setRemoteDescription(o.sdp);
      if (Array.isArray(o.ice)) L.ice.push(...o.ice); if (L.pc && L.pc.remoteDescription) for (const c of L.ice.splice(0)) L.pc.addIceCandidate(c).catch(() => {});
    }).catch(() => {});
  };
  async function dial(url, k = 0) {
    if (dead) return; const c = C.get(url) || { said: 0, ver: 0, api: null }; C.set(url, c); if (c.api && c.api.open) return;
    try { const a = await connect(url, { id: 'npl' + me + rid().slice(1, 4), will: base + 'x/' + me, hear, gone: () => { state(); setTimeout(() => dial(url), 500); } }); if (dead) { a.close(); return; } c.api = a; c.bad = false; c.said = 0; a.subscribe(from + '+', base + 'x/+', base + 's/' + me + '/+'); state(); flush(); }
    catch (e) { c.bad = true; if (!told && !up && [...C.values()].length === relays().length && [...C.values()].every((q) => q.bad)) { told = true; for (const f of errH) f({ code: 'network', message: 'no server could be reached' }); } if (k < 40) setTimeout(() => dial(url, k + 1), Math.min(12000, 1500 * (k + 1))); }
  }
  relays().forEach((u) => dial(u));
  /** signs of life, and who is gone. A page that slept for a while does not know who left meanwhile, so everybody gets another chance */
  const beat = () => { const t = Date.now(); if (dead || t - lastTick < 100) return; if (t - lastTick > 5000) { for (const q of P.values()) q.t = t; for (const L of D.values()) L.since = t; } lastTick = t; for (const [id, q] of P) if (t - q.t > STALE) out(id); for (const [id, L] of [...D]) if (L.up) { if (t - Math.max(L.got, L.since) > (host ? 9000 : 4000)) lost(id, L); else if (t - L.said > 140) L.say(words(), t); } flush(); };
  const tick = setInterval(beat, 150);
  const wake = () => { if (!document.hidden) for (const [u, c] of C) { if (c.api) c.api.check(); if (!c.api || !c.api.open) dial(u); } }; document.addEventListener('visibilitychange', wake); addEventListener('online', wake);
  const bye = () => { for (const L of D.values()) if (L.up) try { L.dc.send('bye'); } catch (e) { /* closing */ } for (const c of C.values()) if (c.api && c.api.open) c.api.publish(base + 'x/' + me, 'bye'); }; addEventListener('pagehide', bye); make();
  return {
    web: true, me, peers: () => list, connected: () => up, /** everybody is on a direct line */ near: (id) => (id ? near(id) : P.size > 0 && [...P.keys()].every((q) => near(q))),
    /** direct lines on or off, also while the room is open */
    direct(on) { if (dead || on === direct) return; direct = on; ver++; if (!on) for (const id of [...D.keys()]) cutLine(id); flush(true); if (on && !host) for (const id of P.keys()) call(id); },
    async presence(p) { const d = { ...mine }; for (const k in p) if (p[k] === null) delete d[k]; else d[k] = p[k]; mine = Object.freeze(d); ver++; make(); flush(); },
    onPeers(f, err) { peerH.add(f); if (err) errH.add(err); setTimeout(() => { if (!dead) f({ peers: list, joined: list, left: [], updated: [] }); }, 0); return () => { peerH.delete(f); errH.delete(err); }; },
    onConnection(f) { connH.add(f); setTimeout(() => { if (!dead) f(up); }, 0); return () => connH.delete(f); },
    leave() { if (dead) return; bye(); dead = true; clearInterval(tick); clearTimeout(due); document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); removeEventListener('pagehide', bye); setTimeout(() => { for (const id of D.keys()) hang(id); D.clear(); for (const c of C.values()) if (c.api) c.api.close(); C.clear(); }, 150); },
  };
}
export const webRooms = () => (typeof WebSocket === 'function' && TE && TD ? { web: true, open } : null);
