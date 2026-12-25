// End-to-end smoke test for Courtside Legends.
//
// It opens the game in Microsoft Edge (through Playwright), clicks through
// title -> character select -> venue select -> mode select -> game, moves the player, shoots,
// pauses, measures FPS, restarts the game a few times to look for memory
// leaks, and saves screenshots to ./screenshots/.
//
// Run it (with the dev server already running):
//   npx vite --port 5190 --strictPort --host 127.0.0.1   (terminal 1)
//   node scripts/e2e/smoke.mjs                            (terminal 2)
//
// The browser runs in one of the two shared browser slots (lib/browser.mjs),
// so it waits if two other browsers are already open (low-memory machine).
//
// Environment variables (all optional):
//   BASE=http://127.0.0.1:5190   which server to test
//   HEADED=1                     show the browser window
//   GPU=swiftshader              force software WebGL (if headless WebGL fails)
//   PLAYWRIGHT_CORE=<path>       where playwright-core is installed
//                                (default: the copy in node_modules)
//   QUICK=1                      skip the restart / memory loop

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BASE as DEFAULT_BASE, INSTALL_APP_MODULE, loadVenues, openBrowser } from './lib/browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const shotsDir = path.join(root, 'screenshots');
const BASE = DEFAULT_BASE;
let closeBrowser = null;

const report = {
  base: BASE,
  startedAt: new Date().toISOString(),
  steps: [],
  missing: [],
  consoleErrors: [],
  consoleWarnings: [],
  pageErrors: [],
  failedRequests: [],
  fps: null,
  heap: [],
  events: {},
  notes: [],
};

function log(step, ok, detail = '') {
  report.steps.push({ step, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? `  -  ${detail}` : ''}`);
}
function missing(what) {
  report.missing.push(what);
  console.log(`MISS  ${what}`);
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// page.evaluate has no timeout of its own: if the game freezes the page we
// want a FAIL line, not a run that hangs forever.
function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms} ms: ${label} (page main thread frozen?)`)), ms)),
  ]);
}

async function shot(page, name) {
  try {
    await page.screenshot({ path: path.join(shotsDir, `${name}.png`) });
  } catch (error) {
    report.notes.push(`screenshot ${name} failed: ${error.message}`);
  }
}

// Read the app's own modules through Vite (same URL = same module instance).
async function storeState(page) {
  return withTimeout(page.evaluate(async () => {
    try {
      const { store } = await window.__appModule('/src/game/state/store.js');
      const s = store.get();
      return { screen: s.screen, characterId: s.characterId, venueId: s.venueId, modeId: s.modeId, session: s.session };
    } catch (error) {
      return { error: String(error) };
    }
  }), 10000, 'storeState').catch((error) => ({ error: String(error.message) }));
}
async function livePlayer(page) {
  return withTimeout(page.evaluate(async () => {
    try {
      const { live } = await window.__appModule('/src/game/state/live.js');
      return {
        x: live.player.position.x, z: live.player.position.z, speed: live.player.speed,
        ballInFlight: live.ball.inFlight, ballHeld: live.ball.held, onFire: live.ball.onFire,
      };
    } catch (error) {
      return { error: String(error) };
    }
  }), 10000, 'livePlayer').catch((error) => ({ error: String(error.message) }));
}
async function forceScreen(page, screen, modeId) {
  return page.evaluate(async ({ screen, modeId }) => {
    const { store } = await window.__appModule('/src/game/state/store.js');
    if (screen === 'game') store.startGame(modeId || 'shootaround');
    else store.setScreen(screen);
  }, { screen, modeId });
}

