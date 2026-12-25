// 3 on 3 by the rules of the NBA (src/game/match/nba.js): fouls, free throws,
// lines, clocks and quarters, and whole games that the computer plays.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacter } from '../src/game/characters/roster.js';
import { HOOPS, LINES } from '../src/game/court/courtConfig.js';
import { DIFFICULTIES } from '../src/game/match/brain.js';
import { NbaGame } from '../src/game/match/nba.js';
import { Court } from '../src/game/play/Court.js';
import { Player } from '../src/game/play/Player.js';
import { rimPoint } from '../src/game/play/space.js';

const STEP = 1 / 60;
const RIM = rimPoint(HOOPS[0]);
const OURS = ['curry', 'shaq', 'kobe'];
const THEIRS = ['jordan', 'lebron', 'kyrie'];

function newGame(options = {}, [ours, theirs] = [OURS, THEIRS]) {
  const court = new Court();
  const players = [...ours.map((id) => [id, 0]), ...theirs.map((id) => [id, 1])].map(([id, team]) => new Player(getCharacter(id), { team }));
  court.setPlayers(players);
  const calls = [];
  const said = [];
  const game = new NbaGame({ court, players, call: (call) => calls.push(call), ...options });
  court.rules = { ...game.rules(), say: (text) => said.push(text) };
  court.reset();
  game.start();
  const run = (seconds, each = () => false) => {
    for (let t = 0; t < seconds; t += STEP) {
      court.update(STEP);
      if (each(t)) return t;
    }
    return seconds;
  };
  const live = () => {
    run(8, () => game.state.phase === 'live');
    assert.equal(game.state.phase, 'live');
  };
  const statsOf = (player) => game.state.stats[players.indexOf(player)];
  live();
  return { court, players, game, calls, said, run, live, statsOf };
}
const shotBy = (player, { made = true, three = false, outcome = made ? 'swish' : 'rim-out', ...more } = {}) => ({ player, made, three, outcome, zone: three ? 'three' : 'mid', ...more });
// The other team far away from everything, but on the court.
const sendAway = (players) => players.filter(({ team }) => team === 1).forEach((player, i) => player.place(-9 + i, -2));

// Shoots all free throws that are due. made: one answer for each of them
function shootThem({ court, game, run }, made) {
  const { shooter } = game.line;
  for (const goesIn of made) {
    run(8, () => court.atLine === shooter && court.ball.holder === shooter && shooter.action === 'free');
    assert.equal(court.atLine, shooter);
    assert.ok(Math.abs(shooter.position.z + LINES.freeThrow) < 0.7 && Math.abs(shooter.position.x) < 0.5, 'at the line');
    court.pressShoot(shooter);
    run(2, () => shooter.charge.value >= (goesIn ? 0.74 : 0.45));
    court.releaseShoot(shooter, goesIn ? 0.74 : 0.45);
    run(4, () => !court.ball.shot);
  }
}

test('2 points inside the arc, 3 outside, and the other team goes on with the ball', () => {
  const { players: [me, , , jordan], game } = newGame();
  assert.equal(game.decide(shotBy(me)), 2);
  assert.equal(game.decide(shotBy(jordan, { three: true })), 3);
  assert.deepEqual(game.state.scores, [2, 3]);
  assert.deepEqual([game.state.phase, game.state.ball, game.state.mustClear], ['live', 0, true]);
  assert.equal(game.next.team, 0);
  assert.equal(game.state.shotClock, 24);
  assert.deepEqual([game.pointsOf({ zone: 'mid' }), game.pointsOf({ zone: 'three', three: true }), game.pointsOf({ zone: 'free' })], ['2 PTS', '3 PTS', '1 PT']);
});

test('a hit on the arm is a foul: the team keeps the ball and has at least 14 seconds', () => {
  const { court, players: [me, , , jordan], game, calls, live, statsOf } = newGame();
  game.shotLeft = 5;
  court.rules.onMissedReach(jordan, me, 'dodged');
  court.rules.onMissedReach(jordan, me, 'air');
  assert.equal(calls.length, 0, 'missing the ball is no foul');
  court.rules.onMissedReach(jordan, me, 'body');
  assert.deepEqual([calls.at(-1).title, calls.at(-1).kind], ['FOUL!', 'whistle']);
  assert.equal(statsOf(jordan).fouls, 1);
  assert.deepEqual([game.state.fouls, game.state.phase, game.state.ball], [[0, 1], 'whistle', 0]);
  live();
  assert.equal(court.ball.holder, me);
  assert.equal(Math.ceil(game.shotLeft), 14);
});

