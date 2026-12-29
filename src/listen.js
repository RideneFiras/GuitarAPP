// The arithmetic of listening, compiled from Rust (listen/). Until it has loaded, and in browsers that cannot run it,
// both functions return null and the caller does the same sums in JavaScript.
import wasm from './listen.wasm.js';
const WINDOW = 8192, COUNT = 42; let run = null, input, output;
export const ready = (async () => { try { const { instance } = await WebAssembly.instantiate(Uint8Array.from(atob(wasm), (c) => c.charCodeAt(0))), x = instance.exports; input = new Float32Array(x.memory.buffer, x.input(), WINDOW); output = new Float64Array(x.memory.buffer, x.output(), COUNT); run = x; return true; } catch { return false; } })();
const give = (buf) => input.set(buf.length === WINDOW ? buf : buf.subarray(buf.length - WINDOW));
/** Energy at each semitone, see energies() in chord.js. */
export function energies(buf, rate) { if (!run) return null; give(buf); run.energies(rate); return Array.from(output); }
/** [Hz, clarity] of the newest 4096 samples, both 0 when there is no pitch. */
export function pitch(buf, rate) { if (!run) return null; give(buf); run.pitch(rate); return [output[0], output[1]]; }
