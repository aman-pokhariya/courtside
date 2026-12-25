// 1 on 1 (src/game/match/duel.js): the rules, and whole games that the computer
// plays against itself.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacter, ROSTER } from '../src/game/characters/roster.js';
import { HOOPS } from '../src/game/court/courtConfig.js';
import { DIFFICULTIES, shotChance } from '../src/game/match/brain.js';
import { landing } from '../src/game/match/defender.js';
import { DuelGame } from '../src/game/match/duel.js';
import { Court } from '../src/game/play/Court.js';
import { Player } from '../src/game/play/Player.js';
import { BEYOND } from '../src/game/play/tuning.js';
import { flatDistance, rimPoint } from '../src/game/play/space.js';

const STEP = 1 / 60;
const RIM = rimPoint(HOOPS[0]);

function newGame(ids = ['curry', 'jordan'], options = {}, watch = {}) {
  const court = new Court();
  const players = ids.map((id, team) => new Player(getCharacter(id), { team }));
  court.setPlayers(players);
  const calls = [];
  const game = new DuelGame({ court, players, call: (call) => calls.push(call), ...options });
  const rules = game.rules();
  court.rules = {
    ...rules,
    onShotResolved: (shot) => { watch.shot?.(shot); return rules.onShotResolved(shot); },
    onKnocked: (...all) => { watch.knocked?.(...all); rules.onKnocked(...all); },
  };
  court.reset();
  game.start();
  const run = (seconds, each = () => false) => {
    for (let t = 0; t < seconds; t += STEP) {
      court.update(STEP);
      if (each(t)) return t;
    }
    return seconds;
  };
  return { court, players, game, calls, run };
}
const shotBy = (player, { made = true, three = false } = {}) => ({ player, made, three, zone: three ? 'three' : 'mid' });

test('you start with the ball at the top, and it is only in play after a moment', () => {
  const { court, players: [me, other], game, run } = newGame();
  assert.equal(court.ball.holder, me);
  assert.equal(game.state.phase, 'check');
  assert.ok(game.isBehindArc(me.position) && !game.isBehindArc(other.position));
  court.pressShoot();
  assert.equal(me.action, 'free', 'not yet');
  run(1, () => game.state.phase === 'live');
  court.pressShoot();
  assert.equal(me.action, 'charging');
  assert.ok(game.isYourTurn);
});

test('1 point inside the arc, 2 outside, and then the other side gets the ball', () => {
  const { court, players: [me, other], game, run } = newGame();
  run(1);
  assert.equal(game.decide(shotBy(me)), 1);
  assert.deepEqual(game.state.scores, [1, 0]);
  assert.equal(game.state.ball, 1);
  court.pressShoot();
  assert.equal(me.action, 'free', 'the ball is dead');
  run(8, () => game.state.phase === 'live');
  assert.equal(court.ball.holder, other);
  assert.ok(game.isBehindArc(other.position));
  assert.ok(flatDistance(me.position, RIM) < flatDistance(other.position, RIM), 'the defender is on the side of the rim');
  assert.equal(game.decide(shotBy(other, { three: true })), 2);
  assert.deepEqual(game.state.scores, [1, 2]);
  assert.equal(game.state.ball, 0);
  assert.equal(game.decide(shotBy(me, { made: false })), 0);
  assert.deepEqual(game.state.stats.map(({ makes, attempts, points }) => [makes, attempts, points]), [[1, 2, 1], [1, 1, 2]]);
});

test('whoever wins the ball back has to take it behind the arc before shooting', () => {
  const said = [];
  const { court, players: [me], game, run } = newGame(['curry', 'kyrie']);
  court.rules.say = (text) => said.push(text);
  game.set({ ball: 1, phase: 'live' });
  me.place(2, -15, RIM);
  court.give(me);
  assert.deepEqual([game.state.ball, game.state.mustClear], [0, true]);
  assert.equal(game.task, 'Take it behind the line');
  court.pressShoot();
  assert.equal(me.action, 'free');
  assert.match(said[0], /behind the three-point line/);
  // The other player stands aside for this test.
  run(4, () => {
    game.players[1].place(-10, -20);
    Object.assign(me.wish, { x: 0, z: 1, gear: 'run' });
    return !game.state.mustClear;
  });
  assert.ok(!game.state.mustClear && game.isBehindArc(me.position));
  court.pressShoot();
  assert.equal(me.action, 'charging');
});

test('your own rebound may go up again at once', () => {
  const { court, players: [me], game } = newGame();
  game.set({ phase: 'live' });
  me.place(1, -17, RIM);
  court.give(me);
  assert.equal(game.state.mustClear, false);
});