test('fouled while the meter runs: 2 free throws, or 3 behind the arc', () => {
  for (const [z, count] of [[-11.5, 2], [-8.6, 3]]) {
    const all = newGame();
    const { court, players, game, calls, live, statsOf } = all;
    const [me, , , jordan] = players;
    sendAway(players);
    me.place(0, z, RIM);
    court.pressShoot();
    assert.equal(me.action, 'charging');
    game.foul(jordan, me);
    assert.equal(calls.at(-1).title, `FOUL! ${count} FREE THROWS`);
    assert.deepEqual([game.state.phase, game.line.left, game.task], ['line', count, `Your free throw 1 of ${count}`]);
    shootThem(all, count === 2 ? [true, false] : [true, false, true]);
    const { freeThrows, freeMakes, points, attempts } = statsOf(me);
    assert.deepEqual([freeThrows, freeMakes, points, attempts], [count, count - 1, count - 1, 0]);
    assert.deepEqual(game.state.scores, [count - 1, 0]);
    // The last one went in: their ball under the rim. Else: a rebound for everybody.
    assert.deepEqual([game.line, court.atLine], [null, null]);
    if (count === 3) assert.deepEqual([game.state.ball, game.next?.team], [1, 1]);
    else assert.equal(game.next, null);
    live();
  }
});

test('nobody else can do anything during a free throw, and you have 10 seconds', () => {
  const { court, players, game, calls, said, run } = newGame();
  const [me, shaq, , jordan] = players;
  court.pressShoot();
  game.foul(jordan, me);
  run(8, () => court.atLine === me);
  court.jump(jordan);
  court.pressShoot(shaq);
  assert.deepEqual([jordan.action, shaq.action], ['free', 'free']);
  assert.equal(court.meter.live?.zone ?? court.zoneOf(me).zone, 'free');
  const seconds = run(14, () => calls.at(-1).title === 'TOO LATE');
  assert.ok(seconds > 9 && seconds < 11, `${seconds}`);
  assert.ok(said.includes('Shoot! 5 seconds left'));
  assert.equal(game.line.left, game.line.of - 1);
});

test('fouled when the ball is on its way: it counts and there is one more, or 2 or 3 free throws', () => {
  const start = () => {
    const all = newGame();
    const { court, players, game, calls, run } = all;
    const [me, , , jordan] = players;
    sendAway(players);
    me.place(0, -12, RIM);
    court.pressShoot();
    run(2, () => me.charge.value >= 0.7);
    court.releaseShoot(me, 0.74);
    assert.equal(me.action, 'queued');
    game.foul(jordan, me);
    assert.deepEqual([calls.at(-1).title, game.state.phase], ['FOUL ON THE SHOT', 'live']);
    return all;
  };
  const good = start();
  good.run(3, () => good.game.state.phase === 'line');
  assert.equal(good.calls.at(-1).title, 'AND ONE!');
  assert.deepEqual([good.game.state.scores, good.game.line.left], [[2, 0], 1]);
  shootThem(good, [true]);
  assert.deepEqual(good.game.state.scores, [3, 0]);
  assert.equal(good.statsOf(good.players[0]).attempts, 1);

  const bad = start();
  bad.court.finishShot(false);
  assert.deepEqual([bad.game.state.phase, bad.game.line.left], ['line', 2]);
  assert.equal(bad.statsOf(bad.players[0]).attempts, 0, 'a miss after a foul is no try');
});

test('after a foul on a shot nobody can take the ball any more', () => {
  const { court, players, game } = newGame();
  const [me, , , jordan] = players;
  court.pressShoot();
  me.action = 'queued';
  assert.ok(court.rules.chanceToSteal(jordan, me, 0.5) > 0);
  game.foul(jordan, me);
  assert.equal(court.rules.chanceToSteal(jordan, me, 0.5), 0);
});

