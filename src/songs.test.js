import { expect, test } from 'vitest';
import { CHORDS, SONGS, levelsOf } from './songs.js';
import { OPEN } from './audio.js';

const midi = (n) => OPEN[n.string] + n.fret;
const triads = { Am: [9, 0, 4], C: [0, 4, 7], D: [2, 6, 9], E: [4, 8, 11], F: [5, 9, 0], G: [7, 11, 2] };

test('every song has a playable level inside the first four frets', () => {
  for (const s of SONGS) {
    expect(levelsOf(s).length).toBeGreaterThan(0);
    for (const n of s.notes ?? []) { expect(n.fret).toBeLessThanOrEqual(4); expect(n.beats).toBeGreaterThan(0); }
    for (const c of s.chords ?? []) expect(CHORDS[c.chord]).toBeDefined();
  }
});
test('chord shapes contain exactly the notes of the chord', () => {
  for (const [name, c] of Object.entries(CHORDS)) {
    const pcs = new Set(c.frets.flatMap((f, i) => (f === null ? [] : [(OPEN[6 - i] + f) % 12])));
    expect([...pcs].sort(), name).toEqual([...triads[name]].sort());
    c.frets.forEach((f, i) => expect(!!f, `${name} string ${6 - i}`).toBe(!!c.fingers[i]));
  }
});
test('Ode to Joy has the right pitches and fills 8 bars of 4', () => {
  const o = SONGS[0].notes;
  expect(o.slice(0, 15).map(midi)).toEqual([64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62]);
  expect(o.reduce((a, n) => a + n.beats, 0)).toBe(32);
});
test('songs in three fill whole bars after their pickup', () => {
  for (const id of ['grace', 'green']) { const b = SONGS.find((s) => s.id === id).notes.reduce((a, n) => a + n.beats, 0); expect(b % 3, id).toBe(1); }
});
