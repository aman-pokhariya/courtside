// Makes a mesh simpler by removing the points that matter least, one by one
// ("edge collapse with quadric error metrics", Garland and Heckbert 1997).
// Every step moves a point onto one of its neighbours, so all points that
// stay are points of the original mesh: they keep their bones and work for
// every body.
//
//   triangles   [[a, b, c], ...]
//   looks       the same mesh in several shapes and poses (Float64Array each);
//               a point only goes if nobody misses it in any of them
//   importance  per point: 2 = twice as hard to remove
//   levels      how many points to keep, e.g. [600, 250, 100]
// Returns the triangles that are left at every level.
export function reduce({ triangles, looks, importance, levels, tidy = 2e-7 }) {
  const count = looks[0].length / 3;
  const faces = triangles.map((t) => [...t]);
  const alive = faces.map(() => true);
  const around = Array.from({ length: count }, () => new Set()); // point -> its triangles
  faces.forEach((face, f) => face.forEach((v) => around[v].add(f)));
  let left = around.filter((set) => set.size).length;

  // How far a point may move: the sum of squared distances to the planes of
  // the triangles around it, stored as ten numbers per point and look.
  const S = looks.length;
  const error = new Float64Array(count * S * 10);
  const addPlane = (v, s, [a, b, c, d], w) => {
    const o = (v * S + s) * 10;
    const add = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let i = 0; i < 10; i += 1) error[o + i] += add[i] * w;
  };
  const point = (s, v) => [looks[s][v * 3], looks[s][v * 3 + 1], looks[s][v * 3 + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const edgeUse = new Map();
  const key = (a, b) => (a < b ? a * count + b : b * count + a);
  for (const [a, b, c] of faces) for (const k of [key(a, b), key(b, c), key(c, a)]) edgeUse.set(k, (edgeUse.get(k) ?? 0) + 1);
  for (const face of faces) {
    for (let s = 0; s < S; s += 1) {
      const p = face.map((v) => point(s, v));
      const n = cross(sub(p[1], p[0]), sub(p[2], p[0]));
      const double = Math.hypot(...n);
      if (double < 1e-14) continue;
      const unit = n.map((x) => x / double);
      for (const v of face) addPlane(v, s, [...unit, -dot(unit, p[0])], double / 6);
      // The rim of an opening (a collar) must stay where it is.
      for (let i = 0; i < 3; i += 1) {
        const [u, v] = [face[i], face[(i + 1) % 3]];
        if (edgeUse.get(key(u, v)) !== 1) continue;
        const along = sub(p[(i + 1) % 3], p[i]);
        const wall = cross(along, unit);
        const size = Math.hypot(...wall) || 1;
        const w = wall.map((x) => x / size);
        for (const end of [u, v]) addPlane(end, s, [...w, -dot(w, p[i])], size * size * 2);
      }
    }
  }
  const costAt = (v, s, [x, y, z]) => {
    const o = (v * S + s) * 10;
    return error[o] * x * x + 2 * error[o + 1] * x * y + 2 * error[o + 2] * x * z + 2 * error[o + 3] * x
      + error[o + 4] * y * y + 2 * error[o + 5] * y * z + 2 * error[o + 6] * y
      + error[o + 7] * z * z + 2 * error[o + 8] * z + error[o + 9];
  };

  const neighbours = (v) => {
    const out = new Set();
    for (const f of around[v]) for (const w of faces[f]) if (w !== v) out.add(w);
    return out;
  };
  const shared = (u, v) => [...around[u]].filter((f) => faces[f].includes(v));
  const onRim = (v) => [...neighbours(v)].some((w) => shared(v, w).length === 1);

  // The price of moving u onto v (Infinity = not allowed).
  function price(u, v) {
    const both = shared(u, v);
    if (!both.length || both.length > 2) return Infinity;
    if (onRim(u) && both.length !== 1) return Infinity;
    const common = [...neighbours(u)].filter((w) => neighbours(v).has(w));
    if (common.length !== both.length) return Infinity; // would fold the mesh onto itself
    let sum = 0;
    for (let s = 0; s < S; s += 1) {
      const target = point(s, v);
      for (const f of around[u]) {
        if (both.includes(f)) continue;
        const before = faces[f].map((w) => point(s, w));
        const after = faces[f].map((w) => (w === u ? target : point(s, w)));
        const n0 = cross(sub(before[1], before[0]), sub(before[2], before[0]));
        const n1 = cross(sub(after[1], after[0]), sub(after[2], after[0]));
        if (dot(n0, n1) < 0.15 * Math.hypot(...n0) * Math.hypot(...n1)) return Infinity; // turns a triangle inside out
      }
      const step = sub(target, point(s, u));
      sum += costAt(u, s, target) + costAt(v, s, target) + tidy * dot(step, step);
    }
    return Math.max(0, sum) * importance[u];
  }

  // A heap of offers; outdated ones are recognised by their stamp.
  const stamp = new Uint32Array(count);
  const heap = [];
  const push = (offer) => {
    heap.push(offer);
    for (let i = heap.length - 1; i > 0;) {
      const up = (i - 1) >> 1;
      if (heap[up].cost <= heap[i].cost) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let least = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c].cost < heap[least].cost) least = c;
        if (least === i) break;
        [heap[least], heap[i]] = [heap[i], heap[least]];
        i = least;
      }
    }
    return top;
  };
  const offer = (u) => {
    let best = null;
    for (const v of neighbours(u)) {
      const cost = price(u, v);
      if (cost < (best?.cost ?? Infinity)) best = { cost, u, v };
    }
    if (best) push({ ...best, stamp: stamp[u] });
  };
  for (let v = 0; v < count; v += 1) if (around[v].size) offer(v);

  const results = [];
  for (const level of levels) {
    while (left > level && heap.length) {
      const { u, v, stamp: old } = pop();
      if (old !== stamp[u] || !around[u].size) continue;
      for (const f of shared(u, v)) {
        alive[f] = false;
        for (const w of faces[f]) around[w].delete(f);
      }
      for (const f of [...around[u]]) {
        faces[f] = faces[f].map((w) => (w === u ? v : w));
        around[v].add(f);
      }
      around[u].clear();
      for (let i = 0; i < S * 10; i += 1) error[v * S * 10 + i] += error[u * S * 10 + i];
      left -= 1;
      for (const w of [v, ...neighbours(v)]) { stamp[w] += 1; offer(w); }
    }
    results.push(faces.filter((_, f) => alive[f]).map((t) => [...t]));
  }
  return results;
}

// Fills the holes in a mesh (eyes, mouth) with triangles. `keep(points)`
// says which openings stay open.
export function closeHoles(triangles, keep) {
  const next = new Map();
  const seen = new Set();
  for (const [a, b, c] of triangles) for (const [u, v] of [[a, b], [b, c], [c, a]]) seen.add(`${u},${v}`);
  for (const [a, b, c] of triangles) for (const [u, v] of [[a, b], [b, c], [c, a]]) if (!seen.has(`${v},${u}`)) next.set(v, u);
  const out = [];
  while (next.size) {
    const [start] = next.keys();
    const loop = [];
    for (let v = start; next.has(v);) {
      loop.push(v);
      const to = next.get(v);
      next.delete(v);
      v = to;
    }
    if (loop.length < 3 || keep(loop)) continue;
    // zigzag from both ends, so no long thin fan
    let [i, j] = [0, loop.length - 1];
    while (j - i > 1) {
      out.push([loop[i], loop[i + 1], loop[j]]);
      i += 1;
      if (j - i > 1) { out.push([loop[i], loop[j - 1], loop[j]]); j -= 1; }
    }
  }
  return out;
}