// Click the first visible button whose text matches one of the patterns.
async function clickButton(page, patterns, label) {
  for (const pattern of patterns) {
    const locator = page.getByRole('button', { name: pattern });
    const count = await locator.count().catch(() => 0);
    for (let i = 0; i < count; i += 1) {
      const button = locator.nth(i);
      if (await button.isVisible().catch(() => false) && await button.isEnabled().catch(() => false)) {
        const text = (await button.innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
        await button.click({ timeout: 3000 }).catch(() => {});
        log(`click ${label}`, true, `"${text.slice(0, 60)}"`);
        return true;
      }
    }
  }
  return false;
}

async function waitForScreen(page, screen, timeout = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const state = await storeState(page);
    if (state.screen === screen) return true;
    await wait(150);
  }
  return false;
}

async function measureFps(page, seconds = 5) {
  return withTimeout(page.evaluate((seconds) => new Promise((resolve) => {
    let frames = 0;
    let worst = 0;
    let last = performance.now();
    const start = last;
    function frame(now) {
      frames += 1;
      worst = Math.max(worst, now - last);
      last = now;
      if (now - start < seconds * 1000) requestAnimationFrame(frame);
      else resolve({ fps: Math.round((frames / ((now - start) / 1000)) * 10) / 10, worstFrameMs: Math.round(worst) });
    }
    requestAnimationFrame(frame);
  }), seconds), seconds * 1000 + 15000, 'measureFps').catch((error) => ({ error: String(error.message) }));
}

async function heap(page, label) {
  const value = await page.evaluate(() => {
    if (typeof window.gc === 'function') window.gc();
    const m = performance.memory;
    return m ? { usedMB: Math.round(m.usedJSHeapSize / 1048576 * 10) / 10 } : null;
  });
  const canvases = await page.locator('canvas').count();
  report.heap.push({ label, ...value, canvases });
  return value;
}

async function webglInfo(page) {
  return withTimeout(page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return { canvas: false };
    // Asking for the same context type returns the existing one.
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { canvas: true, gl: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      canvas: true,
      gl: true,
      lost: gl.isContextLost(),
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      size: `${canvas.width}x${canvas.height}`,
    };
  }), 10000, 'webglInfo').catch((error) => ({ error: String(error.message) }));
}

async function subscribeEvents(page) {
  await page.evaluate(async () => {
    const { gameEvents } = await window.__appModule('/src/game/state/events.js');
    window.__eventCounts = {};
    const types = ['shot:charge', 'shot:release', 'shot:result', 'rim:hit', 'backboard:hit', 'ball:bounce', 'net:swish', 'dunk',
      'fire:start', 'fire:end', 'celebrate', 'game:countdown', 'game:start', 'game:tick', 'game:buzzer', 'game:over', 'crowd:hype'];
    window.__eventUnsubs?.forEach((off) => off());
    window.__eventUnsubs = types.map((type) => gameEvents.on(type, () => {
      window.__eventCounts[type] = (window.__eventCounts[type] || 0) + 1;
    }));
  }).catch((error) => report.notes.push(`event subscribe failed: ${error.message}`));
}

