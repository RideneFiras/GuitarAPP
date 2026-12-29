// Real guitar parts: unpacking them for the neck, and the list of songs that have one. The list is private to accounts allowed to read it.
import * as account from './account.js';
import { plain } from './find.js';
const OPEN = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 }, NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SETS = { '0,7': '5', '0,4,7': '', '0,3,7': 'm', '0,4,7,10': '7', '0,3,7,10': 'm7', '0,4,7,11': 'maj7', '0,5,7': 'sus4', '0,2,7': 'sus2', '0,2,4,7': 'add9', '0,3,6': 'dim', '0,4,10': '7', '0,3,10': 'm7', '0,4,11': 'maj7', '0,4,8': 'aug' };
/** What to call notes played together: a chord name if they make one, else the notes. */
export function nameTogether(midi) {
  const low = Math.min(...midi) % 12, pcs = [...new Set(midi.map((m) => m % 12))]; if (pcs.length === 1) return NOTE[low];
  for (const root of [low, ...pcs]) { const k = SETS[pcs.map((p) => (p - root + 12) % 12).sort((a, b) => a - b).join()]; if (k !== undefined) return NOTE[root] + k; } return pcs.length === 2 ? pcs.map((p) => NOTE[p]).join(' ') : NOTE[low];
}
/** Which finger goes where, when the first finger sits at fret `hand`. */
export function fingersFor(at, hand) {
  const on = at.filter((x) => x[1]).sort((a, b) => a[1] - b[1] || b[0] - a[0]), out = {}; if (on.length < 2) { on.forEach(([s, f]) => (out[s] = Math.min(4, Math.max(1, f - hand + 1)))); return out; }
  const low = on[0][1], barre = on.filter((x) => x[1] === low).length > 1 && on.length > 2; let last = 0; for (const [s, f] of on) { last = barre && f === low ? 1 : Math.min(4, Math.max(last + 1, f - low + 1)); out[s] = last; } return out;
}
/** A stored part -> { steps, main: [from, to], sections: [{ name, from, to, times }] }. */
export function unpack(p) {
  const raw = p.tab.split(' ').map((w) => { const [d, n] = w.split(':'); return { beats: +d / 12, at: n.split(',').map((x) => [+x[0], +x.slice(1)]) }; }), midi = ([s, f]) => OPEN[s] + f; let hand = Math.min(...raw.slice(0, 8).flatMap((r) => r.at.map((x) => x[1])).filter(Boolean)); if (hand === Infinity) hand = 1;
  const steps = raw.map(({ beats, at }, i) => {
    const on = at.map((x) => x[1]).filter(Boolean); if (on.length) { if (Math.min(...on) < hand) hand = Math.min(...on); else if (Math.max(...on) > hand + 3) hand = on.length > 1 ? Math.min(...on) : on[0] - 3; } const f = fingersFor(at, hand);
    if (at.length === 1) { const near = new Set(raw.slice(Math.max(0, i - 6), i + 7).flatMap((r) => r.at.map(midi))), m = midi(at[0]); [-2, -1, 1, 2].forEach((k) => near.add(m + k)); near.add(m); return { riff: true, string: at[0][0], fret: at[0][1], finger: f[at[0][0]] ?? 0, hand, beats, among: [...near] }; }
    const frets = new Array(6).fill(null), fingers = new Array(6).fill(0); at.forEach(([s, x]) => { frets[6 - s] = x; fingers[6 - s] = f[s] ?? 0; }); return { riff: true, chord: nameTogether(at.map(midi)), id: '#' + frets.map((x) => x ?? 'x').join('.'), grip: { frets, fingers }, hand, beats };
  });
  const cuts = p.cuts.split(',').map(Number), main = p.riff.split(',').map(Number), seen = new Map(), sections = [{ name: 'Main riff', from: main[0], to: main[1], times: 1 }];
  cuts.forEach((from, i) => { const to = cuts[i + 1] ?? raw.length, id = raw.slice(from, to).map((r) => r.at.join('.')).join(' '); if (seen.has(id)) return seen.get(id).times++; const s = { name: `Bars ${i * 8 + 1} to ${i * 8 + 8}`, from, to, times: 1 }; seen.set(id, s); sections.push(s); });
  return { steps, main, sections };
}
/** Is the part in the key of the recording? `times` are the chords heard in it. True, false, or null when there is nothing to compare. */
export function inKey(colour, times) {
  if (!times?.length) return null; const v = new Array(12).fill(0), c = colour.split(',').map(Number); times.forEach(([t, root, kind], i) => { const d = (times[i + 1]?.[0] ?? 30) - t; for (const x of [0, kind[0] === 'm' && kind !== 'maj7' ? 3 : 4, 7]) v[(root + x) % 12] += d; });
  const mean = (a) => a.reduce((s, x) => s + x, 0) / 12, ma = mean(c), mb = mean(v), fit = (up) => { let x = 0, y = 0, z = 0; for (let i = 0; i < 12; i++) { const a = c[i] - ma, b = v[(i + up) % 12] - mb; x += a * b; y += a * a; z += b * b; } return x / (Math.sqrt(y * z) || 1); };
  return fit(0) > 0.6 || (fit(0) > 0.4 && [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].every((u) => fit(u) < fit(0)));
}

