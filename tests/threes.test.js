// 3 on 3 (src/game/match/threes.js): the rules, passing, switching players, and
// whole games that the computer plays against itself.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacter } from '../src/game/characters/roster.js';
import { HOOPS } from '../src/game/court/courtConfig.js';
import { DIFFICULTIES } from '../src/game/match/brain.js';
import { TOP } from '../src/game/match/halfCourt.js';
import { TeamDefence } from '../src/game/match/teamDefence.js';
import { ThreesGame } from '../src/game/match/threes.js';
import { Court } from '../src/game/play/Court.js';
import { interceptChance, passRisk } from '../src/game/play/defence.js';
import { Player } from '../src/game/play/Player.js';
import { flatDistance, rimPoint } from '../src/game/play/space.js';

const STEP = 1 / 60;
const RIM = rimPoint(HOOPS[0]);
const OURS = ['curry', 'shaq', 'kobe'];
const THEIRS = ['jordan', 'lebron', 'kyrie'];

function newGame(options = {}, [ours, theirs] = [OURS, THEIRS]) {
  const court = new Court();
  const players = [...ours.map((id) => [id, 0]), ...theirs.map((id) => [id, 1])].map(([id, team]) => new Player(getCharacter(id), { team }));
  court.setPlayers(players);
  const calls = [];
  const game = new ThreesGame({ court, players, call: (call) => calls.push(call), ...options });
  court.rules = game.rules();
  court.reset();
  game.start();
  const run = (seconds, each = () => false) => {
    for (let t = 0; t < seconds; t += STEP) {
      court.update(STEP);
      if (each(t)) return t;
    }
    return seconds;
  };
  const live = () => run(3, () => game.state.phase === 'live');
  return { court, players, game, calls, run, live };
}
const shotBy = (player, { made = true, three = false } = {}) => ({ player, made, three, zone: three ? 'three' : 'mid' });
// Everybody of the other team far away from the ball.
const sendAway = (players) => players.filter(({ team }) => team === 1).forEach((player, i) => player.place(-10 + i, 0));

test('your team starts with the ball behind the arc, everybody has a defender in front of them', () => {
  const { court, players, game, live } = newGame();
  const [me, , , rival] = players;
  assert.equal(court.ball.holder, me);
  assert.equal(court.me, me);
  for (const player of players) assert.equal(game.isBehindArc(player.position), player.team === 0, player.character.id);
  for (let i = 0; i < 3; i += 1) assert.ok(flatDistance(players[i].position, players[i + 3].position) < 2);
  assert.ok(flatDistance(rival.position, RIM) < flatDistance(me.position, RIM));
  live();
  assert.equal(game.state.phase, 'live');
  assert.equal(game.task, 'Attack!');
});

test('after a basket the closest of the other team starts under the rim, and nobody may steal it there', () => {
  const { court, players, game, live } = newGame();
  const [me, shaq, , jordan, lebron, kyrie] = players;
  live();
  jordan.place(5, -12);
  lebron.place(0.8, -17.8);
  kyrie.place(-6, -12);
  court.ball.setState('free');
  court.ball.position.set(RIM.x, 2, RIM.z);
  assert.equal(game.decide(shotBy(me)), 1);
  assert.deepEqual(game.state.scores, [1, 0]);
  assert.deepEqual([game.state.phase, game.state.ball, game.state.mustClear], ['live', 1, true]);
  assert.equal(game.next, lebron);
  assert.ok(court.rules.canPickUp(lebron) && !court.rules.canPickUp(jordan) && !court.rules.canPickUp(shaq));
  court.give(lebron);
  assert.equal(game.next, null);
  assert.equal(court.rules.chanceToSteal(shaq, lebron, 0.5), 0);
  assert.match(court.rules.allowShot(), /behind the three-point line/);
  // Further out it's a normal ball again.
  lebron.place(4, -14);
  game.play(STEP);
  assert.ok(court.rules.chanceToSteal(shaq, lebron, 0.5) > 0);
  assert.equal(game.decide(shotBy(lebron, { three: true })), 2);
  assert.deepEqual(game.state.scores, [1, 2]);
});

