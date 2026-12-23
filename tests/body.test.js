// Checks the dressed legends in Node: every part (body, jersey, shorts, socks,
// sleeves, bands) must be finite, properly skinned and sensibly sized, the kit
// must fit, and the cloth must survive a hard run.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Quaternion, Vector3 } from 'three';
import { getBodyProfile } from '../src/game/characters/bodyBuild.js';
import { getShortsInseam, getSockTop } from '../src/game/characters/bodyDress.js';
import { sampleSurface } from '../src/game/characters/bodyLimbs.js';
import { dressInNode } from '../src/game/characters/dev/loadForNode.mjs';
import { ROSTER } from '../src/game/characters/roster.js';

function checkGeometry(label, geometry) {
  const { position, normal, skinWeight, skinIndex } = geometry.attributes;
  assert.ok(position && position.count > 0, `${label}: has vertices`);
  const used = new Set(geometry.index ? geometry.index.array : position.array.map((_, i) => i));
  for (const i of used) {
    for (let k = 0; k < 3; k += 1) if (!Number.isFinite(position.getComponent(i, k))) assert.fail(`${label}: finite position ${i}`);
    if (normal) {
      const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      if (!(length > 0.5 && length < 1.5)) assert.fail(`${label}: unit normal at ${i} (${length})`);
    }
    if (skinWeight) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) {
        sum += skinWeight.getComponent(i, k);
        if (!(skinIndex.getComponent(i, k) >= 0 && skinIndex.getComponent(i, k) < 70)) assert.fail(`${label}: bone index at ${i}`);
      }
      if (Math.abs(sum - 1) > 1e-3) assert.fail(`${label}: weights sum to 1 at ${i} (got ${sum})`);
    }
  }
}

// Where a part really is in the rest pose, in metres.
const shapeOf = (dressing, part) => {
  const garment = dressing.cloth.find((g) => g.mesh === part);
  if (!garment) return sampleSurface(part).map(({ p }) => p);
  return Array.from({ length: garment.restLocal.length / 3 }, (_, i) => new Vector3().fromArray(garment.restLocal, i * 3));
};
// Half the width and the depth of a slice through a cloud of points.
function slice(points, y, tolerance, maxX = 1) {
  const near = points.filter((p) => Math.abs(p.y - y) < tolerance && Math.abs(p.x) < maxX);
  const zs = near.map((p) => p.z);
  return { half: Math.max(...near.map((p) => Math.abs(p.x))), depth: Math.max(...zs) - Math.min(...zs) };
}

// Share of a garment (above the crotch) whose triangles face away from the body.
function facingOut(points, index, crotch) {
  let out = 0;
  let all = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => points[index[t + k]]);
    const middle = a.clone().add(b).add(c).divideScalar(3);
    if (middle.y < crotch) continue;
    const face = b.clone().sub(a).cross(c.clone().sub(a)); // as long as the triangle is big
    all += face.length();
    if (face.dot(middle.setY(0)) > 0) out += face.length();
  }
  return out / all;
}

test('body: profiles are sane for every legend', () => {
  for (const legend of ROSTER) {
    const profile = getBodyProfile(legend);
    for (const [bone, value] of Object.entries(profile.bulk)) assert.ok(value > 0.8 && value < 1.25, `${legend.id} bulk ${bone}=${value}`);
    for (const [part, value] of Object.entries(profile.lengths)) assert.ok(value > 0.95 && value < 1.15, `${legend.id} length ${part}=${value}`);
    assert.ok(getShortsInseam(legend) >= 0.09 && getShortsInseam(legend) <= 0.42);
    assert.ok(getSockTop(legend) >= 0.2 && getSockTop(legend) <= 0.8);
  }
});

const EVERYBODY = ['head', 'body', 'lashes', 'jersey-top', 'jersey-trim', 'jersey', 'shorts', 'socks'].map((name) => `legend-${name}`);

