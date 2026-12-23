// Things that sit on the head and need their own geometry: headbands,
// cornrows and long hair. Everything is measured on the
// legend's own skull (rays shot outward from the middle of the head), in
// millimetres from the eye line, and stored in the legend's .bin file.
import { smoothstep } from '../../src/game/characters/lookMath.js';

const lerp = (a, b, t) => a + (b - a) * t;
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

// mm: positions (millimetres), faces: head faces, isEar(v): true for ear points
export function skull(mm, faces, isEar) {
  const triangles = { skin: [], ear: [] };
  for (const f of faces) for (let k = 2; k < f.length; k += 1) {
    const tri = [f[0][0], f[k - 1][0], f[k][0]];
    triangles[tri.some(isEar) ? 'ear' : 'skin'].push(tri.flatMap((v) => [mm[v * 3], mm[v * 3 + 1], mm[v * 3 + 2]]));
  }
  // Furthest hit of a ray, or null.
  const hit = (list, o, d) => {
    let best = null;
    for (const t of list) {
      const e1 = [t[3] - t[0], t[4] - t[1], t[5] - t[2]];
      const e2 = [t[6] - t[0], t[7] - t[1], t[8] - t[2]];
      const p = cross(d, e2);
      const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
      if (Math.abs(det) < 1e-9) continue;
      const s = [o[0] - t[0], o[1] - t[1], o[2] - t[2]];
      const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(s, e1);
      const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
      if (v < 0 || u + v > 1) continue;
      const far = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det;
      if (far > 0 && (!best || far > best.far)) best = { far, normal: unit(cross(e1, e2)) };
    }
    return best;
  };
  return { radius: (o, d, withEars = false) => {
    const skin = hit(triangles.skin, o, d);
    const ear = withEars ? hit(triangles.ear, o, d) : null;
    return Math.max(skin?.far ?? 0, ear?.far ?? 0);
  }, hit: (o, d) => hit(triangles.skin, o, d) };
}

function smoothRing(values, rounds) {
  let ring = values;
  for (let n = 0; n < rounds; n += 1) ring = ring.map((v, i) => (ring[(i + ring.length - 1) % ring.length] + 2 * v + ring[(i + 1) % ring.length]) / 4);
  return ring;
}

function grid(rows, columns, closed, at) {
  const position = [];
  const uv = [];
  const index = [];
  const width = columns + 1;
  for (let j = 0; j <= rows; j += 1) for (let i = 0; i <= columns; i += 1) {
    const p = at(i / columns, j / rows, i, j);
    position.push(...p.slice(0, 3));
    uv.push(p[3] ?? i / columns, p[4] ?? j / rows);
  }
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < columns; i += 1) {
    const a = j * width + i;
    index.push(a, a + width, a + 1, a + 1, a + width, a + width + 1);
  }
  return { position, uv, index, seam: closed ? width : 0 };
}

// A 5 cm terry headband: follows the skull, bridges its hollows, soft edges.
export function headband(head, { y = 56, tilt = 26, height = 44, lift = 2.8 }) {
  const around = 96;
  const across = 12;
  const spread = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t); // rows closer together at the edges, where it curves
  const rows = Array.from({ length: across + 1 }, (_, j) => {
    const k = spread(j / across); // 0 = top edge .. 1 = bottom edge
    const radii = Array.from({ length: around }, (_, i) => {
      const a = (i / around) * Math.PI * 2;
      const middle = y - tilt * (1 - Math.cos(a)) / 2;
      const h = middle + height * (0.5 - k);
      return head.radius([0, h, 45], [Math.sin(a), 0, Math.cos(a)]);
    });
    return smoothRing(radii, 6).map((r, i) => Math.max(r, radii[i]));
  });
  return grid(across, around, true, (u, share, i, j) => {
    const v = spread(share);
    const a = u * Math.PI * 2;
    const middle = y - tilt * (1 - Math.cos(a)) / 2;
    const round = Math.sqrt(1 - Math.abs(2 * v - 1) ** 5); // pillowy in the middle, rolled in at the edges
    const r = rows[j][i % around] + lift * 0.3 + (lift * 0.7 + 1.9) * round;
    return [Math.sin(a) * r, middle + height * (0.5 - v), 45 + Math.cos(a) * r, u * 6, v];
  });
}

