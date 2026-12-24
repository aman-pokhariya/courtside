// Hair, caps and beanies: one small grid of points that is laid over every
// skull and shaped differently for each style. Millimetres from the eye line
// (x to the person's left, y up, z forward).
import { lerp, smoothstep } from '../../../src/game/characters/lookMath.js';
import { hairlineAt } from '../faceZones.mjs';
import { skull } from '../headwear.mjs';
import { loadTarget } from '../makehuman.mjs';

const ANGLES = [0, 24, 46, 62, 90, 130, 180, 230, 270, 298, 314, 336]; // around the head, 0 = the face
const ROWS = 6; // from the crown down to the rim
export const HAIR_POINTS = 1 + ANGLES.length * ROWS + 8;
export const isHat = (style) => style === 'cap' || style === 'beanie';

// top, side: thickness; rim: thickness at the edge; line: moves the hairline;
// down: how far below the eye line it hangs; extra: ponytail, bun or cap brim
const STYLES = {
  buzz: { top: 5, side: 3.5, rim: 0.5 },
  short: { top: 17, side: 8, rim: 2, quiff: 7 },
  fringe: { top: 18, side: 11, rim: 6, line: { front: -26, temples: -14 } },
  thin: { top: 5, side: 7, rim: 1, line: { front: 24, temples: 10 } },
  bald: { top: -45, side: -45, rim: -45 }, // deep inside the head
  curls: { top: 30, side: 24, rim: 12, line: { front: -6 }, bumpy: 7 },
  afro: { top: 52, side: 50, rim: 26, line: { front: 4, nape: -10 }, bumpy: 5 },
  bob: { top: 17, side: 17, rim: 5, down: -78, curl: 1 },
  long: { top: 14, side: 14, rim: 3, down: -235, long: true },
  pony: { top: 8, side: 6, rim: 1, extra: 'tail' },
  bun: { top: 9, side: 7, rim: 1, extra: 'bun' },
  cap: { top: 17, side: 9, rim: 7, hat: [44, 34, 22], extra: 'brim' },
  beanie: { top: 27, side: 13, rim: 11, hat: [40, 2, -16] },
};

