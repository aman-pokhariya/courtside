// Shared helpers for the e2e scripts.
//
// Browser slots: the dev machine is short on memory, so every script (and
// scripts/dev/shot.mjs) shares TWO browser slots. A slot is a folder
// `courtside-shot-slot-N` in the OS temp dir, created atomically with mkdir.
// While a script holds a slot it touches the folder every 20 s, so other
// scripts never mistake a long run for a stale (crashed) one.
import { mkdir, rm, stat, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export const BASE = (process.env.BASE || 'http://127.0.0.1:5190').replace(/\/$/, '');
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const SLOTS = 2;
const STALE_MS = 150000;

export async function loadChromium() {
  const candidates = [process.env.PLAYWRIGHT_CORE, 'playwright-core'].filter(Boolean);
  for (const candidate of candidates) {
    try {
      const spec = /^[a-z]:[\\/]|^\//i.test(candidate) ? pathToFileURL(candidate).href : candidate;
      const mod = await import(spec);
      const chromium = mod.chromium ?? mod.default?.chromium;
      if (chromium) return chromium;
    } catch { /* try the next one */ }
  }
  throw new Error('playwright-core not found. Install it with: npm i -D playwright-core  (or set PLAYWRIGHT_CORE)');
}

async function acquireSlot() {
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
        } catch { /* already gone */ }
      }
    }
    if (Date.now() - started > 15 * 60000) throw new Error('waited 15 minutes for a free browser slot');
    await sleep(800);
  }
}

// Opens Edge in a free slot. Call close() when done (closes + frees the slot).
export async function openBrowser({ args = [] } = {}) {
  const slot = await acquireSlot();
  const heartbeat = setInterval(() => {
    const now = new Date();
    utimes(slot, now, now).catch(() => {});
  }, 20000);
  let browser;
  const close = async () => {
    clearInterval(heartbeat);
    if (browser) await Promise.race([browser.close().catch(() => {}), sleep(8000)]);
    await rm(slot, { recursive: true, force: true });
  };
  try {
    const chromium = await loadChromium();
    const launchArgs = ['--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', ...args];
    if (process.env.GPU === 'swiftshader') launchArgs.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader');
    browser = await chromium.launch({ channel: 'msedge', headless: !process.env.HEADED, args: launchArgs });
  } catch (error) {
    await close();
    throw error;
  }
  return { browser, close };
}

// Runs fn(browser) with a slot held; always closes the browser and frees the slot.
export async function withBrowser(fn, options) {
  const { browser, close } = await openBrowser(options);
  try {
    return await fn(browser);
  } finally {
    await close();
  }
}

// Installs window.__appModule(file): imports the SAME module instance the app
// uses. After hot updates Vite serves e.g. "store.js?t=123" to the app, which
// is a different copy from a plain import('/src/game/state/store.js').
export const INSTALL_APP_MODULE = () => {
  window.__appModule = (file) => {
    const urls = performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => name.includes(file));
    return import(urls.at(-1) ?? file);
  };
};

// page.evaluate that gives up instead of hanging on a frozen page.
export function evaluate(page, fn, arg, ms = 10000) {
  return Promise.race([
    page.evaluate(fn, arg),
    sleep(ms).then(() => { throw new Error(`page did not answer within ${ms} ms (frozen?)`); }),
  ]);
}

export async function measureFps(page, ms = 4000) {
  return evaluate(page, (duration) => new Promise((resolve) => {
    let frames = 0;
    let worst = 0;
    let last = performance.now();
    const start = last;
    function frame(now) {
      frames += 1;
      worst = Math.max(worst, now - last);
      last = now;
      if (now - start < duration) requestAnimationFrame(frame);
      else resolve({ fps: Math.round((frames / ((now - start) / 1000)) * 10) / 10, worstFrameMs: Math.round(worst) });
    }
    requestAnimationFrame(frame);
  }), ms, ms + 10000).catch((error) => ({ fps: null, error: error.message }));
}

// Records console errors/warnings, page errors, failed requests and HTTP >= 400.
export function watchPage(page) {
  const log = { errors: [], warnings: [], pageErrors: [], failedRequests: [], badResponses: [], crashed: false };
  page.on('console', (message) => {
    const text = message.text().slice(0, 400);
    if (message.type() === 'error') log.errors.push(text);
    else if (message.type() === 'warning') log.warnings.push(text);
  });
  page.on('pageerror', (error) => log.pageErrors.push(String(error?.stack || error).slice(0, 600)));
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? '';
    // Aborted requests happen normally when a page is closed or navigated.
    if (!/ERR_ABORTED/.test(reason)) log.failedRequests.push(`${request.url()} ${reason}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) log.badResponses.push(`${response.status()} ${response.url()}`);
  });
  page.on('crash', () => { log.crashed = true; });
  return log;
}

// Hide every HUD / overlay layer of the game screen, leaving only the 3D canvas.
export const HIDE_HUD = () => {
  const canvas = document.querySelector('canvas');
  if (!canvas) return false;
  let root = canvas;
  while (root.parentElement && root.parentElement.tagName !== 'MAIN' && root.parentElement !== document.body) root = root.parentElement;
  const keep = [...root.children].find((child) => child.contains(canvas));
  for (const child of root.children) if (child !== keep) child.style.visibility = 'hidden';
  return true;
};

// Venues used by the game, read from the registry (plain ESM; the lazy
// imports inside it are never evaluated in Node).
export async function loadVenues() {
  const { VENUES } = await import(pathToFileURL(path.join(ROOT, 'src/game/venues/registry.js')).href);
  return VENUES;
}
