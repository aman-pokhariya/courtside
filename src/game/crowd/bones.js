// The skeleton of the people in the crowd, and how its bones move the body.
// Used while the game loads (bake.js) and by the scripts that make the file
// (scripts/humans/crowd). No three.js here: it also runs in a worker.
export const BONES = [
  'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot',
];
export const PARENTS = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 0, 17, 18];

// joints: where every joint is on the unposed body (x, y, z per bone).
// turns: how far every bone has turned since then (x, y, z, w per bone).
// hips: where the hips are now. Writes 12 numbers per bone into `out`: the
// turn as a 3 x 3 matrix, then a shift. New point = matrix * old point + shift.
const places = new Float64Array(BONES.length * 3);
export function boneMatrices(joints, turns, hips, out) {
  for (let b = 0; b < BONES.length; b += 1) {
    const [x, y, z, w] = [turns[b * 4], turns[b * 4 + 1], turns[b * 4 + 2], turns[b * 4 + 3]];
    const o = b * 12;
    out[o] = 1 - 2 * (y * y + z * z); out[o + 1] = 2 * (x * y - z * w); out[o + 2] = 2 * (x * z + y * w);
    out[o + 3] = 2 * (x * y + z * w); out[o + 4] = 1 - 2 * (x * x + z * z); out[o + 5] = 2 * (y * z - x * w);
    out[o + 6] = 2 * (x * z - y * w); out[o + 7] = 2 * (y * z + x * w); out[o + 8] = 1 - 2 * (x * x + y * y);
    const parent = PARENTS[b];
    for (let k = 0; k < 3; k += 1) {
      if (parent < 0) places[k] = hips[k];
      else {
        const p = parent * 12 + k * 3;
        places[b * 3 + k] = places[parent * 3 + k]
          + out[p] * (joints[b * 3] - joints[parent * 3])
          + out[p + 1] * (joints[b * 3 + 1] - joints[parent * 3 + 1])
          + out[p + 2] * (joints[b * 3 + 2] - joints[parent * 3 + 2]);
      }
      const r = o + k * 3;
      out[o + 9 + k] = places[b * 3 + k] - (out[r] * joints[b * 3] + out[r + 1] * joints[b * 3 + 1] + out[r + 2] * joints[b * 3 + 2]);
    }
  }
  return out;
}

// Where a joint is in the pose of `matrices`.
export function jointPlace(joints, matrices, bone) {
  const o = bone * 12;
  return [0, 1, 2].map((k) => matrices[o + k * 3] * joints[bone * 3] + matrices[o + k * 3 + 1] * joints[bone * 3 + 1] + matrices[o + k * 3 + 2] * joints[bone * 3 + 2] + matrices[o + 9 + k]);
}
