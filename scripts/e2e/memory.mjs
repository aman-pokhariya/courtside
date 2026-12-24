// Does a court let go of everything when you leave it? Plays three short games on
// every court of the finished build and counts what stays in memory. If the old
// 3D picture stays after every game, the browser runs out of them sooner or later.
//
//   npm run build
//   node scripts/e2e/memory.mjs                    all courts, about 2 minutes
//   node scripts/e2e/memory.mjs arena gym          just these
//   QUALITY=ultra node scripts/e2e/memory.mjs      with other graphics settings
//
// If one fails: usually a material, geometry or picture that several games share
// (a constant at the top of a file) needs a dispose() when its component goes.
import { loadVenues, withBrowser } from './lib/browser.mjs';
import { serveDist } from './lib/dist.mjs';

const GAMES = 3;
const quality = process.env.QUALITY ?? 'medium';
const wanted = process.argv.slice(2);
const venues = (await loadVenues()).map(({ id }) => id).filter((id) => !wanted.length || wanted.includes(id));
const base = await serveDist();
let failures = 0;

// How many objects of a kind the page still holds.
async function count(devtools, type) {
  const { result } = await devtools.send('Runtime.evaluate', { expression: `${type}.prototype` });
  const { objects } = await devtools.send('Runtime.queryObjects', { prototypeObjectId: result.objectId });
  const { result: found } = await devtools.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: 'function () { return this.length; }', returnByValue: true });
  await devtools.send('Runtime.releaseObject', { objectId: objects.objectId });
  return found.value;
}

async function playOnce(page, venue) {
  await page.getByTestId('play').click();
  await page.getByTestId('pick-legend').click();
  await page.getByTestId(`venue-${venue}`).click(); // chosen already? Then this click goes on.
  const next = page.getByTestId('pick-venue');
  if (await next.isVisible()) await next.click();
  await page.getByTestId('start-mode').click();
  await page.getByTestId('score').waitFor({ timeout: 60000 });
  await page.waitForTimeout(900);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Quit to title' }).click();
  await page.waitForTimeout(800); // the old court is cleared away half a second later
}

async function check(browser, venue) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  await page.addInitScript((level) => localStorage.setItem('courtside:settings', JSON.stringify({ quality: level, sound: false, music: false })), quality);
  const devtools = await context.newCDPSession(page);
  await devtools.send('HeapProfiler.enable');
  const seen = [];
  let problem = '';
  try {
    await page.goto(`${base}/`);
    for (let game = 0; game < GAMES; game += 1) {
      await playOnce(page, venue);
      await devtools.send('HeapProfiler.collectGarbage');
      const { usedSize } = await devtools.send('Runtime.getHeapUsage');
      seen.push({ pictures: await count(devtools, 'WebGL2RenderingContext'), megabytes: usedSize / 1e6 });
    }
    // One may stay: React keeps the last one until the next game.
    if (seen.at(-1).pictures > 1) problem = 'old 3D pictures stay in memory';
  } catch (error) {
    problem = String(error.message).split('\n')[0];
  }
  await context.close();
  if (problem) failures += 1;
  console.log(`${problem ? 'FAIL' : 'PASS'}  ${venue}  3D pictures after each game: ${seen.map((s) => s.pictures).join(', ')}  -  ${seen.map((s) => s.megabytes.toFixed(1)).join(' -> ')} MB  ${problem}`);
}

console.log(`${GAMES} games on each court, graphics: ${quality}`);
const worker = () => withBrowser(async (browser) => {
  for (let venue = venues.shift(); venue; venue = venues.shift()) await check(browser, venue);
});
await Promise.all(venues.length > 1 ? [worker(), worker()] : [worker()]);
console.log(failures ? `${failures} failed` : 'All passed');
process.exitCode = failures ? 1 : 0;
