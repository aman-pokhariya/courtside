// Tailors the jersey. Like a real one it has a front and a back panel, joined
// at the sides and over the shoulders:
//   1. take the torso of MakeHuman's "tights" (a smooth second skin);
//   2. cut the neckline, the armholes and the bottom edge;
//   3. sort the pieces into front and back;
//   4. flatten both panels, so the numbers can be printed without stretching;
//   5. per legend: lift it off the skin, span the hollows (between the pecs,
//      along the spine) and let it hang from the chest.
// Numbers are millimetres on the neutral body, y measured from the eye line.
import { smoothstep } from '../../src/game/characters/lookMath.js';
import { vertexNormals } from './headMap.mjs';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (p) => { const l = Math.hypot(...p) || 1; return p.map((x) => x / l); };

const lerp = (a, b, t) => a + (b - a) * t;
const table = (points, t) => {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) if (t <= points[i][0]) return lerp(points[i - 1][1], points[i][1], smoothstep(points[i - 1][0], points[i][0], t));
  return points.at(-1)[1];
};

// Where the armhole starts (distance from the middle), going up the side.
const ARMHOLE = [[-424, 260], [-408, 204], [-390, 176], [-364, 158], [-330, 147], [-290, 142], [-240, 144], [-190, 150]];
export const HEM = -704; // tucked into the shorts
export const PANEL = { width: 0.71, top: -0.095, height: 0.71 }; // metres of cloth on each half of the picture (a square)
const CLOTH_TOP = -345; // from here down the jersey is simulated
const SHOULDER_Z = 12;
const COLLAR = 80; // half the width of the neckline

// How far (mm) a point is inside the fabric; negative = cut away.
export function jerseyCut(x, y, z) {
  const ax = Math.abs(x);
  const front = smoothstep(SHOULDER_Z - 22, SHOULDER_Z + 26, z);
  const deep = lerp(20, 80, front); // a U in front, nearly straight at the back
  const neck = (Math.hypot(ax / COLLAR, Math.min(0, y + 192) / deep) - 1) * lerp(18, 60, front);
  const above = y > -192 ? ax - COLLAR : neck;
  const arm = table(ARMHOLE, y) - ax;
  return Math.min(above, arm, y - HEM);
}

const sideSeam = (y, z) => z - table([[-700, 2], [-520, 10], [-400, 14], [-300, 6], [-190, 2]], y);

// Flattens one panel: u runs across the fabric, v up along it, in metres.
// Solved so that neighbouring points are as far apart on paper as on the body.
function flatten(triangles, positions, normals) {
  const links = new Map();
  for (const tri of triangles) tri.forEach((a, i) => {
    const b = tri[(i + 1) % 3];
    const k = a < b ? `${a}/${b}` : `${b}/${a}`;
    if (!links.has(k)) links.set(k, [a, b]);
  });
  const P = (v) => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
  const points = [...new Set(triangles.flat())];
  const facing = Math.sign(points.reduce((s, v) => s + normals[v * 3 + 2], 0)) || 1;
  // "Up" along the fabric is against gravity. On top of the shoulder, where the
  // fabric lies flat, it is the way over to the seam.
  const frames = new Map(points.map((v) => {
    const n = [normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]];
    const goal = [0, 1, -facing * smoothstep(0.35, 0.85, n[1])];
    const up = unit(goal.map((x, k) => x - n[k] * dot(goal, n)));
    return [v, { up, right: cross(up, n) }];
  }));
  const near = new Map();
  for (const [a, b] of links.values()) {
    const [pa, pb] = [P(a), P(b)];
    const d = pb.map((v, k) => v - pa[k]);
    const [fa, fb] = [frames.get(a), frames.get(b)];
    const x = dot(d, fa.right) + dot(d, fb.right);
    const y = dot(d, fa.up) + dot(d, fb.up);
    const size = Math.hypot(...d) / (Math.hypot(x, y) || 1); // as long on paper as on the body
    const [du, dv] = [x * size, y * size];
    for (const [i, j, s] of [[a, b, 1], [b, a, -1]]) {
      if (!near.has(i)) near.set(i, []);
      near.get(i).push([j, -du * s, -dv * s]);
    }
  }
  const uv = new Map(points.map((v) => [v, [P(v)[0] * facing, P(v)[1]]]));
  for (let round = 0; round < 600; round += 1) {
    for (const v of points) {
      const list = near.get(v);
      let u = 0;
      let w = 0;
      for (const [j, du, dv] of list) {
        const q = uv.get(j);
        u += q[0] + du;
        w += q[1] + dv;
      }
      const [x, y] = P(v);
      uv.set(v, [Math.abs(x) < 0.0004 ? 0 : u / list.length, lerp(w / list.length, y, 0.02 * smoothstep(-0.225, -0.3, y))]); // from the chest down, tied to the real height
    }
  }
  return uv;
}

