// Defence against other legends (src/game/play), played in Node: pressure on a
// shot, blocks, steals, rebounds and bodies that don't run through each other.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacter, ROSTER } from '../src/game/characters/roster.js';
import { HOOPS } from '../src/game/court/courtConfig.js';
import { Court, DEFAULT_RULES } from '../src/game/play/Court.js';
import { sideInView, aimAt, guardedEase, inFront, isGuarded, isShielded, pressureBy, stealChance } from '../src/game/play/defence.js';
import { airTime, leapOf } from '../src/game/play/moves/jump.js';
import { chooseFinish } from '../src/game/play/moves/layup.js';
import { Player } from '../src/game/play/Player.js';
import { flatDistance, rimPoint } from '../src/game/play/space.js';
import { BODY_GAP } from '../src/game/play/tuning.js';

const STEP = 1 / 60;
const RIM = rimPoint(HOOPS[0]);
const AREA = { minX: -11.6, maxX: 11.6, minZ: -21.4, maxZ: 1.5 };

// Two players in a live game: you with the ball, the other `gap` metres in front.
function newDuel({ me = 'curry', other = 'kobe', z = -9, gap = 1, rules = {} } = {}) {
  const court = new Court();
  const [a, b] = [new Player(getCharacter(me)), new Player(getCharacter(other), { team: 1 })];
  const log = [];
  court.rules = {
    ...DEFAULT_RULES,
    live: true,
    area: AREA,
    hoopFor: () => HOOPS[0],
    onKnocked: (how, by, from) => log.push([how, by, from]),
    onShotResolved: (shot) => log.push(['shot', shot]),
    onBallTaken: (player) => log.push(['taken', player]),
    ...rules,
  };
  court.setPlayers([a, b]);
  a.place(0, z, RIM);
  b.place(0, z - gap, a.position);
  const until = (condition, seconds = 6, each = () => {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      if (condition()) return t;
      court.update(STEP);
      each(t);
    }
    return assert.fail(`not within ${seconds} s: ${condition}`);
  };
  return { court, a, b, log, until };
}

test('a defender bothers a shot more the closer, taller and more in front they are', () => {
  const { a, b } = newDuel();
  const at = (x, z) => { b.place(x, z, a.position); return pressureBy(b, a, RIM); };
  const distances = [0.8, 1.2, 1.6, 2, 2.6].map((gap) => at(0, -9 - gap));
  assert.deepEqual(distances, [...distances].sort((p, q) => q - p));
  assert.ok(distances[0] > 0.7 && distances[4] === 0, `${distances}`);
  assert.ok(at(0, -10) > at(1, -9) && at(1, -9) > at(0, -8), 'in front, beside, behind');
  assert.ok(Math.abs(inFront({ position: { x: 0, z: -12 } }, a, RIM) - 1) < 1e-9);

  const small = new Player(getCharacter('iverson'), { team: 1 });
  const tall = new Player(getCharacter('shaq'), { team: 1 });
  [small, tall].forEach((player) => player.place(0, -10.4, a.position));
  assert.ok(pressureBy(tall, a, RIM) > pressureBy(small, a, RIM));

  // Up with the hands it's harder to shoot, and against someone off balance easy.
  b.place(0, -10.4, a.position);
  const standing = pressureBy(b, a, RIM);
  Object.assign(b, { action: 'jumping', lift: 0.4 });
  assert.ok(pressureBy(b, a, RIM) > standing * 1.4);
  Object.assign(b, { action: 'stumbling', lift: 0 });
  assert.ok(pressureBy(b, a, RIM) < standing * 0.5);
});

test('the green gets smaller with the pressure, but never disappears', () => {
  assert.equal(guardedEase(0), 1);
  assert.ok(guardedEase(0.5) < 0.5 && guardedEase(1) > 0.1);
  const { court, a, b } = newDuel({ gap: 4, rules: { greenWindow: (player, zone, ease = 1) => DEFAULT_RULES.greenWindow(player, zone, ease * guardedEase(court.pressureOn(player))) } });
  court.pressShoot();
  court.update(STEP);
  const open = a.charge.window.width;
  b.place(0, -10, a.position);
  court.update(STEP);
  assert.ok(a.charge.window.width < open * 0.6, 'a defender who comes closer after you pressed counts too');
});

test('a defender in the way means no dunk; a very strong player goes over a small one', () => {
  const { court, a, b } = newDuel({ me: 'lebron', other: 'curry', z: -16.9, gap: 0.8 });
  assert.ok(isGuarded(a, court.players, RIM));
  assert.equal(chooseFinish(a, HOOPS[0], { blocked: false }), 'dunk');
  assert.notEqual(chooseFinish(a, HOOPS[0], { blocked: true }), 'dunk');
  b.place(0, -15.5, a.position);
  assert.ok(!isGuarded(a, court.players, RIM), 'someone behind you is not in the way');
  const shaq = new Player(getCharacter('shaq'));
  shaq.place(0, -16.9, RIM);
  b.place(0, -17.7, shaq.position);
  assert.ok(!isGuarded(shaq, [shaq, b], RIM));
});

