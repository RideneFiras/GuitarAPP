import { expect, test } from 'vitest';
import { read, readSheet, rootNote, shapeOf, simplify, nameFrom } from './shapes.js';
const OPEN = [40, 45, 50, 55, 59, 64], NOTES = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7], 5: [0, 7], add9: [0, 2, 4, 7], dim: [0, 3, 6], aug: [0, 4, 8] };
test('every shape plays exactly the notes of its chord, and can be reached by a hand', () => {
  for (const [kind, notes] of Object.entries(NOTES)) for (let root = 0; root < 12; root++) {
    const name = nameFrom(root, kind), { frets, fingers } = shapeOf(name), got = [...new Set(frets.flatMap((f, i) => (f === null ? [] : [(OPEN[i] + f - root + 120) % 12])))].sort((a, b) => a - b);
    const need = notes, extra = got.filter((n) => !need.includes(n)), missing = need.filter((n) => !got.includes(n) && n !== 7); expect({ name, extra, missing }).toEqual({ name, extra: [], missing: [] });
    const held = frets.filter((f) => f > 0); expect(Math.max(...held) - Math.min(...held), name).toBeLessThanOrEqual(4); expect(Math.max(...held), name).toBeLessThanOrEqual(15);
    frets.forEach((f, i) => expect(f > 0, `${name} finger ${i}`).toBe(fingers[i] > 0)); expect(fingers).toHaveLength(6);
  }
});
test('names are read, words are not', () => { expect(['Am', 'F#m7', 'Bb', 'G/B', 'Cadd9', 'Dsus4', 'Ebmaj7'].every(read)).toBe(true); expect(['Hello', 'Amazing', 'H', 'am', 'Chorus', 'Gone'].some((w) => read(w))).toBe(false); });
test('reads chords above words, and drops the words', () => {
  const t = 'My Song\nCapo: 2nd fret\n\n[Verse 1]\nG            D/F#      Em7\nsome words that I made up here\n  C      G\nA line starting with a word\n\n[Chorus]\n| Am | F | C G | x2\ne|---0---1---3---|\n';
  expect(readSheet(t)).toEqual({ capo: 2, chords: ['G', 'D', 'Em7', 'C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'] });
});
test('reads inline chords and plain lists', () => { expect(readSheet('[Am]la la [F]la [C/G]la').chords).toEqual(['Am', 'F', 'C']); expect(readSheet('Am - F - C - G').chords).toEqual(['Am', 'F', 'C', 'G']); expect(readSheet('just some words\nand more').chords).toEqual([]); });
test('easy version avoids barre chords and keeps the pitch with a capo', () => {
  const e = simplify(['F#m', 'D', 'A', 'E']); expect(e.chords.every((c) => ['Am', 'Em', 'Dm', 'C', 'D', 'E', 'F', 'G', 'A'].includes(c))).toBe(true); expect((read(e.chords[0]).root + e.capo) % 12).toBe(6);
  expect(simplify(['G', 'D', 'Em', 'C'])).toEqual({ capo: 0, chords: ['G', 'D', 'Em', 'C'] });
});
test('root notes are the right pitch', () => { for (let r = 0; r < 12; r++) { const n = rootNote(nameFrom(r, '')); expect(([40, 45, 50][6 - n.string] + n.fret) % 12).toBe(r); expect(n.fret).toBeLessThan(5); } });
