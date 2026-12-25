// Unit tests for the game-mode rules in src/game/modes/modes.js
// and the record book in src/game/state/store.js.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getCharacter, ROSTER } from '../src/game/characters/roster.js';
import { COURT_PLAY_AREA, HOOPS } from '../src/game/court/courtConfig.js';
import {
  applyShot,
  BALLS_PER_RACK,
  createModeState,
  FIRE_STREAK,
  formatClock,
  getActiveSpot,
  getFinalScore,
  getLength,
  getMode,
  getModeScoreboard,
  getRuleset,
  getShotPoints,
  isClutch,
  MODES,
  RACK_RADIUS,
  RULESETS,
  startMode,
  THREE_POINT_RACKS,
  tickMode,
  WORLD_SPOTS,
} from '../src/game/modes/modes.js';
import { isThreePointer } from '../src/game/modes/scoring.js';

const curry = getCharacter('curry');
const jordan = getCharacter('jordan');
const lebron = getCharacter('lebron');
const kyrie = getCharacter('kyrie');
const NORTH = HOOPS.find((hoop) => hoop.id === 'north').rim;

const MAKE_TWO = { made: true, zone: 'mid', three: false, distance: 5, grade: 'good' };
const MAKE_THREE = { made: true, zone: 'three', three: true, distance: 8, grade: 'good' };
const MISS = { made: false, zone: 'mid', three: false, distance: 5, grade: 'early' };

function play(state, shots, character = curry) {
  const results = [];
  for (const shot of shots) {
    const result = applyShot(state, shot, character);
    results.push(result);
    state = result.state;
  }
  return { state, results };
}

test('every mode is listed once with the fields the menus need', () => {
  const ids = MODES.map((mode) => mode.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ['shootaround', 'blitz', 'three-point', 'around-world', 'horse']) assert.ok(ids.includes(id), id);
  for (const mode of MODES) {
    for (const key of ['name', 'tagline', 'description', 'accent', 'icon']) assert.ok(mode[key], `${mode.id}.${key}`);
    assert.ok(mode.versus || mode.unit, `${mode.id} counts something`); // against others: games won
    assert.ok(Array.isArray(mode.rules) && mode.rules.length > 0, `${mode.id}.rules`);
  }
  assert.equal(getMode('nope').id, 'shootaround', 'unknown ids fall back to shootaround');
});

test('3 on 3 has two sets of rules, each with a short and an official game', () => {
  assert.deepEqual(RULESETS.map(({ id }) => id), ['nba', 'street']);
  for (const { id, name, rules, lengths } of RULESETS) {
    assert.ok(name && rules.length, id);
    assert.deepEqual(lengths.map((length) => length.id), ['short', 'official']);
    for (const length of lengths) assert.ok(length.name && length.seconds > 0, `${id}/${length.id}`);
    assert.ok(getLength(id, 'short').seconds < getLength(id, 'official').seconds);
    assert.equal(getLength(id, 'endless').id, 'official');
  }
  assert.equal(getRuleset('nope').id, 'nba');
  assert.ok(getLength('nba', 'short').overtime > 0 && !getLength('nba', 'short').goal, 'the clock decides');
  assert.equal(getLength('street', 'official').goal, 21);
});

test('fresh mode state: shootaround runs at once, other modes wait for the countdown', () => {
  const free = createModeState('shootaround');
  assert.equal(free.started, true);
  assert.equal(free.timeLeft, null);
  for (const id of ['blitz', 'three-point', 'around-world']) {
    const state = createModeState(id);
    assert.equal(state.started, false, id);
    assert.equal(state.score, 0);
    assert.equal(state.over, false);
  }
  assert.equal(createModeState('blitz').timeLeft, 60);
  assert.equal(createModeState('three-point').timeLeft, 60);
});

test('the clock: nothing moves before the start, then it counts down to a buzzer', () => {
  const waiting = createModeState('blitz');
  assert.equal(tickMode(waiting, 5), waiting, 'not started: same object back');
  let state = startMode(waiting);
  state = tickMode(state, 59.5);
  assert.ok(Math.abs(state.timeLeft - 0.5) < 1e-9);
  assert.equal(state.over, false);
  assert.equal(isClutch(state), true);
  state = tickMode(state, 1);
  assert.equal(state.timeLeft, 0);
  assert.equal(state.over, true);
  assert.equal(isClutch(state), false, 'no clutch after the buzzer');
  assert.equal(tickMode(state, 1), state, 'over: frozen');
  // Clutch boundary.
  assert.equal(isClutch({ ...state, timeLeft: 10, over: false }), true);
  assert.equal(isClutch({ ...state, timeLeft: 10.01, over: false }), false);
  assert.equal(isClutch(createModeState('shootaround')), false, 'untimed modes are never clutch');
  // Untimed modes only count up.
  let world = startMode(createModeState('around-world'));
  world = tickMode(world, 100);
  assert.equal(world.elapsed, 100);
  assert.equal(world.over, false);
});