for (const legend of ROSTER) {
  test(`body: ${legend.id} is complete, dressed, and the kit fits and moves`, async () => {
    const { scene, dressing } = await dressInNode(legend);
    const { id } = legend;
    const names = dressing.parts.map((p) => p.name);
    for (const expected of EVERYBODY) assert.ok(names.includes(expected), `${id}: has ${expected}`);
    for (const accessory of legend.accessories) {
      if (/^(arm-sleeve|wristband|knee-sleeve)/.test(accessory)) assert.ok(names.includes(`legend-${accessory}`), `${id}: has ${accessory}`);
    }
    assert.ok(dressing.top - dressing.bottom > 1.7 && dressing.top - dressing.bottom < 2.1, `${id}: height ${dressing.top - dressing.bottom}`);

    // ---- every part: valid numbers, on the body ----
    const shapes = new Map(dressing.parts.map((part) => [part.name, shapeOf(dressing, part)]));
    for (const part of dressing.parts) {
      checkGeometry(`${id}/${part.name}`, part.geometry);
      const box = new Box3().setFromPoints(shapes.get(part.name));
      assert.ok(box.min.y > -0.05 && box.max.y < 2.1, `${id}/${part.name}: y range ${box.min.y}..${box.max.y}`);
      // The skeleton rests in a T-pose, so the finger tips are far out.
      assert.ok(Math.abs(box.min.x) < 1.15 && Math.abs(box.max.x) < 1.15, `${id}/${part.name}: x range ${box.min.x}..${box.max.x}`);
    }

    // ---- the shorts fit (regression: they were far too wide at the waist) ----
    const [shorts, jersey] = ['legend-shorts', 'legend-jersey'].map((name) => dressing.cloth.find((g) => g.mesh.name === name));
    assert.ok(shorts && jersey, `${id}: shorts and jersey are cloth`);
    const top = Math.max(...shapes.get('legend-shorts').map((p) => p.y));
    const waist = slice(shapes.get('legend-shorts'), top - 0.012, 0.012);
    const shirt = slice(shapes.get('legend-jersey'), top - 0.012, 0.03);
    const hips = slice(shapes.get('legend-shorts'), top - 0.12, 0.015);
    assert.ok(waist.half - shirt.half < 0.015, `${id}: snug waist (${waist.half.toFixed(3)} vs jersey ${shirt.half.toFixed(3)})`);
    assert.ok(waist.depth - shirt.depth < 0.04, `${id}: snug front and back (${waist.depth.toFixed(3)} vs jersey ${shirt.depth.toFixed(3)})`);
    assert.ok(hips.half > waist.half + 0.005, `${id}: the hips are wider than the waist`);
    assert.ok(hips.half < waist.half + 0.06, `${id}: but not a balloon (${hips.half.toFixed(3)} vs ${waist.half.toFixed(3)})`);

    // The print is only drawn on the outside, so the fabric must not be inside out.
    for (const name of ['jersey-top', 'jersey', 'shorts']) {
      const part = dressing.parts.find((p) => p.name === `legend-${name}`);
      const share = facingOut(shapes.get(part.name), part.geometry.index.array, top - 0.13);
      assert.ok(share > 0.95, `${id}: ${name} faces outwards (${Math.round(share * 100)}%)`);
    }

    // ---- run on the spot while the actor accelerates, turns and stops ----
    const left = scene.getObjectByName('LeftUpLeg');
    const right = scene.getObjectByName('RightUpLeg');
    const pose = [left.quaternion.clone(), right.quaternion.clone()];
    const swing = new Quaternion();
    const axis = new Vector3(1, 0, 0);
    for (let f = 0; f < 90; f += 1) {
      const angle = Math.sin(f * 0.35) * 0.75;
      left.quaternion.copy(pose[0]).multiply(swing.setFromAxisAngle(axis, angle));
      right.quaternion.copy(pose[1]).multiply(swing.setFromAxisAngle(axis, -angle));
      scene.position.z += Math.min(f, 40) * 0.0035;
      scene.rotation.y = f > 60 ? (f - 60) * 0.05 : 0;
      dressing.update(1 / 60);
    }
    for (const garment of [shorts, jersey]) {
      const label = `${id}/${garment.mesh.name}`;
      assert.ok(garment.sim.positions.every(Number.isFinite), `${label}: finite cloth`);
      checkGeometry(`${label} (moving)`, garment.mesh.geometry);
      assert.ok(garment.largestOffset() > 0.004, `${label}: it really moves (${garment.largestOffset().toFixed(4)} m)`);
      assert.ok(garment.largestOffset() < 0.16, `${label}: and stays on the body (${garment.largestOffset().toFixed(4)} m)`);
    }
    dressing.dispose();
  });
}
