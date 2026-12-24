// H-O-R-S-E: the rules, and whole games played by the computer against itself.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROSTER, getCharacter } from '../src/game/characters/roster.js';
import { DIFFICULTIES, shotChance } from '../src/game/match/brain.js';
import { HorseGame, spell } from '../src/game/match/horse.js';
import { getShotZone } from '../src/game/modes/scoring.js';
import { Court } from '../src/game/play/Court.js';
import { Player } from '../src/game/play/Player.js';

const DT = 1 / 60;
const RIM = [0, 3.05, -18.8];

// The same "random" numbers in every run.
function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setUp({ me = 'curry', rival = 'jordan', seed = 1, ...options } = {}) {
  const court = new Court();
  const players = [new Player(getCharacter(me)), new Player(getCharacter(rival), { team: 1 })];
  court.setPlayers(players);
  const calls = [];
  const said = [];
  const watch = (player) => { court.focus = player; };
  const game = new HorseGame({ court, players, random: dice(seed), call: (call) => calls.push(call), watch, ...options });
  court.rules = { ...game.rules(), say: (text) => said.push(text) };
  court.reset();
  game.start();
  const run = (seconds, until = () => false) => {
    for (let t = 0; t < seconds; t += DT) {
      court.update(DT);
      if (until()) return t;
    }
    return null;
  };
  // Decides a shot without playing it.
  const shoot = (i, made, where) => {
    const player = players[i];
    const { x, z, style } = where;
    game.decide({ ...getShotZone(player.character, x, z, RIM), player, made, x, z, style, hoopId: 'north' });
  };
  return { court, players, game, calls, said, run, shoot };
}

test('a shot that goes in has to be copied, and a missed copy costs a letter', () => {
  const { game, shoot, court, players, run } = setUp();
  assert.match(game.task, /Your shot/);
  shoot(0, true, { x: -8, z: -11 });
  assert.equal(game.state.turn, 1, 'now the computer');
  assert.equal(game.state.target.label, 'Three from the left wing');
  run(1);
  assert.equal(court.focus, players[1], 'the camera follows the shooter');
  assert.deepEqual([court.rules.spot.x, court.rules.spot.z], [-8, -11], 'the ring shows the spot');
  shoot(1, false, { x: -8, z: -11 });
  assert.deepEqual(game.state.letters, [0, 1]);
  assert.equal(game.state.turn, 0, 'whoever set the shot sets again');
  assert.equal(game.state.target, null);
  assert.equal(court.rules.spot, null);
  shoot(0, false, { x: 0, z: -13 });
  assert.deepEqual([game.state.turn, game.state.setter], [1, 1], 'a missed new shot hands the turn over');
  shoot(1, true, { x: 0, z: -17, style: 'floater' });
  assert.match(game.task, /Copy it: Floater/);
  assert.equal(court.rules.spot, null, 'no ring for a layup');
  shoot(0, true, { x: 1, z: -17, style: 'floater' });
  assert.deepEqual(game.state.letters, [0, 1], 'copied: no letter');
  assert.equal(game.state.turn, 1, 'and the setter goes on');
});

test('five letters and the game is over', () => {
  const { game, shoot, calls } = setUp();
  for (let n = 0; n < 5; n += 1) {
    assert.equal(game.state.over, false);
    shoot(0, true, { x: -9 + n * 3, z: -9 });
    shoot(1, false, { x: -9 + n * 3, z: -9 });
  }
  assert.equal(game.state.over, true);
  assert.equal(game.state.winner, 0);
  assert.equal(calls.at(-1).title, 'H-O-R-S-E');
  assert.equal(spell(3), 'H-O-R');
});

test('the last ten shots can not be set again', () => {
  const { game, players: [me], shoot } = setUp();
  shoot(0, true, { x: 0, z: -13 });
  shoot(1, true, { x: 0, z: -13 });
  me.position.set(0.4, 0, -12.5);
  assert.match(game.whyNot(me, null), /just had this spot/);
  me.position.set(3, 0, -12.5);
  assert.equal(game.whyNot(me, null), null);
  assert.equal(game.whyNot(me, 'floater'), null);
  shoot(0, true, { x: 0, z: -15, style: 'floater' });
  shoot(1, true, { x: 0, z: -15, style: 'floater' });
  assert.match(game.whyNot(me, 'floater'), /just had the floater/);
  assert.equal(game.whyNot(me, 'finger'), null);
  for (let n = 0; n < 9; n += 1) {
    shoot(0, true, { x: -10 + n * 2.4, z: -7 });
    shoot(1, true, { x: -10 + n * 2.4, z: -7 });
  }
  assert.match(game.whyNot(me, 'floater'), /just had the floater/, 'the tenth last shot');
  me.position.set(0.4, 0, -12.5);
  assert.equal(game.whyNot(me, null), null, 'the eleventh last is free again');
});

