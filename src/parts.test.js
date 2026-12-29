import { expect, test } from 'vitest';
import { inKey, nameTogether, unpack } from './parts.js';
import { Ear, WINDOW } from './ear.js';
import { pluckSamples } from './string.js';
import { phone, strumSound } from './phone.js';
import { alike, candidates, cuts, pack, riff, tab } from '../scripts/parts/guitar.mjs';
import { ready } from './listen.js';
await ready; // hear with the Rust ear, as the app does
const OPEN = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 }, SR = 48000; let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

test('names what is played together', () => { expect(nameTogether([43, 50])).toBe('G5'); expect(nameTogether([50, 55])).toBe('G5'); expect(nameTogether([45, 52, 57, 60, 64])).toBe('Am'); expect(nameTogether([55, 59])).toBe('G B'); expect(nameTogether([40, 52])).toBe('E'); });
test('unpacks a part with playable fingers', () => {
  const p = unpack({ tab: '6:60 6:55,47 12:55,47,35 6:10', riff: '0,2', cuts: '0' }); expect(p.steps.map((s) => s.beats)).toEqual([0.5, 0.5, 1, 0.5]); expect(p.steps[0]).toMatchObject({ string: 6, fret: 0, finger: 0 });
  expect(p.steps[1]).toMatchObject({ chord: 'D5', grip: { frets: [null, 5, 7, null, null, null], fingers: [0, 1, 3, 0, 0, 0] } }); expect(p.steps[2].grip.fingers).toEqual([0, 1, 3, 1, 0, 0]); expect(p.main).toEqual([0, 2]);
});
test('puts notes on the neck at the right pitch, and finds the phrase that repeats', () => {
  const notes = []; for (let b = 0; b < 16; b++) [[40, 0], [43, 1], [45, 2], [45, 3], [52, 3]].forEach(([n, t]) => notes.push({ t: b * 4 + t, d: 1, n: b % 4 === 3 ? n + 2 : n })); const t = tab({ notes });
  expect(t.down).toBe(0); expect(t.steps.length).toBe(64); expect(t.steps.slice(0, 4).map((s) => s.at.map(([k, f]) => OPEN[k] + f))).toEqual([[40], [43], [45], [45, 52]]); expect(riff(t.steps, 4)).toEqual([0, 16]); expect(cuts(t.steps, 4)).toEqual([0, 32]); expect(pack(t.steps.slice(0, 1))).toBe('12:60');
  expect(tab({ notes: notes.map((n) => ({ ...n, n: n.n - 1 })) })).toMatchObject({ down: 1 }); expect(candidates({ bar: 4, parts: [{ name: 'Vocals', channel: 0, program: 25, notes }, { name: 'x', channel: 1, program: 33, notes }, { name: 'Rhythm', channel: 2, program: 29, notes }] }).map((c) => c.part.name)).toEqual(['Rhythm']);
});
test('notices a part in another key than the recording', () => {
  const times = [[0, 7, ''], [8, 11, ''], [16, 0, ''], [24, 0, 'm']], c = new Array(12).fill(0); for (const [r, k] of [[7, 4], [11, 4], [0, 4], [0, 3]]) for (const x of [0, k, 7]) c[(r + x) % 12] += 20; expect(inKey(c.join(), times)).toBe(true); expect(inKey([...c.slice(3), ...c.slice(0, 3)].join(), times)).toBe(false); expect(inKey(c.join(), null)).toBe(null); expect(alike(c, c)).toBeCloseTo(1);
});

/**
 * A pretend player in front of a pretend phone microphone. Strikes each step when the app waits for it, `gap` seconds after the last one was
 * accepted, while earlier ones ring on for `ring` seconds; strikes again after a second, twice at most. `first`: how many counted at once.
 */
function perform(tabText, { gap = 0.35, ring = 0.5, wrong = 0 } = {}) {
  seed = 7; const { steps } = unpack({ tab: tabText, riff: '0,1', cuts: '0' }), x = new Float32Array(SR * (steps.length * 3 + 2)), shapes = Object.fromEntries(steps.filter((q) => q.chord).map((q) => [q.id, q.grip.frets])), ear = new Ear(SR, OPEN); for (let k = 0; k < x.length; k++) x[k] = (rand() * 2 - 1) * 0.0006;
  const strike = (s, at) => phone(s.chord ? strumSound(s.grip.frets.map((f) => (f === null ? null : f + wrong)), SR, { seconds: ring, rand }) : pluckSamples(OPEN[s.string] + s.fret + wrong + (rand() - 0.5) * 0.16, SR, ring, rand), SR, { rand, hiss: 0 }).forEach((v, k, a) => { if (at + k < x.length) x[at + k] += v * Math.min(1, (a.length - k) / 900); });
  let i = 0, tries = 0, struck = 0, next = SR, busy = 0, first = 0, early = 0, no = 0; for (let e = SR; e < x.length && i < steps.length && tries < 3; e += SR / 40) {
    const s = steps[i], t = (e / SR) * 1000; if (!struck && e >= next) { strike(s, e); struck = e; } const job = t < busy ? { kind: 'wait', picking: true } : s.chord ? { kind: 'together', want: { id: s.id, frets: s.grip.frets }, shapes } : { kind: 'riff', want: OPEN[s.string] + s.fret, among: s.among }, v = ear.hear(x.subarray(e - WINDOW, e), t, job).verdict;
    if (v === 'wrong') no++; if (v === 'right') { if (!struck) early++; else if (!tries) first++; i++; tries = struck = 0; busy = t + 140; next = e + gap * SR; } else if (struck && e - struck > SR * 0.9) { tries++; struck = 0; next = e; }
  } return { done: i, of: steps.length, first, early, no };
}
const PLAY = { arpeggio: '6:60 6:30 6:20 6:10 6:20 6:30 6:60 6:30 6:20 6:10 6:20 6:30', line: '12:60 6:63 6:64 6:52 6:42 12:40 6:52 12:44 6:52 6:40 6:42', power: '12:63,55 12:51,43 18:53,45 12:63,55 12:51,43 6:54,46 24:53,45', high: '12:27 12:210 12:18 12:110 12:28 12:27', fourths: '12:40,30 12:43,33 18:45,35 12:40,30 12:43,33 6:46,36 24:45,35', strums: '12:53,42,30,21,10 12:53,42,30,21,10 12:60,52,42,30,20,10 12:63,52,40,30,20,13 12:40,32,23,12', mixed: '6:60 6:42,30,20 6:60 6:42,30,20 6:50 6:42,32,22 6:53 6:42,30,21', bass: '12:60 12:60 12:62 12:63 12:50 12:52 12:53' };
for (const [name, tabText] of Object.entries(PLAY)) test(`hears a riff through a phone microphone: ${name}`, () => { const r = perform(tabText), r2 = perform(tabText, { ring: 1.6 }), w = perform(tabText, { wrong: 1 }); console.log(name, r, 'ringing', r2, 'one fret off', w); for (const q of [r, r2]) { expect(q.done).toBe(q.of); expect(q.first / q.of).toBeGreaterThan(0.7); } expect(w.done).toBeLessThan(2); });
