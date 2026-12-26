// Puts everything together: the page, the lobby, the match on the screen.
import { loadArt, CREATURES, MOBS, INFO, drawCreature, drawFace } from './art.js?v=458df77b';
import { loadPieces } from './gfx.js?v=458df77b';
import { loadStage, stageReady } from './stage.js?v=458df77b';
import { LEVELS, levelById } from './levels.js?v=458df77b';
import { Game, BOX } from './game.js?v=458df77b';
import { View, pcol } from './render.js?v=458df77b';
import { Input, touchPad, SRC, turn, local, padsWork } from './input.js?v=458df77b';
import { ITEMS } from './items.js?v=458df77b';
import { Demo } from './demo.js?v=458df77b';
import { DT } from './sim.js?v=458df77b';
import { Sound, soundFor } from './audio.js?v=458df77b';
import { Host, Guest, newCode, getRoom, watchRooms, TOK } from './net.js?v=458df77b';
import { seen, onSeen, look } from './seen.js?v=458df77b';
import { loadFonts } from './fonts.js?v=458df77b';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = { get(k, d) { try { const v = localStorage.getItem('npl-party.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('npl-party.' + k, JSON.stringify(v)); } catch (e) { /* private window */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, glass = matchMedia('(pointer: coarse)').matches;
/** somebody hides on the Grimtide map. Who found it there can play as it here (inside Claude, where the game is tested, it is always open) */
const oddOpen = () => { if (window.claude && window.claude.use) return true; try { return localStorage.getItem('npl.found.arachey') === '1'; } catch (e) { return false; } };
const MAP = 'https://ttgamer15.github.io/nopawsland/grimtide/';
const WHO = { glama: 'Long neck, long legs, and it hears everything.', norkleian: 'Runs on two legs. Has a nose on each shoulder.', hakopper: 'A chubby hawk that would rather hop than fly.', crabbit: 'A rabbit in a crab shell. Even its ears can pinch.', dodillo: 'Curls up into a ball whenever it jumps.', crassus: 'Mostly belly, so that is what he slides around on.', scrumbling: 'Very jumpy. Looks like a plant when it holds still.', arachey: 'A robot made of steel, with red wires inside.' };
const App = { screen: 'home', slots: [], opts: { level: store.get('level', 'any'), goal: store.get('goal', 20) }, G: null, view: null, net: null, guest: false, mine: [], paused: false, uid: 1, last: '' };
window.App = App;
const sound = new Sound(store), inp = new Input(() => App.screen === 'game'); App.inp = inp;
const NAMES = ['Biscuit', 'Muddy', 'Sergeant', 'Pebble', 'Turbo', 'Noodle', 'Captain', 'Sprout', 'Waffles', 'Rusty', 'Boots', 'Pickle'];

// ------------------------------------------------------------------ small things
let toastT = 0; const toast = (s) => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); };
/** a phone held upright can have the match sideways, even where the screen does not turn by itself */
const upright = () => seen.h > seen.w && (glass || seen.w < 480);
function turnIt() { const on = App.screen === 'game' && upright() && store.get('side', false); if (on === turn.on) return; turn.on = on; document.documentElement.classList.toggle('turned', on); }
const show = (n) => { App.screen = n; turnIt(); $('#lobby').hidden = n !== 'lobby'; $('#game').hidden = n !== 'game'; document.body.classList.toggle('busy', n !== 'home'); if (n === 'home') { sound.music('menu'); } if (n === 'lobby') sound.music('menu'); };
document.addEventListener('pointerover', (e) => { const b = e.target.closest && e.target.closest('button,a.btn,.back'); if (b && !b.contains(e.relatedTarget) && e.pointerType === 'mouse') sound.ui('hover'); });
document.addEventListener('click', (e) => { sound.unlock(); const b = e.target.closest('button,a,input[type=range]'); if (!b) return; const a = b.dataset && b.dataset.act; if (b.matches('button,a.btn')) sound.ui(a === 'play' || a === 'start' || a === 'again' ? 'go' : b.matches('.x,.back,[data-act=quit],[value=no]') ? 'back' : 'tap'); if (a && ACT[a]) ACT[a](b); });
document.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('button:focus-visible')) sound.ui('hover'); });
const ACT = {
  sound() { const on = !sound.on; sound.toggle(on); document.documentElement.classList.toggle('quietly', !on); toast(on ? 'Sound on' : 'Sound off'); },
  play() { openLobby(); }, join() { openJoin(); }, home() { leaveRoom(); show('home'); },
  start() { if (App.guest) return; startMatch(); }, pause() { pause(true); }, resume() { pause(false); }, again() { if (App.guest) return toast('The other screen starts the next match'); startMatch(); }, tolobby() { backToLobby(); },
  quit() { pause(false); if (App.guest) { leaveRoom(); show('home'); } else backToLobby(); }, full() { const d = document; if (d.fullscreenElement) d.exitFullscreen(); else if (d.documentElement.requestFullscreen) d.documentElement.requestFullscreen().catch(() => {}); else toast('Your browser has no full screen here'); }, giveup() { App.surrender = 2; pause(false); }, map() { const q = App.view && App.view.panes[0]; if (q) q.map = !q.map; }, side() { store.set('side', !turn.on); pause(false); turnIt(); if (turn.on) toast('Turn your phone sideways'); setTimeout(() => App.view && App.view.resize(), 60); },
  room() { openRoom(); }, direct() { setDirect(!directOn()); }, link() { sendLink(); }, shut() { leaveRoom(); lobby(); }, second() { request({ k: 'add', src: 'k2' }); const k = App.slots.find((s) => s.src === 'k' && isMine(s)); if (k) request({ k: 'src', id: k.id, src: 'k1' }); },
};

// ------------------------------------------------------------------ the page
function page() {
  const w = $('#whoCards'); w.innerHTML = CREATURES.filter((c) => c !== 'arachey').map((c) => `<div class="card"><img src="img/who/${c}.webp?v=34330e2f" width="480" height="360" loading="lazy" alt="${INFO[c].name}"><b>${INFO[c].name}</b><span>${WHO[c]}</span></div>`).join('') + (oddOpen() ? `<div class="card"><img src="img/who/arachey.webp?v=34330e2f" width="480" height="360" loading="lazy" alt="Arachey"><b>Arachey</b><span>${WHO.arachey}</span></div>` : `<div class="card odd"><div class="q" aria-hidden="true">???</div><b>Somebody else</b><span>Hiding somewhere on the <a href="${MAP}">Grimtide map</a>. Find it there and you can play as it here.</span></div>`);
  $('#placeCards').innerHTML = LEVELS.map((l) => `<div class="card"><img src="img/l/${l.id}.webp?v=34330e2f" width="640" height="336" loading="lazy" alt="The level ${l.name}"><b>${l.name}</b><span>${l.says} <i>${l.tip}</i></span></div>`).join('');
}
let demo = null, demoView = null, demoOn = true;
function startDemo() { const cv = $('#demo'); demoView = new View(cv); demoView.low = glass; demo = new Demo(glass ? 4 : 5, App.first); new IntersectionObserver((e) => { demoOn = e[0].isIntersecting; }, { threshold: .05 }).observe($('.hero')); if (calm) still(); }
/** less motion: a picture from the middle of a run */
function still() { for (let i = 0; i < 60 * 14 && demo.phase !== 'run'; i++) demo.tick(); for (let i = 0; i < 70; i++) demo.tick(); demo.drawn = ''; }
/** after a match the pictures of the place behind the title can be gone: only two places stay in memory. Then it goes on where the match was, or fetches them again */
function wakeDemo() { const id = [App.last, App.ahead, App.next].find((q) => q && stageReady(q)); if (id) { demo.goTo(levelById(id)); if (calm) still(); } else loadStage(demo.level.id); }
function demoFrame(dt) {
  if (!demo || !demoOn || document.hidden || App.screen !== 'home') return; if (!stageReady(demo.level.id)) { wakeDemo(); if (!stageReady(demo.level.id)) return; } if (!calm) { demo.acc = Math.min((demo.acc || 0) + dt, .1); while (demo.acc >= DT) { demo.acc -= DT; demo.tick(); } } if (demoView.level !== demo.level) demoView.setLevel(demo.level); demoView.events(demo, demo.ev); demo.ev.length = 0;
  const k = demoView.cv.width + ' ' + demoView.cv.height; if (calm && demo.drawn === k) return; demoView.frame(demo, calm ? .5 : dt, { quiet: true, demo: true, calm: true, under: small() && demoView.tall }); demo.drawn = k;          // less motion: a still picture, but a new one whenever the window changed, because that wipes it
}