test('streaks: three makes in a row set you on fire, a miss puts it out', () => {
  const { state, results } = play(createModeState('shootaround'), [MAKE_TWO, MAKE_TWO, MAKE_TWO, MAKE_TWO, MISS]);
  assert.equal(FIRE_STREAK, 3);
  assert.deepEqual(results.map((r) => Boolean(r.fireStarted)), [false, false, true, false, false]);
  assert.deepEqual(results.map((r) => Boolean(r.fireEnded)), [false, false, false, false, true]);
  assert.equal(state.streak, 0);
  assert.equal(state.bestStreak, 4);
  assert.equal(state.onFire, false);
  assert.equal(state.makes, 4);
  assert.equal(state.attempts, 5);
});

test('shootaround points: 2s, 3s and signature bonuses', () => {
  const free = createModeState('shootaround');
  assert.equal(getShotPoints(free, MAKE_TWO, curry), 2);
  assert.equal(getShotPoints(free, MAKE_THREE, curry), 3);
  assert.equal(getShotPoints(free, MISS, curry), 0);
  const deep = { made: true, zone: 'deep', three: true, distance: 12, grade: 'good' };
  assert.equal(getShotPoints(free, deep, curry), 4, 'Logo Range bonus');
  assert.equal(getShotPoints(free, deep, kyrie), 3);
  const dunk = { made: true, zone: 'dunk', three: false, distance: 1, grade: 'good' };
  assert.equal(getShotPoints(free, dunk, jordan), 3, 'Air Time bonus');
  assert.equal(getShotPoints(free, dunk, lebron), 2);
  const { state } = play(free, [MAKE_TWO, MAKE_THREE, MISS, { ...MAKE_THREE, distance: 9.5 }]);
  assert.equal(state.score, 8);
  assert.equal(state.threes, 2);
  assert.equal(state.longestMake, 9.5);
  assert.equal(state.over, false, 'shootaround never ends by itself');
});

test('blitz: +1 for perfect releases and double points while on fire', () => {
  let state = startMode(createModeState('blitz'));
  assert.equal(getShotPoints(state, { ...MAKE_TWO, grade: 'perfect' }, curry), 3);
  ({ state } = play(state, [MAKE_TWO, MAKE_TWO, MAKE_TWO])); // third make lights the fire
  assert.equal(state.onFire, true);
  assert.equal(state.score, 6, 'the make that starts the fire is not doubled yet');
  const result = applyShot(state, { ...MAKE_THREE, grade: 'perfect' }, curry);
  assert.equal(result.points, 8, '(3 + 1 perfect) x 2 on fire');
});

test('three-point contest: 5 racks of 5, money balls, ends after ball 25', () => {
  let state = startMode(createModeState('three-point'));
  const spot = getActiveSpot(state);
  assert.equal(spot.index, 0);
  assert.equal(spot.moneyBall, false);
  assert.equal(spot.radius, RACK_RADIUS, 'contest racks use the smaller ring');
  const results = [];
  for (let i = 0; i < 25; i += 1) {
    const active = getActiveSpot(state);
    assert.ok(active, `spot for ball ${i + 1}`);
    assert.equal(active.index, Math.floor(i / BALLS_PER_RACK), `rack for ball ${i + 1}`);
    assert.equal(active.moneyBall, i % BALLS_PER_RACK === BALLS_PER_RACK - 1, `money ball flag for ball ${i + 1}`);
    const result = applyShot(state, MAKE_THREE, curry);
    results.push(result);
    state = result.state;
  }
  assert.equal(state.score, 30, 'perfect round = 30');
  assert.equal(state.over, true);
  assert.deepEqual(results.map((r, i) => (r.rackDone ? i + 1 : null)).filter(Boolean), [5, 10, 15, 20, 25]);
  assert.deepEqual(results.map((r, i) => (r.finished ? i + 1 : null)).filter(Boolean), [25]);
  assert.equal(getActiveSpot(state), null);
  const after = applyShot(state, MAKE_THREE, curry);
  assert.equal(after.points, 0);
  assert.equal(after.state, state, 'no shots count after the end');
  // Misses still use up balls.
  let misses = startMode(createModeState('three-point'));
  for (let i = 0; i < 25; i += 1) misses = applyShot(misses, MISS, curry).state;
  assert.equal(misses.over, true);
  assert.equal(misses.score, 0);
});

test('three-point racks sit behind the arc and inside the court', () => {
  assert.equal(THREE_POINT_RACKS.length, 5);
  for (const rack of THREE_POINT_RACKS) {
    assert.equal(isThreePointer(rack.x, rack.z), true, `${rack.label} centre is a three`);
    assert.ok(Math.abs(rack.x) < COURT_PLAY_AREA.halfW && Math.abs(rack.z) < COURT_PLAY_AREA.halfL, `${rack.label} in bounds`);
  }
});

