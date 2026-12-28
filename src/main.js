import { Neck, fretAt, spot, stringX } from './neck.js';
import { OPEN, NAMES, sound, wake, listen } from './audio.js';
import { SONGS, levelsOf } from './songs.js';
import { readSheet, shapeOf } from './shapes.js';
import { rgb, tintOf } from './colour.js';
import * as library from './library.js';
import * as spotify from './spotify.js';
import * as trial from './trial.js';
import '@fontsource-variable/archivo/wdth.css';
import { Sheet } from './sheet.js';
import * as progress from './progress.js';
import * as account from './account.js';

const $ = (s) => document.querySelector(s), neck = new Neck($('canvas')), body = document.body;
const PRESS = [0.95, 0.94, 0.91], HIT = [0.45, 0.83, 0.55], RED = [0.86, 0.24, 0.2], BONE = [0.88, 0.87, 0.83], DIM = [0.4, 0.42, 0.41];
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'], tall = () => neck.H / neck.W > 1.2;
let mode = 'songs', song = SONGS[0], level = 'notes', at = 0, tuned = 6, busy = false, demo = 0, strummed = new Set();

// One instrument. Each place in the app is somewhere the camera stands.
const places = {
  songs: () => ({ x: 0, v: tall() ? 5.2 : 4.2, w: 9 }),
  tune: () => ({ x: 0, v: tall() ? 2.7 : 2.2, w: 7.1 }),
  play: () => ({ x: 0, v: tall() ? 4.75 : 4.4, w: 7.1 }),
};
function go(next, jump) {
  trial.log('screen', { mode: next, song: song.id, level }); stopDemo(); mode = next; body.dataset.mode = next; neck.to = places[next](); if (jump) neck.jump();
  neck.strings.forEach((s) => { s.start = 0; s.bowTo = 0; }); neck.marks = []; labels([]);
  document.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === next ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  sheet.to(next === 'songs' ? 'half' : 'gone');
  if (next === 'play') { show(); navigator.wakeLock?.request('screen').catch(() => {}); }
  if (next === 'tune') pick(tuned); next === 'songs' ? micStop() : micStart();
}

// ---- Songs -------------------------------------------------------------
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const songs = () => [...library.list(), ...SONGS], find = (id) => songs().find((s) => s.id === id);
// A song without a cover is drawn as its own first notes, as tab on six strings.
function art(s) {
  if (s.cover) return `<img class="art" src="${esc(s.cover)}" alt="" loading="lazy" decoding="async">`;
  const pts = s.notes ? s.notes.slice(0, 7).map((n, i) => [12 + i * 12.6, n.string]) : (s.chords ?? []).slice(0, 4).flatMap((c, i) => shapeOf(c.chord).frets.map((f, k) => [f ? 16 + i * 22 : null, 6 - k]).filter((p) => p[0]));
  return `<svg class="art" viewBox="0 0 100 100" aria-hidden="true" style="background:${s.tint ?? '#2a2a2a'}">${[1, 2, 3, 4, 5, 6].map((n) => `<path d="M0 ${8 + n * 12}H100" stroke="#fff" stroke-opacity=".38" stroke-width="${0.8 + n * 0.25}"/>`).join('')}${pts.map(([x, n]) => `<circle cx="${x}" cy="${8 + n * 12}" r="5.4" fill="#fff" stroke="none"/>`).join('')}</svg>`;
}
/** The room around the guitar, the panel and the song page all take the song's colour. */
function paint(hex) { document.documentElement.style.setProperty('--tint', hex ?? '#2a2a2a'); neck.roomTo = hex ? rgb(hex) : [0.105, 0.105, 0.105]; }
const paintSong = (s) => { paint(s.tint); if (s.cover) tintOf(s).then((t) => song === s && mode !== 'tune' && !(mode === 'songs' && $('#detail').hidden) && paint(t)); };

