// The song's 30-second preview, played in pieces: from one chord change to the next, or right through.
import { wake } from './audio.js';
import { audioAt } from './find.js';
let have = null, now = null;
export async function load(url) { if (have?.url === url) return have.buf; const r = await fetch(await audioAt(url), { signal: AbortSignal.timeout?.(15000) }); if (!r.ok) throw new Error('recording ' + r.status); const buf = await wake().decodeAudioData(await r.arrayBuffer()); have = { url, buf }; return buf; }
/** Plays from `from` to `to` seconds. `rate` below 1 plays it slower and lower, to match easier chords without a capo. */
export function play(from, to, rate = 1) {
  stop(); const ctx = wake(), src = new AudioBufferSourceNode(ctx, { buffer: have.buf, playbackRate: rate }), g = new GainNode(ctx, { gain: 0 }), t = ctx.currentTime + 0.01, end = t + (to - from) / rate;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.012); g.gain.setValueAtTime(1, Math.max(t + 0.012, end - 0.05)); g.gain.linearRampToValueAtTime(0, end); src.connect(g).connect(ctx.destination); src.start(t, from, to - from); now = { src, g, t, from, to, rate, ctx };
}
/** Where the recording is, in seconds of the song. */
export const time = () => (now ? Math.min(now.to, now.from + Math.max(0, now.ctx.currentTime - now.t) * now.rate) : 0);
export const playing = () => !!now && time() < now.to - 0.001;
export function stop() { if (!now) return; const { src, g, ctx } = now; now = null; g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.015); src.stop(ctx.currentTime + 0.1); }