test('12 seconds to shoot, but a shot that is on its way still counts', () => {
  const { court, players, game, calls, run, live } = newGame();
  const [me] = players;
  live();
  const alone = () => { sendAway(players); me.wish.x = me.wish.z = 0; return game.state.phase !== 'live'; };
  const seconds = run(14, alone);
  assert.ok(seconds > 11.8 && seconds < 12.2, `${seconds}`);
  assert.deepEqual([game.state.phase, game.state.ball], ['whistle', 1]);
  assert.equal(calls.at(-1).title, 'SHOT CLOCK');
  run(8, () => game.state.phase === 'live');
  assert.equal(court.ball.holder.team, 1);
  assert.equal(game.state.shotClock, 12);

  const second = newGame();
  second.live();
  second.game.shotLeft = 0.8;
  second.court.pressShoot();
  second.run(0.7, () => sendAway(second.players));
  second.court.releaseShoot(second.players[0], 0.74);
  second.run(0.6, () => sendAway(second.players));
  assert.equal(second.game.state.phase, 'live', 'the ball is in the air');
  assert.ok(second.court.ball.shot);
});

test('ahead when the time is up wins, a tie goes on until somebody has 2 more points', () => {
  const ahead = newGame();
  ahead.live();
  ahead.game.set({ scores: [7, 6] });
  ahead.game.left = 0.01;
  ahead.run(0.1);
  assert.deepEqual([ahead.game.state.over, ahead.game.state.winner], [true, 0]);
  assert.equal(ahead.game.task, 'Your team wins!');

  const { players, game, calls, run, live } = newGame();
  const [me, , , jordan] = players;
  live();
  game.set({ scores: [6, 6] });
  game.left = 0.01;
  run(0.1);
  assert.deepEqual([game.state.over, game.state.overtime, game.state.ball], [false, true, 1]);
  assert.equal(calls.at(-1).title, 'OVERTIME');
  run(8, () => game.state.phase === 'live');
  game.decide(shotBy(jordan));
  assert.equal(game.state.over, false, 'one point is not enough');
  game.decide(shotBy(me));
  assert.equal(game.state.over, false, 'one each');
  game.decide(shotBy(jordan));
  assert.deepEqual([game.state.over, game.state.winner, game.state.scores], [true, 1, [7, 8]]);
});

test('a basket when the time is up decides the game', () => {
  const { players: [me], game, live } = newGame();
  live();
  game.set({ scores: [5, 6] });
  game.left = 0;
  game.decide(shotBy(me, { three: true }));
  assert.deepEqual([game.state.over, game.state.winner], [true, 0]);
});

test('the official game goes to 21 in 10 minutes, the short one to 11 in 5', () => {
  for (const [length, goal, minutes] of [['official', 21, 10], ['short', 11, 5], ['nonsense', 21, 10]]) {
    const { players: [me], game, live } = newGame({ length });
    assert.deepEqual([game.goal, game.state.clock], [goal, minutes * 60]);
    live();
    game.set({ scores: [goal - 1, 3] });
    game.decide(shotBy(me));
    assert.equal(game.state.over, true);
  }
});

test('you always play the one of your team who has the ball', () => {
  const { court, players, live } = newGame();
  const [me, shaq, kobe, jordan] = players;
  live();
  court.give(shaq);
  court.update(STEP);
  assert.equal(court.me, shaq);
  court.give(jordan);
  court.update(STEP);
  assert.equal(court.me, shaq, 'you stay who you are in defence');
  // Q: the teammate closest to the ball.
  jordan.place(3, -12);
  me.place(9, -6);
  kobe.place(2, -13.5);
  court.rules.switchPlayer();
  assert.equal(court.me, kobe);
  court.give(me);
  court.update(STEP);
  court.rules.switchPlayer();
  assert.equal(court.me, me, 'not while your team has the ball');
});

