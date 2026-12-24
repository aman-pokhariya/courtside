// Makes the crowd: public/models/humans/crowd.bin and its two pictures.
//   node scripts/humans/crowd/build.mjs <folder with data/ and skins/>
// See README.md next to this folder for the source files.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RANGE as REACH, packDirection, packTurn } from '../../../src/game/crowd/bake.js';
import { BONES } from '../../../src/game/crowd/bones.js';
import { smoothstep } from '../../../src/game/characters/lookMath.js';
import { NEUTRAL, headFaces } from '../headMap.mjs';
import { toSrgb, writePictures } from '../images.mjs';
import { morph } from '../makehuman.mjs';
import { ambientOcclusion } from '../occlusion.mjs';
import { writePack } from '../pack.mjs';
import { PARTS } from './body.mjs';
import { HAIR_POINTS, hairFollows, hairPoints, hairTriangles, isHat } from './hair.mjs';
import { MOVES, personOf } from './moves.mjs';
import { SEATED, STRETCHED, makePeople, movePoints } from './people.mjs';
import { CLOTHES, FACE, OUTFITS, facePainter, paintClothes } from './pictures.mjs';
import { FLOOR } from './puppet.mjs';

const source = process.argv[2];
if (!source) throw new Error('usage: node scripts/humans/crowd/build.mjs <folder with data/ and skins/>');
const data = path.join(source, 'data');
const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/models/humans');

const { base, rig, body, weights, people, levels, reference } = makePeople(data);
const { partOf } = body;

// ---- hair ---------------------------------------------------------------------
const heads = headFaces(base);
const firstHair = people[0].dressed.length / 3;
people.forEach((person, nr) => {
  const eyeY = rig.cube(person.skin, 'joint-l-eye')[1];
  let top = -9;
  for (const face of heads) for (const [v] of face) top = Math.max(top, person.skin[v * 3 + 1]);
  const extra = hairPoints({ skin: person.skin, faces: heads, data, eyeY, top, style: person.kind.hair, seed: nr });
  extra.push(person.joints.Hips.head); // never drawn: people turn around this point
  const all = new Float64Array(person.dressed.length + extra.length * 3);
  all.set(person.dressed);
  extra.forEach((p, i) => all.set(p, person.dressed.length + i * 3));
  person.dressed = all;
});
const centre = firstHair + HAIR_POINTS;
weights.set(centre, [[BONES.indexOf('Hips'), 1]]);
partOf.set(centre, PARTS.suit);
for (let i = 0; i < HAIR_POINTS; i += 1) {
  weights.set(firstHair + i, [[BONES.indexOf('Head'), 1]]);
  partOf.set(firstHair + i, PARTS.hair);
}
levels.forEach((triangles, level) => triangles.push(...hairTriangles(level).map((t) => t.map((v) => v + firstHair))));

// ---- one list of points: the ones that are seen from far away come first --------
const wanted = levels.map((triangles) => [...new Set(triangles.flat())].sort((a, b) => a - b));
const order = [];
const place = new Map();
for (const list of [...wanted].reverse()) for (const v of list) if (!place.has(v)) { place.set(v, order.length); order.push(v); }
if (wanted[0].length !== order.length) throw new Error('a simpler level uses a point the full one does not have');
place.set(centre, order.length);
order.push(centre);
const points = order.length;

const normalsOf = (positions, triangles) => {
  const sum = new Map(order.map((v) => [v, [0, 0, 0]]));
  for (const t of triangles) {
    const [a, b, c] = t.map((v) => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]]);
    const [u, w] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const v of t) n.forEach((x, i) => { sum.get(v)[i] += x; });
  }
  for (const n of sum.values()) { const l = Math.hypot(...n) || 1; n.forEach((x, i) => { n[i] = x / l; }); }
  return sum;
};

// ---- bodies ---------------------------------------------------------------------
const RANGE = 1.3;
const HIPS = 1.6;
const rest = new Int16Array(people.length * points * 3);
const faces = new Uint16Array(people.length * points);
const loose = new Uint8Array(people.length * points);
people.forEach(({ dressed, kind }, k) => {
  const normals = normalsOf(dressed, levels[0]);
  order.forEach((v, i) => {
    for (let c = 0; c < 3; c += 1) rest[(k * points + i) * 3 + c] = Math.round((dressed[v * 3 + c] / RANGE) * 32767);
    faces[k * points + i] = packDirection(...normals.get(v));
    if (v >= firstHair && v < centre) loose[k * points + i] = Math.round((1 - hairFollows(kind.hair, v - firstHair)) * 255);
  });
});
const bones = new Uint8Array(points * 3);
const shares = new Uint8Array(points * 3);
order.forEach((v, i) => {
  const list = weights.get(v);
  let left = 255;
  list.forEach(([bone, w], j) => {
    const share = j === list.length - 1 ? left : Math.min(left, Math.round(w * 255));
    bones[i * 3 + j] = bone;
    shares[i * 3 + j] = share;
    left -= share;
  });
});

// How much a point turns along when somebody turns to look at the play.
const TWIST = { Spine: 0.12, Spine1: 0.3, Spine2: 0.45, Neck: 0.72, Head: 1 };
const twist = Uint8Array.from(order, (v) => Math.round(255 * weights.get(v).reduce((sum, [bone, w]) => sum + w * (TWIST[BONES[bone]] ?? (/Arm|Hand|Shoulder/.test(BONES[bone]) ? TWIST.Spine2 : 0)), 0)));

