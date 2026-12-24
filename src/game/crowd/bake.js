// Unpacks the crowd: moves all sixteen people through every picture of every
// move and writes down where each point of their bodies is. The graphics card
// only has to look that up, so three thousand people cost almost nothing.
//
// Takes the file made by scripts/humans/crowd (see loading/pack.js) and
// returns the numbers of a texture. One texel (two 32-bit numbers) per point:
//   first:  x and y, 16 bits each
//   second: z in 16 bits, and the direction the skin faces in 2 x 8 bits
// The texel of a point is ((kind * frames) + frame) * points + point.
import { BONES, boneMatrices } from './bones.js';

export const RANGE = 2.4; // metres that fit into 16 bits
export const WIDTH = 2048;

// Turns are stored in 32 bits: the biggest of the four numbers is left out
// (it follows from the others) and the rest get 10 bits each.
const SMALL = Math.SQRT1_2;
export function packTurn(x, y, z, w) {
  const q = [x, y, z, w];
  let big = 0;
  for (let i = 1; i < 4; i += 1) if (Math.abs(q[i]) > Math.abs(q[big])) big = i;
  const sign = q[big] < 0 ? -1 : 1;
  let out = big;
  for (let i = 0; i < 4; i += 1) if (i !== big) out = out * 1024 + Math.round(((q[i] * sign) / SMALL * 0.5 + 0.5) * 1023);
  return out; // big * 2^30 + ...
}
export function unpackTurn(value, out, at) {
  const big = Math.floor(value / 2 ** 30);
  let rest = value - big * 2 ** 30;
  let sum = 0;
  for (let i = 3; i >= 0; i -= 1) {
    if (i === big) continue;
    const v = ((rest % 1024) / 1023 * 2 - 1) * SMALL;
    rest = Math.floor(rest / 1024);
    out[at + i] = v;
    sum += v * v;
  }
  out[at + big] = Math.sqrt(Math.max(0, 1 - sum));
}

// A direction in two bytes ("octahedral": the ball of all directions folded
// flat onto a square).
export function packDirection(x, y, z) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let a = x / l;
  let b = y / l;
  if (z < 0) {
    const old = a;
    a = (1 - Math.abs(b)) * (old < 0 ? -1 : 1);
    b = (1 - Math.abs(old)) * (b < 0 ? -1 : 1);
  }
  return Math.round((a * 0.5 + 0.5) * 255) | (Math.round((b * 0.5 + 0.5) * 255) << 8);
}
export function unpackDirection(value, out, at) {
  const a = ((value & 255) / 255) * 2 - 1;
  const b = ((value >> 8) / 255) * 2 - 1;
  const z = 1 - Math.abs(a) - Math.abs(b);
  const fold = Math.max(0, -z);
  const [x, y] = [a + (a < 0 ? fold : -fold), b + (b < 0 ? fold : -fold)];
  const l = Math.hypot(x, y, z) || 1;
  out[at] = x / l; out[at + 1] = y / l; out[at + 2] = z / l;
}

export function bake({ meta, arrays }) {
  const { kinds, frames, points, range, hipsRange } = meta;
  const { rest, shares, bones, loose } = arrays;
  const height = Math.ceil((kinds.length * frames * points) / WIDTH);
  const texels = new Uint32Array(WIDTH * height * 2);
  const turns = new Float64Array(BONES.length * 4);
  const m = new Float64Array(BONES.length * 12);
  const place = new Float64Array(points * 3);
  const faces = new Float64Array(points * 3);
  const chest = BONES.indexOf('Spine2') * 12;
  const unit = 32767 / RANGE;
  // Up to four bones per point: three from the file, and the chest for long hair.
  const bone = new Uint8Array(points * 4);
  const share = new Float64Array(points * 4);
  let texel = 0;
  for (let k = 0; k < kinds.length; k += 1) {
    const joints = arrays.joints.subarray(k * BONES.length * 3, (k + 1) * BONES.length * 3);
    for (let i = 0; i < points; i += 1) {
      for (let c = 0; c < 3; c += 1) {
        place[i * 3 + c] = (rest[(k * points + i) * 3 + c] / 32767) * range;
        bone[i * 4 + c] = bones[i * 3 + c];
        share[i * 4 + c] = (shares[i * 3 + c] / 255) * (1 - loose[k * points + i] / 255);
      }
      bone[i * 4 + 3] = chest / 12;
      share[i * 4 + 3] = loose[k * points + i] / 255;
      unpackDirection(arrays.faces[k * points + i], faces, i * 3);
    }
    for (let f = 0; f < frames; f += 1) {
      const frame = k * frames + f;
      for (let b = 0; b < BONES.length; b += 1) unpackTurn(arrays.turns[frame * BONES.length + b], turns, b * 4);
      const hips = [0, 1, 2].map((c) => (arrays.hips[frame * 3 + c] / 32767) * hipsRange);
      boneMatrices(joints, turns, hips, m);
      for (let i = 0; i < points; i += 1) {
        const px = place[i * 3]; const py = place[i * 3 + 1]; const pz = place[i * 3 + 2];
        const nx = faces[i * 3]; const ny = faces[i * 3 + 1]; const nz = faces[i * 3 + 2];
        let x = 0; let y = 0; let z = 0; let a = 0; let b = 0; let c = 0;
        for (let j = i * 4; j < i * 4 + 4; j += 1) {
          const w = share[j];
          if (w === 0) continue;
          const o = bone[j] * 12;
          const m0 = m[o]; const m1 = m[o + 1]; const m2 = m[o + 2];
          const m3 = m[o + 3]; const m4 = m[o + 4]; const m5 = m[o + 5];
          const m6 = m[o + 6]; const m7 = m[o + 7]; const m8 = m[o + 8];
          x += w * (m0 * px + m1 * py + m2 * pz + m[o + 9]);
          y += w * (m3 * px + m4 * py + m5 * pz + m[o + 10]);
          z += w * (m6 * px + m7 * py + m8 * pz + m[o + 11]);
          a += w * (m0 * nx + m1 * ny + m2 * nz);
          b += w * (m3 * nx + m4 * ny + m5 * nz);
          c += w * (m6 * nx + m7 * ny + m8 * nz);
        }
        texels[texel] = (Math.round(x * unit) & 0xffff) | (Math.round(y * unit) << 16);
        texels[texel + 1] = (Math.round(z * unit) & 0xffff) | (packDirection(a, b, c) << 16);
        texel += 2;
      }
    }
  }
  return { texels, width: WIDTH, height };
}

// The place of one point, read back from the numbers (used by the tests).
export function readPoint(texels, index) {
  const [first, second] = [texels[index * 2], texels[index * 2 + 1]];
  const metres = (v) => ((v << 16 >> 16) / 32767) * RANGE;
  return [metres(first & 0xffff), metres(first >>> 16), metres(second & 0xffff)];
}