test('a pass goes to the teammate you push toward, or else to the best shot', () => {
  const { court, players, live } = newGame();
  const [me, shaq, kobe] = players;
  live();
  me.place(...Object.values(TOP), RIM);
  shaq.place(-7, -12);
  kobe.place(7, -12);
  sendAway(players);
  const aimedAt = (x) => {
    Object.assign(me.wish, { x, z: 0 });
    court.rules.onStep(STEP);
    return court.aimed.to;
  };
  assert.equal(aimedAt(-1), shaq);
  assert.equal(aimedAt(1), kobe);
  court.aimed = null;
  assert.equal(aimedAt(0), kobe, 'they shoot better from there');
});

test('a pass takes a moment, and then you play whoever caught it', () => {
  const { court, players, game, run, live } = newGame();
  const [me, , kobe] = players;
  live();
  const caught = run(2, (t) => {
    sendAway(players);
    if (t < 0.02) { Object.assign(me.wish, { x: 1, z: 0 }); court.rules.onStep(STEP); court.pass(); me.wish.x = 0; }
    return court.ball.holder === kobe;
  });
  assert.ok(caught > 0.4 && caught < 1.2, `${caught}`);
  assert.equal(court.me, kobe);
  assert.equal(game.state.ball, 0);
  // Made right after the pass: an assist. Not 5 seconds later.
  game.time = game.lastPass.time + 2;
  game.decide(shotBy(kobe));
  assert.equal(game.state.stats[players.indexOf(me)].assists, 1);
  game.lastPass = { from: me, to: kobe, time: game.time - 5 };
  game.decide(shotBy(kobe));
  assert.equal(game.state.stats[players.indexOf(me)].assists, 1);
});

test('an opponent on the way can catch a pass', () => {
  const { court, players, game, calls, run, live } = newGame();
  const [me, shaq, kobe, jordan] = players;
  live();
  court.rules.chanceToIntercept = () => 1;
  me.place(0, -9);
  shaq.place(-7, -9);
  kobe.place(7, -9);
  jordan.place(3.5, -9);
  assert.ok(passRisk(me.position, kobe.position, [jordan]) > 0.9);
  assert.equal(passRisk(me.position, shaq.position, [jordan]), 0);
  assert.ok(interceptChance(jordan, me.position, kobe.position) >= 0.3);
  court.pass(me, kobe);
  run(1.5, () => court.ball.holder === jordan);
  assert.equal(court.ball.holder, jordan);
  assert.equal(game.state.ball, 1);
  assert.equal(game.state.stats[players.indexOf(jordan)].steals, 1);
  assert.equal(calls.at(-1).title, 'PASS STOLEN!');
});

test('a rebound gives 12 new seconds and counts for whoever gets it', () => {
  const { court, players, game, live } = newGame();
  const [me, shaq, , jordan] = players;
  live();
  game.shotLeft = 3;
  game.decide(shotBy(me, { made: false }));
  court.give(shaq);
  assert.equal(game.shotLeft, 12);
  assert.equal(game.state.stats[1].rebounds, 1);
  assert.equal(game.state.mustClear, false, 'your own rebound may go up again');
  game.shotLeft = 3;
  court.give(me); // no shot in between
  assert.deepEqual([game.shotLeft, game.state.stats[0].rebounds], [3, 0]);
  game.decide(shotBy(me, { made: false }));
  jordan.place(2, -16);
  court.give(jordan);
  assert.deepEqual([game.state.ball, game.state.mustClear, game.state.stats[3].rebounds], [1, true, 1]);
});

test('every opponent gets one defender, and somebody helps when one is beaten', () => {
  const { players, game } = newGame();
  const [me, shaq, kobe, jordan, lebron, kyrie] = players;
  const defence = new TeamDefence(game, 1);
  me.place(-6, -12);
  shaq.place(0, -9);
  kobe.place(6, -12);
  jordan.place(5, -13);
  lebron.place(-5, -13);
  kyrie.place(0, -11);
  defence.update(STEP, me);
  assert.deepEqual([lebron, kyrie, jordan].map((defender) => defence.men.get(defender)), [me, shaq, kobe]);
  assert.equal(defence.helper, null);
  // Past LeBron, on the way to the rim.
  me.place(-2, -16);
  lebron.place(-5, -11);
  kyrie.place(1, -14);
  me.velocity.set(1.5, 0, -3);
  defence.update(STEP, me);
  assert.equal(defence.helper, kyrie);
});

