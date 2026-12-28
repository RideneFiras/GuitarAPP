import '@fontsource-variable/manrope';
import { Neck, fretAt, spot, stringX } from './neck.js';
import { OPEN, NAMES, sound, wake, listen } from './audio.js';
import { MELODY } from '../shared.js';

const $ = (s) => document.querySelector(s), neck = new Neck($('canvas'));
const TEAL = [0.17, 0.47, 0.44], RED = [0.78, 0.29, 0.24], BONE = [0.88, 0.87, 0.83], DIM = [0.36, 0.39, 0.38];
const q = new URLSearchParams(location.search);
let mode = '', at = Number(q.get('i') ?? 0), tuned = 3, stopMic = null, advancing = false;

// One instrument, three places to stand.
const places = {
  home: () => ({ x: 0, v: neck.H / neck.W > 1.2 ? 5.4 : 4.2, w: 9.4 }),
  tune: () => ({ x: 0, v: 2.4, w: 7.1 }),
  play: () => ({ x: 0, v: neck.H / neck.W > 1.2 ? 4.75 : 4.4, w: 7.1 }),
};
function go(next, jump) {
  mode = next; document.body.dataset.mode = next; neck.to = places[next](); if (jump) neck.jump();
  neck.strings.forEach((s) => { s.start = 0; s.bowTo = 0; });
  neck.marks = []; if (next === 'play') note(); if (next === 'tune') pick(tuned);
}

const now = { mark: null };
function note() {
  const n = MELODY[at], nx = MELODY[(at + 1) % MELODY.length], same = nx.string === n.string && nx.fret === n.fret;
  neck.strings.forEach((s) => (s.start = 0)); neck.strings[n.string - 1].start = n.fret ? fretAt(n.fret) : 0;
  now.mark = { x: stringX(n.string), v: spot(n.fret), r: n.fret ? 0.62 : 0.46, color: n.fret ? TEAL : BONE, press: 0 };
  neck.marks = [now.mark, ...(same ? [] : [{ x: stringX(nx.string), v: spot(nx.fret), r: nx.fret ? 0.34 : 0.26, color: DIM, press: 0, alpha: 0.95 }])];
  $('#finger').textContent = n.fret ? n.finger : 'O'; $('#finger').classList.toggle('open', !n.fret);
  $('#what').textContent = n.fret ? `Fret ${n.fret}` : 'Open'; $('#which').textContent = `${['1st', '2nd', '3rd', '4th', '5th', '6th'][n.string - 1]} string`;
  $('#letter').textContent = n.note; $('#then').textContent = same ? 'Same again' : `Then ${nx.note}`;
  $('#progress i').style.transform = `scaleX(${at / MELODY.length})`;
}
function right() {
  if (advancing) return; advancing = true; now.mark.press = 1; now.mark.color = [0.25, 0.62, 0.55]; $('#letter').classList.add('hit');
  setTimeout(() => { at = (at + 1) % MELODY.length; $('#letter').classList.remove('hit'); advancing = false; if (mode === 'play') note(); }, 230);
}
function wrong() { if (advancing) return; now.mark.color = RED; setTimeout(() => mode === 'play' && !advancing && (now.mark.color = MELODY[at].fret ? TEAL : BONE), 420); }

function pick(n) {
  tuned = n; neck.strings.forEach((s) => (s.bowTo = 0)); neck.marks = [{ x: stringX(n), v: -0.95, r: 0.44, color: TEAL }];
  $('#letter').textContent = NAMES[OPEN[n] % 12]; hint('Pluck your guitar');
}
const hint = (t, tone = '') => { if ($('#hint').textContent !== t) $('#hint').textContent = t; $('#hint').dataset.tone = tone; };
let miss = 0, lastMidi = 0, held = 0;
function heard(p) {
  if (!p) { held = 0; return; }
  held = p.midi === lastMidi ? held + 1 : 0; lastMidi = p.midi;
  if (mode === 'tune') {
    const best = Object.entries(OPEN).reduce((a, b) => (Math.abs(b[1] - p.exact) < Math.abs(a[1] - p.exact) ? b : a)), n = +best[0], c = (p.exact - best[1]) * 100;
    if (n !== tuned && held > 3) pick(n); if (n !== tuned) return;
    const s = neck.strings[n - 1]; s.hum = Math.min(0.16, p.level * 1.6);
    s.bowTo = Math.abs(c) < 4 ? 0 : Math.max(-0.9, Math.min(0.9, -c / 45)); neck.marks[0].color = Math.abs(c) < 4 ? [0.25, 0.62, 0.55] : RED;
    hint(Math.abs(c) < 4 ? 'In tune' : c < 0 ? 'Tighten' : 'Loosen', Math.abs(c) < 4 ? 'good' : 'off');
  } else if (mode === 'play') {
    const t = MELODY[at], want = OPEN[t.string] + t.fret, s = neck.strings[t.string - 1]; s.hum = Math.min(0.16, p.level * 1.6);
    if (held === 2 && p.midi === want) { s.pluck(9, 0.35); right(); miss = 0; } else if (held === 5 && ++miss) wrong();
  }
}

