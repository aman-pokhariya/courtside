// Small helpers that make loading quick: work in steps (src/game/steps.js) and
// the search for the closest point (src/game/characters/nearest.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createFinder } from '../src/game/characters/nearest.js';
import { finish, inPieces } from '../src/game/steps.js';

function* count(to, each = () => {}) {
  for (let i = 0; i < to; i += 1) {
    each();
    yield;
  }
  return `counted to ${to}`;
}

test('work in steps gives the same result at once and in pieces', async () => {
  assert.equal(finish(count(5)), 'counted to 5');
  // A clock and a screen of our own: every step takes 2 ms.
  let now = 0;
  let pictures = 0;
  const real = { now: performance.now, frame: globalThis.requestAnimationFrame };
  performance.now = () => now;
  globalThis.requestAnimationFrame = (show) => { pictures += 1; setImmediate(show); };
  try {
    assert.equal(await inPieces(count(30, () => { now += 2; }), () => 6), 'counted to 30');
    assert.ok(pictures >= 10 && pictures <= 11, `3 steps before every picture: ${pictures}`);
    pictures = 0;
    await inPieces(count(30, () => { now += 2; }), () => 40);
    assert.ok(pictures <= 2, `${pictures}`);
  } finally {
    performance.now = real.now;
    globalThis.requestAnimationFrame = real.frame;
  }
});

test('the quick search finds the same point as looking at every one', () => {
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // Some points twice: then the first one counts.
  const points = Array.from({ length: 400 }, () => new Vector3(Math.round(random() * 20) / 10, random(), random() * 0.3));
  points.push(...points.slice(0, 50).map((p) => p.clone()));
  const closest = createFinder(points);
  for (let n = 0; n < 500; n += 1) {
    const at = new Vector3(random() * 3 - 0.5, random() * 1.4 - 0.2, random() * 0.5 - 0.1);
    let best = 0;
    points.forEach((p, i) => { if (p.distanceToSquared(at) < points[best].distanceToSquared(at)) best = i; });
    assert.equal(closest(at.x, at.y, at.z), best);
  }
  assert.equal(createFinder([])(0, 0, 0), -1);
});