// ---- where every point is in the pictures, and how much open air it sees ----------
const neutral = (() => { // the face pictures are drawn on this head
  const shape = morph(base, data, NEUTRAL);
  const eyeY = rig.cube(shape, 'joint-l-eye')[1];
  return (v) => [shape[v * 3] * 1000, (shape[v * 3 + 1] - eyeY) * 1000, shape[v * 3 + 2] * 1000];
})();
const pose = (spec) => movePoints(reference.dressed, order, weights, reference.puppet.pose(spec).matrices);
const stretched = pose(STRETCHED);
const outward = normalsOf(stretched, levels[0]);
const openAir = [[SEATED, 0.6], [STRETCHED, 0.4]].map(([spec, share]) => {
  const at = pose(spec);
  const normals = new Float64Array(at.length);
  for (const [v, n] of normalsOf(at, levels[0])) normals.set(n, v * 3);
  return [ambientOcclusion(at, normals, Int32Array.from(levels[0].flat()), order, { rays: 96, reach: 0.4 }), share];
});
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const look = new Uint16Array(points * 4);
order.forEach((v, i) => {
  let [u, w, side] = [0, 0, 1];
  const part = partOf.get(v);
  if (part === PARTS.suit) {
    const [x, y] = [stretched[v * 3] / reference.height, (stretched[v * 3 + 1] - FLOOR) / reference.height];
    u = (x - CLOTHES.left) / (CLOTHES.right - CLOTHES.left);
    w = (CLOTHES.top - y) / (CLOTHES.top - CLOTHES.bottom);
    side = 0.5 + outward.get(v)[2] * 0.5;
  } else if (part === PARTS.head) {
    const [x, y, z] = neutral(v);
    u = (x - FACE.left) / (FACE.right - FACE.left);
    w = (FACE.top - y) / (FACE.top - FACE.bottom);
    side = smoothstep(10, 70, z);
  } else if (part === PARTS.hair) {
    const n = v - firstHair;
    const angles = (HAIR_POINTS - 9) / 6;
    u = n === 0 || n > angles * 6 ? 0.5 : ((n - 1) % angles) / angles;
    w = n === 0 || n > angles * 6 ? 0 : Math.ceil(n / angles) / 6;
  }
  const open = openAir.reduce((sum, [values, share]) => sum + values[i] * share, 0);
  look.set([u, w, side, open].map((x) => Math.round(clamp01(x) * 65535)), i * 4);
});

// ---- moves ------------------------------------------------------------------------
const frames = MOVES.reduce((sum, move) => sum + move.frames, 0);
const turns = new Uint32Array(people.length * frames * BONES.length);
const hips = new Int16Array(people.length * frames * 3);
let first = 0;
const moves = {};
for (const move of MOVES) {
  moves[move.name] = { from: first, frames: move.frames, fps: move.fps, loop: Boolean(move.loop) };
  for (let f = 0; f < move.frames; f += 1) {
    const p = f / (move.loop ? move.frames : move.frames - 1);
    people.forEach(({ kind, puppet }, k) => {
      const now = puppet.pose(move.pose(p, personOf(kind, k)));
      const at = k * frames + first + f;
      now.turns.forEach((q, b) => { turns[at * BONES.length + b] = packTurn(q.x, q.y, q.z, q.w); });
      now.hips.toArray().forEach((v, c) => { hips[at * 3 + c] = Math.round((v / HIPS) * 32767); });
    });
  }
  first += move.frames;
}

const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const size = writePack(path.join(outDir, 'crowd.bin'), {
  version: 1, bones: BONES, range: RANGE, reach: REACH, hipsRange: HIPS, frames, points, levels: wanted.map((list) => list.length), moves, outfits: OUTFITS,
  kinds: people.map(({ kind }, k) => ({ id: kind.id, tone: linear(kind.tone), hat: isHat(kind.hair), woman: kind.sex === 'female', age: kind.age, dark: Boolean(kind.race.african >= 0.5 || kind.race.asian >= 0.5), nr: k })),
}, {
  rest, faces, loose, bones, shares, look, twist, turns, hips,
  part: Uint8Array.from(order, (v) => partOf.get(v)),
  joints: Float32Array.from(people.flatMap(({ puppet }) => [...puppet.joints])),
  index0: Uint16Array.from(levels[0].flat(), (v) => place.get(v)),
  index1: Uint16Array.from(levels[1].flat(), (v) => place.get(v)),
  index2: Uint16Array.from(levels[2].flat(), (v) => place.get(v)),
});
console.log(`crowd.bin ${(size / 1024).toFixed(0)} KB: ${people.length} people, ${frames} pictures of ${MOVES.length} moves, ${wanted.map((l, i) => `${l.length} points/${levels[i].length} triangles`).join(', ')}`);

// ---- pictures -----------------------------------------------------------------------
const paint = facePainter({ base, rig, data, photoFolder: path.join(source, 'skins') });
const sheetWidth = FACE.width * people.length;
const sheet = new Uint8Array(sheetWidth * FACE.height * 2 * 4);
people.forEach(({ kind }, k) => {
  const { front, back } = paint(kind);
  [front, back].forEach((view, row) => {
    for (let y = 0; y < FACE.height; y += 1) for (let x = 0; x < FACE.width; x += 1) {
      const from = (y * FACE.width + x) * 4;
      const to = ((y + row * FACE.height) * sheetWidth + k * FACE.width + x) * 4;
      for (let c = 0; c < 3; c += 1) sheet[to + c] = Math.round(clamp01(toSrgb(view[from + c])) * 255);
      sheet[to + 3] = Math.round((1 - view[from + 3]) * 255); // 0 = hair
    }
  });
});
const clothes = paintClothes();
console.log(writePictures([
  { file: path.join(outDir, 'crowd-faces.webp'), width: sheetWidth, height: FACE.height * 2, data: sheet, channels: 4, quality: 88 },
  { file: path.join(outDir, 'crowd-clothes.webp'), ...clothes, quality: 75 },
]));
