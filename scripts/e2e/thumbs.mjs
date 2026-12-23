// Venue-card thumbnails: a 640 x 360 JPEG of each venue (TV broadcast view,
// a legend on court, HUD hidden), saved as public/venues/<id>/thumb.jpg.
// The venue select screen shows them automatically.
//
//   node scripts/e2e/thumbs.mjs                 venues that have READY.md
//   node scripts/e2e/thumbs.mjs --all           every venue
//   node scripts/e2e/thumbs.mjs --venues=beach,gully [--view=broadcast|follow|sky] [--legend=curry]
//
// Rendered at 2x (1280 x 720) and scaled down, so edges stay smooth.
// Uses the shared 2-slot browser lock. Dev server: BASE (default http://127.0.0.1:5190).
import { existsSync } from 'node:fs';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { BASE, HIDE_HUD, loadVenues, ROOT, sleep, watchPage, withBrowser } from './lib/browser.mjs';

const opts = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const [key, ...value] = arg.replace(/^--/, '').split('=');
  return [key, value.join('=') || 'true'];
}));

// One legend per venue so the select screen shows the whole roster.
const LEGEND_FOR = {
  arena: 'jordan', beach: 'curry', gully: 'iverson', rooftop: 'durant', park: 'bird',
  gym: 'kobe', bridge: 'lebron', neon: 'shaq', canyon: 'jordan', snow: 'curry',
};
const VIEW_PRESSES = { follow: 0, broadcast: 1, close: 2, sky: 3 };
const view = opts.view || 'broadcast';
const copyDir = opts.copy || path.join(ROOT, 'screenshots', 'thumbs');

const venues = await loadVenues();
let ids = opts.venues ? opts.venues.split(',') : venues.map((v) => v.id);
if (!opts.venues && !opts.all) ids = ids.filter((id) => existsSync(path.join(ROOT, 'src/game/venues', id, 'READY.md')));
if (!ids.length) {
  console.log('no READY venues yet (use --all or --venues=...)');
  process.exit(0);
}
await mkdir(copyDir, { recursive: true });

for (const id of ids) {
  const legend = opts.legend || LEGEND_FOR[id] || 'curry';
  const url = `${BASE}/?legend=${legend}&venue=${id}&autostart=shootaround&quality=${opts.quality || 'high'}`;
  const outDir = path.join(ROOT, 'public', 'venues', id);
  const out = path.join(outDir, 'thumb.jpg');
  await mkdir(outDir, { recursive: true });
  const started = Date.now();
  await withBrowser(async (browser) => {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 2 });
    const log = watchPage(page);
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 60000 });
      await page.waitForSelector('canvas', { timeout: 60000 });
      await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
      // Big venues (the beach's 2k sky) still bake their lighting after the
      // network goes quiet; shooting sooner caught the plain stand-in court.
      await sleep(8000);
      for (let i = 0; i < (VIEW_PRESSES[view] ?? 1); i += 1) {
        await page.keyboard.press('KeyV');
        await sleep(350);
      }
      await sleep(1800);
      await page.evaluate(HIDE_HUD);
      await sleep(250);
      let quality = 80;
      await page.screenshot({ path: out, type: 'jpeg', quality, scale: 'css', timeout: 20000 });
      while ((await stat(out)).size > 80 * 1024 && quality > 55) {
        quality -= 8;
        await page.screenshot({ path: out, type: 'jpeg', quality, scale: 'css', timeout: 20000 });
      }
      await copyFile(out, path.join(copyDir, `${id}.jpg`));
      const kb = Math.round((await stat(out)).size / 1024);
      const errors = [...new Set([...log.errors, ...log.pageErrors])];
      console.log(`${id.padEnd(8)} ${legend.padEnd(8)} ${kb} KB  q${quality}  ${((Date.now() - started) / 1000).toFixed(0)} s${errors.length ? `  (${errors.length} console errors: ${errors[0].slice(0, 120)})` : ''}`);
    } catch (error) {
      console.log(`${id.padEnd(8)} FAILED: ${String(error?.message || error).slice(0, 200)}`);
    }
  });
}
