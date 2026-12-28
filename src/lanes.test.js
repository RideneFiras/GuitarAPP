import { expect, test } from 'vitest';
import { layout } from './lanes.js';
test('longer notes take more room, and none overlap', () => { const r = layout([{ beats: 1 }, { beats: 2 }, { beats: 0.25 }, { chord: 'Am', t: 0, end: 2 }]); expect(r[1].h).toBeGreaterThan(r[0].h); r.slice(1).forEach((x, i) => expect(x.y).toBe(r[i].y + r[i].h)); });
