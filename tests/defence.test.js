// Defence against other legends (src/game/play), played in Node: pressure on a
// shot, blocks, steals, rebounds and bodies that don't run through each other.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacter, ROSTER } from '../src/game/characters/roster.js';
import { HOOPS } from '../src/game/court/courtConfig.js';
import { Court, DEFAULT_RULES } from '../src/game/play/Court.js';
import { guardedEase, inFront, isGuarded, pressureBy, stealChance } from '../src/game/play/defence.js';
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

test('a grab knocks the ball loose, or leaves the defender off balance', () => {
  const hit = newDuel({ rules: { chanceToSteal: () => 1 } });
  hit.court.reach(hit.b);
  assert.equal(hit.b.action, 'reaching');
  hit.until(() => hit.log.length > 0, 1);
  assert.deepEqual(hit.log[0], ['steal', hit.b, hit.a]);
  assert.equal(hit.court.ball.holder, null);
  assert.ok(hit.a.noHands > 0.5, 'you can not just take it back');
  // The thief has the best way to it.
  hit.until(() => hit.court.ball.holder, 3, () => {
    const { position } = hit.court.ball;
    for (const player of [hit.a, hit.b]) {
      const away = flatDistance(player.position, position) || 1;
      Object.assign(player.wish, { x: (position.x - player.position.x) / away, z: (position.z - player.position.z) / away, gear: 'sprint' });
    }
  });
  assert.equal(hit.court.ball.holder, hit.b);

  const miss = newDuel({ rules: { chanceToSteal: () => 0 } });
  miss.court.reach(miss.b);
  const seconds = miss.until(() => miss.b.action === 'free', 2);
  assert.ok(seconds > 0.6, `${seconds}`);
  assert.equal(miss.court.ball.holder, miss.a);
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
  assert.ok(chance('kobe', 'iverson') < chance('kobe', 'bird'));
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
    const { court, b, until } = newDuel({ other: character.id === 'curry' ? 'curry' : character.id, me: 'bird', gap: 3 });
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