test('too many team fouls: 2 free throws, from the fifth in a quarter or the second in the last two minutes', () => {
  const { players: [me, , , jordan, lebron, kyrie], game, calls, live } = newGame({ length: 'official' });
  const free = () => game.state.phase === 'line';
  game.left = 119;
  game.foul(jordan, me);
  assert.ok(!free());
  live();
  assert.deepEqual(game.state.bonus, [false, true]);
  game.foul(lebron, me);
  assert.ok(free());
  assert.match(calls.at(-1).sub, /Too many team fouls/);

  const long = newGame({ length: 'official' });
  const by = [jordan, lebron, kyrie].map((_, i) => long.players[3 + i]);
  long.game.left = 1000; // a long quarter, like in a real game
  for (let i = 0; i < 4; i += 1) {
    long.game.foul(by[i % 3], long.players[0]);
    assert.equal(long.game.state.phase, 'whistle', `foul ${i + 1}`);
    long.live();
    long.game.left = 1000;
  }
  long.game.foul(by[1], long.players[0]);
  assert.equal(long.game.state.phase, 'line');
  assert.deepEqual(long.game.state.fouls, [0, 5]);
});

test('six fouls: they stay, but every foul costs one more free throw', () => {
  const { players: [me, , , jordan], game, court, statsOf } = newGame();
  game.set({ stats: game.counted(jordan, { fouls: 5 }) });
  court.pressShoot();
  game.foul(jordan, me);
  assert.equal(statsOf(jordan).fouls, 6);
  assert.equal(game.line.left, game.worth(me.charge.zone) + 1);
});

test('running into a shooter is a foul of the defender, running over somebody who stands one of yours', () => {
  const { court, players: [me, , , jordan], game } = newGame();
  court.pressShoot();
  game.contact(jordan, me, 2);
  assert.equal(game.state.phase, 'live', 'just a touch');
  game.contact(jordan, me, 6);
  assert.equal(game.state.phase, 'line');

  const other = newGame();
  const [you, , , they] = other.players;
  you.place(0, -10, RIM);
  they.place(0, -11.2, you.position);
  you.speed = 6;
  other.game.still.set(they, 0.2);
  other.game.contact(you, they, 6);
  assert.equal(other.game.state.phase, 'live', 'they were still moving');
  other.game.still.set(they, 1);
  other.game.contact(you, they, 6);
  assert.deepEqual([other.calls.at(-1).title, other.calls.at(-1).kind], ['CHARGING!', 'their-whistle']);
  assert.deepEqual([other.game.state.ball, other.game.state.fouls], [1, [0, 0]], 'their ball, and not a team foul');
  other.live();
  assert.equal(other.court.ball.holder.team, 1);
});

test('stepping over a line loses the ball', () => {
  for (const [x, z, title] of [[LINES.side + 0.1, -10, 'OUT OF BOUNDS'], [3, -LINES.base - 0.1, 'OUT OF BOUNDS'], [0, 0.2, 'OVER THE HALF-COURT LINE']]) {
    const { players, game, calls, run } = newGame();
    sendAway(players);
    players[0].place(x, z, RIM);
    run(0.1);
    assert.deepEqual([calls.at(-1)?.title, game.state.ball, game.state.phase], [title, 1, 'whistle']);
  }
});

test('a loose ball that rolls out belongs to the team that did not touch it last', () => {
  for (const [last, ball] of [[0, 1], [3, 0]]) {
    const { court, players, game, calls, run } = newGame();
    game.shotLeft = 9;
    game.touched = players[last];
    court.ball.setState('free');
    court.ball.position.set(LINES.side + 0.3, 0.12, -9);
    court.ball.velocity.set(0, 0, 0);
    players.forEach((player, i) => player.place(-8 + i, -3));
    run(0.1);
    assert.deepEqual([calls.at(-1)?.title, game.state.ball], ['OUT OF BOUNDS', ball]);
    assert.match(calls.at(-1).sub, new RegExp(players[last].character.shortName));
    if (last === 3) assert.ok(game.keep > 8.8 && game.keep <= 9, 'the clock goes on where it was');
  }
});

