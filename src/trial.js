// Test mode, off unless switched on: records the microphone and writes down what the app thought it heard.
const KEY = 'again-test', LIMIT = 8000, LONGEST = 10 * 60 * 1000;
export const on = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export function turn(value) { value ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); if (!value) { stop(); waiting.length = 0; } }
let run = null; export const waiting = []; // finished recordings not sent yet: { name, log, audio }
let changed = () => {}; export const onChange = (f) => { changed = f; };

export function log(what, data = {}) { if (run && run.log.length < LIMIT) run.log.push({ t: Math.round(performance.now() - run.from), what, ...data }); }
/** Called with the microphone's stream when listening starts. */
export function begin(stream, info) {
  if (!on() || run) return; const mine = (run = { from: performance.now(), log: [], parts: [] });
  log('start', { at: new Date().toISOString(), device: navigator.userAgent, screen: `${innerWidth}x${innerHeight}`, mic: stream.getAudioTracks()[0]?.getSettings?.(), ...info });
  try {
    const type = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t)); mine.rec = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 160000 });
    mine.rec.ondataavailable = (e) => e.data.size && mine.parts.push(e.data); mine.rec.onstart = () => (mine.log.push({ t: Math.round(performance.now() - mine.from), what: 'recording' })); mine.rec.onstop = () => finish(mine); mine.rec.start(2000); mine.timer = setTimeout(stop, LONGEST);
  } catch (e) { log('no recording', { why: String(e) }); mine.rec = null; }
}
/** Must run before the stream's tracks are stopped, so the last seconds are kept. */
export function stop() { if (!run) return; const mine = run; log('stop'); run = null; clearTimeout(mine.timer); mine.rec && mine.rec.state !== 'inactive' ? mine.rec.stop() : finish(mine); }
function finish(mine) {
  if (mine.done || !on()) return; mine.done = true; if (run === mine) run = null; const type = (mine.rec?.mimeType ?? '').split(';')[0], name = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  waiting.push({ name, log: new Blob([JSON.stringify(mine.log)], { type: 'application/json' }), audio: mine.parts.length ? new Blob(mine.parts, { type }) : null, ext: type === 'audio/mp4' ? 'm4a' : 'webm' }); changed();
}
export const files = (w) => [['json', w.log], ...(w.audio ? [[w.ext, w.audio]] : [])].map(([ext, b]) => new File([b], `${w.name}.${ext}`, { type: b.type }));
export function sent(w) { const i = waiting.indexOf(w); if (i >= 0) waiting.splice(i, 1); }
globalThis.addEventListener?.('error', (e) => log('error', { why: e.message })); globalThis.addEventListener?.('unhandledrejection', (e) => log('error', { why: String(e.reason) }));
