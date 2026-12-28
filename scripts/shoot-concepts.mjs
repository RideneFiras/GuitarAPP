// Screenshots every concept screen, then one contact sheet per concept and size.
// Usage: node scripts/shoot-concepts.mjs <outDir>   (dev server must run on 5280)
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'docs/design/concepts';
mkdirSync(out, { recursive: true });
const sizes = { phone: [390, 844], small: [360, 800], desktop: [1440, 900] };
const screens = ['home', 'songs', 'tuner', 'play'];
let browser;
try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ channel: 'chrome' }); }
const errors = [];

await Promise.all(Object.entries(sizes).map(async ([size, [width, height]]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: size === 'desktop' ? 1 : 2 });
  page.on('pageerror', (e) => errors.push(`${size}: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`${size}: failed ${r.url()}`));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${size}: ${r.status()} ${r.url()}`));
  for (const c of ['a', 'b', 'c']) {
    const shots = [];
    for (const s of screens) {
      await page.goto(`http://127.0.0.1:5280/concepts/${c}.html?s=${s}&still`);
      await page.evaluate(() => document.fonts.ready);
      const path = join(out, `${c}-${s}-${size}.png`);
      await page.screenshot({ path });
      shots.push(readFileSync(path).toString('base64'));
    }
    const sheet = await browser.newPage({ viewport: { width: size === 'desktop' ? 1480 : 1640, height: 200 } });
    const w = size === 'desktop' ? 720 : 390;
    await sheet.setContent(`<body style="margin:12px;background:#888;display:flex;flex-wrap:wrap;gap:12px">${shots.map((b) => `<img width="${w}" src="data:image/png;base64,${b}">`).join('')}`);
    await sheet.screenshot({ path: join(out, `sheet-${c}-${size}.png`), fullPage: true });
    await sheet.close();
  }
}));
await browser.close();
console.log(errors.length ? [...new Set(errors)].join('\n') : 'no page errors');
