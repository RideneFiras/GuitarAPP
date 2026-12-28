// Reads the person's playlists from Spotify. Sign-in uses PKCE, so there is no secret; tokens stay on this device.
const CLIENT = '9427e7e0d8d54a6586d1c820952b4792', SCOPE = 'playlist-read-private playlist-read-collaborative user-library-read', API = 'https://api.spotify.com/v1';
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), random = () => b64(crypto.getRandomValues(new Uint8Array(48)));
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, put = (k, v) => (v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k));
const home = () => location.origin + '/';

export const connected = () => !!get('again-spotify');
export const disconnect = () => { known = null; put('again-spotify'); };
let known = null; // playlists already loaded, shown at once next time
export async function connect() {
  const verifier = random(), state = 'spotify-' + random(); put('again-spotify-ask', { verifier, state });
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  location.assign('https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: CLIENT, response_type: 'code', redirect_uri: home(), scope: SCOPE, state, code_challenge_method: 'S256', code_challenge: challenge }));
}
async function token(body) {
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', body: new URLSearchParams({ client_id: CLIENT, ...body }) });
  if (!r.ok) { if (r.status === 400 && body.grant_type === 'refresh_token') disconnect(); throw new Error('spotify ' + r.status); }
  const t = await r.json(); put('again-spotify', { access: t.access_token, refresh: t.refresh_token ?? get('again-spotify')?.refresh, until: Date.now() + (t.expires_in - 60) * 1000 });
}
/** True when Spotify just sent us back and it worked; false when this visit has nothing to do with Spotify. */
export async function finish() {
  const q = new URLSearchParams(location.search), state = q.get('state'); if (!state?.startsWith('spotify-')) return false;
  const ask = get('again-spotify-ask'); put('again-spotify-ask'); history.replaceState(null, '', location.pathname);
  if (q.get('error') === 'access_denied') return false; if (!ask || ask.state !== state || !q.get('code')) throw new Error('spotify state');
  await token({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: home(), code_verifier: ask.verifier }); return true;
}
let renewing = null;
async function api(path) {
  let t = get('again-spotify'); if (!t) throw new Error('not connected');
  if (Date.now() > t.until) { await (renewing ??= token({ grant_type: 'refresh_token', refresh_token: t.refresh }).finally(() => (renewing = null))); t = get('again-spotify'); }
  const r = await fetch(path.startsWith('http') ? path : API + path, { headers: { Authorization: `Bearer ${t.access}` } }); if (r.status === 401) disconnect(); if (!r.ok) throw Object.assign(new Error('spotify ' + r.status), { status: r.status }); return r.json();
}
const picture = (images) => (images?.length ? [...images].sort((a, b) => (a.width ?? 640) - (b.width ?? 640)).find((i) => (i.width ?? 640) >= 160) ?? images[0] : null)?.url ?? null;
const track = (t) => (t?.id && (t.type ?? 'track') === 'track' ? { id: 'sp:' + t.id, title: t.name, artist: (t.artists ?? []).map((a) => a.name).join(', '), cover: picture(t.album?.images), url: `https://open.spotify.com/track/${t.id}` } : null);
const rows = (page) => (page.items ?? []).map((i) => track(i.item ?? i.track)).filter(Boolean);

/** Calls show(list) with everything loaded so far, first as soon as the first 50 are there. */
export async function playlists(show) {
  if (known) return show(known); let next = '/me/playlists?limit=50', out = [];
  while (next && out.length < 500) { const p = await api(next); out = [...out, ...(p.items ?? []).filter(Boolean).map((x) => ({ id: x.id, title: x.name, cover: picture(x.images), count: (x.items ?? x.tracks)?.total ?? null }))]; show(out); next = p.next; } if (connected()) known = out;
}
/** Up to 500 songs of a playlist, or of the liked songs, handed over page by page: show(songs, done). */
export async function songsIn(id, show) {
  let next = id === 'liked' ? '/me/tracks?limit=50' : `/playlists/${encodeURIComponent(id)}/items?limit=50`; let n = 0; while (next) { const p = await api(next), some = rows(p); n += p.items?.length ?? 0; next = n < 500 ? p.next : null; show(some, !next); }
}
export async function search(q) { const p = await api('/search?' + new URLSearchParams({ q, type: 'track', limit: 10 })); return (p.tracks?.items ?? []).map(track).filter(Boolean); }
/** Spotify IDs of other releases of the same song (album, single, remaster). */
export async function versions(title, artist) { const t = title.replace(/\s[-–(\[].*$/, ''), p = await api('/search?' + new URLSearchParams({ q: `track:"${t}" artist:"${artist.split(',')[0]}"`, type: 'track', limit: 10 })); return (p.tracks?.items ?? []).filter((x) => x?.id && x.name.toLowerCase().startsWith(t.toLowerCase())).map((x) => x.id); }
/** Understands links and URIs: { kind: 'playlist' | 'track', id } or null. */
export function link(text) { const m = /(?:open\.spotify\.com\/(?:intl-[a-z]+\/)?|spotify:)(playlist|track)[/:]([A-Za-z0-9]{10,40})/.exec(text); return m && { kind: m[1], id: m[2] }; }
export const one = async (id) => track(await api('/tracks/' + encodeURIComponent(id)));
