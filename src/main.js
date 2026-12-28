import { Neck, fretAt, spot, stringX } from './neck.js';
import { OPEN, NAMES, sound, wake, listen, quietFor } from './audio.js';
import { CHORDS, SONGS, levelsOf } from './songs.js';
import { Sheet } from './sheet.js';
import * as progress from './progress.js';
import * as account from './account.js';

const $ = (s) => document.querySelector(s), neck = new Neck($('canvas')), body = document.body;
const TEAL = [0.17, 0.47, 0.44], HIT = [0.25, 0.62, 0.55], RED = [0.78, 0.29, 0.24], BONE = [0.88, 0.87, 0.83], DIM = [0.36, 0.39, 0.38];
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'], tall = () => neck.H / neck.W > 1.2;
let mode = 'songs', song = SONGS[0], level = 'notes', at = 0, tuned = 6, stopMic = null, busy = false, demo = 0, strummed = new Set();

// One instrument. Each place in the app is somewhere the camera stands.
const places = {
  songs: () => ({ x: 0, v: tall() ? 5.2 : 4.2, w: 9 }),
  tune: () => ({ x: 0, v: tall() ? 2.7 : 2.2, w: 7.1 }),
  play: () => ({ x: 0, v: tall() ? 4.75 : 4.4, w: 7.1 }),
};
function go(next, jump) {
  stopDemo(); mode = next; body.dataset.mode = next; neck.to = places[next](); if (jump) neck.jump();
  neck.strings.forEach((s) => { s.start = 0; s.bowTo = 0; }); neck.marks = []; labels([]);
  document.querySelectorAll('[data-tab]').forEach((b) => (b.dataset.tab === next ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  sheet.to(next === 'songs' ? 'half' : 'gone');
  if (next === 'play') { show(); navigator.wakeLock?.request('screen').catch(() => {}); }
  if (next === 'tune') pick(tuned);
}

// ---- Songs -------------------------------------------------------------
// Each cover is the song itself: its first notes drawn as tab on six strings.
function art(s) {
  const pts = s.notes ? s.notes.slice(0, 7).map((n, i) => [12 + i * 12.6, n.string]) : s.chords.slice(0, 4).flatMap((c, i) => CHORDS[c.chord].frets.map((f, k) => [f ? 16 + i * 22 : null, 6 - k]).filter((p) => p[0]));
  return `<svg class="art" viewBox="0 0 100 100" aria-hidden="true" style="background:${s.tint}">${[1, 2, 3, 4, 5, 6].map((n) => `<path d="M0 ${8 + n * 12}H100" stroke="#fff" stroke-opacity=".38" stroke-width="${0.8 + n * 0.25}"/>`).join('')}${pts.map(([x, n]) => `<circle cx="${x}" cy="${8 + n * 12}" r="5.4" fill="#fff" stroke="none"/>`).join('')}</svg>`;
}
function list() {
  const last = progress.latest(), s = last && SONGS.find((x) => x.id === last.song), steps = s?.[last.level], who = account.me();
  $('#me').innerHTML = who ? '<b></b>' : PERSON; if (who) $('#me b').textContent = who.name[0].toUpperCase(); $('#me').setAttribute('aria-label', who ? 'Account' : 'Sign in');
  $('#resume').innerHTML = steps ? `<button class="resume" data-resume>${art(s)}<span><b>${s.title}</b><small>${Math.round((last.at / steps.length) * 100)}% played</small></span><em>Resume</em></button>` : '';
  $('#rows').innerHTML = SONGS.map((x) => `<button class="row" data-song="${x.id}">${art(x)}<span><b>${x.title}</b><small>${x.by}</small></span></button>`).join('');
}
function open(s) {
  song = s; const ls = levelsOf(s); level = ls.some(([k]) => k === level) ? level : ls[0][0];
  $('#detail').innerHTML = `<button class="nav" data-list><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>Songs</button><div class="hero">${art(s)}<div><h2>${s.title}</h2><p class="sub">${s.by}</p></div></div>
    <div class="seg" ${ls.length < 2 ? 'hidden' : ''} style="--n:${ls.length};--at:${ls.findIndex(([k]) => k === level)}">${ls.map(([k, t]) => `<button data-level="${k}" aria-pressed="${k === level}">${t}</button>`).join('')}</div>
    <div class="acts"><button class="soft" data-hear>Hear it</button><button class="main" data-play>Play</button></div>`;
  $('#list').hidden = true; $('#detail').hidden = false;
  sheet.fit($('.acts').getBoundingClientRect().bottom - $('#sheet').getBoundingClientRect().top + innerHeight - $('.tabs').offsetTop + 16); sheet.to('half');
}
const PERSON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1-3.6 3.8-5.2 7-5.2s6 1.6 7 5.2"/></svg>';
function showAccount(note = '') {
  const who = account.me(), d = $('#detail');
  d.innerHTML = `<button class="nav" data-list><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>Songs</button><h2 class="big"></h2><p class="sub"></p><div class="acts">${who ? '<button class="soft" data-signout>Sign out</button>' : '<button class="main" data-signin>Continue with Google</button>'}</div><p class="note" role="status"></p>`;
  $('#detail .big').textContent = who ? who.name : 'Keep your place'; $('#detail .sub').textContent = who ? who.email : 'Sign in to find your songs where you left them, on any device.'; $('#detail .note').textContent = note;
  $('#list').hidden = true; d.hidden = false; sheet.fit($('.acts').getBoundingClientRect().bottom - $('#sheet').getBoundingClientRect().top + innerHeight - $('.tabs').offsetTop + 48); sheet.to('half');
}
// Songs played since the last successful save to the account.
const unsaved = new Map(); let saving = null;
function sync() {
  if (!account.me() || !unsaved.size) return saving ?? Promise.resolve();
  const rows = [...unsaved.values()]; return (saving = (saving ?? Promise.resolve()).catch(() => {}).then(() => account.push(rows)).then(() => rows.forEach((r) => unsaved.get(progress.keyOf(r)) === r && unsaved.delete(progress.keyOf(r)))).finally(() => (saving = null)));
}
const later = () => sync().catch(() => {}); // offline is fine, it stays on the device and is sent next time
async function join() { // bring this device and the account together
  const merged = progress.merge(progress.all(), await account.pull()); progress.save(merged); Object.values(merged).forEach((r) => unsaved.set(progress.keyOf(r), r)); await sync();
}
async function leave() {
  try { await join(); await account.signOut(); progress.save({}); unsaved.clear(); closeDetail(); } catch { showAccount('Could not save your songs, so you are still signed in. Try again when you are online.'); }
}
const closeDetail = () => { stopDemo(); list(); sheet.fit(0); $('#detail').hidden = true; $('#list').hidden = false; };
$('#sheet').addEventListener('click', (e) => {
  if (sheet.moved) return; const b = e.target.closest('button'); if (!b) return; wake(); const d = b.dataset;
  if (d.song) open(SONGS.find((s) => s.id === d.song));
  if ('list' in d) closeDetail();
  if (b.id === 'me') showAccount();
  if ('signin' in d) { b.disabled = true; account.signIn().catch(() => showAccount('Google could not be opened. Try again.')); }
  if ('signout' in d) { b.disabled = true; leave(); }
  if (d.level) { level = d.level; const i = levelsOf(song).findIndex(([k]) => k === level); b.parentNode.style.setProperty('--at', i); b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); stopDemo(); }
  if ('hear' in d) demo ? stopDemo() : hear();
  if ('play' in d) { at = 0; go('play'); }
  if ('resume' in d) { const l = progress.latest(); song = SONGS.find((s) => s.id === l.song); level = l.level; at = l.at; go('play'); }
});

// ---- Playing -----------------------------------------------------------
const steps = () => song[level];
const shape = (st) => (st.chord ? CHORDS[st.chord].frets.map((f, i) => ({ string: 6 - i, fret: f, finger: CHORDS[st.chord].fingers[i] })).filter((n) => n.fret !== null) : [{ ...st, finger: st.fret }]);
const nameOf = (st) => st.chord ?? NAMES[(OPEN[st.string] + st.fret) % 12];
function press(st) { // put the fingers on the neck
  const ns = shape(st); neck.strings.forEach((s) => (s.start = 0)); ns.forEach((n) => (neck.strings[n.string - 1].start = n.fret ? fretAt(n.fret) : 0));
  neck.marks = ns.map((n) => ({ x: stringX(n.string), v: spot(n.fret), r: n.fret ? (st.chord ? 0.49 : 0.62) : st.chord ? 0.22 : 0.46, color: n.fret ? TEAL : BONE, press: 0, text: n.fret ? n.finger : '', main: true }));
  return ns;
}
function show() {
  const all = steps(), st = all[at], nx = all[at + 1], ns = press(st), same = nx && nameOf(nx) === nameOf(st) && nx.string === st.string; strummed.clear();
  if (nx && !same && !st.chord) neck.marks.push({ x: stringX(nx.string), v: spot(nx.fret), r: nx.fret ? 0.34 : 0.26, color: DIM, press: 0, alpha: 0.95 });
  labels(neck.marks.filter((m) => m.text)); $('#letter').textContent = nameOf(st); $('#letter').toggleAttribute('data-long', nameOf(st).length > 1); $('.say').dataset.tone = '';
  $('#what').textContent = st.chord ? 'Strum down' : st.fret ? `Fret ${st.fret}` : 'Open'; $('#which').textContent = st.chord ? `${ns.length} strings` : `${ORD[st.string - 1]} string`;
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
    const ns = press(st); ns.forEach((n, k) => setTimeout(() => { if (demo !== run) return; neck.strings[n.string - 1].pluck(9, 0.34); sound(n.string, OPEN[n.string] + n.fret, 0.7); }, st.chord ? k * 28 : 0));
    setTimeout(next, (st.beats * 60000) / song.bpm);
  })();
}
let demoId = 0;
function stopDemo() { if (!demo) return; demo = 0; neck.marks = []; neck.strings.forEach((s) => (s.start = 0)); const b = $('[data-hear]'); if (b) b.textContent = 'Hear it'; }

