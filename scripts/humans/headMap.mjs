// The neutral head as pictures: for every pixel of the head texture, where on
// the head it is (millimetres: x to the player's left, y up from the eye line,
// z forward) and which way the skin faces there. Hairlines, beards and brows
// are drawn with these, once, and fit every legend because all legends share
// the same faces and UVs.
import { morph } from './makehuman.mjs';

export const HEAD_UV = [0.638, 0.18, 0.997, 0.854]; // the head's window in the MakeHuman UV map
export const NEUTRAL = {
  'macrodetails/african-male-young': 0.6, 'macrodetails/caucasian-male-young': 0.4,
  'macrodetails/universal-male-young-averagemuscle-averageweight': 0.5, 'macrodetails/universal-male-young-maxmuscle-averageweight': 0.5,
};

// The faces of the head: everything connected (in the UV map) to the nose.
export function headFaces(base) {
  const parent = new Map();
  const find = (a) => {
    let r = a;
    while (parent.get(r) !== r) r = parent.get(r);
    parent.set(a, r);
    return r;
  };
  for (const face of base.groups.body) for (const [, t] of face) if (!parent.has(t)) parent.set(t, t);
  for (const face of base.groups.body) for (const [, t] of face) parent.set(find(t), find(face[0][1]));
  const nose = [...parent.keys()].reduce((best, t) => {
    const d = Math.hypot(base.uvs[t * 2] - 0.873, base.uvs[t * 2 + 1] - 0.517);
    return d < best[0] ? [d, t] : best;
  }, [9, 0])[1];
  const island = find(nose);
  return base.groups.body.filter((face) => find(face[0][1]) === island);
}

export function neutralHead(base, rig, data) {
  const shape = morph(base, data, NEUTRAL);
  const eyeY = rig.cube(shape, 'joint-l-eye')[1];
  const mm = new Float32Array(shape.length);
  for (let i = 0; i < shape.length; i += 3) {
    mm[i] = shape[i] * 1000;
    mm[i + 1] = (shape[i + 1] - eyeY) * 1000;
    mm[i + 2] = shape[i + 2] * 1000;
  }
  return { mm, faces: headFaces(base) };
}

export function vertexNormals(positions, faces) {
  const normals = new Float32Array(positions.length);
  for (const face of faces) {
    const [a, b, c, d] = face.map(([v]) => v * 3);
    const e = d ?? c;
    const u = [0, 1, 2].map((k) => positions[c + k] - positions[a + k]);
    const w = [0, 1, 2].map((k) => positions[e + k] - positions[b + k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    for (const [v] of face) for (let k = 0; k < 3; k += 1) normals[v * 3 + k] += n[k];
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    for (let k = 0; k < 3; k += 1) normals[i + k] /= l;
  }
  return normals;
}

// Paints per-vertex values (size numbers each) into the head texture.
export function rasterise(base, faces, values, size, width, height, window = HEAD_UV) {
  const out = new Float32Array(width * height * size);
  const covered = new Uint8Array(width * height);
  const [u0, v0, u1, v1] = window;
  const X = (t) => ((base.uvs[t * 2] - u0) / (u1 - u0)) * width - 0.5;
  const Y = (t) => ((base.uvs[t * 2 + 1] - v0) / (v1 - v0)) * height - 0.5;
  for (const face of faces) {
    for (let k = 2; k < face.length; k += 1) {
      const tri = [face[0], face[k - 1], face[k]];
      const [ax, bx, cx] = tri.map(([, t]) => X(t));
      const [ay, by, cy] = tri.map(([, t]) => Y(t));
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const [x0, x1] = [Math.max(0, Math.floor(Math.min(ax, bx, cx))), Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)))];
      const [y0, y1] = [Math.max(0, Math.floor(Math.min(ay, by, cy))), Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)))];
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1; x += 1) {
          const wa = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area;
          const wb = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area;
          const wc = 1 - wa - wb;
          if (wa < -0.001 || wb < -0.001 || wc < -0.001) continue;
          const i = y * width + x;
          covered[i] = 1;
          for (let n = 0; n < size; n += 1) out[i * size + n] = wa * values[tri[0][0] * size + n] + wb * values[tri[1][0] * size + n] + wc * values[tri[2][0] * size + n];
        }
      }
    }
  }
  return { data: out, covered };
}