const PERSON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1-3.6 3.8-5.2 7-5.2s6 1.6 7 5.2"/></svg>', CHEVRON = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
const row = (s, attr) => `<button class="row" ${attr}>${art(s)}<span><b>${esc(s.title)}</b><small>${esc(s.by ?? s.artist)}</small></span></button>`;
function list() {
  const last = progress.latest(), s = last && find(last.song), part = s?.[last.level], who = account.me(), mine = library.list();
  $('#me').innerHTML = who ? '<b></b>' : PERSON; if (who) $('#me b').textContent = who.name[0].toUpperCase(); $('#me').setAttribute('aria-label', who ? 'Account' : 'Sign in');
  $('#resume').innerHTML = part ? `<button class="resume" data-resume style="background:${s.tint}">${art(s)}<span><small>Keep playing</small><b>${esc(s.title)}</b></span><i style="width:${Math.round((last.at / part.length) * 100)}%"></i></button>` : '';
  if (part && s.cover) tintOf(s).then((t) => { const b = $('[data-resume]'); if (b) b.style.background = t; });
  $('#rows').innerHTML = (mine.length ? `<div class="head"><h2>Yours</h2><button class="plus" data-add aria-label="Add songs">${PLUS}</button></div>${mine.map((x) => row(x, `data-song="${esc(x.id)}"`)).join('')}`
    : '<button class="bring" data-add><b>Bring your own songs.</b><span>Pick them from your Spotify playlists.</span><em>Add songs</em></button>') + `<div class="head"><h2>Easy to start with</h2></div>${SONGS.map((x) => row(x, `data-song="${x.id}"`)).join('')}`;
}
// Every page other than the list. `back` is where the button at the top goes.
let goBack = null, listY = 0;
function page(html, { back = null, label = 'Songs', coloured = false } = {}) {
  if (!$('#list').hidden) listY = sheet.scroll; goBack = back; $('#detail').innerHTML = `<button class="nav" data-list>${CHEVRON}${label}</button>${html}`; $('#list').hidden = true; $('#detail').hidden = false; sheet.card.toggleAttribute('data-coloured', coloured); if (!coloured) paint(null);
}
function rest(extra = 16) { const end = $('#detail .acts').getBoundingClientRect().bottom - sheet.card.getBoundingClientRect().top; sheet.fit(end + innerHeight - $('.tabs').offsetTop + extra); sheet.to('half'); }
const nearlyFull = () => { sheet.fit(innerHeight - 70); sheet.to('half'); }; // long pages start nearly full height
const closeDetail = () => { stopDemo(); goBack = null; paint(null); sheet.card.removeAttribute('data-coloured'); $('#detail').hidden = true; $('#list').hidden = false; list(); sheet.fit(0); sheet.scroll = listY; };
const stepBack = () => { stopDemo(); goBack ? goBack() : closeDetail(); };

function open(s, back = null) {
  song = s; const ls = levelsOf(s); if (ls.length && !ls.some(([k]) => k === level)) level = ls[0][0]; const spotifyLink = s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">Open in Spotify</a>` : '';
  const hero = `<div class="hero">${art(s)}<h2>${esc(s.title)}</h2><p class="sub">${esc(s.by)}</p></div>`;
  if (!ls.length) {
    const q = encodeURIComponent(`${s.title} ${s.by} guitar chords`);
    page(`${hero}<p class="how">Find a page with the chords, copy it, then come back and paste.</p><div class="acts"><a class="soft" href="https://www.google.com/search?q=${q}" target="_blank" rel="noopener">Find chords</a><button class="main" data-paste>Paste</button></div><div id="typed"></div><p class="note" role="status"></p><div class="links">${spotifyLink}<button data-remove>Remove song</button></div>`, { back, coloured: true });
  } else {
    page(`${hero}<div class="seg" ${ls.length < 2 ? 'hidden' : ''} style="--n:${ls.length};--at:${ls.findIndex(([k]) => k === level)}">${ls.map(([k, t]) => `<button data-level="${k}" aria-pressed="${k === level}">${t}</button>`).join('')}</div><p class="how" id="capo"></p>
      <div class="acts"><button class="soft" data-hear>Hear it</button><button class="main" data-play>Play</button></div>${s.mine ? `<div class="links">${spotifyLink}<button data-rechord>Change chords</button><button data-remove>Remove song</button></div>` : ''}`, { back, coloured: true }); capoLine();
  }
  paintSong(s); rest();
}
const capo = () => song.capo?.[level] ?? 0;
function capoLine() { const c = $('#capo'); if (c) c.textContent = capo() ? `Put a capo on fret ${capo()}.` : Object.values(song.capo ?? {}).some(Boolean) ? 'No capo.' : ''; }
function keep(change) { const r = library.put({ id: song.id, ...change }); fresh.set(r.id, r); later(); return r; }
async function paste() {
  let text = ''; try { text = await navigator.clipboard.readText(); } catch { /* not allowed: type or paste by hand */ }
  if (!text.trim()) return typed(''); useChords(text);
}
function typed(text) { $('#typed').innerHTML = '<label for="sheet-text">Chords, in order</label><textarea id="sheet-text" rows="5" placeholder="Am  F  C  G" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><button class="main wide" data-use>Use these chords</button>'; $('#sheet-text').value = text; $('#sheet-text').focus(); }
function useChords(text) {
  const r = readSheet(text); if (r.chords.length < 2) { if (!$('#sheet-text')) typed(''); $('.note').textContent = 'No chords in there. Copy the part of the page with the chord names and try again.'; return; }
  open(library.playable(keep({ sheet: r.capo ? [`capo:${r.capo}`, ...r.chords] : r.chords })), goBack);
}

