import assert from 'node:assert/strict';
import test from 'node:test';
import { HOOPS } from '../src/game/court/courtConfig.js';
import { hoopObstacles, pushOut } from '../src/game/court/obstacles.js';

const close = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('the arena stanchion base sits behind each baseline', () => {
  const [north] = hoopObstacles('arena', HOOPS[0]);
  assert.equal(north.kind, 'box');
  assert.ok(close(north.minZ, -23.35) && close(north.maxZ, -21.35), `north z ${north.minZ}..${north.maxZ}`);
  const [south] = hoopObstacles('arena', HOOPS[1]);
  assert.ok(close(south.minZ, 21.35) && close(south.maxZ, 23.35), `south z ${south.minZ}..${south.maxZ}`);
  // Behind the baseline (z = +-21), never on the court.
  assert.ok(north.maxZ < -21 && south.minZ > 21);
});

test('outdoor and street hoops have a pole, the gym has nothing on the floor', () => {
  const [pole] = hoopObstacles('outdoor', HOOPS[0]);
  assert.equal(pole.kind, 'circle');
  assert.ok(close(pole.z, -20.8));
  assert.equal(hoopObstacles('street', HOOPS[1])[0].z, 20.8);
  assert.deepEqual(hoopObstacles('gym', HOOPS[0]), []);
});

test('a player walking into the stanchion base is pushed out of it', () => {
  const obstacles = hoopObstacles('arena', HOOPS[0]);
  const pos = { x: 0.2, z: -22.3 }; // inside the base
  const hit = pushOut(pos, 0.3, obstacles);
  assert.ok(hit, 'should report a push');
  const box = obstacles[0];
  const cx = Math.max(box.minX, Math.min(pos.x, box.maxX));
  const cz = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
  assert.ok(Math.hypot(pos.x - cx, pos.z - cz) >= 0.3 - 1e-9, `still overlapping at ${pos.x}, ${pos.z}`);
});

test('pushOut leaves clear positions alone and lets high objects pass over', () => {
  const obstacles = hoopObstacles('arena', HOOPS[0]);
  const clear = { x: 3, z: -22.3 };
  assert.equal(pushOut(clear, 0.3, obstacles), null);
  assert.deepEqual(clear, { x: 3, z: -22.3 });
  const high = { x: 0, z: -22.3 };
  assert.equal(pushOut(high, 0.12, obstacles, 1.5), null, 'a ball 1.5 m up flies over the 1.18 m base');
});

test('a ball touching a pole is moved to its surface, pushed away from the centre', () => {
  const obstacles = hoopObstacles('outdoor', HOOPS[0]);
  const pos = { x: 0.1, z: -20.8 };
  const hit = pushOut(pos, 0.12, obstacles);
  assert.ok(close(Math.hypot(pos.x - 0, pos.z + 20.8), 0.24));
  assert.ok(hit.x > 0.99, 'pushed along +x');
});
