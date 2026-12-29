// Finds out how a song goes, without asking the player anything. Two sources, used together:
//  1. Chordonomicon, an open collection of chord charts that can be looked up by Spotify ID.
//  2. The song's public 30-second preview, which the app listens to on the device (see transcribe.js).
import { nameFrom, read } from './shapes.js';
import { RATE } from './transcribe.js';
const HOSTS = ['Musictheory94/Chordonomicon', 'avgtrash/Chordonomicon'], mod = (n) => ((n % 12) + 12) % 12;
const quick = async (url, ms) => { const r = await fetch(url, { signal: AbortSignal.timeout?.(ms) }); if (!r.ok) throw new Error('answer ' + r.status); return r; };

// 'Fs7' -> 'F#7', 'Amin7/G' -> 'Am7', 'Eno3d' -> 'E5'
export function fromChart(token) {
  const m = /^([A-G])(s(?!us)|b)?([^/]*)/.exec(token); if (!m) return null; const q = m[3];
  const kind = q === 'no3d' ? '5' : /^dim|^min7b5/.test(q) ? 'dim' : /^aug/.test(q) ? 'aug' : /^min(7|9|11|13)/.test(q) ? 'm7' : /^min/.test(q) ? 'm' : /^maj/.test(q) ? 'maj7' : /sus2/.test(q) ? 'sus2' : /sus/.test(q) ? 'sus4' : /^add9/.test(q) ? 'add9' : /^(7|9|11|13)/.test(q) ? '7' : '';
  const c = read(m[1] + (m[2] === 's' ? '#' : m[2] ?? '')); return nameFrom(c.root, kind);
}
const PART = { intro: 'Intro', verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', outro: 'Outro', interlude: 'Interlude', instrumental: 'Instrumental', solo: 'Solo' };
/** '<verse_1> C G' -> ['§Verse 1', 'C', 'G']; the number is left out when there is only one of a kind. */
export function readChart(text) {
  const last = {}; for (const [, k, n] of text.matchAll(/<([a-z-]+)_(\d+)>/g)) last[k] = Math.max(last[k] ?? 0, +n); const out = [];
  for (const w of text.split(/\s+/)) { const p = /^<([a-z-]+)_(\d+)>$/.exec(w); if (p) { if (out.at(-1)?.[0] === '§') out.pop(); out.push(`§${PART[p[1]] ?? 'Part'}${last[p[1]] > 1 ? ' ' + p[2] : ''}`); } else { const c = fromChart(w); if (c) out.push(c); } }
  if (out.at(-1)?.[0] === '§') out.pop(); return out.slice(0, 500);
}
async function charts(ids) {
  const where = ids.filter((i) => /^[A-Za-z0-9]{10,40}$/.test(i)).map((i) => `"spotify_song_id"='${i}'`).join(' OR '); if (!where) return []; let failed;
  for (const dataset of HOSTS) try { const j = await (await quick('https://datasets-server.huggingface.co/filter?' + new URLSearchParams({ dataset, config: 'default', split: 'train', where, length: 20 }), 9000)).json(); return j.rows.map((r) => readChart(r.row.chords ?? '')).filter((c) => c.length > 3); } catch (e) { failed = e; } throw failed;
}
export const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s[-–(\[].*$/, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');
/** The recording's preview, only if title and artist really match. */
export function sameSong(want, got) { const a = plain(want.title), b = plain(got.trackName ?? ''), by = want.artist.split(',').map(plain).filter(Boolean), other = plain(got.artistName ?? ''); return !!a && a === b && by.some((x) => other.includes(x) || x.includes(other)) && !/karaoke|tribute|made famous/i.test(`${got.trackName} ${got.collectionName ?? ''}`); }
async function preview(song) {
  const term = `${song.title.replace(/\s[-–(\[].*$/, '')} ${song.artist.split(',')[0]}`, j = await (await quick('https://itunes.apple.com/search?' + new URLSearchParams({ term, media: 'music', entity: 'song', limit: 15 }), 8000)).json();
  const hit = j.results.filter((r) => r.previewUrl && sameSong(song, r)).sort((a, b) => /live|remix|acoustic/i.test(a.trackName + a.collectionName) - /live|remix|acoustic/i.test(b.trackName + b.collectionName))[0]; return hit && { audio: hit.previewUrl, page: hit.trackViewUrl, cover: hit.artworkUrl100?.replace('100x100', '300x300') };
}
/** One channel at RATE, from a buffer at 4 x RATE. */
function shrink(b) {
  const n = 32, h = Array.from({ length: 2 * n + 1 }, (_, i) => { const x = i - n, s = x ? Math.sin(Math.PI * x * 0.23) / (Math.PI * x) : 0.23; return s * (0.5 + 0.5 * Math.cos((Math.PI * x) / n)); }), ch = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c)), out = new Float32Array(Math.floor(b.length / 4));
  for (let i = 0; i < out.length; i++) { let s = 0; for (let k = -n; k <= n; k++) { const j = i * 4 + k; if (j >= 0 && j < b.length) for (const c of ch) s += c[j] * h[k + n]; } out[i] = s / ch.length; } return out;
}
async function hearIt(url) {
  const bytes = await (await quick(url, 12000)).arrayBuffer(), O = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext, x = shrink(await new O(1, 1, RATE * 4).decodeAudioData(bytes));
  const w = new Worker(new URL('./transcribe.worker.js', import.meta.url), { type: 'module' }); try { return await new Promise((done, fail) => { const t = setTimeout(() => fail(new Error('slow')), 25000); w.onmessage = (e) => { clearTimeout(t); e.data.ok ? done(e.data.ok) : fail(new Error(e.data.error)); }; w.onerror = () => { clearTimeout(t); fail(new Error('worker')); }; w.postMessage(x, [x.buffer]); }); } finally { w.terminate(); }
}
/** Beats -> [[seconds, root, kind]], one entry per chord change; changes of a single quick beat are mishearings. */
export function runs(h) {
  const out = []; for (const b of h.beats) { const l = out.at(-1); if (l && l.root === b.root && l.kind === b.kind) l.n++; else out.push({ t: b.t, root: b.root, kind: b.kind, n: 1 }); }
  const least = h.bpm > 80 ? 2 : 1, keep = []; for (const r of out) { const l = keep.at(-1); if (r.n < least && l) continue; if (l && l.root === r.root && l.kind === r.kind) continue; keep.push(r); } return keep.map((r) => [Math.round(r.t * 100) / 100, r.root, r.kind]);
}
/** How well a chart fits what was heard, for every capo position: { capo, fit }. */
export function fitChart(names, h) {
  const real = new Set(names.map(read).filter(Boolean).map((c) => c.root + (['m', 'm7', 'dim'].includes(c.kind) ? 'm' : ''))), at = (s) => h.beats.filter((b) => real.has(mod(b.root - s) + b.kind)).length / (h.beats.length || 1);
  const none = at(0), best = [1, 2, 3, 4, 5, 6, 7].map((capo) => ({ capo, fit: at(capo) })).sort((a, b) => b.fit - a.fit || a.capo - b.capo)[0]; return best.fit > none + 0.25 && best.fit > 0.75 ? best : { capo: 0, fit: none };
}
/**
 * song: { id: 'sp:...', title, artist }. `others()` may return more Spotify IDs of the same song. `say(step)` reports progress.
 * Returns { sheet, times, preview } or null when nothing is known; throws when nothing was found but a source could not be reached ('busy' for one, 'offline' for both).
 */
export async function findSong(song, { others = async () => [], say = () => {} } = {}) {
  const id = song.id.replace(/^sp:/, ''); let broken = 0;
  const chart = charts([id]).then(async (c) => (c.length ? c : charts((await others()).filter((x) => x !== id)))).catch(() => (broken++, []));
  const heard = preview(song).then(async (p) => { if (!p) return null; say('Listening to it'); return { ...p, ...(await hearIt(p.audio)) }; }).catch(() => (broken++, null));
  const [found, h] = await Promise.all([chart, heard]); if (!found.length && !h?.beats.length) { if (broken) throw new Error(broken === 2 ? 'offline' : 'busy'); return null; }
  const times = h ? runs(h) : null, extra = { times, preview: h ? { audio: h.audio, page: h.page } : null, ...(h?.cover && { cover: h.cover }) };
  if (found.length) { const all = found.map((c) => ({ c, ...(h ? fitChart(c.filter((n) => n[0] !== '§'), h) : { capo: 0, fit: 0 }) })).sort((a, b) => b.fit - a.fit || b.c.length - a.c.length)[0]; return { ...extra, sheet: [...(all.capo ? [`capo:${all.capo}`] : []), ...all.c] }; }
  if (times.length < 1) return null; return { ...extra, sheet: ['~', ...times.map(([, r, k]) => nameFrom(r, k))] };
}
