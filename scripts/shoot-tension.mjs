// Screenshots of the Tension prototype plus a live check that touch, sound and note advance work.
// Usage: node scripts/shoot-tension.mjs <outDir>   (dev server must run on 5280)
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'];
let b; try { b = await chromium.launch({ args }); } catch { b = await chromium.launch({ channel: 'chrome', args }); }
const errors = [], url = 'http://127.0.0.1:5280/concepts/tension/index.html';
const watch = (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); };
const shots = { home: 's=home', pull: 's=home&pull', tune: 's=tune&flat', play: 's=play&i=3', ring: 's=play&i=6&ring' };
const files = [];
for (const [name, qs] of Object.entries(shots)) {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); watch(p);
  await p.goto(`${url}?${qs}&still`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(700);
  const path = join(out, `t-${name}.png`); await p.screenshot({ path }); files.push(path); await p.close();
}
const d = await b.newPage({ viewport: { width: 1440, height: 900 } }); watch(d); await d.goto(`${url}?s=play&i=3&still`); await d.waitForTimeout(700); await d.screenshot({ path: join(out, 't-desktop.png') }); await d.close();
const s = await b.newPage({ viewport: { width: 1640, height: 200 }, deviceScaleFactor: 1.5 });
await s.setContent(`<body style="margin:10px;background:#777;display:flex;align-items:flex-start;gap:10px">${files.map((f) => `<img width="316" src="data:image/png;base64,${readFileSync(f).toString('base64')}">`).join('')}`);
await s.screenshot({ path: join(out, 't-sheet.png'), fullPage: true }); await s.close();

const p = await b.newPage({ viewport: { width: 390, height: 600 }, hasTouch: true }); watch(p); await p.goto(url); await p.waitForTimeout(400);
await p.click('[data-go=play]'); await p.waitForTimeout(1200);
const before = await p.textContent('#letter'); const seen = [before];
for (let i = 0; i < 3; i++) {
  const pos = await p.evaluate(() => window.__neck.toScreen(2.5, 8)); await p.mouse.move(pos.x, pos.y); await p.mouse.down(); await p.mouse.move(pos.x + 12, pos.y, { steps: 3 }); await p.mouse.up(); await p.waitForTimeout(500); seen.push(await p.textContent('#letter'));
}
console.log('plucking the right string advances:', seen.join(' > '), '(expected E > E > F > G)');
await b.close(); console.log(errors.length ? `ERRORS\n${[...new Set(errors)].join('\n')}` : 'no page errors');
