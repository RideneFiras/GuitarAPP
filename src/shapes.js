// Chord names, how to hold them, and how to make a song easier.
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, SHARP = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const KIND = { '': '', M: '', maj: '', major: '', m: 'm', min: 'm', '-': 'm', minor: 'm', 7: '7', 9: '7', 11: '7', 13: '7', '7sus4': 'sus4', m7: 'm7', min7: 'm7', '-7': 'm7', m9: 'm7', m11: 'm7', maj7: 'maj7', M7: 'maj7', maj9: 'maj7', 'Δ': 'maj7', sus: 'sus4', sus4: 'sus4', sus2: 'sus2', add9: 'add9', add2: 'add9', 2: 'add9', 6: '', '6/9': '', m6: 'm', 5: '5', dim: 'dim', dim7: 'dim', '°': 'dim', 'ø': 'dim', m7b5: 'dim', aug: 'aug', '+': 'aug' };
const NAME = /^([A-G])([#b♯♭]?)(maj7|maj9|major|maj|minor|min7|min|m7b5|m7|m9|m11|m6|m|M7|M|-7|-|dim7|dim|aug|add9|add2|7sus4|sus2|sus4|sus|6\/9|6|7|9|11|13|2|5|Δ|°|ø|\+)?(?:\/([A-G])([#b♯♭]?))?$/;
const pc = (l, a) => (PC[l] + (a === '#' || a === '♯' ? 1 : a === 'b' || a === '♭' ? 11 : 0)) % 12;

/** 'F#m7/E' -> { root: 6, kind: 'm7' }; null when it is not a chord. */
export function read(name) { const m = NAME.exec(name); return m && { root: pc(m[1], m[2]), kind: KIND[m[3] ?? ''] }; }
export const nameFrom = (root, kind) => SHARP[(root + 12) % 12] + kind;
/** One spelling per chord, without the parts that do not change the shape. */
export const tidy = (name) => { const c = read(name); return c && nameFrom(c.root, c.kind); };

const s = (frets, fingers) => ({ frets: [...frets].map((f) => (f === 'x' ? null : +f)), fingers: [...fingers].map(Number) });
const OPEN = {
  C: s('x32010', '032010'), D: s('xx0232', '000132'), E: s('022100', '023100'), G: s('320003', '210003'), A: s('x02220', '001230'), F: s('xx3211', '003211'),
  Am: s('x02210', '002310'), Em: s('022000', '023000'), Dm: s('xx0231', '000231'),
  C7: s('x32310', '032410'), D7: s('xx0212', '000213'), E7: s('020100', '020100'), G7: s('320001', '320001'), A7: s('x02020', '002030'), B7: s('x21202', '021304'),
  Am7: s('x02010', '002010'), Em7: s('022030', '012030'), Dm7: s('xx0211', '000211'),
  Cmaj7: s('x32000', '032000'), Dmaj7: s('xx0222', '000123'), Gmaj7: s('320002', '320001'), Amaj7: s('x02120', '002130'), Emaj7: s('021100', '031200'), Fmaj7: s('xx3210', '003210'),
  Dsus4: s('xx0233', '000134'), Asus4: s('x02230', '001240'), Esus4: s('022200', '023400'), Dsus2: s('xx0230', '000130'), Asus2: s('x02200', '001200'), Cadd9: s('x32030', '021030'), Gadd9: s('320203', '210304'), Aadd9: s('x02420', '001420'),
};
// Movable shapes: frets relative to the barre. `e` has its root on the 6th string, `a` on the 5th.
const MOVE = {
  '': { e: ['022100', '134211'], a: ['x02220', '013331'] }, m: { e: ['022000', '134111'], a: ['x02210', '013421'] }, 7: { e: ['020100', '131211'], a: ['x02020', '013141'] }, m7: { e: ['020000', '131111'], a: ['x02010', '013121'] },
  maj7: { e: ['x', 'x'], a: ['x02120', '013241'] }, sus4: { e: ['022200', '134411'], a: ['x02230', '012341'] }, sus2: { a: ['x02200', '013411'] }, 5: { e: ['022xxx', '134000'], a: ['x022xx', '013400'] },
  aug: { a: ['x0322x', '014230'] }, dim: { a: ['x0121x', '012430'] }, add9: { a: ['x02420', '012431'] },
};
/** { frets, fingers } from the low string to the high one, or null. */
export function shapeOf(name) {
  if (OPEN[name]) return OPEN[name]; const c = read(name); if (!c) return null; const id = nameFrom(c.root, c.kind); if (OPEN[id]) return OPEN[id];
  const at = { e: (c.root - 4 + 12) % 12 || 12, a: (c.root - 9 + 12) % 12 || 12 }, sets = MOVE[c.kind], pick = ['e', 'a'].filter((k) => sets[k] && sets[k][0] !== 'x').sort((x, y) => at[x] - at[y])[0], shape = s(...sets[pick]);
  return { frets: shape.frets.map((f) => (f === null ? null : f + at[pick])), fingers: shape.fingers };
}

const EASE = { C: 1, D: 1, E: 1, G: 1, A: 1, Am: 1, Em: 0.8, Dm: 1.2, F: 2.2 }, ease = (n) => EASE[n] ?? 5;
/** Plain major and minor chords in the key with the easiest shapes; the capo brings the pitch back. */
export function simplify(names, highest = 7) {
  const plain = names.map((n) => { const c = read(n); return { root: c.root, kind: ['m', 'm7', 'dim'].includes(c.kind) ? 'm' : '' }; }), used = [...new Map(plain.map((c) => [c.root + c.kind, c])).values()];
  const cost = (capo) => used.reduce((t, c) => t + ease(nameFrom(c.root - capo, c.kind)), 0) + (capo ? 0.6 + capo * (highest < 7 ? 1 : 0.25) : 0); // without a capo, moving the song has to be worth it
  const capo = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => c <= highest).sort((a, b) => cost(a) - cost(b))[0];
  return { capo, chords: plain.map((c) => nameFrom(c.root - capo, c.kind)) };
}
/** The chord's root as one note on the low strings, close to the nut. */
export function rootNote(name) { const { root } = read(name), low = (root - 4 + 12) % 12; return low < 5 ? { string: 6, fret: low } : low < 10 ? { string: 5, fret: low - 5 } : { string: 4, fret: low - 10 }; }

/** Takes any pasted chord sheet (chords above words, [Am]inline, or just chords) and returns the chord names in order. */
export function readSheet(text) {
  const out = []; let capo = 0;
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const cap = /capo\D{0,12}(\d{1,2})/i.exec(raw); if (cap) { if (+cap[1] < 12) capo = +cap[1]; continue; }
    if (/^\s*[eBGDAE]?\s*\|?[-\d|hpbr~/\\x\s]*-{3,}/.test(raw)) continue; // tablature
    let found = [...raw.matchAll(/\[(?:ch\])?([^\]\[]{1,10})(?:\[\/ch)?\]/g)].map((m) => m[1].trim()).filter(read);
    if (!found.length) {
      const words = raw.replace(/\[[^\]]*\]|\([^)]*\)|^\s*[A-Za-z][\w -]*:/g, ' ').split(/[\s|,–—]+|(?:^|\s)-(?=\s|$)/).filter(Boolean).filter((w) => !/^(x\d+|\d+x|%|\/+|N\.?C\.?|\*+|\.+|-+|→|>)$/i.test(w));
      if (!words.length || words.filter(read).length / words.length < 0.75) continue;
      if (words.length === 1 && words[0] === 'A' && /\bA\b\s+\S/.test(raw)) continue;
      found = words.filter(read);
    }
    const times = /(?:^|\s|\()(?:x\s?(\d)|(\d)\s?x)(?=\s|\)|$)/i.exec(raw), n = Math.min(8, +(times?.[1] ?? times?.[2] ?? 1) || 1); for (let i = 0; i < n; i++) out.push(...found.map(tidy));
  }
  return { chords: out.slice(0, 400), capo };
}
