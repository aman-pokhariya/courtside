import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceNpcCrowd, createNpcCrowd, NPC_MIN_GAP, NPC_ROUTE_LENGTH, sampleNpcRoute } from '../src/features/court/npcCrowd.js';

test('the complete concourse route stays outside the court and clear of hoops and courtside furniture', () => {
  const sample = {};
  for (let distance = 0; distance < NPC_ROUTE_LENGTH; distance += 0.05) {
    sampleNpcRoute(distance, sample);
    const { x, z } = sample;
    // 0.35m body radius plus clearance from the painted playing area.
    assert.ok(Math.abs(x) >= 11.35 || Math.abs(z) >= 21.35);
    // Back of each stanchion is z=±23.35; pedestrian centres need 0.5m more.
    if (Math.abs(x) < 1.2) assert.ok(Math.abs(z) > 23.85);
    for (const [px, pz, radius] of [[14.3, -6, 1.65], [14.3, 3.5, 2.05], [14.3, 12.2, 0.9], [-14.3, 4.5, 2.1], [-14.3, 12.2, 1.6], [-14, -4.5, 1.5]]) {
      // These fixtures extend mostly along the sideline: the lane's lateral
      // clearance keeps even their widest ends outside the walkers' bodies.
      if (Math.abs(z - pz) < radius) assert.ok(Math.abs(x - px) > 1.5);
    }
  }
});

test('route joins have continuous positions and facing, including the loop wrap', () => {
  const before = {}, after = {};
  for (let d = 0; d <= NPC_ROUTE_LENGTH; d += 0.05) {
    sampleNpcRoute(d - 0.001, before);
    sampleNpcRoute(d + 0.001, after);
    assert.ok(Math.hypot(after.x - before.x, after.z - before.z) <= 0.00201);
    const angle = Math.atan2(Math.sin(after.yaw - before.yaw), Math.cos(after.yaw - before.yaw));
    assert.ok(Math.abs(angle) < 0.002);
  }
});

test('30/60/120 fps produce the same walking and pause state', () => {
  const crowds = [30, 60, 120].map((fps) => {
    const crowd = createNpcCrowd(8);
    for (let frame = 0; frame < fps * 120; frame++) advanceNpcCrowd(crowd, 1 / fps);
    return crowd;
  });
  for (const crowd of crowds.slice(1)) crowd.people.forEach((person, index) => {
    assert.ok(Math.abs(person.distance - crowds[0].people[index].distance) < 1e-7);
    assert.ok(Math.abs(person.speed - crowds[0].people[index].speed) < 1e-7);
  });
});

test('different speeds and rest stops never let followers overlap over ten minutes', () => {
  const crowd = createNpcCrowd(8);
  let sawRest = false;
  for (let frame = 0; frame < 60 * 600; frame++) {
    advanceNpcCrowd(crowd, 1 / 60);
    crowd.people.forEach((person, index) => {
      const next = crowd.people[(index + 1) % crowd.people.length];
      const gap = (next.distance - person.distance + NPC_ROUTE_LENGTH) % NPC_ROUTE_LENGTH;
      assert.ok(gap >= NPC_MIN_GAP - 1e-8);
      assert.ok(Math.hypot(next.x - person.x, next.z - person.z) >= 1.4);
      if (person.pauseRemaining > 0 && person.speed < 0.05) sawRest = true;
    });
  }
  assert.ok(sawRest);
});

test('modal pause freezes the crowd and tab-resume delta cannot teleport it', () => {
  const crowd = createNpcCrowd(4);
  const start = crowd.people.map((person) => person.distance);
  advanceNpcCrowd(crowd, 1, true);
  assert.deepEqual(crowd.people.map((person) => person.distance), start);
  advanceNpcCrowd(crowd, 100);
  crowd.people.forEach((person, i) => assert.ok(person.distance - start[i] < 0.4));
});
