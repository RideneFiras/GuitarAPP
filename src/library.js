// Songs the person added. Kept on the device first, then with their account.
import { nameFrom, read, shapeOf, simplify } from './shapes.js';
import { unpack } from './parts.js';
const KEY = 'again-songs', TINTS = ['#2b7870', '#a8453a', '#3d5a78', '#4d6b3f', '#5b4a66', '#8a6a2a'];
const CAPO = 'again-no-capo'; export const hasCapo = () => { try { return localStorage.getItem(CAPO) !== '1'; } catch { return true; } }, haveCapo = (yes) => (yes ? localStorage.removeItem(CAPO) : localStorage.setItem(CAPO, '1'));
export const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export const save = (songs) => { try { localStorage.setItem(KEY, JSON.stringify(songs)); } catch { /* private mode */ } };
export function put(song) { const row = { removed: false, sheet: [], ...all()[song.id], ...song, updated_at: new Date().toISOString() }; save({ ...all(), [song.id]: row }); return row; }
/** Remembers something found out about a song, without making it count as a change by the player. */
export function tuck(id, found) { const s = all()[id]; if (!s) return null; const row = { ...s, ...found }; save({ ...all(), [id]: row }); return row; }
export const mergeSongs = (mine, theirs) => { const out = { ...mine }; for (const r of theirs) if (!out[r.id] || Date.parse(r.updated_at) > Date.parse(out[r.id].updated_at)) out[r.id] = { ...out[r.id], ...r }; return out; };

/** Bass note, then the three high strings, with the chord held down. */
const picked = (chord, part) => { const { frets, fingers } = shapeOf(chord), low = frets.findIndex((f) => f !== null); return [...new Set([low, 3, 4, 5])].filter((i) => frets[i] !== null).map((i, k) => ({ string: 6 - i, fret: frets[i], finger: fingers[i], hold: chord, first: !k, beats: 0.5, part })); };
/**
 * Turns a saved row into something the neck can play: picking, easy chords and the chords as written.
 * A sheet is a list of chord names; 'capo:2', '§Chorus' (a part starts) and '~' (worked out by listening) are notes in between.
 */
export function playable(row, withCapo = hasCapo()) {
  const base = { id: row.id, title: row.title, by: row.artist, cover: row.cover, url: row.url, bpm: 88, tint: TINTS[[...row.id].reduce((t, c) => t + c.charCodeAt(0), 0) % TINTS.length], mine: true, preview: row.preview, times: row.times, heard: row.sheet[0] === '~' };
  if (row.part?.tab) { const p = unpack(row.part); Object.assign(base, { riff: p.steps, main: p.main, sections: p.sections, riffBpm: row.part.bpm, down: row.part.down }); } else if (row.part?.off) base.offKey = true;
  let on = 0, part = ''; const all = []; for (const n of row.sheet) { const c = /^capo:(\d+)$/.exec(n); if (c) on = +c[1]; else if (n[0] === '§') part = n.slice(1); else if (shapeOf(n)) all.push({ chord: n, part }); }
  if (!all.length) return base; const wants = !!on || simplify(all.map((a) => a.chord)).capo > 0; // could a capo be used here at all?
  if (!withCapo && on) { all.forEach((a) => { const c = read(a.chord); a.chord = nameFrom(c.root + on, c.kind); }); on = 0; } // as written, at the recording's pitch
  const names = all.map((a) => a.chord), easy = simplify(names, withCapo ? 7 : 4), lower = withCapo ? 0 : easy.capo; easy.capo -= lower; const same = !easy.capo && !lower && easy.chords.every((c, i) => c === names[i]);
  return { ...base, wantsCapo: wants, capoFree: !withCapo && wants, lower, capo: { notes: easy.capo + on, chords: easy.capo + on, full: on }, notes: easy.chords.flatMap((c, i) => picked(c, all[i].part)), chords: easy.chords.map((chord, i) => ({ chord, beats: 2, part: all[i].part })), ...(same ? {} : { full: all.map((a) => ({ ...a, beats: 2 })) }) };
}
/** The song at a glance: [{ part, from, chords, times }], with a repeated run of chords shown once, even if the last round stops early. */
export function outline(steps) {
  const out = []; steps.forEach((s, i) => { if (s.hold && !s.first) return; const name = s.hold ?? s.chord, l = out.at(-1); if (!l || l.part !== s.part) out.push({ part: s.part, from: i, chords: [name] }); else l.chords.push(name); });
  return out.map(({ part, from, chords }) => { for (let n = 1; n <= chords.length / 2; n++) if (chords.every((c, i) => c === chords[i % n])) return { part, from, chords: chords.slice(0, n), times: Math.round(chords.length / n) }; return { part, from, chords, times: 1 }; });
}
export const list = () => Object.values(all()).filter((r) => !r.removed).sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).map(playable);
