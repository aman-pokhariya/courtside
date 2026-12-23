import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLinks, createClothSim, findWeldGroups } from '../src/game/characters/clothSim.js';

// A hanging curtain: cols x rows particles, 2 cm apart, top row sewn on.
function curtain({ cols = 6, rows = 8, spacing = 0.02, free = 0.05, drive = 0.02 } = {}) {
  const rest = [];
  const maxDistance = [];
  const driveList = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      rest.push(c * spacing, 1 - r * spacing, 0);
      maxDistance.push(r === 0 ? 0 : free * (r / (rows - 1)));
      driveList.push(drive);
    }
  }
  const triangles = [];
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < cols - 1; c += 1) {
      const a = r * cols + c;
      triangles.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1);
    }
  }
  return {
    cols,
    rows,
    rest: Float32Array.from(rest),
    triangles,
    maxDistance: Float32Array.from(maxDistance),
    drive: Float32Array.from(driveList),
  };
}

const run = (sim, targets, frames, env = {}, dt = 1 / 60) => {
  for (let f = 0; f < frames; f += 1) sim.step(dt, targets, env);
};

const offsetFrom = (sim, targets, i) => Math.hypot(
  sim.positions[i * 3] - targets[i * 3],
  sim.positions[i * 3 + 1] - targets[i * 3 + 1],
  sim.positions[i * 3 + 2] - targets[i * 3 + 2],
);

test('mesh links: a quad has 5 edges and 1 bend link across its diagonal', () => {
  const { stretch, bend } = buildLinks([0, 1, 2, 2, 1, 3]);
  assert.equal(stretch.length / 2, 5);
  assert.deepEqual(Array.from(bend).sort(), [0, 3]);
});

test('seam points that sit on top of each other are welded', () => {
  const rest = Float32Array.from([0, 0, 0, 0.1, 0, 0, 0.0001, 0, 0, 0.1, 0.0002, 0]);
  const groups = findWeldGroups(rest, 0.0005).map((g) => g.slice().sort());
  assert.deepEqual(groups.sort(), [[0, 2], [1, 3]]);
});

