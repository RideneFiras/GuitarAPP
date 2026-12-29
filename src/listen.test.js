import { PitchDetector } from 'pitchy';
import { expect, test } from 'vitest';
import { slowEnergies } from './chord.js';
import { energies, pitch, ready } from './listen.js';
import { phone, strumSound } from './phone.js';
import { pluckSamples } from './string.js';
const N = 8192;
test('the Rust ear measures the same as the JavaScript one', async () => {
  expect(await ready).toBe(true); const det = PitchDetector.forFloat32Array(4096), off = { energy: 0, cents: 0, clarity: 0 }; let sounds = 0;
  for (const sr of [44100, 48000]) for (const x of [...[40, 45, 50, 55, 59, 64, 76].map((m) => phone(pluckSamples(m, sr, 1), sr)), phone(strumSound([0, 2, 2, 0, 0, 0], sr), sr), phone(strumSound([null, 3, 2, 0, 1, 0], sr), sr), Float32Array.from({ length: sr }, () => (Math.random() - 0.5) * 0.01)]) for (const at of [0.2, 0.5, 0.9]) {
    const end = Math.round(at * sr), buf = x.slice(end - N, end), a = slowEnergies(buf, sr), b = energies(buf, sr), top = Math.max(...a); a.forEach((v, i) => (off.energy = Math.max(off.energy, Math.abs(v - b[i]) / top)));
    const [f, c] = det.findPitch(buf.subarray(N - 4096), sr), [g, d] = pitch(buf, sr); if (c > 0.8) { off.cents = Math.max(off.cents, Math.abs(1200 * Math.log2(f / g))); off.clarity = Math.max(off.clarity, Math.abs(c - d)); } else expect(d).toBeLessThan(0.86); sounds++;
  }
  console.log(sounds, off); expect(off.energy).toBeLessThan(1e-6); expect(off.cents).toBeLessThan(0.1); expect(off.clarity).toBeLessThan(0.001); expect(pitch(new Float32Array(N), 48000)).toEqual([0, 0]);
});
