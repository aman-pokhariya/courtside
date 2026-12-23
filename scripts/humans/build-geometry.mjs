// Builds the game's human bodies from the MakeHuman base mesh:
//   node scripts/humans/build-geometry.mjs <makehuman data folder>
// Writes public/models/humans/base.bin (shared: faces, UVs, skin weights) and
// one small <legend>.bin per player (their shape + joint positions).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { smoothstep } from '../../src/game/characters/lookMath.js';
import { facialHair, scalp } from './faceZones.mjs';
import { HEAD_UV, headFaces, neutralHead, vertexNormals } from './headMap.mjs';
import { cornrows, headband, longHair, skull } from './headwear.mjs';
import { PANEL, drape, jerseyCut, liftOffSkin, ribbedEdge, tailorJersey } from './jersey.mjs';
import { LEGENDS, LOOKS } from './legends.mjs';
import { loadAvatar, loadBase, loadRig, loadTarget, loadWeights, morph } from './makehuman.mjs';
import { ambientOcclusion } from './occlusion.mjs';
import { writePack } from './pack.mjs';
import { createPoints } from './refine.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const data = process.argv[2];
if (!data) throw new Error('usage: node scripts/humans/build-geometry.mjs <makehuman data folder>');
const outDir = path.join(root, 'public/models/humans');
fs.mkdirSync(outDir, { recursive: true });

const base = loadBase(data);
const rig = loadRig(data, base);
const weights = loadWeights(data);
const avatar = loadAvatar(path.join(root, 'public/models/player.glb'));
const boneId = new Map(avatar.names.map((name, i) => [name, i]));
const plain = Object.fromEntries(Object.entries(LEGENDS).map(([id, recipe]) => [id, morph(base, data, recipe)]));
const joints = rig.joints(plain.kobe);

// ---- rounder skulls, necks and limbs ----------------------------------------
const neutral = neutralHead(base, rig, data);
const inHead = new Set(headFaces(base));
const refined = createPoints(base);
base.groups.body = refined.refine(base.groups.body, (face) => {
  const at = face.map(([v]) => [0, 1, 2].map((k) => neutral.mm[v * 3 + k]));
  const [x, y, z] = [0, 1, 2].map((k) => at.reduce((sum, p) => sum + p[k], 0) / 4);
  const edge = Math.max(...at.map((p, i) => Math.hypot(...p.map((v, k) => v - at[(i + 1) % 4][k]))));
  if (inHead.has(face)) return edge > 5.5 && (y > 34 || (z < 40 && Math.abs(x) < 78) || y < -92);
  return edge > 16 && y > -620;
});
const jersey = tailorJersey({ base, points: refined, neutral: neutral.mm });
neutral.mm = refined.extend(neutral.mm);
const shapes = Object.fromEntries(Object.entries(plain).map(([id, shape]) => [id, refined.extend(shape)]));
const reference = shapes.kobe; // decides which faces are hidden under the kit
for (let v = refined.start; v < refined.count(); v += 1) {
  const sum = new Map(); // skin weights of a new point: the average of its parents
  for (const [p, share] of refined.parentsOf(v)) for (const [bone, w] of weights.get(p) ?? []) sum.set(bone, (sum.get(bone) ?? 0) + w * share);
  weights.set(v, [...sum]);
}
console.log('points added:', refined.count() - refined.start);
const uvOf = (t) => [base.uvs[t * 2], base.uvs[t * 2 + 1]];
const P = (i) => [reference[i * 3], reference[i * 3 + 1], reference[i * 3 + 2]];

