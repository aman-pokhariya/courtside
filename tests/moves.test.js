// Layups, fakes and step-backs (src/game/play/moves), played in Node.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { getCharacter, ROSTER } from '../src/game/characters/roster.js';
import { parsePack } from '../src/game/loading/pack.js';
import { COURT_BOUNDS, HOOPS } from '../src/game/court/courtConfig.js';
import { METER_CENTER } from '../src/game/modes/scoring.js';
import { Court, DEFAULT_RULES } from '../src/game/play/Court.js';
import { sampleKeys, sampleLine } from '../src/game/play/keys.js';
import { chooseLayup, LAYUPS } from '../src/game/play/moves/layup.js';
import { Player } from '../src/game/play/Player.js';
import { rimDistance, rimPoint, toLocal, toWorld } from '../src/game/play/space.js';

const STEP = 1 / 60;
const NORTH = rimPoint(HOOPS[0]);

function newCourt({ legend = 'curry', x = 0, z = -9, hoop = HOOPS[0], rules = {} } = {}) {
  const court = new Court();
  const me = new Player(getCharacter(legend));
  const results = [];
  court.rules = { ...DEFAULT_RULES, onShotResolved: (shot) => results.push(shot), ...rules };
  court.setPlayers([me]);
  me.place(x, z, rimPoint(hoop));
  const until = (condition, seconds = 6, each = () => {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      if (condition()) return;
      court.update(STEP);
      each();
    }
    assert.fail(`not within ${seconds} s: ${condition}`);
  };
  // Runs at a point (or along a direction) until `reach` metres from the rim.
  const runAt = (reach, gear, goal = rimPoint(hoop)) => until(() => rimDistance(me.position, hoop) <= reach, 6, () => {
    const [dx, dz] = [goal.x - me.position.x, goal.z - me.position.z];
    const length = Math.hypot(dx, dz) || 1;
    Object.assign(me.wish, { x: dx / length, z: dz / length, gear });
  });
  return { court, me, results, until, runAt };
}

// The way into each layup on a hoop.
const WAYS = {
  finger: { from: [1.6, 6.8], reach: 2.5, gear: 'run' },
  floater: { from: [1, 8], reach: 3.8, gear: 'run' },
  reverse: { from: [6.5, 0.6], reach: 2.6, gear: 'run' },
  euro: { from: [-3.2, 8.8], reach: 3.9, gear: 'sprint', goal: [1.6, 1.8] },
  power: { from: [1, 1.4] },
};
function startLayup(kind, legend, hoop = HOOPS[0], mirror = 1) {
  const { from: [x, out], reach, gear, goal } = WAYS[kind];
  const at = ([a, b]) => ({ x: a * mirror, z: hoop.rim[2] + hoop.dirZ * b });
  const game = newCourt({ legend, hoop, ...at([x, out]) });
  if (reach) game.runAt(reach, gear, goal && at(goal));
  else for (let i = 0; i < 20; i += 1) game.court.update(STEP);
  game.court.pressShoot();
  return game;
}

test('the way you come decides which layup it is', () => {
  const way = { distance: 2.4, toward: 5, across: 0, sprinting: false, baseline: false, blocked: false };
  assert.equal(chooseLayup(way), 'finger');
  assert.equal(chooseLayup({ ...way, baseline: true }), 'reverse');
  assert.equal(chooseLayup({ ...way, blocked: true }), 'euro');
  assert.equal(chooseLayup({ ...way, sprinting: true, across: 0.5 }), 'euro');
  assert.equal(chooseLayup({ ...way, distance: 3.6 }), 'floater');
  assert.equal(chooseLayup({ ...way, distance: 1.4, toward: 2 }), 'power');
  assert.equal(chooseLayup({ ...way, distance: 1.2, toward: 0 }), 'power');
  assert.equal(chooseLayup({ ...way, distance: 3, toward: 0 }), null, 'standing further out is a jump shot');
  assert.equal(chooseLayup({ ...way, distance: 6 }), null);
  assert.equal(chooseLayup({ ...way, distance: 2.4, toward: -4 }), null, 'running away from the rim');
});

