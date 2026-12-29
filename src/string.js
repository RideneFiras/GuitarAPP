// Extended Karplus-Strong: noise burst shaped by pick position, damped fractional delay loop.
export function pluckSamples(midi, sr, seconds = 2.8, rand = Math.random) {
  const f = 440 * 2 ** ((midi - 69) / 12), len = Math.floor(sr * seconds), out = new Float32Array(len);
  const period = sr / f - 0.5, N = Math.floor(period), frac = period - N, line = new Float32Array(N + 2);
  let lp = 0; for (let i = 0; i < line.length; i++) { lp += (rand() * 2 - 1 - lp) * 0.55; line[i] = lp; }
  const pick = Math.floor(N * 0.18), src = line.slice(); for (let i = 0; i < line.length; i++) line[i] = src[i] - 0.8 * src[(i - pick + line.length) % line.length];
  const loss = 0.9985 - Math.max(0, midi - 40) * 0.00006; let w = 0, prev = 0; const M = line.length;
  for (let i = 0; i < len; i++) {
    const a = line[(w - N + M) % M], b = line[(w - N - 1 + M) % M], y = a + (b - a) * frac;
    line[w] = loss * 0.5 * (y + prev); prev = y; out[i] = y; w = (w + 1) % M;
  }
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < len; i++) out[i] *= (0.7 / peak) * Math.min(1, (len - i) / (sr * 0.2));
  return out;
}
