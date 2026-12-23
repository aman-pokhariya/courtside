// Venue sweep: opens every venue straight into a Shootaround game and checks
// it. Per venue it records console errors, failed or 404 requests (missing
// HDR skies or textures), load time, frames per second, draw calls and GPU
// memory, and saves screenshots from four cameras:
//   follow     default camera behind the player
//   broadcast  TV side view (V once)
//   sky        high view over the court (V three times)
//   south      player sprinted to the south baseline, camera behind him
//              (catches scenery that blocks the camera)
//
//   node scripts/e2e/venues.mjs [--venues=arena,beach] [--quality=medium]
//        [--legend=curry | --offset=2] [--views=follow,broadcast,sky,south]
//        [--out=<folder>] [--fpsms=4000]
//
// One browser per venue, through the shared 2-slot browser lock (low memory).
// Dev server: BASE (default http://127.0.0.1:5190). Writes venues-report.json.
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { BASE, evaluate, INSTALL_APP_MODULE, loadVenues, measureFps, ROOT, sleep, watchPage, withBrowser } from './lib/browser.mjs';

const opts = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const [key, ...value] = arg.replace(/^--/, '').split('=');
  return [key, value.join('=') || 'true'];
}));
const { ROSTER } = await import(pathToFileURL(path.join(ROOT, 'src/game/characters/roster.js')).href);
const allVenues = await loadVenues();
const venueIds = opts.venues ? opts.venues.split(',').filter(Boolean) : allVenues.map((v) => v.id);
const quality = opts.quality || 'medium';
const views = (opts.views || 'follow,broadcast,sky,south').split(',');
const offset = Number(opts.offset || 0);
const fpsMs = Number(opts.fpsms || 4000);
const outDir = path.resolve(opts.out || path.join(ROOT, 'screenshots', 'venues'));

async function sceneStats(page) {
  return evaluate(page, async () => {
    try {
      const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /@react-three_fiber\.js/.test(n));
      if (!urls.length) return { note: 'fiber module url not found' };
      const fiber = await import(urls.at(-1));
      const canvas = document.querySelector('canvas');
      const root = fiber._roots?.get(canvas);
      const state = root?.store?.getState?.();
      if (!state) return { note: 'no r3f root' };
      const { gl, scene } = state;
      let meshes = 0;
      let lights = 0;
      let shadowLights = 0;
      let castShadow = 0;
      scene.traverse((o) => {
        if (o.isMesh) { meshes += 1; if (o.castShadow) castShadow += 1; }
        if (o.isLight) { lights += 1; if (o.castShadow) shadowLights += 1; }
      });
      return {
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        programs: gl.info.programs?.length ?? null,
        meshes,
        lights,
        shadowLights,
        castShadow,
        pixelRatio: gl.getPixelRatio(),
        shadowType: gl.shadowMap.enabled ? gl.shadowMap.type : 'off',
        toneMappingExposure: gl.toneMappingExposure,
        background: scene.background ? (scene.background.isColor ? `#${scene.background.getHexString()}` : scene.background.constructor.name) : null,
        environment: scene.environment ? scene.environment.constructor.name : null,
        fog: scene.fog ? scene.fog.constructor.name : null,
      };
    } catch (error) {
      return { error: String(error?.message || error) };
    }
  }, null, 10000).catch((error) => ({ error: error.message }));
}

async function playerState(page) {
  return evaluate(page, async () => {
    const { live } = await window.__appModule('/src/game/state/live.js');
    const p = live.player.position;
    return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), ballHeld: live.ball.held };
  }, null, 8000).catch((error) => ({ error: error.message }));
}