// skin: this person's points; faces: of the head; eyeY: height of the eyes
export function hairPoints({ skin, faces, data, eyeY, top, style, seed }) {
  const size = (top - eyeY) / 0.118; // a child's head is smaller
  const mm = Float64Array.from(skin, (v, i) => ((v - (i % 3 === 1 ? eyeY : 0)) * 1000) / size);
  const ears = new Map();
  for (const side of ['l', 'r']) {
    const { index, delta } = loadTarget(data, `ears/${side}-ear-trans-up`);
    index.forEach((v, i) => ears.set(v, Math.hypot(delta[i * 3], delta[i * 3 + 1], delta[i * 3 + 2]) * 50));
  }
  const head = skull(mm, faces, (v) => (ears.get(v) ?? 0) > 0.97);
  const centre = [0, 22, 42];
  const look = STYLES[style];
  const direction = (angle, up) => [Math.cos(up) * Math.sin(angle), Math.sin(up), Math.cos(up) * Math.cos(angle)];
  const surface = (angle, up, gap) => {
    const d = direction(angle, up);
    const r = head.radius(centre, d) + gap;
    return centre.map((c, k) => c + d[k] * r);
  };
  const bump = (c, j) => (look.bumpy ? Math.sin(c * 5.1 + j * 2.7 + seed) * look.bumpy : 0);
  const points = [surface(0, Math.PI / 2, look.top)];
  for (let j = 1; j <= ROWS; j += 1) {
    ANGLES.forEach((degrees, c) => {
      const angle = (degrees * Math.PI) / 180;
      const round = degrees > 180 ? 360 - degrees : degrees;
      const rim = look.hat ? lerp(look.hat[0], round < 90 ? look.hat[1] : look.hat[2], round < 90 ? smoothstep(0, 90, round) : smoothstep(90, 180, round)) : hairlineAt(round, look.line);
      let up = Math.PI / 2; // go down from the crown until the hairline
      while (up > -1.2 && surface(angle, up, 0)[1] > rim) up -= 0.01;
      const hanging = look.down !== undefined && round > 55;
      const onHead = hanging ? 4 : ROWS;
      const share = Math.min(1, j / onHead);
      let p = surface(angle, lerp(Math.PI / 2, hanging ? Math.max(up, -0.05) : up, share ** 0.92), 0);
      const side = smoothstep(0.35, 0.8, share);
      let gap = lerp(look.top, look.side, side);
      gap = lerp(gap, look.rim, hanging ? 0 : smoothstep(0.78, 1, share));
      if (look.quiff && round < 40) gap += look.quiff * smoothstep(0.5, 0.8, share) * smoothstep(1, 0.88, share);
      p = surface(angle, lerp(Math.PI / 2, hanging ? Math.max(up, -0.05) : up, share ** 0.92), gap + bump(c, j));
      if (hanging && j > onHead) {
        const t = (j - onHead) / (ROWS - onHead);
        const out = look.long ? lerp(1, 1.06, t) : lerp(1.04, look.curl ? 0.93 : 1, t);
        // Long hair falls in front of the shoulders at the sides and behind them at the back.
        const forward = look.long ? lerp(0, round < 100 ? 26 : -22, t) : 0;
        p = [p[0] * out, lerp(p[1], look.down + (round < 100 ? 22 : 0), t), centre[2] + (p[2] - centre[2]) * out + forward];
      }
      points.push(p);
    });
  }
  // Eight more points for a ponytail, a bun or the brim of a cap.
  const box = (centres) => centres.flatMap(([x, y, z, w, h, d]) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [x + a * w, y + b * h, z + (d ?? 0) * b]));
  const back = surface(Math.PI, 0.45, 0);
  if (look.extra === 'tail') points.push(...box([[0, back[1], back[2] - 4, 15, 13], [0, back[1] - 150, back[2] - 34, 13, 5, 14]]));
  else if (look.extra === 'bun') points.push(...box([[0, back[1] + 26, back[2] + 12, 27, 24, 6], [0, back[1] + 18, back[2] - 40, 21, 19, 5]]));
  else if (look.extra === 'brim') {
    const front = surface(0, Math.atan2(look.hat[0] - centre[1], 90), 4);
    points.push(...box([[0, look.hat[0] + 5, front[2] - 22, 66, 4], [0, look.hat[0] - 10, front[2] + 64, 44, 2.5]]));
  } else points.push(...box([[0, 20, 40, 1, 1], [0, 20, 38, 1, 1]])); // inside the head
  return points.map(([x, y, z]) => [(x * size) / 1000, eyeY + (y * size) / 1000, (z * size) / 1000]);
}

// How much every point follows the head (the ends of long hair lie on the chest).
export function hairFollows(style, i) {
  const row = i === 0 || i > ANGLES.length * ROWS ? 0 : Math.ceil(i / ANGLES.length);
  return style === 'long' ? [1, 1, 1, 1, 1, 0.7, 0.35][row] : 1;
}

export function hairTriangles(level) {
  const columns = [ANGLES.map((_, i) => i), [0, 2, 4, 6, 8, 10], [0, 3, 6, 9]][level];
  const rows = [[1, 2, 3, 4, 5, 6], [2, 4, 6], [3, 6]][level];
  const id = (row, column) => 1 + (row - 1) * ANGLES.length + column;
  const out = [];
  columns.forEach((a, n) => {
    const b = columns[(n + 1) % columns.length];
    out.push([0, id(rows[0], a), id(rows[0], b)]);
    rows.slice(1).forEach((row, k) => {
      out.push([id(rows[k], a), id(row, a), id(rows[k], b)], [id(rows[k], b), id(row, a), id(row, b)]);
    });
  });
  if (level < 2) {
    const e = 1 + ANGLES.length * ROWS;
    for (let i = 0; i < 4; i += 1) { const k = (i + 1) % 4; out.push([e + i, e + k, e + 4 + i], [e + k, e + 4 + k, e + 4 + i]); }
    out.push([e, e + 2, e + 1], [e, e + 3, e + 2], [e + 4, e + 5, e + 6], [e + 4, e + 6, e + 7]);
  }
  return out;
}