// ---- which faces of the body can ever be seen ------------------------------
const isArm = (v) => (weights.get(v) ?? []).reduce((sum, [b, w]) => sum + (/(Arm|Hand)/.test(b) ? w : 0), 0);
const mouthFace = (face) => {
  const [u, v] = uvOf(face[0][1]);
  return u > 0.755 && v > 0.86 && neutral.mm[face[0][0] * 3 + 1] > -200; // (one hand's fingers are drawn there too)
};
function visible(face) {
  const [u, v] = uvOf(face[0][1]);
  if (u < 0.155 && v > 0.36 && v < 0.46) return false; // back of the eye sockets
  const points = face.map((c) => P(c[0]));
  const y = points.reduce((s, p) => s + p[1], 0) / face.length;
  const arm = face.reduce((s, c) => s + isArm(c[0]), 0) / face.length;
  if (y < joints.LeftFoot.head[1] - 0.03) return false; // feet: inside the shoes
  if (y < joints.LeftUpLeg.head[1] - 0.05 && arm < 0.1) return true; // legs, from under the shorts
  if (arm > 0.35) return true;
  // the rest: everything the jersey doesn't cover, plus 2.4 cm under its edges
  return face.some(([v]) => {
    const at = [0, 1, 2].map((k) => neutral.mm[v * 3 + k]);
    return at[1] > -150 || (jerseyCut(...at) < 24 && at[1] > -560);
  });
}

function part(faces, toUv = uvOf) {
  const corners = new Map(); // "v/t" -> geometry vertex
  const source = []; // geometry vertex -> base vertex
  const uv = [];
  const index = [];
  const corner = ([v, t]) => {
    const key = v * 65536 + t;
    if (!corners.has(key)) {
      corners.set(key, source.length);
      source.push(v);
      uv.push(...toUv(t));
    }
    return corners.get(key);
  };
  const d2 = (a, b) => (P(a)[0] - P(b)[0]) ** 2 + (P(a)[1] - P(b)[1]) ** 2 + (P(a)[2] - P(b)[2]) ** 2;
  for (const face of faces) {
    const c = face.map(corner);
    if (c.length === 3) index.push(...c);
    else if (d2(face[0][0], face[2][0]) <= d2(face[1][0], face[3][0])) index.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    else index.push(c[0], c[1], c[3], c[1], c[2], c[3]);
  }
  return { source, uv, index };
}

function skinning(source, weights) {
  const bones = new Uint8Array(source.length * 4);
  const amounts = new Uint16Array(source.length * 4);
  source.forEach((v, i) => {
    const list = (weights.get(v) ?? [['Head', 1]]).filter(([b]) => boneId.has(b)).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = list.reduce((s, [, w]) => s + w, 0) || 1;
    let left = 65535;
    list.forEach(([b, w], k) => {
      const q = k === list.length - 1 ? left : Math.min(left, Math.round((w / total) * 65535));
      bones[i * 4 + k] = boneId.get(b);
      amounts[i * 4 + k] = q;
      left -= q;
    });
  });
  return { bones, amounts };
}

// The head has its own texture (a window of the full UV map).
const isHeadFace = new Set(headFaces(base));
const headUv = (t) => {
  const [u, v] = uvOf(t);
  if (u > 0.755 && v > 0.86) return [0.015, 0.0075]; // the mouth: a dark corner of the texture
  return [(u - HEAD_UV[0]) / (HEAD_UV[2] - HEAD_UV[0]), (v - HEAD_UV[1]) / (HEAD_UV[3] - HEAD_UV[1])];
};
// Eyelashes: u runs along the lid, v from the root (0) to the tip (1).
const eyeCentre = { l: rig.cube(base.positions, 'joint-l-eye'), r: rig.cube(base.positions, 'joint-r-eye') };
function lashes() {
  const strips = ['l', 'r'].flatMap((s) => [1, 2].map((n) => ({ side: s, upper: n === 2, faces: base.groups[`helper-${s}-eyelashes-${n}`] })));
  const place = new Map();
  for (const { side, upper, faces } of strips) {
    const us = faces.flat().map(([, t]) => uvOf(t)[0]);
    const [lo, hi] = [Math.min(...us), Math.max(...us)];
    for (const [v, t] of faces.flat()) {
      const along = side === 'l' ? (uvOf(t)[0] - lo) / (hi - lo) : (hi - uvOf(t)[0]) / (hi - lo);
      const far = Math.hypot(...[0, 1, 2].map((k) => base.positions[v * 3 + k] - eyeCentre[side][k])) * 1000;
      const length = upper ? 4.8 + 3.6 * along ** 2 : 4.8 + 0.8 * along;
      place.set(t, [(along + (upper ? 0 : 1)) / 2, Math.min(1, Math.max(0, (far - 14.9) / length))]);
    }
  }
  return part(strips.flatMap((s) => s.faces), (t) => place.get(t));
}
const parts = {
  head: part(base.groups.body.filter((face) => isHeadFace.has(face) || mouthFace(face)), headUv),
  body: part(base.groups.body.filter((face) => !isHeadFace.has(face) && !mouthFace(face) && visible(face))),
  lashes: lashes(),
};

