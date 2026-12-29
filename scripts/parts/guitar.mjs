// Picks the guitar part worth playing in a MIDI file and puts it on the neck.
const OPEN = [40, 45, 50, 55, 59, 64], TICKS = 12; // steps are counted in twelfths of a beat
const lastOf = (p) => p.notes.at(-1).t;

/** Every guitar part that could be the one, best first: { part, score }. */
export function candidates(m) {
  const end = Math.max(1, ...m.parts.filter((p) => p.notes.length).map(lastOf));
  return m.parts.filter((p) => p.channel !== 9 && p.program >= 24 && p.program <= 31 && p.notes.length >= 40 && !/\bbass\b|voc|voice|melod|sing(er)?\b|choir|lyric|flute|sax/i.test(p.name)).map((part) => {
    const ns = part.notes, bars = new Set(ns.map((n) => Math.floor(n.t / m.bar))), hits = new Set(ns.map((n) => Math.round(n.t * TICKS))).size, inside = ns.filter((n) => n.n >= 38 && n.n <= 79).length / ns.length, pitch = ns.reduce((s, n) => s + n.n, 0) / ns.length;
    const cover = bars.size / (end / m.bar), first = Math.min(...ns.map((n) => n.t)) / end, name = part.name.toLowerCase();
    const score = Math.min(1, cover) * 1.6 + inside * 2 - first * 2.2 - Math.max(0, pitch - 62) * 0.07 - (hits / (bars.size * m.bar) > 4 ? 0.5 : 0) - (/lead|solo|over ?dub|harm|echo|delay|fx/.test(name) ? 0.5 : 0) + (/riff|rhy|acou|strum|main|(guitar|gtr|git)\D{0,3}1\b/.test(name) ? 0.3 : 0) - (hits < 60 ? 0.6 : 0);
    return { part, score };
  }).sort((a, b) => b.score - a.score);
}

const known = new Map();
/** Ways to hold these pitches: [{ at: [[string index, fret]], low, high, cost }]. */
function grips(ps) {
  const id = ps.join(); if (known.has(id)) return known.get(id); const out = [];
  const go = (k, from, at) => {
    if (k === ps.length) { const f = at.map((x) => x[1]).filter(Boolean), low = f.length ? Math.min(...f) : 0, high = f.length ? Math.max(...f) : 0; if (high - low > 4) return; const gaps = at.slice(1).filter((x, i) => x[0] - at[i][0] > 1).length; out.push({ at, low, high, cost: (at.reduce((s, x) => s + x[1], 0) / at.length) * 0.12 + (high > 12 ? 2 : 0) + Math.max(0, high - low - 2) * 0.9 + gaps * 0.5 }); return; }
    for (let s = from; s < 6; s++) { const f = ps[k] - OPEN[s]; if (f >= 0 && f <= (ps.length > 1 ? 15 : 19)) go(k + 1, s + 1, [...at, [s, f]]); }
  };
  go(0, 0, []); out.sort((a, b) => a.cost - b.cost); out.length = Math.min(out.length, 10); known.set(id, out); return out;
}
/** The chosen notes, with inner ones left out until a hand can hold them. */
function hold(ps) { let q = [...ps]; if (q.length > 6) q = [q[0], ...q.slice(-5)]; for (;;) { const g = grips(q); if (g.length) return g; if (q.length < 2) return []; q.splice(q.length > 2 ? 1 : 0, 1); } }

/**
 * { steps: [{ t, beats, at: [[string 1-6, fret]] }], down }, with the least movement of the hand.
 * `down`: how many semitones the original guitar is tuned lower; the frets are the same.
 */
export function tab(part) {
  const by = new Map(); for (const n of part.notes) { const k = Math.round(n.t * TICKS); if (!by.has(k)) by.set(k, new Set()); by.get(k).add(n.n); }
  // Notes a hair apart are one strum.
  const line = []; for (const [k, set] of [...by].sort((a, b) => a[0] - b[0])) { const l = line.at(-1); if (l && k - l.k <= 1) set.forEach((n) => l.set.add(n)); else line.push({ k, set: new Set(set) }); }
  const all = part.notes.map((n) => n.n), share = (f) => all.filter(f).length / all.length; if (share((n) => n < 36) > 0.1) return null; // a bass, or a seven-string
  let down = 0; for (let n = 36; n < 40 && !down; n++) if (share((x) => x === n) > (n < 38 ? 0.08 : 0.03)) down = 40 - n; // now and then a low note is a slip, often is a tuning
  const L = line.map(({ k, set }) => ({ k, g: hold([...set].map((n) => n + down).filter((n) => n >= 40).sort((a, b) => a - b)) })).filter((x) => x.g[0]?.at.length); if (!L.length) return null;
  let prev = null; const back = []; for (const x of L) { const cur = x.g.map((p) => { let best = prev ? null : { p, c: p.cost, from: -1, hand: p.low || 2 }; prev?.forEach((q, i) => { const hand = !p.low ? q.hand : p.low < q.hand ? p.low : p.high > q.hand + 3 ? Math.max(1, p.high - 3) : q.hand, c = q.c + p.cost + Math.abs(hand - q.hand) * 0.9 + Math.abs(p.at[0][0] - q.p.at[0][0]) * 0.15; if (!best || c < best.c) best = { p, c, from: i, hand }; }); return best; }); back.push(cur); prev = cur; }
  let i = prev.reduce((b, q, k) => (q.c < prev[b].c ? k : b), 0); const out = []; for (let k = back.length - 1; k >= 0; k--) { out.unshift(back[k][i].p); i = back[k][i].from; }
  return { down, steps: out.map((p, k) => ({ t: L[k].k / TICKS, beats: Math.min(4, Math.max(1 / TICKS, ((L[k + 1]?.k ?? L[k].k + TICKS) - L[k].k) / TICKS)), at: p.at.map(([s, f]) => [6 - s, f]) })) };
}