// ---- Spotify ------------------------------------------------------------
const found = new Map(), SOURCE = '<p class="source">Songs and covers from <a href="https://open.spotify.com" target="_blank" rel="noopener">Spotify</a></p>';
const tracks = (all) => { all.forEach((t) => found.set(t.id, t)); return all.map((t) => row(t, `data-track="${t.id}"`)).join('') || '<p class="sub">No songs here.</p>'; };
const WAIT = '<div class="row wait"><i class="art"></i><span><b></b><small></small></span></div>'.repeat(7);
const spotifyFailed = (e, el) => (el.innerHTML = `<p class="sub">${e.status === 403 ? 'Spotify has not given this account access yet.' : e.status === 404 ? 'That playlist is private or no longer there.' : 'Spotify did not answer. Try again in a moment.'}</p>`);
function showAdd(note = '') {
  if (!spotify.connected()) { page(`<h2 class="big">Your playlists, on your guitar.</h2><p class="sub">Connect Spotify and choose the songs you want to play.</p><div class="acts"><button class="main" data-connect>Connect Spotify</button></div><p class="note" role="status"></p>`); $('.note').textContent = note; return rest(48); }
  page(`<h2 class="big">Add songs</h2><form id="search"><input type="search" name="q" placeholder="Song, artist or Spotify link" aria-label="Song, artist or Spotify link" autocomplete="off" enterkeyhint="search"></form><div id="results">${WAIT}</div>${SOURCE}`); nearlyFull();
  const el = $('#results'); spotify.playlists((ps) => { if (el.dataset.used) return; el.innerHTML = [{ id: 'liked', title: 'Liked songs', tint: '#5b4a66' }, ...ps].map((p) => `<button class="row" data-playlist="${esc(p.id)}">${p.cover ? art(p) : '<i class="art blank"><svg viewBox="0 0 24 24"><path d="M12 20S4 15 4 9.2A4.2 4.2 0 0112 7a4.2 4.2 0 018 2.2C20 15 12 20 12 20z"/></svg></i>'}<span><b>${esc(p.title)}</b><small>${p.count != null ? `${p.count} songs` : 'Your saved songs'}</small></span></button>`).join(''); if (addY) { sheet.scroll = addY; addY = 0; } }).catch((e) => el.dataset.used || spotifyFailed(e, el));
}
let addY = 0; // where the playlists were scrolled to
function showPlaylist(id, title) { const y = $('#search') ? sheet.scroll : 0; page(`<h2 class="big">${esc(title)}</h2><div id="results">${WAIT}</div>${SOURCE}`, { back: () => { addY = y; showAdd(); }, label: 'Add songs' }); nearlyFull();
  const el = $('#results'); let n = 0; spotify.songsIn(id, (some, done) => { if (!n) el.innerHTML = ''; n += some.length; if (some.length || (done && !n)) el.insertAdjacentHTML('beforeend', tracks(some)); }).catch((e) => n || (e.status === 403 ? (el.innerHTML = '<p class="sub">Spotify only lets apps read playlists you made yourself. Search for the song instead.</p>') : spotifyFailed(e, el))); }
