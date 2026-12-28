import { expect, test } from 'vitest';
import { field, pick, rgb } from './colour.js';
const px = (...parts) => Uint8ClampedArray.from(parts.flatMap(([n, ...c]) => Array.from({ length: n }, () => [...c, 255]).flat()));
test('a small strong colour beats a large grey area', () => { const c = pick(px([700, 128, 128, 128], [300, 220, 40, 30])); expect(c[0]).toBeGreaterThan(0.7); expect(c[1]).toBeLessThan(0.3); });
test('white text stays readable on any cover', () => { const L = (h) => rgb(h).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((t, x, i) => t + x * [0.2126, 0.7152, 0.0722][i], 0); for (const c of [[1, 1, 1], [1, 1, 0], [0, 1, 0.3], [0, 0, 0], [0.9, 0.1, 0.1]]) expect(1.05 / (L(field(c)) + 0.05)).toBeGreaterThan(4.5); });
