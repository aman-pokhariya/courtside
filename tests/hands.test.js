// The ball in either hand: crossovers (court/dribbleMotion.js, play/Player.js),
// shots out of the left hand, and players who look after their ball
// (match/handles.js) or fall for a crossover (match/defender.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { getCharacter, ROSTER } from '../src/game/characters/roster.js';
import { HOOPS } from '../src/game/court/courtConfig.js';
import { PLAY_BALL_RADIUS } from '../src/game/court/dribbleMotion.js';
import { DuelGame } from '../src/game/match/duel.js';
import { Handles } from '../src/game/match/handles.js';
import { Court, DEFAULT_RULES } from '../src/game/play/Court.js';
import { Player } from '../src/game/play/Player.js';
import { flatDistance, rimPoint, toLocal } from '../src/game/play/space.js';

const STEP = 1 / 60;
const RIM = rimPoint(HOOPS[0]);
const RIGHT = -1;
const LEFT = 1;

function newCourt({ legend = 'curry', hand = RIGHT, x = 0, z = -9, rules = {} } = {}) {
  const court = new Court();
  const me = new Player(getCharacter(legend));
  const shots = [];
  court.rules = { ...DEFAULT_RULES, onShotResolved: (shot) => shots.push(shot), ...rules };
  court.setPlayers([me]);
  me.place(x, z, RIM);
  me.takeIn(hand);
  const until = (condition, seconds = 6, each = () => {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      if (condition()) return t;
      court.update(STEP);
      each(t);
    }
    return assert.fail(`not within ${seconds} s: ${condition}`);
  };
  return { court, me, shots, until };
}

test('a crossover brings the ball to the other hand: down once, up again, and never with a jump', () => {
  for (const hand of [RIGHT, LEFT]) for (const speed of [0, 4, 8]) for (let phase = 0; phase < 1; phase += 0.09) {
    const { court, me, until } = newCourt({ hand, z: 10 });
    Object.assign(me.wish, { x: 0, z: speed ? -1 : 0, gear: speed > 5 ? 'sprint' : 'run' });
    if (speed) until(() => me.speed > speed * 0.8, 3);
    until(() => Math.abs(me.bounce - phase) < 0.05, 3);
    assert.equal(Math.sign(me.dribble.ball.x), hand);
    court.changeHand();
    const what = `hand ${hand} speed ${speed} phase ${phase.toFixed(2)}`;
    assert.equal(me.hand, -hand, what);
    const last = me.dribble.ball.clone();
    let floors = 0;
    let falls = last.y;
    const seconds = until(() => !me.cross.active, 1, () => {
      const { ball } = me.dribble;
      assert.ok(ball.distanceTo(last) < 0.17, `${what}: ${ball.distanceTo(last).toFixed(3)} m in one step`);
      assert.ok(ball.y >= PLAY_BALL_RADIUS - 1e-9, what);
      if (ball.y > last.y && last.y < falls - 0.02) floors += 1;
      falls = ball.y > last.y ? -1 : falls;
      last.copy(ball);
    });
    assert.ok(seconds > 0.12 && seconds < 0.5, `${what}: ${seconds.toFixed(2)} s`);
    assert.ok(floors <= 1, what);
    assert.equal(Math.sign(me.dribble.ball.x), -hand, what);
    assert.ok(me.motion.isDribbling, 'and on it goes');
  }
});

test('pressed again during a crossover the ball comes straight back', () => {
  const { court, me, until } = newCourt();
  court.changeHand();
  until(() => me.cross.time > 0.2, 1);
  court.changeHand();
  assert.ok(me.crossesNext);
  until(() => !me.cross.active && !me.crossesNext, 1);
  assert.equal(me.hand, RIGHT);
  assert.ok(me.dribble.ball.x < 0);
});

test('good ball handlers change hands more quickly, and are faster for a moment afterwards', () => {
  const crossing = (id) => new Player(getCharacter(id)).crossing;
  assert.ok(crossing('kyrie') < crossing('iverson') && crossing('iverson') < crossing('curry') && crossing('curry') < crossing('shaq'));
  const { court, me, until } = newCourt({ z: 8 });
  Object.assign(me.wish, { x: 0, z: -1, gear: 'run' });
  let time = 0;
  until(() => (time += STEP) > 1.5, 2);
  const before = me.speed;
  court.changeHand();
  let top = 0;
  time = 0;
  until(() => (time += STEP) > 0.6, 1, () => { top = Math.max(top, me.speed); });
  assert.ok(top > before * 1.06, `${before.toFixed(2)} -> ${top.toFixed(2)}`);
});

test('no change of hands without the ball, during a shot or while the game stands', () => {
  const { court, me, until } = newCourt();
  court.paused = true;
  court.changeHand();
  court.paused = false;
  court.dead = true;
  court.changeHand();
  court.dead = false;
  assert.equal(me.hand, RIGHT);
  court.pressShoot();
  court.changeHand();
  assert.deepEqual([me.hand, me.action], [RIGHT, 'charging']);
  until(() => me.charge.value >= 0.74, 3);
  court.releaseShoot(me, 0.74);
  until(() => court.ball.state === 'flight', 2);
  court.changeHand();
  assert.equal(me.hand, RIGHT);
});

test('a jump shot out of the left hand is just as good, and the ball never jumps', () => {
  for (const hand of [RIGHT, LEFT]) {
    const { court, me, shots, until } = newCourt({ hand });
    const last = court.ball.position.clone();
    const watch = () => {
      assert.ok(court.ball.position.distanceTo(last) < 0.26, `${me.action} ${court.ball.position.distanceTo(last).toFixed(2)}`);
      last.copy(court.ball.position);
    };
    until(() => me.bounce > 0.3, 1);
    last.copy(court.ball.position);
    court.pressShoot();
    until(() => me.charge.value >= 0.74, 3, watch);
    court.releaseShoot(me, 0.74);
    until(() => court.ball.state === 'flight', 2, watch);
    until(() => shots.length, 3);
    assert.ok(shots[0].made);
  }
});

