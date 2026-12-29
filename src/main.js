import { Neck, fretAt, spot, stringX } from './neck.js';
import { OPEN, NAMES, sound, wake, listen } from './audio.js';
import { SONGS, levelsOf } from './songs.js';
import { nameFrom, readSheet, shapeOf } from './shapes.js';
import { rgb, tintOf } from './colour.js';
import * as library from './library.js';
import * as spotify from './spotify.js';
import { findSong } from './find.js';
import * as parts from './parts.js';
import * as trial from './trial.js';
import '@fontsource-variable/archivo/wdth.css';
import { Sheet } from './sheet.js';
import { Lanes } from './lanes.js';
import * as track from './track.js';
import * as progress from './progress.js';
import * as account from './account.js';

const $ = (s) => document.querySelector(s), neck = new Neck($('canvas')), body = document.body;
const PRESS = [0.95, 0.94, 0.91], HIT = [0.45, 0.83, 0.55], RED = [0.86, 0.24, 0.2], BONE = [0.88, 0.87, 0.83], DIM = [0.4, 0.42, 0.41];
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'], tall = () => neck.H / neck.W > 1.2;
let mode = 'songs', song = SONGS[0], level = 'notes', at = 0, tuned = 6, busy = false, strummed = new Set();

// One instrument. Each place in the app is somewhere the camera stands.
const places = {
  songs: () => ({ x: 0, v: tall() ? 5.2 : 4.2, w: 9 }),
  tune: () => ({ x: 0, v: tall() ? 2.7 : 2.2, w: 7.1 }),
  play: () => aim(steps()[Math.min(at, steps().length - 1)]),
};
function go(next, jump) {
  trial.log('screen', { mode: next, song: song.id, level }); if (next !== 'play') stopRun(); mode = next; body.dataset.mode = next; neck.to = places[next](); if (jump) neck.jump();
  neck.strings.forEach((s) => { s.start = 0; s.bowTo = 0; }); neck.marks = []; labels([]);
  document.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === next ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  sheet.to(next === 'songs' ? 'half' : 'gone');
  body.toggleAttribute('data-along', !!run?.auto); if (next === 'play') { show(); navigator.wakeLock?.request('screen').catch(() => {}); }
  if (next === 'tune') pick(tuned); next === 'songs' || run?.auto ? micStop() : micStart();
}