test('attackers may only stay in the paint for 3 seconds', () => {
  const { players, game, calls, said, run } = newGame();
  const [me] = players;
  me.place(0, -15, RIM);
  const seconds = run(5, () => {
    sendAway(players);
    me.wish.x = me.wish.z = 0;
    return game.state.phase !== 'live';
  });
  assert.ok(seconds > 2.9 && seconds < 3.2, `${seconds}`);
  assert.equal(calls.at(-1).title, '3 SECONDS');
  assert.equal(game.state.ball, 1);
  assert.ok(said.some((text) => /paint/.test(text)), 'you are warned');
});

test('24 seconds to shoot, 14 after a rebound off the rim, dark at the end of a quarter', () => {
  const { players, game, calls, run } = newGame({ length: 'official' });
  const [me] = players;
  const seconds = run(30, () => {
    sendAway(players);
    me.wish.x = me.wish.z = 0;
    return game.state.phase !== 'live';
  });
  assert.ok(seconds > 23.5 && seconds < 24.3, `${seconds}`);
  assert.equal(calls.at(-1).title, 'SHOT CLOCK');

  const other = newGame({ length: 'official' });
  const [you, big] = other.players;
  other.game.shotLeft = 6;
  other.game.decide(shotBy(you, { made: false }));
  other.court.give(big);
  assert.equal(other.game.shotLeft, 14);
  other.game.shotLeft = 6;
  other.game.decide(shotBy(you, { made: false, outcome: 'short' }));
  other.court.give(big);
  assert.equal(other.game.shotLeft, 6, 'an air ball changes nothing');
  other.game.decide(shotBy(you, { made: false }));
  other.players[3].place(1, -15);
  other.court.give(other.players[3]);
  assert.equal(other.game.shotLeft, 24, 'the other team has all of it');

  other.game.left = 9;
  other.game.runClocks(STEP);
  assert.equal(other.game.state.shotClock, null);
  assert.deepEqual(other.game.clock(), { main: '0:09', label: 'TIME' });
  other.game.left = 70;
  other.game.runClocks(STEP);
  assert.deepEqual(other.game.clock(), { top: '1:10', main: '24', label: 'SHOT CLOCK' });
});

test('touching a shot on its way down into the basket: it counts', () => {
  const { court, players, calls, game, run } = newGame();
  const [me, , , jordan] = players;
  sendAway(players);
  me.place(0, -12, RIM);
  court.pressShoot();
  run(2, () => me.charge.value >= 0.7);
  court.releaseShoot(me, 0.74);
  run(1.5, () => court.ball.state === 'flight' && court.ball.velocity.y < -0.5);
  court.ball.flight.elapsed = 0.2;
  Object.assign(jordan, { action: 'jumping', lift: 0.5 });
  court.rules.blockReach = () => 99;
  court.lookForBlocks();
  assert.equal(calls.at(-1).title, 'GOALTENDING');
  assert.ok(court.ball.shot, 'the ball flies on');
  run(3, () => !court.ball.shot);
  assert.deepEqual(game.state.scores, [2, 0]);
});

test('four quarters: the first ball is yours, then theirs twice, then yours again', () => {
  const { players, game, calls, live } = newGame({ length: 'short' });
  const starts = [game.state.ball];
  for (let quarter = 2; quarter <= 4; quarter += 1) {
    sendAway(players);
    game.set({ scores: [quarter, 0] });
    game.left = 0.001;
    game.play(STEP);
    assert.equal(calls.at(-1).title, `END OF QUARTER ${quarter - 1}`);
    assert.deepEqual([game.state.quarter, game.state.clock, game.state.fouls], [quarter, 60, [0, 0]]);
    live();
    starts.push(game.state.ball);
  }
  assert.deepEqual(starts, [0, 1, 1, 0]);
  game.left = 0.001;
  game.play(STEP);
  assert.deepEqual([game.state.over, game.state.winner], [true, 0]);
});

