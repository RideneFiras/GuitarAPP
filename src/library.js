// Songs the person added. Kept on the device first, then with their account.
import { nameFrom, read, rootNote, shapeOf, simplify } from './shapes.js';
const KEY = 'again-songs', TINTS = ['#2b7870', '#a8453a', '#3d5a78', '#4d6b3f', '#5b4a66', '#8a6a2a'];
export const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export const save = (songs) => { try { localStorage.setItem(KEY, JSON.stringify(songs)); } catch { /* private mode */ } };
export function put(song) { const row = { removed: false, sheet: [], ...all()[song.id], ...song, updated_at: new Date().toISOString() }; save({ ...all(), [song.id]: row }); return row; }
export const mergeSongs = (mine, theirs) => { const out = { ...mine }; for (const r of theirs) if (!out[r.id] || Date.parse(r.updated_at) > Date.parse(out[r.id].updated_at)) out[r.id] = r; return out; };

/** Turns a saved row into something the neck can play: root notes, easy chords and the chords as written. */
export function playable(row) {
  const names = row.sheet.filter((n) => shapeOf(n)), on = +(/^capo:(\d+)$/.exec(row.sheet[0] ?? '')?.[1] ?? 0), up = (n) => { const c = read(n); return nameFrom(c.root + on, c.kind); }, base = { id: row.id, title: row.title, by: row.artist, cover: row.cover, url: row.url, bpm: 88, tint: TINTS[[...row.id].reduce((t, c) => t + c.charCodeAt(0), 0) % TINTS.length], mine: true };
  if (!names.length) return base; const easy = simplify(names), same = !easy.capo && easy.chords.every((c, i) => c === names[i]);
  return { ...base, capo: { chords: easy.capo + on, full: on }, notes: names.map((n) => ({ ...rootNote(up(n)), beats: 2 })), chords: easy.chords.map((chord) => ({ chord, beats: 2 })), ...(same ? {} : { full: names.map((chord) => ({ chord, beats: 2 })) }) };
}
export const list = () => Object.values(all()).filter((r) => !r.removed).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).map(playable);