async function searchFor(q) {
  if (!q.trim()) return showAdd(); const l = spotify.link(q), el = $('#results'), mine = (el.dataset.used = String(Math.random())); el.innerHTML = WAIT;
  try { if (l?.kind === 'playlist') return showPlaylist(l.id, 'Playlist'); const all = l ? [await spotify.one(l.id)].filter(Boolean) : await spotify.search(q); if (el.dataset.used === mine) el.innerHTML = tracks(all); } catch (e) { if (el.dataset.used === mine) spotifyFailed(e, el); }
}
$('#sheet').addEventListener('submit', (e) => { e.preventDefault(); const i = $('#search input'); i.blur(); searchFor(i.value); });

// ---- Account ------------------------------------------------------------
function showAccount(note = '') {
  const who = account.me(), on = spotify.connected();
  page(`<h2 class="big"></h2><p class="sub"></p><div class="acts">${who ? '<button class="soft" data-signout>Sign out</button>' : '<button class="main" data-signin>Continue with Google</button>'}</div><p class="note" role="status"></p><div class="links">${on ? '<button data-disconnect>Disconnect Spotify</button>' : '<button data-add>Connect Spotify</button>'}<a href="/privacy.html">Privacy</a></div><button class="switch" role="switch" aria-checked="${trial.on()}" data-test><span><b>Test mode</b><small>Records your guitar while the app listens, and logs what it heard.</small></span><i></i></button><div id="tests"></div>`); tests();
  $('#detail .big').textContent = who ? who.name : 'Keep your place.'; $('#detail .sub').textContent = who ? who.email : 'Sign in to find your songs where you left them, on any device.'; $('.note').textContent = note; rest(64);
}
// Test recordings go to the account when there is one; otherwise they can be shared from the phone.
let sending = false, trouble = '';
function tests() {
  const el = $('#tests'); if (!el) return; const n = trial.waiting.length; if (!trial.on()) return (el.innerHTML = '');
  el.innerHTML = `<p class="sub"></p>${n && !sending ? `<button class="soft wide" data-send>${account.me() ? 'Send again' : 'Share recording'}</button>` : ''}`;
  $('#tests .sub').textContent = sending ? 'Sending your recording.' : trouble || (n ? `${n === 1 ? '1 recording' : `${n} recordings`} on this phone. Keep the app open until sent.` : account.me() ? 'Recordings are sent when you stop listening. They stay private.' : 'Sign in first, so recordings can be sent when you stop listening.');
}
async function sendTests() {
  if (sending || !trial.waiting.length) return tests(); if (!account.me()) return tests(); sending = true; trouble = ''; tests();
  try { while (trial.waiting.length) { const w = trial.waiting[0]; await account.store(trial.files(w)); trial.sent(w); trouble = 'Sent. Thank you.'; } } catch (e) { trouble = 'Could not send. Keep the app open and try again.'; } sending = false; tests(); if (mode !== 'songs') flash(trouble);
}
const flash = (t) => { const s = $('#mic span'); s.textContent = t.startsWith('Sent') ? 'Recording sent' : 'Recording not sent'; setTimeout(() => (s.textContent = micText()), 2600); };
async function shareTests() { const fs = trial.waiting.flatMap(trial.files); try { await navigator.share({ files: fs }); [...trial.waiting].forEach(trial.sent); } catch (e) { if (e.name !== 'AbortError') fs.forEach((f) => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); }); } tests(); }
trial.onChange(() => (tests(), sendTests()));
// What changed since the last successful save to the account: places in songs, and the songs themselves.
const unsaved = new Map(), fresh = new Map(); let saving = Promise.resolve();
const send = async (table, map) => { const rows = [...map]; if (!rows.length) return; await account.push(table, rows.map(([, r]) => r)); rows.forEach(([k, r]) => map.get(k) === r && map.delete(k)); };
function sync() { if (!account.me()) return Promise.resolve(); return (saving = saving.catch(() => {}).then(async () => { await send('songs', fresh); await send('progress', unsaved); })); }
const later = () => sync().catch(() => {}); // offline is fine, it stays on the device and is sent next time
async function join() { // bring this device and the account together
  const [places, theirs] = await Promise.all([account.pull('progress'), account.pull('songs')]); const a = progress.merge(progress.all(), places), b = library.mergeSongs(library.all(), theirs); progress.save(a); library.save(b);
  Object.values(a).forEach((r) => unsaved.set(progress.keyOf(r), r)); Object.values(b).forEach((r) => fresh.set(r.id, r)); await sync();
}
async function leave() {
  try { await join(); await account.signOut(); progress.save({}); library.save({}); spotify.disconnect(); unsaved.clear(); fresh.clear(); closeDetail(); } catch { showAccount('Could not save your songs, so you are still signed in. Try again when you are online.'); }
}
$('#sheet').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; wake(); const d = b.dataset;
  if (d.song) open(find(d.song));
  if ('list' in d) stepBack();
  if (b.id === 'me') showAccount();
  if ('add' in d) showAdd();
  if ('connect' in d) { b.disabled = true; spotify.connect().catch(() => showAdd('Spotify could not be opened. Try again.')); }
  if ('disconnect' in d) { spotify.disconnect(); showAccount(); }
  if (d.playlist) showPlaylist(d.playlist, b.querySelector('b').textContent);
  if (d.track) { const t = found.get(d.track); song = { id: t.id }; open(library.playable(keep({ ...t, removed: false }))); }
  if ('test' in d) { trial.turn(!trial.on()); b.setAttribute('aria-checked', trial.on()); trouble = ''; tests(); }
  if ('send' in d) account.me() ? sendTests() : shareTests();
  if ('paste' in d) paste();
  if ('use' in d) useChords($('#sheet-text').value);
  if ('rechord' in d) open({ ...song, notes: null, chords: null, full: null });
  if ('remove' in d) { keep({ removed: true }); closeDetail(); }
  if ('signin' in d) { b.disabled = true; account.signIn().catch(() => showAccount('Google could not be opened. Try again.')); }
  if ('signout' in d) { b.disabled = true; leave(); }
  if (d.level) { level = d.level; const i = levelsOf(song).findIndex(([k]) => k === level); b.parentNode.style.setProperty('--at', i); b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); stopDemo(); capoLine(); }
  if ('hear' in d) demo ? stopDemo() : hear();
  if ('play' in d) { at = 0; go('play'); }
  if ('resume' in d) { const l = progress.latest(); song = find(l.song); level = l.level; at = l.at; paintSong(song); go('play'); }
});

