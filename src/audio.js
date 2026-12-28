// Sound out (plucked string synthesis) and sound in (microphone pitch).
import { PitchDetector } from 'pitchy';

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

// Extended Karplus-Strong: noise burst shaped by pick position, damped fractional delay loop.
function pluckBuffer(midi) {
  if (cache.has(midi)) return cache.get(midi);
  const sr = ctx.sampleRate, f = hz(midi), len = Math.floor(sr * 2.8), out = new Float32Array(len);
  const period = sr / f - 0.5, N = Math.floor(period), frac = period - N, line = new Float32Array(N + 2);
  let lp = 0; for (let i = 0; i < line.length; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.55; line[i] = lp; }
  const pick = Math.floor(N * 0.18), src = line.slice(); for (let i = 0; i < line.length; i++) line[i] = src[i] - 0.8 * src[(i - pick + line.length) % line.length];
  const loss = 0.9985 - Math.max(0, midi - 40) * 0.00006; let w = 0, prev = 0; const M = line.length;
  for (let i = 0; i < len; i++) {
    const a = line[(w - N + M) % M], b = line[(w - N - 1 + M) % M], y = a + (b - a) * frac;
    line[w] = loss * 0.5 * (y + prev); prev = y; out[i] = y; w = (w + 1) % M;
  }
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < len; i++) out[i] *= (0.7 / peak) * Math.min(1, (len - i) / (sr * 0.2));
  const buf = ctx.createBuffer(1, len, sr); buf.copyToChannel(out, 0); cache.set(midi, buf); return buf;
}
export function sound(string, midi, force = 1) {
  wake(); lastSound = performance.now(); const now = ctx.currentTime, old = voices[string];
  if (old) { old.gain.setTargetAtTime(0, now, 0.012); }
  const src = new AudioBufferSourceNode(ctx, { buffer: pluckBuffer(midi) }), g = new GainNode(ctx, { gain: Math.min(1, 0.25 + force * 0.75) });
  src.connect(g).connect(bus.input); src.start(); voices[string] = g;
}

/** Starts the microphone. Calls onPitch({ hz, midi, cents, level }) or onPitch(null) about 40 times a second. */
export async function listen(onPitch) {
  wake(); session('play-and-record');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const an = new AnalyserNode(ctx, { fftSize: 4096, smoothingTimeConstant: 0 }); ctx.createMediaStreamSource(stream).connect(an);
  const det = PitchDetector.forFloat32Array(an.fftSize), buf = new Float32Array(an.fftSize);
  const id = setInterval(() => {
    an.getFloatTimeDomainData(buf); let e = 0; for (const v of buf) e += v * v; const level = Math.sqrt(e / buf.length);
    const [f, clarity] = level > 0.006 ? det.findPitch(buf, ctx.sampleRate) : [0, 0];
    if (clarity < 0.92 || f < 70 || f > 1000) return onPitch(null);
    const exact = 69 + 12 * Math.log2(f / 440), midi = Math.round(exact); onPitch({ hz: f, midi, cents: (exact - midi) * 100, exact, level });
  }, 25);
  return () => { clearInterval(id); stream.getTracks().forEach((t) => t.stop()); session('playback'); };
}