test('a layup goes up with the hand that has the ball', () => {
  for (const hand of [RIGHT, LEFT]) for (const { id } of ROSTER) {
    const { court, me, shots, until } = newCourt({ legend: id, hand, x: 1.2 * -hand, z: RIM.z + 7, rules: { noDunks: true } });
    until(() => flatDistance(me.position, RIM) < 2.6, 4, () => {
      const away = flatDistance(me.position, RIM);
      Object.assign(me.wish, { x: (RIM.x - me.position.x) / away, z: (RIM.z - me.position.z) / away, gear: 'run' });
    });
    assert.equal(me.hand, hand);
    court.pressShoot();
    assert.deepEqual([me.action, me.move.kind], ['layup', 'finger'], id);
    until(() => me.charge.value >= 0.74, 2);
    court.releaseShoot(me, 0.74);
    until(() => court.ball.state === 'flight', 2);
    const { x } = toLocal(new Vector3(), court.ball.position, me);
    assert.equal(Math.sign(x), hand, `${id} lets go at ${x.toFixed(2)}`);
    until(() => shots.length, 3);
    assert.ok(shots[0].made, id);
  }
});

test('a caught ball goes into the hand on the side it comes from', () => {
  const { court, me } = newCourt();
  for (const [x, hand] of [[0.8, LEFT], [-0.8, RIGHT], [0, RIGHT]]) {
    court.ball.setState('free');
    const { sin, cos } = { sin: Math.sin(me.yaw), cos: Math.cos(me.yaw) };
    court.ball.position.set(me.position.x + x * cos + 0.4 * sin, 1, me.position.z - x * sin + 0.4 * cos);
    court.give(me);
    assert.equal(me.hand, hand, `${x}`);
  }
});

// ---- looking after the ball ------------------------------------------------------------
function newDuel({ me = 'curry', other = 'kobe', random = Math.random } = {}) {
  const court = new Court();
  const [a, b] = [new Player(getCharacter(me)), new Player(getCharacter(other), { team: 1 })];
  court.setPlayers([a, b]);
  const game = new DuelGame({ court, players: [a, b], random });
  court.rules = game.rules();
  court.reset();
  game.set({ phase: 'live', ball: 0 });
  a.place(0, -9, RIM);
  b.place(0, -10, a.position);
  return { court, game, a, b };
}

test('somebody grabs: good hands change to the other side in time', () => {
  for (const [dodge, changes] of [[9, true], [-9, false]]) {
    const { court, game, a, b } = newDuel();
    const handles = new Handles(a, game, { dodge, reaction: 0.15, care: 0 });
    court.reach(b, 0.4);
    for (let t = 0; t < 0.45; t += STEP) {
      handles.react(STEP);
      a.update(STEP, court);
      b.update(STEP, court);
    }
    assert.equal(a.hand, changes ? LEFT : RIGHT, `${dodge}`);
  }
});

test('a computer player keeps the ball away from the defender', () => {
  const { game, a, b } = newDuel();
  const handles = new Handles(a, game, { dodge: 0, reaction: 1, care: 50 });
  // a looks at the rim (-z): their right hand is at +x
  for (const [x, hand] of [[0.8, LEFT], [-0.8, RIGHT]]) {
    b.place(x, -9.3, a.position);
    let safe = 0;
    for (let t = 0; t < 20; t += STEP) {
      handles.protect(STEP);
      a.cross.active = false;
      if (a.hand === hand) safe += STEP;
    }
    assert.ok(safe > 13, `defender at ${x}: safe for ${safe.toFixed(1)} of 20 s`);
  }
});

test('the setting "change hands by itself" does it for you, and only then', () => {
  for (const autoHand of [true, false]) {
    let changes = 0;
    for (let i = 0; i < 12; i += 1) {
      const { court, game, a, b } = newDuel({ random: () => 0.3 });
      court.autoHand = autoHand;
      court.reach(b, 0.45);
      for (let t = 0; t < 0.55; t += STEP) {
        if (b.action !== 'reaching') break;
        game.lookAfter && court.autoHand && game.lookAfter(a, STEP);
        a.update(STEP, court);
        b.update(STEP, court);
      }
      changes += Number(a.hand === LEFT);
    }
    assert.equal(changes, autoHand ? 12 : 0);
  }
});

test('a crossover right in front of a computer player can send them the wrong way', () => {
  const see = ({ random, gap = 1, me = 'kyrie' }) => {
    const { game, a, b } = newDuel({ me, random: () => random });
    b.place(0, -9 - gap, a.position);
    const { defend } = game.brains.get(b);
    defend.man = a;
    a.hand = LEFT; // it came from the right, which is at +x
    defend.seesCross(a);
    return defend;
  };
  const fooled = see({ random: 0 });
  assert.ok(fooled.fooled > 0.2 && fooled.seen.x > 2, 'they go with the first hand');
  assert.ok(!(see({ random: 0.99 }).fooled > 0), 'not every time');
  assert.ok(!(see({ random: 0, gap: 4 }).fooled > 0), 'not from far away');
  // The more often they see it, the less it works.
  const { game, a, b } = newDuel({ me: 'kyrie', random: () => 0.3 });
  const { defend } = game.brains.get(b);
  defend.man = a;
  defend.seesCross(a);
  assert.ok(defend.fooled > 0);
  defend.fooled = 0;
  defend.seesCross(a);
  assert.equal(defend.fooled, 0);
});
