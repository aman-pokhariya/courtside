// Venues: the registry of the eight places to play, and the shared court lines
// every venue paints. The lines MUST match the scoring rules, or a shot that
// looks like a three on the floor would count as a two.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { COURT_PLAY_AREA, LINES } from '../src/game/court/courtConfig.js';
import { COURT_PX, THREE_ARC_RADIUS_PX } from '../src/game/modes/scoring.js';
import { COURT_CANVAS, drawCourtLines } from '../src/game/venues/shared/courtLines.js';
import { DEFAULT_VENUE_ID, getVenue, VENUES } from '../src/game/venues/registry.js';
import { DEFAULT_LOOK, setVenueLook, venueLook } from '../src/game/venues/venueLook.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const venuesDir = path.resolve(here, '../src/game/venues');
const HEX = /^#[0-9a-f]{6}$/i;

test('the lines that the NBA rules use are where they are painted', () => {
  const { W, H, pad, keyW, keyH, sizeM: [wide, long] } = COURT_CANVAS;
  const [perX, perZ] = [wide / W, long / H];
  assert.ok(Math.abs(LINES.side - (W / 2 - pad) * perX) < 0.02);
  assert.ok(Math.abs(LINES.base - (H / 2 - pad) * perZ) < 0.04);
  assert.ok(Math.abs(LINES.paint - (keyW / 2) * perX) < 0.01);
  assert.ok(Math.abs(LINES.freeThrow - (H / 2 - pad - keyH) * perZ) < 0.02);
});

// ---- Registry ----

test('there are eight venues with unique, URL-safe ids', () => {
  assert.equal(VENUES.length, 8);
  const ids = VENUES.map((venue) => venue.id);
  assert.equal(new Set(ids).size, ids.length, `duplicate ids: ${ids}`);
  for (const id of ids) assert.match(id, /^[a-z][a-z0-9-]*$/, id);
});

test('the venues the user asked for are there: an NBA arena, a sea-shore court and a gully court', () => {
  const ids = VENUES.map((venue) => venue.id);
  for (const id of ['arena', 'beach', 'gully']) assert.ok(ids.includes(id), `missing ${id}`);
  assert.match(getVenue('beach').kind, /sea|beach|shore/i);
  assert.match(getVenue('gully').kind, /street|gully|india/i);
  assert.match(getVenue('arena').kind, /nba|arena/i);
});

test('every venue has the card data the venue select screen shows', () => {
  for (const venue of VENUES) {
    for (const field of ['name', 'kind', 'tagline', 'time']) {
      assert.equal(typeof venue[field], 'string', `${venue.id}.${field}`);
      assert.ok(venue[field].trim().length > 1, `${venue.id}.${field} is empty`);
    }
    assert.match(venue.accent, HEX, `${venue.id}.accent`);
    assert.ok(Array.isArray(venue.colors) && venue.colors.length === 3, `${venue.id}.colors needs 3 colours`);
    for (const color of venue.colors) assert.match(color, HEX, `${venue.id}.colors`);
  }
});