// ---- Playing -----------------------------------------------------------
const steps = () => song[level];
const shape = (st) => (st.chord ? shapeOf(st.chord).frets.map((f, i) => ({ string: 6 - i, fret: f, finger: shapeOf(st.chord).fingers[i] })).filter((n) => n.fret !== null) : [{ ...st, finger: st.fret }]);
const nameOf = (st) => st.chord ?? NAMES[(OPEN[st.string] + st.fret) % 12];
// Shapes high up the neck: the camera follows the hand.
// Three frets fit above the panel, so anything beyond the third moves the view, and a wide stretch zooms out.
const span = (st) => { const held = shape(st).map((n) => n.fret).filter(Boolean), hi = Math.max(0, ...held); return { lo: Math.min(...held), hi, far: hi > 3 }; };
const baseOf = (st) => (span(st).far ? span(st).lo : 0);
const aim = (st) => { const p = places[mode](), { lo, hi, far } = span(st); if (!far) return p; const top = st.chord ? lo - 1 : hi - 3, wide = Math.max(1, (hi - top) / 3); return { ...p, v: p.v * wide + fretAt(top) - 0.3, w: p.w * (wide > 1 ? 1.22 : 1) }; };
function press(st) { // put the fingers on the neck
  neck.to = mode === 'play' ? aim(st) : places[mode]();
  const ns = shape(st); neck.strings.forEach((s) => (s.start = 0)); ns.forEach((n) => (neck.strings[n.string - 1].start = n.fret ? fretAt(n.fret) : 0));
  neck.marks = ns.map((n) => ({ x: stringX(n.string), v: spot(n.fret), r: n.fret ? (st.chord ? 0.49 : 0.62) : st.chord ? 0.22 : 0.46, color: n.fret ? PRESS : BONE, press: 0, text: n.fret ? n.finger : '', main: true }));
  return ns;
}
function show() {
  const all = steps(), st = all[at], nx = all[at + 1], ns = press(st), same = nx && nameOf(nx) === nameOf(st) && nx.string === st.string; strummed.clear();
  if (nx && !same && !st.chord) neck.marks.push({ x: stringX(nx.string), v: spot(nx.fret), r: nx.fret ? 0.34 : 0.26, color: DIM, press: 0, alpha: 0.95 });
  labels(neck.marks.filter((m) => m.text)); $('#letter').textContent = nameOf(st); nameOf(st).length > 1 ? $('#letter').setAttribute('data-long', Math.min(2, nameOf(st).length - 1)) : $('#letter').removeAttribute('data-long'); $('.say').dataset.tone = '';
  $('#what').textContent = st.chord ? 'Strum down' : st.fret ? `Fret ${st.fret}` : 'Open'; $('#which').textContent = st.chord ? (baseOf(st) ? `From fret ${baseOf(st)}` : `${ns.length} strings`) : `${ORD[st.string - 1]} string`;
  $('#then').textContent = !nx ? 'Last one' : same ? 'Again' : `Then ${nameOf(nx)}`; $('#progress i').style.transform = `scaleX(${at / all.length})`;
}
function right() {
  if (busy) return; busy = true; neck.marks.forEach((m) => { if (m.main) { m.press = 1; m.color = m.text ? HIT : BONE; } }); $('#letter').classList.add('hit');
  setTimeout(() => {
    busy = false; $('#letter').classList.remove('hit'); if (mode !== 'play') return; at++; const end = at === steps().length, row = progress.mark(song.id, level, end ? 0 : at, end); unsaved.set(progress.keyOf(row), row); if (end) later();
    if (at < steps().length) return show();
    at = 0; $('#progress i').style.transform = 'scaleX(1)'; $('#what').textContent = 'That was it'; $('#which').textContent = song.title; $('#then').textContent = ''; neck.marks = []; labels([]);
    setTimeout(() => mode === 'play' && !busy && show(), 2200);
  }, 140);
}
function wrong() { if (busy || !neck.marks[0]) return; const m = neck.marks[0], c = m.color; if (c === RED) return; m.color = RED; setTimeout(() => m.color === RED && (m.color = c), 420); }

