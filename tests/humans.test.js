// Checks the human bodies made by scripts/humans: the packed files are
// consistent, every body lands on the game's skeleton, everybody has their
// own face, and the eyelids really close.
import assert from 'node:assert/strict';
import { readdir, stat } from 'node:fs/promises';
import test from 'node:test';
import { ShaderLib, Texture, Triangle, Vector3 } from 'three';
import { dressInNode, loadHumanFiles } from '../src/game/characters/dev/loadForNode.mjs';
import { createSkinMaterial } from '../src/game/characters/human/skinMaterial.js';
import { ROSTER } from '../src/game/characters/roster.js';

const FOLDER = new URL('../public/models/humans/', import.meta.url);
const PARTS = ['head', 'body', 'lashes', 'yoke', 'cloth', 'trim'];
const each = (check) => Promise.all(ROSTER.map(async ({ id }) => check(id, await loadHumanFiles(id))));

test('humans: the shared file is consistent', async () => {
  const { base } = await loadHumanFiles('curry');
  const { arrays, meta } = base;
  assert.equal(arrays.surface.length, meta.points * 4, 'four surface numbers per point');
  for (const mood of meta.moods) assert.equal(arrays[`mood.${mood}`].length, meta.points * 3, `${mood} moves every point`);
  for (const name of PARTS) {
    const count = arrays[`${name}.uv`].length / 2;
    const index = arrays[`${name}.index`];
    assert.equal(index.length % 3, 0, `${name}: whole triangles`);
    assert.ok(Math.max(...index) < count, `${name}: the triangles use existing vertices`);
    assert.equal(arrays[`${name}.bones`].length, count * 4, `${name}: four bones per vertex`);
    assert.ok(arrays[`${name}.bones`].every((b) => b < meta.bones.length), `${name}: known bones`);
    const weights = arrays[`${name}.weights`];
    for (let i = 0; i < weights.length; i += 4) assert.equal(weights[i] + weights[i + 1] + weights[i + 2] + weights[i + 3], 65535, `${name}: weights of vertex ${i / 4} add up to 1`);
    const limit = { head: meta.points, body: meta.points, lashes: meta.points, yoke: arrays['fabric.free'].length, cloth: arrays['fabric.free'].length }[name];
    if (limit) assert.ok(arrays[`${name}.point`].every((p) => p < limit), `${name}: known points`);
  }
});

// Behind glass a 0 from the body file can arrive as -0.1. The skin shader worked
// out a power of that, and the picture got big black boxes (High and Ultra).
test('humans: the skin shader keeps the numbers of the body file between 0 and 1', () => {
  const { vertexShader, fragmentShader } = ShaderLib.physical;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  createSkinMaterial({ pores: new Texture() }).onBeforeCompile(shader);
  const uses = shader.fragmentShader.split('\n').filter((line) => line.includes('vSurface'));
  assert.deepEqual(uses.map((line) => line.trim()), ['varying vec4 vSurface;', 'skinSurface = saturate( vSurface );']);
  assert.ok(shader.fragmentShader.includes('float openAir = skinSurface.x;'));
});

test('humans: every legend has all files, and together they stay small', async () => {
  const files = await readdir(FOLDER);
  let total = 0;
  for (const file of files) {
    const { size } = await stat(new URL(file, FOLDER));
    total += size;
    assert.ok(size < 1.2e6, `${file} is ${Math.round(size / 1024)} KB`);
  }
  assert.ok(total < 6e6, `all bodies together: ${(total / 1e6).toFixed(1)} MB`);
  await each((id, { base, shape }) => {
    for (const picture of ['head', 'body', 'hair']) assert.ok(files.includes(`${id}-${picture}.webp`), `${id}-${picture}.webp exists`);
    assert.ok(files.includes(`eye-${shape.meta.look.eyes}.webp`), `${id}: eye picture`);
    assert.equal(shape.arrays.points.length, base.meta.points * 3, `${id}: a place for every point`);
    assert.equal(shape.arrays.fabric.length, base.arrays['fabric.free'].length * 3, `${id}: a place for every jersey point`);
    assert.equal(shape.arrays.trim.length / 3, base.arrays['trim.uv'].length / 2, `${id}: a place for every point of the ribbed edges`);
    for (const kind of ['hair', 'beard']) assert.ok(shape.arrays[`${kind}.index`].every((v) => v < base.arrays['head.point'].length), `${id}: ${kind} grows on the head`);
    if (shape.meta.look.hair.style === 'bald') assert.equal(shape.arrays['hair.index'].length, 0, `${id} is bald`);
    else assert.ok(shape.arrays['hair.index'].length > 1000 || shape.arrays['long.position'], `${id} has hair`);
  });
});

