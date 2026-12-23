// Adds points to the base mesh. Every new point remembers how it was made
// (middle of an edge, middle of a face, a cut across an edge), so the same
// point can be worked out again on every legend's body.
import { vertexNormals } from './headMap.mjs';

const key = (a, b) => (a < b ? `${a}/${b}` : `${b}/${a}`);

export function createPoints(base) {
  const start = base.positions.length / 3;
  const made = [];
  const uvs = Array.from(base.uvs);
  const edgePoint = new Map();
  const edgeUv = new Map();
  let smoothFaces = []; // the original faces, for the curved edges
  const addPoint = (how) => made.push(how) + start - 1;
  const addUv = (u, v) => uvs.push(u, v) / 2 - 1;

  const middle = (p, q) => {
    const k = key(p[0], q[0]);
    if (!edgePoint.has(k)) edgePoint.set(k, addPoint({ curve: [p[0], q[0]] }));
    const u = key(p[1], q[1]);
    if (!edgeUv.has(u)) edgeUv.set(u, addUv((uvs[p[1] * 2] + uvs[q[1] * 2]) / 2, (uvs[p[1] * 2 + 1] + uvs[q[1] * 2 + 1]) / 2));
    return [edgePoint.get(k), edgeUv.get(u)];
  };

  // Splits big faces into four, with the new points placed on a smooth curve
  // through the old ones (PN interpolation), so skulls, necks and arms get a
  // round outline. Neighbours of a split face are re-cut to match: no cracks.
  function refine(faces, wanted) {
    smoothFaces = smoothFaces.concat(faces);
    const chosen = new Set(faces.filter((f) => f.length === 4 && wanted(f)));
    const split = new Set();
    for (const f of chosen) f.forEach(([v], i) => split.add(key(v, f[(i + 1) % 4][0])));
    const result = [];
    for (const f of faces) {
      if (chosen.has(f)) {
        const mids = f.map((p, i) => middle(p, f[(i + 1) % 4]));
        const centre = [addPoint({ patch: f.map(([v]) => v) }), addUv(f.reduce((s, [, t]) => s + uvs[t * 2] / 4, 0), f.reduce((s, [, t]) => s + uvs[t * 2 + 1] / 4, 0))];
        f.forEach((p, i) => result.push([p, mids[i], centre, mids[(i + 3) % 4]]));
        continue;
      }
      const outline = [];
      let first = -1;
      f.forEach((p, i) => {
        const q = f[(i + 1) % f.length];
        outline.push(p);
        if (split.has(key(p[0], q[0]))) {
          if (first < 0) first = outline.length;
          outline.push(middle(p, q));
        }
      });
      if (first < 0) result.push(f);
      else for (let i = 1; i < outline.length - 1; i += 1) result.push([0, i, i + 1].map((k) => outline[(first + k) % outline.length]));
    }
    base.uvs = Float64Array.from(uvs);
    return result;
  }

  // Cuts triangles (lists of three point ids) along value(v) = 0 and returns
  // both sides. New points sit exactly on the cut.
  function cut(triangles, value) {
    const cuts = new Map();
    const at = (a, b) => {
      const k = key(a, b);
      if (!cuts.has(k)) {
        const [i, j] = a < b ? [a, b] : [b, a];
        cuts.set(k, addPoint({ line: [i, j], t: value(i) / (value(i) - value(j)) }));
      }
      return cuts.get(k);
    };
    const sides = { inside: [], outside: [] };
    const fan = (list, shape) => { for (let i = 2; i < shape.length; i += 1) list.push([shape[0], shape[i - 1], shape[i]]); };
    for (const tri of triangles) {
      const at3 = tri.map(value);
      if (at3.every((d) => d >= 0)) { sides.inside.push(tri); continue; }
      if (at3.every((d) => d <= 0)) { sides.outside.push(tri); continue; }
      const keep = [];
      const drop = [];
      tri.forEach((v, i) => {
        const [a, b] = [at3[i], at3[(i + 1) % 3]];
        if (a >= 0) keep.push(v);
        if (a <= 0) drop.push(v);
        if (a * b < 0) {
          const m = at(v, tri[(i + 1) % 3]);
          keep.push(m);
          drop.push(m);
        }
      });
      fan(sides.inside, keep);
      fan(sides.outside, drop);
    }
    return sides;
  }

  // Adds the new points to one body shape.
  function extend(shape) {
    const normals = vertexNormals(shape, smoothFaces);
    const out = new Float64Array((start + made.length) * 3);
    out.set(shape.subarray(0, start * 3));
    const P = (v) => [out[v * 3], out[v * 3 + 1], out[v * 3 + 2]];
    const curved = (a, b) => {
      const [pa, pb] = [P(a), P(b)];
      const d = pb.map((x, k) => x - pa[k]);
      const [na, nb] = [a, b].map((v) => [normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]]);
      const wa = d[0] * na[0] + d[1] * na[1] + d[2] * na[2];
      const wb = -(d[0] * nb[0] + d[1] * nb[1] + d[2] * nb[2]);
      return pa.map((x, k) => (x + pb[k]) / 2 - (wa * na[k] + wb * nb[k]) / 8);
    };
    made.forEach((how, i) => {
      let p;
      if (how.curve) p = curved(...how.curve);
      else if (how.line) {
        const [a, b] = how.line.map(P);
        p = a.map((x, k) => x + (b[k] - x) * how.t);
      } else {
        const mids = how.patch.map((v, k) => curved(v, how.patch[(k + 1) % 4]));
        p = [0, 1, 2].map((k) => mids.reduce((s, m) => s + m[k], 0) / 2 - how.patch.reduce((s, v) => s + P(v)[k], 0) / 4);
      }
      out.set(p, (start + i) * 3);
    });
    return out;
  }

  // [[parent, share], ...] of a new point (null for an original one).
  const parentsOf = (v) => {
    if (v < start) return null;
    const how = made[v - start];
    if (how.line) return [[how.line[0], 1 - how.t], [how.line[1], how.t]];
    const from = how.curve ?? how.patch;
    return from.map((p) => [p, 1 / from.length]);
  };
  // Shares anything stored per original point with the new points.
  const blend = (value) => {
    const seen = new Map();
    const get = (v) => {
      if (!seen.has(v)) {
        const from = parentsOf(v);
        seen.set(v, from ? from.reduce((s, [p, k]) => s + get(p) * k, 0) : value(v));
      }
      return seen.get(v);
    };
    return get;
  };
  return { refine, cut, extend, blend, parentsOf, count: () => start + made.length, start };
}
