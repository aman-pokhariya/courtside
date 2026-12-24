// One body that fits all sixteen people: the head of the MakeHuman mesh and
// its "tights" (a second skin made for fitting clothes), which is loosened
// here so it hangs like a shirt and trousers. The hands are simple mittens.
import { headFaces, vertexNormals } from '../headMap.mjs';
import { lerp, smoothstep } from '../../../src/game/characters/lookMath.js';
import { closeHoles } from './reduce.mjs';

const triangulate = (faces) => faces.flatMap((face) => face.slice(2).map(([v], i) => [face[0][0], face[i + 1][0], v]));

export const PARTS = { suit: 0, head: 1, hand: 2, hair: 3 };

export function crowdBody(base) {
  const head = headFaces(base);
  const suit = base.groups['helper-tights'];
  const headTriangles = triangulate(head);
  const lowest = (loop) => Math.min(...loop.map((v) => base.positions[v * 3 + 1]));
  // The eyes and the mouth are holes in the skin: close them. The neck stays open.
  headTriangles.push(...closeHoles(headTriangles, (loop) => lowest(loop) < 0.6));
  const partOf = new Map();
  for (const [part, faces] of [['suit', suit], ['head', head]]) for (const face of faces) for (const [v] of face) partOf.set(v, PARTS[part]);
  const suitPoints = [...new Set(suit.flat().map(([v]) => v))];
  const near = new Map(suitPoints.map((v) => [v, new Set()]));
  for (const face of suit) face.forEach(([v], i) => { near.get(v).add(face[(i + 1) % face.length][0]); near.get(v).add(face[(i + face.length - 1) % face.length][0]); });
  // The upper edge of the neck: points on a side that only one face has.
  const sides = new Map();
  for (const face of suit) face.forEach(([v], i) => {
    const w = face[(i + 1) % face.length][0];
    const side = v < w ? `${v},${w}` : `${w},${v}`;
    sides.set(side, (sides.get(side) ?? 0) + 1);
  });
  const edge = new Set([...sides].filter(([, faces]) => faces === 1).flatMap(([side]) => side.split(',').map(Number)));
  const collar = [...edge].filter((v) => Math.abs(base.positions[v * 3]) < 0.12);
  return { suit, head, partOf, suitPoints, near, collar, triangles: [...triangulate(suit), ...headTriangles] };
}

// Lets neighbours share their bones, so the cloth bends softly at the
// shoulders, hips and knees. weights: point -> [[bone, share]].
export function softenWeights(weights, { suitPoints, near }, rounds = 5) {
  let now = new Map(suitPoints.map((v) => [v, new Map(weights.get(v))]));
  for (let round = 0; round < rounds; round += 1) {
    const next = new Map();
    for (const v of suitPoints) {
      const sum = new Map();
      const add = (list, k) => { for (const [bone, w] of list) sum.set(bone, (sum.get(bone) ?? 0) + w * k); };
      add(now.get(v), 0.5);
      for (const w of near.get(v)) add(now.get(w), 0.5 / near.get(v).size);
      next.set(v, sum);
    }
    now = next;
  }
  for (const [v, sum] of now) weights.set(v, [...sum]);
}

// How far the cloth is from the skin, in metres. (x, y) is a point of the body
// with the arms stretched out sideways: x from the middle, y above the floor,
// both as a share of the body's height.
export function looseness(x, y) {
  const ax = Math.abs(x);
  const arm = smoothstep(0.105, 0.125, ax) * smoothstep(0.66, 0.72, y);
  const sleeve = arm * (0.01 + 0.008 * smoothstep(0.14, 0.24, ax)) * smoothstep(0.42, 0.3, ax);
  const torso = (1 - arm) * smoothstep(0.835, 0.79, y) * smoothstep(0.485, 0.505, y) * 0.013;
  const legs = smoothstep(0.52, 0.44, y) * smoothstep(0.035, 0.07, y) * (0.009 + 0.012 * smoothstep(0.3, 0.08, y));
  const shoes = smoothstep(0.05, 0.03, y) * 0.009;
  return sleeve + torso + legs + shoes;
}

