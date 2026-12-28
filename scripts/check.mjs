// Drives the app in a phone-sized browser, checks behaviour and saves screenshots.
// Usage: node scripts/check.mjs <outDir> [url]
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pluckSamples } from '../src/string.js';
import { CHORDS } from '../src/songs.js';
const out = process.argv[2] ?? 'shots', url = process.argv[3] ?? 'http://127.0.0.1:5280/'; mkdirSync(out, { recursive: true });
// A "recording" for the microphone: 1.5 s of quiet, then one strum every 1.8 s, with a wrong chord in third place.
const take = ['Am', 'C', 'G', 'D', 'F'], SR = 48000, tape = new Float32Array(SR * 12), wav = resolve(out, 'take.wav');
take.forEach((c, n) => CHORDS[c].frets.forEach((f, i) => f !== null && pluckSamples([40, 45, 50, 55, 59, 64][i] + f, SR, 1.6).forEach((v, k) => { const at = Math.round((1.5 + n * 1.8 + i * 0.012) * SR) + k; if (at < tape.length) tape[at] += v * 0.16; })));
{ const h = Buffer.alloc(44 + tape.length * 2); h.write('RIFF', 0); h.writeUInt32LE(36 + tape.length * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(tape.length * 2, 40); tape.forEach((v, i) => h.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32767, 44 + i * 2)); writeFileSync(wav, h); }
const args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`];
let b; try { b = await chromium.launch({ args }); } catch { b = await chromium.launch({ channel: 'chrome', args }); }
const g = await b.newPage(); console.log('graphics:', await g.evaluate(() => { const l = document.createElement('canvas').getContext('webgl2'); return l.getParameter(l.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? l.RENDERER); })); await g.close();
const bad = [], ok = (name, got, want = true) => { const p = JSON.stringify(got) === JSON.stringify(want); console.log(p ? 'pass' : 'FAIL', name, p ? '' : `got ${JSON.stringify(got)}`); if (!p) bad.push(name); };
const phone = async (w = 390, h = 844, scale = 1) => { const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: true }); p.setDefaultTimeout(6000); p.on('pageerror', (e) => ok('no page error', e.message)); p.on('response', (r) => r.status() >= 400 && ok('no failed request', r.url())); await p.goto(url); await p.waitForTimeout(500); return p; };
const calm = (p) => p.waitForFunction(() => { const { neck: n, sheet: s } = window.__app; return s.y === s.stops[s.at] && ['x', 'v', 'w'].every((k) => Math.abs(n.cam[k] - n.to[k]) < 0.03); });
const mode = (p) => p.evaluate(() => document.body.dataset.mode), text = (p, s) => p.textContent(s);
const pluck = async (p, n, v = 8) => { const q = await p.evaluate((n) => window.__app.neck.toScreen(3.5 - n[0], n[1]), [n, v]); await p.mouse.move(q.x, q.y); await p.mouse.down(); await p.mouse.move(q.x + 10, q.y, { steps: 2 }); await p.mouse.up(); await p.waitForTimeout(650); };
const files = [], shot = async (p, n) => { const f = join(out, `${n}.png`); await p.screenshot({ path: f }); files.push([n, f]); };

for (const run of [
  async () => { // melody by touch, resume, leaving
    const p = await phone(); await shot(p, '1-songs'); await p.click('[data-song=ode]'); await calm(p); await p.waitForTimeout(250); await shot(p, '2-song'); await p.click('[data-play]'); await calm(p); await p.waitForTimeout(250);
    const seen = [await text(p, '#letter')]; for (let i = 0; i < 3; i++) { await pluck(p, 1); seen.push(await text(p, '#letter')); } ok('right string advances the melody', seen, ['E', 'E', 'F', 'G']);
    await pluck(p, 4); ok('wrong string does not advance', await text(p, '#letter'), 'G'); await p.waitForTimeout(500); await shot(p, '3-notes');
    await p.click('#back'); await p.waitForTimeout(500); ok('close returns to songs', await mode(p), 'songs'); await p.reload(); await p.waitForTimeout(600); ok('progress is remembered', await p.locator('[data-resume]').count(), 1);
    await p.click('[data-resume]'); await calm(p); await p.waitForTimeout(250); ok('resume continues at the same note', await text(p, '#letter'), 'G');
  },
  async () => { // account: signed out, request to Google, refused sign-in
    const p = await phone(320, 568); await p.click('#me'); await calm(p); await p.waitForTimeout(250); await shot(p, '7-account'); const [btn, tabs] = await Promise.all(['[data-signin]', '.tabs'].map((s) => p.locator(s).boundingBox())); ok('sign-in button is above the tab bar', btn.y + btn.height <= tabs.y);
    let asked; await p.route('https://accounts.google.com/**', (r) => { asked = new URL(r.request().url()).searchParams; return r.fulfill({ body: 'google', contentType: 'text/html' }); }); await p.click('[data-signin]'); await p.waitForURL(/accounts\.google/);
    ok('sign-in asks Google for an identity token', [asked.get('response_type'), asked.get('redirect_uri'), asked.get('nonce').length], ['id_token', new URL(url).origin + '/', 64]);
    await p.goto(url + '#id_token=forged&state=wrong'); await p.waitForTimeout(500); ok('a sign-in this device did not start is refused', await text(p, '.note'), 'Signing in did not work. Try again.'); ok('the token is removed from the address', await p.evaluate(() => location.hash), '');
  },
  async () => { // chords by strumming, sheet gestures
    const p = await phone(); await p.mouse.move(195, 408); await p.mouse.down(); await p.mouse.move(195, 120, { steps: 6 }); await p.mouse.up(); await calm(p); await p.waitForTimeout(250); ok('sheet drags to full height', await p.evaluate(() => window.__app.sheet.at), 'full'); await shot(p, '4-list');
    await p.click('[data-song=rising]'); await calm(p); await p.waitForTimeout(250); ok('tap opens the song', await text(p, '#detail h2'), 'House of the Rising Sun'); await p.click('[data-play]'); await calm(p); await p.waitForTimeout(250); await shot(p, '5-chords');
    ok('chord name does not cover the text', await p.evaluate(() => document.querySelector('#letter').getBoundingClientRect().right <= document.querySelector('.say').getBoundingClientRect().left && document.querySelector('#letter').scrollWidth <= document.querySelector('#letter').clientWidth + 1)); ok('first chord', await text(p, '#letter'), 'Am'); const a = await p.evaluate(() => window.__app.neck.toScreen(-3.1, 8.6)), z = await p.evaluate(() => window.__app.neck.toScreen(3, 8.6));
    await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(z.x, z.y, { steps: 10 }); await p.mouse.up(); await calm(p); await p.waitForTimeout(250); ok('a strum advances the chord', await text(p, '#letter'), 'C');
  },
  async () => { // tuner and microphone
    const p = await phone(); await p.click('[data-tab=tune]'); await calm(p); await p.waitForTimeout(250); await shot(p, '6-tuner'); await pluck(p, 3, 4); ok('touching a string selects it', await text(p, '#letter'), 'G');
    await p.click('#mic'); await calm(p); await p.waitForTimeout(250); ok('microphone starts', await text(p, '#mic span'), 'Listening');
  },
  async () => { // chords heard through the microphone; a wrong one must not count
    const p = await phone(); await p.click('[data-tab=songs]'); await calm(p); await p.click('[data-song=rising]'); await calm(p); await p.waitForTimeout(250); await p.click('[data-play]'); await calm(p);
    await p.evaluate(() => { window.seen = [document.querySelector('#letter').textContent]; new MutationObserver(() => { const t = document.querySelector('#letter').textContent; if (t !== window.seen.at(-1)) window.seen.push(t); }).observe(document.querySelector('#letter'), { childList: true, characterData: true, subtree: true }); });
    await p.click('#mic'); await p.waitForTimeout(11000); ok('played chords advance the song, a wrong one does not', await p.evaluate(() => window.seen), ['Am', 'C', 'D', 'F', 'Am']);
  },
  async () => { // small phone: nothing cut off sideways
    const p = await phone(360, 640); await p.click('[data-song=grace]'); await calm(p); await p.waitForTimeout(250); const box = await p.locator('[data-play]').boundingBox(), tabs = await p.locator('.tabs').boundingBox(); ok('Play is above the tab bar on a small phone', box.y + box.height <= tabs.y);
    await p.click('[data-play]'); await calm(p); await p.waitForTimeout(250); ok('panel text fits', await p.evaluate(() => { const a = document.querySelector('.say').getBoundingClientRect(), c = document.querySelector('#then').getBoundingClientRect(); return a.right <= c.left && c.right <= innerWidth; }));
  },
]) { try { await run(); } catch (e) { ok('flow completes', e.message.split('\n')[0]); } for (const c of b.contexts()) await c.close(); }
files.sort(); const s = await b.newPage({ viewport: { width: 1640, height: 200 }, deviceScaleFactor: 1.4 });
await s.setContent(`<body style="margin:10px;background:#777;display:flex;align-items:flex-start;gap:10px">${files.map(([, f]) => `<img width="262" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}`); await s.screenshot({ path: join(out, 'sheet.png'), fullPage: true });
if (process.argv.includes('--icons')) for (const [n, z] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) { const i = await b.newPage({ viewport: { width: z, height: z } }); await i.setContent(`<body style="margin:0"><img style="display:block" width="${z}" src="data:image/svg+xml;base64,${readFileSync('public/icon.svg').toString('base64')}">`); await i.waitForTimeout(100); writeFileSync(`public/${n}.png`, await i.screenshot()); }
await b.close(); console.log(bad.length ? `${bad.length} FAILED` : 'all passed'); process.exit(bad.length ? 1 : 0);