test('every venue lazily loads a module file that exists', () => {
  for (const venue of VENUES) {
    assert.equal(typeof venue.load, 'function', `${venue.id}.load`);
    const match = /import\(\s*['"`]([^'"`]+)['"`]\s*\)/.exec(venue.load.toString());
    assert.ok(match, `${venue.id}.load must be a plain dynamic import`);
    const file = path.resolve(venuesDir, match[1]);
    assert.ok(existsSync(file), `${venue.id}: ${file} does not exist`);
    assert.ok(file.startsWith(path.join(venuesDir, venue.id)), `${venue.id} should load from its own folder, not ${match[1]}`);
  }
});

test('getVenue falls back to the first venue for unknown ids, and the default exists', () => {
  assert.equal(getVenue('the-moon').id, VENUES[0].id);
  assert.equal(getVenue(DEFAULT_VENUE_ID).id, DEFAULT_VENUE_ID);
});

// ---- Venue look (exposure, bloom...) ----

test('setVenueLook resets to the defaults, applies the venue look and bumps the version', () => {
  const before = venueLook.version;
  setVenueLook('beach', { exposure: 1.3, bloom: 0.2 });
  assert.equal(venueLook.id, 'beach');
  assert.equal(venueLook.exposure, 1.3);
  assert.equal(venueLook.bloom, 0.2);
  assert.equal(venueLook.version, before + 1);
  setVenueLook('gym');
  assert.equal(venueLook.exposure, DEFAULT_LOOK.exposure, 'a venue without a look must not inherit the last one');
  assert.equal(venueLook.bloom, DEFAULT_LOOK.bloom);
});

// ---- Court lines vs scoring ----

// Records every drawing call so the geometry can be checked without a browser.
function recordingContext() {
  const calls = [];
  const target = {};
  const ctx = new Proxy(target, {
    get(obj, key) {
      if (key in obj) return obj[key];
      return (...args) => { calls.push({ op: key, args, strokeStyle: obj.strokeStyle, op2: obj.globalCompositeOperation }); };
    },
    set(obj, key, value) {
      obj[key] = value;
      return true;
    },
  });
  return { ctx, calls };
}

const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('the shared court canvas uses exactly the scoring geometry', () => {
  assert.equal(COURT_CANVAS.W, COURT_PX.width);
  assert.equal(COURT_CANVAS.H, COURT_PX.height);
  assert.equal(COURT_CANVAS.pad, COURT_PX.pad);
  assert.equal(COURT_CANVAS.hoopFromBaseline, COURT_PX.hoopFromBaseline);
  assert.equal(COURT_CANVAS.cornerX, COURT_PX.cornerX);
  assert.equal(COURT_CANVAS.cornerStraight, COURT_PX.cornerStraight);
  assert.deepEqual(COURT_CANVAS.sizeM, [COURT_PX.metresX, COURT_PX.metresZ]);
  assert.deepEqual(COURT_CANVAS.sizeM, [COURT_PLAY_AREA.halfW * 2, COURT_PLAY_AREA.halfL * 2], 'lines plane must cover the play area');
});

for (const style of [{}, { wear: 0.6, seed: 3, paint: 'rgba(200,40,40,0.9)', logo: 'TEST', accent: '#ffb703', arcColor: '#ff0' }]) {
  test(`painted three-point arcs match the scoring arc (style ${JSON.stringify(style).slice(0, 40)})`, () => {
    const { ctx, calls } = recordingContext();
    drawCourtLines(ctx, style);
    const { W, H, pad, hoopFromBaseline, cornerX, cornerStraight } = COURT_CANVAS;
    const arcs = calls.filter((c) => c.op === 'arc' && close(c.args[2], THREE_ARC_RADIUS_PX));
    assert.equal(arcs.length, 2, 'one three-point arc per end');
    const centres = arcs.map((c) => [c.args[0], c.args[1]]).sort((a, b) => a[1] - b[1]);
    assert.deepEqual(centres[0], [W / 2, pad + hoopFromBaseline], 'north arc centre');
    assert.deepEqual(centres[1], [W / 2, H - pad - hoopFromBaseline], 'south arc centre');

    // Corner threes: straight lines at cornerX from each baseline, cornerStraight px long.
    for (const [baseY, dir] of [[pad, 1], [H - pad, -1]]) {
      const start = calls.findIndex((c) => c.op === 'moveTo' && c.args[0] === cornerX && c.args[1] === baseY);
      assert.ok(start >= 0, `corner line start at (${cornerX}, ${baseY})`);
      const next = calls[start + 1];
      assert.equal(next.op, 'lineTo');
      assert.deepEqual(next.args, [cornerX, baseY + dir * cornerStraight]);
      assert.ok(calls.some((c) => c.op === 'lineTo' && c.args[0] === W - cornerX && c.args[1] === baseY), 'far corner line ends on the baseline');
    }

    // Outer boundary
    assert.ok(calls.some((c) => c.op === 'strokeRect' && c.args.join(',') === [pad, pad, W - pad * 2, H - pad * 2].join(',')), 'boundary rectangle');
  });
}

test('halfOnly draws just the north end', () => {
  const { ctx, calls } = recordingContext();
  drawCourtLines(ctx, { halfOnly: true });
  const arcs = calls.filter((c) => c.op === 'arc' && close(c.args[2], THREE_ARC_RADIUS_PX));
  assert.equal(arcs.length, 1);
  assert.equal(arcs[0].args[1], COURT_CANVAS.pad + COURT_CANVAS.hoopFromBaseline);
});

test('wear only erases paint (destination-out); it never draws new lines', () => {
  const { ctx, calls } = recordingContext();
  drawCourtLines(ctx, { wear: 1, seed: 9 });
  const erasing = calls.filter((c) => c.op === 'ellipse');
  assert.ok(erasing.length > 100, 'wear should chip the paint');
  assert.ok(erasing.every((c) => c.op2 === 'destination-out'), 'wear must erase, not paint');
});