// ---- Tuning and listening ----------------------------------------------
function pick(n, tone = '') {
  tuned = n; $('#letter').removeAttribute('data-long'); neck.strings.forEach((s) => (s.bowTo = 0)); [...$('#pegs').children].forEach((p, i) => (6 - i === n ? (p.dataset.on = tone) : delete p.dataset.on));
  $('#letter').textContent = NAMES[OPEN[n] % 12]; $('.say').dataset.tone = tone; $('#what').textContent = stopMic ? 'Pluck it' : 'Hear the note'; $('#which').textContent = `${ORD[n - 1]} string`;
}
let lastMidi = 0, held = 0;
function heard(p) {
  $('#mic').style.setProperty('--level', p ? Math.min(1, p.level * 8) : 0); if (!p || quietFor() < 500) { held = 0; return; }
  held = p.midi === lastMidi ? held + 1 : 0; lastMidi = p.midi;
  if (mode === 'tune') {
    const n = +Object.keys(OPEN).reduce((a, b) => (Math.abs(OPEN[b] - p.exact) < Math.abs(OPEN[a] - p.exact) ? b : a)), c = (p.exact - OPEN[n]) * 100;
    if (n !== tuned && held > 3) pick(n); if (n !== tuned) return;
    const s = neck.strings[n - 1], ok = Math.abs(c) < 4; s.hum = Math.min(0.16, p.level * 1.6); s.bowTo = ok ? 0 : Math.max(-0.9, Math.min(0.9, -c / 45));
    const tone = ok ? 'good' : 'off'; $('.say').dataset.tone = tone; $('#pegs').children[6 - n].dataset.on = tone; $('#what').textContent = ok ? 'In tune' : c < 0 ? 'Tighten' : 'Loosen';
  } else if (mode === 'play' && level === 'notes' && !busy) {
    const st = steps()[at], s = neck.strings[st.string - 1]; s.hum = Math.min(0.16, p.level * 1.6);
    if (held === 2 && p.midi === OPEN[st.string] + st.fret) { s.pluck(9, 0.35); right(); } else if (held === 6) wrong();
  }
}
function heardStrum(name) { if (mode !== 'play' || level !== 'chords' || busy || !name) return; const want = steps()[at].chord; if (name !== want) return wrong(); neck.strings.forEach((s, i) => shape(steps()[at]).some((n) => n.string === i + 1) && s.pluck(9, 0.35)); right(); }
$('#mic').addEventListener('click', async () => {
  const label = $('#mic span'); if (stopMic) { stopMic(); stopMic = null; } else { try { stopMic = await listen(heard, heardStrum); } catch { label.textContent = 'Allow the microphone'; return; } }
  $('#mic').setAttribute('aria-pressed', String(!!stopMic)); label.textContent = stopMic ? 'Listening' : 'Listen to my guitar'; if (mode === 'tune') pick(tuned);
});