test('a layup is copied with the same layup', () => {
  const { game, court, players: [me], said, shoot, run } = setUp({ me: 'lebron' });
  shoot(0, false, { x: 0, z: -13 });
  shoot(1, true, { x: 3, z: -18.5, style: 'reverse' });
  court.ball.setState('held', me);
  me.place(0, -16.5, { x: 0, z: -18.8 });
  court.pressShoot(me);
  assert.equal(me.action, 'free', 'not from the front');
  assert.match(said.at(-1), /Reverse layup: Run in from the side/);
  me.holdsShoot = false;
  me.place(-5, -18.6, { x: 0, z: -18.8 });
  game.step = () => Object.assign(me.wish, { x: 1, z: 0, gear: 'run' });
  run(1, () => me.position.x > -2.4);
  court.pressShoot(me);
  assert.equal(me.action, 'layup');
  court.releaseShoot(me, 0.74);
  assert.equal(court.ball.shot.style, 'reverse');
  run(3, () => game.state.shots === 3);
  assert.equal(game.state.shots, 3, 'the shot was decided');
});

test('whoever has the ball hands it to the next shooter', () => {
  const { court, players: [me, rival], run, shoot } = setUp();
  shoot(0, false, { x: 0, z: -13 });
  court.ball.setState('held', me);
  assert.ok(run(3, () => court.ball.holder === rival) !== null, 'the ball went to the computer');
});

test('dunks are left out: big men lay it in', () => {
  const { court, players: [me], run } = setUp({ me: 'shaq' });
  me.place(0.6, -17.6, { x: 0, z: -18.8 });
  court.pressShoot(me);
  assert.equal(me.action, 'layup');
  court.releaseShoot(me, 0.74);
  assert.equal(court.ball.shot.style, 'power');
  run(0.5);
});

test('better difficulty levels score more, and ratings count', () => {
  const [easy, medium, hard] = DIFFICULTIES.map(({ id }) => shotChance(getCharacter('curry'), 'three', id));
  assert.ok(easy < medium && medium < hard, `${easy} ${medium} ${hard}`);
  assert.ok(shotChance(getCharacter('shaq'), 'three', 'medium') < medium);
  for (const character of ROSTER) for (const { id } of DIFFICULTIES) for (const zone of ['layup', 'paint', 'mid', 'three', 'deep', 'heave']) {
    const chance = shotChance(character, zone, id);
    assert.ok(chance >= 0.03 && chance <= 0.95, `${character.id} ${zone} ${chance}`);
  }
});

test('the computer plays whole games against itself, with every legend', () => {
  const layups = new Set();
  let worstWait = 0;
  ROSTER.forEach((character, i) => {
    const rival = ROSTER[(i + 3) % ROSTER.length];
    const { game, run, court, players } = setUp({ me: character.id, rival: rival.id, seed: 40 + i, demo: true, difficulty: DIFFICULTIES[i % 3].id });
    let [last, wait] = [0, 0];
    const seconds = run(1500, () => {
      wait = game.state.shots === last ? wait + DT : 0;
      last = game.state.shots;
      worstWait = Math.max(worstWait, wait);
      if (court.ball.shot?.style) layups.add(court.ball.shot.style);
      for (const p of players) assert.ok(Math.abs(p.position.x) <= 14 && Math.abs(p.position.z) <= 24.2);
      return game.state.over;
    });
    assert.ok(seconds !== null, `${character.id} against ${rival.id} never ended`);
    assert.ok(game.state.letters.includes(5));
  });
  assert.equal(layups.size, 5, `all five layups were used: ${[...layups]}`);
  assert.ok(worstWait < 14, `nobody waits longer than 14 s for a shot, was ${worstWait.toFixed(1)}`);
});
