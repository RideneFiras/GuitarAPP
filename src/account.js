// Google sign-in and progress that follows you between devices.
// Google sends a signed identity token straight back to this page and Supabase checks it, so there is
// no client secret anywhere. The two values below are public by design; row level security guards the data.
const URL_ = 'https://xmpswsvggommoccdqhbf.supabase.co';
const KEY = 'sb_publishable_qnf9_N04j0sPXpSLtUljQg_osNxrhUK';
const CLIENT = '231901624423-medsbn4eiflfho9h0otbb09tcg7u0m69.apps.googleusercontent.com';

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(24)));
let ready = null, user = null;
// Loaded only when needed, so the guitar appears first.
const db = () => (ready ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL_, KEY, { auth: { storageKey: 'again-session', detectSessionInUrl: false } })));

export const me = () => user && { name: user.user_metadata?.given_name || user.user_metadata?.full_name?.split(' ')[0] || 'You', email: user.email };

export async function signIn() {
  const nonce = random(), state = random();
  localStorage.setItem('again-ask', JSON.stringify({ nonce, state })); // an installed iPhone app may lose sessionStorage on the way back
  const hashed = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)));
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: CLIENT, redirect_uri: location.origin + '/', response_type: 'id_token', scope: 'openid email profile', nonce: hashed, state, prompt: 'select_account' }));
}

/** Finishes a sign-in if Google just sent us back, otherwise restores the last session. */
export async function start() {
  const back = new URLSearchParams(location.hash.slice(1)), token = back.get('id_token'), failed = back.get('error');
  if (token || failed) {
    history.replaceState(null, '', location.pathname);
    let sent = {}; try { sent = JSON.parse(localStorage.getItem('again-ask') || '{}'); } catch { /* start again */ } localStorage.removeItem('again-ask');
    if (failed === 'access_denied') return null;
    if (failed || !sent.state || back.get('state') !== sent.state) throw new Error('sign-in');
    const { data, error } = await (await db()).auth.signInWithIdToken({ provider: 'google', token, nonce: sent.nonce });
    if (error) throw error; user = data.user; return me();
  }
  if (!localStorage.getItem('again-session')) return null;
  const { data } = await (await db()).auth.getSession(); user = data.session?.user ?? null; return me();
}
/** Sends test recordings to this person's private folder. */
export async function store(files) { const s = (await db()).storage.from('tests'); for (const f of files) { const { error } = await s.upload(`${user.id}/${f.name}`, f, { contentType: f.type, upsert: false }); if (error && error.statusCode !== '409') throw error; } }
export async function signOut() { await (await db()).auth.signOut({ scope: 'local' }); user = null; }

const COLUMNS = { progress: 'song,level,at,finished,played_at', songs: 'id,title,artist,cover,url,sheet,removed,updated_at' };
export async function pull(table) {
  if (!user) return []; const { data, error } = await (await db()).from(table).select(COLUMNS[table]); if (error) throw error; return data;
}
/** Songs with a guitar part, as [id, artist, title, genre, level]; empty for accounts that may not read them. */
export async function partsIndex() { const { data, error } = await (await db()).rpc('parts_index'); if (error) throw error; return data ?? []; }
export async function part(id) { const { data, error } = await (await db()).from('parts').select('id,bpm,down,colour,riff,cuts,tab').eq('id', id).maybeSingle(); if (error) throw error; return data; }
/** Rows of packed chord charts; null for visitors and accounts that may not read them. */
export async function shelves(numbers) { if (!user) return null; const { data, error } = await (await db()).from('charts').select('shelf,data').in('shelf', numbers); if (error) throw error; return data?.length ? data : null; }
export async function push(table, rows) {
  if (!user || !rows.length) return; const { error } = await (await db()).from(table).upsert(rows.map((r) => ({ ...Object.fromEntries(COLUMNS[table].split(',').map((k) => [k, r[k]])), user_id: user.id }))); if (error) throw error;
}
