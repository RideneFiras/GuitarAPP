// Recognises a chord by comparing the energy at every semitone with what each shape should sound like.
import * as fast from './listen.js';
const OPEN = [40, 45, 50, 55, 59, 64];
export const LOW = 45;
const HIGH = 86, COUNT = HIGH - LOW + 1, hz = (m) => 440 * 2 ** ((m - 69) / 12);
export const WINDOW = 8192; // 0.17 s: short enough to feel immediate

// Shapes to choose between: the ones in the songs plus the ones most easily mistaken for them.
const SHAPES = {
  Am: [null, 0, 2, 2, 1, 0], C: [null, 3, 2, 0, 1, 0], D: [null, null, 0, 2, 3, 2], E: [0, 2, 2, 1, 0, 0], F: [null, null, 3, 2, 1, 1], G: [3, 2, 0, 0, 0, 3],
  Em: [0, 2, 2, 0, 0, 0], Dm: [null, null, 0, 2, 3, 1], A: [null, 0, 2, 2, 2, 0], open: [0, 0, 0, 0, 0, 0],
};
const PARTIALS = [[1, 1], [2, 0.7], [3, 0.5], [4, 0.35], [5, 0.24], [6, 0.17]];
const unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
// How strongly a tone `d` bins away leaks into a Hann-windowed measurement.
const leak = (d) => { const x = Math.abs(d); if (x < 1e-6) return 1; if (Math.abs(x - 1) < 1e-6) return 0.5; return x > 3 ? 0 : Math.abs(Math.sin(Math.PI * x) / (Math.PI * x) / (1 - x * x)); };
const cache = new Map();
function template(name, frets, capo, sr) {
  const id = name + frets + capo + sr; if (cache.has(id)) return cache.get(id); const notes = frets.flatMap((f, i) => (f === null ? [] : [OPEN[i] + f + capo])), v = new Array(COUNT).fill(0);
  for (const n of notes) for (const [h, a] of PARTIALS) for (let k = 0; k < COUNT; k++) { const w = leak(((hz(LOW + k) - hz(n) * h) * WINDOW) / sr); if (w > 0.02) v[k] += (a * w) ** 2; }
  const t = { name, notes, v: unit(v.map((x) => x ** 0.25)) }; cache.set(id, t); return t;
}
/** Energy at each semitone from 45 (A2) to 86 (D6), forgiving about 20 cents of mistuning either way. */
export const energies = (buf, sr) => fast.energies(buf, sr) ?? slowEnergies(buf, sr);
let hann;
export function slowEnergies(buf, sr) {
  hann ??= Float32Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1))); const x = new Float32Array(WINDOW), from = buf.length - WINDOW; for (let i = 0; i < WINDOW; i++) x[i] = buf[from + i] * hann[i];
  const at = (f) => { const c = 2 * Math.cos((2 * Math.PI * f) / sr); let a = 0, b = 0; for (let i = 0; i < WINDOW; i++) { const t = x[i] + c * a - b; b = a; a = t; } return Math.sqrt(Math.max(0, a * a + b * b - c * a * b)); };
  return Array.from({ length: COUNT }, (_, k) => { const f = hz(LOW + k); return f < 330 ? at(f) : Math.max(at(f * 0.991), at(f * 1.009)); }); // low semitones are already wide in a short window
}
/**
 * Best matching chord for the last WINDOW samples, or null when it does not sound like a chord.
 * `shapes` adds the song's own chords as { name: frets }. `want` wins when it is almost as good as the best, since
 * neighbours such as C and Cmaj7 differ by one quiet note.
 */
export function findChord(buf, sr, { shapes = {}, capo = 0, want, tell } = {}) {
  const e = energies(buf, sr), top = Math.max(...e); if (top < 0.12) { tell?.({ quiet: +top.toFixed(3) }); return null; }
  const heard = unit(e.map((x) => (x > top * 0.02 ? Math.sqrt(x / top) : 0)));
  const ranked = Object.entries({ ...SHAPES, ...shapes }).map(([name, frets]) => template(name, frets, capo, sr)).map((t) => ({ name: t.name, notes: t.notes, score: t.v.reduce((s, x, i) => s + x * heard[i], 0) })).sort((a, b) => b.score - a.score);
  let best = ranked[0]; const hoped = ranked.find((r) => r.name === want); if (hoped && best.score - hoped.score < 0.012) best = hoped;
  // A single string imitates a chord with its harmonics, so ask for the actual strings: most notes above the bass must be there.
  const has = (m) => { const k = m - LOW; return k < 0 || (e[k] > top * 0.05 && e[k] >= 0.55 * Math.max(e[k - 1] ?? 0, e[k + 1] ?? 0)); }, upper = best.notes.slice(1), missing = upper.filter((m) => !has(m));
  tell?.({ top: ranked.slice(0, 3).map((r) => `${r.name} ${r.score.toFixed(3)}`), missing, energy: e.map((x) => Math.round((x / top) * 100)) });
  const wanted = best.name === want; // one faint string more is fine when it is the chord the player was asked for
  if (best.name === 'open' || best.score < (wanted ? 0.76 : 0.8) || missing.length > (upper.length > 3 ? 1 : 0) + (wanted ? 1 : 0)) return null;
  return { name: best.name, score: best.score };
}
const profile = (e) => { const top = Math.max(...e, 1e-9); return unit(e.map((x) => (x > top * 0.02 ? Math.sqrt(x / top) : 0))); };
/**
 * Were exactly these strings struck? `now` and `before` are energies() after and just before the strum, so what was still
 * ringing counts less. The wanted shape has to beat the same shape a few frets away and the song's other shapes.
 * Returns { ok, best } with the id of the most likely other shape.
 */
export function together(now, before, want, others, sr) {
  const fits = [0.85, 0.4, 0].map((k) => profile(now.map((x, i) => Math.max(0, x - k * (before?.[i] ?? 0))))), score = (id, frets) => { const v = template(id, frets, 0, sr).v; return Math.max(...fits.map((h) => v.reduce((s, x, i) => s + x * h[i], 0))); };
  const mine = score(want.id, want.frets), real = want.frets.filter((f) => f !== null), rivals = [-3, -2, -1, 1, 2, 3, 5].filter((d) => Math.min(...real) + d >= 0).map((d) => [null, score(`${want.id}${d}`, want.frets.map((f) => (f === null ? null : f + d)))]);
  Object.entries(others).forEach(([id, frets]) => id !== want.id && rivals.push([id, score(id, frets)])); const best = rivals.sort((a, b) => b[1] - a[1])[0] ?? [null, 0]; return { ok: (mine > (real.length > 3 ? 0.6 : 0.66) && mine >= best[1] - (real.length > 3 ? 0.045 : 0.02)) || (mine > 0.55 && mine > best[1] + 0.05), best: best[0], mine, next: best[1] };
}
