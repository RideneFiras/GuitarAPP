// Test helper: makes a clean guitar sound like it came through a phone microphone in a room.
import { pluckSamples } from './string.js';
export const OPEN6 = [40, 45, 50, 55, 59, 64];
/** Thin bass (two high-pass stages at `cut` Hz), a set volume and hiss. */
export function phone(x, sr, { cut = 180, volume = 0.03, hiss = 0.0006, rand = Math.random } = {}) {
  let y = Float32Array.from(x); const a = 1 / (1 + (2 * Math.PI * cut) / sr); for (let s = 0; s < 2; s++) { let px = 0, py = 0; for (let i = 0; i < y.length; i++) { const v = a * (py + y[i] - px); px = y[i]; py = v; y[i] = v; } }
  let e = 0; for (const v of y) e = Math.max(e, Math.abs(v)); return y.map((v) => (v / (e || 1)) * volume + (rand() * 2 - 1) * hiss);
}
/** A strum: uneven strings, each `cents` or less out of tune. */
export function strumSound(frets, sr, { seconds = 1.2, cents = 12, rand = Math.random } = {}) {
  const out = new Float32Array(Math.round(sr * seconds)); let k = 0; frets.forEach((f, i) => { if (f === null) return; const g = 0.6 + rand() * 0.4, d = Math.round(k++ * 0.011 * sr); pluckSamples(OPEN6[i] + f + ((rand() * 2 - 1) * cents) / 100, sr, seconds, rand).forEach((v, j) => { if (j + d < out.length) out[j + d] += v * g; }); }); return out;
}
