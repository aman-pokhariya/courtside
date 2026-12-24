// Checks the finished build the way a visitor gets it: in a folder of a
// website (/courtside/), from a server that is strict about capital letters in
// file names, like GitHub's. It clicks through the menus, opens every venue,
// and fails on any missing file, console error or blank picture.
//
//   npm run build
//   node scripts/e2e/online.mjs                    checks dist/
//   BASE=https://aman-pokhariya.github.io/courtside node scripts/e2e/online.mjs
//                                                  checks the live site
//
// Options: --only=menus,beach (just these parts)   --slow=10 (pretend to have
// 10 Mbit/s). Two browsers share the work, which takes about a minute.
// Screenshots go to screenshots/online/.
import { readdir, mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROSTER } from '../../src/game/characters/roster.js';
import { BASE, loadVenues, ROOT, sleep, watchPage, withBrowser } from './lib/browser.mjs';

const opts = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, '').split('=')));
const VENUES = await loadVenues();
const only = opts.only?.split(',');
const patience = opts.slow ? 90000 : 30000; // ms
const shots = path.join(ROOT, 'screenshots', 'online');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };

async function serveDist() {
  const dist = path.join(ROOT, 'dist');
  const files = new Map();
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    const file = path.join(entry.parentPath, entry.name);
    if (entry.isFile()) files.set(`/courtside/${path.relative(dist, file).replaceAll('\\', '/')}`, file);
  }
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    const file = files.get(pathname === '/courtside/' ? '/courtside/index.html' : decodeURIComponent(pathname));
    if (!file) { response.writeHead(404, { 'content-type': 'text/html' }).end('Not found'); return; }
    const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
    const zip = /^text|svg/.test(type);
    const body = zip ? gzipSync(await readFile(file)) : await readFile(file);
    response.writeHead(200, { 'content-type': type, 'content-length': body.length, 'cache-control': 'max-age=600', ...(zip && { 'content-encoding': 'gzip' }) });
    response.end(request.method === 'HEAD' ? undefined : body);
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  server.unref();
  return `http://127.0.0.1:${server.address().port}/courtside`;
}

const base = process.env.BASE ? BASE : await serveDist();
let failures = 0;

// Runs one check on a fresh page (nothing cached, like a first visit).
async function check(browser, name, steps) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const log = watchPage(page);
  const problems = [];
  let note = '';
  try {
    if (opts.slow) {
      const network = await page.context().newCDPSession(page);
      await network.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: opts.slow * 125000, uploadThroughput: opts.slow * 125000 });
    }
    note = await steps(page);
    const bytes = await page.evaluate(() => performance.getEntriesByType('resource').reduce((sum, entry) => sum + entry.transferSize, 0));
    note += `, ${(bytes / 1e6).toFixed(1)} MB downloaded`;
    // A picture of one flat colour takes almost no space.
    const middle = await page.screenshot({ clip: { x: 300, y: 250, width: 680, height: 300 }, timeout: 15000 });
    if (middle.length < 20000) problems.push('the screen is blank');
  } catch (error) {
    problems.push(String(error.message).split('\n')[0]);
  }
  await page.screenshot({ path: path.join(shots, `${name.replaceAll(' ', '-')}.png`), timeout: 10000 }).catch(() => {});
  problems.push(...log.badResponses, ...log.failedRequests, ...log.errors, ...log.pageErrors);
  if (log.crashed) problems.push('the page crashed');
  await page.context().close();
  if (problems.length) failures += 1;
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${name}  ${note}`);
  for (const problem of new Set(problems)) console.log(`      ${problem}`);
}

async function gameReady(page) {
  const start = Date.now();
  await page.locator('canvas').first().waitFor({ timeout: patience });
  await page.getByTestId('venue-loading').waitFor({ state: 'detached', timeout: patience });
  const seconds = (Date.now() - start) / 1000;
  await sleep(1500);
  return `ready after ${seconds.toFixed(1)} s`;
}

async function menus(page) {
  await page.goto(`${base}/`);
  await page.getByTestId('play').click();
  await page.getByTestId('legend-kobe').click();
  await page.getByTestId('pick-legend').click();
  await page.waitForFunction((count) => [...document.images].filter((image) => image.naturalWidth > 0).length === count, VENUES.length, { timeout: patience });
  await page.getByTestId('venue-gym').click();
  await page.getByTestId('pick-venue').click();
  const mode = page.getByTestId('mode-blitz');
  await mode.click(); // selects the card; a second click starts the game
  await sleep(300);
  if (await mode.isVisible()) await mode.click();
  return gameReady(page);
}

const jobs = [
  ['menus', menus],
  ...VENUES.map(({ id }, i) => {
    const legend = ROSTER[i % ROSTER.length].id;
    return [`${id} ${legend}`, async (page) => {
      await page.goto(`${base}/?legend=${legend}&venue=${id}&autostart=shootaround`);
      return gameReady(page);
    }];
  }),
].filter(([name]) => !only || only.includes(name.split(' ')[0]));

console.log(`Checking ${base}/`);
await mkdir(shots, { recursive: true });
const worker = () => withBrowser(async (browser) => {
  for (let job = jobs.shift(); job; job = jobs.shift()) await check(browser, ...job);
});
await Promise.all(jobs.length > 1 ? [worker(), worker()] : [worker()]);
console.log(failures ? `${failures} failed` : 'All passed');
process.exitCode = failures ? 1 : 0;