test('humans: every body lands on the joints of the game skeleton', async () => {
  // Regression: a wrong bone here folds the elbows or knees in the wrong place.
  const LIMBS = ['Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'HandIndex2', 'HandPinky3'];
  for (const player of ROSTER) {
    const { scene, assets, dressing } = await dressInNode(player);
    const { skeleton } = dressing.human.fit;
    const joints = assets.shape.meta.joints;
    for (const side of ['Left', 'Right']) for (const part of LIMBS) {
      const i = skeleton.bones.findIndex((bone) => bone.name === side + part);
      const mine = new Vector3(...joints[side + part][0]).applyMatrix4(skeleton.boneInverses[i]).applyMatrix4(skeleton.bones[i].matrixWorld);
      const game = skeleton.bones[i].getWorldPosition(new Vector3());
      assert.ok(mine.distanceTo(game) < 0.002, `${player.id}: ${side}${part} is ${(mine.distanceTo(game) * 1000).toFixed(1)} mm off`);
    }
    const head = scene.getObjectByName('Head').getWorldPosition(new Vector3());
    assert.ok(dressing.top - head.y > 0.12 && dressing.top - head.y < 0.3, `${player.id}: crown ${(dressing.top - head.y).toFixed(3)} m above the head joint`);
    dressing.dispose();
  }
});

test('humans: everybody has their own face', async () => {
  // Compared after moving both faces onto each other (same eyes), in mm.
  const faces = new Map();
  await each((id, { base, shape }) => {
    const k = (base.meta.range / 32767) * 1000;
    const { left, right } = shape.meta.eyes;
    const eyes = left.centre.map((v, i) => ((v + right.centre[i]) / 2) * 1000);
    const face = [];
    for (const p of new Set(base.arrays['head.point'])) {
      const at = [0, 1, 2].map((i) => shape.arrays.points[p * 3 + i] * k - eyes[i]);
      face.push(at);
    }
    faces.set(id, face);
  });
  const ids = [...faces.keys()];
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
    const [one, two] = [faces.get(a), faces.get(b)];
    const front = one.map((p, n) => [p, two[n]]).filter(([p]) => p[2] > -20 && p[1] < 40 && p[1] > -130); // brows to chin
    const mean = front.reduce((sum, [p, q]) => sum + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), 0) / front.length;
    assert.ok(mean > 2, `${a} and ${b} look alike (${mean.toFixed(2)} mm apart on average)`);
  }));
});

test('humans: the ribbed neckline lies on top of the skin', async () => {
  // Regression: on broad shoulders the skin poked through it.
  await each((id, { base, shape }) => {
    const k = base.meta.range / 32767;
    const at = (list, i) => new Vector3(list[i * 3], list[i * 3 + 1], list[i * 3 + 2]).multiplyScalar(k);
    const u = base.arrays['trim.uv'];
    let end = 7; // rows of 7 points; the pattern starts again where the next band begins
    while (u[end * 2] >= u[(end - 7) * 2]) end += 7;
    const band = Array.from({ length: end }, (_, i) => at(shape.arrays.trim, i)).filter((_, i) => i % 7 > 0 && i % 7 < 6);
    const low = Math.min(...band.map((p) => p.y)) - 0.03;
    const skin = ['head', 'body'].flatMap((part) => {
      const { [`${part}.index`]: index, [`${part}.point`]: point } = base.arrays;
      const triangles = [];
      for (let t = 0; t < index.length; t += 3) {
        const triangle = new Triangle(...[0, 1, 2].map((n) => at(shape.arrays.points, point[index[t + n]])));
        if (triangle.a.y > low && Math.abs(triangle.a.x) < 0.2) triangles.push([triangle, triangle.getMidpoint(new Vector3()), triangle.getNormal(new Vector3())]);
      }
      return triangles;
    });
    const spot = new Vector3();
    const sunk = band.filter((p) => {
      let nearest = 0.03;
      let above = 1;
      for (const [triangle, middle, normal] of skin) {
        if (middle.distanceToSquared(p) > 0.0016) continue;
        const distance = triangle.closestPointToPoint(p, spot).distanceTo(p);
        if (distance < nearest) {
          nearest = distance;
          above = p.clone().sub(spot).dot(normal);
        }
      }
      return above < 0;
    });
    assert.ok(end > 300 && sunk.length <= 2, `${id}: ${sunk.length} of ${band.length} points of the neckline are under the skin`);
  });
});

test('humans: a blink closes both eyes', async () => {
  await each((id, { base, shape }) => {
    const k = (base.meta.range / 32767) * 1000;
    const mood = (base.meta.moodRange / 32767) * 1000;
    const { 'lashes.point': point, 'lashes.uv': uv, 'mood.blink': blink } = base.arrays;
    for (const side of [1, -1]) {
      const rows = { upper: [[], []], lower: [[], []] };
      point.forEach((p, i) => {
        const [u, v] = [uv[i * 2] / 65535, uv[i * 2 + 1] / 65535];
        const x = shape.arrays.points[p * 3] * k;
        const along = (u * 2) % 1;
        if (v > 0.15 || x * side < 0 || along < 0.3 || along > 0.7) return; // the lash roots in the middle of the lid
        const y = shape.arrays.points[p * 3 + 1] * k;
        const row = rows[u < 0.5 ? 'upper' : 'lower'];
        row[0].push(y);
        row[1].push(y + blink[p * 3 + 1] * mood);
      });
      const mean = (list) => list.reduce((s, y) => s + y, 0) / list.length;
      const [open, shut] = [0, 1].map((n) => mean(rows.upper[n]) - mean(rows.lower[n]));
      assert.ok(open > 5, `${id}: eyes open (${open.toFixed(1)} mm)`);
      assert.ok(shut < open * 0.35, `${id}: eyes shut (${shut.toFixed(1)} of ${open.toFixed(1)} mm)`);
    }
  });
});