// Closed outlines of a triangle patch, as ordered point lists.
function outlines(triangles) {
  const next = new Map();
  const seen = new Set(triangles.flatMap(([a, b, c]) => [`${a}/${b}`, `${b}/${c}`, `${c}/${a}`]));
  for (const key of seen) {
    const [a, b] = key.split('/').map(Number);
    if (!seen.has(`${b}/${a}`)) next.set(a, b);
  }
  const loops = [];
  while (next.size) {
    const loop = [];
    let v = next.keys().next().value;
    while (next.has(v)) {
      loop.push(v);
      const w = next.get(v);
      next.delete(v);
      v = w;
    }
    loops.push(loop);
  }
  return loops.filter((loop) => loop.length > 12);
}

// Steps 1-4. points: createPoints(base); neutral: the neutral body (mm).
export function tailorJersey({ base, points, neutral }) {
  let mm = neutral;
  const at = (v) => [mm[v * 3], mm[v * 3 + 1], mm[v * 3 + 2]];
  const middle = (ids) => [0, 1, 2].map((k) => ids.reduce((s, v) => s + mm[v * 3 + k], 0) / ids.length);
  const torso = base.groups['helper-tights'].filter((face) => {
    const [x, y] = middle(face.map(([v]) => v));
    return Math.abs(x) < 275 && y > HEM - 45 && y < -95;
  });
  const longest = (face) => Math.max(...face.map(([v], i) => Math.hypot(...at(v).map((p, k) => p - at(face[(i + 1) % face.length][0])[k]))));
  const faces = points.refine(torso, (face) => longest(face) > (middle(face.map(([v]) => v))[1] < -430 ? 31 : 24));
  mm = points.extend(neutral);
  const inside = (v) => {
    const d = jerseyCut(...at(v));
    return Math.abs(d) < 2.5 ? 0 : d; // no slivers: nearly on the line counts as on it
  };
  const whole = faces.flatMap((f) => {
    const ids = f.map(([v]) => v);
    return ids.length === 3 ? [ids] : [[ids[0], ids[1], ids[2]], [ids[0], ids[2], ids[3]]];
  });
  const triangles = points.cut(whole, inside).inside;
  mm = points.extend(neutral);
  const skinFaces = triangles.map((t) => t.map((v) => [v]));
  const normals = vertexNormals(mm, skinFaces);
  const metres = Float64Array.from(mm, (v) => v / 1000);

  const panels = { front: [], back: [] };
  for (const tri of triangles) {
    const [, y, z] = middle(tri);
    (sideSeam(y, z) >= 0 ? panels.front : panels.back).push(tri);
  }
  const corners = new Map();
  const parts = { yoke: { source: [], uv: [], index: [] }, cloth: { source: [], uv: [], index: [] } };
  const seams = {};
  for (const [side, list] of Object.entries(panels)) {
    const uv = flatten(list, metres, normals);
    const left = side === 'front' ? 0.25 : 0.75;
    // The two parts overlap a little, so no crack can open between them.
    const put = (tri, part) => {
      for (const v of tri) {
        const key = `${part}/${side}/${v}`;
        if (!corners.has(key)) {
          corners.set(key, parts[part].source.length);
          parts[part].source.push(v);
          const [u, w] = uv.get(v);
          parts[part].uv.push(left + u / PANEL.width / 2, (PANEL.top - w) / PANEL.height);
        }
        parts[part].index.push(corners.get(key));
      }
    };
    for (const tri of list) {
      const loose = tri.every((v) => mm[v * 3 + 1] <= CLOTH_TOP);
      if (loose) put(tri, 'cloth');
      if (!loose || tri.some((v) => mm[v * 3 + 1] > CLOTH_TOP - 14)) put(tri, 'yoke');
    }
    // the side seam on paper: [height, half width] pairs, for the painter
    const shared = new Set(panels[side === 'front' ? 'back' : 'front'].flat());
    const edge = [...uv].filter(([v]) => shared.has(v) && mm[v * 3 + 1] < -392).map(([, [u, w]]) => [w, Math.abs(u)]).sort((a, b) => b[0] - a[0]);
    seams[side] = Array.from({ length: 12 }, (_, i) => {
      const y = -0.4 - i * 0.027;
      const close = edge.filter(([w]) => Math.abs(w - y) < 0.02);
      return [y, close.length ? close.reduce((s, e) => s + e[1], 0) / close.length : null].map((n) => (n === null ? null : Math.round(n * 1e4) / 1e4));
    }).filter(([, u]) => u !== null);
  }
  const ids = [...new Set(triangles.flat())];
  const loops = outlines(triangles);
  const centre = (loop) => middle(loop);
  const edges = {
    neck: loops.filter((l) => centre(l)[1] > -300).sort((a, b) => Math.abs(centre(a)[0]) - Math.abs(centre(b)[0]))[0],
    left: loops.filter((l) => centre(l)[0] > 90)[0],
    right: loops.filter((l) => centre(l)[0] < -90)[0],
  };
  // how freely each point may swing: 0 = sewn on, 1 = loose
  const free = (v) => {
    const [x, y, z] = at(v);
    const fromArm = y > -430 ? table(ARMHOLE, y) - Math.abs(x) : 99;
    return smoothstep(CLOTH_TOP, CLOTH_TOP - 74, y) * smoothstep(HEM + 40, HEM + 78, y) * smoothstep(12, 46, Math.min(fromArm, jerseyCut(x, y, z) + (y < -560 ? 99 : 0)));
  };
  const above = new Set(triangles.filter((tri) => tri.some((v) => mm[v * 3 + 1] > CLOTH_TOP - 16)).flat()); // sewn on for sure
  return { triangles, faces: skinFaces, ids, parts, seams, edges, free: (v) => (above.has(v) ? 0 : free(v)), neutral: mm };
}

