import { expect, test } from 'vitest';
import { audioAt, findSong, fitChart, fromChart, readChart, runs, sameSong } from './find.js';
import { RATE, transcribe } from './transcribe.js';
import { outline, playable } from './library.js';
import { shapeOf } from './shapes.js';
import { strumSound } from './phone.js';
test('chart spelling becomes chords that have a shape', () => {
  const want = { Fs7: 'F#7', 'Amin7/G': 'Am7', Eno3d: 'E5', 'Bsus4/Fs': 'Bsus4', 'A/Cs': 'A', Cadd13: 'C', Ebmaj7: 'Ebmaj7', Gminadd9: 'Gm', Csmin: 'C#m', Bb: 'Bb', D13: 'D7', Asus2: 'Asus2', E7sus4: 'Esus4', Bdim7: 'Bdim', Caug: 'Caug' };
  for (const [a, b] of Object.entries(want)) { expect(fromChart(a), a).toBe(b); expect(shapeOf(b), b).toBeTruthy(); }
});
test('a chart keeps its parts', () => expect(readChart('<intro_1> C G <verse_1> Amin F <chorus_1> C <verse_2> Amin <outro_1>')).toEqual(['§Intro', 'C', 'G', '§Verse 1', 'Am', 'F', '§Chorus', 'C', '§Verse 2', 'Am']));
test('only the same recording is accepted', () => {
  const want = { title: 'Zombie - Remastered 2018', artist: 'The Cranberries' }; expect(sameSong(want, { trackName: 'Zombie', artistName: 'The Cranberries' })).toBe(true); expect(sameSong(want, { trackName: 'Zombie', artistName: 'Bad Wolves' })).toBe(false);
  expect(sameSong(want, { trackName: 'Zombie Nation', artistName: 'The Cranberries' })).toBe(false); expect(sameSong({ title: 'أهواك', artist: 'Abdel Halim' }, { trackName: 'غيره', artistName: 'Abdel Halim' })).toBe(false);
});
const song = ['Am', 'F', 'C', 'G', 'Dm', 'Em', 'Am', 'E'], tape = (up = 0) => { const x = new Float32Array(RATE * 16); song.forEach((c, n) => [0, 0.5, 1, 1.5].forEach((d) => strumSound(shapeOf(c).frets.map((f) => (f === null ? null : f + up)), RATE, { seconds: 0.6, cents: 4 }).forEach((v, i) => { const at = Math.round((n * 2 + d) * RATE) + i; if (at < x.length) x[at] += v; }))); return x; };
test('chords and their moments are heard in a recording, and the capo is noticed', () => {
  const h = transcribe(tape()), r = runs(h), N = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']; expect(r.map(([, a, k]) => N[a] + k)).toEqual(song); r.forEach(([t], i) => expect(Math.abs(t - i * 2)).toBeLessThan(0.6));
  expect(fitChart(song, h).capo).toBe(0); expect(fitChart(song, transcribe(tape(2)))).toEqual({ capo: 2, fit: expect.any(Number) });
});
test('silence gives no crash', () => expect(runs(transcribe(new Float32Array(RATE * 5))).length).toBeLessThan(3));
test('a found song becomes three levels with an outline', () => {
  const s = playable({ id: 'sp:x', title: 'x', artist: 'y', sheet: ['capo:2', '§Verse', 'F#m', 'D', 'F#m', 'D', '§Chorus', 'A'] }, true); expect(s.full.length).toBe(5); expect(s.capo.full).toBe(2); expect(s.chords[4].part).toBe('Chorus');
  for (const k of ['chords', 'notes']) { const o = outline(s[k]); expect(o.map((p) => [p.part, p.chords.length, p.times])).toEqual([['Verse', 2, 2], ['Chorus', 1, 1]]); expect(s[k][o[1].from].part).toBe('Chorus'); }
  const first = s.notes.filter((n) => n.hold === s.chords[0].chord).slice(0, 4); expect(new Set(first.map((n) => n.string)).size).toBe(4);
});
test('a loop that stops early is still shown as a loop', () => expect(outline(['Em', 'C', 'G', 'Em', 'C', 'G', 'Em'].map((chord) => ({ chord, part: '' })))).toEqual([{ part: '', from: 0, chords: ['Em', 'C', 'G'], times: 2 }]));
test('without a capo nothing asks for one, and "as written" keeps the pitch of the recording', () => {
  const row = { id: 'sp:x', title: 'x', artist: 'y', sheet: ['capo:2', 'Am', 'G', 'C', 'F'] }, a = playable(row, true), b = playable(row, false); expect(a.capo.full).toBe(2); expect(b.capo).toEqual({ notes: 0, chords: 0, full: 0 }); expect(b.full.map((x) => x.chord)).toEqual(['Bm', 'A', 'D', 'G']);
  expect(b.wantsCapo && b.capoFree).toBe(true); expect(b.lower).toBeLessThanOrEqual(4); expect(playable({ ...row, sheet: ['G', 'C', 'D'] }, false).wantsCapo).toBe(false);
});

test('a source that does not answer is not taken for a missing song', async () => {
  const real = globalThis.fetch, empty = { ok: true, json: async () => ({ results: [], rows: [], data: [] }) }, down = { ok: false, status: 503 }, song = { id: 'sp:1WbhIxkn5ECsOwUm795iX1', title: 'x', artist: 'y' };
  const ask = (charts, apple) => { globalThis.fetch = async (u) => (String(u).includes('huggingface') ? charts : apple); return findSong(song); };
  try { await expect(ask(down, empty)).rejects.toThrow('busy'); await expect(ask(down, down)).rejects.toThrow('offline'); await expect(ask(empty, empty)).resolves.toBeNull(); } finally { globalThis.fetch = real; }
});

test('a song Apple does not have is looked for at Deezer, by its number', async () => {
  const real = globalThis.fetch, asked = []; globalThis.fetch = async (u) => { asked.push(String(u)); return { ok: true, json: async () => (String(u).startsWith('/api/deezer/search') ? { data: [{ id: 1, preview: 'p1', title: 'Glasshouse', artist: { name: 'Someone Else' } }, { id: 7, preview: 'p7', title: 'Glasshouse', artist: { name: 'The Quiet Arcade' } }] } : String(u).startsWith('/api/deezer/track') ? { preview: 'https://fresh' } : { results: [], rows: [] }) }; };
  try { await findSong({ id: 'sp:1WbhIxkn5ECsOwUm795iX1', title: 'Glasshouse', artist: 'The Quiet Arcade' }).catch(() => {}); expect(asked).toContain('/api/deezer/track/7'); expect(asked.at(-1)).toBe('https://fresh'); expect(await audioAt('https://a/b.m4a')).toBe('https://a/b.m4a'); } finally { globalThis.fetch = real; }
});

test('packed charts come out as they went in, from the row their ID leads to', async () => {
  const { deflateRawSync } = await import('node:zlib'), { shelfOf, unpackShelf, SHELVES } = await import('./shelf.js'), a = '1WbhIxkn5ECsOwUm795iX1', b = '3iVcZ5G6tvkXZkZKlMpIUs';
  const m = await unpackShelf(deflateRawSync(`${a} <verse_1> C G Amin F\n${a} D A\n${b} E B`).toString('base64')); expect([...m]).toEqual([[a, ['<verse_1> C G Amin F', 'D A']], [b, ['E B']]]);
  expect(shelfOf(a)).toBe(shelfOf(a)); expect(shelfOf(b)).not.toBe(shelfOf(a)); expect(shelfOf(b)).toBeLessThan(SHELVES);
});