test('a tie after four quarters: overtime, as often as it takes', () => {
  const { game, calls, live } = newGame({ length: 'short' });
  game.set({ quarter: 4, scores: [30, 30] });
  for (const [i, ball] of [[5, 1], [6, 0], [7, 1]]) {
    game.left = 0.001;
    game.play(STEP);
    assert.deepEqual([game.state.over, game.state.quarter, game.state.overtime, game.state.clock, calls.at(-1).title], [false, i, true, 30, 'OVERTIME']);
    live();
    assert.equal(game.state.ball, ball);
  }
  assert.equal(game.board().line2, 'OVERTIME');
  game.set({ scores: [30, 33] });
  game.left = 0.001;
  game.play(STEP);
  assert.deepEqual([game.state.over, game.state.winner], [true, 1]);
});

test('a shot in the air when the time is up still counts, and can win the game', () => {
  const { players: [me], game } = newGame();
  game.set({ quarter: 4, scores: [20, 22] });
  game.left = 0;
  game.decide(shotBy(me, { three: true }));
  assert.deepEqual([game.state.over, game.state.winner, game.state.scores], [true, 0, [23, 22]]);
});

test('a missed last free throw is a normal rebound', () => {
  const all = newGame();
  const { court, players, game, run, statsOf } = all;
  const [me, , , jordan] = players;
  court.pressShoot();
  game.foul(jordan, me);
  shootThem(all, game.line.of === 3 ? [true, true, false] : [true, false]);
  assert.deepEqual([game.state.phase, game.line], ['live', null]);
  run(5, () => court.ball.holder);
  assert.ok(court.ball.holder);
  assert.equal(statsOf(court.ball.holder).rebounds, 1);
});

test('whole games end on every level, by the rules', () => {
  const total = { points: 0, fouls: 0, freeThrows: 0, freeMakes: 0, blocks: 0, rebounds: 0, attempts: 0, makes: 0 };
  const teams = [['iverson', 'durant', 'kyrie'], ['curry', 'shaq', 'lebron']];
  for (const { id: difficulty } of DIFFICULTIES) {
    const { court, players, game, run } = newGame({ difficulty, demo: true, length: 'short' }, teams);
    let loose = 0;
    const seconds = run(900, () => {
      for (const { position, character } of players) assert.ok(Number.isFinite(position.x + position.z), character.id);
      loose = court.ball.holder || court.ball.shot || court.ball.receiver || game.state.phase !== 'live' ? 0 : loose + STEP;
      assert.ok(loose < 12, `${difficulty}: nobody gets the ball`);
      return game.state.over;
    });
    assert.ok(game.state.over, `${difficulty} after ${seconds} s: ${game.state.scores}`);
    assert.ok(game.state.quarter >= 4);
    const [ours, theirs] = game.state.scores;
    assert.ok(ours !== theirs && (game.state.winner === 0) === ours > theirs);
    for (const team of [0, 1]) assert.equal(players.reduce((sum, player, i) => sum + (player.team === team ? game.state.stats[i].points : 0), 0), game.state.scores[team]);
    for (const line of game.state.stats) for (const what of Object.keys(total)) total[what] += line[what];
  }
  for (const [what, count] of Object.entries(total)) assert.ok(count > 3, `${what}: ${JSON.stringify(total)}`);
  assert.ok(total.makes / total.attempts > 0.35 && total.makes / total.attempts < 0.72, JSON.stringify(total));
  assert.ok(total.freeMakes / total.freeThrows > 0.5, JSON.stringify(total));
});

test('too late for the last free throw: the other team really gets the ball', () => {
  const { court, players: [me, , , jordan], game, calls, run } = newGame();
  court.pressShoot();
  game.foul(jordan, me);
  run(8, () => court.atLine === me && court.ball.holder === me);
  game.line.left = 1;
  run(14, () => calls.at(-1).title === 'TOO LATE');
  assert.equal(game.state.ball, 1);
  run(2, () => court.ball.holder?.team === 1);
  assert.equal(court.ball.holder?.team, 1);
});

test('the seconds in the paint start again when the ball changes sides', () => {
  const { court, players: [, shaq, , jordan], game } = newGame();
  game.inPaint.set(shaq, 2.5);
  court.give(jordan);
  assert.equal(game.inPaint.get(shaq), undefined);
});
