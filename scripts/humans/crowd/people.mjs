// Makes the sixteen people: their shapes, clothes, skeletons and the simple
// mesh they share.
import { loadBase, loadRig, loadWeights, morph } from '../makehuman.mjs';
import { BONES } from '../../../src/game/crowd/bones.js';
import { PARTS, crowdBody, dress, handPoints, handTriangles, softenWeights } from './body.mjs';
import { KINDS, bodyRecipe } from './kinds.mjs';
import { FLOOR, createPuppet } from './puppet.mjs';
import { reduce } from './reduce.mjs';

export const LEVELS = [480, 190, 74]; // points of head and clothes nearby, further away, far away
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export const STRETCHED = (() => { // arms out sideways, legs straight: the pose clothes are drawn in
  const side = { at: [2, 0, 0.0001], elbow: [0, 0, -1], palm: [0, -1, 0], fingers: [1, 0, 0], foot: [0.12, 0.31], knee: 0.05, toes: 0 };
  return { stand: 1, torso: [0, 0, 0, 0], neck: 0, head: 0, left: side, right: side };
})();
export const SEATED = (() => {
  const side = { at: [0.2, -0.6, 0.6], thigh: 1, elbow: [0.6, -0.6, -0.5], palm: [0, -1, 0], fingers: [0, 0, 1], foot: [0.13, 0.36] };
  return { stand: 0, torso: [-12, -8, 0, 6], neck: 8, head: 0, left: side, right: side };
})();
const CHEERING = (() => {
  const side = { at: [0.35, 0.86, 0.12], elbow: [1, 0, -0.2], palm: [0, 0, 1], fingers: [0.1, 1, 0], raise: 22, foot: [0.13, 0.33] };
  return { stand: 1, torso: [0, 0, -4, -8], neck: -6, head: -8, left: side, right: side };
})();

// Moves every point with its bones. weights: point -> [[bone, share]].
export function movePoints(positions, points, weights, matrices, out = new Float64Array(positions.length)) {
  for (const v of points) {
    const p = [0, 0, 0];
    for (const [bone, share] of weights.get(v)) {
      const o = bone * 12;
      for (let k = 0; k < 3; k += 1) p[k] += share * (matrices[o + k * 3] * positions[v * 3] + matrices[o + k * 3 + 1] * positions[v * 3 + 1] + matrices[o + k * 3 + 2] * positions[v * 3 + 2] + matrices[o + 9 + k]);
    }
    out.set(p, v * 3);
  }
  return out;
}