// Dresses one person: smooths the second skin (cloth doesn't show muscles),
// lets the shirt hang down from the chest and the belly, and moves everything
// a little away from the body. flat(v): the coordinates for looseness().
export function dress(positions, { suit, suitPoints: points, near, collar }, flat, height) {
  const out = Float64Array.from(positions);
  const soft = new Map(points.map((v) => { // 0 = keep, 1 = smooth completely
    const [x, y] = flat(v);
    return [v, smoothstep(0.83, 0.79, y) * smoothstep(0.05, 0.1, y) * smoothstep(0.36, 0.3, Math.abs(x))];
  }));
  for (let round = 0; round < 6; round += 1) {
    // One step in, a slightly bigger one out: smooths without shrinking.
    for (const share of [0.5, -0.52]) {
      const moves = points.map((v) => {
        const k = soft.get(v) * share;
        if (!k) return null;
        const mean = [0, 0, 0];
        for (const w of near.get(v)) for (let i = 0; i < 3; i += 1) mean[i] += out[w * 3 + i] / near.get(v).size;
        return mean.map((m, i) => (m - out[v * 3 + i]) * k);
      });
      points.forEach((v, n) => { if (moves[n]) for (let i = 0; i < 3; i += 1) out[v * 3 + i] += moves[n][i]; });
    }
  }
  hang(out, points, flat, height);
  const normals = vertexNormals(out, suit);
  for (const v of points) {
    const [x, y] = flat(v);
    const gap = looseness(x, y);
    for (let i = 0; i < 3; i += 1) out[v * 3 + i] += normals[v * 3 + i] * gap;
  }
  // The second skin ends below the chin: its edge goes up into the head, so
  // there is no gap to look through.
  const middle = [0, 1, 2].map((i) => collar.reduce((sum, v) => sum + out[v * 3 + i], 0) / collar.length);
  for (const v of collar) for (let i = 0; i < 3; i += 1) out[v * 3 + i] = middle[i] + (out[v * 3 + i] - middle[i]) * 0.8 + [0, 0.03, 0.004][i] * height;
  return out;
}

// The shirt touches the chest, the belly and the back, and hangs straight
// down from there. The body is measured all the way round in steps of 10
// degrees, from the chest down to the hem.
const TURNS = 36;
const [CHEST, HEM] = [0.76, 0.49];
function hang(out, points, flat, height) {
  const torso = points.filter((v) => {
    const [x, y] = flat(v);
    return Math.abs(x) < 0.115 && y > HEM - 0.03 && y < CHEST + 0.03;
  });
  const middle = torso.reduce((sum, v) => sum + out[v * 3 + 2], 0) / torso.length;
  const polar = new Map(torso.map((v) => [v, [Math.atan2(out[v * 3], out[v * 3 + 2] - middle), Math.hypot(out[v * 3], out[v * 3 + 2] - middle), flat(v)[1]]]));
  const steps = 28;
  const level = (j) => lerp(CHEST, HEM, j / steps);
  const rings = Array.from({ length: steps + 1 }, (_, j) => Float64Array.from({ length: TURNS }, (__, i) => {
    let [sum, total] = [0, 1e-9];
    for (const [a, r, y] of polar.values()) {
      let turn = Math.abs(a - (i / TURNS) * 2 * Math.PI) % (2 * Math.PI);
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      const w = Math.exp(-((turn / 0.13) ** 2) - ((y - level(j)) / 0.009) ** 2);
      sum += w * r;
      total += w;
    }
    return sum / total;
  }));
  // Cloth is stretched over hollows (between the breasts, along the spine).
  const tight = rings.map((ring) => {
    const at = [...ring].map((r, i) => [Math.sin((i / TURNS) * 2 * Math.PI) * r, Math.cos((i / TURNS) * 2 * Math.PI) * r]);
    return ring.map((r, i) => {
      const [dx, dz] = [Math.sin((i / TURNS) * 2 * Math.PI), Math.cos((i / TURNS) * 2 * Math.PI)];
      let best = r;
      for (let a = 1; a <= 7; a += 1) for (let b = 1; b <= 7; b += 1) {
        const [p, q] = [at[(i - a + TURNS) % TURNS], at[(i + b) % TURNS]];
        const [ex, ez] = [q[0] - p[0], q[1] - p[1]];
        const det = dx * ez - dz * ex;
        if (Math.abs(det) > 1e-9) best = Math.max(best, (p[0] * ez - p[1] * ex) / det);
      }
      return lerp(r, best, 0.85);
    });
  });
  const slope = 0.16; // it may fall 16 cm inwards per metre
  const drop = ((CHEST - HEM) / steps) * height * slope;
  for (let j = 1; j <= steps; j += 1) for (let i = 0; i < TURNS; i += 1) tight[j][i] = Math.max(tight[j][i], tight[j - 1][i] - drop);
  for (const [v, [a, r, y]] of polar) {
    const [i, j] = [((a / (2 * Math.PI)) * TURNS + TURNS) % TURNS, Math.max(0, Math.min(steps, ((CHEST - y) / (CHEST - HEM)) * steps))];
    const [i0, j0] = [Math.floor(i) % TURNS, Math.min(steps - 1, Math.floor(j))];
    const at = (jj) => lerp(tight[jj][i0], tight[jj][(i0 + 1) % TURNS], i - Math.floor(i));
    const cloth = lerp(at(j0), at(j0 + 1), j - j0);
    const inside = smoothstep(CHEST + 0.03, CHEST - 0.02, y) * smoothstep(HEM - 0.03, HEM, y);
    const wanted = lerp(r, Math.max(r, cloth), inside) / r;
    out[v * 3] *= wanted;
    out[v * 3 + 2] = middle + (out[v * 3 + 2] - middle) * wanted;
  }
}

