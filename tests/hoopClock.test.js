// The clock above the hoops of the arena (src/game/court/hoopClock.js): what the
// digits look like, and what every mode shows on it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { drawHoopClock, LIT } from '../src/game/court/hoopClock.js';
import { applyShot, createModeState, getModeClock, startMode, tickMode } from '../src/game/modes/modes.js';
import { RESTING_CLOCK } from '../src/game/state/live.js';

const [W, H] = [512, 256];
const OFF = '#2c120e';

// A canvas that only remembers the boxes.
function drawn(clock) {
  const boxes = [];
  const ctx = { fillStyle: '', fillRect(x, y, w, h) { boxes.push({ x, y, w, h, color: ctx.fillStyle }); } };
  drawHoopClock(ctx, clock);
  const [ground, ...bars] = boxes;
  assert.deepEqual([ground.x, ground.y, ground.w, ground.h], [0, 0, W, H]);
  return bars;
}

test('every digit has its own bars, like on a real clock', () => {
  const looks = Object.values(LIT).map((bars) => bars.join());
  assert.equal(new Set(looks).size, looks.length);
  for (let digit = 0; digit <= 9; digit += 1) {
    const bars = drawn({ main: String(digit) });
    assert.equal(bars.length, 7);
    assert.equal(bars.filter(({ color }) => color !== OFF).length, LIT[digit].length, `${digit}`);
  }
  assert.equal(drawn({ main: '1' }).filter(({ color }) => color !== OFF).length, 2);
});

test('all clocks of the game fit on the board', () => {
  for (const clock of [{ main: '24' }, { top: '9:59', main: '24' }, { top: '0:07', main: '3' }, { main: '10-11' }, { main: '104' }, { main: '12:34' }, { main: '--' }]) {
    const bars = drawn(clock);
    assert.ok(bars.length > 0);
    for (const { x, y, w, h } of bars) assert.ok(x >= 20 && y >= 10 && x + w <= W - 20 && y + h <= 226, `${JSON.stringify(clock)}: ${[x, y, w, h].map(Math.round)}`);
    const [left, right] = [Math.min(...bars.map(({ x }) => x)), Math.max(...bars.map(({ x, w }) => x + w))];
    assert.ok(Math.abs(left + right - W) < 1, 'in the middle');
  }
});

test('it shows the time that is left, the time so far, or your points', () => {
  const blitz = startMode(createModeState('blitz'));
  assert.deepEqual(getModeClock(blitz), { main: '60', label: 'TIME' });
  assert.deepEqual(getModeClock(tickMode(blitz, 12.3)), { main: '48', label: 'TIME' });
  assert.deepEqual(getModeClock(tickMode(blitz, 99)), { main: '0', label: 'TIME' });
  const world = startMode(createModeState('around-world'));
  assert.deepEqual(getModeClock(tickMode(world, 75.9)), { main: '1:15', label: 'TIME' });
  const { state } = applyShot(createModeState('shootaround'), { made: true, zone: 'three', three: true, distance: 9 }, { signature: null });
  assert.deepEqual(getModeClock(state), { main: '3', label: 'POINTS' });
  for (const clock of [RESTING_CLOCK, getModeClock(blitz), getModeClock(world)]) assert.match(`${clock.top ?? ''}${clock.main}`, /^[0-9:-]+$/, 'only signs that the clock can show');
});