async function main() {
  await mkdir(shotsDir, { recursive: true });
  const opened = await openBrowser({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=user-gesture-required'] });
  closeBrowser = opened.close;
  const { browser } = opened;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  // window.__appModule(file): the app's own copy of a module (see lib/browser.mjs).
  await context.addInitScript(INSTALL_APP_MODULE);
  const page = await context.newPage();

  page.on('console', (message) => {
    const entry = { type: message.type(), text: message.text().slice(0, 400) };
    if (entry.type === 'error') report.consoleErrors.push(entry.text);
    else if (entry.type === 'warning') report.consoleWarnings.push(entry.text);
  });
  page.on('pageerror', (error) => report.pageErrors.push(String(error?.stack || error).slice(0, 600)));
  page.on('requestfailed', (request) => report.failedRequests.push(`${request.url()} ${request.failure()?.errorText ?? ''}`));

  // ---------- 1. Title ----------
  const response = await page.goto(BASE, { waitUntil: 'load', timeout: 30000 });
  log('load title page', Boolean(response?.ok()), `HTTP ${response?.status()}`);
  await wait(1500);
  await shot(page, '01-title');
  let state = await storeState(page);
  log('store reachable via Vite', !state.error, JSON.stringify(state));

  if (!(await clickButton(page, [/^play/i, /play now/i, /start/i, /tip off/i, /enter/i, /select/i, /→/], 'title -> select'))) {
    missing('title screen: no Play/Start button');
    await page.keyboard.press('Enter');
  }
  if (!(await waitForScreen(page, 'select', 4000))) {
    missing('title -> select navigation (forced via store)');
    await forceScreen(page, 'select');
    await waitForScreen(page, 'select', 3000);
  }
  await wait(1200);
  await shot(page, '02-select');

  // ---------- 2. Character select: cycle every legend ----------
  let roster = [];
  try {
    ({ ROSTER: roster } = await import(pathToFileURL(path.join(root, 'src/game/characters/roster.js')).href));
  } catch (error) {
    report.notes.push(`roster import failed: ${error.message}`);
  }
  const picked = [];
  for (const player of roster) {
    const name = player.name.split(' ').pop().replace(/[^a-z']/gi, '');
    const candidates = [
      page.locator(`[data-testid="legend-${player.id}"]`),
      page.locator(`[data-testid="character-${player.id}"]`),
      page.getByRole('button', { name: new RegExp(name, 'i') }),
      page.getByText(new RegExp(name, 'i')),
    ];
    let clicked = false;
    for (const locator of candidates) {
      if (await locator.count().catch(() => 0)) {
        const first = locator.first();
        if (await first.isVisible().catch(() => false)) {
          await first.click({ timeout: 2000 }).catch(() => {});
          clicked = true;
          break;
        }
      }
    }
    await wait(350);
    const after = await storeState(page);
    // A click previews the legend (the button turns into "Play as <name>");
    // the store only changes when that button is pressed.
    const pickText = (await page.locator('[data-testid="pick-legend"]').innerText().catch(() => '')).trim();
    const previewed = Boolean(player.shortName) && pickText.toLowerCase().includes(player.shortName.toLowerCase());
    const ok = clicked && (previewed || after.characterId === player.id);
    picked.push({ id: player.id, clicked, previewed, selected: after.characterId });
    if (!clicked) missing(`select card for ${player.id}`);
    else log(`select ${player.id}`, ok, ok ? pickText : `pick button says "${pickText}"`);
  }
  if (roster.length) await shot(page, '03-select-last');
  // Keyboard cycling (ArrowRight) as a bonus check.
  const pickLegend = page.locator('[data-testid="pick-legend"]');
  const beforeArrow = (await pickLegend.innerText().catch(() => '')).trim();
  await page.keyboard.press('ArrowRight');
  await wait(300);
  const afterArrow = (await pickLegend.innerText().catch(() => '')).trim();
  report.notes.push(`ArrowRight on select screen: ${beforeArrow} -> ${afterArrow}`);

  // Pick Curry for the game if available.
  const curry = page.locator('[data-testid="legend-curry"]');
  if (await curry.count().catch(() => 0)) await curry.first().click().catch(() => {});
  if (!(await clickButton(page, [/^play as/i, /^select/i, /confirm/i, /choose/i, /lock in/i, /continue/i, /next/i, /→/], 'select -> venue'))) {
    missing('character select: no Select/Continue button');
  }
  if (!(await waitForScreen(page, 'venue', 4000))) {
    missing('select -> venue navigation (forced via store)');
    await forceScreen(page, 'venue');
    await waitForScreen(page, 'venue', 3000);
  }
  await wait(1000);
  await shot(page, '03b-venues');

  // ---------- 2b. Venue select ----------
  let venues = [];
  try { venues = await loadVenues(); } catch (error) { report.notes.push(`venue registry import failed: ${error.message}`); }
  const cardCount = await page.locator('[data-testid^="venue-"]').count().catch(() => 0);
  log('venue select shows every venue', venues.length > 0 && cardCount === venues.length, `${cardCount} cards, ${venues.length} in the registry`);
  const thumbs = await page.locator('[data-testid^="venue-"] img').count().catch(() => 0);
  report.notes.push(`venue cards with a screenshot thumbnail: ${thumbs}/${cardCount}`);
  const pickVenue = page.locator('[data-testid="pick-venue"]');
  const beforeArrow2 = (await pickVenue.innerText().catch(() => '')).trim();
  await page.keyboard.press('ArrowRight');
  await wait(300);
  const afterArrow2 = (await pickVenue.innerText().catch(() => '')).trim();
  log('arrow keys browse venues', beforeArrow2 !== afterArrow2, `"${beforeArrow2}" -> "${afterArrow2}"`);
  const beachCard = page.locator('[data-testid="venue-beach"]');
  if (await beachCard.count().catch(() => 0)) {
    await beachCard.click().catch(() => {});
    await wait(300);
    await pickVenue.click().catch(() => {});
  } else {
    missing('venue select: no beach card');
    await clickButton(page, [/^play at/i, /continue/i, /→/, /▶/], 'venue -> modes');
  }
  if (!(await waitForScreen(page, 'modes', 4000))) {
    missing('venue -> modes navigation (forced via store)');
    await forceScreen(page, 'modes');
    await waitForScreen(page, 'modes', 3000);
  }
  const venueState = await storeState(page);
  log('picked venue is saved in the store', venueState.venueId === 'beach', `venueId = ${venueState.venueId}`);
  await wait(800);
  await shot(page, '04-modes');

  // ---------- 3. Mode select ----------
  const modeCard = page.locator('[data-testid="mode-shootaround"]');
  if (await modeCard.count().catch(() => 0)) {
    // The first click highlights the card; a click on the highlighted card starts the game.
    await modeCard.first().click().catch(() => {});
    await wait(400);
    if ((await storeState(page)).screen !== 'game') { await modeCard.first().click().catch(() => {}); await wait(400); }
    log('click mode card', true, 'shootaround');
  }
  else await clickButton(page, [/shootaround/i, /free/i, /practice/i], 'pick mode');
  await wait(300);
  if ((await storeState(page)).screen !== 'game' && !(await clickButton(page, [/^start/i, /^play/i, /tip off/i, /let'?s go/i, /^go/i, /→/], 'modes -> game'))) {
    missing('mode select: no Start button');
  }
  if (!(await waitForScreen(page, 'game', 5000))) {
    missing('modes -> game navigation (forced via store)');
    await forceScreen(page, 'game', 'shootaround');
    await waitForScreen(page, 'game', 3000);
  }

  // ---------- 4. Game ----------
  await subscribeEvents(page);
  const canvas = await page.waitForSelector('canvas', { timeout: 45000 }).catch(() => null);
  log('game canvas appears', Boolean(canvas));
  // The display appears when the court has loaded.
  const loaded = await page.getByTestId('score').waitFor({ timeout: 60000 }).then(() => true, () => false);
  log('the court loads and the game starts', loaded);
  await wait(1500);
  const gl = await webglInfo(page);
  log('WebGL context', Boolean(gl.gl) && !gl.lost, JSON.stringify(gl));
  await shot(page, '05-game-start');

  // (No click on the picture: the game has the mouse, so that would be a shot.)
  const p0 = await livePlayer(page);
  await page.keyboard.down('KeyW');
  await wait(1200);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyD');
  await wait(900);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.down('KeyA');
  await wait(500);
  await page.keyboard.up('KeyA');
  await page.keyboard.down('KeyS');
  await wait(500);
  await page.keyboard.up('KeyS');
  const p1 = await livePlayer(page);
  const moved = !p0.error && !p1.error ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : null;
  log('player moves with WASD', moved !== null && moved > 0.5, `moved ${moved?.toFixed?.(2)} m`);
  await wait(800);
  const p2 = await livePlayer(page);
  const drift = !p1.error && !p2.error ? Math.hypot(p2.x - p1.x, p2.z - p1.z) : null;
  log('player stops after keys released', drift !== null && drift < 0.6, `drift ${drift?.toFixed?.(2)} m`);
  await shot(page, '06-game-moved');

  // The hoop is nearly always near the top middle of the picture, so nothing
  // on the display may cover that part, also not on a phone.
  const normalSize = page.viewportSize();
  const covering = [];
  for (const size of [normalSize, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    await wait(500);
    covering.push(...await page.evaluate(() => [...document.querySelectorAll('[data-hud]')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.left < innerWidth * 0.64 && r.right > innerWidth * 0.36 && r.top < innerHeight * 0.3;
      })
      .map((el) => `${el.dataset.hud} at ${innerWidth}x${innerHeight}`)));
  }
  await page.setViewportSize(normalSize);
  log('nothing covers the hoop (3 screen sizes)', covering.length === 0, covering.join(', '));

  // Shots: hold Space ~0.45-0.7 s then release.
  for (const hold of [450, 550, 650, 380]) {
    await page.keyboard.down('Space');
    await wait(hold);
    await page.keyboard.up('Space');
    await wait(2300);
    await page.keyboard.press('KeyR').catch(() => {});
    await wait(400);
  }
  await shot(page, '07-game-after-shots');
  report.events = await page.evaluate(() => window.__eventCounts || {});
  log('shots produce shot:result events', (report.events['shot:result'] || 0) > 0, JSON.stringify(report.events));

  // FPS
  report.fps = await measureFps(page, 5);
  log('FPS sample (5 s)', true, JSON.stringify(report.fps));

  // ---------- 5. Pause: stuck-input check ----------
  await page.keyboard.down('KeyW');
  await wait(300);
  await page.keyboard.press('Escape');
  await wait(300);
  await page.keyboard.up('KeyW');
  await wait(500);
  await shot(page, '08-pause');
  const pauseVisible = await page.getByText(/paused|resume/i).first().isVisible().catch(() => false);
  if (!pauseVisible) missing('pause menu on Escape');
  else log('pause menu opens on Escape', true);
  if (!(await clickButton(page, [/resume/i, /continue/i], 'resume'))) await page.keyboard.press('Escape');
  await wait(600);
  const s0 = await livePlayer(page);
  await wait(900);
  const s1 = await livePlayer(page);
  const stuck = !s0.error && !s1.error ? Math.hypot(s1.x - s0.x, s1.z - s0.z) : null;
  log('no stuck movement after pause', stuck !== null && stuck < 0.3, `moved ${stuck?.toFixed?.(2)} m while no key held`);

  // ---------- 5b. Finish the shootaround -> results screen ----------
  // Score at least once (a 0 score is never a record), then press Finish.
  let made = (report.events['shot:result'] && await page.evaluate(() => window.__madeCount || 0)) || 0;
  await page.evaluate(async () => {
    const { gameEvents } = await window.__appModule('/src/game/state/events.js');
    window.__madeCount = 0;
    gameEvents.on('shot:result', (shot) => { if (shot.made) window.__madeCount += 1; });
  }).catch(() => {});
  for (const hold of [600, 620, 640, 580, 660, 610, 630, 590]) {
    made = await page.evaluate(() => window.__madeCount || 0);
    if (made > 0) break;
    // The meter only starts once the ball is back in the player's hands.
    for (let i = 0; i < 40 && !(await livePlayer(page)).ballHeld; i += 1) await wait(100);
    await page.keyboard.down('Space');
    await wait(hold);
    await page.keyboard.up('Space');
    await wait(2400);
    await page.keyboard.press('KeyR').catch(() => {});
    await wait(500);
  }
  made = await page.evaluate(() => window.__madeCount || 0);
  log('at least one made shot (meter timing)', made > 0, `${made} made`);
  // While the game has the mouse nobody can click: Finish is in the pause menu.
  await page.keyboard.press('Escape');
  await wait(500);
  if (await clickButton(page, [/^finish and/i], 'finish shootaround')) {
    let resultsShown = false;
    for (let i = 0; i < 25 && !resultsShown; i += 1) {
      await wait(200);
      resultsShown = await page.getByRole('button', { name: /play again/i }).first().isVisible().catch(() => false)
        || await page.getByText(/results|final score|new record|personal best/i).first().isVisible().catch(() => false);
    }
    log('results screen appears after finishing (score > 0 = new record path)', resultsShown);
    await shot(page, '09-results');
  } else {
    missing('pause menu: no Finish button for shootaround');
  }

  // ---------- 6. Restart loop: leaks / context loss ----------
  if (!process.env.QUICK) {
    await heap(page, 'game #1');
    for (let round = 2; round <= 4; round += 1) {
      // The court stays loaded behind the mode menu; the title screen lets go of it.
      await forceScreen(page, 'title');
      await waitForScreen(page, 'title', 3000);
      await wait(700);
      await heap(page, `menu before game #${round}`);
      await forceScreen(page, 'game', 'shootaround');
      await page.getByTestId('score').waitFor({ timeout: 30000 }).catch(() => log(`game #${round} starts`, false));
      await wait(1500);
      const info = await webglInfo(page);
      if (!info.gl || info.lost) log(`WebGL after restart #${round}`, false, JSON.stringify(info));
      await heap(page, `game #${round}`);
    }
    const games = report.heap.filter((h) => h.label.startsWith('game') && h.usedMB);
    if (games.length >= 2) {
      const growth = games.at(-1).usedMB - games[0].usedMB;
      log('heap growth over 3 restarts < 60 MB', growth < 60, `${games[0].usedMB} -> ${games.at(-1).usedMB} MB`);
    }
    const menuCanvases = report.heap.filter((h) => h.label.startsWith('menu')).map((h) => h.canvases);
    log('leaving the game removes its canvas', menuCanvases.every((count) => count === 0), `${menuCanvases.join(', ')} left on the title screen`);
  }

  const audioWarnings = report.consoleWarnings.filter((w) => /AudioContext/i.test(w));
  if (audioWarnings.length) report.notes.push(`AudioContext warnings: ${audioWarnings.length} (e.g. ${audioWarnings[0]})`);

  report.finishedAt = new Date().toISOString();
  await writeFile(path.join(shotsDir, 'smoke-report.json'), JSON.stringify(report, null, 2));
  console.log('\n--- summary ---');
  console.log(`steps: ${report.steps.filter((s) => s.ok).length}/${report.steps.length} passed`);
  console.log(`missing UI: ${report.missing.length ? report.missing.join(' | ') : 'none'}`);
  console.log(`console errors: ${report.consoleErrors.length}, page errors: ${report.pageErrors.length}, warnings: ${report.consoleWarnings.length}`);
  for (const error of [...new Set(report.pageErrors)].slice(0, 8)) console.log(`  PAGE ERROR: ${error.split('\n')[0]}`);
  for (const error of [...new Set(report.consoleErrors)].slice(0, 8)) console.log(`  CONSOLE ERROR: ${error.split('\n')[0]}`);
  for (const warning of [...new Set(report.consoleWarnings)].slice(0, 8)) console.log(`  WARNING: ${warning.split('\n')[0]}`);
  console.log(`fps: ${JSON.stringify(report.fps)}  heap: ${JSON.stringify(report.heap)}`);
  for (const note of report.notes) console.log(`  note: ${note}`);
  await closeBrowser();
}

main().catch(async (error) => {
  report.fatal = String(error?.stack || error);
  console.error('FATAL', error);
  await closeBrowser?.().catch(() => {});
  await writeFile(path.join(shotsDir, 'smoke-report.json'), JSON.stringify(report, null, 2)).catch(() => {});
  process.exit(1);
});