/** The phrase that carries the song, as [first step, last step + 1]: repeated often, early, and with something to play. */
export function riff(steps, bar) {
  const start = new Map(); steps.forEach((s, i) => { const b = Math.floor(s.t / bar + 0.02); if (!start.has(b)) start.set(b, i); }); const last = Math.floor(steps.at(-1).t / bar), cut = (b) => { for (let k = b; k <= last; k++) if (start.has(k)) return start.get(k); return steps.length; };
  let best = null; for (const n of [4, 2]) { const seen = new Map(); for (let b = Math.floor(steps[0].t / bar); b + n <= last + 1; b++) { const a = cut(b), z = cut(b + n), some = steps.slice(a, z); if (some.length < 5 || !start.has(b)) continue; const id = some.map((s) => Math.round((s.t - b * bar) * 4) + ':' + s.at.map((x) => x.join('.')).join()).join(' '), e = seen.get(id) ?? { a, z, b, times: 0, kinds: new Set(some.map((s) => s.at.join())).size, moves: some.filter((s, i) => i && s.at.join() !== some[i - 1].at.join()).length / some.length, len: z - a }; e.times++; seen.set(id, e); }
    for (const e of seen.values()) { const score = Math.min(4, e.times) + Math.min(4, e.kinds) * 0.7 + e.moves * 2.2 + (n === 4 ? 0.8 : 0) - (e.b / (last + 1)) * 5 + (e.a === 0 ? 1.2 : 0) - (e.len > 48 ? 1.5 : 0); if (!best || score > best.score) best = { ...e, score }; } }
  return best ? [best.a, best.z] : [0, Math.min(steps.length, 16)];
}
/** Where each stretch of 8 bars starts. */
export function cuts(steps, bar) { const out = [0]; let next = Math.floor(steps[0].t / bar + 0.02) + 8; steps.forEach((s, i) => { const b = Math.floor(s.t / bar + 0.02); if (b >= next) { if (i - out.at(-1) >= 4) out.push(i); next = b - ((b - next) % 8) + 8; } }); return out; }

/** How much of each of the 12 notes the whole song has, 0 to 99. */
export function colour(m) { const v = new Array(12).fill(0); for (const p of m.parts) if (p.channel !== 9) for (const n of p.notes) v[n.n % 12] += Math.min(2, n.d); const top = Math.max(...v) || 1; return v.map((x) => Math.round((x / top) * 99)); }
export function alike(a, b, up = 0) { const mean = (x) => x.reduce((s, y) => s + y, 0) / 12, ma = mean(a), mb = mean(b); let x = 0, y = 0, z = 0; for (let i = 0; i < 12; i++) { const p = a[i] - ma, q = b[(i + up) % 12] - mb; x += p * q; y += p * p; z += q * q; } return x / (Math.sqrt(y * z) || 1); }
/** 1 easy, 2 medium, 3 hard: speed, stretches, jumps and how much there is to hold. */
export function level(steps, bpm) {
  const secs = steps.map((s) => (s.beats * 60) / bpm).sort((a, b) => a - b), quick = secs[Math.floor(secs.length * 0.2)], high = steps.filter((s) => s.at.some((x) => x[1] > 7)).length / steps.length; let jumps = 0, was = null; for (const s of steps) { const f = Math.min(...s.at.map((x) => x[1]).filter(Boolean)); if (f === Infinity) continue; if (was != null && Math.abs(f - was) > 4) jumps++; was = f; }
  const x = Math.max(0, 0.42 - quick) * 5 + high * 0.9 + (jumps / steps.length) * 5 + new Set(steps.map((s) => s.at.join())).size / 90; return x;
}
/** '6:60,52 12:10' : length in twelfths of a beat, then string and fret of each note. */
export const pack = (steps) => steps.map((s) => Math.round(s.beats * TICKS) + ':' + s.at.map((x) => x[0] + '' + x[1]).join()).join(' ');
