// Real touch gestures (not mouse) on an emulated iPhone with a slowed processor: does the song list follow the finger?
// Usage: node scripts/touch.mjs [url]
import { chromium, devices } from '@playwright/test';
const url = process.argv[2] ?? 'http://127.0.0.1:5280/', b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }), p = await c.newPage(), cdp = await c.newCDPSession(p);
// A long Spotify library, so the list that is loaded later is swiped too.
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization' }; await p.addInitScript(() => localStorage.setItem('again-spotify', JSON.stringify({ access: 'x', refresh: 'y', until: Date.now() + 3e6 })));
await p.route('https://api.spotify.com/**', async (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); const u = new URL(r.request().url()), from = +(u.searchParams.get('offset') ?? 0), lists = u.pathname.endsWith('/playlists'); await new Promise((f) => setTimeout(f, 500));
  const items = Array.from({ length: 50 }, (_, i) => (lists ? { id: 'PL' + (from + i), name: `List ${from + i}`, images: [], items: { total: 120 } } : { item: { id: 't' + (from + i), type: 'track', name: `Song ${from + i}`, artists: [{ name: 'Someone' }], album: { images: [] } } })); return r.fulfill({ headers: cors, json: { items, next: from < 100 ? `https://api.spotify.com${u.pathname}?limit=50&offset=${from + 50}` : null } }); });
await p.goto(url); await p.waitForTimeout(700); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); let bad = 0;
const y = () => p.evaluate(() => Math.round(document.querySelector('.card').getBoundingClientRect().top));
const swipe = async (a, z, ms = 140) => { const n = 10, t = (type, v) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y: v }] }), from = await y(); await t('touchStart', a); for (let i = 1; i <= n; i++) { await t('touchMove', a + ((z - a) * i) / n); await p.waitForTimeout(ms / n); } await p.waitForTimeout(60); const during = (await y()) - from; await t('touchEnd'); await p.waitForTimeout(700); return { during, after: (await y()) - from }; };
async function test(name) {
  await p.evaluate(() => { window.gaps = []; let l = performance.now(); const id = (window.run = {}); (function f(t) { if (window.run !== id) return; window.gaps.push(t - l); l = t; requestAnimationFrame(f); })(l); });
  const up = [await swipe(530, 330), await swipe(530, 330)], down = await swipe(330, 480), g = (await p.evaluate(() => window.gaps)).slice(2).sort((a, b) => a - b), good = up.every((s) => s.during < -140) && down.during > 90; if (!good) bad++;
  console.log(good ? 'pass' : 'FAIL', name, JSON.stringify([...up, down]), 'frame ms: median', g[g.length >> 1].toFixed(1), '95%', g[Math.floor(g.length * 0.95)].toFixed(1), 'worst', g.at(-1).toFixed(1));
}
const end = async (name, sel) => { await p.evaluate(() => { const s = document.querySelector('#sheet'); s.scrollTop = s.scrollHeight; }); await p.waitForTimeout(400); const seen = await p.evaluate((q) => { const r = [...document.querySelectorAll(q)].at(-1).getBoundingClientRect(); return r.bottom <= document.querySelector('.tabs').getBoundingClientRect().top; }, sel); if (!seen) bad++; console.log(seen ? 'pass' : 'FAIL', name, await p.locator(sel).count()); };
await test('song list'); await p.evaluate(() => { document.querySelector('#sheet').scrollTop = 0; }); await p.tap('[data-add]'); await p.waitForSelector('[data-playlist]'); await test('Spotify playlists, while more load'); await p.waitForTimeout(1200); await end('last playlist can be reached', '[data-playlist]');
await p.evaluate(() => document.querySelector('[data-playlist=PL100]').click()); await p.waitForSelector('[data-track]'); await test('songs of a playlist, while more load'); await p.waitForTimeout(1200); await end('last song can be reached', '[data-track]');
await p.evaluate(() => document.querySelector('[data-list]').click()); await p.waitForTimeout(700); const back = await y(); if (back > -3000) bad++; console.log(back > -3000 ? 'FAIL' : 'pass', 'going back keeps the place', back);
await b.close(); process.exit(bad ? 1 : 0);