// ------------------------------------------------------------------ the lobby. Everything goes through doAct, also for people on other devices
const isMine = (s) => (App.guest ? s.dev === App.net.me : s.kind === 'me');
const taken = (c, not) => App.slots.some((s) => s.c === c && s.id !== not);
function nextC(from, dir, id, odd) { let k = CREATURES.indexOf(from); for (let n = 0; n < CREATURES.length; n++) { k = (k + dir + CREATURES.length) % CREATURES.length; const c = CREATURES[k]; if (taken(c, id) || (c === 'arachey' && !odd)) continue; return c; } return from; }
const freshBotName = () => { const l = NAMES.filter((n) => !App.slots.some((s) => s.name === n)); return l[Math.floor(Math.random() * l.length)] || 'Bot'; };
function doAct(dev, a) {
  const s = App.slots.find((q) => q.id === a.id), own = dev === 'me' ? s && s.kind !== 'net' : s && s.dev === dev;
  if (a.k === 'add') { if (dev !== 'me' && App.slots.some((q) => q.dev === dev && q.src === a.src)) return false; if (App.slots.length >= 8) { const b = App.slots.findIndex((q) => q.kind === 'bot'); if (b < 0) return false; App.slots.splice(b, 1); } const id = App.uid++, want = a.c && !taken(a.c) ? a.c : nextC(a.c || 'arachey', 1, id, a.odd), n = { id, kind: dev === 'me' ? 'me' : 'net', dev, src: a.src, name: (a.name || '').slice(0, 12), c: want, odd: !!a.odd }; const firstBot = App.slots.findIndex((q) => q.kind === 'bot'); if (firstBot < 0) App.slots.push(n); else App.slots.splice(firstBot, 0, n); }
  else if (a.k === 'bot') { if (App.slots.length >= 8) return false; const id = App.uid++, c = nextC(CREATURES[Math.floor(Math.random() * 7)], 1, id, false); if (taken(c)) return false; App.slots.push({ id, kind: 'bot', name: freshBotName(), c, skill: a.skill || 'normal' }); }
  else if (a.k === 'cyc' && own) s.c = nextC(s.c, a.dir, s.id, a.odd || s.odd); else if (a.k === 'be' && own && CREATURES.includes(a.c) && (a.c !== 'arachey' || a.odd || s.odd)) { const o = App.slots.find((q) => q.c === a.c && q !== s); if (o && o.kind !== 'bot') return false; if (o) o.c = s.c; s.c = a.c; } else if (a.k === 'name' && own) s.name = String(a.name).slice(0, 12); else if (a.k === 'src' && own) s.src = a.src;
  else if (a.k === 'rm' && (own || dev === 'me')) { App.slots = App.slots.filter((q) => q !== s); if (s.src === 'k2') { const k = App.slots.find((q) => q.src === 'k1' && q.dev === s.dev); if (k) k.src = 'k'; } }
  else if (a.k === 'skill' && s && s.kind === 'bot') s.skill = { easy: 'normal', normal: 'hard', hard: 'easy' }[s.skill];
  else if (a.k === 'level' && dev === 'me') { App.opts.level = a.v; store.set('level', a.v); } else if (a.k === 'goal' && dev === 'me') { App.opts.goal = a.v; store.set('goal', a.v); } else return false;
  App.popped = a.id; if (App.screen !== 'game') lobby(); if (App.net && !App.guest) { App.net.lobby(snap()); sign(); } return true;
}
const snap = () => ({ slots: App.slots.map(({ id, kind, dev, src, name, c, skill }) => ({ id, kind, dev, src, name, c, skill })), opts: App.opts });
const request = (a) => { a.odd = oddOpen(); if (App.guest) App.net.act(a); else doAct('me', a); };
const mySrc = () => (glass && !matchMedia('(pointer: fine)').matches ? 'touch' : 'k');
function openLobby(empty) { App.guest = false; if (!App.slots.some((s) => s.kind === 'me')) { App.slots = []; doAct('me', { k: 'add', src: mySrc(), name: store.get('name', ''), c: store.get('c', 'glama'), odd: oddOpen() }); if (!empty) for (let i = 0; i < 3; i++) doAct('me', { k: 'bot' }); } show('lobby'); lobby(); $('#lobby').scrollTop = 0; }
const whereFrom = (s) => (s.kind === 'bot' ? 'Bot' : s.kind === 'net' && !isMine(s) ? 'On another device' : SRC[s.src] || '');
const AR = (d) => `<svg viewBox="0 0 24 24"><path d="${d < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}"/></svg>`;
const CROSS = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', SKILL = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
/** a phone, or a narrow window */
const small = () => document.documentElement.classList.contains('phone');
function lobby() {
  if (!App.guest) fetchNext(); const act = document.activeElement, keep = act && act.dataset && act.dataset.id ? [act.dataset.id, act.dataset.do, act.selectionStart] : null; App.was = small(); if (App.was) phone(); else wide(); picFrame(0, true); App.popped = null;
  const bg = $('#lobBg'), pl = App.opts.level === 'any' ? App.next || App.last || App.first.id : App.opts.level; bg.classList.add('on'); bg.style.backgroundImage = `url(img/l/${pl}.webp?v=34330e2f)`;
  if (keep) { const e = $(`#lobby [data-id="${keep[0]}"][data-do="${keep[1]}"]`); if (e) { e.focus(); if (keep[2] !== undefined && e.setSelectionRange) e.setSelectionRange(keep[2], keep[2]); } }
}
function wide() {
  const box = $('#slots'), n = App.slots.length;
  box.innerHTML = App.slots.map((s, i) => { const m = isMine(s), can = m || (s.kind === 'bot' && !App.guest); return `<div class="slot${App.popped === s.id ? ' pop' : ''}" style="--c:${pcol(i)}"><div class="pic"><canvas width="300" height="258" data-c="${i}" aria-hidden="true"></canvas>${can ? `<button class="ar p" data-do="cyc" data-dir="-1" data-id="${s.id}" aria-label="Previous creature">${AR(-1)}</button><button class="ar n" data-do="cyc" data-dir="1" data-id="${s.id}" aria-label="Next creature">${AR(1)}</button>` : ''}</div>${can || !App.guest ? `<button class="x" data-do="rm" data-id="${s.id}" aria-label="Remove ${esc(s.name || INFO[s.c].name)}">${CROSS}</button>` : ''}${m ? `<input class="nm" data-do="name" data-id="${s.id}" maxlength="12" value="${esc(s.name)}" placeholder="Your name" aria-label="Your name" autocomplete="off">` : `<div class="nm">${esc(s.name || INFO[s.c].name)}</div>`}<div class="wh">${s.name || m ? INFO[s.c].name + '<br>' : ''}${whereFrom(s)}</div>${s.kind === 'bot' && !App.guest ? `<button class="lv" data-do="skill" data-id="${s.id}">${SKILL[s.skill]}</button>` : ''}</div>`; }).join('');
  if (n < 8 && !App.guest) { const kb = App.slots.some((s) => s.kind === 'me' && s.src === 'k'); box.insertAdjacentHTML('beforeend', `<div class="slot free"><button class="btn quiet" data-do="bot">Add a bot</button>${kb ? '<button class="btn quiet" data-act="second">2nd on this keyboard</button>' : ''}<span>${App.pads ? 'Controllers: press A to join' : ''}</span></div>`); }
  if (App.guest && !App.slots.some(isMine)) box.insertAdjacentHTML('beforeend', '<div class="slot free"><button class="btn" data-do="addme">Join in</button></div>');
  const q = $$('#slots [data-c]'); App.pics = q.map((cv, i) => ({ cv, i, c: App.slots[i].c, x: cv.getContext('2d') })); 
  $('#lvls').innerHTML = placeBtns();
  $$('#goals button').forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.g === App.opts.goal)));
  const g = App.guest; $('.side').classList.toggle('guest', g); $('#lvls').classList.toggle('hostonly', g); $('#goals').classList.toggle('hostonly', g); $('.go').hidden = g; $('#waitTxt').hidden = !g; $('#waitTxt').textContent = 'The other screen picks the place and starts the match.'; $('.go').disabled = App.slots.length < 1; $('#lobTitle').textContent = g ? 'You are in!' : 'Who is playing?'; $('#lobHint').textContent = glass ? 'Tap the arrows to change your creature.' : 'Use the arrows to change your creature.'; room();
}
/** the small one: one thing at a time, everything fits on the screen, and Start is always at the top */
const TABS = { me: 'You', them: 'Players', place: 'Place', room: 'Room' }; App.tab = 'me';
const placeBtns = () => [`<button class="any" role="radio" data-l="any" aria-checked="${App.opts.level === 'any'}">Surprise me</button>`, ...LEVELS.map((l) => `<button role="radio" data-l="${l.id}" aria-checked="${App.opts.level === l.id}"><img src="img/l/${l.id}.webp?v=34330e2f" alt=""><span>${l.name}</span></button>`)].join('');
function phone() {
  const g = App.guest, me = App.slots.find(isMine), box = $('#phIn'), rooms = App.rooms || App.net || App.noRoom, t = App.tab === 'room' && !rooms ? 'me' : App.tab, at = box.dataset.t === t ? box.scrollTop : 0; box.dataset.t = t;
  $('#tabs').innerHTML = Object.keys(TABS).filter((k) => k !== 'room' || rooms).map((k) => `<button role="tab" data-tab="${k}" aria-selected="${k === t}">${TABS[k]}${k === 'them' ? ` <i>${App.slots.length}</i>` : ''}</button>`).join(''); $('.ph-go').hidden = g; $('#phWait').hidden = !g;
  if (t === 'me') {
    box.innerHTML = !me ? '<button class="btn big all" data-do="addme">Join in</button>' : `<div class="duo"><div class="mine" style="--c:${pcol(App.slots.indexOf(me))}"><canvas data-c="${App.slots.indexOf(me)}" aria-hidden="true"></canvas><button class="ar p" data-do="cyc" data-dir="-1" data-id="${me.id}" aria-label="Previous creature">${AR(-1)}</button><button class="ar n" data-do="cyc" data-dir="1" data-id="${me.id}" aria-label="Next creature">${AR(1)}</button><input class="nm" data-do="name" data-id="${me.id}" maxlength="12" value="${esc(me.name)}" placeholder="Your name" aria-label="Your name" autocomplete="off"></div>
      <div class="faces" role="radiogroup" aria-label="Your creature">${CREATURES.filter((c) => c !== 'arachey' || oddOpen()).map((c) => { const o = App.slots.find((s) => s.c === c && s !== me); return `<button role="radio" data-do="be" data-c2="${c}" data-id="${me.id}" aria-checked="${me.c === c}"${o && o.kind !== 'bot' ? ' disabled' : ''}><canvas width="136" height="136" data-f="${c}"></canvas>${INFO[c].name}</button>`; }).join('')}</div></div>`;
  } else if (t === 'them') {
    box.innerHTML = `<ul class="folks">${App.slots.map((s, i) => (s === me ? '' : `<li><canvas width="108" height="108" data-f="${s.c}" style="--c:${pcol(i)}"></canvas><div><b>${esc(s.name || INFO[s.c].name)}</b><span>${[s.name ? INFO[s.c].name : '', whereFrom(s)].filter(Boolean).join(', ')}</span></div>${s.kind === 'bot' && !g ? `<button class="lv" data-do="skill" data-id="${s.id}" aria-label="How good this bot is">${SKILL[s.skill]}</button>` : ''}${!g || isMine(s) ? `<button class="x" data-do="rm" data-id="${s.id}" aria-label="Remove ${esc(s.name || INFO[s.c].name)}">${CROSS}</button>` : ''}</li>`)).join('')}</ul>${App.slots.length < 8 && !g ? '<button class="btn quiet all" data-do="bot">Add a bot</button>' : ''}${App.slots.length < 2 ? '<p class="note">Nobody else yet.</p>' : ''}`;
  } else if (t === 'place') box.innerHTML = g ? `<p class="note">The other screen picks the place${App.opts.level === 'any' ? '.' : `: ${levelById(App.opts.level).name}.`} It is played to ${App.opts.goal} points.</p>` : `<div class="lvls" role="radiogroup" aria-label="Place">${placeBtns()}</div><h3>Points to win</h3><div class="seg" role="radiogroup" aria-label="Points to win">${[[10, '10, quick'], [20, '20'], [35, '35, long']].map(([v, n]) => `<button role="radio" data-g="${v}" aria-checked="${App.opts.goal === v}">${n}</button>`).join('')}</div>`;
  else box.innerHTML = `<div class="room">${roomText()}</div>`;
  box.scrollTop = at; for (const cv of $$('canvas[data-f]', box)) { const x = cv.getContext('2d'), w = cv.width / 2; drawFace(x, cv.dataset.f, w, w, w); }
  const cv = $('canvas[data-c]', box); App.pics = []; if (cv) { cv.width = Math.max(200, cv.offsetWidth * 2); cv.height = Math.max(140, cv.offsetHeight * 2); App.pics.push({ cv, i: 0, c: me.c, x: cv.getContext('2d') }); }
}
const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function picFrame(t, force) { if (!App.pics) return; for (const p of App.pics) { if (!p.cv.isConnected) continue; const x = p.x, s = Math.min(p.cv.width * .318, p.cv.height * .388); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, p.cv.width, p.cv.height); x.fillStyle = 'rgba(28,11,85,.18)'; x.beginPath(); x.ellipse(p.cv.width / 2, p.cv.height * .885, s * .95, s * .13, 0, 0, 7); x.fill(); x.translate(p.cv.width * .48, p.cv.height * .88); x.scale(s, s); x.lineJoin = x.lineCap = 'round'; drawCreature(x, p.c, { st: 'idle', t: t + p.i * .6, blink: (t + p.i * 1.3) % 3.7 < .13 }); } void force; }
$('#lobby').addEventListener('click', (e) => { const tab = e.target.closest('[data-tab]'); if (tab) { App.tab = tab.dataset.tab; lobby(); $(`[data-tab="${App.tab}"]`).focus({ preventScroll: true }); return; } const b = e.target.closest('[data-do]'); if (!b || b.tagName === 'INPUT') return; const id = +b.dataset.id, d = b.dataset.do; if (d === 'cyc') { request({ k: 'cyc', id, dir: +b.dataset.dir }); const s = App.slots.find((q) => q.id === id); if (s && isMine(s)) store.set('c', s.c); } else if (d === 'be') { store.set('c', b.dataset.c2); request({ k: 'be', id, c: b.dataset.c2 }); } else if (d === 'rm') request({ k: 'rm', id }); else if (d === 'skill') request({ k: 'skill', id }); else if (d === 'bot') request({ k: 'bot' }); else if (d === 'addme') request({ k: 'add', src: mySrc(), name: store.get('name', ''), c: store.get('c', 'glama') }); });
$('#lobby').addEventListener('change', (e) => { if (e.target.matches('.nm')) { const v = e.target.value.trim(); store.set('name', v); request({ k: 'name', id: +e.target.dataset.id, name: v }); } });
$('#lobby').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.nm')) e.target.blur(); });
$('#lobby').addEventListener('click', (e) => { const l = e.target.closest('[data-l]'), g = e.target.closest('[data-g]'); if (App.guest) return; if (l) doAct('me', { k: 'level', v: l.dataset.l }); else if (g) doAct('me', { k: 'goal', v: +g.dataset.g }); });
/** Every once in a while a light is there for a moment, somewhere in the dark behind the menu */
let peekT = 7, peekOn = 0; function peek(dt) {
  const e = $('#peek'); if (peekOn > 0) { peekOn -= dt; if (peekOn <= 0) { e.classList.remove('on'); peekT = 15 + Math.random() * 22; } return; } if ((peekT -= dt) > 0) return;
  const dark = '#lobby,.lob,.slots,.side,.lob-head,#ph,.ph-top,.ph-in,.duo'; for (let i = 0; i < 40; i++) { const x = seen.l + 34 + Math.random() * (seen.w - 68), y = seen.t + 34 + Math.random() * (seen.h - 68); if ([[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20]].every(([a, b]) => { const q = document.elementFromPoint(x + a, y + b); return q && q.matches(dark); })) { e.style.left = x + 'px'; e.style.top = y + 'px'; e.classList.add('on'); peekOn = 3.6 + Math.random() * 2; return; } } peekT = 4;
}
/** controllers join with A and pick their creature with the stick */
function lobbyPads() { for (let i = 0; i < 4; i++) { const e = inp.edge[i]; if (!e) continue; const s = App.slots.find((q) => q.src === 'pad' + i && isMine(q)); if (!s) { if (e.a || e.start) { sound.unlock(); request({ k: 'add', src: 'pad' + i, name: '' }); sound.ui('go'); } continue; } if (e.l || e.r) { request({ k: 'cyc', id: s.id, dir: e.r ? 1 : -1 }); sound.ui('tap'); } if (e.east) { request({ k: 'rm', id: s.id }); sound.ui('back'); } if (e.start && !App.guest) startMatch(); } }

