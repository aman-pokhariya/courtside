// The game world (src/game/play) on its own: plays real games in Node, step by
// step, without a browser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacter, ROSTER } from '../src/game/characters/roster.js';
import { COURT_BOUNDS, HOOPS } from '../src/game/court/courtConfig.js';
import { METER_CENTER } from '../src/game/modes/scoring.js';
import { Court, DEFAULT_RULES } from '../src/game/play/Court.js';
import { Player } from '../src/game/play/Player.js';
import { flatDistance, rimPoint } from '../src/game/play/space.js';
import { gameEvents } from '../src/game/state/events.js';
import { live } from '../src/game/state/live.js';

const STEP = 1 / 60;
const NORTH = rimPoint(HOOPS[0]);

function newCourt({ legend = 'curry', x = 0, z = -9, rules = {} } = {}) {
  const court = new Court();
  const me = new Player(getCharacter(legend));
  const log = { shots: [], results: [], states: [], said: [] };
  court.rules = {
    ...DEFAULT_RULES,
    onShotTaken: (shot) => log.shots.push(shot),
    onShotResolved: (shot) => log.results.push(shot),
    onBallState: (state) => log.states.push(state),
    say: (text) => log.said.push(text),
    ...rules,
  };
  court.setPlayers([me]);
  me.place(x, z, NORTH);
  const run = (seconds, each) => {
    for (let t = 0; t < seconds; t += STEP) {
      court.update(STEP);
      each?.(t);
      assert.ok(Number.isFinite(court.ball.position.length() + me.position.length()), 'a position became NaN');
    }
  };
  const until = (condition, seconds = 8) => {
    for (let t = 0; t < seconds; t += STEP) {
      if (condition()) return t;
      court.update(STEP);
    }
    assert.fail(`not within ${seconds} s: ${condition}`);
  };
  return { court, me, log, run, until };
}

// Holds the button until the needle is at `power`, then lets go.
function shootAt(game, power) {
  game.court.pressShoot();
  assert.equal(game.me.action, 'charging');
  game.until(() => game.me.charge.value >= power, 3);
  game.me.charge.value = power;
  game.court.releaseShoot();
}

test('a perfect release is a swish: the ball falls through the rim', () => {
  const game = newCourt();
  game.run(0.5);
  shootAt(game, METER_CENTER);
  assert.equal(game.log.shots.length, 1);
  game.until(() => game.log.results.length > 0);
  const [shot] = game.log.results;
  assert.equal(shot.made, true);
  assert.equal(shot.swish, true);
  assert.equal(shot.grade, 'perfect');
  assert.equal(shot.player, game.me);
  assert.ok(flatDistance(game.court.ball.position, NORTH) < 0.05, 'the ball is not under the rim');
  assert.equal(game.court.nets.north.current, 1, 'the net should jump');
});

test('every outcome ends where it says, and always with one result', () => {
  for (const outcome of ['swish', 'make', 'rim-in', 'rim-out', 'short', 'long']) {
    for (const [x, z] of [[0, -9], [-9.8, -18], [6, -13], [0, 4]]) {
      const game = newCourt({ x, z });
      game.run(0.4);
      shootAt(game, METER_CENTER);
      const { shot } = game.court.ball;
      shot.outcome = outcome;
      shot.made = ['swish', 'make', 'rim-in'].includes(outcome);
      game.until(() => game.log.results.length > 0);
      game.run(4);
      assert.equal(game.log.results.length, 1, `${outcome} from ${x},${z}`);
      assert.equal(game.log.results[0].made, ['swish', 'make', 'rim-in'].includes(outcome), `${outcome} from ${x},${z}`);
    }
  }
});

test('early and late releases miss short and long', () => {
  for (const [power, grade] of [[0.3, 'early'], [0.98, 'late']]) {
    const game = newCourt();
    game.run(0.4);
    shootAt(game, power);
    game.until(() => game.log.results.length > 0);
    assert.equal(game.log.results[0].grade, grade);
    assert.equal(game.log.results[0].made, false);
  }
});

test('the ball never drops into the floor and leaves the hand above the head', () => {
  for (const { id } of ROSTER) {
    const game = newCourt({ legend: id });
    let released = null;
    const off = gameEvents.on('shot:leave', () => { released = game.court.ball.position.clone(); });
    game.run(0.4);
    shootAt(game, METER_CENTER);
    game.run(4, () => assert.ok(game.court.ball.position.y > 0.08, `${id}: ball at ${game.court.ball.position.y}`));
    off();
    assert.ok(released.y > game.me.character.heightM, `${id} lets go at ${released.y}`);
  }
});

test('the ball comes back by itself when the mode says so', () => {
  const game = newCourt({ rules: { ballGoesTo: () => game.me } });
  game.run(0.4);
  shootAt(game, 0.3);
  game.until(() => game.log.results.length > 0);
  const seconds = game.until(() => game.court.ball.holder === game.me, 5);
  assert.ok(seconds < 3, `the ball took ${seconds} s`);
});

