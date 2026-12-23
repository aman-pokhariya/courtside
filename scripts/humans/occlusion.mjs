// Ambient occlusion: how much open air each point of the body sees. Rays go
// out in 80 directions over the skin; the share that escapes is stored per
// point, so nostrils, ears, eye corners and the lip line darken by themselves.
function buildTree(positions, triangles) {
  const count = triangles.length / 3;
  const order = Int32Array.from({ length: count }, (_, i) => i);
  const centre = new Float32Array(count * 3);
  for (let t = 0; t < count; t += 1) for (let k = 0; k < 3; k += 1) centre[t * 3 + k] = (positions[triangles[t * 3] * 3 + k] + positions[triangles[t * 3 + 1] * 3 + k] + positions[triangles[t * 3 + 2] * 3 + k]) / 3;
  const nodes = [];
  const build = (from, to) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i += 1) for (let c = 0; c < 3; c += 1) for (let k = 0; k < 3; k += 1) {
      const v = positions[triangles[order[i] * 3 + c] * 3 + k];
      if (v < lo[k]) lo[k] = v;
      if (v > hi[k]) hi[k] = v;
    }
    const id = nodes.length;
    const node = { lo, hi, from, to, left: -1, right: -1 };
    nodes.push(node);
    if (to - from > 6) {
      const size = hi.map((h, k) => h - lo[k]);
      const axis = size.indexOf(Math.max(...size));
      const part = Array.from(order.subarray(from, to)).sort((a, b) => centre[a * 3 + axis] - centre[b * 3 + axis]);
      order.set(part, from);
      const middle = (from + to) >> 1;
      node.left = build(from, middle);
      node.right = build(middle, to);
    }
    return id;
  };
  build(0, count);
  return { nodes, order };
}

export function ambientOcclusion(positions, normals, triangles, points, { rays = 80, reach = 0.12 } = {}) {
  const { nodes, order } = buildTree(positions, triangles);
  const blocked = (ox, oy, oz, dx, dy, dz) => {
    const inv = [1 / dx, 1 / dy, 1 / dz];
    const o = [ox, oy, oz];
    const stack = [0];
    while (stack.length) {
      const node = nodes[stack.pop()];
      let near = 0;
      let far = reach;
      for (let k = 0; k < 3; k += 1) {
        let a = (node.lo[k] - o[k]) * inv[k];
        let b = (node.hi[k] - o[k]) * inv[k];
        if (a > b) [a, b] = [b, a];
        near = Math.max(near, a);
        far = Math.min(far, b);
      }
      if (near > far) continue;
      if (node.left >= 0) {
        stack.push(node.left, node.right);
        continue;
      }
      for (let i = node.from; i < node.to; i += 1) {
        const t = order[i] * 3;
        const [a, b, c] = [triangles[t] * 3, triangles[t + 1] * 3, triangles[t + 2] * 3];
        const e1x = positions[b] - positions[a]; const e1y = positions[b + 1] - positions[a + 1]; const e1z = positions[b + 2] - positions[a + 2];
        const e2x = positions[c] - positions[a]; const e2y = positions[c + 1] - positions[a + 1]; const e2z = positions[c + 2] - positions[a + 2];
        const px = dy * e2z - dz * e2y; const py = dz * e2x - dx * e2z; const pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-14) continue;
        const tx = ox - positions[a]; const ty = oy - positions[a + 1]; const tz = oz - positions[a + 2];
        const u = (tx * px + ty * py + tz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y; const qy = tz * e1x - tx * e1z; const qz = tx * e1y - ty * e1x;
        const v = (dx * qx + dy * qy + dz * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const hit = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (hit > 1e-5 && hit < reach) return true;
      }
    }
    return false;
  };
  const out = new Float32Array(points.length);
  const golden = Math.PI * (3 - Math.sqrt(5));
  points.forEach((v, n) => {
    const [nx, ny, nz] = [normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]];
    const side = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let tx = side[1] * nz - side[2] * ny; let ty = side[2] * nx - side[0] * nz; let tz = side[0] * ny - side[1] * nx;
    const l = Math.hypot(tx, ty, tz) || 1;
    tx /= l; ty /= l; tz /= l;
    const bx = ny * tz - nz * ty; const by = nz * tx - nx * tz; const bz = nx * ty - ny * tx;
    const o = [positions[v * 3] + nx * 0.0006, positions[v * 3 + 1] + ny * 0.0006, positions[v * 3 + 2] + nz * 0.0006];
    let open = 0;
    for (let r = 0; r < rays; r += 1) {
      const radius = Math.sqrt((r + 0.5) / rays); // more rays straight out (cosine weighted)
      const turn = r * golden + n;
      const [a, b] = [radius * Math.cos(turn), radius * Math.sin(turn)];
      const c = Math.sqrt(1 - radius * radius);
      if (!blocked(o[0], o[1], o[2], tx * a + bx * b + nx * c, ty * a + by * b + ny * c, tz * a + bz * b + nz * c)) open += 1;
    }
    out[n] = open / rays;
  });
  return out;
}