// ---- Touching the strings ----------------------------------------------
const touches = new Map(), canvas = $('canvas'), near = (w) => { const n = Math.round(3.5 - w.x); return n >= 1 && n <= 6 ? n : 0; };
function ring(n, force) {
  const now = mode === 'play' ? shape(steps()[at]).find((x) => x.string === n) : null; sound(n, OPEN[n] + (now?.fret ?? 0), force); navigator.vibrate?.(8);
  if (mode === 'tune') pick(n); if (mode !== 'play' || busy) return;
  if (level === 'notes') return now ? right() : wrong();
  if (now) { strummed.add(n); if (strummed.size >= shape(steps()[at]).length - 1) right(); }
}
canvas.addEventListener('pointerdown', (e) => {
  wake(); stopDemo(); canvas.setPointerCapture(e.pointerId); const w = neck.toWorld(e.clientX, e.clientY), n = near(w), on = w.v > (mode === 'tune' ? -9 : 0.2);
  touches.set(e.pointerId, { x: w.x, v: w.v, n: on ? n : 0 }); if (on && n) neck.strings[n - 1].hold(Math.max(0.4, w.v), w.x - stringX(n));
});
canvas.addEventListener('pointermove', (e) => {
  neck.lightTo = { x: e.clientX / neck.W - 0.5, y: e.clientY / neck.H - 0.5 }; const t = touches.get(e.pointerId); if (!t) return; const w = neck.toWorld(e.clientX, e.clientY);
  if (t.n) { const d = w.x - stringX(t.n), s = neck.strings[t.n - 1]; if (Math.abs(d) < 0.8) s.hold(Math.max(0.4, w.v), d); else { s.release(); ring(t.n, Math.abs(d)); t.n = 0; } }
  else { const lo = Math.min(t.x, w.x), hi = Math.max(t.x, w.x), dir = Math.sign(w.x - t.x); [1, 2, 3, 4, 5, 6].filter((n) => stringX(n) > lo && stringX(n) <= hi).sort((a, b) => dir * (stringX(a) - stringX(b))).forEach((n, i) => setTimeout(() => { neck.strings[n - 1].pluck(Math.max(0.6, w.v), dir * 0.42); ring(n, 0.7); }, i * 14)); }
  t.x = w.x; t.v = w.v;
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => {
  const t = touches.get(e.pointerId); touches.delete(e.pointerId); if (!t?.n) return; const s = neck.strings[t.n - 1], d = s.release();
  if (Math.abs(d) < 0.08) s.pluck(Math.max(0.6, t.v), 0.32); ring(t.n, Math.max(0.35, Math.min(1, Math.abs(d))));
});
addEventListener('deviceorientation', (e) => { if (e.gamma != null) neck.lightTo = { x: Math.max(-1, Math.min(1, e.gamma / 35)), y: Math.max(-1, Math.min(1, ((e.beta ?? 45) - 45) / 35)) }; });

// ---- Chrome ------------------------------------------------------------
const sheet = new Sheet($('#sheet'));
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { wake(); if (b.dataset.tab === mode) return mode === 'songs' && ($('#detail').hidden ? sheet.to('full') : closeDetail()); if (b.dataset.tab === 'songs') closeDetail(); go(b.dataset.tab); }));
$('#back').addEventListener('click', () => { later(); list(); go('songs'); open(song); });
$('#pegs').innerHTML = [6, 5, 4, 3, 2, 1].map((n) => `<span>${NAMES[OPEN[n] % 12]}</span>`).join('');