// Touch: grab a string and pull it, or sweep across them all.
const touches = new Map();
const near = (w) => { const n = Math.round(3.5 - w.x); return n >= 1 && n <= 6 ? n : 0; };
function ring(n, force) {
  const t = MELODY[at], fret = mode === 'play' && t.string === n ? t.fret : 0; sound(n, OPEN[n] + fret, force); navigator.vibrate?.(8);
  if (mode === 'play') (t.string === n ? right : wrong)(); if (mode === 'tune' && n !== tuned) pick(n);
}
const canvas = $('canvas');
canvas.addEventListener('pointerdown', (e) => {
  wake(); canvas.setPointerCapture(e.pointerId); const w = neck.toWorld(e.clientX, e.clientY), n = near(w);
  touches.set(e.pointerId, { x: w.x, v: w.v, n: w.v > 0.2 ? n : 0 }); if (n && w.v > 0.2) neck.strings[n - 1].hold(w.v, w.x - stringX(n));
  document.body.classList.add('touched');
});
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect(); neck.lightTo = { x: (e.clientX - r.width / 2) / r.width, y: (e.clientY - r.height / 2) / r.height };
  const t = touches.get(e.pointerId); if (!t) return; const w = neck.toWorld(e.clientX, e.clientY);
  if (t.n) {
    const d = w.x - stringX(t.n);
    if (Math.abs(d) < 0.8) neck.strings[t.n - 1].hold(Math.max(0.4, w.v), d); else { const s = neck.strings[t.n - 1]; s.release(); ring(t.n, Math.min(1, Math.abs(d))); t.n = 0; }
  } else if (w.v > 0.2) {
    // strings crossed since the last event ring in order
    const lo = Math.min(t.x, w.x), hi = Math.max(t.x, w.x), dir = Math.sign(w.x - t.x), hit = [1, 2, 3, 4, 5, 6].filter((n) => stringX(n) > lo && stringX(n) <= hi).sort((a, b) => dir * (stringX(a) - stringX(b)));
    hit.forEach((n, i) => setTimeout(() => { neck.strings[n - 1].pluck(Math.max(0.6, w.v), dir * 0.42); ring(n, 0.7); }, i * 14));
  }
  t.x = w.x; t.v = w.v;
});
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => {
  const t = touches.get(e.pointerId); touches.delete(e.pointerId); if (!t?.n) return;
  const d = neck.strings[t.n - 1].release(); if (Math.abs(d) < 0.08) neck.strings[t.n - 1].pluck(Math.max(0.6, t.v), 0.32); ring(t.n, Math.max(0.35, Math.min(1, Math.abs(d))));
});
addEventListener('deviceorientation', (e) => { if (e.gamma != null) neck.lightTo = { x: Math.max(-1, Math.min(1, e.gamma / 35)), y: Math.max(-1, Math.min(1, ((e.beta ?? 45) - 45) / 35)) }; });

document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { wake(); go(b.dataset.go); }));
$('#mic').addEventListener('click', async () => {
  if (stopMic) { stopMic(); stopMic = null; } else { try { stopMic = await listen(heard); } catch { $('#mic span').textContent = 'Microphone blocked'; return; } }
  $('#mic').setAttribute('aria-pressed', String(!!stopMic)); $('#mic span').textContent = stopMic ? 'Listening' : 'Listen to my guitar';
});

function place() { // numbers live in the DOM so they stay sharp, glued to the neck
  const f = $('#finger'); if (mode !== 'play' || !now.mark) return; const p = neck.toScreen(now.mark.x, now.mark.v);
  f.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${(neck.ppu / 55) * (1 - 0.08 * (now.mark.pNow ?? 0))})`;
}
const frozen = q.has('still'); let last = performance.now();
function frame(t) { const dt = Math.min(0.033, (t - last) / 1000); last = t; for (let i = 0; i < 2; i++) neck.step(dt / 2); neck.draw(); place(); requestAnimationFrame(frame); }
addEventListener('resize', () => { neck.to = places[mode](); neck.jump(); });
go(q.get('s') || 'home', true);
if (frozen) { // deterministic frame for screenshots
  for (let i = 0; i < 80; i++) neck.step(1 / 60);
  if (q.has('pull')) neck.strings[2].hold(7.5, 0.72); if (q.has('ring')) { neck.strings[3].pluck(9, 0.6); neck.strings[3].step(0.09); }
  if (q.has('flat')) { neck.strings[2].bow = 0.5; neck.marks[0].color = RED; hint('Tighten', 'off'); for (let i = 0; i < 40; i++) neck.marks.forEach((m) => (m.cNow = [...RED])); }
  neck.draw(); place();
} else requestAnimationFrame(frame);
window.__neck = neck;
