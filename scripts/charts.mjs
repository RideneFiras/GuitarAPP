// Packs the Chordonomicon collection (chordonomicon_v2.csv, CC BY-NC 4.0) into import files for the private `charts` table.
// Usage: node scripts/charts.mjs <chordonomicon_v2.csv> <outDir>
import { createReadStream, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { deflateRawSync } from 'node:zlib'; import { SHELVES, shelfOf } from '../src/shelf.js';
const [, , file, dir] = process.argv, shelves = Array.from({ length: SHELVES }, () => new Map()); let head = null, songs = 0, rows = 0, cell = '', row = [], quoted = false, was = '';
const take = (r) => { if (!head) return void (head = r); if (r.length !== head.length) throw new Error(`row ${rows} has ${r.length} cells`); rows++; const id = r[head.indexOf('spotify_song_id')], chart = r[head.indexOf('chords')].replace(/\s+/g, ' ').trim(); if (!/^[A-Za-z0-9]{22}$/.test(id) || chart.split(' ').length < 4) return; const s = shelves[shelfOf(id)], all = s.get(id) ?? []; if (all.length < 4 && !all.includes(chart)) { all.push(chart); s.set(id, all); songs++; } };
for await (const part of createReadStream(file, 'utf8')) for (const c of part) {
  if (quoted) { if (c === '"') { quoted = false; was = '"'; } else cell += c; continue; }
  if (c === '"') { if (was === '"') cell += '"'; quoted = true; was = ''; continue; } was = '';
  if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); cell = ''; take(row); row = []; } else if (c !== '\r') cell += c;
}
if (cell || row.length) take([...row, cell]);
const out = [[]]; let size = 0, total = 0; shelves.forEach((s, i) => { const data = deflateRawSync([...s].sort((a, b) => (a[1][0] < b[1][0] ? -1 : 1)).flatMap(([id, all]) => all.map((c) => `${id} ${c}`)).join('\n'), { level: 9 }).toString('base64'); if (size + data.length > 8.8e6) { out.push([]); size = 0; } size += data.length + 8; total += data.length; out.at(-1).push(`${i},${data}`); });
out.forEach((l, i) => writeFileSync(join(dir, `charts-${i + 1}.csv`), ['shelf,data', ...l].join('\n') + '\n')); console.log({ rows, charts: songs, songs: shelves.reduce((n, s) => n + s.size, 0), MB: +(total / 1e6).toFixed(1), files: out.length, perShelfKB: +(total / SHELVES / 1000).toFixed(1) });