// Step 5: one legend's jersey. shape: their points (metres). Returns metres.
export function drape({ jersey, shape, ease = 1 }) {
  const { ids, faces, neutral } = jersey;
  const Y = (v) => neutral[v * 3 + 1];
  const normals = vertexNormals(shape, faces);
  const out = new Map();
  for (const v of ids) {
    const lift = (0.0042 + 0.0035 * smoothstep(-230, -330, Y(v))) * ease;
    out.set(v, [0, 1, 2].map((k) => shape[v * 3 + k] + normals[v * 3 + k] * lift));
  }

  // --- span the hollows: per height, a taut string around front and back ---
  const STEP = 10;
  const TOP = -205;
  const ROWS = Math.ceil((TOP - HEM) / STEP) + 1;
  const COLUMNS = 45;
  const X = (c) => -0.22 + (0.44 * c) / (COLUMNS - 1);
  const row = (v) => Math.max(0, Math.min(ROWS - 1, (TOP - Y(v)) / STEP));
  for (const facing of [1, -1]) {
    const mine = ids.filter((v) => normals[v * 3 + 2] * facing > 0.05);
    const taut = Array.from({ length: ROWS }, () => new Float64Array(COLUMNS).fill(NaN));
    for (let r = 0; r < ROWS; r += 1) {
      const list = mine.filter((v) => Math.abs(row(v) - r) < 1.1).map((v) => [out.get(v)[0], out.get(v)[2] * facing]).sort((a, b) => a[0] - b[0]);
      const hull = [];
      for (const p of list) {
        while (hull.length > 1) {
          const [a, b] = hull.slice(-2);
          if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) < 0) break;
          hull.pop();
        }
        hull.push(p);
      }
      for (let c = 0; c < COLUMNS && hull.length > 1; c += 1) {
        const i = hull.findIndex((p) => p[0] >= X(c));
        if (i > 0) taut[r][c] = lerp(hull[i - 1][1], hull[i][1], (X(c) - hull[i - 1][0]) / (hull[i][0] - hull[i - 1][0] || 1));
      }
    }
    for (let n = 0; n < 3; n += 1) for (let c = 0; c < COLUMNS; c += 1) {
      const line = taut.map((ring) => ring[c]);
      taut.forEach((ring, r) => {
        const around = [line[r - 1], line[r], line[r], line[r + 1]].filter(Number.isFinite);
        if (Number.isFinite(line[r])) ring[c] = around.reduce((s, x) => s + x, 0) / around.length;
      });
    }
    for (const v of mine) {
      const p = out.get(v);
      const c = ((p[0] + 0.22) / 0.44) * (COLUMNS - 1);
      const r = row(v);
      const [r0, c0] = [Math.min(ROWS - 2, Math.floor(r)), Math.max(0, Math.min(COLUMNS - 2, Math.floor(c)))];
      const four = [taut[r0][c0], taut[r0][c0 + 1], taut[r0 + 1][c0], taut[r0 + 1][c0 + 1]];
      if (four.some(Number.isNaN)) continue;
      const depth = lerp(lerp(four[0], four[1], c - c0), lerp(four[2], four[3], c - c0), r - r0);
      const amount = smoothstep(-212, -262, Y(v)) * 0.94;
      p[2] = facing * lerp(p[2] * facing, Math.max(p[2] * facing, depth), amount);
    }
  }

  // --- below the chest it falls straight down from the widest point --------
  const RINGS = 30;
  const SECTORS = 48;
  const top = -372;
  const level = (y) => ((top - y) / (top - HEM)) * (RINGS - 1);
  const axis = Array.from({ length: RINGS }, () => [9, -9]);
  for (const v of ids) {
    const r = Math.round(level(Y(v)));
    if (r >= 0 && r < RINGS) axis[r] = [Math.min(axis[r][0], out.get(v)[2]), Math.max(axis[r][1], out.get(v)[2])];
  }
  for (let r = 1; r < RINGS; r += 1) if (axis[r][0] > axis[r][1]) axis[r] = axis[r - 1];
  const middle = (y) => {
    const r = Math.min(RINGS - 1, Math.max(0, level(y)));
    const [a, b] = [axis[Math.floor(r)], axis[Math.min(RINGS - 1, Math.floor(r) + 1)]].map(([lo, hi]) => (lo + hi) / 2);
    return lerp(a, b, r - Math.floor(r));
  };
  const body = Array.from({ length: RINGS }, () => new Float64Array(SECTORS));
  for (const v of ids) {
    const r = Math.round(level(Y(v)));
    if (r < 0 || r >= RINGS) continue;
    const [x, , z] = out.get(v);
    const s = ((Math.round((Math.atan2(x, z - middle(Y(v))) / (Math.PI * 2)) * SECTORS) % SECTORS) + SECTORS) % SECTORS;
    body[r][s] = Math.max(body[r][s], Math.hypot(x, z - middle(Y(v))));
  }
  for (const ring of body) for (let n = 0; n < SECTORS; n += 1) for (let s = 0; s < SECTORS; s += 1) if (!ring[s]) ring[s] = Math.max(ring[(s + 1) % SECTORS], ring[(s + SECTORS - 1) % SECTORS]);
  const step = (top - HEM) / (RINGS - 1) / 1000;
  const hang = body.map((ring) => Float64Array.from(ring));
  for (let r = 1; r < RINGS; r += 1) for (let s = 0; s < SECTORS; s += 1) hang[r][s] = Math.max(body[r][s] + 0.002, hang[r - 1][s] - step * 0.1);
  for (let n = 0; n < 3; n += 1) for (const ring of hang) {
    const old = Float64Array.from(ring);
    for (let s = 0; s < SECTORS; s += 1) ring[s] = 0.25 * old[(s + 1) % SECTORS] + 0.5 * old[s] + 0.25 * old[(s + SECTORS - 1) % SECTORS];
  }
  for (const v of ids) {
    const y = Y(v);
    const down = smoothstep(top + 6, top - 60, y);
    if (down <= 0) continue;
    const p = out.get(v);
    const z = middle(y);
    const a = Math.atan2(p[0], p[2] - z);
    const r = Math.min(RINGS - 1.001, Math.max(0, level(y)));
    const s = (((a / (Math.PI * 2)) * SECTORS) + SECTORS) % SECTORS;
    const sample = (field) => {
      const [r0, s0] = [Math.floor(r), Math.floor(s)];
      const ring = (q) => lerp(field[q][s0 % SECTORS], field[q][(s0 + 1) % SECTORS], s - s0);
      return lerp(ring(r0), ring(Math.min(RINGS - 1, r0 + 1)), r - r0);
    };
    const now = Math.hypot(p[0], p[2] - z);
    const tuck = smoothstep(HEM + 84, HEM + 38, y); // the last centimetres go into the shorts
    const want = lerp(Math.max(now, sample(hang)), Math.min(now, sample(body)), tuck);
    const radius = lerp(now, want, down);
    out.set(v, [Math.sin(a) * radius, p[1], z + Math.cos(a) * radius]);
  }

  // --- the cut edges run in a smooth line over the shoulders -----------------
  for (const loop of Object.values(jersey.edges)) for (let n = 0; n < 8; n += 1) {
    const old = loop.map((v) => out.get(v));
    loop.forEach((v, i) => {
      const [a, b] = [old[(i + loop.length - 1) % loop.length], old[(i + 1) % loop.length]];
      const [la, lb] = [Math.hypot(...a.map((x, k) => x - old[i][k])), Math.hypot(...b.map((x, k) => x - old[i][k]))];
      const share = la + lb > 1e-9 ? lb / (la + lb) : 0.5; // uneven spacing must not pull points along the edge
      out.set(v, old[i].map((x, k) => 0.5 * x + 0.5 * (a[k] * share + b[k] * (1 - share))));
    });
  }
  return out;
}