test('a well-timed jump right in front blocks a jump shot', () => {
  const { court, a, b, log, until } = newDuel({ me: 'curry', other: 'durant', gap: 0.75, rules: { blockReach: () => 0.5 } });
  court.pressShoot();
  until(() => a.isCharging && a.charge.value >= 0.42, 3); // 0.3 s before the green
  court.jump(b);
  until(() => a.charge.value >= 0.74, 3);
  court.releaseShoot(a, 0.74); // a perfect release
  until(() => log.length > 0, 2);
  assert.equal(log[0][0], 'shot');
  const [, shot] = log[0];
  assert.ok(shot.blocked && !shot.made, 'it does not count');
  assert.deepEqual(log[1].slice(0, 2), ['block', b]);
  assert.equal(court.ball.state, 'free');
  assert.ok(court.ball.velocity.z > 0, 'away from the basket');
});

test('a jump far away or much too early blocks nothing', () => {
  for (const [gap, wait] of [[3.2, 0], [0.75, 0.75]]) {
    const { court, a, b, log, until } = newDuel({ me: 'curry', other: 'durant', gap });
    court.pressShoot();
    until(() => a.isCharging && a.charge.value >= 0.74 - wait, 3);
    court.jump(b);
    until(() => a.charge.value >= 0.74, 3);
    court.releaseShoot(a, 0.74);
    until(() => log.length > 0, 4);
    assert.ok(log[0][1].made && !log[0][1].blocked, `gap ${gap}: ${log[0][1].outcome}`);
  }
});

test('a grab takes the ball or knocks it loose, or leaves the defender off balance', () => {
  const seen = new Set();
  for (let i = 0; i < 80 && seen.size < 2; i += 1) {
    const { court, a, b, log, until } = newDuel({ rules: { chanceToSteal: () => 1 } });
    court.reach(b);
    assert.equal(b.action, 'reaching');
    until(() => log.length > 0, 1);
    const [how, by, from] = log[0];
    assert.deepEqual([by, from], [b, a]);
    assert.ok(a.noHands > 0.5, 'you can not just take it back');
    seen.add(how);
    if (how === 'strip') assert.equal(court.ball.holder, b);
    else {
      assert.equal(court.ball.holder, null);
      // The thief has the best way to it.
      until(() => court.ball.holder, 3, () => {
        const { position } = court.ball;
        for (const player of [a, b]) {
          const away = flatDistance(player.position, position) || 1;
          Object.assign(player.wish, { x: (position.x - player.position.x) / away, z: (position.z - player.position.z) / away, gear: 'sprint' });
        }
      });
    }
    assert.equal(court.ball.holder, b);
  }
  assert.deepEqual([...seen].sort(), ['steal', 'strip'], 'both happen');

  const miss = newDuel({ rules: { chanceToSteal: () => 0 } });
  miss.court.reach(miss.b);
  const seconds = miss.until(() => miss.b.action === 'free', 2);
  assert.ok(seconds > 0.6, `${seconds}`);
  assert.equal(miss.court.ball.holder, miss.a);
});

test('a grab in the moment before the ball leaves the hand: no shot, and the ball stays in play', () => {
  for (let wait = 0; wait < 0.34; wait += 0.04) {
    const { court, a, b, log, until } = newDuel({ rules: { chanceToSteal: () => 1 } });
    court.pressShoot();
    until(() => a.charge.value >= 0.74, 3);
    court.releaseShoot(a, 0.74);
    assert.ok(court.ball.shot, 'let go of the button');
    let time = 0;
    until(() => (time += STEP) > wait, 1);
    court.reach(b);
    until(() => log.length > 0, 2);
    if (log[0][0] === 'shot') continue; // too late, it was in the air
    assert.equal(court.ball.shot, null);
    until(() => court.ball.holder, 4);
    assert.equal(court.ball.holder, b);
    assert.ok(!log.some(([what]) => what === 'shot'), 'it does not count as a try');
    let last = a.lift;
    until(() => a.action === 'free', 2, () => { assert.ok(a.lift <= last, 'down again at once'); last = a.lift; });
    assert.equal(last, 0);
    until(() => (time += STEP) > 3, 4, () => assert.equal(a.lift, 0, 'and nobody jumps without a ball'));
  }
});