test('every layup goes in with a good release, for every legend, at both hoops and from both sides', () => {
  for (const { id } of ROSTER) {
    for (const kind of Object.keys(LAYUPS)) {
      for (const [hoop, mirror] of [[HOOPS[0], 1], [HOOPS[0], -1], [HOOPS[1], 1]]) {
        const label = `${id} ${kind} ${hoop.id} ${mirror}`;
        const game = startLayup(kind, id, hoop, mirror);
        const { me, court } = game;
        // Dunkers dunk when they stand at the rim or sprint at it.
        if (me.action === 'dunking') { assert.ok(me.character.stats.dunk >= 55, label); continue; }
        assert.equal(me.action, 'layup', label);
        assert.equal(me.charge.zone.three, false);
        assert.ok(court.meter.charging || me.isCharging, 'the meter runs');
        game.until(() => me.charge.value >= METER_CENTER, 2);
        me.charge.value = METER_CENTER;
        court.releaseShoot();
        assert.equal(court.ball.shot.style, kind, label);
        assert.equal(court.ball.state, 'held', `${label}: the ball leaves later, at the top of the jump`);
        let fastest = 0;
        let highest = 0;
        game.until(() => court.ball.state === 'flight', 2, () => {
          fastest = Math.max(fastest, me.speed);
          highest = Math.max(highest, me.lift);
        });
        assert.ok(fastest < 10.5, `${label}: ${fastest.toFixed(1)} m/s is faster than a human`);
        assert.ok(highest > 0.3 && highest < 0.65, `${label}: jumps ${highest.toFixed(2)} m`);
        assert.ok(court.ball.position.y > 2.6 && court.ball.position.y < 3.3, `${label}: lets go at ${court.ball.position.y.toFixed(2)} m`);
        assert.ok(rimDistance(court.ball.position, hoop) < (kind === 'floater' ? 3 : 0.75), `${label}: lets go ${rimDistance(court.ball.position, hoop).toFixed(2)} m from the rim`);
        game.until(() => game.results.length > 0, 3);
        assert.equal(game.results[0].made, true, label);
        game.until(() => me.action === 'free', 2);
        assert.ok((me.position.z - hoop.backboardZ) * hoop.dirZ > 0.2, `${label}: ends behind the glass`);
        assert.ok(Math.abs(me.position.x) <= COURT_BOUNDS.maxX);
        assert.equal(me.lift, 0);
      }
    }
  }
});

test('a good release on a layup can go off the glass and still falls through the rim', () => {
  for (const kind of ['finger', 'reverse', 'euro']) {
    const game = startLayup(kind, 'curry');
    game.court.releaseShoot();
    Object.assign(game.court.ball.shot, { outcome: 'make', made: true });
    let glass = Infinity;
    game.until(() => game.results.length > 0, 4, () => {
      if (game.court.ball.state === 'flight') glass = Math.min(glass, game.court.ball.position.z - HOOPS[0].backboardZ);
    });
    assert.equal(game.results[0].made, true, kind);
    assert.ok(glass > 0.2 && glass < 0.35, `${kind}: comes ${glass.toFixed(2)} m from the board`);
  }
});

test('letting go too early or never misses, and the ball always gets decided', () => {
  for (const early of [true, false]) {
    const game = startLayup('finger', 'kyrie');
    if (early) game.court.releaseShoot();
    game.until(() => game.results.length > 0, 5);
    assert.equal(game.results.length, 1);
    assert.equal(game.results[0].grade, early ? 'early' : 'late');
    if (early) assert.equal(game.results[0].made, false);
    game.until(() => game.me.action === 'free', 2);
  }
});

test('good dunkers lay it in while running, and dunk with Shift', () => {
  for (const [gear, action] of [['run', 'layup'], ['sprint', 'dunking']]) {
    const game = newCourt({ legend: 'lebron', x: 1, z: -12 });
    game.runAt(2.2, gear);
    game.court.pressShoot();
    assert.equal(game.me.action, action, gear);
  }
});

test('modes with a ring or a fixed place have no layups, fakes or step-backs', () => {
  for (const rules of [{ spot: { x: 0, z: -17.5, radius: 1 } }, { movementLocked: true }]) {
    const game = newCourt({ x: 0, z: -17.3, rules });
    game.court.fake();
    game.court.stepBack();
    assert.equal(game.me.action, 'free');
    game.court.pressShoot();
    assert.equal(game.me.action, 'charging');
  }
});

test('a fake brings the ball up and back down; holding the button shoots', () => {
  const game = newCourt();
  for (let i = 0; i < 20; i += 1) game.court.update(STEP);
  game.court.fake();
  assert.equal(game.me.action, 'faking');
  let highest = 0;
  game.until(() => game.me.action === 'free', 2, () => { highest = Math.max(highest, game.court.ball.position.y); });
  assert.ok(highest > 1.6, `the ball only got to ${highest.toFixed(2)} m`);
  assert.equal(game.court.ball.holder, game.me);
  assert.equal(game.results.length, 0);

  game.court.fake();
  game.court.pressShoot(); // during the fake
  game.until(() => game.me.action === 'charging', 1);
  game.until(() => game.me.charge.value >= METER_CENTER, 2);
  game.me.charge.value = METER_CENTER;
  game.court.releaseShoot();
  game.until(() => game.results.length > 0, 4);
  assert.equal(game.results[0].made, true);
});