// "Hear it" plays the song on the neck in time, behind the sheet.
function hear() {
  const run = ++demoId; demo = run; $('[data-hear]').textContent = 'Stop'; let i = 0;
  (function next() {
    if (demo !== run) return; const st = steps()[i++]; if (!st) return stopDemo();
    const ns = press(st); ns.forEach((n, k) => setTimeout(() => { if (demo !== run) return; neck.strings[n.string - 1].pluck(9 + fretAt(n.fret) * 0.6, 0.34); sound(n.string, OPEN[n.string] + n.fret + capo(), 0.7); }, st.chord ? k * 28 : 0));
    setTimeout(next, (st.beats * 60000) / song.bpm);
  })();
}
let demoId = 0;
function stopDemo() { if (!demo) return; demo = 0; neck.to = places[mode](); neck.marks = []; neck.strings.forEach((s) => (s.start = 0)); const b = $('[data-hear]'); if (b) b.textContent = 'Hear it'; }

// ---- Tuning and listening ----------------------------------------------
function pick(n, tone = '') {
  tuned = n; $('#letter').removeAttribute('data-long'); neck.strings.forEach((s) => (s.bowTo = 0)); [...$('#pegs').children].forEach((p, i) => (6 - i === n ? (p.dataset.on = tone) : delete p.dataset.on));
  $('#letter').textContent = NAMES[OPEN[n] % 12]; $('.say').dataset.tone = tone; $('#what').textContent = mic ? 'Play a string' : 'Touch to hear it'; $('#which').textContent = `${ORD[n - 1]} string`;
}
// The app listens by itself on the tuner and while playing. The button is there to switch it off.
const ok = new Set(), SAY = { good: () => 'In tune', near: (c) => (c < 0 ? 'A bit tighter' : 'A bit looser'), off: (c) => (c < 0 ? 'Tighten' : 'Loosen') };
let quietSince = 0;
function job() {
  if (mode === 'tune') return { kind: 'tune' }; if (mode !== 'play') return null; const st = steps()[at]; if (busy || !st) return { kind: 'wait' };
  return st.chord ? { kind: 'chord', want: st.chord, capo: capo(), shapes: Object.fromEntries(steps().map((s) => [s.chord, shapeOf(s.chord).frets])) } : { kind: 'note', want: OPEN[st.string] + st.fret + capo() };
}
function heard(r) {
  $('#mic').style.setProperty('--level', Math.min(1, r.level * 14)); const hum = Math.min(0.16, r.level * 2.4);
  if (mode === 'tune') return tuning(r.tune, hum); if (mode !== 'play' || busy) return; const st = steps()[at];
  if (r.pitch) neck.strings[st.string - 1].hum = hum;
  if (r.verdict === 'right') { shape(st).forEach((n) => neck.strings[n.string - 1].pluck(9, 0.35)); right(); } else if (r.verdict === 'wrong') wrong();
}
function tuning(t, hum) {
  const now = performance.now(), meter = $('#meter'); if (!t) { if (now - quietSince > 1200) meter.removeAttribute('data-live'); return; } quietSince = now; // the last answer stays readable
  if (t.string !== tuned) pick(t.string); const s = neck.strings[t.string - 1], peg = $('#pegs').children[6 - t.string]; s.hum = hum; s.bowTo = t.tone === 'good' ? 0 : Math.max(-0.9, Math.min(0.9, -t.cents / 45));
  meter.setAttribute('data-live', ''); meter.firstElementChild.style.transform = `translateX(${(Math.max(-50, Math.min(50, t.cents)) / 100) * (meter.clientWidth - 16)}px)`;
  $('.say').dataset.tone = peg.dataset.on = t.tone; const say = SAY[t.tone](t.cents); if ($('#what').textContent !== say) $('#what').textContent = say;
  if (t.settled) { ok.add(t.string); peg.dataset.ok = ''; } else if (t.tone === 'off') { ok.delete(t.string); delete peg.dataset.ok; }
}
let mic = null, muted = false, turn = 0;
const micText = () => (mic ? (trial.on() ? 'Recording test' : 'Listening') : 'Not listening');
function micShow(text = micText()) { $('#mic span').textContent = text; $('#mic').setAttribute('aria-pressed', String(!!mic)); $('#mic').toggleAttribute('data-rec', !!mic && trial.on()); if (mode === 'tune' && !$('.say').dataset.tone) pick(tuned); }
function micStop() { turn++; mic?.stop(); mic = null; micShow(); }
async function micStart() {
  if (mic || muted || mode === 'songs' || document.hidden) return; const mine = ++turn;
  try { const m = await listen(job, heard, () => { mic = null; micShow(); }); if (mine !== turn) return m.stop(); mic = m; micShow(); } catch { if (mine === turn) micShow('Allow the microphone'); }
}
micShow(); $('#mic').addEventListener('click', () => { muted = !!mic; mic ? micStop() : micStart(); });
document.addEventListener('visibilitychange', () => (document.hidden ? micStop() : micStart()));

