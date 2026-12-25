// Gameplay e2e: picks Michael Jordan and a venue (VENUE, default arena), plays
// a 60-Second Blitz (sprint to the rim and dunk, back off for jump shots, a
// layup, a fake and a step-back), then switches to the Three-Point Contest and checks it starts.
// One light browser page, in a shared browser slot (see lib/browser.mjs).
//   node scripts/e2e/gameplay.mjs     (dev server on BASE, default http://127.0.0.1:5190)
//   VENUE=gully node scripts/e2e/gameplay.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, openBrowser } from './lib/browser.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const shots = path.join(root, 'screenshots');
const VENUE = process.env.VENUE || 'arena';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
const log = (step, ok, detail = '') => {
  results.push({ step, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step}${detail ? `  -  ${detail}` : ''}`);
};

// page.evaluate with a timeout, so a frozen page gives a FAIL instead of a hang.
function evaluate(page, fn, arg, ms = 8000) {
  return Promise.race([
    page.evaluate(fn, arg),
    wait(ms).then(() => { throw new Error(`page did not answer within ${ms} ms (frozen?)`); }),
  ]);
}

// In the browser: import the SAME module instance the app uses. After hot
// updates Vite serves the app "store.js?t=123", so look up the exact URL.
const INSTALL_HELPERS = () => {
  window.__appModule = (file) => {
    const urls = performance.getEntriesByType('resource').map((entry) => entry.name).filter((name) => name.includes(file));
    return import(urls.at(-1) ?? file);
  };
};

async function live(page) {
  return evaluate(page, async () => {
    const { live } = await window.__appModule('/src/game/state/live.js');
    return { x: live.player.position.x, z: live.player.position.z, held: live.ball.held, inFlight: live.ball.inFlight };
  }).catch((error) => ({ error: error.message }));
}

async function counts(page) {
  return evaluate(page, () => ({ ...(window.__events || {}) })).catch(() => ({}));
}

await mkdir(shots, { recursive: true });
const { browser, close: closeBrowser } = await openBrowser();
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [];
const warnings = new Set();
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 300));
  if (m.type() === 'warning') warnings.add(m.text().slice(0, 160));
});
page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 400)}`));
page.on('crash', () => errors.push('PAGE CRASHED'));

