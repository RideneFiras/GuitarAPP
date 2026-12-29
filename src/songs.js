// Public-domain and traditional songs only. Melodies are [string, fret, beats].
const E4 = [1, 0], F4 = [1, 1], G4 = [1, 3], D4 = [2, 3], C4 = [2, 1], B3 = [2, 0], A3 = [3, 2], Gs3 = [3, 1], G3 = [3, 0], Fs3 = [4, 4], E3 = [4, 2];
const line = (...a) => { const out = []; for (let i = 0; i < a.length; i += 2) out.push({ string: a[i][0], fret: a[i][1], beats: a[i + 1] }); return out; };

// Fret per string from 6 (low E) to 1, null = not played. Fingers in the same order.
export const CHORDS = {
  Am: { frets: [null, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  C: { frets: [null, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  D: { frets: [null, null, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  E: { frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  F: { frets: [null, null, 3, 2, 1, 1], fingers: [0, 0, 3, 2, 1, 1] },
  G: { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
};
const chords = (s, beats) => s.split(' ').map((name) => ({ chord: name, beats }));

const ode = (end) => line(E4, 1, E4, 1, F4, 1, G4, 1, G4, 1, F4, 1, E4, 1, D4, 1, C4, 1, C4, 1, D4, 1, E4, 1, ...end);
const twinkle = line(G3, 1, G3, 1, D4, 1, D4, 1, E4, 1, E4, 1, D4, 2, C4, 1, C4, 1, B3, 1, B3, 1, A3, 1, A3, 1, G3, 2);
const twinkleMid = line(D4, 1, D4, 1, C4, 1, C4, 1, B3, 1, B3, 1, A3, 2);
const green = line(A3, 1, C4, 2, D4, 1, E4, 1.5, F4, 0.5, E4, 1, D4, 2, B3, 1, G3, 1.5, A3, 0.5, B3, 1);

export const SONGS = [
  { id: 'ode', title: 'Ode to Joy', by: 'Beethoven', bpm: 104, tint: '#2b7870', notes: [...ode([E4, 1.5, D4, 0.5, D4, 2]), ...ode([D4, 1.5, C4, 0.5, C4, 2])] },
  { id: 'saints', title: 'When the Saints Go Marching In', by: 'Traditional', bpm: 132, tint: '#a8453a', notes: line(C4, 1, E4, 1, F4, 1, G4, 5, C4, 1, E4, 1, F4, 1, G4, 5, C4, 1, E4, 1, F4, 1, G4, 2, E4, 2, C4, 2, E4, 2, D4, 5, E4, 1, E4, 1, D4, 1, C4, 3, C4, 1, E4, 2, G4, 1, G4, 1, F4, 5, E4, 1, F4, 1, G4, 2, E4, 2, C4, 2, D4, 2, C4, 4) },
  { id: 'grace', title: 'Amazing Grace', by: 'Traditional', bpm: 84, tint: '#3d5a78', notes: line(G3, 1, C4, 2, E4, 0.5, C4, 0.5, E4, 2, D4, 1, C4, 2, A3, 1, G3, 2, G3, 1, C4, 2, E4, 0.5, C4, 0.5, E4, 2, D4, 1, G4, 5, E4, 1, G4, 2, E4, 0.5, C4, 0.5, E4, 2, D4, 1, C4, 2, A3, 1, G3, 2, G3, 1, C4, 2, E4, 0.5, C4, 0.5, E4, 2, D4, 1, C4, 3), chords: chords('C C F C C C G G C C F C C G C C', 3) },
  { id: 'green', title: 'Greensleeves', by: 'Traditional', bpm: 96, tint: '#4d6b3f', notes: [...green, ...line(C4, 2, A3, 1, A3, 1.5, Gs3, 0.5, A3, 1, B3, 2, Gs3, 1, E3, 2), ...green, ...line(C4, 1.5, B3, 0.5, A3, 1, Gs3, 1.5, Fs3, 0.5, Gs3, 1, A3, 3)] },
  { id: 'rising', title: 'House of the Rising Sun', by: 'Traditional', bpm: 90, tint: '#5b4a66', chords: chords('Am C D F Am C E E Am C D F Am E Am E', 3) },
  { id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', by: 'Traditional', bpm: 100, tint: '#8a6a2a', notes: [...twinkle, ...twinkleMid, ...twinkleMid, ...twinkle] },
];
export const LEVELS = [['riff', 'Riff'], ['notes', 'Single notes'], ['chords', 'Easy chords'], ['full', 'As written']];
const SHORT = { chords: 'Easy', full: 'Written' }; // four names have to fit side by side
export const levelsOf = (s) => LEVELS.filter(([k]) => s[k]).map(([k, t], _, all) => [k, s.mine && k === 'notes' ? 'Picking' : all.length > 3 ? SHORT[k] ?? t : t]);