test('whole games end on every level, with passes, blocks and rebounds', () => {
  const total = { passes: 0, rebounds: 0, blocks: 0, assists: 0, points: 0, attempts: 0, makes: 0 };
  const teams = [[OURS, THEIRS], [['iverson', 'durant', 'kyrie'], ['curry', 'shaq', 'lebron']]];
  for (const { id: difficulty } of DIFFICULTIES) for (const lineup of teams) {
    const { court, players, game, run } = newGame({ difficulty, demo: true, length: 'short' }, lineup);
    const { onPass } = court.rules;
    court.rules.onPass = (...all) => { total.passes += 1; onPass(...all); };
    let [held, holder, loose] = [0, null, 0];
    const seconds = run(700, () => {
      for (const { position, character } of players) {
        assert.ok(Number.isFinite(position.x + position.z), character.id);
        assert.ok(Math.abs(position.x) <= 11.7 && position.z <= 1.6 && position.z >= -21.5, `${character.id} left the court: ${position.x.toFixed(2)}, ${position.z.toFixed(2)}`);
      }
      held = court.ball.holder === holder ? held + STEP : 0;
      holder = court.ball.holder;
      loose = holder || court.ball.shot || court.ball.receiver ? 0 : loose + STEP;
      assert.ok(!holder || held < 16, `${difficulty}: ${holder?.character.id} does nothing with the ball`);
      assert.ok(loose < 12, `${difficulty}: nobody gets the ball`);
      return game.state.over;
    });
    assert.ok(game.state.over, `${difficulty} after ${seconds} s: ${game.state.scores}`);
    const [ours, theirs] = game.state.scores;
    assert.ok(ours !== theirs && (game.state.winner === 0) === ours > theirs);
    for (const team of [0, 1]) assert.equal(players.reduce((sum, player, i) => sum + (player.team === team ? game.state.stats[i].points : 0), 0), game.state.scores[team]);
    for (const line of game.state.stats) for (const [what, count] of Object.entries(line)) if (what in total) total[what] += count;
  }
  for (const [what, count] of Object.entries(total)) assert.ok(count > 5, `${what}: ${JSON.stringify(total)}`);
  assert.ok(total.makes / total.attempts > 0.25 && total.makes / total.attempts < 0.65, JSON.stringify(total));
});

test('a layup that is still in the hands at the whistle does not count', () => {
  const { players: [me], game, live } = newGame();
  live();
  game.set({ scores: [4, 6], phase: 'whistle' });
  assert.equal(game.decide(shotBy(me)), 0);
  game.set({ phase: 'over', over: true, winner: 1 });
  assert.equal(game.decide(shotBy(me, { three: true })), 0);
  assert.deepEqual([game.state.scores, game.state.winner], [[4, 6], 1]);
});

test('overtime stops a shot that somebody is still holding', () => {
  const { court, players: [me], game, run, live } = newGame();
  live();
  game.set({ scores: [6, 6] });
  court.pressShoot();
  assert.equal(me.action, 'charging');
  game.left = 0.01;
  run(0.1);
  assert.ok(game.state.overtime);
  assert.notEqual(me.action, 'charging');
});

test('a grab that began before the whistle takes nothing', () => {
  const { court, players: [me, , , jordan], game, live } = newGame();
  live();
  jordan.place(me.position.x, me.position.z - 1);
  game.set({ phase: 'whistle' });
  assert.equal(court.grab(jordan, { side: me.hand, aim: 'ball' }), 'air');
  assert.equal(court.ball.holder, me);
  assert.equal(game.state.stats[3].steals, 0);
});
