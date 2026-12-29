import { beforeEach, expect, test } from 'vitest';
import { Ear, WINDOW } from './ear.js';
import { OPEN6, phone, strumSound } from './phone.js';
import { pluckSamples } from './string.js';
import { CHORDS } from './songs.js';
import { shapeOf } from './shapes.js';
import { ready } from './listen.js';
await ready; // hear with the Rust ear, as the app does
const SR = 48000, OPEN = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 }, PHONES = [{}, { volume: 0.008, hiss: 0.0006 }, { cut: 300 }, { cut: 20, volume: 0.2 }];
beforeEach(() => { let a = 11; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
/** Plays a tape to the ear exactly as the app does. `job(i)` gets the number of right answers so far. */
function play(tape, job, o) {
  const x = phone(tape, SR, o), ear = new Ear(SR, OPEN), out = []; let n = 0, buf = new Float32Array(WINDOW), pause = 0;
  for (let end = 1200; end < x.length; end += 1200) { const t = (end / SR) * 1000, j = t < pause ? { kind: 'wait' } : job(n); if (!j) break; buf.fill(0); buf.set(x.subarray(Math.max(0, end - WINDOW), end), Math.max(0, WINDOW - end)); const r = ear.hear(buf, t, j); out.push({ t, n, ...r }); if (r.verdict === 'right') { n++; pause = t + 140; } } return out;
}
const lay = (tape, at, s) => { const k = Math.round(at * SR); s.forEach((v, i) => k + i < tape.length && (tape[k + i] += v)); };

/** One string whose pitch slides: plucked every 1.5 s while the peg turns. */
function peg(midi, centsAt, seconds) {
  const out = new Float32Array(SR * seconds); let ph = 0, amp = 0; for (let i = 0; i < out.length; i++) { const t = i / SR; if (i % (SR * 1.5) === 0) amp = 1; amp *= 0.99998; ph += (2 * Math.PI * 440 * 2 ** ((midi - 69 + centsAt(t) / 100) / 12)) / SR; for (let h = 1; h <= 7; h++) out[i] += (amp ** (0.6 + h * 0.25) / h) * Math.sin(ph * h * Math.sqrt(1 + 0.00006 * h * h)) * (0.7 + 0.3 * Math.sin(h * 2.1)); } return out;
}
test.each([1, 2, 3, 4, 5, 6])('tuner follows string %i up from flat, through every phone', (s) => {
  for (const o of PHONES) {
    const target = (t) => Math.min(3, -70 + t * 18), all = play(peg(OPEN[s], target, 6), () => ({ kind: 'tune' }), o).filter((r) => r.tune && r.t > 300), err = all.map((r) => Math.abs(r.tune.cents - target(r.t / 1000 - 0.04))).sort((a, b) => a - b);
    expect(all.length, 'answers all the time').toBeGreaterThan(o.volume < 0.01 ? 110 : 190); expect(new Set(all.map((r) => r.tune.string))).toEqual(new Set([s])); expect(err[Math.floor(err.length * 0.95)]).toBeLessThan(8);
    const tones = all.map((r) => r.tune.tone).filter((x, i, a) => x !== a[i - 1]); expect(tones).toEqual(['off', 'near', 'good']); expect(all.at(-1).tune.settled).toBe(true);
  }
});
test('the tuner moves to the string being played, and a tapped string may be far off', () => {
  const tape = new Float32Array(SR * 6); [6, 5, 4, 3, 2, 1].forEach((s, i) => lay(tape, i, pluckSamples(OPEN[s], SR, 0.95))); const got = play(tape, () => ({ kind: 'tune' })).filter((r) => r.tune).map((r) => r.tune.string).filter((x, i, a) => x !== a[i - 1]); expect(got).toEqual([6, 5, 4, 3, 2, 1]);
  const ear = new Ear(SR, OPEN); ear.tuner.reset(5, 240); let r; for (let i = 0; i < 5; i++) r = ear.tuner.feed({ exact: 42.2 }, i * 25); expect([r.string, Math.round(r.cents)]).toEqual([5, -280]);
});
test('small wobble around the target stays "in tune"', () => {
  const all = play(peg(45, (t) => 6 * Math.sin(t * 9), 4), () => ({ kind: 'tune' })).filter((r) => r.tune && r.t > 300); expect(all.every((r) => r.tune.tone === 'good')).toBe(true);
});
const TUNE = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62];
test.each(PHONES.map((o, i) => [i, o]))('a melody with ringing strings is followed quickly (phone %i)', (_, o) => {
  const gap = 0.4, tape = new Float32Array(SR * (TUNE.length * gap + 1.2)); TUNE.forEach((m, i) => lay(tape, 0.3 + i * gap, pluckSamples(m, SR, 0.55))); const all = play(tape, (n) => (n < TUNE.length ? { kind: 'note', want: TUNE[n] } : null), o), rights = all.filter((r) => r.verdict === 'right');
  const late = rights.map((r, i) => Math.round(r.t - (300 + i * gap * 1000))); console.log('melody delays', late.join(' ')); expect(rights.length).toBe(TUNE.length); expect(late.every((d) => d > 0 && d < 260)).toBe(true);
});
test('wrong notes are noticed and never count', () => {
  const tape = new Float32Array(SR * 4); [60, 62, 57, 59].forEach((m, i) => lay(tape, 0.2 + i * 0.9, pluckSamples(m, SR, 0.8))); const all = play(tape, () => ({ kind: 'note', want: 64 })); expect(all.filter((r) => r.verdict === 'right').length).toBe(0); expect(all.filter((r) => r.verdict === 'wrong').length).toBeGreaterThanOrEqual(3);
});
const SEQ = ['Am', 'C', 'D', 'F', 'Am', 'E', 'Am', 'E', 'G', 'G', 'C', 'C', 'Em', 'D', 'Dm', 'A'].filter((c) => CHORDS[c]), shapes = Object.fromEntries(SEQ.map((c) => [c, CHORDS[c].frets]));
test.each(PHONES.map((o, i) => [i, o]))('chord changes are followed quickly (phone %i)', (_, o) => {
  const gap = 0.75, tape = new Float32Array(SR * (SEQ.length * gap + 1)); SEQ.forEach((c, i) => lay(tape, 0.3 + i * gap, strumSound(shapes[c], SR, { seconds: gap + 0.08 }))); const all = play(tape, (n) => (n < SEQ.length ? { kind: 'chord', want: SEQ[n], shapes, capo: 0 } : null), o), rights = all.filter((r) => r.verdict === 'right');
  const late = rights.map((r, i) => Math.round(r.t - (300 + i * gap * 1000))); console.log('chord delays', late.join(' ')); expect(rights.length).toBe(SEQ.length); expect([...late].sort((a, b) => a - b)[SEQ.length >> 1]).toBeLessThan(280); expect(late.every((d) => d > 0 && d < 600)).toBe(true);
});
test('other chords never pass for the wanted one while they ring', () => {
  const names = Object.keys(shapes), wrong = []; for (const want of names) { const others = names.filter((c) => c !== want), tape = new Float32Array(SR * (others.length * 1.2 + 0.5)); others.forEach((c, i) => lay(tape, 0.3 + i * 1.2, strumSound(shapes[c], SR, { seconds: 1.15 }))); play(tape, (n) => (n < 30 ? { kind: 'chord', want, shapes, capo: 0 } : null)).forEach((r) => r.verdict === 'right' && wrong.push(`${others[Math.floor((r.t / 1000 - 0.3) / 1.2)]} taken for ${want}`)); } console.log('confusions', wrong.join(', ') || 'none', 'of', names.length * (names.length - 1)); expect(wrong.length).toBeLessThanOrEqual(2);
});
test('room noise and speech-like hum do nothing', () => {
  const tape = new Float32Array(SR * 4).map((_, i) => (Math.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(i / 9000))); expect(play(tape, () => ({ kind: 'tune' })).filter((r) => r.tune).length).toBe(0); for (const j of [{ kind: 'chord', want: 'Am', shapes, capo: 0 }, { kind: 'note', want: 64 }]) expect(play(tape, () => j).filter((r) => r.verdict === 'right').length).toBe(0);
});
test.each(PHONES.map((o, i) => [i, o]))('picking is followed while the other strings keep ringing (phone %i)', (_, o) => {
  const steps = []; for (const c of ['G', 'D', 'Em', 'C', 'Am', 'F', 'C', 'G', 'E', 'A', 'Dm', 'E7']) { const f = shapeOf(c).frets, low = f.findIndex((x) => x !== null), among = f.flatMap((x, i) => (x === null ? [] : [OPEN6[i] + x])); for (const i of [low, 3, 4, 5]) steps.push({ i, want: OPEN6[i] + f[i], among }); }
  const gap = 0.5; { const tape = new Float32Array(SR * (steps.length * gap + 1)); steps.forEach((s, n) => { const next = steps.findIndex((q, k) => k > n && q.i === s.i); lay(tape, 0.3 + n * gap, pluckSamples(s.want, SR, Math.min(2, (next < 0 ? 4 : next - n) * gap))); });
    const x = phone(tape, SR, o); let ok = 0; steps.forEach((s, n) => { const ear = new Ear(SR, OPEN), from = 0.3 + n * gap; for (let e = Math.round((from - 0.15) * SR); e < (from + gap) * SR; e += 1200) { const b = new Float32Array(WINDOW); b.set(x.subarray(Math.max(0, e - WINDOW), Math.max(0, e)), Math.max(0, WINDOW - Math.max(0, e))); if (ear.hear(b, (e / SR) * 1000, e < from * SR ? { kind: 'wait', picking: true } : { kind: 'pick', ...s }).verdict === 'right') { ok++; break; } } }); console.log('picked', ok, 'of', steps.length); expect(ok).toBeGreaterThanOrEqual(steps.length * 0.85); }
});