// ---- The list ------------------------------------------------------------
export const LEVEL = ['', 'Easy', 'Medium', 'Hard']; const BOX = 'again-parts', DAY = 864e5; let rows = [], byTitle = new Map();
function take(list) { rows = list.map(([id, artist, title, genre, level]) => ({ id, artist, title, genre, level, a: plain(artist), t: plain(title) })); byTitle = new Map(); for (const r of rows) byTitle.set(r.t, [...(byTitle.get(r.t) ?? []), r]); }
export const count = () => rows.length;
/** Loads the list, from the phone when it is less than a day old. Accounts that may not read it get an empty one. */
export async function load() {
  if (!account.me()) return 0; const box = await globalThis.caches?.open(BOX).catch(() => null), old = await box?.match('/list').then((r) => r?.json()).catch(() => null); if (old) take(old.rows); if (old && Date.now() - old.t < DAY) return rows.length;
  try { const fresh = await account.partsIndex(); take(fresh); await box?.put('/list', new Response(JSON.stringify({ t: Date.now(), rows: fresh }))); } catch (e) { if (!old) throw e; } return rows.length;
}
export async function forget() { rows = []; byTitle = new Map(); await globalThis.caches?.delete(BOX).catch(() => {}); }
export const genres = () => [...rows.reduce((m, r) => m.set(r.genre, (m.get(r.genre) ?? 0) + 1), new Map())].map(([name, n]) => ({ name, n })).sort((a, b) => (a.name === 'Other') - (b.name === 'Other') || b.n - a.n);
const people = (some) => [...some.reduce((m, r) => m.set(r.artist, (m.get(r.artist) ?? 0) + 1), new Map())].map(([name, n]) => ({ name, n }));
/** Artists of a genre, the ones with most songs first. */
export const artists = (genre, level = 0) => people(rows.filter((r) => r.genre === genre && (!level || r.level === level))).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
export const songsBy = (artist, level = 0) => rows.filter((r) => r.artist === artist && (!level || r.level === level));
/** { artists, songs } for what was typed. Every word has to be there, in the artist or the title. */
export function search(q, most = 60) {
  const words = q.split(/\s+/).map(plain).filter(Boolean), whole = words.join(''); if (!whole) return { artists: [], songs: [] }; const rank = (r) => (r.t === whole ? 0 : r.a === whole ? 1 : r.t.startsWith(whole) ? 2 : r.a.startsWith(whole) ? 3 : 4);
  return { artists: people(rows.filter((r) => words.every((w) => r.a.includes(w)))).sort((a, b) => b.n - a.n).slice(0, 5), songs: rows.filter((r) => words.every((w) => r.a.includes(w) || r.t.includes(w))).sort((a, b) => rank(a) - rank(b)).slice(0, most) };
}
export const byId = (id) => rows.find((r) => r.id === id);
/** The part for a song from Spotify, if there is one. */
export function match({ title, artist }) { const by = artist.split(',').map(plain).filter(Boolean), bare = (x) => x.replace(/^the/, ''); return (byTitle.get(plain(title)) ?? []).find((r) => by.some((b) => bare(b) === bare(r.a) || (r.a.length > 4 && b.includes(r.a)) || (b.length > 4 && r.a.includes(b)))); }
export const fetchPart = (id) => account.part(id);
