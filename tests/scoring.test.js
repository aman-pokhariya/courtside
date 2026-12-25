// Unit tests for the basketball rules in src/game/modes/scoring.js.
// The court geometry here is re-derived from the floor drawing in
// src/game/court/ballTextures.js (not copied from scoring.js), so the test
// fails if the scoring and the painted lines ever drift apart.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacter, ROSTER } from '../src/game/characters/roster.js';
import { HOOPS } from '../src/game/court/courtConfig.js';
import {
  DEEP_RANGE_M,
  getBasePoints,
  getDunkRange,
  getGreenWindow,
  getMeterSpeed,
  getShotZone,
  gradeRelease,
  HEAVE_RANGE_M,
  isThreePointer,
  METER_CENTER,
  resolveShot,
} from '../src/game/modes/scoring.js';

// ---- The painted floor (canvas 1024 x 2048 px over 22 m x 42 m) ----
const W = 1024;
const H = 2048;
const PAD = 18;
const CX = W / 2;
const CORNER_X = 96;            // px from the canvas edge
const CORNER_STRAIGHT = 265;    // px out from the baseline
const HOOP_FROM_BASELINE = 108; // px
const ARC_R = Math.hypot(CX - CORNER_X, CORNER_STRAIGHT - HOOP_FROM_BASELINE);
const ARC_ANGLE = Math.acos((CX - CORNER_X) / ARC_R);

function toWorld(px, py) {
  return { x: px / (W / 22) - 11, z: py / (H / 42) - 21 };
}
// A point at radius r (px) and canvas angle theta around the hoop of one end.
function aroundHoop(end, r, theta) {
  const hoopY = end === 'north' ? PAD + HOOP_FROM_BASELINE : H - PAD - HOOP_FROM_BASELINE;
  const py = end === 'north' ? hoopY + r * Math.sin(theta) : hoopY - r * Math.sin(theta);
  return toWorld(CX + r * Math.cos(theta), py);
}

const curry = getCharacter('curry');
const jordan = getCharacter('jordan');
const kobe = getCharacter('kobe');
const lebron = getCharacter('lebron');
const shaq = getCharacter('shaq');
const iverson = getCharacter('iverson');
const durant = getCharacter('durant');
const kyrie = getCharacter('kyrie');
const NORTH = HOOPS.find((hoop) => hoop.id === 'north').rim;
const SOUTH = HOOPS.find((hoop) => hoop.id === 'south').rim;

test('three-point arc: just outside the painted arc is a three, just inside is a two (both ends)', () => {
  for (const end of ['north', 'south']) {
    for (let i = 1; i < 20; i += 1) {
      const theta = ARC_ANGLE + (Math.PI - 2 * ARC_ANGLE) * (i / 20);
      const outside = aroundHoop(end, ARC_R + 10, theta);
      const inside = aroundHoop(end, ARC_R - 10, theta);
      assert.equal(isThreePointer(outside.x, outside.z), true, `${end} outside at ${theta.toFixed(2)} rad (${outside.x.toFixed(2)}, ${outside.z.toFixed(2)})`);
      assert.equal(isThreePointer(inside.x, inside.z), false, `${end} inside at ${theta.toFixed(2)} rad (${inside.x.toFixed(2)}, ${inside.z.toFixed(2)})`);
    }
  }
});

test('three-point corners: the straight corner lines decide, on both sides of both ends', () => {
  for (const end of ['north', 'south']) {
    for (let fromBaseline = 20; fromBaseline <= CORNER_STRAIGHT - 15; fromBaseline += 40) {
      const py = end === 'north' ? PAD + fromBaseline : H - PAD - fromBaseline;
      for (const [lineX, outward] of [[CORNER_X, -1], [W - CORNER_X, 1]]) {
        const out = toWorld(lineX + outward * 10, py);
        const inn = toWorld(lineX - outward * 10, py);
        assert.equal(isThreePointer(out.x, out.z), true, `${end} corner outside (${out.x.toFixed(2)}, ${out.z.toFixed(2)})`);
        assert.equal(isThreePointer(inn.x, inn.z), false, `${end} corner inside (${inn.x.toFixed(2)}, ${inn.z.toFixed(2)})`);
      }
    }
  }
});

test('standing exactly on the three-point line is a two; the paint and half court are what you expect', () => {
  const onArc = aroundHoop('north', ARC_R, Math.PI / 2);
  assert.equal(isThreePointer(onArc.x, onArc.z), false, 'on the arc at the top of the key');
  const onCorner = toWorld(CORNER_X, PAD + 100);
  assert.equal(isThreePointer(onCorner.x, onCorner.z), false, 'on the corner line');
  assert.equal(isThreePointer(0, -17), false, 'under the north hoop');
  assert.equal(isThreePointer(0, 17), false, 'under the south hoop');
  assert.equal(isThreePointer(0, -1), true, 'half court, north side');
  assert.equal(isThreePointer(0, 1), true, 'half court, south side');
});