let marked = [];
function labels(ms) { marked = ms; $('#fingers').innerHTML = ms.map((m) => `<span>${m.text}</span>`).join(''); }
function place() { // letters live in the DOM so they stay sharp, glued to the neck
  const k = neck.ppu / 55; [...$('#fingers').children].forEach((el, i) => { const m = marked[i], p = neck.toScreen(m.x, m.v); el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%) scale(${k * ((m.rNow ?? 0) / 0.62) * (1 - 0.08 * (m.pNow ?? 0))})`; });
  if (mode === 'tune') [...$('#pegs').children].forEach((el, i) => { const p = neck.toScreen(stringX(6 - i), -1.05); el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; });
}
let last = performance.now();
function frame(t) { const real = Math.min(0.12, (t - last) / 1000), dt = Math.min(0.033, real); last = t; neck.step(dt / 2); neck.step(dt / 2); sheet.step(real); if (neck.moving()) { neck.draw(); place(); } requestAnimationFrame(frame); }
addEventListener('resize', () => { neck.to = places[mode](); neck.jump(); sheet.resize(); });
list(); go('songs', true); sheet.jump(); requestAnimationFrame(frame);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
document.addEventListener('visibilitychange', () => document.hidden && later()); addEventListener('online', later);
account.start().then(async (who) => { if (!who) return; list(); await join().catch(() => {}); list(); }).catch(() => showAccount('Signing in did not work. Try again.'));
window.__app = { neck, sheet };
