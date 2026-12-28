// Sound out (plucked string synthesis) and sound in (microphone pitch).
import { PitchDetector } from 'pitchy';
import { pluckSamples } from './string.js';
import * as trial from './trial.js';
import { findChord, Strums, WINDOW } from './chord.js';

export const OPEN = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 }; // MIDI, standard tuning
export const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

let ctx, bus; const cache = new Map(), voices = {}; let lastSound = -1e9;
/** Milliseconds since the app itself made a sound, so the microphone can ignore the speaker. */
export const quietFor = () => performance.now() - lastSound;
const session = (type) => { if (navigator.audioSession) navigator.audioSession.type = type; }; // iOS: play even with the silent switch on
export function wake() {
  if (!ctx) {
    session('playback');
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    bus = ctx.createDynamicsCompressor();
    // two broad resonances stand in for the guitar body
    const low = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 110, Q: 1.1, gain: 5 });
    const mid = new BiquadFilterNode(ctx, { type: 'peaking', frequency: 230, Q: 1.3, gain: 3 });
    low.connect(mid).connect(bus).connect(ctx.destination); bus.input = low;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function pluckBuffer(midi) {
  if (cache.has(midi)) return cache.get(midi);
  const out = pluckSamples(midi, ctx.sampleRate), buf = ctx.createBuffer(1, out.length, ctx.sampleRate); buf.copyToChannel(out, 0); cache.set(midi, buf); return buf;
}
export function sound(string, midi, force = 1) {
  wake(); lastSound = performance.now(); const now = ctx.currentTime, old = voices[string];
  if (old) { old.gain.setTargetAtTime(0, now, 0.012); }
  const src = new AudioBufferSourceNode(ctx, { buffer: pluckBuffer(midi) }), g = new GainNode(ctx, { gain: Math.min(1, 0.25 + force * 0.75) });
  src.connect(g).connect(bus.input); src.start(); voices[string] = g;
}

/** Starts the microphone. Calls onStrum(name or null) once per strum, after it has rung long enough to judge.
 * Calls onPitch({ hz, midi, cents, level }) or onPitch(null) about 40 times a second. */
export async function listen(onPitch, onStrum, expect = () => ({})) {
  wake(); session('play-and-record');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const an = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0 }); ctx.createMediaStreamSource(stream).connect(an);
  trial.begin(stream, { rate: ctx.sampleRate });
  const det = PitchDetector.forFloat32Array(an.fftSize), buf = new Float32Array(an.fftSize);
  const wide = new AnalyserNode(ctx, { fftSize: WINDOW, smoothingTimeConstant: 0 }), long = new Float32Array(WINDOW), strums = new Strums(); ctx.createMediaStreamSource(stream).connect(wide); let judge = 0;
  const ring = (WINDOW / ctx.sampleRate) * 1000 + 30; // the window must hold only this strum
  const id = setInterval(() => {
    an.getFloatTimeDomainData(buf); let e = 0; for (const v of buf) e += v * v; const level = Math.sqrt(e / buf.length), now = performance.now();
    if (quietFor() < 500) judge = 0; else if (strums.feed(level, now)) { judge = now; trial.log('strum', { level: +level.toFixed(4) }); }
    if (judge && now - judge > ring) { wide.getFloatTimeDomainData(long); let why; const hope = expect(), c = findChord(long, ctx.sampleRate, { ...hope, tell: trial.on() ? (w) => (why = w) : undefined }); if (c || now - judge > ring + 350) { judge = 0; if (why) trial.log('chord', { want: hope.want, heard: c?.name ?? null, capo: hope.capo, level: +level.toFixed(4), ...why }); onStrum(c?.name ?? null); } }
    const [f, clarity] = level > 0.006 ? det.findPitch(buf, ctx.sampleRate) : [0, 0];
    if (clarity < 0.92 || f < 70 || f > 1000) return onPitch(null);
    const exact = 69 + 12 * Math.log2(f / 440), midi = Math.round(exact); onPitch({ hz: f, midi, cents: (exact - midi) * 100, exact, level });
  }, 25);
  return () => { trial.stop(); clearInterval(id); stream.getTracks().forEach((t) => t.stop()); session('playback'); };
}
