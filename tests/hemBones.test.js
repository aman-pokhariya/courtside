// The simple clothes of the players you don't control: fabric that hangs on
// "hem bones" (src/game/characters/hemBones.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { dressInNode } from '../src/game/characters/dev/loadForNode.mjs';
import { ROSTER } from '../src/game/characters/roster.js';

const STEP = 1 / 60;
const find = (dressing, name) => dressing.parts.find((part) => part.name === name);
const pointsOf = (part, every = 7) => {
  part.updateMatrixWorld(true);
  const out = [];
  for (let i = 0; i < part.geometry.attributes.position.count; i += every) out.push(part.localToWorld(part.getVertexPosition(i, new Vector3())));
  return out;
};
const furthest = (a, b) => Math.max(...a.map((p, i) => p.distanceTo(b[i])));

test('simple clothes: every point belongs to its bones, and nobody has cloth physics', async () => {
  for (const character of ROSTER) {
    const { dressing } = await dressInNode(character, { simple: true });
    assert.equal(dressing.cloth.length, 0);
    for (const name of ['legend-shorts', 'legend-jersey', 'legend-body']) {
      const part = find(dressing, name);
      assert.ok(part?.isSkinnedMesh, `${character.id}: ${name}`);
      const { skinIndex, skinWeight, position } = part.geometry.attributes;
      for (let i = 0; i < position.count; i += 1) {
        const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i);
        if (Math.abs(sum - 1) > 1e-3) assert.fail(`${character.id} ${name}: the weights of point ${i} add up to ${sum}`);
        for (let k = 0; k < 4; k += 1) if (!part.skeleton.bones[skinIndex.getComponent(i, k)]) assert.fail(`${character.id} ${name}: no such bone at ${i}`);
      }
    }
    dressing.dispose();
  }
});

test('standing still the clothes hang where they were made, moving they swing and come back', async () => {
  const { scene, dressing } = await dressInNode(ROSTER[0], { simple: true });
  const [shorts, jersey, body] = ['legend-shorts', 'legend-jersey', 'legend-body'].map((name) => find(dressing, name));
  const made = [shorts, jersey].map((part) => pointsOf(part));
  const cut = shorts.geometry.attributes.position;
  assert.ok(furthest(made[0].map((p) => shorts.worldToLocal(p.clone())), made[0].map((_, i) => new Vector3().fromBufferAttribute(cut, i * 7))) < 1e-4, 'as they were cut');
  for (let i = 0; i < 30; i += 1) dressing.update(STEP);
  [shorts, jersey].forEach((part, i) => assert.ok(furthest(pointsOf(part), made[i]) < 1e-4, part.name));

  // Off at 6 m/s: the hem lags behind the body, but never further than 8 cm.
  const lagOf = (part) => furthest(pointsOf(part), made[part === shorts ? 0 : 1].map((p) => p.clone().add(scene.position)));
  let most = 0;
  for (let i = 0; i < 40; i += 1) {
    scene.position.z += 6 * STEP;
    dressing.update(STEP);
    most = Math.max(most, lagOf(shorts));
  }
  assert.ok(most > 0.01, `the shorts move by ${(most * 100).toFixed(1)} cm`);
  assert.ok(most < 0.08, `${most}`);
  // Stop: they swing on, then hang still again.
  dressing.update(STEP);
  dressing.update(STEP);
  assert.ok(lagOf(shorts) > 0.004);
  for (let i = 0; i < 120; i += 1) dressing.update(STEP);
  assert.ok(lagOf(shorts) < 0.002 && lagOf(jersey) < 0.002);

  // A new place on the court is not a movement.
  scene.position.x += 5;
  dressing.update(STEP);
  assert.ok(lagOf(shorts) < 1e-3);
  // Only fabric swings, not the skin.
  const before = pointsOf(body).map((p) => p.sub(scene.position));
  scene.position.z += 6 * STEP;
  dressing.update(STEP);
  assert.ok(furthest(pointsOf(body).map((p) => p.sub(scene.position)), before) < 1e-4);
  dressing.dispose();
});