async function testVenue(id, index) {
  const legend = opts.legend || ROSTER[(index + offset) % ROSTER.length].id;
  const url = `${BASE}/?legend=${legend}&venue=${id}&autostart=shootaround&quality=${quality}`;
  const result = { venue: id, legend, quality, url, ready: existsSync(path.join(ROOT, 'src/game/venues', id, 'READY.md')), shots: {} };
  await withBrowser(async (browser) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const log = watchPage(page);
    const t0 = Date.now();
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 60000 });
      await page.evaluate(INSTALL_APP_MODULE);
      await page.waitForSelector('canvas', { timeout: 60000 });
      await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => { result.note = 'network never went idle within 60 s'; });
      result.loadMs = Date.now() - t0;
      await sleep(2500);
      const look = await evaluate(page, async () => {
        const { venueLook } = await window.__appModule('/src/game/venues/venueLook.js');
        return { id: venueLook.id, exposure: venueLook.exposure, version: venueLook.version };
      }).catch((error) => ({ error: error.message }));
      result.look = look;
      result.fps = await measureFps(page, fpsMs);
      result.stats = await sceneStats(page);
      result.player = await playerState(page);
      await page.mouse.move(640, 360);
      const shot = async (name) => {
        const file = path.join(outDir, `${id}-${name}.png`);
        await page.screenshot({ path: file, timeout: 20000 });
        result.shots[name] = file;
      };
      if (views.includes('follow')) await shot('follow');
      await page.keyboard.press('KeyV'); // broadcast
      await sleep(1400);
      if (views.includes('broadcast')) await shot('broadcast');
      await page.keyboard.press('KeyV'); // close
      await sleep(300);
      await page.keyboard.press('KeyV'); // sky
      await sleep(1400);
      if (views.includes('sky')) await shot('sky');
      await page.keyboard.press('KeyV'); // back to follow
      await sleep(900);
      if (views.includes('south')) {
        await page.keyboard.down('ShiftLeft');
        await page.keyboard.down('KeyS');
        await sleep(3200);
        await page.keyboard.up('KeyS');
        await page.keyboard.up('ShiftLeft');
        await sleep(1200);
        result.southPlayer = await playerState(page);
        await shot('south');
      }
    } catch (error) {
      result.failure = String(error?.message || error).slice(0, 300);
    }
    result.totalMs = Date.now() - t0;
    result.crashed = log.crashed;
    result.errors = [...new Set([...log.errors, ...log.pageErrors])].slice(0, 15);
    result.warnings = [...new Set(log.warnings)].filter((w) => !/THREE\.Clock|deprecated/i.test(w)).slice(0, 8);
    result.badResponses = [...new Set(log.badResponses)].slice(0, 15);
    result.failedRequests = [...new Set(log.failedRequests)].slice(0, 15);
  });
  return result;
}

await mkdir(outDir, { recursive: true });
const results = [];
for (const [index, id] of venueIds.entries()) {
  const started = Date.now();
  const result = await testVenue(id, index);
  results.push(result);
  const fps = result.fps?.fps ?? '?';
  const flags = [
    result.ready ? 'READY' : 'wip',
    result.failure ? `FAIL: ${result.failure}` : '',
    result.errors.length ? `${result.errors.length} errors` : '',
    result.badResponses.length ? `${result.badResponses.length} bad responses` : '',
    result.crashed ? 'CRASHED' : '',
  ].filter(Boolean).join(', ');
  console.log(`${id.padEnd(8)} ${String(result.legend).padEnd(8)} fps ${String(fps).padStart(5)}  load ${(result.loadMs / 1000).toFixed(1)}s  calls ${result.stats?.calls ?? '?'}  tris ${result.stats?.triangles ?? '?'}  ${flags}  (${((Date.now() - started) / 1000).toFixed(0)} s)`);
  for (const e of result.errors.slice(0, 4)) console.log(`    error: ${e.slice(0, 220)}`);
  for (const r of result.badResponses.slice(0, 4)) console.log(`    http: ${r}`);
}
const reportFile = path.join(outDir, 'venues-report.json');
await writeFile(reportFile, JSON.stringify({ base: BASE, at: new Date().toISOString(), quality, results }, null, 2));
console.log(`\nreport: ${reportFile}`);