// One shared list of body points; every part's vertices refer to it.
const used = [...new Set(Object.values(parts).flatMap((p) => p.source))].sort((a, b) => a - b);
const pointId = new Map(used.map((v, i) => [v, i]));
const arrays = {};
for (const [name, p] of Object.entries(parts)) {
  const { bones, amounts } = skinning(p.source, weights);
  arrays[`${name}.point`] = Uint16Array.from(p.source, (v) => pointId.get(v));
  arrays[`${name}.uv`] = Uint16Array.from(p.uv, (x) => Math.round(Math.min(1, Math.max(0, x)) * 65535));
  arrays[`${name}.index`] = Uint16Array.from(p.index);
  arrays[`${name}.bones`] = bones;
  arrays[`${name}.weights`] = amounts;
  console.log(name, p.source.length, 'vertices', p.index.length / 3, 'triangles');
}

// ---- the jersey: its own points, faces, prints and weights ------------------
// The fabric moves with the skin right under it: weights of the closest body
// points. Below the armholes it doesn't follow the arms, nor the thighs.
const near = [...new Set(base.groups.body.flat().map(([v]) => v))].filter((v) => {
  const y = neutral.mm[v * 3 + 1];
  return y < -120 && y > -780 && weights.get(v)?.length && isArm(v) < (y > -330 ? 0.8 : 0.45);
});
const fabricWeights = new Map(jersey.ids.map((v) => {
  const [x, y, z] = [0, 1, 2].map((k) => neutral.mm[v * 3 + k]);
  const close = [];
  for (const b of near) {
    const d = Math.hypot(neutral.mm[b * 3] - x, neutral.mm[b * 3 + 1] - y, neutral.mm[b * 3 + 2] - z);
    if (d < 40) close.push([d, b]);
  }
  close.sort((a, b) => a[0] - b[0]);
  const sum = new Map();
  for (const [d, b] of close.slice(0, 5)) for (const [bone, w] of weights.get(b)) sum.set(bone, (sum.get(bone) ?? 0) + w / (d + 1.5) ** 2);
  const list = (sum.size ? [...sum] : weights.get(v)).map(([bone, w]) => {
    if (/UpLeg/.test(bone)) return ['Hips', w];
    if (/Arm|Hand/.test(bone)) return [bone, w * smoothstep(-440, -350, y)];
    return [bone, w];
  });
  return [v, list];
}));
const fabricId = new Map(jersey.ids.map((v, i) => [v, i]));
const addFabric = (name, { uv, index }, list) => {
  const { bones, amounts } = list;
  arrays[`${name}.uv`] = name === 'trim' ? Float32Array.from(uv) : Uint16Array.from(uv, (x) => Math.round(Math.min(1, Math.max(0, x)) * 65535));
  arrays[`${name}.index`] = Uint16Array.from(index);
  arrays[`${name}.bones`] = bones;
  arrays[`${name}.weights`] = amounts;
};
for (const [name, p] of Object.entries(jersey.parts)) {
  arrays[`${name}.point`] = Uint16Array.from(p.source, (v) => fabricId.get(v));
  addFabric(name, p, skinning(p.source, fabricWeights));
  console.log(name, p.source.length, 'vertices', p.index.length / 3, 'triangles');
}
arrays['fabric.free'] = Uint8Array.from(jersey.ids, (v) => Math.round(jersey.free(v) * 255));
const neutralShape = Float64Array.from(neutral.mm, (v) => v / 1000);
const edges = [['neck', 0.019], ['left', 0.016], ['right', 0.016]].map(([name, width]) => ribbedEdge(jersey, name, { width, neutralShape }));
{
  const trim = { uv: [], index: [], spots: [] };
  for (const edge of edges) {
    const start = trim.uv.length / 2;
    trim.uv.push(...edge.uv);
    edge.index.forEach((v) => trim.index.push(v + start));
    trim.spots.push(...edge.spots);
  }
  // it bends with the jersey triangle it lies on
  const mixed = new Map(trim.spots.map(({ ids, shares }, i) => {
    const sum = new Map();
    ids.forEach((v, k) => { for (const [bone, w] of fabricWeights.get(v)) sum.set(bone, (sum.get(bone) ?? 0) + w * Math.max(0, shares[k])); });
    return [i, [...sum]];
  }));
  addFabric('trim', trim, skinning(trim.spots.map((_, i) => i), mixed));
  console.log('trim', trim.spots.length, 'vertices', trim.index.length / 3, 'triangles');
}