test('pressing shoot while the ball is on its way shoots as soon as it lands', () => {
  const game = newCourt({ rules: { ballGoesTo: () => game.me } });
  game.run(0.4);
  shootAt(game, METER_CENTER);
  game.until(() => game.court.ball.receiver === game.me, 8);
  game.court.pressShoot();
  assert.equal(game.me.action, 'free');
  game.until(() => game.me.action === 'charging', 3);
  // Letting go before it lands calls it off.
  game.court.cancelShoot();
  game.court.releaseShoot();
  assert.equal(game.me.shootsNext, false);
});

test('a missed shot in free play stays loose until you run to it', () => {
  const game = newCourt();
  game.run(0.4);
  shootAt(game, 0.3);
  game.until(() => game.court.ball.state === 'loose' || game.court.ball.holder === game.me, 30);
  if (game.court.ball.holder !== game.me) {
    game.until(() => {
      const { ball } = game.court;
      game.me.wish.x = ball.position.x - game.me.position.x;
      game.me.wish.z = ball.position.z - game.me.position.z;
      return ball.holder === game.me;
    }, 12);
  }
  assert.equal(game.court.ball.state, 'held');
});

test('R brings back a loose ball, but not one that is still a shot', () => {
  const game = newCourt();
  game.run(0.4);
  shootAt(game, 0.3);
  game.until(() => game.court.ball.state === 'flight');
  game.court.recallBall();
  assert.equal(game.court.ball.state, 'flight');
  game.until(() => game.log.results.length > 0);
  game.court.recallBall();
  game.until(() => game.court.ball.holder === game.me, 4);
});

test('outside the glowing ring you cannot shoot', () => {
  const game = newCourt({ rules: { spot: { x: 5, z: -12, radius: 1.1 } } });
  game.run(0.2);
  game.court.pressShoot();
  assert.equal(game.me.action, 'free');
  assert.match(game.log.said.at(-1), /ring/);
  game.me.place(5.2, -12.2, NORTH);
  game.court.pressShoot();
  assert.equal(game.me.action, 'charging');
});

test('a good dunker dunks at the rim, and lands on the court side of it', () => {
  const game = newCourt({ legend: 'jordan', x: 0.4, z: -16.4 });
  game.run(0.2);
  const heights = [];
  const off = gameEvents.on('dunk', ({ power }) => assert.ok(power > 0.5));
  game.court.pressShoot();
  assert.equal(game.me.action, 'dunking');
  game.run(2.5, () => heights.push(game.me.lift));
  off();
  assert.equal(game.log.results.length, 1);
  assert.equal(game.log.results[0].zone, 'dunk');
  assert.ok(Math.max(...heights) > 0.35, 'no jump');
  assert.equal(game.me.action, 'free');
  assert.equal(game.me.lift, 0);
  assert.ok(game.me.position.z > NORTH.z, 'landed behind the backboard');
});

test('nobody moves or shoots while the court is locked or paused', () => {
  const game = newCourt();
  game.court.locked = true;
  game.court.pressShoot();
  assert.equal(game.me.action, 'free');
  game.court.locked = false;
  game.court.paused = true;
  const before = game.me.position.clone();
  game.me.wish.x = 1;
  game.run(0.5);
  assert.deepEqual(game.me.position, before);
});

test('players run at their own pace and stay on the court', () => {
  const game = newCourt({ legend: 'iverson' });
  Object.assign(game.me.wish, { x: 1, z: 0, gear: 'sprint' });
  game.run(6);
  assert.equal(game.me.position.x, COURT_BOUNDS.maxX);
  Object.assign(game.me.wish, { x: -1, z: 0, gear: 'run' });
  game.run(0.8);
  assert.equal(game.me.motion.moveState, 'run');
});

test('the display reads the player and the ball from live', () => {
  const game = newCourt({ x: 3, z: 2 });
  game.run(0.1);
  assert.equal(live.player.position.x, 3);
  assert.equal(live.ball.held, true);
  assert.equal(live.players.length, 1);
});

test('two players never stand inside each other, and slip past when they meet', () => {
  const game = newCourt({ legend: 'curry', x: 0, z: -6 });
  const shaq = new Player(getCharacter('shaq'), { team: 1 });
  game.court.setPlayers([game.me, shaq]);
  const apart = () => flatDistance(game.me.position, shaq.position);
  game.me.place(0, -4, NORTH);
  shaq.place(0, -10, NORTH);
  Object.assign(game.me.wish, { x: 0, z: -1, gear: 'run' });
  Object.assign(shaq.wish, { x: 0, z: 1, gear: 'run' });
  game.run(3, () => assert.ok(apart() > 0.5, `${apart()}`));
  assert.ok(game.me.position.z < -9 && shaq.position.z > -5, 'they got past each other');

  // Whoever stands firm hardly moves when somebody runs into them.
  game.me.reset();
  shaq.reset();
  game.me.place(0, -4, NORTH);
  shaq.place(0, -7, NORTH);
  Object.assign(game.me.wish, { x: 0, z: -1, gear: 'run' });
  game.run(0.7);
  assert.ok(Math.hypot(shaq.position.x, shaq.position.z + 7) < 0.25, `pushed to ${shaq.position.x.toFixed(2)}, ${shaq.position.z.toFixed(2)}`);
});