// Shares of a triangle's corners for the spot of it closest to p. With
// `outside`, spots beyond its edges count too (p is only dropped onto its plane).
function corners(p, a, b, c, outside) {
  const [ab, ac, ap] = [sub(b, a), sub(c, a), sub(p, a)];
  const [d00, d01, d11, d20, d21] = [dot(ab, ab), dot(ab, ac), dot(ac, ac), dot(ap, ab), dot(ap, ac)];
  const det = d00 * d11 - d01 * d01 || 1e-12;
  let v = (d11 * d20 - d01 * d21) / det;
  let w = (d00 * d21 - d01 * d20) / det;
  if (!outside && (v < 0 || w < 0 || v + w > 1)) {
    const along = (from, to) => Math.min(1, Math.max(0, dot(sub(p, from), sub(to, from)) / (dot(sub(to, from), sub(to, from)) || 1e-12)));
    const options = [[along(a, b), 0], [0, along(a, c)], ((t) => [1 - t, t])(along(b, c))];
    const far = ([x, y]) => Math.hypot(...[0, 1, 2].map((k) => a[k] + ab[k] * x + ac[k] * y - p[k]));
    [v, w] = options.sort((x, y) => far(x) - far(y))[0];
  }
  const at = [0, 1, 2].map((k) => a[k] + ab[k] * v + ac[k] * w);
  return { shares: [1 - v - w, v, w], distance: Math.hypot(...sub(at, p)) };
}