test('jumping again only works with both feet on the floor', () => {
  const { court, a, b, until } = newDuel({ gap: 6 });
  court.pressShoot();
  until(() => a.charge.value >= 0.74, 3);
  court.releaseShoot(a, 0.74);
  until(() => court.ball.state !== 'held', 2);
  assert.ok(a.isInTheAir && a.action === 'free');
  court.jump(a);
  assert.equal(a.action, 'free', 'still in the air');
  until(() => !a.isInTheAir, 1);
  court.jump(a);
  assert.equal(a.action, 'jumping');
  until(() => a.action === 'free', 2);
  let highest = 0;
  let time = 0;
  until(() => (time += STEP) > 1, 2, () => { highest = Math.max(highest, a.lift); });
  assert.equal(highest, 0, 'no second hop afterwards');
  assert.equal(b.action, 'free');
});

test('a grab goes for one hand: with the ball in the other one it misses, and the defender stumbles', () => {
  const missed = [];
  const stumbles = (me) => {
    const { court, a, b, log, until } = newDuel({ me, rules: { chanceToSteal: () => 1, onMissedReach: (thief, holder, how) => missed.push(how) } });
    court.reach(b, 0.4); // everybody can see it coming for 0.4 s
    assert.equal(court.threat?.victim, a);
    until(() => court.threat.left < 0.35, 1);
    assert.equal(court.ball.holder, a, 'not yet');
    court.changeHand();
    assert.equal(court.threat, null, 'now it goes for the wrong hand');
    until(() => b.action === 'stumbling', 1);
    assert.equal(missed.at(-1), 'dodged');
    const seconds = until(() => b.action === 'free', 3);
    assert.deepEqual([court.ball.holder, log.length], [a, 0]);
    return seconds;
  };
  const usual = stumbles('curry');
  assert.ok(usual > 0.8, `${usual}`);
  assert.ok(stumbles('kyrie') > usual * 1.2, 'longer against the ankle breaker');
});

test('the dot: on the ball a grab always gets it, unless your body is in the way', () => {
  const eye = { x: 0, y: 1.7, z: 0 };
  const at = (x, y, z) => ({ eye, way: { x: x / Math.hypot(x, y, z), y: y / Math.hypot(x, y, z), z: z / Math.hypot(x, y, z) } });
  const ball = { x: 0.3, y: 0.7, z: -3 };
  assert.equal(aimAt(at(0.3, -1, -3), ball), 'ball');
  assert.equal(aimAt(at(0.45, -1, -3), ball), 'ball', 'a little help');
  assert.equal(aimAt(at(0.72, -1, -3), ball), 'near');
  assert.equal(aimAt(at(1.4, -1, -3), ball), 'far');
  assert.equal(aimAt(at(-0.3, 1, 3), ball), 'far', 'behind you');

  assert.ok(isShielded({ position: { x: 0, z: -10 } }, { position: { x: 0, z: -9 } }, { x: 0.05, z: -8.6 }));
  assert.ok(!isShielded({ position: { x: 0, z: -10 } }, { position: { x: 0, z: -9 } }, { x: 0.35, z: -9.3 }));

  // You are the defender now and look at the ball, or beside it.
  const grab = (dx) => {
    const { court, a, b, log, until } = newDuel({ rules: { chanceToSteal: (thief, holder, chance) => chance } });
    const missed = [];
    court.rules.onMissedReach = (thief, holder, how) => missed.push(how);
    court.control(b);
    court.update(STEP);
    const from = { x: b.position.x, y: 2.2, z: b.position.z - 4 };
    const { x, y, z } = court.ball.position;
    const way = { x: x + dx - from.x, y: y - from.y, z: z - from.z };
    const length = Math.hypot(way.x, way.y, way.z);
    court.sight = { eye: from, way: { x: way.x / length, y: way.y / length, z: way.z / length } };
    const sure = court.isOnBall;
    court.reach();
    until(() => log.length + missed.length > 0, 1);
    return [sure, log[0]?.[0] ?? missed[0], court.ball.holder === a];
  };
  for (let i = 0; i < 12; i += 1) assert.deepEqual(grab(0), [true, 'strip', false]);
  for (let i = 0; i < 4; i += 1) assert.deepEqual(grab(1.6), [false, 'air', true]);
});

test('nobody grabs from far away, from a teammate or without a live game', () => {
  const far = newDuel({ gap: 3 });
  far.court.reach(far.b);
  assert.equal(far.b.action, 'free');
  const mate = newDuel();
  mate.b.team = 0;
  mate.court.reach(mate.b);
  assert.equal(mate.b.action, 'free');
  const alone = newDuel({ rules: { live: false } });
  alone.court.reach(alone.b);
  alone.court.jump(alone.b);
  assert.equal(alone.b.action, 'free');
});

