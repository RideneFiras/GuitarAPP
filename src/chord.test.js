import { beforeEach, describe, expect, test } from 'vitest';
import { CHORDS } from './songs.js';
import { findChord, WINDOW } from './chord.js';
import { shapeOf } from './shapes.js';
import { phone, strumSound } from './phone.js';
import { ready } from './listen.js';
await ready; // hear with the Rust ear, as the app does
const SR = 48000;
beforeEach(() => { let a = 7; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }); // repeatable
/** What the app has heard `after` seconds into a strum. */
const heard = (frets, after, o) => { const all = phone(strumSound(frets, SR, o), SR, o), end = Math.round(after * SR), out = new Float32Array(WINDOW); out.set(all.subarray(Math.max(0, end - WINDOW), end), Math.max(0, WINDOW - end)); return out; };
const TRIES = 20;
describe.each([['through a phone', {}], ['quiet and noisy', { volume: 0.008, hiss: 0.0008 }], ['clean, full bass', { cut: 20, volume: 0.2 }], ['guitar 25 cents out', { cents: 25 }]])('%s', (_, o) => {
  test('chords are recognised within a quarter of a second', () => {
    const rate = {}; for (const [name, { frets }] of Object.entries(CHORDS)) { let ok = 0, bad = []; for (let i = 0; i < TRIES; i++) { const got = [0.2, 0.26, 0.34, 0.45].map((t) => t).reduce((g, t) => g ?? findChord(heard(frets, t, o), SR, { want: name })?.name, undefined); got === name ? ok++ : bad.push(got ?? 'none'); } rate[name] = ok; if (bad.length) console.log(_, name, `${ok}/${TRIES}`, bad.join(' ')); }
    for (const [n, ok] of Object.entries(rate)) expect(ok, n).toBeGreaterThanOrEqual(TRIES - 2);
  });
});
test.each([['Bm', 'D', 0], ['F#m', 'A', 0], ['Bb', 'Dm', 0], ['Em', 'G', 3], ['D', 'A', 2], ['Am', 'C', 0], ['C', 'Am', 0], ['Em', 'E', 0], ['G', 'Em', 0], ['F', 'Dm', 0]])('%s is heard and %s is not taken for it (capo %i)', (want, other, capo) => {
  const shapes = Object.fromEntries([want, other].map((n) => [n, shapeOf(n).frets])), up = (n) => shapeOf(n).frets.map((f) => (f === null ? null : f + capo)), hear = (n) => Array.from({ length: 15 }, () => findChord(heard(up(n), 0.3), SR, { shapes, capo, want })?.name).filter((x) => x === want).length;
  const right = hear(want), wrong = hear(other); console.log(`${want} vs ${other}: ${right}/15, confused ${wrong}/15`); expect(right).toBeGreaterThanOrEqual(12); expect(wrong).toBeLessThanOrEqual(1);
});
test('one string, open strings, noise and silence are not chords', () => {
  const wrong = []; for (let s = 0; s < 6; s++) for (const f of [0, 1, 3]) for (const cut of [20, 180]) { const one = Array(6).fill(null); one[s] = f; const r = findChord(heard(one, 0.3, { cut }), SR); if (r) wrong.push(`${s}/${f}/${cut}:${r.name}`); }
  for (let i = 0; i < 5; i++) { const o = findChord(heard([0, 0, 0, 0, 0, 0], 0.3), SR); if (o) wrong.push('open:' + o.name); if (findChord(new Float32Array(WINDOW).map(() => (Math.random() * 2 - 1) * 0.05), SR)) wrong.push('noise'); }
  if (findChord(new Float32Array(WINDOW), SR)) wrong.push('silence'); expect(wrong).toEqual([]);
});
test('a single string never passes for the chord being asked for, two neighbours rarely', () => {
  const wrong = [], pairs = []; let n = 0; for (const [want, { frets }] of Object.entries(CHORDS)) for (let s = 0; s < 6; s++) for (const two of [false, true]) for (const cut of [20, 180]) { if (frets[s] === null || (two && !(frets[s + 1] >= 0 && s < 5))) continue; const few = frets.map((f, i) => (i === s || (two && i === s + 1) ? f : null)); n++; if (findChord(heard(few, 0.3, { cut }), SR, { want })?.name === want) (two ? pairs : wrong).push(`${want} from ${s}/${cut}`); }
  expect(wrong).toEqual([]); expect(pairs.length).toBeLessThan(n / 6);
});