export function makePeople(data) {
  const base = loadBase(data);
  const rig = loadRig(data, base);
  const all = loadWeights(data);
  const body = crowdBody(base);
  const points = [...new Set(body.triangles.flat())].sort((a, b) => a - b);

  // At most three bones per point; fingers count as the hand.
  const id = new Map(BONES.map((name, i) => [name, i]));
  const boneOf = (name) => id.get(name) ?? id.get(name.replace(/Hand.+$/, 'Hand').replace(/ToeBase$/, 'Foot')) ?? id.get('Head');
  const weights = new Map(points.map((v) => {
    const sum = new Map();
    for (const [name, w] of all.get(v) ?? []) sum.set(boneOf(name), (sum.get(boneOf(name)) ?? 0) + w);
    if (!sum.size) throw new Error(`point ${v} hangs on no bone`);
    return [v, [...sum]];
  }));
  softenWeights(weights, body);
  for (const v of body.collar) weights.set(v, [[id.get('Head'), 1]]); // it ends inside the head
  for (const [v, list] of weights) {
    const best = list.sort((a, b) => b[1] - a[1]).slice(0, 3);
    const total = best.reduce((s, [, w]) => s + w, 0);
    weights.set(v, best.map(([b, w]) => [b, w / total]));
  }

  const people = KINDS.map((kind) => {
    const skin = morph(base, data, bodyRecipe(kind));
    let [low, high] = [9, -9];
    for (const v of points) { low = Math.min(low, skin[v * 3 + 1]); high = Math.max(high, skin[v * 3 + 1]); }
    const size = kind.tall / (high - low);
    skin.forEach((x, i) => { skin[i] = x * size; });
    const joints = rig.joints(skin);
    const hand = (side) => { // which way the fingers and the palm point
      const wrist = joints[`${side}Hand`].head;
      const fingers = sub(joints[`${side}HandMiddle1`].head, wrist);
      const palm = cross(fingers, sub(joints[`${side}HandPinky1`].head, joints[`${side}HandIndex1`].head));
      const inwards = (side === 'Left' ? -1 : 1) * palm[0] - palm[1] * 0.5;
      return { fingers, palm: inwards > 0 ? palm : palm.map((x) => -x) };
    };
    return { kind, skin, joints, puppet: createPuppet(joints, { left: hand('Left'), right: hand('Right') }) };
  });

  for (const person of people) {
    const { puppet, skin } = person;
    // Where every point is when the arms are stretched out: the map for the clothes.
    const stretched = movePoints(skin, points, weights, puppet.pose(STRETCHED).matrices);
    let top = -9;
    for (const v of points) top = Math.max(top, stretched[v * 3 + 1]);
    const height = top - FLOOR;
    person.height = height;
    person.flat = (v) => [stretched[v * 3] / height, (stretched[v * 3 + 1] - FLOOR) / height];
    person.stretched = stretched;
    person.dressed = dress(skin, body, person.flat, height);
    measure(person, points, weights);
  }

  const reference = people[0];
  const looks = [people[0], people[2], people[8], people[15]].flatMap(({ puppet, dressed }) => [STRETCHED, SEATED, CHEERING]
    .map((spec) => movePoints(dressed, points, weights, puppet.pose(spec).matrices)));
  const importance = new Float64Array(base.positions.length / 3).fill(1);
  for (const v of points) if (body.partOf.get(v) === PARTS.head) importance[v] = 5; // people look at faces
  const levels = reduce({ triangles: body.triangles, looks, importance, levels: LEVELS });

  // The hands get their own points, after the ones of the MakeHuman mesh.
  let next = base.positions.length / 3;
  const grow = (list, extra) => { const out = new Float64Array(list.length + extra.length * 3); out.set(list); extra.forEach((p, i) => out.set(p, list.length + i * 3)); return out; };
  for (const side of ['Left', 'Right']) {
    const first = next;
    for (const person of people) person.dressed = grow(person.dressed, handPoints(person.joints, side));
    next = people[0].dressed.length / 3;
    for (let v = first; v < next; v += 1) { weights.set(v, [[id.get(`${side}Hand`), 1]]); body.partOf.set(v, PARTS.hand); }
    levels.forEach((triangles, level) => triangles.push(...handTriangles(level, side === 'Right').map((t) => t.map((v) => v + first))));
  }
  return { base, rig, body, weights, people, levels, reference };
}

// How this body sits: how high the hips are above the seat, how far from the
// backrest, and how thick the thighs are (hands rest on them).
function measure({ puppet, dressed }, points, weights) {
  const { matrices } = puppet.pose(SEATED);
  const sitting = movePoints(dressed, points, weights, matrices);
  const hip = puppet.place('LeftUpLeg');
  const knee = puppet.place('LeftLeg');
  const mainBone = (v) => BONES[weights.get(v)[0][0]];
  let [low, back, thick] = [9, 9, 0];
  for (const v of points) {
    const name = mainBone(v);
    const [x, y, z] = [sitting[v * 3], sitting[v * 3 + 1], sitting[v * 3 + 2]];
    if (/Hips|UpLeg/.test(name) && z < hip.z + 0.16) { low = Math.min(low, y); back = Math.min(back, z); }
    if (name === 'LeftUpLeg') {
      const t = (z - hip.z) / (knee.z - hip.z);
      if (t > 0.45 && t < 0.8 && x > 0) thick = Math.max(thick, y - (hip.y + (knee.y - hip.y) * t));
    }
  }
  puppet.body.seat = hip.y - low;
  puppet.body.back = hip.z - back;
  puppet.body.thigh = thick;
}