// ---- hands ------------------------------------------------------------------
// A mitten: four rings of four points from the wrist to the fingertips, and a
// thumb. All twenty points move with the hand bone.
export const HAND_POINTS = 20;
export function handPoints(joints, side) {
  const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const j = (name, end = 'head') => joints[`${side}Hand${name}`][end];
  const wrist = j('');
  const [index, pinky] = [j('Index1'), j('Pinky1')];
  const middle = j('Middle1');
  const tip = j('Middle3', 'tail');
  const along = unit(add(middle, wrist, -1));
  const wide = add(index, pinky, -1);
  const across = unit(add(wide, along, -wide.reduce((s, v, i) => s + v * along[i], 0))); // towards the thumb
  const size = Math.hypot(...add(tip, wrist, -1)) / 0.18;
  let up = cross(along, across); // out of the back of the hand
  if (side === 'Left' ? up[0] + up[1] * 0.5 < 0 : -up[0] + up[1] * 0.5 < 0) up = up.map((v) => -v);
  const knuckles = [0, 1, 2].map((k) => (index[k] + pinky[k]) / 2);
  const reach = Math.hypot(...add(tip, middle, -1));
  const half = Math.hypot(...wide) / 2 + 0.009 * size;
  const rings = [
    [add(wrist, along, -0.012 * size), 0.025 * size, 0.018 * size],
    [knuckles, half, 0.0135 * size],
    [add(add(knuckles, along, reach * 0.5), up, -0.007 * size), half * 0.94, 0.0105 * size],
    [add(add(knuckles, along, reach * 0.94), up, -0.024 * size), half * 0.66, 0.007 * size],
  ];
  const points = rings.flatMap(([centre, w, h]) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => add(add(centre, across, x * w), up, y * h)));
  const root = j('Thumb1');
  const thumb = add(add(knuckles, across, half + 0.026 * size), up, -0.012 * size);
  const bone = unit(add(thumb, root, -1));
  const flat = unit(cross(bone, up));
  points.push(add(root, up, 0.012 * size), add(add(root, up, -0.012 * size), flat, 0.014 * size), add(add(root, up, -0.012 * size), flat, -0.014 * size), thumb);
  return points;
}

// The triangles of a mitten for the three levels of detail. `other`: the
// second hand is a mirror image, so its triangles run the other way round.
export function handTriangles(level, other) {
  const out = [];
  const tube = (a, b) => { for (let i = 0; i < 4; i += 1) { const k = (i + 1) % 4; out.push([a + i, b + i, a + k], [a + k, b + i, b + k]); } };
  if (level === 0) {
    tube(0, 4); tube(4, 8); tube(8, 12);
    out.push([12, 15, 13], [13, 15, 14]);
    out.push([16, 19, 17], [17, 19, 18], [18, 19, 16]);
  } else if (level === 1) {
    tube(0, 4); tube(4, 12);
    out.push([12, 15, 13], [13, 15, 14]);
  } else out.push([0, 12, 2], [2, 12, 14], [0, 2, 12], [2, 14, 12]);
  return other ? out.map(([a, b, c]) => [a, c, b]) : out;
}