test('shot zones by distance and player', () => {
  // 1 m from the rim: dunkers dunk, shooters lay it up.
  assert.equal(getShotZone(jordan, 0, NORTH[2] + 1, NORTH).zone, 'dunk');
  assert.equal(getShotZone(curry, 0, NORTH[2] + 1, NORTH).zone, 'layup');
  assert.equal(getShotZone(kyrie, 0, NORTH[2] + 1, NORTH).zone, 'layup');
  // 2.8 m: Kobe is outside his dunk range -> paint. Jordan (Air Time) still dunks.
  assert.equal(getShotZone(kobe, 0, NORTH[2] + 2.8, NORTH).zone, 'paint');
  assert.equal(getShotZone(jordan, 0, NORTH[2] + 2.8, NORTH).zone, 'dunk');
  // Mid-range, three, deep, heave along the middle of the court.
  assert.equal(getShotZone(curry, 0, NORTH[2] + 5, NORTH).zone, 'mid');
  const three = getShotZone(curry, 0, NORTH[2] + 10, NORTH);
  assert.equal(three.zone, 'three');
  assert.equal(three.three, true);
  assert.equal(getShotZone(curry, 0, NORTH[2] + DEEP_RANGE_M + 0.5, NORTH).zone, 'deep');
  assert.equal(getShotZone(curry, 0, NORTH[2] + HEAVE_RANGE_M + 0.5, NORTH).zone, 'heave');
  // Mirror image at the south hoop.
  assert.equal(getShotZone(curry, 0, SOUTH[2] - 10, SOUTH).zone, 'three');
  assert.ok(Math.abs(getShotZone(curry, 3, NORTH[2] + 4, NORTH).distance - 5) < 1e-9, 'distance is horizontal metres to the rim');
});

test('dunk range: shooters cannot dunk, Air Time has the longest take-off', () => {
  assert.equal(getDunkRange(curry), 0);
  assert.equal(getDunkRange(kyrie), 0);
  for (const player of ROSTER) assert.ok(getDunkRange(player) <= getDunkRange(jordan), `${player.id} out-dunks Jordan`);
  assert.ok(getDunkRange(shaq) > getDunkRange(iverson));
  assert.ok(getDunkRange(jordan) < 6.7, 'dunk range never reaches the three-point line');
});

test('green windows are valid meter ranges for every player, zone and context', () => {
  const zones = ['dunk', 'layup', 'paint', 'mid', 'three', 'deep', 'heave'];
  for (const player of ROSTER) {
    for (const zone of zones) {
      for (const context of [{}, { onFire: true }, { clutch: true }, { clutch: true, onFire: true }]) {
        const w = getGreenWindow(player, zone, context);
        const label = `${player.id}/${zone}/${JSON.stringify(context)}`;
        assert.ok(w.width >= 0.035 && w.width <= 0.5, `${label} width ${w.width}`);
        assert.ok(w.start >= 0 && w.end <= 1, `${label} inside the meter`);
        assert.ok(w.start < w.perfectStart && w.perfectStart < w.center && w.center < w.perfectEnd && w.perfectEnd < w.end, `${label} ordering`);
        assert.equal(w.center, METER_CENTER);
        assert.ok(Math.abs(w.end - w.start - w.width) < 1e-9, `${label} width matches the ends`);
      }
    }
  }
});

test('better shooters get wider windows; deeper shots get narrower ones', () => {
  const width = (player, zone, context) => getGreenWindow(player, zone, context).width;
  assert.ok(width(curry, 'three') > width(lebron, 'three'));
  assert.ok(width(kyrie, 'three') > width(shaq, 'three'));
  assert.ok(width(shaq, 'paint') > width(curry, 'paint'), 'Shaq owns the paint');
  for (const player of ROSTER.filter((p) => p.signature.id !== 'logo-range')) {
    assert.ok(width(player, 'three') > width(player, 'deep'), `${player.id}: deep narrower than three`);
    assert.ok(width(player, 'deep') > width(player, 'heave') || width(player, 'heave') === 0.035, `${player.id}: heave narrowest`);
  }
});