// the skin around the jersey's edges, as triangles
const nearJersey = base.groups.body.filter((face) => face.some(([v]) => {
  const [x, y] = [neutral.mm[v * 3], neutral.mm[v * 3 + 1]];
  return y < -70 && y > -480 && Math.abs(x) < 290;
})).flatMap((face) => {
  const ids = face.map(([v]) => v);
  return ids.slice(2).map((v, i) => [ids[0], ids[i + 1], v]);
});

// ---- how the skin behaves at every point (0..255) -------------------------
// open air (ambient occlusion), oiliness, pore size, how much light shines in
const outline = base.groups.body.concat(base.groups['helper-l-eye'], base.groups['helper-r-eye']);
const triangles = Int32Array.from(outline.flatMap((f) => f.slice(2).flatMap((c, i) => [f[0][0], f[i + 1][0], c[0]])));
const metres = Float64Array.from(neutral.mm, (v) => v / 1000);
const open = ambientOcclusion(metres, vertexNormals(metres, base.groups.body), triangles, used);
const partOf = (target, scale) => { // a shape target doubles as a map of the part it moves
  const map = new Map();
  for (const side of ['l', 'r']) {
    const { index, delta } = loadTarget(data, target.replace('/l-', `/${side}-`));
    index.forEach((v, i) => map.set(v, Math.max(map.get(v) ?? 0, Math.min(1, Math.hypot(delta[i * 3], delta[i * 3 + 1], delta[i * 3 + 2]) * 1000 * scale))));
  }
  return refined.blend((v) => map.get(v) ?? 0);
};
const earPart = partOf('ears/l-ear-trans-up', 0.05);
const lowerLip = partOf('mouth/mouth-lowerlip-volume-incr', 0.9);
const upperLip = partOf('mouth/mouth-upperlip-volume-incr', 0.9);
const headPoints = new Set([...isHeadFace].flat().map(([v]) => v));
const mouthPoints = new Set(base.groups.body.filter(mouthFace).flat().map(([v]) => v));
const surface = new Uint8Array(used.length * 4);
const bump = (d, size) => Math.exp(-0.5 * (d / size) ** 2);
used.forEach((v, i) => {
  const [x, y, z] = [neutral.mm[v * 3], neutral.mm[v * 3 + 1], neutral.mm[v * 3 + 2]];
  const ax = Math.abs(x);
  let rough = 0.62;
  let pores = 0.35;
  let glow = 0.35;
  if (headPoints.has(v)) {
    const front = smoothstep(95, 130, z);
    const nose = bump(ax, 10) * smoothstep(-54, -46, y) * smoothstep(12, 0, y) * front;
    const forehead = bump(ax, 34) * bump(y - 48, 20) * front;
    const cheek = bump(Math.hypot(ax - 42, y + 30), 15) * front;
    const scalpTop = smoothstep(62, 82, y);
    const lip = Math.max(smoothstep(0.2, 0.6, lowerLip(v)), smoothstep(0.2, 0.6, upperLip(v))) * smoothstep(118, 135, z);
    const ear = smoothstep(0.9, 0.98, earPart(v));
    rough = 0.6 - 0.14 * nose - 0.07 * forehead - 0.06 * cheek - 0.08 * scalpTop - 0.05 * bump(Math.hypot(ax, y + 106), 12) * front;
    rough += (0.5 - rough) * lip;
    pores = 0.4 + 0.6 * Math.max(nose, cheek * 0.8, forehead * 0.55) - 0.3 * scalpTop - 0.25 * ear;
    pores *= 1 - lip;
    glow = 0.5 + 0.5 * Math.max(ear, nose * 0.6, lip * 0.5);
  }
  if (mouthPoints.has(v) && !headPoints.has(v)) open[i] = 0;
  surface.set([open[i], rough, Math.max(0, pores), glow].map((n) => Math.round(Math.min(1, n) * 255)), i * 4);
});

