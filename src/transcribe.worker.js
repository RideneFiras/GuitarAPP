import { transcribe } from './transcribe.js';
onmessage = (e) => { try { postMessage({ ok: transcribe(e.data) }); } catch (err) { postMessage({ error: String(err) }); } };
