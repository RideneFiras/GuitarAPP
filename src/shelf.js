// Chord charts in the app's own table: every song's Spotify ID leads to one of SHELVES rows, which holds a few hundred packed charts.
export const SHELVES = 4096;
export const shelfOf = (id) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % SHELVES; };
/** Base64 of raw deflate -> Map of ID to charts. Each line is an ID, a space and the chart. */
export async function unpackShelf(data) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(), out = new Map();
  for (const l of text.split('\n')) { const i = l.indexOf(' '); if (i > 0) { const id = l.slice(0, i); out.set(id, [...(out.get(id) ?? []), l.slice(i + 1)]); } } return out;
}
