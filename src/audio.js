// Sound out (plucked string synthesis) and sound in (microphone pitch).
import { pluckSamples } from './string.js';
import * as trial from './trial.js';
import { Ear, WINDOW } from './ear.js';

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

/**
 * Starts the microphone and keeps listening until the returned function is called. About 40 times a second it asks
 * `job()` what to listen for (or null) and calls `hear(result)`, see Ear. `lost` runs if the phone takes the microphone away.
 */
export async function listen(job, hear, lost) {
  wake(); session('play-and-record'); let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch (e) { session('playback'); throw e; }
  if (ctx.state !== 'running') ctx.resume(); const an = new AnalyserNode(ctx, { fftSize: WINDOW, smoothingTimeConstant: 0 }), src = ctx.createMediaStreamSource(stream), buf = new Float32Array(WINDOW), ear = new Ear(ctx.sampleRate, OPEN); src.connect(an);
  trial.begin(stream, { rate: ctx.sampleRate }); let why, last = 0, deaf = true;
  const id = setInterval(() => {
    const j = job(), now = performance.now(); if (!j || quietFor() < (j.kind === 'tune' ? 1500 : 500)) { if (!deaf) ear.deafen(); deaf = true; return; } if (deaf && j.fresh) ear.reset(); deaf = false; // do not judge the app's own sound
    an.getFloatTimeDomainData(buf); why = null; const r = ear.hear(buf, now, j, trial.on() ? (w) => (why = w) : undefined);
    if (trial.on()) { if (r.struck) trial.log('strum', { level: +r.level.toFixed(4) }); if (r.verdict || now - last > 200) { last = now; trial.log(j.kind, { want: j.want, verdict: r.verdict, level: +r.level.toFixed(4), ...(r.pitch && { hz: +r.pitch.hz.toFixed(2), clarity: +r.pitch.clarity.toFixed(2) }), ...(r.tune && { string: r.tune.string, cents: Math.round(r.tune.cents) }), ...(j.kind === 'chord' && { heard: r.name, capo: j.capo, ...why }) }); } }
    hear(r);
  }, 25);
  const stop = () => { trial.stop(); clearInterval(id); stream.getTracks().forEach((t) => t.stop()); src.disconnect(); session('playback'); };
  stream.getAudioTracks()[0].addEventListener('ended', () => { stop(); lost?.(); }); return { stop, choose: (n) => ear.tuner.reset(n, 240) };
}