// Braids running from the forehead over the top to the neck. Under the
// headband (if there is one) they are pressed flat.
export function cornrows(head, { rows = 13, width = 6.2, tail = 48, front = 34 }, band) {
  const pressed = ([x, y, z]) => {
    if (!band) return 0;
    const middle = band.y - band.tilt * (1 - Math.cos(Math.atan2(x, z - 45))) / 2;
    return smoothstep(band.height / 2 + 5, band.height / 2, Math.abs(y - middle));
  };
  const parts = { position: [], uv: [], index: [] };
  const centre = [0, 8, 40];
  for (let r = 0; r < rows; r += 1) {
    const side = (r / (rows - 1)) * 2 - 1;
    const alpha = side * 1.16;
    // the outer rows start lower, behind the temples
    const from = lerp((front * Math.PI) / 180, 0.86, Math.abs(side) ** 2.4);
    const to = lerp(3.62, 3.3, Math.abs(side) ** 1.5);
    const path = [];
    for (let i = 0; i <= 44; i += 1) {
      const phi = lerp(from, to, i / 44);
      const d = [Math.sin(alpha), Math.cos(alpha) * Math.sin(phi), Math.cos(alpha) * Math.cos(phi)];
      const h = head.hit(centre, d);
      if (!h) continue;
      const p = add(centre, d, h.far);
      path.push({ p, n: unit(add(h.normal, d, 1.2)) });
    }
    if (path.length < 6) continue;
    // loose ends hanging down the neck
    const last = path[path.length - 1];
    const back = unit([last.n[0] * 0.5, 0, -1]);
    for (let i = 1; i <= 7; i += 1) path.push({ p: add(add(last.p, [last.p[0] * -0.0016 * i, -1, 0], (tail / 7) * i), back, 5 * Math.sin((i / 7) * 2)), n: back });
    const start = parts.position.length / 3;
    const ring = 8;
    let along = 0;
    path.forEach((point, i) => {
      const a = path[Math.max(0, i - 1)].p;
      const b = path[Math.min(path.length - 1, i + 1)].p;
      if (i) along += Math.hypot(...add(point.p, path[i - 1].p, -1));
      const forward = unit(add(b, a, -1));
      const across = unit(cross(forward, point.n));
      const up = cross(across, forward);
      const t = i / (path.length - 1);
      const size = width * Math.min(1, 0.45 + i * 0.16) * lerp(1, 0.42, smoothstep(0.8, 1, t)) * (1 - 0.72 * pressed(point.p));
      for (let k = 0; k <= ring; k += 1) {
        const q = (k / ring) * Math.PI * 2;
        const [c, s] = [Math.cos(q), Math.sin(q)];
        const off = add(add([0, 0, 0], across, c * size), up, s * size * (s > 0 ? 0.8 : 0.4) + size * 0.2);
        parts.position.push(...add(point.p, off));
        parts.uv.push(k / ring, along / 15); // one braid pattern every 15 mm
      }
    });
    for (let i = 0; i < path.length - 1; i += 1) for (let k = 0; k < ring; k += 1) {
      const a = start + i * (ring + 1) + k;
      parts.index.push(a, a + ring + 1, a + 1, a + 1, a + ring + 1, a + ring + 2);
    }
  }
  return parts;
}

// The outer hull of long, combed hair. u runs around the head, v from the
// crown to the tips. The fourth and fifth numbers of `inner` are not needed:
// the runtime draws this hull in several layers between scalp and outside.
export function longHair(head, look) {
  const around = 120;
  const down = 26;
  const crown = [0, 0, look.crown ?? 22];
  const inner = [];
  const hull = grid(down, around, true, (u, v) => {
    const a = u * Math.PI * 2;
    const angle = Math.abs(a > Math.PI ? a - Math.PI * 2 : a); // 0 front .. PI back
    // where the hair ends, all the way round
    const front = look.fringe + 7 * Math.sin(a * 2 + 0.6);
    const sides = look.sides;
    const end = angle < 0.62 ? front : angle < 1.12 ? lerp(front, sides, smoothstep(0.62, 1.12, angle)) : angle < 1.9 ? sides : lerp(sides, look.back, smoothstep(1.9, 2.5, angle));
    const uneven = 5 * Math.sin(a * 7 + 0.7) + 3.5 * Math.sin(a * 13) + 2 * Math.sin(a * 23 + 2);
    const y = lerp(112, end + uneven * (angle < 0.8 ? 0.8 : 1), v ** 0.9);
    // rays fan out from the middle of the head; below the ears they go level
    const o = [0, Math.min(18, y), 42];
    const up = Math.max(0, Math.min(1, (y - 18) / 94));
    const tilt = Math.asin(up ** 0.8);
    const d = v === 0 ? unit([0, 1, (crown[2] - 42) / 95]) : unit([Math.sin(a) * Math.cos(tilt), Math.sin(tilt), Math.cos(a) * Math.cos(tilt)]);
    const skin = Math.max(20, head.radius(o, d));
    const ears = head.radius(o, d, true);
    const full = look.volume * (0.94 + 0.06 * smoothstep(0, 0.35, v)) * (angle < 0.7 ? lerp(0.86, 1, smoothstep(0.3, 0.7, angle)) : 1);
    const lock = Math.sin(a * 23 + Math.sin(a * 7) * 2) * 0.5 + Math.sin(a * 41 + 1.3) * 0.3; // locks lift differently
    let r = Math.max(skin + full + lock * 2.2 * smoothstep(0.15, 0.8, v), ears > skin + 2 ? ears + 3 : 0);
    if (angle > 2 && y < -40) r = skin + full * 0.9 + 6 * smoothstep(-40, -90, y); // flicks away from the neck
    inner.push(...add(o, d, skin - 1));
    return [...add(o, d, r), u, v];
  });
  return { ...hull, inner };
}
