// Quick probe: does the game screen keep the page responsive?
// Opens the app, jumps straight into a game through the store, then pings the
// page every second and reports frozen periods, crashes and console errors.
//   node scripts/e2e/probe-game.mjs        (dev server on BASE, default http://127.0.0.1:5190)
//   MODE=blitz SECONDS=40 node scripts/e2e/probe-game.mjs
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, loadChromium } from './lib/browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const MODE = process.env.MODE || 'shootaround';
const SECONDS = Number(process.env.SECONDS || 30);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ping = (page, ms = 4000) => Promise.race([
  page.evaluate(() => performance.now()).then(() => true),
  wait(ms).then(() => false),
]).catch(() => false);

const chromium = await loadChromium();
await mkdir(path.join(root, 'screenshots'), { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: !process.env.HEADED, args: ['--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 400)}`));
page.on('crash', () => errors.push('PAGE CRASHED (renderer process died)'));

await page.goto(BASE, { waitUntil: 'load', timeout: 60000 });
await wait(1500);
console.log(`[${new Date().toLocaleTimeString()}] title loaded, starting ${MODE}`);
// Navigate with real clicks (Vite may serve the app its own ?t= copy of store.js).
await page.locator('[data-testid="play"]').click({ timeout: 10000 });
await wait(1200);
await page.locator('[data-testid="pick-legend"]').click({ timeout: 10000 });
await wait(1200);
await page.locator('[data-testid="pick-venue"]').click({ timeout: 10000 });
await wait(1200);
const card = page.locator(`[data-testid="mode-${MODE}"]`);
await card.click({ timeout: 10000 });
await wait(500);
if (await card.isVisible().catch(() => false)) await card.click({ timeout: 5000 }).catch(() => {});
console.log(`[${new Date().toLocaleTimeString()}] clicked into ${MODE}`);
const t0 = Date.now();
let frozenSince = null;
let frozenTotal = 0;
const timeline = [];
while (Date.now() - t0 < SECONDS * 1000) {
  const alive = await ping(page);
  const t = Math.round((Date.now() - t0) / 1000);
  if (!alive) {
    if (frozenSince === null) frozenSince = t;
  } else if (frozenSince !== null) {
    timeline.push(`frozen ${frozenSince}s -> ${t}s`);
    frozenTotal += t - frozenSince;
    frozenSince = null;
  }
  if (t % 5 === 0 && alive) {
    const info = await Promise.race([page.evaluate(() => ({ canvases: document.querySelectorAll('canvas').length, text: document.body.innerText.slice(0, 120).replace(/\s+/g, ' ') })), wait(3000).then(() => null)]).catch(() => null);
    console.log(`[t=${t}s] alive canvases=${info?.canvases} text="${info?.text}"`);
  }
  await wait(1000);
}
if (frozenSince !== null) timeline.push(`frozen ${frozenSince}s -> still frozen at ${SECONDS}s`);
console.log(`frozen periods: ${timeline.length ? timeline.join(', ') : 'none'} (total ~${frozenTotal}s)`);
const fps = await Promise.race([page.evaluate(() => new Promise((resolve) => {
  let frames = 0; const start = performance.now();
  const loop = (now) => { frames += 1; if (now - start < 3000) requestAnimationFrame(loop); else resolve(Math.round(frames / ((now - start) / 1000))); };
  requestAnimationFrame(loop);
})), wait(10000).then(() => 'timeout')]).catch((e) => String(e));
console.log(`fps (3 s): ${fps}`);
await Promise.race([page.screenshot({ path: path.join(root, 'screenshots', `probe-${MODE}.png`) }), wait(15000)]).catch(() => {});
console.log(`errors/warnings (${errors.length}):`);
for (const e of [...new Set(errors)].slice(0, 15)) console.log(`  ${e}`);
await Promise.race([browser.close(), wait(5000)]);
process.exit(0);
