// Real touch gestures (not mouse) on an emulated iPhone with a slowed processor: does the song list follow the finger?
// Usage: node scripts/touch.mjs [url]
import { chromium, devices } from '@playwright/test';
const url = process.argv[2] ?? 'http://127.0.0.1:5280/', b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ ...devices['iPhone 13'], defaultBrowserType: undefined }), p = await c.newPage(), cdp = await c.newCDPSession(p);
await p.goto(url); await p.waitForTimeout(700); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const top = () => p.evaluate(() => Math.round(document.querySelector('#rows').getBoundingClientRect().top));
const swipe = async (y0, y1, ms = 160) => {
  const n = 10, t = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195, y }] }); await t('touchStart', y0);
  for (let i = 1; i <= n; i++) { await t('touchMove', y0 + ((y1 - y0) * i) / n); await p.waitForTimeout(ms / n); } await p.waitForTimeout(60); const during = await top(); await t('touchEnd'); await p.waitForTimeout(900); return { during, after: await top() };
};
await p.evaluate(() => { window.gaps = []; let l = performance.now(); (function f(t) { window.gaps.push(t - l); l = t; requestAnimationFrame(f); })(l); });
console.log('start', await top()); for (const [name, a, z] of [['swipe up 200', 530, 330], ['swipe up again', 530, 330], ['swipe up third', 530, 330], ['swipe down 200', 330, 530], ['swipe down again', 330, 530], ['swipe down third', 330, 530]]) console.log(name, JSON.stringify(await swipe(a, z)));
const g = (await p.evaluate(() => window.gaps)).slice(2).sort((x, y) => x - y); console.log('frame ms: median', g[g.length >> 1].toFixed(1), '95%', g[Math.floor(g.length * 0.95)].toFixed(1), 'worst', g.at(-1).toFixed(1));
await b.close();