test('stealing is easier for quick hands and harder from a good ball handler', () => {
  const chance = (thief, holder) => {
    const { a, b } = newDuel({ me: holder, other: thief });
    return stealChance(b, a);
  };
  assert.ok(chance('iverson', 'shaq') > chance('shaq', 'shaq'));
  assert.ok(chance('kobe', 'iverson') < chance('kobe', 'lebron'));
  for (const { id } of ROSTER) for (const other of ROSTER) {
    const value = chance(id, other.id);
    assert.ok(value >= 0.06 && value <= 0.6, `${id} ${other.id} ${value}`);
  }
});

test('a rebound can be caught in the air with a jump, and is out of reach without', () => {
  for (const jumps of [true, false]) {
    const { court, a, b, log, until } = newDuel({ z: -14, gap: 2 });
    court.ball.setState('held', a);
    a.place(6, -8, RIM);
    b.place(0, -16, RIM);
    court.ball.position.set(0.1, 3.4, -15.8);
    court.ball.knock(0, 0, 0);
    if (jumps) court.jump(b);
    until(() => court.ball.position.y < 2.45 || court.ball.holder, 2);
    assert.equal(court.ball.holder, jumps ? b : null);
    if (!jumps) continue;
    assert.ok(b.lift > 0.1, 'in the air');
    until(() => b.action === 'free', 2);
    assert.deepEqual(log.at(-1), ['taken', b]);
    assert.ok(b.motion.isDribbling || b.pose.strength >= 0);
    assert.equal(b.lift, 0);
  }
});

test('everybody jumps higher the better they dunk, and lands where they should', () => {
  const heights = ROSTER.map((character) => {
    const { court, b, until } = newDuel({ other: character.id, me: 'kobe', gap: 3 });
    let top = 0;
    court.jump(b);
    const seconds = until(() => b.action === 'free', 2, () => { top = Math.max(top, b.lift); });
    assert.ok(Math.abs(top - leapOf(character)) < 0.02, `${character.id} ${top}`);
    assert.ok(Math.abs(seconds - airTime(character) - 0.33) < 0.05, `${character.id} ${seconds}`);
    assert.equal(b.lift, 0);
    return [character.stats.dunk, top];
  }).sort(([p], [q]) => p - q).map(([, top]) => top);
  heights.slice(1).forEach((top, i) => assert.ok(top >= heights[i] - 0.03));
});

test('players do not run through each other, and the heavy one wins', () => {
  const { court, a, b } = newDuel({ me: 'curry', other: 'shaq', gap: 4 });
  court.ball.setState('held', a);
  for (let t = 0; t < 2.5; t += STEP) {
    Object.assign(a.wish, { x: 0, z: -1, gear: 'run' });
    Object.assign(b.wish, { x: 0, z: 1, gear: 'run' });
    court.update(STEP);
    assert.ok(flatDistance(a.position, b.position) > BODY_GAP - 0.12, `${flatDistance(a.position, b.position)}`);
  }
});

test('a defender goes down into the stance in front of the ball, and never with the ball', () => {
  const { court, a, b } = newDuel({ gap: 2 });
  b.guarding = a.position;
  for (let t = 0; t < 1; t += STEP) {
    Object.assign(b.wish, { x: 1, z: 0, gear: 'run' });
    court.update(STEP);
  }
  assert.ok(b.isSliding && b.stance.guard.weight > 0.9);
  assert.ok(b.stance.left.weight + b.stance.right.weight > 0.8, 'the sliding steps');
  const toBall = Math.atan2(a.position.x - b.position.x, a.position.z - b.position.z);
  assert.ok(Math.abs(Math.sin(b.yaw - toBall)) < 0.15, 'facing the ball');
  court.give(b);
  assert.equal(b.guarding, null);
  assert.ok(!b.isSliding);
});

test('the dot is not green while they go up to the hoop: that grab would be a foul', () => {
  const { court, a, b } = newDuel();
  court.control(b);
  court.update(STEP);
  const from = { x: b.position.x, y: 2.2, z: b.position.z - 4 };
  const { x, y, z } = court.ball.position;
  const length = Math.hypot(x - from.x, y - from.y, z - from.z);
  court.sight = { eye: from, way: { x: (x - from.x) / length, y: (y - from.y) / length, z: (z - from.z) / length } };
  assert.ok(court.isOnBall);
  a.begin('layup', { update() {} });
  assert.ok(!court.isOnBall);
});

test('the warning is on the side where you see the ball, also when you run toward the camera', () => {
  const player = { x: 1, z: -5 };
  const looking = (x, z) => ({ way: { x, y: 0, z } });
  assert.equal(sideInView(looking(0, -1), player, { x: 1.4, z: -5 }), 'right');
  assert.equal(sideInView(looking(0, 1), player, { x: 1.4, z: -5 }), 'left');
  assert.equal(sideInView(looking(1, 0), player, { x: 1, z: -4.6 }), 'right');
});