// The ribbed edge along the neckline and the armholes: a flat band wrapped
// around the cut. It is laid out once, on the neutral jersey: every point of
// it remembers a spot on a jersey triangle and its height above it, so it lies
// flat on everybody's jersey and bends with it.
export function ribbedEdge(jersey, name, { width, spacing = 8.5, neutralShape }) {
  const loop = jersey.edges[name];
  const points = drape({ jersey, shape: neutralShape });
  const array = new Float64Array(neutralShape.length);
  points.forEach((p, v) => array.set(p, v * 3));
  const normals = vertexNormals(array, jersey.faces);
  const at = (v) => points.get(v);
  const N = (v) => [normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]];

  // evenly spaced spots along the cut
  const lengths = loop.map((v, i) => Math.hypot(...sub(at(v), at(loop[(i + 1) % loop.length]))));
  const total = lengths.reduce((s, x) => s + x, 0);
  const count = Math.round((total * 1000) / spacing);
  const rows = [];
  let i = 0;
  let before = 0;
  for (let n = 0; n < count; n += 1) {
    const d = (n / count) * total;
    while (before + lengths[i] < d) {
      before += lengths[i];
      i += 1;
    }
    rows.push([loop[i], loop[(i + 1) % loop.length], (d - before) / (lengths[i] || 1)]);
  }
  const mix = (from, [a, b, t]) => from(a).map((x, k) => lerp(x, from(b)[k], t));
  const smooth = (list, rounds) => {
    let now = list;
    for (let r = 0; r < rounds; r += 1) now = now.map((p, n) => p.map((x, k) => (now[(n + count - 1) % count][k] + 2 * x + now[(n + 1) % count][k]) / 4));
    return now;
  };
  const middle = smooth(rows.map((r) => mix(at, r)), 3);
  const normal = smooth(rows.map((r) => mix(N, r)), 4).map(unit);
  const nearTriangles = jersey.triangles.filter((tri) => middle.some((m) => Math.hypot(...sub(at(tri[0]), m)) < 0.05));
  const boxes = nearTriangles.map((tri) => tri.map(at));

  // which way the fabric lies, seen from each spot
  const sideOf = middle.map((m, n) => {
    const along = unit(sub(middle[(n + 1) % count], middle[(n + count - 1) % count]));
    const into = unit(cross(along, normal[n]));
    const around = nearTriangles.flat().map(at).filter((p) => Math.hypot(...sub(p, m)) < 0.03);
    return [into, Math.sign(around.reduce((s, p) => s + dot(sub(p, m), into), 0))];
  });
  const sign = Math.sign(sideOf.reduce((s, [, x]) => s + x, 0)) || 1;
  const inward = smooth(sideOf.map(([into]) => into.map((x) => x * sign)), 2).map(unit);

  const profile = [[-0.003, -0.001], [-0.0024, 0.0012], [0.0004, 0.0023], [width * 0.33, 0.0026], [width * 0.67, 0.0025], [width - 0.0012, 0.0019], [width, 0.0002]];
  const across = profile.length;
  const spots = middle.flatMap((m, n) => profile.map(([a, height]) => {
    const p = m.map((x, k) => x + inward[n][k] * a);
    let best = null;
    boxes.forEach((tri, t) => {
      if (Math.hypot(...sub(tri[0], p)) > 0.045) return;
      const hit = corners(p, ...tri, false);
      if (!best || hit.distance < best.distance) best = { ...hit, t };
    });
    const shares = best.distance > 1e-4 ? corners(p, ...boxes[best.t], true).shares : best.shares;
    return { ids: nearTriangles[best.t], shares, height };
  }));
  const ring = [...spots, ...spots.slice(0, across)]; // closed, with its own seam for the pattern
  const index = [];
  const uv = [];
  for (let n = 0; n <= count; n += 1) profile.forEach((_, k) => uv.push((n / count) * Math.round(total * 100), k / (across - 1)));
  for (let n = 0; n < count; n += 1) for (let k = 0; k < across - 1; k += 1) {
    const a = n * across + k;
    if (sign < 0) index.push(a, a + across, a + 1, a + 1, a + across, a + across + 1);
    else index.push(a, a + 1, a + across, a + 1, a + across + 1, a + across);
  }
  const place = (shape, itsNormals) => ring.flatMap(({ ids, shares, height }) => {
    const n = unit([0, 1, 2].map((k) => ids.reduce((s, v, j) => s + itsNormals[v * 3 + k] * shares[j], 0)));
    return n.map((x, k) => ids.reduce((s, v, j) => s + shape.get(v)[k] * shares[j], 0) + x * height);
  });
  return { spots: ring, index, uv, place };
}