// ---- the blink and two small expressions (shared, 16-bit offsets) -----------
const expression = (names) => {
  const move = [new Map(), new Map(), new Map()];
  for (const name of names) for (const race of ['african', 'caucasian']) {
    const { index, delta } = loadTarget(data, `expression/units/${race}/${name}`);
    index.forEach((v, i) => move.forEach((map, k) => map.set(v, (map.get(v) ?? 0) + delta[i * 3 + k] / 2)));
  }
  const get = move.map((map) => refined.blend((v) => map.get(v) ?? 0));
  return Int16Array.from({ length: used.length * 3 }, (_, i) => Math.round((get[i % 3](used[Math.floor(i / 3)]) / 0.06) * 32767));
};
const moods = {
  blink: expression(['eye-left-closure', 'eye-right-closure']),
  smile: expression(['mouth-corner-puller']),
  effort: expression(['eyebrows-left-down', 'eyebrows-right-down']),
};
for (const [name, offsets] of Object.entries(moods)) arrays[`mood.${name}`] = offsets;
arrays.surface = surface;

const RANGE = 1.2; // metres covered by the 16-bit positions
const size = writePack(path.join(outDir, 'base.bin'), { version: 1, range: RANGE, moodRange: 0.06, moods: Object.keys(moods), points: used.length, bones: avatar.names, jersey: { ...PANEL, seams: jersey.seams } }, arrays);
console.log('base.bin', (size / 1024).toFixed(0), 'KB,', used.length, 'points');

// Triangles of the head part that grow hair or beard, per legend.
function hairFaces(look) {
  const { source, index } = parts.head;
  const at = (ids, w) => [0, 1, 2].map((k) => ids.reduce((sum, v, i) => sum + neutral.mm[source[v] * 3 + k] * w[i], 0));
  const samples = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0.34, 0.33, 0.33]];
  const pick = (test) => {
    const kept = [];
    for (let t = 0; t < index.length; t += 3) {
      const ids = [index[t], index[t + 1], index[t + 2]];
      if (ids.every((v) => earPart(source[v]) > 0.97)) continue;
      if (samples.some((w) => test(...at(ids, w)))) kept.push(...ids);
    }
    return Uint16Array.from(kept);
  };
  const brow = (x, y, z) => z > 100 && y > 3 && y < 27 && Math.abs(x) > 7 && Math.abs(x) < 62;
  return {
    'hair.index': look.hair.style === 'bald' ? new Uint16Array(0) : pick((x, y, z) => scalp(x, y, z, look.hair.line, 5) > 0.01),
    'beard.index': pick((x, y, z) => brow(x, y, z) || facialHair(x, y, z, look.facialHair.style) > 0.02),
  };
}