// ---- Touching the strings ----------------------------------------------
const touches = new Map(), canvas = $('canvas'), near = (w) => { const n = Math.round(3.5 - w.x); return n >= 1 && n <= 6 ? n : 0; };
function ring(n, force) {
  const now = mode === 'play' ? shape(steps()[at]).find((x) => x.string === n) : null; sound(n, OPEN[n] + (now?.fret ?? 0) + (mode === 'play' ? capo() : 0), force); navigator.vibrate?.(8);
  if (mode === 'tune') { pick(n); mic?.choose(n); } if (mode !== 'play' || busy) return;
  if (level === 'notes') return now ? right() : wrong();
  if (now) { strummed.add(n); if (strummed.size >= shape(steps()[at]).length - 1) right(); }
}
const sheet = new Sheet($('#sheet'));
for (const el of [canvas, sheet.gap]) {
el.addEventListener('pointerdown', (e) => {
  wake(); stopDemo(); el.setPointerCapture(e.pointerId); const w = neck.toWorld(e.clientX, e.clientY), n = near(w), on = w.v > (mode === 'tune' ? -9 : 0.2);
  touches.set(e.pointerId, { x: w.x, v: w.v, n: on ? n : 0 }); if (on && n) neck.strings[n - 1].hold(Math.max(0.4, w.v), w.x - stringX(n));
});
el.addEventListener('pointermove', (e) => {
  neck.lightTo = { x: e.clientX / neck.W - 0.5, y: e.clientY / neck.H - 0.5 }; const t = touches.get(e.pointerId); if (!t) return; const w = neck.toWorld(e.clientX, e.clientY);
  if (t.n) { const d = w.x - stringX(t.n), s = neck.strings[t.n - 1]; if (Math.abs(d) < 0.8) s.hold(Math.max(0.4, w.v), d); else { s.release(); ring(t.n, Math.abs(d)); t.n = 0; } }
  else { const lo = Math.min(t.x, w.x), hi = Math.max(t.x, w.x), dir = Math.sign(w.x - t.x); [1, 2, 3, 4, 5, 6].filter((n) => stringX(n) > lo && stringX(n) <= hi).sort((a, b) => dir * (stringX(a) - stringX(b))).forEach((n, i) => setTimeout(() => { neck.strings[n - 1].pluck(Math.max(0.6, w.v), dir * 0.42); ring(n, 0.7); }, i * 14)); }
  t.x = w.x; t.v = w.v;
});
for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, (e) => {
  const t = touches.get(e.pointerId); touches.delete(e.pointerId); if (!t?.n) return; const s = neck.strings[t.n - 1], d = s.release();
  if (Math.abs(d) < 0.08) s.pluck(Math.max(0.6, t.v), 0.32); ring(t.n, Math.max(0.35, Math.min(1, Math.abs(d))));
});
}
addEventListener('deviceorientation', (e) => { if (e.gamma != null) neck.lightTo = { x: Math.max(-1, Math.min(1, e.gamma / 35)), y: Math.max(-1, Math.min(1, ((e.beta ?? 45) - 45) / 35)) }; });