// ---- Songs -------------------------------------------------------------
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const songs = () => [...library.list(), ...SONGS], find = (id) => songs().find((s) => s.id === id);
// A song without a cover is drawn as its own first notes, as tab on six strings.
function art(s) {
  if (s.cover) return `<img class="art" src="${esc(s.cover)}" alt="" loading="lazy" decoding="async">`;
  const pts = s.riff ? s.riff.slice(s.main[0], s.main[0] + 7).flatMap((st, i) => shape(st).map((n) => [12 + i * 12.6, n.string])) : s.notes ? s.notes.slice(0, 7).map((n, i) => [12 + i * 12.6, n.string]) : (s.chords ?? []).slice(0, 4).flatMap((c, i) => shapeOf(c.chord).frets.map((f, k) => [f ? 16 + i * 22 : null, 6 - k]).filter((p) => p[0]));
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
  $('#find').innerHTML = parts.count() ? `<button class="find" data-browse><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>Search ${parts.count().toLocaleString('en')} guitar parts</button>` : '';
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
const closeDetail = () => { goBack = null; paint(null); sheet.card.removeAttribute('data-coloured'); $('#detail').hidden = true; $('#list').hidden = false; list(); sheet.fit(0); sheet.scroll = listY; };
const stepBack = () => { goBack ? goBack() : closeDetail(); };

let chosen = false; // has the player picked a level?
function open(s, back = null) {
  song = s; const ls = levelsOf(s); if (s.mine && !chosen) level = s.riff ? 'riff' : 'chords'; // the real part, or the level with the recording
  if (ls.length && !ls.some(([k]) => k === level)) level = ls[0][0]; const spotifyLink = s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">Open in Spotify</a>` : '';
  const hero = `<div class="hero">${art(s)}<h2>${esc(s.title)}</h2><p class="sub">${esc(s.by)}</p></div>`;
  if (!ls.length) {
    page(`${hero}<p class="how working" role="status">Finding out how it goes</p><div class="acts"><button class="main" disabled>Play</button></div><div id="typed"></div><p class="note" role="status"></p><div class="links">${spotifyLink}<button data-remove>Remove song</button></div>`, { back, coloured: true }); work(s, back);
  } else {
    page(`${hero}<div class="seg" ${ls.length < 2 ? 'hidden' : ''} style="--n:${ls.length};--at:${ls.findIndex(([k]) => k === level)}">${ls.map(([k, t]) => `<button data-level="${k}" aria-pressed="${k === level}">${t}</button>`).join('')}</div><p class="how" id="capo"></p>
      <div class="acts"><button class="soft" data-hear>Listen</button><button class="main" data-play>Play</button></div><div id="chart"></div>${s.mine && s.wantsCapo ? `<button class="switch" role="switch" aria-checked="${library.hasCapo()}" data-capo><span><b>I have a capo</b><small>Turn off to play without one.</small></span><i></i></button>` : ''}${s.mine ? `<div id="typed"></div><p class="note" role="status"></p><p class="source">${s.riff ? 'The riff was written down by fans, so a note may be off. ' : s.offKey ? 'There is a guitar part for this song, but in another key than the recording, so it is left out. ' : ''}${s.chords ? (s.heard ? 'Worked out by listening to 30 seconds of the song, so a chord may be off.' : 'Chords from <a href="https://arxiv.org/abs/2410.22046" target="_blank" rel="noopener">Chordonomicon</a>.') : ''}${s.preview?.page ? ` <a href="${esc(s.preview.page)}" target="_blank" rel="noopener">Preview from ${s.preview.audio.startsWith('deezer:') ? 'Deezer' : 'Apple Music'}</a>` : ''}</p><div class="links">${spotifyLink}<button data-rechord>${s.chords ? 'Correct' : 'Type'} the chords</button><button data-remove>Remove song</button></div>` : ''}`, { back, coloured: true }); capoLine(); chart();
  }
  paintSong(s); rest(); if (s.mine && ls.length) enrich(s.id);
}
/** The first notes of a passage as tab: six lines, the lowest string at the bottom. */
function tabPicture(all) {
  const some = all.slice(0, 14), out = []; let x = 10; for (const st of some) { for (const n of shape(st)) out.push(`<text x="${x}" y="${n.string * 12 - 2}">${n.fret}</text>`); x += Math.min(46, Math.max(19, st.beats * 24)); if (x > 330) break; }
  return `<svg class="tab" viewBox="0 0 340 78" aria-hidden="true">${[1, 2, 3, 4, 5, 6].map((n) => `<path d="M0 ${n * 12 - 6}H340"/>`).join('')}${out.join('')}</svg>`;
}
/** The parts of the song with their chords; touching one starts there. */
function chart() { const el = $('#chart'); if (el && level === 'riff') return void (el.innerHTML = song.sections.map((p) => `<button class="part" data-from="${p.from}" data-to="${p.to}"><small>${p.name}${p.times > 1 ? ` <i>${p.times} times</i>` : ''}</small>${tabPicture(song.riff.slice(p.from, p.to))}</button>`).join('')); if (el) el.innerHTML = song.mine ? library.outline(song[level]).map((p) => `<button class="part" data-from="${p.from}"><small>${esc(p.part || 'The chords')}${p.times > 1 ? ` <i>${p.times} times</i>` : ''}</small><b>${p.chords.map(esc).join('<s></s>')}</b></button>`).join('') : ''; }
/** Finds the song's chords while the page is open, then shows it ready to play. */
const busyWith = new Map();
async function work(s, back) {
  // A stored guitar part can be played at once; the chords and the check against the recording follow while the page is open (see enrich).
  const first = await partFor(s); if (first?.tab) { const now = library.all()[s.id]; if (!now || now.removed) return; const r = library.tuck(s.id, { part: first }); if (song === s && !$('#detail').hidden && $('.working')) { chosen = false; open(library.playable(r), back); } return; }
  const here = () => song === s && !$('#detail').hidden && $('.working'), say = (t) => here() && ($('.working').textContent = t); if (!busyWith.has(s.id)) busyWith.set(s.id, findSong({ id: s.id, title: s.title, artist: s.by }, { say, others: () => (spotify.connected() ? spotify.versions(s.title, s.by) : []) }).finally(() => busyWith.delete(s.id)));
  try {
    const p = first, f = await busyWith.get(s.id).catch((e) => ({ failed: e })), row = library.all()[s.id]; if (!row || row.removed) return; if (f?.failed && !p?.tab) throw f.failed;
    if ((f && !f.failed) || p?.tab) { const r = library.put({ id: s.id, ...(f?.failed ? {} : f ?? { times: null }), ...(row.cover && { cover: row.cover }), ...judged(p, f?.times) }); fresh.set(r.id, r); later(); if (here()) { chosen = false; open(library.playable(r), back); } return; }
    if (here()) stuck('This one is not in the chart collection and has no preview to listen to.');
  } catch (e) { console.error(e); if (here()) stuck(e.message === 'busy' ? 'The chord collection is not answering right now. Try again in a few minutes.' : 'The song could not be looked up. Check your connection.', true); }
}
/** The stored guitar part for a song, null when there is none, undefined when that is not known. */
async function partFor(s) { if (!parts.count()) return undefined; const hit = s.id.startsWith('lib:') ? { id: s.id.slice(4) } : parts.match({ title: s.title, artist: s.by }); if (!hit) return null; try { return await parts.fetchPart(hit.id); } catch { return undefined; } }
/** A part in another key than the recording is not offered: something is wrong with it. */
const judged = (p, times) => (p === undefined ? {} : { part: p && parts.inKey(p.colour, times) === false ? { off: true } : p });
/** Songs saved before, or on another device, get what they are missing while their page is open. */
const enriching = new Set();
async function enrich(id) {
  const row = library.all()[id], late = row?.late && row.sheet[0] === '~', hears = row?.times === undefined || late, looks = row?.part === undefined && parts.count(); if (!row || !(hears || looks) || enriching.has(id)) return; enriching.add(id);
  try {
    const s = { id, title: row.title, by: row.artist }, [f, p] = await Promise.all([hears ? findSong({ id, title: s.title, artist: s.by }, { others: () => (spotify.connected() ? spotify.versions(s.title, s.by) : []) }).catch(() => undefined) : null, looks ? partFor(s) : undefined]);
    const now = library.all()[id], got = { ...(hears && f !== undefined && { times: f?.times ?? null, preview: f?.preview ?? null, ...(!now?.cover && f?.cover && { cover: f.cover }), ...(f && { late: f.late }), ...((!now?.sheet.length || (late && !f?.late && now.sheet[0] === '~')) && f && { sheet: f.sheet }) }), ...judged(looks ? p : hears && f !== undefined && row.part?.tab ? row.part : undefined, hears ? f?.times : row.times) }; if (!now || now.removed || !Object.keys(got).length) return;
    const r = got.sheet ? library.put({ id, ...got }) : library.tuck(id, got); if (got.sheet) { fresh.set(id, r); later(); } if (song.id === id && mode === 'songs' && !$('#detail').hidden && !$('#sheet-text') && !$('.working')) { const y = sheet.scroll; open(library.playable(r), goBack); sheet.scroll = y; }
  } finally { enriching.delete(id); }
}
function stuck(why, again) { const w = $('.working'); w.classList.remove('working'); w.textContent = why; $('#detail .acts').innerHTML = again ? '<button class="main" data-again>Try again</button>' : '<button class="soft" data-type>Type the chords</button><button class="main" data-list>Choose another</button>'; rest(28); }
const capo = () => song.capo?.[level] ?? 0;
const NOCAPO = () => (level !== 'full' && song.lower ? `Without a capo this sounds ${song.lower} ${song.lower > 1 ? 'frets' : 'fret'} lower. The recording is lowered to match.` : 'Shown without a capo.');
const TUNED = ['', 'a half step', 'a whole step', 'a step and a half', 'two steps'];
function capoLine() { const c = $('#capo'); if (c) c.textContent = level === 'riff' ? (song.down ? `The original guitar is tuned ${TUNED[song.down]} lower. The frets are the same.` : 'No capo, standard tuning.') : song.capoFree ? NOCAPO() : capo() ? `Put a capo on fret ${capo()}.` : Object.values(song.capo ?? {}).some(Boolean) ? 'No capo.' : ''; }
function keep(change) { const r = library.put({ id: song.id, ...change }); fresh.set(r.id, r); later(); return r; }
function typed(text, on = 0) { $('#typed').innerHTML = '<label for="sheet-text">Chords, in order</label><textarea id="sheet-text" rows="5" placeholder="Am  F  C  G" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea><button class="main wide" data-use>Use these chords</button>'; $('#sheet-text').value = (on ? `Capo ${on}\n` : '') + text; $('#sheet-text').focus(); }
function useChords(text) {
  const r = readSheet(text); if (r.chords.length < 2) { if (!$('#sheet-text')) typed(''); $('.note').textContent = 'No chords in there. Write them like this: Am F C G'; return; }
  open(library.playable(keep({ sheet: r.capo ? [`capo:${r.capo}`, ...r.chords] : r.chords })), goBack);
}

// ---- Spotify ------------------------------------------------------------
const found = new Map(), SOURCE = '<p class="source">Songs and covers from <a href="https://open.spotify.com" target="_blank" rel="noopener">Spotify</a></p>';
const tracks = (all) => { all.forEach((t) => found.set(t.id, t)); return all.map((t) => row(parts.count() && parts.match(t) ? { ...t, artist: `${t.artist} · guitar part` } : t, `data-track="${t.id}"`)).join('') || '<p class="sub">No songs here.</p>'; };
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

// ---- Guitar parts: by genre, artist and difficulty -----------------------
let hardness = 0; const TILES = ['#a8453a', '#3d5a78', '#2b7870', '#8a6a2a', '#5b4a66', '#4d6b3f', '#8c3f5c', '#4a5568'];
const songRow = (r, by = true) => `<button class="row plain" data-lib="${r.id}"><span><b>${esc(r.title)}</b><small>${by ? `${esc(r.artist)}, ${parts.LEVEL[r.level].toLowerCase()}` : parts.LEVEL[r.level]}</small></span></button>`, artistRow = (a) => `<button class="row plain" data-artist="${esc(a.name)}"><span><b>${esc(a.name)}</b><small>${a.n} ${a.n > 1 ? 'songs' : 'song'}</small></span></button>`;
const howHard = () => `<div class="seg" style="--n:4;--at:${hardness}">${['All', ...parts.LEVEL.slice(1)].map((t, i) => `<button data-hard="${i}" aria-pressed="${i === hardness}">${t}</button>`).join('')}</div>`;
let typedPart = '', browseY = 0, redraw = null;
function showBrowse() {
  hardness = 0; page(`<h2 class="big">Guitar parts</h2><div id="search"><input type="search" id="part-q" placeholder="Artist or song" aria-label="Artist or song" autocomplete="off" autocorrect="off" enterkeyhint="search"></div><div id="results"></div>`); nearlyFull(); $('#part-q').value = typedPart; browse(); sheet.scroll = browseY; browseY = 0;
}
function browse() {
  const el = $('#results'); if (!typedPart.trim()) return void (el.innerHTML = `<div class="tiles">${parts.genres().map((g, i) => `<button data-genre="${esc(g.name)}" style="background:${TILES[i % TILES.length]}"><b>${esc(g.name)}</b><small>${g.n} ${g.n > 1 ? 'songs' : 'song'}</small></button>`).join('')}</div>`);
  const { artists, songs } = parts.search(typedPart); el.innerHTML = artists.map(artistRow).join('') + (artists.length && songs.length ? '<div class="head"><h2>Songs</h2></div>' : '') + songs.map((r) => songRow(r)).join('') || '<p class="sub">Nothing with that name. Try fewer words.</p>';
}
const away = () => { if ($('#part-q')) browseY = sheet.scroll; }; // coming back lands where you were
function showGenre(name) {
  away(); redraw = () => { page(`<h2 class="big">${esc(name)}</h2>${howHard()}<div id="results">${parts.artists(name, hardness).map(artistRow).join('') || '<p class="sub">None at this level.</p>'}</div>`, { back: showBrowse, label: 'Guitar parts' }); nearlyFull(); }; redraw();
}
function showArtist(name) {
  away(); const from = $('#part-q') ? showBrowse : redraw ?? showBrowse, label = $('#part-q') ? 'Guitar parts' : 'Back', y = sheet.scroll, back = () => { from(); if (from !== showBrowse) { redraw = from; sheet.scroll = y; } };
  redraw = () => { page(`<h2 class="big">${esc(name)}</h2>${howHard()}<div id="results">${parts.songsBy(name, hardness).map((r) => songRow(r, false)).join('') || '<p class="sub">None at this level.</p>'}</div>`, { back, label }); nearlyFull(); }; redraw();
}
function pickPart(id) { const r = parts.byId(id), again = $('#part-q') ? showBrowse : redraw, y = sheet.scroll; away(); const row = keep({ id: 'lib:' + id, title: r.title, artist: r.artist, removed: false }); chosen = false; open(library.playable(row), () => { again(); if (again !== showBrowse) sheet.scroll = y; }); }
$('#sheet').addEventListener('input', (e) => { if (e.target.id === 'part-q') { typedPart = e.target.value; browse(); } });
$('#sheet').addEventListener('keydown', (e) => { if (e.target.id === 'part-q' && e.key === 'Enter') e.target.blur(); });
const readyParts = () => parts.load().then((n) => { if (n) refresh(); }).catch(() => {}); // without a connection the rest still works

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
  try { await join(); await account.signOut(); progress.save({}); library.save({}); spotify.disconnect(); await parts.forget(); unsaved.clear(); fresh.clear(); closeDetail(); } catch { showAccount('Could not save your songs, so you are still signed in. Try again when you are online.'); }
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
  if ('type' in d) typed('');
  if ('again' in d) open(song, goBack);
  if (d.from) play({ from: +d.from, ...(d.to && { to: +d.to }), whole: true });
  if ('browse' in d) { typedPart = ''; browseY = 0; showBrowse(); }
  if (d.genre) showGenre(d.genre);
  if (d.artist) showArtist(d.artist);
  if (d.lib) pickPart(d.lib);
  if (d.hard) { hardness = +d.hard; redraw(); }
  if ('use' in d) useChords($('#sheet-text').value);
  if ('rechord' in d) typed((song.full ?? song.chords ?? []).map((x) => x.chord).join(' '), song.capo?.full);
  if ('remove' in d) { keep({ removed: true }); closeDetail(); }
  if ('signin' in d) { b.disabled = true; account.signIn().catch(() => showAccount('Google could not be opened. Try again.')); }
  if ('signout' in d) { b.disabled = true; leave(); }
  if (d.level) { chosen = true; level = d.level; const i = levelsOf(song).findIndex(([k]) => k === level); b.parentNode.style.setProperty('--at', i); b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); capoLine(); chart(); }
  if ('hear' in d) play({ auto: true });
  if ('capo' in d) { library.haveCapo(!library.hasCapo()); if (song.mine) { const y = sheet.scroll; open(library.playable(library.all()[song.id]), goBack); sheet.scroll = y; } }
  if ('play' in d) play();
  if ('resume' in d) { const l = progress.latest(); song = find(l.song); level = l.level; paintSong(song); play({ from: Math.min(l.at, song[level].length - 1), whole: true }); }
});