test('the whole shooting ring of every rack is behind the arc', () => {
  for (const rack of THREE_POINT_RACKS) {
    for (let a = 0; a < 16; a += 1) {
      const angle = (a / 16) * Math.PI * 2;
      const x = rack.x + Math.cos(angle) * RACK_RADIUS;
      const z = rack.z + Math.sin(angle) * RACK_RADIUS;
      assert.equal(isThreePointer(x, z), true, `${rack.label} ring edge (${x.toFixed(2)}, ${z.toFixed(2)})`);
    }
  }
});

test('around the world: 7 spots 6 m out, misses repeat, time is the score', () => {
  assert.equal(WORLD_SPOTS.length, 7);
  for (const spot of WORLD_SPOTS) {
    assert.ok(Math.abs(Math.hypot(spot.x - NORTH[0], spot.z - NORTH[2]) - 6) < 0.02, `${spot.label} 6 m from the rim`);
    assert.ok(Math.abs(spot.x) < COURT_PLAY_AREA.halfW && Math.abs(spot.z) < COURT_PLAY_AREA.halfL, `${spot.label} in bounds`);
  }
  let state = startMode(createModeState('around-world'));
  state = applyShot(state, MISS, curry).state;
  assert.equal(getActiveSpot(state).index, 0, 'a miss keeps you on the spot');
  let finished = 0;
  for (let i = 0; i < 7; i += 1) {
    state = tickMode(state, 3.33);
    const result = applyShot(state, MAKE_TWO, curry);
    assert.equal(result.rackDone, true);
    if (result.finished) finished += 1;
    state = result.state;
  }
  assert.equal(finished, 1);
  assert.equal(state.over, true);
  assert.equal(getActiveSpot(state), null);
  assert.equal(getFinalScore(state), Math.round(7 * 3.33 * 10) / 10);
  assert.equal(getFinalScore({ ...createModeState('blitz'), score: 42 }), 42);
});

test('jumbotron text never throws and shows the right state', () => {
  for (const mode of MODES) {
    for (const player of ROSTER) {
      const board = getModeScoreboard(createModeState(mode.id), player);
      for (const key of ['title', 'leftLabel', 'rightLabel', 'line1', 'line2', 'center']) assert.equal(typeof board[key], 'string', `${mode.id}/${player.id}.${key}`);
      assert.ok(Number.isFinite(board.leftValue) && Number.isFinite(board.rightValue), `${mode.id}/${player.id} values`);
    }
  }
  const onFire = { ...startMode(createModeState('blitz')), onFire: true };
  assert.match(getModeScoreboard(onFire, curry).line2, /ON FIRE/);
  const done = { ...createModeState('around-world'), spot: 7, over: true };
  assert.match(getModeScoreboard(done, curry).line2, /COMPLETE/);
});

test('clock text', () => {
  assert.equal(formatClock(null), '--');
  assert.equal(formatClock(undefined), '--');
  assert.equal(formatClock(60), '1:00');
  assert.equal(formatClock(65), '1:05');
  assert.equal(formatClock(10), '0:10');
  assert.equal(formatClock(9.44), '9.4');
  assert.equal(formatClock(0), '0.0');
  assert.equal(formatClock(-3), '0.0');
});

test('clock text never shows 10.0 under ten seconds', () => {
  assert.equal(formatClock(9.97), '9.9');
  assert.equal(formatClock(9.999), '9.9');
});

test('record book keeps the best score per mode', async () => {
  const { store } = await import('../src/game/state/store.js');
  assert.equal(store.submitScore('blitz', 10, 'curry'), true);
  assert.equal(store.submitScore('blitz', 8, 'curry'), false);
  assert.equal(store.submitScore('blitz', 12, 'jordan'), true);
  assert.equal(store.get().records.blitz.score, 12);
  assert.equal(store.get().records.blitz.characterId, 'jordan');
});

test('record book: lower is better for Around the World', async () => {
  const { store } = await import('../src/game/state/store.js');
  const lowerIsBetter = getMode('around-world').lowerIsBetter;
  assert.equal(lowerIsBetter, true);
  assert.equal(store.submitScore('around-world', 40, 'curry', lowerIsBetter), true);
  assert.equal(store.submitScore('around-world', 30, 'curry', lowerIsBetter), true, 'a faster time is a new record');
  assert.equal(store.submitScore('around-world', 50, 'curry', lowerIsBetter), false, 'a slower time is not');
  assert.equal(store.get().records['around-world'].score, 30);
});

test('record book: a zero score is never a record', async () => {
  const { store } = await import('../src/game/state/store.js');
  assert.equal(store.submitScore('three-point', 0, 'curry'), false);
  assert.equal(store.get().records['three-point'], undefined);
});