test('first to 11 wins, also with 12', () => {
  const { players: [me, other], game } = newGame();
  game.set({ phase: 'live', scores: [10, 9] });
  game.decide(shotBy(other));
  assert.equal(game.state.over, false);
  game.set({ phase: 'live' });
  game.decide(shotBy(me, { three: true }));
  assert.deepEqual([game.state.over, game.state.winner, game.state.scores], [true, 0, [12, 10]]);
  assert.equal(game.task, 'You win!');
  assert.deepEqual(game.sides().map(({ result }) => result), [12, 10]);
});

test('the computer never moves your player while the ball is in play', () => {
  const { court, players: [me], game, run } = newGame(['curry', 'shaq']);
  run(1);
  assert.equal(game.state.phase, 'live');
  const { x, z } = me.position;
  me.wish.x = me.wish.z = 0;
  run(2, () => court.ball.holder !== me);
  assert.ok(flatDistance(me.position, { x, z }) < 1.5, 'at most pushed a little');
  assert.equal(me.wish.x, 0);
});

test('whole games end, on every level and for every legend', () => {
  for (const { id: difficulty } of DIFFICULTIES) {
    const seen = { steal: 0, block: 0, made: 0, shots: 0, two: 0 };
    for (let i = 0; i < ROSTER.length; i += 1) {
      const ids = [ROSTER[i].id, ROSTER[(i + 3) % ROSTER.length].id];
      const { court, players, game, run } = newGame(ids, { difficulty, demo: true }, {
        shot: (shot) => { seen.shots += 1; seen.made += Number(shot.made); seen.two += Number(shot.three); },
        knocked: (how) => { seen[how] += 1; },
      });
      let [held, holder, loose] = [0, null, 0];
      const seconds = run(1200, () => {
        for (const { position, character } of players) {
          assert.ok(Number.isFinite(position.x + position.z), character.id);
          assert.ok(Math.abs(position.x) <= 11.7 && position.z <= 1.6 && position.z >= -21.5, `${character.id} left the court: ${position.x.toFixed(2)}, ${position.z.toFixed(2)}`);
        }
        held = court.ball.holder === holder ? held + STEP : 0;
        holder = court.ball.holder;
        loose = holder || court.ball.shot ? 0 : loose + STEP;
        assert.ok(!holder || held < 25, `${ids} ${holder?.character.id} does nothing with the ball`);
        assert.ok(loose < 12, `${ids}: nobody gets the ball`);
        return game.state.over;
      });
      assert.ok(game.state.over, `${difficulty} ${ids} after ${seconds} s: ${game.state.scores}`);
      assert.ok(Math.max(...game.state.scores) >= 11);
    }
    const rate = seen.made / seen.shots;
    assert.ok(rate > 0.22 && rate < 0.65, `${difficulty}: ${Math.round(rate * 100)}% of the shots go in`);
    assert.ok(seen.two > 10, 'twos are taken as well');
    assert.ok(seen.block + seen.steal > 0, `${difficulty}: ${JSON.stringify(seen)}`);
  }
});

test('a defender lowers the chance of the computer, a harder level raises it', () => {
  const curry = getCharacter('curry');
  const free = shotChance(curry, 'three', 'medium', 0);
  assert.ok(shotChance(curry, 'three', 'medium', 0.8) < free * 0.6);
  const levels = DIFFICULTIES.map(({ id }) => shotChance(curry, 'three', id, 0.4));
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
});

test('defenders learn: the more you fake, the less they jump', () => {
  const jumps = [0, 0, 0];
  for (let n = 0; n < 120; n += 1) {
    const { court, players: [me, other], game, run } = newGame(['curry', 'jordan'], { difficulty: 'easy' });
    run(1.2);
    game.brains.get(other).defend.nextGrab = 99;
    for (let i = 0; i < 3; i += 1) {
      court.fake();
      let jumped = false;
      run(1.6, () => { jumped ||= other.action === 'jumping'; me.wish.x = me.wish.z = 0; });
      jumps[i] += Number(jumped);
    }
  }
  assert.ok(jumps[0] > 70, `${jumps}`);
  assert.ok(jumps[2] < jumps[0] * 0.6, `${jumps}`);
});

test('the computer knows where a loose ball comes down', () => {
  const spot = landing({ position: { x: 0, y: 3, z: -17 }, velocity: { x: 1, y: 2, z: 3 } }, 1.9);
  assert.ok(spot.x > 0.3 && spot.z > -16 && spot.time > 0.3 && spot.time < 1);
});

test('a ball that lies in the corner can be picked up', () => {
  const { court, players: [me, other], game, run } = newGame();
  run(1, () => game.state.phase === 'live');
  const { maxX, minZ } = court.rules.area;
  other.place(0, -8);
  me.place(maxX, minZ);
  court.ball.setState('free');
  court.ball.position.set(maxX + BEYOND, 0.12, minZ - BEYOND);
  court.ball.velocity.set(0, 0, 0);
  court.ball.setState('loose');
  run(0.5, () => court.ball.holder);
  assert.equal(court.ball.holder, me);
});
