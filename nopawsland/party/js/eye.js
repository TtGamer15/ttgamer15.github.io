// When a match starts it gets dark, a round yellow light goes on, and somebody says something. Once: it does not come back between the runs.
import { LINES } from './voice.js?v=ac7b2159';
const STORY = 6, WORDS = LINES.length - STORY, MIX = [0, 2, 1, 3];
/** what is said before the n-th match on this device: first the longer lines, in order. After that a laugh or a word most of the time, and a piece of the story every third match */
export const lineAt = (n) => { if (n < STORY) return n; const m = n - STORY, k = Math.floor(m / 3); return m % 3 === 2 ? k % STORY : STORY + MIX[(m - k) % WORDS]; };
export const BEFORE = 1.2, AFTER = .35;                         // seconds of dark before he starts, and after the last echo
export const lineTime = (i) => BEFORE + LINES[i].len + AFTER;
export const textOf = (i) => LINES[i].text;
/** how loud he is, t seconds after he started: 0 to 1 */
export const loud = (i, t) => { const e = LINES[i].env, k = t * 25; if (k < 0 || k >= e.length - 1) return 0; const a = Math.floor(k); return (+e[a] + (+e[a + 1] - +e[a]) * (k - a)) / 9; };
/** how many letters of the line are out by now. They only come while he is talking */
const sums = LINES.map(({ env }) => { let s = 0; return [...env].map((v) => (s += +v > 1 ? 1 : 0)); });
export const said = (i, t) => { const s = sums[i], n = LINES[i].text.length, k = Math.floor(t * 25); return k < 0 ? 0 : k >= s.length ? n : Math.ceil((n * s[k]) / (s[s.length - 1] || 1)); };