// ---- Playing -----------------------------------------------------------
// Notes fall to a line and wait there. Playing the right one lets the song go on: with a recording, it plays up to the next chord.
let run = null; // { steps, track, auto }
const steps = () => run?.steps ?? song[level], bpm = () => (level === 'riff' ? song.riffBpm : song.bpm);
const gripOf = (st) => st.grip ?? shapeOf(st.chord), shape = (st) => (st.chord ? gripOf(st).frets.map((f, i) => ({ string: 6 - i, fret: f, finger: gripOf(st).fingers[i] })).filter((n) => n.fret !== null) : [{ ...st, finger: st.finger ?? st.fret }]);
const held = (st) => (st.hold ? shape({ chord: st.hold }) : shape(st)); // everything the left hand holds
const nameOf = (st) => st.chord ?? st.hold ?? NAMES[(OPEN[st.string] + st.fret) % 12];
const span = (st) => { const on = held(st).map((n) => n.fret).filter(Boolean), hi = Math.max(0, ...on); return { lo: Math.min(...on), hi, far: hi > 3 }; };
const baseOf = (st) => (st.riff ? (st.hand > 1 ? st.hand : 0) : span(st).far ? span(st).lo : 0);
// The screen from top to bottom: falling notes, the line, three frets of neck, the panel.
const ground = () => $('#panel').offsetHeight || 144, line = () => Math.round((neck.H - ground()) * 0.42), lanes = new Lanes($('#lanes'), neck);
/** Puts the frets this shape needs right below the line; a wide stretch zooms out. */
function aim(st) {
  const { lo, hi, far } = span(st), top = st.riff ? st.hand - 1 : far ? (st.chord || st.hold ? lo - 1 : hi - 3) : 0, room = neck.H - ground() - line() - 20, ppu = Math.min(neck.W / 7.4, 62, room / Math.max(fretAt(3), fretAt(Math.max(hi, top + 3)) - fretAt(top) + (st.riff ? 0.5 : 0)));
  return { x: 0, w: Math.min(neck.W, neck.H * 0.62) / ppu, v: fretAt(top) - (line() + 16 - neck.H / 2) / ppu };
}
function press(st) { // put the fingers on the neck
  neck.to = aim(st); const ns = shape(st); neck.strings.forEach((s) => (s.start = 0)); held(st).forEach((n) => (neck.strings[n.string - 1].start = n.fret ? fretAt(n.fret) : 0));
  neck.marks = ns.filter((n) => n.fret).map((n) => ({ x: stringX(n.string), v: spot(n.fret), r: st.chord ? 0.49 : 0.62, color: PRESS, press: 0, text: n.finger, main: true }));
  if (st.hold) held(st).filter((n) => n.fret && n.string !== st.string).forEach((n) => neck.marks.push({ x: stringX(n.string), v: spot(n.fret), r: 0.42, color: DIM, press: 0, text: n.finger, alpha: 0.95 }));
  labels(neck.marks); return ns;
}
function letter(name) { $('#letter').textContent = name; name.length > 1 ? $('#letter').setAttribute('data-long', Math.min(2, name.length - 1)) : $('#letter').removeAttribute('data-long'); $('.say').dataset.tone = ''; }
let since = 0, hints = 0, missed = false, clean = 0, streak = 0, openAt = 0, startedAt = 0, timer = 0;
function count() { $('#streak').textContent = streak > 2 ? `${streak} in a row` : ''; }
const toDo = (st) => (run?.auto ? 'Listen' : st.chord ? (shape(st).length > 2 ? 'Strum down' : 'Both strings') : st.fret ? `Fret ${st.fret}` : 'Open'), where = (st) => (st.grip ? (shape(st).length > 2 ? `${shape(st).length} strings` : shape(st).map((n) => ORD[n.string - 1]).join(' and ') + ' string') : st.chord ? (baseOf(st) ? `From fret ${baseOf(st)}` : st.part || `${shape(st).length} strings`) : `${ORD[st.string - 1]} string`);
function show() {
  const all = steps(), st = all[at], nx = st.hold ? all.slice(at + 1).find((x) => x.hold !== st.hold) : all[at + 1], same = nx && nameOf(nx) === nameOf(st) && nx.string === st.string; press(st); strummed.clear(); letter(nameOf(st)); lanes.at = at; since = performance.now(); hints = 0; missed = false;
  $('#what').textContent = toDo(st); $('#which').textContent = where(st); $('#then').textContent = !nx ? (st.hold ? 'Last chord' : 'Last one') : same ? 'Again' : `Then ${nameOf(nx)}`; $('#progress i').style.transform = `scaleX(${at / all.length})`;
}
/** Sounds the current step, as an example or because the glass was touched. */
function example(st = steps()[at], force = 0.6) { shape(st).forEach((n, k) => setTimeout(() => { neck.strings[n.string - 1].pluck(9 + fretAt(n.fret) * 0.3, 0.34); sound(n.string, OPEN[n.string] + n.fret + capo(), force); }, k * (st.grip ? 12 : 24))); }
/** Starts the play screen. `whole` plays the chart from step `from`; otherwise the recording is used when there is one. */
async function play({ from = 0, to, auto = false, whole = false } = {}) {
  if (level === 'riff' && !whole) [from, to] = song.main; const s = song, base = to ? from : 0, asked = { from, to, whole: true }, tracked = !whole && level !== 'notes' && level !== 'riff' && s.preview && s.times?.length > 1, mine = (run = { steps: to ? s[level].slice(from, to) : s[level], track: false, auto, base, asked }); at = from = from - base; clean = streak = 0; count(); busy = tracked; $('#panel').removeAttribute('data-end');
  if (tracked) { const to = level === 'full' ? s.capo.full : s.capo.chords + (s.lower ?? 0); mine.rate = 2 ** (-(level === 'full' ? 0 : s.lower ?? 0) / 12); mine.steps = s.times.map(([t, root, kind], i) => { const chord = nameFrom(root - to, kind); return { chord, t: i ? t : 0, end: s.times[i + 1]?.[0] ?? 29.5, low: 6 - shapeOf(chord).frets.findIndex((f) => f !== null) }; }); }
  else mine.steps = mine.steps.map((x) => (x.chord && !x.grip ? { ...x, low: 6 - shapeOf(x.chord).frets.findIndex((f) => f !== null) } : x));
  lanes.set(mine.steps, at); go('play');
  if (tracked) { $('#what').textContent = 'One moment'; try { const buf = await track.load(s.preview.audio); if (run !== mine) return; mine.steps.at(-1).end = Math.max(mine.steps.at(-1).t + 0.5, buf.duration - 0.05); mine.track = true; } catch { if (run !== mine) return; return play({ from: 0, auto, whole: true }); } busy = false; show(); }
  if (auto) { if (mine.track) track.play(0, mine.steps.at(-1).end, mine.rate); advance(); } else setTimeout(() => run === mine && at === from && !busy && example(), 500);
}
function advance() { // one step on: right was played, or it is just being listened to
  const mine = run, st = steps()[at], nextUp = () => { if (run !== mine || mode !== 'play') return; busy = false; openAt = performance.now() + (mine.track ? 200 : 0); $('#letter').classList.remove('hit'); at++; if (at < steps().length) { show(); if (mine.auto) advance(); } else finish(); };
  busy = true; startedAt = performance.now(); neck.marks.forEach((m) => { if (m.main) { m.press = 1; m.color = HIT; } }); lanes.hit(at); $('#letter').classList.add('hit'); clearTimeout(timer);
  if (mine.track) { if (!mine.auto) track.play(st.t, st.end, mine.rate); shape(st).forEach((n, k) => neck.strings[n.string - 1].pluck(9, 0.3)); (function wait() { if (run !== mine) return; if (track.time() >= st.end - 0.02) return nextUp(); timer = setTimeout(wait, 15); })(); }
  else { if (mine.auto) example(st); timer = setTimeout(nextUp, mine.auto ? (st.beats * 60000) / bpm() : 140); }
}
function finish() {
  const n = steps().length, auto = run.auto; lanes.at = n - 1; neck.marks = []; labels([]); $('#progress i').style.transform = 'scaleX(1)'; letter(auto ? '' : 'Done'); $('#what').textContent = auto ? 'Your turn' : clean === n ? 'All of them' : `${clean} of ${n}`; $('#which').textContent = auto ? song.title : 'right the first time'; $('#then').textContent = ''; busy = true; const mine = run; if (!run.track && !auto) saveAt(true);
  timer = setTimeout(() => { if (run === mine && mode === 'play') auto ? backToSong() : ($('#panel').setAttribute('data-end', '')); }, auto ? 1200 : 400);
}
function saveAt(end) { const row = progress.mark(song.id, level, end ? 0 : run.base + at + 1, end); unsaved.set(progress.keyOf(row), row); if (end) later(); }
function right() { if (busy) return; if (!missed) { clean++; streak++; } count(); if (!run.track && at + 1 < steps().length) saveAt(false); advance(); }
function wrong(what) {
  if (busy) return; missed = true; streak = 0; count(); lanes.miss(); $('.say').dataset.tone = 'off'; $('#what').textContent = what && what !== nameOf(steps()[at]) ? `That was ${what}` : 'Not that one'; const mine = at, r = run;
  neck.marks.forEach((m) => { if (m.main) { m.color = RED; setTimeout(() => m.color === RED && (m.color = PRESS), 420); } }); setTimeout(() => { if (run === r && mine === at && !busy && mode === 'play') { $('.say').dataset.tone = ''; $('#what').textContent = toDo(steps()[at]); } }, 1100);
}
/** Stuck for a while: let them hear it, twice at most. */
function hint(now) { if (mode === 'play' && run && !run.auto && !busy && hints < 2 && now - since > 5000 * (hints + 1)) { hints++; example(); } }
function backToSong() { go('songs'); open(song, goBack); }
function stopRun() { run = null; busy = false; clearTimeout(timer); track.stop(); $('#letter').classList.remove('hit'); neck.strings.forEach((s) => (s.start = 0)); }

