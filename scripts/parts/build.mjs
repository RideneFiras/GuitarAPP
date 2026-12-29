// Turns a folder archive of MIDI files (artist/title.mid in a .tar.gz) into guitar parts, one JSON line per song.
// Usage: node scripts/parts/build.mjs <archive.tar.gz> <out.jsonl> [--part=1/4]   (parts can run side by side)
// The songs belong to their writers: keep the output private and out of the repository.
import { createHash } from 'node:crypto'; import { writeFileSync } from 'node:fs';
import { walk, parse } from './midi.mjs'; import { alike, candidates, colour, cuts, level, pack, riff, tab } from './guitar.mjs';
const [, , archive, out, flag] = process.argv, [part, parts] = (flag?.replace('--part=', '') ?? '1/1').split('/').map(Number); if (!out || !(part >= 1 && part <= parts)) throw new Error('usage: build.mjs <archive> <out> [--part=1/4]');
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(), split = (n) => { const [a, f] = n.split('/').slice(-2); return { artist: a.trim(), title: f.replace(/\.mid$/, '').replace(/\.\d+$/, '').trim() }; };
const idOf = ({ artist, title }) => createHash('sha256').update(plain(artist) + '/' + plain(title)).digest('hex').slice(0, 12), songs = new Map(); let files = 0, broken = 0;
await walk(archive, (n) => parseInt(idOf(split(n)).slice(0, 6), 16) % parts === part - 1, (n, b) => {
  files++; try { const m = parse(b), s = split(n), id = idOf(s); if (!songs.has(id)) songs.set(id, { id, ...s, files: [] }); m.parts.forEach((p) => (p.notes = p.notes.filter((x) => x.t < 2000))); m.parts = m.parts.filter((p) => p.notes.length); if (!m.parts.length) return; // damaged files have notes hours later
    const best = candidates(m)[0]; songs.get(id).files.push({ colour: colour(m), bpm: m.tempos.find((t) => t[0] > 0.5 || m.tempos.length === 1)?.[1] ?? m.tempos[0]?.[1] ?? 120, bar: m.bar >= 1 && m.bar <= 8 ? m.bar : 4, best }); } catch { broken++; }
});
const rows = []; for (const s of songs.values()) {
  // Files of one song are sometimes moved to another key. The key most of them share is taken to be the right one.
  const keyed = s.files.map((f) => ({ ...f, votes: s.files.filter((g) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].every((u) => alike(f.colour, g.colour, u) < alike(f.colour, g.colour))).length })), top = Math.max(0, ...keyed.map((f) => f.votes));
  for (const f of keyed.filter((x) => x.best && x.votes >= top * 0.6).sort((a, b) => b.best.score - a.best.score)) {
    if (f.best.score < 1.6) break; const t = tab(f.best.part); if (!t || t.steps.length < 24) continue; const steps = t.steps.slice(0, 1500), bpm = Math.min(240, Math.max(40, Math.round(f.bpm)));
    rows.push({ id: s.id, artist: s.artist, title: s.title, bpm, down: t.down, hard: +level(steps, bpm).toFixed(2), colour: f.colour, riff: riff(steps, f.bar), cuts: cuts(steps, f.bar), tab: pack(steps) }); break;
  }
}
writeFileSync(out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n'); console.log(`${files} files, ${broken} unreadable, ${songs.size} songs, ${rows.length} with a guitar part`);
