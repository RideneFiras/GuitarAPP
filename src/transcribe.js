// Works out the chords of a recording: which pitch classes sound on each beat, and the most sensible path through them.
export const RATE = 11025;
const SIZE = 4096, HOP = 512, PCS = 12, mod = (n) => ((n % 12) + 12) % 12;
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (-2 * Math.PI) / len, half = len >> 1; for (let k = 0; k < half; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += len) { const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } } }
}
function spectra(x) {
  const win = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE)), out = [];
  for (let at = 0; at + SIZE <= x.length; at += HOP) { const re = new Float64Array(SIZE), im = new Float64Array(SIZE); for (let i = 0; i < SIZE; i++) re[i] = x[at + i] * win[i]; fft(re, im); const m = new Float32Array(SIZE / 2); for (let i = 0; i < m.length; i++) m[i] = Math.hypot(re[i], im[i]); out.push(m); } return out;
}
/** Peaks of one frame as [exact midi, strength]. */
function peaks(m) {
  const out = [], lo = Math.floor((60 * SIZE) / RATE), hi = Math.floor((1700 * SIZE) / RATE); for (let i = lo; i < hi; i++) if (m[i] > m[i - 1] && m[i] >= m[i + 1]) {
    let local = 0; for (let k = -12; k <= 12; k++) local += m[Math.max(0, i + k)]; if (m[i] < (local / 25) * 1.4) continue; const a = Math.log(m[i - 1] + 1e-9), b = Math.log(m[i] + 1e-9), c = Math.log(m[i + 1] + 1e-9), d = (0.5 * (a - c)) / (a - 2 * b + c || 1); out.push([69 + 12 * Math.log2(((i + d) * RATE) / SIZE / 440), m[i]]);
  } return out;
}
/** Beat times in frames, from the rhythm of changes in the spectrum. */
function beatsOf(S) {
  const flux = S.map((m, t) => { if (!t) return 0; let s = 0; for (let i = 8; i < 1400; i++) s += Math.max(0, Math.log1p(m[i] * 3) - Math.log1p(S[t - 1][i] * 3)); return s; }), mean = flux.map((_, t) => { let s = 0, n = 0; for (let k = -16; k <= 16; k++) if (flux[t + k] !== undefined) { s += flux[t + k]; n++; } return s / n; }), on = flux.map((v, t) => Math.max(0, v - mean[t])), top = Math.max(...on) || 1; on.forEach((v, i) => (on[i] = v / top));
  const fps = RATE / HOP; let best = 0, lag = 11; for (let L = Math.round(fps * 0.33); L <= fps * 1.0; L += 0.25) { let s = 0; for (const [k, w] of [[1, 1], [2, 0.7], [4, 0.5]]) for (let t = 0; t + L * k < on.length; t++) s += (w * on[t] * on[Math.round(t + L * k)]) / (on.length - L * k); s *= Math.exp(-0.5 * (Math.log2(L / (fps * 0.55)) / 0.7) ** 2); if (s > best) { best = s; lag = L; } }
  const score = [], from = []; for (let t = 0; t < on.length; t++) { let b = 0, p = -1; for (let d = Math.round(lag * 0.6); d <= lag * 1.6; d++) if (t - d >= 0) { const v = score[t - d] - 6 * Math.log(d / lag) ** 2; if (v > b) { b = v; p = t - d; } } score[t] = on[t] + b; from[t] = p; }
  let t = on.length - 1; for (let k = on.length - Math.round(lag); k < on.length; k++) if (score[k] > score[t]) t = k; const out = []; while (t >= 0) { out.unshift(t); t = from[t]; } while (out[0] > lag * 0.8) out.unshift(Math.round(out[0] - lag)); return { beats: out, bpm: (60 * fps) / lag };
}
// What each chord sounds like once every note brings its own harmonics.
const HARM = [[0, 1], [0, 0.5], [7, 0.3], [0, 0.2], [4, 0.12]], unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
const TEMPL = ['', 'm'].flatMap((kind) => Array.from({ length: 12 }, (_, root) => { const v = new Array(12).fill(0); for (const [i, g] of [[0, 1], [kind ? 3 : 4, 0.85], [7, 0.95]]) for (const [h, w] of HARM) v[mod(root + i + h)] += g * w; return { root, kind, v: unit(v) }; }));
const MAJOR = [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm'], [10, ''], [5, 'm'], [4, '']], KEYW = [0, 0, 0, 0, 0, 0, 0.6, 0.9, 0.7];
const outOfKey = (c, key) => { const i = MAJOR.findIndex(([d, k]) => mod(key + d) === c.root && k === c.kind); return i < 0 ? 1.6 : KEYW[i]; };

/** samples: mono at RATE. Returns { bpm, tuning, key, beats: [{ t, root, kind, sure }] }, one entry per beat. */
export function transcribe(samples) {
  const S = spectra(samples), P = S.map(peaks); let sx = 0, sy = 0; for (const f of P) for (const [m, a] of f) if (m > 48) { sx += a * Math.cos(2 * Math.PI * m); sy += a * Math.sin(2 * Math.PI * m); } const tuning = Math.atan2(sy, sx) / (2 * Math.PI);
  const high = [], low = []; for (const f of P) { const h = new Array(PCS).fill(0), l = new Array(PCS).fill(0); let top = 0; for (const [, a] of f) top = Math.max(top, a); for (const [m, a] of f) { const n = Math.round(m - tuning), off = Math.abs(m - tuning - n), g = Math.log1p((40 * a) / (top || 1)) * (off < 0.3 ? 1 : 0.3); if (n >= 52) h[mod(n)] += g * (n > 84 ? 0.5 : 1); if (n < 56) l[mod(n)] += g * (n < 50 ? 1 : 0.5); } high.push(h); low.push(l); }
  const { beats, bpm } = beatsOf(S), centre = SIZE / 2 / HOP, cells = beats.map((b, i) => { const e = beats[i + 1] ?? b + (60 * RATE) / HOP / bpm, a = Math.max(0, Math.round(b - centre + 1)), z = Math.min(S.length, Math.max(a + 1, Math.round(e - centre + 2))); const h = new Array(12).fill(0), l = new Array(12).fill(0); for (let t = a; t < z; t++) for (let k = 0; k < 12; k++) { h[k] += high[t]?.[k] ?? 0; l[k] += low[t]?.[k] ?? 0; } return { h: unit(h), l: unit(l), t: (b * HOP) / RATE }; });
  const fit = cells.map((c) => TEMPL.map((T) => T.v.reduce((s, x, k) => s + x * c.h[k], 0) + 0.22 * c.l[T.root] + 0.05 * c.l[mod(T.root + 7)]));
  const run = (key) => { let score = fit[0].map((f, i) => f * 14 - outOfKey(TEMPL[i], key)), back = []; for (let t = 1; t < fit.length; t++) { const b = score.reduce((m, v, i) => (v > score[m] ? i : m), 0), prev = []; score = score.map((v, i) => { const stay = v, move = score[b] - 1.5; prev[i] = stay >= move ? i : b; return Math.max(stay, move) + fit[t][i] * 14 - 0.55 * outOfKey(TEMPL[i], key); }); back.push(prev); } let i = score.reduce((m, v, k) => (v > score[m] ? k : m), 0); const total = score[i], path = [i]; for (let t = back.length - 1; t >= 0; t--) path.unshift((i = back[t][i])); return { total, path, key }; };
  if (!cells.length) return { bpm, tuning, key: 0, beats: [] }; const best = Array.from({ length: 12 }, (_, k) => run(k)).sort((a, b) => b.total - a.total)[0];
  return { bpm, tuning, key: best.key, beats: best.path.map((i, t) => ({ t: cells[t].t, root: TEMPL[i].root, kind: TEMPL[i].kind, sure: fit[t][i] })) };
}