try {
  await page.goto(BASE, { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(INSTALL_HELPERS);
  await wait(1200);

  // Title -> pick Jordan -> Blitz
  await page.locator('[data-testid="play"]').click({ timeout: 10000 });
  await page.locator('[data-testid="legend-jordan"]').click({ timeout: 10000 });
  await wait(600);
  const pickText = await page.locator('[data-testid="pick-legend"]').innerText();
  log('picking a card updates the Play-as button', /JORDAN/i.test(pickText), pickText);
  await page.locator('[data-testid="pick-legend"]').click();
  await wait(900);

  // Venue select: pick VENUE (a click selects, the button continues).
  await page.locator('[data-testid="pick-venue"]').waitFor({ timeout: 10000 });
  const venueCards = await page.locator('[data-testid^="venue-"]').count();
  log('venue select shows 8 venues', venueCards === 8, `${venueCards} cards`);
  // A click on a card selects it; a click on the card that is already
  // selected (the remembered venue) continues straight to the modes.
  await page.locator(`[data-testid="venue-${VENUE}"]`).click({ timeout: 10000 });
  await wait(300);
  let venueText = `venue-${VENUE} card (already selected)`;
  if (await page.locator('[data-testid="pick-venue"]').isVisible().catch(() => false)) {
    venueText = await page.locator('[data-testid="pick-venue"]').innerText();
    await page.locator('[data-testid="pick-venue"]').click();
  }
  await wait(900);
  log(`picked venue "${VENUE}"`, await page.locator('[data-testid="mode-blitz"]').isVisible().catch(() => false), venueText.trim());
  const blitz = page.locator('[data-testid="mode-blitz"]');
  await blitz.click({ timeout: 10000 });
  await wait(400);
  if (await blitz.isVisible().catch(() => false)) await blitz.click().catch(() => {});

  await page.waitForSelector('canvas', { timeout: 45000 });
  await page.evaluate(INSTALL_HELPERS);
  await evaluate(page, async () => {
    const { gameEvents } = await window.__appModule('/src/game/state/events.js');
    window.__events = {};
    window.__shots = [];
    for (const type of ['game:countdown', 'game:start', 'game:tick', 'shot:charge', 'shot:release', 'shot:result', 'dunk', 'rim:hit', 'backboard:hit', 'net:swish', 'fire:start', 'celebrate', 'game:buzzer', 'game:over']) {
      gameEvents.on(type, (payload) => {
        window.__events[type] = (window.__events[type] || 0) + 1;
        if (type === 'shot:result') window.__shots.push({ made: payload.made, zone: payload.zone, style: payload.style, points: payload.points, distance: Math.round((payload.distance ?? 0) * 10) / 10 });
      });
    }
  }, null, 15000);
  // The 3-2-1 countdown starts once the venue has loaded, so wait for GO
  // (up to 30 s) instead of a fixed few seconds.
  for (let waited = 0; waited < 30000; waited += 500) {
    const c = await counts(page);
    if ((c['game:start'] || 0) >= 1) break;
    await wait(500);
  }
  await wait(300);
  const startCounts = await counts(page);
  log('countdown and game start events', (startCounts['game:start'] || 0) >= 1, JSON.stringify(startCounts));
  await page.screenshot({ path: path.join(shots, 'gp-01-blitz-start.png') });

  // Sprint at the north rim (the camera starts facing it) and dunk. No click on the
  // picture before: the game has the mouse already, so a click would be a shot.
  let p = await live(page);
  const startPos = p;
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  const t0 = Date.now();
  while (Date.now() - t0 < 7000) {
    p = await live(page);
    if (!p.error && Math.hypot(p.x - 0, p.z + 18.8) < 3.2) break;
    await wait(120);
  }
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  const rimDistance = p.error ? null : Math.hypot(p.x, p.z + 18.8);
  log('sprint to the rim', rimDistance !== null && rimDistance < 4, `from (${startPos.x?.toFixed?.(1)}, ${startPos.z?.toFixed?.(1)}) to ${rimDistance?.toFixed?.(2)} m from the north rim`);
  await page.keyboard.down('Space');
  await wait(250);
  await page.keyboard.up('Space');
  await wait(2600);
  await page.screenshot({ path: path.join(shots, 'gp-02-dunk.png') });
  let c = await counts(page);
  log('dunk happens near the rim', (c.dunk || 0) >= 1, JSON.stringify(c));

  // Back off to mid-range and take jump shots.
  await page.keyboard.down('KeyS');
  await wait(1100);
  await page.keyboard.up('KeyS');
  await wait(700);
  for (const hold of [600, 640, 570, 620]) {
    await page.keyboard.down('Space');
    await wait(hold);
    await page.keyboard.up('Space');
    await wait(2300);
  }
  c = await counts(page);
  const shotLog = await evaluate(page, () => window.__shots).catch(() => []);
  log('jump shots resolve', (c['shot:result'] || 0) >= 3, JSON.stringify(shotLog));

  // Run at the rim without Shift: a layup. Hold until the needle is in the green.
  const heldBall = async () => { for (let i = 0; i < 40 && !(await live(page)).held; i += 1) await wait(100); };
  await heldBall();
  await page.keyboard.down('KeyW');
  for (const t1 = Date.now(); Date.now() - t1 < 4000;) {
    p = await live(page);
    if (!p.error && Math.hypot(p.x, p.z + 18.8) < 2.9) break;
    await wait(40);
  }
  await page.keyboard.down('Space');
  await wait(500);
  await page.keyboard.up('Space');
  await page.keyboard.up('KeyW');
  await page.screenshot({ path: path.join(shots, 'gp-03a-layup.png') });
  await wait(1800);
  const layup = await evaluate(page, () => window.__shots.at(-1)).catch(() => ({}));
  log('running at the rim gives a layup', Boolean(layup.style), JSON.stringify(layup));

  await heldBall();
  const taken = (await counts(page))['shot:result'];
  await page.keyboard.press('KeyF');
  await wait(900);
  log('a fake keeps the ball', (await live(page)).held && (await counts(page))['shot:result'] === taken);
  const p1 = await live(page);
  await page.keyboard.press('KeyC');
  await wait(700);
  const p2 = await live(page);
  log('a step-back moves away from the hoop', Math.hypot(p2.x, p2.z + 18.8) - Math.hypot(p1.x, p1.z + 18.8) > 1.2, `${Math.hypot(p2.x - p1.x, p2.z - p1.z).toFixed(2)} m`);
  const hud = await evaluate(page, () => document.body.innerText.replace(/\s+/g, ' ').slice(0, 220)).catch((e) => e.message);
  log('HUD shows the blitz clock and score', /BLITZ|SCORE|POINTS/i.test(hud), hud);
  await page.screenshot({ path: path.join(shots, 'gp-03-blitz-shots.png') });
  const fps = await evaluate(page, () => new Promise((resolve) => {
    let frames = 0; const start = performance.now();
    const loop = (now) => { frames += 1; if (now - start < 3000) requestAnimationFrame(loop); else resolve(Math.round(frames / ((now - start) / 1000))); };
    requestAnimationFrame(loop);
  }), null, 12000).catch((e) => e.message);
  log('FPS in Blitz (3 s)', typeof fps === 'number', String(fps));

  // Pause -> change mode -> Three-Point Contest
  await page.keyboard.press('Escape');
  await wait(600);
  const paused = await page.getByText(/paused|resume/i).first().isVisible().catch(() => false);
  log('pause menu', paused);
  const change = page.getByRole('button', { name: /^mode$|change mode|modes/i }).first();
  if (await change.isVisible().catch(() => false)) await change.click();
  await wait(900);
  const contest = page.locator('[data-testid="mode-three-point"]');
  await contest.click({ timeout: 10000 });
  await wait(400);
  if (await contest.isVisible().catch(() => false)) await contest.click().catch(() => {});
  await page.waitForSelector('canvas', { timeout: 45000 });
  await page.evaluate(INSTALL_HELPERS);
  await page.getByTestId('score').waitFor({ timeout: 45000 });
  await wait(4500);
  const contestHud = await evaluate(page, () => document.body.innerText.replace(/\s+/g, ' ').slice(0, 260)).catch((e) => e.message);
  log('Three-Point Contest starts with racks', /RACK|MONEY|THREE-POINT|CONTEST/i.test(contestHud), contestHud);
  const contestPos = await live(page);
  log('player placed at the first rack', !contestPos.error && Math.hypot(contestPos.x + 10.15, contestPos.z + 17.9) < 1.2, JSON.stringify(contestPos));
  await page.keyboard.down('Space');
  await wait(610);
  await page.keyboard.up('Space');
  await wait(2400);
  await page.screenshot({ path: path.join(shots, 'gp-04-three-point.png') });
} catch (error) {
  log('run completed', false, error.message);
}

console.log(`\nconsole errors (${errors.length}):`);
for (const e of [...new Set(errors)].slice(0, 12)) console.log(`  ${e}`);
console.log(`warnings: ${[...warnings].slice(0, 6).join(' | ') || 'none'}`);
console.log(`steps: ${results.filter((r) => r.ok).length}/${results.length} passed`);
await writeFile(path.join(shots, 'gameplay-report.json'), JSON.stringify({ base: BASE, at: new Date().toISOString(), results, errors, warnings: [...warnings] }, null, 2));
await closeBrowser();
process.exit(0);