// Necks and shoulders differ, so on some bodies the skin would poke through
// the ribbed edge. This lifts the band until it lies on top of the skin.
// flat: the band of one legend (metres), rows of ON_SKIN.length points.
const ON_SKIN = [-0.0005, 0.0018, 0.003, 0.0033, 0.0032, 0.0026, 0.0012]; // least height of each point of a row
const REACH = 6; // rows on either side that come along
export function liftOffSkin(flat, { shape, normals, triangles }) {
  const across = ON_SKIN.length;
  const count = flat.length / 3 / across - 1; // the last row repeats the first
  const points = Array.from({ length: count * across }, (_, i) => flat.slice(i * 3, i * 3 + 3));
  const at = (v) => [shape[v * 3], shape[v * 3 + 1], shape[v * 3 + 2]];
  const N = (v) => [normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]];
  const mix = (list, shares) => [0, 1, 2].map((k) => list.reduce((s, p, i) => s + p[k] * shares[i], 0));

  const CELL = 0.02;
  const cell = (p, d = [0, 0, 0]) => p.map((x, k) => Math.floor(x / CELL) + d[k]).join('/');
  const cells = new Map();
  const top = Math.max(...points.map((p) => p[1]));
  for (const ids of triangles) {
    const spots = ids.map(at);
    const centre = mix(spots, [1 / 3, 1 / 3, 1 / 3]);
    const size = Math.max(...spots.map((p) => Math.hypot(...sub(p, centre))));
    const key = cell(centre);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({ ids, spots, centre, size });
  }
  const around = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z) => [x, y, z])));
  const along = (list, blend) => list.map((_, i) => {
    const n = Math.floor(i / across);
    const k = i % across;
    return blend((step) => list[((n + step + count) % count) * across + k]);
  });

  for (let round = 0; round < 3; round += 1) {
    const found = points.map((p, i) => {
      let best = null;
      for (const d of around) for (const t of cells.get(cell(p, d)) ?? []) {
        if (best && Math.hypot(...sub(p, t.centre)) - t.size > best.distance) continue;
        const hit = corners(p, ...t.spots, false);
        if (!best || hit.distance < best.distance) best = { ...hit, t };
      }
      if (!best) return { push: 0, out: [0, 0, 0] };
      const out = unit(mix(best.t.ids.map(N), best.shares));
      const height = dot(sub(p, mix(best.t.spots, best.shares)), out);
      // Lowered arms push the skin up on top of the shoulder: leave room there.
      const room = i % across === 0 ? 0 : 0.0032 * smoothstep(top - 0.075, top - 0.03, p[1]);
      return { push: Math.max(0, ON_SKIN[i % across] + room - height), out };
    });
    // the neighbours come along, so the band rises in a smooth line
    let push = along(found.map((f) => f.push), (row) => Math.max(...Array.from({ length: 2 * REACH + 1 }, (_, i) => row(i - REACH))));
    let out = found.map((f) => f.out);
    for (let n = 0; n < REACH; n += 1) {
      push = along(push, (row) => (row(-1) + 2 * row(0) + row(1)) / 4);
      out = along(out, (row) => [0, 1, 2].map((k) => (row(-1)[k] + 2 * row(0)[k] + row(1)[k]) / 4));
    }
    points.forEach((p, i) => {
      const n = unit(out[i]);
      for (let k = 0; k < 3; k += 1) p[k] += n[k] * push[i];
    });
  }
  return [...points, ...points.slice(0, across)].flat();
}