// Headband, braids, long hair: built on this legend's own skull.
function wear(shape, look, eyeY) {
  const mm = shape.map((v, i) => (v - (i % 3 === 1 ? eyeY : 0)) * 1000);
  const head = skull(mm, [...isHeadFace], (v) => earPart(v) > 0.97);
  const pieces = {};
  if (look.headband) pieces.band = headband(head, look.headband);
  if (look.hair.style === 'cornrows') pieces.braids = cornrows(head, look.hair, look.headband);
  if (look.hair.style === 'long') pieces.long = longHair(head, look.hair);
  const arrays = {};
  const metres = (list) => Int16Array.from(list, (v, i) => Math.round(((v / 1000 + (i % 3 === 1 ? eyeY : 0)) / RANGE) * 32767));
  for (const [name, piece] of Object.entries(pieces)) {
    arrays[`${name}.position`] = metres(piece.position);
    if (piece.inner) arrays[`${name}.inner`] = metres(piece.inner);
    arrays[`${name}.uv`] = Float32Array.from(piece.uv);
    arrays[`${name}.index`] = Uint16Array.from(piece.index);
  }
  return arrays;
}

// The hips under the shorts: only used to fit the shorts, never drawn.
const pelvis = [...new Set(base.groups['helper-tights'].flat().map(([v]) => v))].filter((v) => {
  const [x, y] = [neutral.mm[v * 3], neutral.mm[v * 3 + 1]];
  return Math.abs(x) < 230 && y < -630 && y > -775;
});

for (const [id, shape] of Object.entries(shapes)) {
  const quantised = new Int16Array(used.length * 3);
  used.forEach((v, i) => {
    for (let k = 0; k < 3; k += 1) quantised[i * 3 + k] = Math.round((shape[v * 3 + k] / RANGE) * 32767);
  });
  const short = (list) => Int16Array.from(list, (v) => Math.round((v / RANGE) * 32767));
  const round = (p) => p.map((x) => Math.round(x * 1e5) / 1e5);
  const own = rig.joints(shape);
  const eye = (side) => {
    const ids = [...new Set(base.groups[`helper-${side}-eye`].flat().map((c) => c[0]))];
    const lo = [9, 9, 9];
    const hi = [-9, -9, -9];
    for (const v of ids) for (let k = 0; k < 3; k += 1) {
      lo[k] = Math.min(lo[k], shape[v * 3 + k]);
      hi[k] = Math.max(hi[k], shape[v * 3 + k]);
    }
    return { centre: round(lo.map((l, k) => (l + hi[k]) / 2)), radius: Math.round((hi[1] - lo[1]) * 5e4) / 1e5 };
  };
  let top = -9;
  for (const v of used) top = Math.max(top, shape[v * 3 + 1]);
  const meta = {
    id,
    joints: Object.fromEntries(Object.entries(own).map(([name, j]) => [name, [round(j.head), round(j.tail)]])),
    eyes: { left: eye('l'), right: eye('r') },
    top: Math.round(top * 1e5) / 1e5,
    look: LOOKS[id],
  };
  const fabric = drape({ jersey, shape });
  const fabricArray = new Float64Array(shape.length);
  fabric.forEach((p, v) => fabricArray.set(p, v * 3));
  const fabricNormals = vertexNormals(fabricArray, jersey.faces);
  const skin = { shape, normals: vertexNormals(shape, base.groups.body), triangles: nearJersey };
  const bytes = writePack(path.join(outDir, `${id}.bin`), meta, {
    points: quantised,
    fabric: short(jersey.ids.flatMap((v) => fabric.get(v))),
    pelvis: short(pelvis.flatMap((v) => [shape[v * 3], shape[v * 3 + 1], shape[v * 3 + 2]])),
    trim: short(edges.flatMap((edge) => liftOffSkin(edge.place(fabric, fabricNormals), skin))),
    ...hairFaces(LOOKS[id]), ...wear(shape, LOOKS[id], rig.cube(shape, 'joint-l-eye')[1]),
  });
  console.log(`${id}.bin`, (bytes / 1024).toFixed(0), 'KB');
}