// ------------------------------------------------------------------ rooms: everybody on their own device
/** why there is no room here. link: somebody who only has the public link is never connected to others. off: the owner, but there is no connection */
const OWN = '<a href="https://ttgamer15.github.io/nopawsland/party/" target="_blank" rel="noopener">ttgamer15.github.io/nopawsland/party</a>';
const NOROOM = { link: ['Rooms are on the website', `This page can show you the game, but it can\u2019t connect players. On the website everybody can join, with a code or a link: ${OWN}`], off: ['No room right now', `The connection did not work. Reload the page and try again, or play together on the website: ${OWN}`] };
async function noRooms() {
  if (App.rooms || App.net || !(window.claude && window.claude.use)) return;
  const own = await Promise.race([window.claude.use('user').then((u) => (u ? u.isOwner() : false)).catch(() => false), new Promise((r) => setTimeout(r, 4000, false))]); if (App.rooms) return;
  App.noRoom = own ? 'off' : 'link'; $('#joinBtn').hidden = false; if (App.screen === 'lobby') room(); if (dlg.open) openRooms();
}
const LINK = () => location.origin + location.pathname + '#' + App.net.code;
/** how the other devices are connected. A direct line is a lot quicker than the way over the servers */
function howText() {
  const n = App.net, r = n && (n.room || n.main); if (!n) return ''; if (App.guest) return n.state !== 'ok' ? 'Connecting' : !r.near ? 'Connected' : `${r.near() ? 'Connected directly' : 'Connected through a server, so a bit slower'} (${Math.round(n.rtt * 1000)} ms)`;
  const l = r.near ? [...n.links.keys()] : [], d = l.filter((id) => r.near(id)).length; return !l.length ? '' : d === l.length ? 'Connected directly' : d ? `${d} connected directly, ${l.length - d} through a server` : 'Connected through a server, so a bit slower';
}
setInterval(() => { const s = howText(); for (const e of $$('[data-how]')) if (e.textContent !== s) e.textContent = s; }, 1000);
function roomText() {
  if (App.noRoom && !App.net) return `<b>${NOROOM[App.noRoom][0]}</b><p>${NOROOM[App.noRoom][1]}</p>`;
  const n = App.net, web = !!(App.rooms && App.rooms.web); if (App.guest) return `<b>Room ${n.code}</b><p data-how>${howText()}</p>${directRow(true)}`;
  if (!n) return `<b>Other phones and computers</b><p>${web ? 'Friends play along on their own screen, wherever they are. Open a room and send them the link or the code.' : 'Friends play along on their own screen. Invite them by email first (with Share): a public link alone can\u2019t connect players.'}</p>${directRow()}<button class="btn quiet" data-act="room">Open a room</button>`;
  const k = App.slots.filter((s) => s.kind === 'net').length; if (n.state === 'bad') return '<b>No room right now</b><p>The connection did not work. Try again in a moment.</p><button class="btn quiet" data-act="room">Try again</button>';
  return `<b>${n.state === 'ok' ? 'Room is open' : 'Connecting'}</b><span class="code">${n.code}</span><p>${k ? `${k} ${k === 1 ? 'player is' : 'players are'} in on another device.` : web ? 'Send your friends the link. Or they open this page, tap Join a room and type the code.' : 'Open this page on the other device and choose Join a room. A friend needs your email invite for that.'}</p><p data-how>${howText()}</p><div class="two">${web ? '<button class="btn" data-act="link">Send the link</button>' : ''}<button class="btn quiet" data-act="shut">Close the room</button></div>${directRow()}`;
}
function room() { if (small()) { if (App.screen === 'lobby') phone(); return; } const r = $('#room'); r.hidden = !App.rooms && !App.net && !App.noRoom; if (!r.hidden) r.innerHTML = roomText(); }
/** the name other devices see for this room */
const sign = () => { if (App.net && !App.guest) { const m = App.slots.find((s) => s.kind === 'me'); App.net.sign(m ? m.name || INFO[m.c].name : '', App.slots.filter((s) => s.kind !== 'bot').length); } };
const roomFor = (code, host) => (App.rooms.open ? App.rooms.open(code, host, directOn()) : App.rooms);
/** a direct connection is quicker, but the devices get to know each other's internet address. It is on unless somebody turns it off */
const directOn = () => store.get('direct', true) !== false;
function directRow(join) { if (!(App.rooms && App.rooms.web)) return ''; const on = directOn(); return `<button type="button" class="sw" role="switch" aria-checked="${on}" data-act="direct"><i></i><span>Direct connection</span></button><p class="tiny">${!on ? 'Everything goes through a server. A bit slower, but nobody in the room gets your internet address.' : join ? 'Faster, but whoever opened the room could look up your internet address (IP). Only join people you know, or turn it off.' : 'Faster, but the others in your room could look up your internet address (IP). Only share the code with people you know, or turn it off.'}</p>`; }
function setDirect(on) { store.set('direct', on); const n = App.net, r = n && (n.room || n.main); if (r && r.direct) r.direct(on); room(); $('#joinDirect').innerHTML = directRow(true); const f = [...$$('[data-act=direct]')].find((b) => b.offsetParent); if (f) f.focus({ preventScroll: true }); }
/** this device always opens its room with the same four letters, so friends can keep them */
const myCode = () => { let c = store.get('code', ''); if (!/^[A-Z]{4}$/.test(c) || (App.open || []).some((q) => q.code === c)) { c = newCode(); store.set('code', c); } return c; };
function openRoom() {
  if (App.net) App.net.close(); if (!App.rooms) { App.net = null; noRooms(); room(); return; } const code = myCode(); App.away = new Map(); App.toks = new Map(); store.set('tab', TOK); store.set('hosting', Date.now());
  App.net = new Host(code, roomFor(code, true), {
    act: (dev, a) => { doAct(dev, a); }, state: () => { sign(); if (App.screen === 'lobby') room(); }, pulse: () => behind(),
    hello: (dev, tok) => { if (tok) { App.toks.set(dev, tok); const w = App.away.get(tok); if (w) { App.away.delete(tok); giveBack(dev, w); } } App.net.lobby(snap()); if (App.screen === 'game' && App.G) App.net.catchUp(App.G, App.startMsg); },
    gone: (dev) => { const l = App.slots.filter((s) => s.dev === dev), tok = App.toks.get(dev); if (tok && l.length) App.away.set(tok, { l, m: App.startMsg, i: l.map((s) => (App.order || []).indexOf(s.id)) }); if (App.screen === 'game' && App.G) l.forEach((s) => { const i = App.order.indexOf(s.id); if (i >= 0) App.G.drop(i); }); App.slots = App.slots.filter((s) => s.dev !== dev); if (l.length) toast((l[0].name || INFO[l[0].c].name) + ' left'); if (App.screen === 'lobby') lobby(); if (App.net) App.net.lobby(snap()); },
  }); room();
}
/** somebody lost the connection and is back: the same creature and the same points as before */
function giveBack(dev, w) {
  for (const s of w.l) { if (App.slots.length >= 8) { const b = App.slots.findIndex((q) => q.kind === 'bot'); if (b < 0) continue; App.slots.splice(b, 1); } s.dev = dev; if (taken(s.c)) s.c = nextC(s.c, 1, s.id, s.odd); const f = App.slots.findIndex((q) => q.kind === 'bot'); if (f < 0) App.slots.push(s); else App.slots.splice(f, 0, s); }
  if (App.screen === 'game' && App.G && w.m === App.startMsg) for (const i of w.i) if (i >= 0) { App.G.back(i); App.startMsg.dev[i] = dev; const r = App.remote.find((q) => q.i === i); if (r) r.dev = dev; }
  toast((w.l[0].name || INFO[w.l[0].c].name) + ' is back'); if (App.screen === 'lobby') lobby();
}
/** this page is open twice, and the room is in the other one now: give it up without a word, then friends go over there by themselves */
const holding = () => store.get('tab', TOK) === TOK;
function handOver() { if (!App.net || App.guest || holding()) return; const n = App.net, l = App.remote || []; App.net = null; n.close(true); if (App.screen === 'game' && App.G) for (const r of l) App.G.drop(r.i); App.remote = []; App.slots = App.slots.filter((s) => s.kind !== 'net'); if (App.screen === 'lobby') lobby(); toast('Your room is open in another tab now'); }
addEventListener('storage', handOver);
/** a room survives a reload of the page: it opens again with the same code, and everybody gets back in */
setInterval(() => { handOver(); if (App.net && !App.guest) store.set('hosting', Date.now()); }, 4000);
function openAgain() { const age = Date.now() - store.get('hosting', 0); if (App.net || App.guest || !App.rooms || age > 6e5 || (age < 9000 && !holding())) return; if (App.screen === 'home') openLobby(); if (small()) App.tab = 'room'; openRoom(); }
async function sendLink() { const url = LINK(), t = `Play No Paw's Land Party with me! Room ${App.net.code}`; try { if (glass && navigator.share) { await navigator.share({ title: "No Paw's Land Party", text: t, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(url); toast('Link copied. Send it to your friends'); } catch (e) { toast(url); } }
function leaveRoom() { if (App.net) { App.net.close(); if (!App.guest) store.set('hosting', 0); } App.net = null; if (App.guest) { App.guest = false; App.slots = []; App.G = null; } else App.slots = App.slots.filter((s) => s.kind !== 'net'); }
const dlg = $('#joinDlg'); function openJoin(code) { $('#joinErr').textContent = ''; $('#codeIn').value = code || ''; $('#joinGo').disabled = false; openRooms(); if (!dlg.open) dlg.showModal(); if (!code && (!App.open || !App.open.length)) $('#codeIn').focus(); }
dlg.addEventListener('close', () => { if (App.guest && App.net && !App.net.up) leaveRoom(); });
/** rooms that are open right now (only known inside Claude): one tap is enough */
function openRooms() { const no = App.noRoom && !App.rooms ? NOROOM[App.noRoom] : null; $('#joinDirect').innerHTML = no ? '' : directRow(true); $('#joinDlg h2').textContent = no ? no[0] : 'Join a room'; $('#codeIn').hidden = $('#joinGo').hidden = $('#joinErr').hidden = !!no; $('#joinNo').textContent = no ? 'Okay' : 'Never mind'; if (no) { $('#roomList').hidden = true; $('#roomHint').innerHTML = no[1]; return; }
  const b = $('#roomList'), l = App.open || []; b.innerHTML = l.map((q) => `<button type="button" class="btn paper" data-code="${q.code}">${esc(q.name || 'Somebody')}'s room<i>${q.code}</i></button>`).join(''); b.hidden = !l.length; $('#roomHint').textContent = App.rooms && App.rooms.web ? 'Type the four letters from the other screen.' : l.length ? 'Tap a room, or type its four letters.' : 'Open a room on the other device first. It shows up here by itself, or type its four letters.'; $('#joinBtn').textContent = l.length === 1 ? `Join ${l[0].name || 'the'}${l[0].name ? "'s" : ''} room` : 'Join a room'; }
$('#roomList').addEventListener('click', (e) => { const b = e.target.closest('[data-code]'); if (b) joinRoom(b.dataset.code); });
/** the other device may still be asleep or on its way: whoever typed a code waits until the room is there */
function joinRoom(code, back) {
  code = (code || '').toUpperCase().replace(/[^A-Z]/g, ''); if (code.length !== 4) { $('#joinErr').textContent = 'A code has four letters.'; return; } if (!App.rooms) { openRooms(); return; }
  if (App.net) App.net.close(); App.guest = true; App.slots = []; $('#joinErr').textContent = back ? `Lost the connection to room ${code}. You get back in as soon as it works again.` : 'Looking for the room'; $('#joinGo').disabled = true;
  const stop = (why) => { $('#joinGo').disabled = false; if (dlg.open) $('#joinErr').textContent = why; else toast(why); leaveRoom(); if (App.screen !== 'home') show('home'); };
  App.net = new Guest(code, roomFor(code, false), {
    ready: () => { $('#joinGo').disabled = false; if (dlg.open) dlg.close(); request({ k: 'add', src: mySrc(), name: store.get('name', ''), c: store.get('c', 'glama') }); show('lobby'); lobby(); }, lobby: (l) => { App.slots = l.slots; App.opts = l.opts; if (App.screen === 'lobby') lobby(); }, start: (m) => guestStart(m), end: () => { if (App.screen === 'game') { App.G = null; show('lobby'); lobby(); } },
    slow: () => { if (!back) $('#joinErr').textContent = `Room ${code} isn't there yet. It has to be open on the other screen. You get in as soon as it is.`; $('#joinGo').disabled = false; },
    gone: (bye) => { if (bye) { stop('The room was closed.'); return; } leaveRoom(); if (App.screen !== 'home') show('home'); openJoin(code); joinRoom(code, true); },
    fail: () => stop('The room can\u2019t be reached right now. Try again in a moment.'), off: () => { if (!back) $('#joinErr').textContent = 'The room servers can\u2019t be reached. Check your internet. It keeps trying by itself.'; $('#joinGo').disabled = false; }, state: () => { if (App.screen === 'lobby') room(); },
  });
}
$('#joinGo').addEventListener('click', () => joinRoom($('#codeIn').value)); $('#codeIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); joinRoom($('#codeIn').value); } }); $('#codeIn').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); sound.ui('key'); });

// ------------------------------------------------------------------ a match
function startMatch() {
  if (!App.slots.length) return; if (App.slots.length === 1) doAct('me', { k: 'bot' }); begin(fetchNext()); }
function begin(lv, kept) {
  App.last = lv; const seed = (Math.random() * 1e9) | 0; App.order = App.slots.map((s) => s.id); const players = App.slots.map((s) => ({ name: s.name || (s.kind === 'bot' ? 'Bot' : ''), c: s.c, bot: s.kind === 'bot', skill: s.skill })); App.local = App.slots.map((s, i) => (s.kind === 'me' ? { i, src: s.src } : null)).filter(Boolean); App.remote = App.slots.map((s, i) => (s.kind === 'net' ? { i, id: s.id, dev: s.dev } : null)).filter(Boolean);
  App.talk = store.get('voice', 0); App.G = new Game({ level: lv, players, goal: App.opts.goal, seed, talk: kept ? -1 : App.talk }); if (kept) App.G.resume(kept); App.startMsg = { level: lv, players, goal: App.opts.goal, seed, ids: App.order, dev: App.slots.map((s) => s.dev || '') }; if (App.net) App.net.start(App.startMsg, App.G); enter();
}
function guestStart(m) { App.G = App.net.game(m); App.order = m.ids; App.local = m.dev.map((d, i) => (d === App.net.me ? { i, src: (App.slots.find((s) => s.id === m.ids[i]) || {}).src || mySrc() } : null)).filter(Boolean); App.remote = []; enter(); }
function enter() {
  show('game'); $('#endPanel').hidden = true; App.paused = false; App.acc = 0; App.ended = false; App.hints = 0; if (!App.view) { App.view = new View($('#cv')); App.view.onLive = (n, x, L, vol = .8) => { if (App.screen === 'game') { const h = App.view.hear(x); if (h.vol > .2) sound.play(n, { rate: .92 + Math.random() * .16, vol: vol * h.vol, pan: h.pan }); } }; App.view.onPoint = (q) => sound.play(q.k === 'made' ? 'point' : 'point2', { rate: 1 + Math.random() * .1 }); } App.view.resize(); App.view.sc = null; App.view.setLevel(App.G.level); waitFor(App.G.level.id); App.mine = App.local.map((q) => q.i); inp.at = null; inp.clear(); if (document.activeElement) document.activeElement.blur();
}
/** the pictures of a place come when it is needed. Until then nobody moves */
function waitFor(id) { if (stageReady(id) || App.waits === id) return; App.waits = id; const l = $('#load'), b = $('.lb i'); l.hidden = false; l.style.opacity = 1; b.style.width = '6%'; loadStage(id).then(() => { App.waits = ''; l.style.opacity = 0; setTimeout(() => { l.hidden = true; }, 320); }); const t = setInterval(() => { if (l.hidden || stageReady(id)) return clearInterval(t); b.style.width = Math.min(94, parseFloat(b.style.width) + 7) + '%'; }, 160); }
/** the next place is fetched while everybody is still choosing */
function fetchNext() { let lv = App.opts.level; if (lv === 'any') { if (!App.next || App.next === App.last) { const l = LEVELS.filter((q) => q.id !== App.last); App.next = l[Math.floor(Math.random() * l.length)].id; } lv = App.next; } if (App.ahead !== lv) { App.ahead = lv; loadStage(lv); } return lv; }
function backToLobby() { if (App.net && !App.guest) App.net.stop(); App.G = null; if (App.guest) { show('lobby'); lobby(); return; } show('lobby'); lobby(); }
function pause(on) { const d = $('#pause'); if (on && App.screen === 'game') { sound.hush(); App.paused = !App.net; $('#volS').value = sound.vs; $('#volM').value = sound.vm; $('#giveupBtn').hidden = !(App.G && App.G.phase === 'run' && App.mine.length === 1); $('#sideBtn').hidden = !upright(); $('#sideBtn').textContent = turn.on ? 'Play upright' : 'Play sideways'; if (!d.open) d.showModal(); } else { App.paused = false; if (d.open) d.close(); } }
$('#pause').addEventListener('close', () => { App.paused = false; }); $('#volS').addEventListener('input', (e) => { sound.vol('s', +e.target.value); sound.ui('tap'); }); $('#volM').addEventListener('input', (e) => sound.vol('m', +e.target.value));
inp.onKey = (e) => { sound.unlock(); if (App.screen === 'game' && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); pause(!$('#pause').open); } if (App.screen === 'game' && App.ended && (e.code === 'Enter' || e.code === 'Space') && !App.guest && performance.now() - App.ended > 1500) startMatch(); if (App.screen === 'lobby' && e.code === 'Enter' && e.target === document.body && !App.guest) startMatch(); if (App.screen === 'game' && (e.code === 'KeyM' || e.code === 'Tab')) ACT.map(); };

// fingers and mouse on the picture: pick from the crate, drag the ghost
const cv = $('#cv'); const ptrPlayer = () => App.local && App.local.find((q) => q.src === 'touch' || q.src === 'k' || q.src === 'k1');
function spot([x, y, finger]) { const G = App.G, V = App.view; if (!G || !V || !ptrPlayer()) return null; if (G.phase === 'pick') return V.inCrate(x, y); if (G.phase !== 'place') return null; const w = V.panes.find((p) => p.i === ptrPlayer().i) || V.panes[0], q = V.toLevel(x, y, w); if (finger && w && w.cam) q[1] -= 58 / w.cam.s; return q; }
function point(e) { const [x, y] = local(e, cv); App.ptr = [x, y, e.pointerType !== 'mouse']; return spot(App.ptr); }
cv.addEventListener('pointerdown', (e) => { sound.unlock(); if (App.G && (App.G.phase === 'eye' || App.G.phase === 'intro')) { inp.tapJ = true; return; } if (App.G && App.G.phase === 'run' && App.mine.length === 1 && App.view) { App.view.watch(App.mine[0], 1); return; } const q = point(e); if (!q) return; if (e.pointerType === 'mouse') { inp.at = q; if (e.button === 2) inp.tapS = true; else inp.tapJ = true; return; } inp.at = q; if (App.G.phase === 'pick') inp.tapJ = true; else App.drag = e.pointerId; });
cv.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' && App.drag !== e.pointerId) return; const q = point(e); if (q) inp.at = q; }); for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { App.drag = null; App.ptr = null; }); cv.addEventListener('pointerleave', () => { App.ptr = null; });
cv.addEventListener('wheel', (e) => { if (App.G && App.G.phase === 'place') { e.preventDefault(); const n = performance.now(); if (n - (App.wh || 0) > 160) { App.wh = n; inp.tapS = true; } } }, { passive: false }); cv.addEventListener('contextmenu', (e) => e.preventDefault());
$('#turnBtn').addEventListener('click', () => { inp.tapS = true; }); $('#putBtn').addEventListener('click', () => { inp.tapJ = true; }); touchPad($('#pad'), inp);

const KEYS = { k: ['Arrow keys move your paw, Space grabs', 'Arrow keys move it, F turns it, Space puts it down', 'Arrow keys run, Space jumps, M shows the map'], touch: ['Tap what you want', 'Drag it where you want it', ''], pad: ['Stick moves your paw, A grabs', 'Stick moves it, X turns it, A puts it down', 'Stick runs, A jumps, Y shows the map'] };
const CLIMB = { k: 'On a wall: tap Space to climb, hold it to leap off', touch: 'On a wall: tap jump to climb, hold it to leap off', pad: 'On a wall: tap A to climb, hold it to leap off' };
function hintFor(G) {
  if (App.local.length !== 1) return ''; const s = App.local[0], kind = s.src.startsWith('pad') ? 'pad' : s.src, l = KEYS[kind] || KEYS.k, i = s.i, p = G.R && G.R.P[i];
  if (G.phase === 'run' && p && p.st === 0 && (App.hops || 0) < 6) { if (p.wl && !p.gr) App.wallT = G.R.t; if (App.wallT !== undefined && G.R.t >= App.wallT && G.R.t - App.wallT < 1.6) return CLIMB[kind] || CLIMB.k; }
  if (G.round !== 1) return ''; if (G.phase === 'pick') return G.hand[i] || G.t < .8 ? '' : l[0]; if (G.phase === 'place') return G.placed[i] ? '' : l[1]; if (G.phase === 'ready' || (G.phase === 'run' && p && G.R.t < 5 && p.st === 0)) return l[2]; return '';
}
/** whoever is out can look at the others: left and right */
function lookAround(G, q) { if (G.phase !== 'run' || !G.R) return; for (const l of App.local) { const p = G.R.P[l.i], x = Math.sign((q[l.i] || {}).x || 0); if (p && p.st !== 0 && x && x !== l.was) App.view.watch(l.i, x); l.was = x; } }
/** how much room the buttons need at the end of a match. A phone can make their text bigger, then they are taller, or one above the other */
function endRoom() { const e = $('#endPanel'), was = e.hidden; e.hidden = false; const h = e.querySelector('.acts').offsetHeight, b = parseFloat(getComputedStyle(e).bottom) || 18; e.hidden = was; return h ? h + b + 12 : 0; }
/** nobody but bots left in the run: a bit faster, after a moment */
const botsOnly = (G) => G.phase === 'run' && G.R && G.players.some((p) => !p.bot) && G.players.every((p, i) => p.bot || G.R.P[i].st !== 0) && G.R.P.some((p) => p.st === 0);
function gameFrame(dt) {
  const G = App.G, V = App.view; if (!G) return; if (!stageReady(G.level.id)) { waitFor(G.level.id); return; } if (!App.paused) {
    App.acc = Math.min(App.acc + dt * (!App.guest && botsOnly(G) && (App.alone = (App.alone || 0) + dt) > 3 ? 1.6 : 1), .12); if (!botsOnly(G)) App.alone = 0; if (App.ptr && inp.at && (App.drag != null || !App.ptr[2])) { const w = spot(App.ptr); if (w) inp.at = w; } while (App.acc >= DT) {
      App.acc -= DT; if (G.phase !== App.ph) { App.ph = G.phase; inp.at = null; } const run = G.phase === 'run' || G.phase === 'ready', q = []; for (const l of App.local) q[l.i] = inp.read(l.src, run); lookAround(G, q); if (App.surrender > 0 && App.local.length === 1) { App.surrender -= DT; q[App.local[0].i] = { x: 0, y: 1, d: true }; if (G.phase !== 'run') App.surrender = 0; } if (App.net && !App.guest) App.net.inputs(App.remote, q); G.tick(q); inp.clear(); if (App.net && !App.guest) App.net.tick(G);
      if (G.ev.length) { V.events(G, G.ev); for (const e of G.ev) { if (e.k === 'phase') { if (e.ph === 'eye' && G.say >= 0) { sound.talk(G.say, G.t); if (!App.guest) store.set('voice', App.talk + 1); } else sound.hush(); } const s = soundFor(e, G, App.mine); if (s) { const h = e.i !== undefined && App.mine.includes(e.i) ? { vol: 1, pan: 0 } : V.hear(e.x, e.y); if (h.vol > .14) sound.play(s[0], { ...s[1], vol: (s[1].vol === undefined ? 1 : s[1].vol) * h.vol, pan: h.pan }); } if (e.k === 'climb' && App.mine.includes(e.i)) App.hops = (App.hops || 0) + 1; if (e.k === 'ko' && App.mine.includes(e.i) && navigator.vibrate) navigator.vibrate(60); } G.ev.length = 0; }
    }
  }
  const tall = V.tall, pad = tall && !$('#pad').hidden ? 150 : tall && !$('#placeBtns').hidden ? 96 : 0, me = App.local[0]; if (G.phase === 'score' || G.phase === 'end') { const k = V.W + ' ' + V.H; if (App.endK !== k) { App.endK = k; App.below = endRoom(); } } V.frame(G, dt, { below: App.below, hint: hintFor(G), skip: !me ? '' : me.src === 'touch' ? 'Tap to skip' : me.src.startsWith('pad') ? 'A to skip' : 'Space to skip', mine: App.mine, pad, point: !!inp.at, calm, sub: App.mine.length !== 1 || !me ? '' : me.src === 'touch' ? 'Tap to watch somebody else' : me.src.startsWith('pad') ? 'Left and right: watch somebody else' : 'Arrow keys: watch somebody else' });
  $('#game').classList.toggle('dark', G.phase === 'eye'); $('#mapBtn').hidden = !(App.mine.length === 1 && (G.phase === 'place' || G.phase === 'run' || G.phase === 'ready')); $('#mapBtn').classList.toggle('on', !!(V.panes[0] && V.panes[0].map));
  const tch = App.local.find((q) => q.src === 'touch'), p = tch && G.R && G.R.P[tch.i]; $('#pad').hidden = !(tch && (G.phase === 'ready' || (G.phase === 'run' && p && p.st === 0))); $('#placeBtns').hidden = !(tch && G.phase === 'place' && !G.placed[tch.i] && G.hand[tch.i]); if (!$('#placeBtns').hidden) { $('#putBtn').classList.toggle('quiet', !G.cur[tch.i].ok); }
  const mood = G.phase === 'run' || G.phase === 'ready' ? 'run' : 'build'; sound.music(G.phase === 'end' ? 'win' : mood);
  if (G.phase === 'end' && !App.ended) { App.ended = performance.now(); $('#endPanel').hidden = false; $('#endPanel [data-act=again]').hidden = App.guest; $('#endPanel [data-act=tolobby]').hidden = App.guest; const w = G.players[G.rank[0]]; $('#endTitle').textContent = (w.name || INFO[w.c].name) + ' wins!'; sound.play(App.mine.includes(G.rank[0]) || !App.mine.length ? 'win' : 'lose'); } if (G.phase !== 'end' && App.ended) { App.ended = false; $('#endPanel').hidden = true; }
}

// ------------------------------------------------------------------ the clock
/** nothing is drawn at the moment: this page is in the background, or another window covers it. But others play here, so their news and a timer keep the match going */
let backT = 0, drawT = 0; function behind() { const t = performance.now(); if (t - drawT < 250 || App.screen !== 'game' || App.guest || !App.net || !App.G) return; const dt = (t - Math.max(backT, drawT)) / 1000; if (dt < .03) return; backT = t; gameFrame(Math.min(dt, .12)); }
setInterval(behind, 50);
let slow = 0, slowN = 0;                                          // on a slow device: fewer pixels and fewer sparks
function watch(dt) { const V = App.view; if (App.screen !== 'game' || !V || V.low || document.hidden || dt >= .1) return; slow += dt; if (++slowN < 90) return; if (slow / slowN > .025) { if (V.max > 1.5) V.max = 1.5; else V.low = true; V.resize(); } slow = slowN = 0; }
let lastT = 0, picT = 0; function loop(ts) { const dt = Math.max(0, Math.min(.1, (ts - Math.max(lastT, backT)) / 1000 || 0)); lastT = ts; drawT = performance.now(); watch(dt); inp.poll(); if (App.screen === 'home') demoFrame(dt); else if (App.screen === 'lobby') { lobbyPads(); peek(dt); picT += dt; if (picT > .06 && !calm) { picT = 0; picFrame(ts / 1000); } inp.clear(); } else gameFrame(dt); if (App.screen === 'game') { for (let i = 0; i < 4; i++) if (inp.edge[i] && inp.edge[i].map) { const l = App.local.find((q) => q.src === 'pad' + i), w = l && App.view.panes.find((q) => q.i === l.i); if (w) w.map = !w.map; } else if (inp.edge[i] && inp.edge[i].start) { if (App.ended && !App.guest && performance.now() - App.ended > 1200) startMatch(); else pause(!$('#pause').open); } else if (inp.edge[i] && inp.edge[i].a && $('#pause').open) pause(false); } drawT = performance.now(); requestAnimationFrame(loop); }
let rz = 0; onSeen(() => { turnIt(); clearTimeout(rz); rz = setTimeout(() => { if (demoView) demoView.resize(); if (App.view) App.view.resize(); if (App.screen === 'lobby' && (small() || App.was)) lobby(); }, 120); }); look(); document.addEventListener('visibilitychange', () => { sound.hide(document.hidden); if (demo) demo.drawn = ''; if (document.hidden && App.screen === 'game' && !App.net && App.G && App.G.phase === 'run') pause(true); });
document.documentElement.classList.toggle('quietly', !sound.on);

// a new version of this page may arrive while somebody plays: the lobby and the match are kept, and the match goes on with the round it was in
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => { const G = App.G, on = App.screen === 'game' && G && !App.guest && G.phase !== 'end' && Array.isArray(G.items); return App.guest || App.screen === 'home' ? {} : { slots: App.slots.filter((s) => s.kind !== 'net'), uid: App.uid, m: on && !App.slots.some((s) => s.kind === 'net') ? { level: G.level.id, items: G.items, scores: G.players.map((p) => p.score), round: G.round } : null }; });
function goOn(d) { if (!d || !Array.isArray(d.slots) || !d.slots.length) return; App.slots = d.slots; App.uid = d.uid || 99; if (d.m) { begin(d.m.level, d.m); toast('New version, same match'); } else { show('lobby'); lobby(); } }

(async () => {
  App.pads = padsWork(); $('#fullBtn').hidden = !document.fullscreenEnabled; page(); const bar = $('.lb i'); const first = LEVELS[Math.floor(Math.random() * LEVELS.length)]; App.first = first; await Promise.all([loadPieces(), loadStage(first.id), loadArt([...CREATURES, ...MOBS], 'img/c/', (a, b) => { bar.style.width = 6 + (94 * a) / b + '%'; }), Promise.race([loadFonts(), new Promise((r) => setTimeout(r, 4000))])]);
  startDemo(); requestAnimationFrame(loop); const l = $('#load'); l.style.opacity = 0; setTimeout(() => { l.hidden = true; }, 320); window.ready = true; setTimeout(noRooms, 9000); getRoom().then((r) => {
    if (!r) { noRooms(); return; } App.rooms = r; App.noRoom = ''; $('#joinBtn').hidden = $('#wayRoom').hidden = false; $('#tiny').textContent = '1 to 8 players: alone with bots, together on one screen, or everybody on their own device.';
    if (r.web) $('#wayRoom p').textContent = 'Friends play along from anywhere. Open a room and send them the link, or let them tap Join a room and type the code.'; else watchRooms(r, (l) => { App.open = l; openRooms(); }, () => { App.rooms = null; App.open = []; noRooms(); });
    const h = location.hash.slice(1); if (r.web && /^[A-Za-z]{4}$/.test(h)) { history.replaceState(null, '', location.pathname + location.search); openJoin(h.toUpperCase()); joinRoom(h); } else openAgain(); if (App.screen === 'lobby') room();
  }).catch(noRooms); if (hot && hot.ready) hot.ready(goOn); else goOn(hot && hot.data);
})();
