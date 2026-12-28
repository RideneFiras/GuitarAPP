// Recognises a strummed chord by comparing the energy at every semitone with what each shape should sound like.
const OPEN = [40, 45, 50, 55, 59, 64], LOW = 45, HIGH = 86, COUNT = HIGH - LOW + 1;
export const WINDOW = 16384; // about a third of a second, needed to tell low semitones apart

// Shapes to choose between: the ones in the songs plus the ones most easily mistaken for them.
const SHAPES = {
  Am: [null, 0, 2, 2, 1, 0], C: [null, 3, 2, 0, 1, 0], D: [null, null, 0, 2, 3, 2], E: [0, 2, 2, 1, 0, 0], F: [null, null, 3, 2, 1, 1], G: [3, 2, 0, 0, 0, 3],
  Em: [0, 2, 2, 0, 0, 0], Dm: [null, null, 0, 2, 3, 1], A: [null, 0, 2, 2, 2, 0], open: [0, 0, 0, 0, 0, 0],
};
const PARTIALS = [[0, 1], [12, 0.6], [19, 0.42], [24, 0.3], [28, 0.2], [31, 0.15]];
const unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
const templates = Object.entries(SHAPES).map(([name, frets]) => {
  const v = new Array(COUNT).fill(0); frets.forEach((f, i) => f !== null && PARTIALS.forEach(([up, a]) => { const k = OPEN[i] + f + up - LOW; if (k >= 0 && k < COUNT) v[k] += a * a; }));
  return { name, notes: new Set(frets.flatMap((f, i) => (f === null ? [] : [(OPEN[i] + f) % 12]))), v: unit(v.map(Math.sqrt)) };
});

let hann;
function energies(buf, sr) {
  hann ??= Float32Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1)));
  const out = []; for (let k = 0; k < COUNT; k++) { // Goertzel at each semitone
    const c = 2 * Math.cos((2 * Math.PI * 440 * 2 ** ((LOW + k - 69) / 12)) / sr); let a = 0, b = 0;
    for (let i = 0; i < WINDOW; i++) { const t = buf[i] * hann[i] + c * a - b; b = a; a = t; }
    out.push(Math.sqrt(Math.max(0, a * a + b * b - c * a * b)));
  }
  return out;
}
/** Best matching chord for WINDOW samples, or null when it does not sound like a chord. */
export function findChord(buf, sr) {
  const e = energies(buf, sr), top = Math.max(...e); if (top < 1) return null;
  const heard = unit(e.map((x) => Math.sqrt(x / top) * (x > top * 0.02 ? 1 : 0)));
  const ranked = templates.map((t) => ({ name: t.name, notes: t.notes, score: t.v.reduce((s, x, i) => s + x * heard[i], 0) })).sort((a, b) => b.score - a.score), best = ranked[0];
  // One string alone rings mostly at its own octaves: ask for every note of the chord, in the range the strings play.
  const got = new Set(); e.forEach((x, i) => { if (LOW + i <= 68 && x > top * 0.06) got.add((LOW + i) % 12); });
  if (best.name === 'open' || best.score < 0.72 || [...best.notes].some((n) => !got.has(n))) return null;
  return { name: best.name, score: best.score, lead: best.score - ranked[1].score };
}

/** Notices when the strings are struck, so one ringing chord counts once. */
export class Strums {
  past = []; at = -1e9;
  feed(level, t) {
    const floor = this.past.length ? Math.min(...this.past) : 0; this.past.push(level); if (this.past.length > 6) this.past.shift();
    if (level > 0.012 && level > floor * 1.7 && t - this.at > 260) { this.at = t; return true; } return false;
  }
}