// ---- Tuning and listening ----------------------------------------------
function pick(n, tone = '') {
  tuned = n; $('#letter').removeAttribute('data-long'); neck.strings.forEach((s) => (s.bowTo = 0)); [...$('#pegs').children].forEach((p, i) => (6 - i === n ? (p.dataset.on = tone) : delete p.dataset.on));
  $('#letter').textContent = NAMES[OPEN[n] % 12]; $('.say').dataset.tone = tone; $('#what').textContent = mic ? 'Play a string' : 'Touch to hear it'; $('#which').textContent = `${ORD[n - 1]} string`;
}
// The app listens by itself on the tuner and while playing. The button is there to switch it off.
const ok = new Set(), SAY = { good: () => 'In tune', near: (c) => (c < 0 ? 'A bit tighter' : 'A bit looser'), off: (c) => (c < 0 ? 'Tighten' : 'Loosen') };
let quietSince = 0; const grips = (r) => (r.grips ??= Object.fromEntries(r.steps.filter((s) => s.grip).slice(0, 400).map((s) => [s.id, s.grip.frets]))); // the shapes a riff uses
function job() {
  if (mode === 'tune') return { kind: 'tune' }; if (mode !== 'play' || !run || run.auto) return null; const st = steps()[at]; if (run.track && (busy || performance.now() < openAt)) return null; // it would hear the recording
  const fresh = run.track; if (busy || !st) return { kind: 'wait', picking: !!st?.hold || !!st?.riff };
  if (st.riff && st.chord) return { kind: 'together', want: { id: st.id, frets: st.grip.frets }, shapes: grips(run) }; if (st.riff) return { kind: 'riff', want: OPEN[st.string] + st.fret, among: st.among };
  return st.chord ? { kind: 'chord', fresh, want: st.chord, capo: capo(), shapes: Object.fromEntries(steps().map((s) => [s.chord, shapeOf(s.chord).frets])) } : st.hold ? { kind: 'pick', want: OPEN[st.string] + st.fret + capo(), among: held(st).map((n) => OPEN[n.string] + n.fret + capo()) } : { kind: 'note', want: OPEN[st.string] + st.fret + capo() };
}
function heard(r) {
  $('#mic').style.setProperty('--level', Math.min(1, r.level * 14)); const hum = Math.min(0.16, r.level * 2.4);
  if (mode === 'tune') return tuning(r.tune, hum); if (mode !== 'play' || busy) return; const st = steps()[at];
  if (r.pitch) neck.strings[st.string - 1].hum = hum;
  if (r.verdict === 'right') { shape(st).forEach((n) => neck.strings[n.string - 1].pluck(9, 0.35)); right(); } else if (r.verdict === 'wrong') wrong(st.chord ? (r.name?.[0] === '#' ? steps().find((x) => x.id === r.name)?.chord : r.name) : r.pitch && NAMES[Math.round(r.pitch.exact - capo() + 120) % 12]);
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
  if (mic || muted || mode === 'songs' || body.hasAttribute('data-along') || document.hidden) return; const mine = ++turn;
  try { const m = await listen(job, heard, () => { mic = null; micShow(); }); if (mine !== turn) return m.stop(); mic = m; micShow(); } catch { if (mine === turn) micShow('Allow the microphone'); }
}
micShow(); $('#mic').addEventListener('click', () => { muted = !!mic; mic ? micStop() : micStart(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { micStop(); if (mode === 'play' && (run?.auto || run?.track)) backToSong(); } else micStart(); });

// ---- Touching the strings ----------------------------------------------
const touches = new Map(), canvas = $('canvas'), near = (w) => { const n = Math.round(3.5 - w.x); return n >= 1 && n <= 6 ? n : 0; };
function ring(n, force) {
  const now = mode === 'play' ? shape(steps()[at]).find((x) => x.string === n) : null, down = mode === 'play' ? held(steps()[at]).find((x) => x.string === n) : null; sound(n, OPEN[n] + (down?.fret ?? 0) + (mode === 'play' ? capo() : 0), force); navigator.vibrate?.(8);
  if (mode === 'tune') { pick(n); mic?.choose(n); } if (mode !== 'play' || busy || run?.auto) return;
  if (!steps()[at].chord) return now ? right() : wrong();
  if (now) { strummed.add(n); if (strummed.size >= shape(steps()[at]).length - 1) right(); }
}
/** Touching the falling notes plays them, for practising without a guitar. */
function tap(x) { const st = steps()[at], n = near(neck.toWorld(x, 0)); if (busy || run?.auto) return; if (st.chord) { example(st, 0.7); return right(); } if (n) { neck.strings[n - 1].pluck(6, 0.35); ring(n, 0.7); } }
const sheet = new Sheet($('#sheet'));
for (const el of [canvas, sheet.gap]) {
el.addEventListener('pointerdown', (e) => {
  wake(); body.hasAttribute('data-along') || el.setPointerCapture(e.pointerId); if (mode === 'play' && e.clientY < lanes.line + 12) return tap(e.clientX);
  const w = neck.toWorld(e.clientX, e.clientY), n = near(w), on = w.v > (mode === 'tune' ? -9 : 0.2);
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
$('#back').addEventListener('click', () => { later(); backToSong(); });
$('#again').addEventListener('click', () => { wake(); run?.track ? play() : play(level === 'riff' ? run.asked : { whole: true }); });
$('#pegs').innerHTML = [6, 5, 4, 3, 2, 1].map((n) => `<span>${NAMES[OPEN[n] % 12]}</span>`).join('');

let marked = [];
function labels(ms) { marked = ms; $('#fingers').innerHTML = ms.map((m) => `<span>${m.text}</span>`).join(''); }
function place() { // letters live in the DOM so they stay sharp, glued to the neck
  const k = neck.ppu / 55; [...$('#fingers').children].forEach((el, i) => { const m = marked[i], p = neck.toScreen(m.x, m.v); el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(${k * ((m.rNow ?? 0) / 0.62) * (1 - 0.08 * (m.pNow ?? 0))})`; });
  if (mode === 'tune') [...$('#pegs').children].forEach((el, i) => { const p = neck.toScreen(stringX(6 - i), -1.05); el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; });
}
let last = performance.now();
function frame(t) { const real = Math.min(0.12, (t - last) / 1000), dt = Math.min(0.033, real); last = t; neck.step(dt / 2); neck.step(dt / 2); if (neck.moving()) { neck.draw(); place(); lanes.dirty = true; }
  if (mode === 'play' && run) { const st = steps()[at], dur = st?.t != null ? st.end - st.t : 0; lanes.step(real, busy && at < steps().length ? (run.track ? Math.min(1, Math.max(0, (track.time() - st.t) / dur)) : run.auto ? Math.min(1, ((t - startedAt) * bpm()) / 60000 / st.beats) : 0) : null); lanes.draw(); hint(t); }
  requestAnimationFrame(frame); }
addEventListener('resize', () => { neck.to = places[mode](); lanes.resize(line()); if (mode === 'play') press(steps()[Math.min(at, steps().length - 1)]); neck.jump(); sheet.resize(); });
lanes.resize(line()); paint(null); list(); go('songs', true); requestAnimationFrame(frame);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
document.addEventListener('visibilitychange', () => document.hidden && later()); addEventListener('online', later);
const refresh = () => $('#list').hidden || list();
account.start().then(async (who) => { if (!who) return; refresh(); readyParts(); await join().catch(() => {}); refresh(); }).catch(() => showAccount('Signing in did not work. Try again.'));
spotify.finish().then((ok) => ok && showAdd()).catch(() => showAdd('Connecting to Spotify did not work. Try again.'));
window.__app = { neck, sheet, lanes, get at() { return at; }, get run() { return run; } };