test('signature abilities change the window', () => {
  const width = (player, zone, context) => getGreenWindow(player, zone, context).width;
  // Curry: Logo Range keeps deep threes close to a normal three.
  assert.ok(width(curry, 'deep') >= 0.9 * width(curry, 'three'));
  assert.ok(width(curry, 'deep') > width(kyrie, 'deep'));
  // Durant: Unblockable mid-range beats Jordan's even with a lower mid rating.
  assert.ok(durant.stats.mid < jordan.stats.mid);
  assert.ok(width(durant, 'mid') > width(jordan, 'mid'));
  // Kobe: Mamba Mentality doubles the window when the game is clutch.
  assert.ok(Math.abs(width(kobe, 'three', { clutch: true }) - 2 * width(kobe, 'three')) < 1e-9);
  assert.equal(width(curry, 'three', { clutch: true }), width(curry, 'three'), 'clutch only helps Kobe');
  // Kyrie Irving: the widest green at the rim of all players, even with a lower rating.
  for (const player of ROSTER) if (player !== kyrie) assert.ok(width(kyrie, 'layup') > width(player, 'layup'), player.id);
  // On fire helps everybody.
  for (const player of ROSTER) assert.ok(width(player, 'mid', { onFire: true }) > width(player, 'mid'));
});

test('free throws: the better the shooter in real life, the wider the green', () => {
  const width = (player) => getGreenWindow(player, 'free').width;
  const sorted = ROSTER.toSorted((a, b) => b.stats.ft - a.stats.ft);
  assert.deepEqual([sorted[0].id, sorted.at(-1).id], ['curry', 'shaq']);
  for (let i = 1; i < sorted.length; i += 1) assert.ok(width(sorted[i - 1]) >= width(sorted[i]), sorted[i].id);
  assert.ok(width(curry) > 2 * width(shaq));
  for (const player of ROSTER) assert.ok(width(player) >= 0.035 && player.stats.ft > 40 && player.stats.ft < 100, player.id);
});

test('release grading and outcomes', () => {
  const w = getGreenWindow(curry, 'three');
  assert.equal(gradeRelease(w.center, w), 'perfect');
  assert.equal(gradeRelease(w.start + 0.001, w), 'good');
  assert.equal(gradeRelease(w.end - 0.001, w), 'good');
  assert.equal(gradeRelease(w.start - 0.001, w), 'early');
  assert.equal(gradeRelease(w.end + 0.001, w), 'late');

  assert.deepEqual(resolveShot('perfect', w.center, w, () => 0.99), { made: true, outcome: 'swish' });
  assert.deepEqual(resolveShot('good', w.start + 0.01, w, () => 0.1), { made: true, outcome: 'swish' });
  assert.deepEqual(resolveShot('good', w.start + 0.01, w, () => 0.9), { made: true, outcome: 'make' });
  assert.deepEqual(resolveShot('early', w.start - 0.02, w, () => 0.1), { made: true, outcome: 'rim-in' });
  assert.deepEqual(resolveShot('early', w.start - 0.02, w, () => 0.9), { made: false, outcome: 'rim-out' });
  assert.deepEqual(resolveShot('late', w.end + 0.02, w, () => 0.9), { made: false, outcome: 'rim-out' });
  assert.deepEqual(resolveShot('early', w.start - 0.2, w, () => 0.1), { made: false, outcome: 'short' });
  assert.deepEqual(resolveShot('late', w.end + 0.2, w, () => 0.1), { made: false, outcome: 'long' });
});

test('base points and meter speed', () => {
  assert.equal(getBasePoints('mid', false), 2);
  assert.equal(getBasePoints('dunk', false), 2);
  assert.equal(getBasePoints('layup', false), 2);
  assert.equal(getBasePoints('three', true), 3);
  assert.equal(getBasePoints('deep', true), 3);
  assert.equal(getBasePoints('heave', true), 3);
  for (const player of ROSTER) assert.ok(getMeterSpeed(player) > 0.5 && getMeterSpeed(player) < 2, `${player.id} meter speed`);
  assert.ok(getMeterSpeed(curry) < getMeterSpeed(shaq), 'quick release = calmer meter');
});

// The three-point check must use the half of the TARGET rim, not the half the
// shooter stands in (a full-court heave from inside the far arc is still a three).
test('a full-court shot at the far hoop counts as a three', () => {
  const fullCourt = getShotZone(curry, 0, 12, NORTH); // inside the SOUTH arc, shooting at the NORTH rim
  assert.equal(fullCourt.three, true);
  assert.equal(fullCourt.zone, 'heave');
  assert.equal(getShotZone(curry, 0, -12, SOUTH).three, true, 'mirror image');
  assert.equal(isThreePointer(0, -17, NORTH[2]), false, 'under your own hoop is still a two');
});
