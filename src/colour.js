// The song's cover decides the colour of the room.
const KEY = 'again-tints', known = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const hex = (c) => '#' + c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('');
const lum = (c) => c.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((t, x, i) => t + x * [0.2126, 0.7152, 0.0722][i], 0);
/** Darkens a colour until white text on it is comfortable to read (contrast 4.6 or more), and lifts near-black. */
export function field(c) { let out = [...c]; while (1.05 / (lum(out) + 0.05) < 4.6) out = out.map((x) => x * 0.95); if (Math.max(...out) < 0.2) out = out.map((x) => x + 0.16); return hex(out); }
/** The most characteristic colour in RGBA pixels: common, but saturated colours count for more than grey ones. */
export function pick(px) {
  const bins = new Map(); for (let i = 0; i < px.length; i += 4) { const c = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255], hi = Math.max(...c), lo = Math.min(...c), k = c.map((x) => Math.floor(x * 5.99)).join(), b = bins.get(k) ?? { n: 0, w: 0, c: [0, 0, 0] }; b.n++; b.w += 0.12 + (hi - lo) * hi * 1.6; c.forEach((x, j) => (b.c[j] += x)); bins.set(k, b); }
  const best = [...bins.values()].sort((a, b) => b.w - a.w)[0]; return best.c.map((x) => x / best.n);
}
export async function tintOf(song) {
  if (!song.cover) return song.tint; const k = known(); if (k[song.cover]) return k[song.cover];
  try {
    const img = new Image(); img.crossOrigin = 'anonymous'; img.src = song.cover; await img.decode(); const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 32, 32);
    const t = field(pick(x.getImageData(0, 0, 32, 32).data)); localStorage.setItem(KEY, JSON.stringify({ ...known(), [song.cover]: t })); return t;
  } catch { return song.tint; }
}
