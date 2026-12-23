// Dev helper: take screenshots of a page served by the ONE shared dev server.
//
//   node scripts/dev/shot.mjs <url> <out.png> [options]
//
// Options (all optional):
//   --w=1280 --h=720        viewport size
//   --wait=6000             ms to wait after load before the first shot
//   --keys=KeyV,KeyV        keys to press (comma separated) before the shot
//   --keywait=900           ms to wait after each key press
//   --shots=3 --every=1500  take several shots (out-1.png, out-2.png, ...)
//   --eval="js"             run this JS in the page right before the (first) shot
//   --fps=5000              also measure frames per second for this many ms and print it
//
// The machine is short on memory, so at most TWO browsers may run at once
// (across every agent). This script waits for a free slot before it starts
// and always closes its browser. Never start browsers any other way.
import { mkdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadChromium } from '../e2e/lib/browser.mjs';

const SLOTS = 2;
const STALE_MS = 150000;

const [url, out, ...rest] = process.argv.slice(2);
if (!url || !out) {
  console.error('usage: node scripts/dev/shot.mjs <url> <out.png> [--w= --h= --wait= --keys= --shots= --every= --eval= --fps=]');
  process.exit(2);
}
const opts = Object.fromEntries(rest.map((arg) => {
  const [key, ...value] = arg.replace(/^--/, '').split('=');
  return [key, value.join('=')];
}));
const num = (key, fallback) => (opts[key] !== undefined && opts[key] !== '' ? Number(opts[key]) : fallback);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function acquire() {
  const started = Date.now();
  for (;;) {
    for (let slot = 0; slot < SLOTS; slot += 1) {
      const dir = path.join(tmpdir(), `courtside-shot-slot-${slot}`);
      try {
        await mkdir(dir);
        return dir;
      } catch {
        try {
          const info = await stat(dir);
          if (Date.now() - info.mtimeMs > STALE_MS) await rm(dir, { recursive: true, force: true });
        } catch { /* gone already */ }
      }
    }
    if (Date.now() - started > 600000) throw new Error('waited 10 minutes for a free browser slot');
    await sleep(700);
  }
}

const slot = await acquire();
let browser;
try {
  const chromium = await loadChromium();
  browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: ['--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
  });
  const page = await browser.newPage({ viewport: { width: num('w', 1280), height: num('h', 720) }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 300));
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${String(error?.message || error).slice(0, 300)}`));
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await sleep(num('wait', 6000));
  for (const key of (opts.keys || '').split(',').filter(Boolean)) {
    await page.keyboard.press(key);
    await sleep(num('keywait', 900));
  }
  if (opts.eval) console.log('eval:', JSON.stringify(await page.evaluate(opts.eval)));
  if (opts.fps) {
    const fps = await page.evaluate((ms) => new Promise((resolve) => {
      let frames = 0;
      const t0 = performance.now();
      const step = () => {
        frames += 1;
        if (performance.now() - t0 < ms) requestAnimationFrame(step);
        else resolve(Math.round((frames * 1000) / (performance.now() - t0)));
      };
      requestAnimationFrame(step);
    }), num('fps', 5000));
    console.log('fps:', fps);
  }
  const shots = num('shots', 1);
  await mkdir(path.dirname(path.resolve(out)), { recursive: true });
  for (let i = 0; i < shots; i += 1) {
    const file = shots === 1 ? out : out.replace(/(\.\w+)?$/, `-${i + 1}$1`);
    await page.screenshot({ path: file, type: file.endsWith('.jpg') ? 'jpeg' : 'png', quality: file.endsWith('.jpg') ? 82 : undefined });
    console.log('saved', file);
    if (i < shots - 1) await sleep(num('every', 1500));
  }
  if (errors.length) console.log('console errors:\n  ' + errors.slice(0, 12).join('\n  '));
  else console.log('console errors: none');
} catch (error) {
  console.error('shot failed:', error?.message || error);
  process.exitCode = 1;
} finally {
  await browser?.close().catch(() => {});
  await rm(slot, { recursive: true, force: true });
}