test('two trouser legs that only touch are not sewn together', () => {
  const rest = Float32Array.from([0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(findWeldGroups(rest, 0.0005, [1, -1, 1]), [[0, 2]]);
});

test('a hanging cloth settles under gravity without blowing up or stretching', () => {
  const c = curtain();
  const sim = createClothSim({ ...c, damping: 0.05 });
  const targets = Float32Array.from(c.rest);
  sim.reset(targets);
  run(sim, targets, 240);
  for (const v of sim.positions) assert.ok(Number.isFinite(v), 'positions stay finite');
  for (let i = 0; i < c.cols; i += 1) assert.equal(offsetFrom(sim, targets, i), 0, 'the sewn row never moves');
  for (let i = 0; i < c.rest.length / 3; i += 1) {
    assert.ok(offsetFrom(sim, targets, i) <= c.maxDistance[i] + 1e-6, `particle ${i} stays within its max distance`);
  }
  // Gravity pulls the free rows down a little (fabric hangs), never up.
  const bottom = (c.rows - 1) * c.cols + 2;
  assert.ok(sim.positions[bottom * 3 + 1] <= targets[bottom * 3 + 1] + 1e-6);
});

test('inertia: when the body jerks sideways the hem lags behind, then swings back', () => {
  const c = curtain({ free: 0.08, drive: 0.03 });
  const sim = createClothSim({ ...c, gravity: 0, drag: 0, damping: 0.02 });
  const targets = Float32Array.from(c.rest);
  sim.reset(targets);
  const hem = (c.rows - 1) * c.cols + 3;
  // Move the whole garment +z (out of its plane) at 3 m/s for 0.1 s.
  for (let f = 0; f < 6; f += 1) {
    for (let i = 2; i < targets.length; i += 3) targets[i] += 3 / 60;
    sim.step(1 / 60, targets);
  }
  const lag = sim.positions[hem * 3 + 2] - targets[hem * 3 + 2];
  assert.ok(lag < -0.01, `hem trails the motion (lag ${lag.toFixed(4)} m)`);
  // Stop: after a while it has caught up again.
  run(sim, targets, 300);
  assert.ok(offsetFrom(sim, targets, hem) < 0.01, 'and settles back on the body');
});

test('air drag pushes the cloth backwards while the body runs forward', () => {
  const c = curtain({ free: 0.1, drive: 0.01 });
  // The curtain faces +z; run along +z at a steady 6 m/s.
  const sim = createClothSim({ ...c, gravity: 0, damping: 0 });
  const targets = Float32Array.from(c.rest);
  sim.reset(targets);
  for (let f = 0; f < 90; f += 1) {
    for (let i = 2; i < targets.length; i += 3) targets[i] += 6 / 60;
    sim.step(1 / 60, targets);
  }
  const hem = (c.rows - 1) * c.cols + 3;
  const behind = sim.positions[hem * 3 + 2] - targets[hem * 3 + 2];
  assert.ok(behind < -0.02, `the hem is blown back (${behind.toFixed(4)} m)`);
});

test('a bone capsule pushes the cloth out of the body', () => {
  const c = curtain({ free: 0.1 });
  const sim = createClothSim({ ...c, gravity: 0, drag: 0 });
  const targets = Float32Array.from(c.rest);
  sim.reset(targets);
  // A thigh-like capsule running through the lower curtain along x, 3 cm radius.
  const capsule = Float32Array.from([-0.1, 0.9, 0, 0.03, 0.2, 0.9, 0, 0.03]);
  run(sim, targets, 30, { colliders: capsule });
  for (let i = c.cols; i < c.rest.length / 3; i += 1) {
    const dy = sim.positions[i * 3 + 1] - 0.9;
    const dz = sim.positions[i * 3 + 2];
    assert.ok(Math.hypot(dy, dz) >= 0.03 - 1e-4, `particle ${i} is outside the capsule`);
  }
});

test('trousers: the leg inside keeps the fabric on its own side, the other leg pushes it inward', () => {
  const c = curtain({ free: 0.08, drive: 0.05 });
  const n = c.rest.length / 3;
  const normals = Float32Array.from({ length: n * 3 }, (_, k) => (k % 3 === 2 ? 1 : 0)); // the front of a trouser leg
  const depthOf = (by) => {
    const sim = createClothSim({ ...c, facing: normals, gravity: 0, drag: 0 });
    const targets = Float32Array.from(c.rest);
    sim.reset(targets);
    // A 3 cm thick leg that has already moved 1 cm too far, through the fabric.
    const colliders = Float32Array.from([-0.1, 0.9, 0.01, 0.03, 0.2, 0.9, 0.01, 0.03]);
    const worn = by === null ? undefined : { by: [new Uint8Array(n).fill(by)], turns: Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]) };
    run(sim, targets, 10, { colliders, normals, worn });
    return sim.positions[(5 * c.cols + 2) * 3 + 2]; // the row at the height of the leg
  };
  assert.ok(depthOf(null) < 0, 'a plain limb pushes the shortest way out: to the back');
  assert.ok(depthOf(1) > 0.03, 'the leg inside pushes it to the front, where it belongs');
  assert.ok(depthOf(0) < -0.01, 'a leg outside pushes it inward');
  assert.ok(Math.abs(depthOf(2)) < 1e-4, 'a limb that has nothing to do with it leaves it alone');
});

test('the backstop keeps cloth from sinking into the body', () => {
  const c = curtain({ free: 0.1 });
  const n = c.rest.length / 3;
  const backstop = new Float32Array(n).fill(0.002);
  const sim = createClothSim({ ...c, backstop, gravity: 0, drag: 0 });
  const targets = Float32Array.from(c.rest);
  const normals = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) normals[i * 3 + 2] = 1; // body surface faces +z
  sim.reset(targets);
  // Shove every free particle 3 cm into the body.
  for (let i = c.cols; i < n; i += 1) sim.positions[i * 3 + 2] -= 0.03;
  sim.step(1 / 60, targets, { normals });
  for (let i = c.cols; i < n; i += 1) assert.ok(sim.positions[i * 3 + 2] >= -0.002 - 1e-5, `particle ${i} is back on the surface`);
});

test('a teleport resets the cloth instead of flinging it', () => {
  const c = curtain();
  const sim = createClothSim(c);
  const targets = Float32Array.from(c.rest);
  sim.reset(targets);
  run(sim, targets, 10);
  for (let i = 0; i < targets.length; i += 3) targets[i] += 5;
  sim.step(1 / 60, targets);
  for (let i = 0; i < targets.length; i += 1) assert.equal(sim.positions[i], targets[i]);
});

test('drawn bigger (a taller legend), lengths and limits scale with the body', () => {
  const c = curtain({ free: 0.04 });
  const sim = createClothSim({ ...c, gravity: 0, drag: 0 });
  const k = 1.15;
  const targets = Float32Array.from(c.rest, (v) => v * k);
  sim.setScale(k);
  sim.reset(targets);
  run(sim, targets, 60);
  // With no forces and scaled rest lengths, nothing moves away from the targets.
  for (let i = 0; i < targets.length / 3; i += 1) assert.ok(offsetFrom(sim, targets, i) < 1e-4, `particle ${i} rests on its target`);
});