test('a step-back goes away from the hoop, or to the side you steer to', () => {
  for (const [wish, sideways] of [[0, 0], [1, 1], [-1, -1]]) {
    const game = newCourt({ z: -11 });
    for (let i = 0; i < 20; i += 1) game.court.update(STEP);
    const before = game.me.position.clone();
    game.me.wish.x = wish;
    game.court.stepBack();
    game.me.wish.x = 0;
    game.until(() => game.me.action !== 'stepping back', 1);
    const moved = game.me.position.clone().sub(before);
    assert.ok(moved.length() > 1.6 && moved.length() < 2.3, `${moved.length().toFixed(2)} m`);
    assert.ok(moved.z > 0.7, 'away from the hoop');
    if (sideways) assert.ok(moved.x * sideways > 1, `to the side: ${moved.x.toFixed(2)}`);
    game.until(() => game.me.action === 'free', 1);
    assert.equal(game.court.ball.holder, game.me);
  }
  // At the edge of the court it stops there.
  const edge = newCourt({ x: 0, z: COURT_BOUNDS.maxZ - 0.3 });
  edge.court.rules.hoopFor = () => HOOPS[0];
  edge.court.stepBack();
  edge.until(() => edge.me.action === 'free', 2);
  assert.ok(edge.me.position.z <= COURT_BOUNDS.maxZ);
});

test('the hands and the ball agree about where they are, also while leaning', () => {
  const player = new Player(getCharacter('shaq'));
  player.place(2, -5, NORTH);
  Object.assign(player, { yaw: 0.8, lean: 0.2, lift: 0.4 });
  const local = new Vector3(-0.2, 2.1, 0.4);
  const there = toWorld(new Vector3(), local, player);
  assert.ok(toLocal(new Vector3(), there, player).distanceTo(local) < 1e-9);
  // Leaning to the right moves the head to the right hand's side.
  Object.assign(player, { yaw: 0, lean: 0.2, lift: 0 });
  assert.ok(toWorld(new Vector3(), new Vector3(0, 1.8, 0), player).x < 2);
});

test('smooth paths go through their points and stop at the ends', () => {
  const keys = [[0, 1, 5], [0.5, 3, 5], [0.6, 2, 6], [2, 0, 0]];
  for (const [time, ...values] of keys) assert.deepEqual(sampleKeys(keys, time).map((v) => Math.round(v * 1e6) / 1e6), values);
  assert.deepEqual(sampleKeys(keys, -1), [1, 5]);
  assert.deepEqual(sampleKeys(keys, 9), [0, 0]);
  assert.equal(sampleLine([[0, 2], [1, 4]], 0.5), 3);
  assert.equal(sampleLine([[0, 2], [1, 4]], 7), 4);
});

test('the recordings that the moves need are in the game', () => {
  const bytes = readFileSync(new URL('../public/models/humans/moves.bin', import.meta.url));
  const { meta, arrays } = parsePack(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  for (const [kind, { clip, clock }] of Object.entries(LAYUPS)) {
    const { from, frames } = meta.clips[clip];
    const to = from + (frames - 1) / meta.fps;
    for (const [, time] of clock) assert.ok(time >= from && time <= to + 1e-6, `${kind}: second ${time} is not in "${clip}"`);
    assert.equal(arrays[`${clip}.turns`].length, frames * meta.bones.length * 4);
    assert.equal(arrays[`${clip}.hips`].length, frames);
    // Feet on the floor: the hips stay below standing height and above a deep squat.
    for (const height of arrays[`${clip}.hips`]) assert.ok(height > -0.4 && height < 0.06, `${clip}: hips at ${height}`);
  }
});

// Browsers that round their clock report two pictures at the same moment.
test('a step of 0 seconds changes nothing, in no move', () => {
  const moves = {
    layup: () => startLayup('finger', 'curry'),
    dunk: () => { const game = newCourt({ legend: 'lebron', x: 0.5, z: -16.6 }); game.court.pressShoot(); return game; },
    fake: () => { const game = newCourt({ x: 2, z: -11 }); game.court.fake(); return game; },
    'step back': () => { const game = newCourt({ x: 2, z: -11 }); game.court.stepBack(); return game; },
    crossover: () => { const game = newCourt({ x: 2, z: -11 }); game.court.changeHand(); return game; },
  };
  for (const [name, start] of Object.entries(moves)) {
    const { court, me } = start();
    for (let i = 0; i < 90; i += 1) {
      const before = me.position.clone();
      court.update(0);
      assert.ok(me.position.equals(before), name);
      court.update(STEP);
      assert.ok([me.position.x, me.position.z, me.speed, me.yaw, court.ball.position.y].every(Number.isFinite), `${name}, step ${i}`);
    }
  }
});
