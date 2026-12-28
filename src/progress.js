// Progress is written on the device first, so playing never waits for the network.
const read = () => { try { return JSON.parse(localStorage.again || '{}'); } catch { return {}; } };
const write = (v) => { try { localStorage.again = JSON.stringify(v); } catch { /* private mode */ } };
export const keyOf = (r) => `${r.song}/${r.level}`;

/** Newest place wins; the number of times finished never goes down. */
export function merge(mine, theirs) {
  const out = { ...mine };
  for (const r of theirs) { const k = keyOf(r), m = out[k]; out[k] = m ? { ...(Date.parse(m.played_at) >= Date.parse(r.played_at) ? m : r), finished: Math.max(m.finished, r.finished) } : r; }
  return out;
}
export const all = () => {
  const s = read(); if (s.songs) return s.songs;
  // Earlier versions remembered only the last song.
  return s.last?.id ? { [`${s.last.id}/${s.last.level}`]: { song: s.last.id, level: s.last.level, at: s.last.at, finished: 0, played_at: new Date(0).toISOString() } } : {};
};
export const save = (songs) => write({ songs });
export function mark(song, level, at, finished = false) {
  const songs = all(), k = `${song}/${level}`, row = { song, level, at, finished: (songs[k]?.finished ?? 0) + (finished ? 1 : 0), played_at: new Date().toISOString() };
  save({ ...songs, [k]: row }); return row;
}
export const latest = () => Object.values(all()).filter((r) => r.at > 0).sort((a, b) => Date.parse(b.played_at) - Date.parse(a.played_at))[0];