// ---- Chrome ------------------------------------------------------------
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { wake(); if (b.dataset.tab === mode) return mode === 'songs' && ($('#detail').hidden ? sheet.to('full') : closeDetail()); go(b.dataset.tab); if (b.dataset.tab === 'songs') closeDetail(); else paint(null); }));
$('#back').addEventListener('click', () => { later(); go('songs'); open(song, goBack); });
$('#pegs').innerHTML = [6, 5, 4, 3, 2, 1].map((n) => `<span>${NAMES[OPEN[n] % 12]}</span>`).join('');

let marked = [];
function labels(ms) { marked = ms; $('#fingers').innerHTML = ms.map((m) => `<span>${m.text}</span>`).join(''); }
function place() { // letters live in the DOM so they stay sharp, glued to the neck
  const k = neck.ppu / 55; [...$('#fingers').children].forEach((el, i) => { const m = marked[i], p = neck.toScreen(m.x, m.v); el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(${k * ((m.rNow ?? 0) / 0.62) * (1 - 0.08 * (m.pNow ?? 0))})`; });
  if (mode === 'tune') [...$('#pegs').children].forEach((el, i) => { const p = neck.toScreen(stringX(6 - i), -1.05); el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; });
}
let last = performance.now();
function frame(t) { const real = Math.min(0.12, (t - last) / 1000), dt = Math.min(0.033, real); last = t; neck.step(dt / 2); neck.step(dt / 2); if (neck.moving()) { neck.draw(); place(); } requestAnimationFrame(frame); }
addEventListener('resize', () => { neck.to = places[mode](); if (mode === 'play') press(steps()[at]); neck.jump(); sheet.resize(); });
paint(null); list(); go('songs', true); requestAnimationFrame(frame);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
document.addEventListener('visibilitychange', () => document.hidden && later()); addEventListener('online', later);
const refresh = () => $('#list').hidden || list();
account.start().then(async (who) => { if (!who) return; refresh(); await join().catch(() => {}); refresh(); }).catch(() => showAccount('Signing in did not work. Try again.'));
spotify.finish().then((ok) => ok && showAdd()).catch(() => showAdd('Connecting to Spotify did not work. Try again.'));
window.__app = { neck, sheet };
