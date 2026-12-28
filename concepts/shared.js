// Demo data and helpers shared by the three design concepts. No visual decisions live here.
export const STRINGS = [
  { n: 1, note: 'E', hz: 329.63 },
  { n: 2, note: 'B', hz: 246.94 },
  { n: 3, note: 'G', hz: 196.0 },
  { n: 4, note: 'D', hz: 146.83 },
  { n: 5, note: 'A', hz: 110.0 },
  { n: 6, note: 'E', hz: 82.41 },
];

// Ode to Joy (Beethoven, public domain): string, fret, note, finger
export const MELODY = [
  [1, 0, 'E', 0], [1, 0, 'E', 0], [1, 1, 'F', 1], [1, 3, 'G', 3],
  [1, 3, 'G', 3], [1, 1, 'F', 1], [1, 0, 'E', 0], [2, 3, 'D', 3],
  [2, 1, 'C', 1], [2, 1, 'C', 1], [2, 3, 'D', 3], [1, 0, 'E', 0],
  [1, 0, 'E', 0], [2, 3, 'D', 3], [2, 3, 'D', 3],
].map(([string, fret, note, finger]) => ({ string, fret, note, finger }));

export const SONGS = [
  { title: 'Ode to Joy', artist: 'Beethoven', level: 'Single notes', left: 'Bar 2' },
  { title: 'Greensleeves', artist: 'Traditional', level: 'Single notes', left: 'New' },
  { title: 'House of the Rising Sun', artist: 'Traditional', level: 'Easy chords', left: 'Verse' },
  { title: 'Scarborough Fair', artist: 'Traditional', level: 'Easy chords', left: 'New' },
  { title: 'Romance', artist: 'Anonymous', level: 'Full version', left: 'New' },
];

const q = new URLSearchParams(location.search);
export const screen = q.get('s') || 'home';
export const step = Number(q.get('i') ?? 3);
export const still = q.has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const fixedCents = Number(q.get('c') ?? -18);
export const href = (s) => `?s=${s}`;

/** Calls draw(cents) with a string being tuned up to pitch, or once when still. */
export function tuning(draw) {
  if (still) return draw(fixedCents);
  const t0 = performance.now();
  (function frame(now) {
    const t = ((now - t0) / 1000) % 7;
    const c = t > 4.5 ? 0 : -42 * Math.exp(-t * 0.9) * (1 + 0.12 * Math.sin(t * 9));
    draw(Math.abs(c) < 2 ? 0 : c);
    requestAnimationFrame(frame);
  })(t0);
}

/** Calls draw(index) for the current note, advancing on click, key or a demo timer. */
export function playing(draw) {
  let i = step;
  draw(i);
  if (still) return;
  const next = () => draw((i = (i + 1) % MELODY.length));
  addEventListener('click', (e) => e.target.closest('a') || next());
  addEventListener('keydown', (e) => e.key === ' ' && next());
  setInterval(next, 1600);
}
