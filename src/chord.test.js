import { beforeEach, describe, expect, test } from 'vitest';
import { CHORDS } from './songs.js';
import { findChord, Strums, WINDOW } from './chord.js';
import { shapeOf } from './shapes.js';
import { pluckSamples } from './string.js';
const SR = 48000, OPEN = [40, 45, 50, 55, 59, 64], noise = () => Math.random() * 2 - 1;
/** A strum with uneven strings, tuning up to `cents` off and room noise, as heard `after` seconds later. */
function strum(frets, { cents = 8, after = 0.03, hiss = 0.004 } = {}) {
  const out = new Float32Array(WINDOW); let k = 0;
  frets.forEach((f, i) => { if (f === null) return; const s = pluckSamples(OPEN[i] + f + (noise() * cents) / 100, SR, 1), g = 0.1 + Math.random() * 0.1, d = Math.round(k++ * 0.012 * SR); for (let j = 0; j < WINDOW; j++) out[j] += g * (s[j + Math.round(after * SR) + 4000 - d] ?? 0); });
  return out.map((v) => v + noise() * hiss);
}
// Repeatable randomness, so a failure means the code changed.
beforeEach(() => { let a = 7; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
const TRIES = 25;
describe('chords', () => {
  test.each(Object.keys(CHORDS))('%s is recognised', (name) => {
    const got = Array.from({ length: TRIES }, () => findChord(strum(CHORDS[name].frets), SR)?.name ?? 'none'), right = got.filter((g) => g === name).length;
    console.log(name, `${right}/${TRIES}`, got.filter((g) => g !== name).join(' ')); expect(right).toBeGreaterThanOrEqual(TRIES - 2);
  });
  test.each([['Bm', 'D', 0], ['F#m', 'A', 0], ['Bb', 'Dm', 0], ['Em', 'G', 3], ['D', 'A', 2], ['Am', 'C', 0], ['Em', 'E', 0]])('%s is heard and %s is not taken for it (capo %i)', (want, other, capo) => {
    const shapes = Object.fromEntries([want, other].map((n) => [n, shapeOf(n).frets])), up = (n) => shapeOf(n).frets.map((f) => (f === null ? null : f + capo)), hear = (n) => Array.from({ length: 15 }, () => findChord(strum(up(n)), SR, { shapes, capo, want })?.name);
    const right = hear(want).filter((n) => n === want).length, wrong = hear(other).filter((n) => n === want).length; console.log(`${want} vs ${other} capo ${capo}: heard ${right}/15, confused ${wrong}/15`); expect(right).toBeGreaterThanOrEqual(13); expect(wrong).toBeLessThanOrEqual(1);
  });
  test('one string, open strings, noise and silence are not chords', () => {
    let wrong = []; for (let s = 0; s < 6; s++) for (const f of [0, 1, 3]) { const one = [null, null, null, null, null, null]; one[s] = f; const r = findChord(strum(one), SR); if (r) wrong.push(`${s}/${f}:${r.name}`); }
    for (let i = 0; i < 5; i++) { const o = findChord(strum([0, 0, 0, 0, 0, 0]), SR); if (o) wrong.push('open:' + o.name); if (findChord(new Float32Array(WINDOW).map(() => noise() * 0.1), SR)) wrong.push('noise'); }
    if (findChord(new Float32Array(WINDOW), SR)) wrong.push('silence'); expect(wrong).toEqual([]);
  });
});
test('a ringing chord is one strum, a second hit is another', () => {
  const s = new Strums(); let n = 0; for (let t = 0; t < 2000; t += 25) n += s.feed(t < 100 ? 0.001 : 0.1 * Math.exp(-((t - 100) % 1000) / 500), t); expect(n).toBe(2);
});
