// Where hair, beard, brows and lips sit on the neutral head (see headMap.mjs):
// x = millimetres to the side, y = up from the eye line, z = forward.
import { clamp01, noise3, smoothstep } from '../../src/game/characters/lookMath.js';

const AXIS_Z = 55; // vertical axis through the middle of the skull
// 0 = straight ahead, 90 = over the ear, 180 = back of the head (degrees).
export const around = (x, z) => (Math.abs(Math.atan2(x, z - AXIS_Z)) * 180) / Math.PI;

function curve(points, t) {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    if (t <= points[i][0]) {
      const k = (t - points[i - 1][0]) / (points[i][0] - points[i - 1][0]);
      return points[i - 1][1] + (points[i][1] - points[i - 1][1]) * k * k * (3 - 2 * k);
    }
  }
  return points[points.length - 1][1];
}

// Height of the hairline all the way round.
const HAIRLINE = [[0, 73], [14, 74], [28, 72], [38, 66], [44, 54], [49, 36], [54, 14], [60, -6], [66, -24], [84, -24], [98, -16], [108, -30], [124, -54], [150, -66], [180, -70]];
export function hairlineAt(angle, { front = 0, temples = 0, nape = 0 } = {}) {
  let y = curve(HAIRLINE, angle);
  y += front * smoothstep(50, 34, angle);
  y += temples * Math.exp(-(((angle - 37) / 11) ** 2)); // receding corners
  y += nape * smoothstep(110, 140, angle);
  return y;
}

// 0..1: is this point of the scalp inside the hairline? edge = softness in mm.
export function scalp(x, y, z, line = {}, edge = 3) {
  const wobble = (noise3(x * 0.9 + 40, y * 0.9, z * 0.9) - 0.5) * 3 + (noise3(x * 0.25, y * 0.25 + 9, z * 0.25) - 0.5) * 4;
  const h = hairlineAt(around(x, z), line) + wobble;
  return smoothstep(h - edge, h + edge, y);
}

// ---- facial hair ----------------------------------------------------------
const CHEEK = [[0, -56], [12, -57], [19, -60], [27, -65], [36, -62], [50, -50], [62, -36], [70, -20], [82, -14], [96, -18]];
const JAW = [[0, -126], [30, -118], [48, -104], [62, -94], [74, -82], [88, -66], [100, -50]];
const soft = (x, y, z, scale, amount) => (noise3(x * scale, y * scale, z * scale) - 0.5) * amount;

function moustache(x, y, z, { thin = 0 } = {}) {
  const ax = Math.abs(x);
  const n = soft(x, y, z, 1.4, 1.6);
  const top = -56.5 - thin * 2.2 - 0.045 * ax;
  const bottom = -62.6 - 0.2 * Math.max(0, ax - 9) - 0.01 * ax * ax;
  const band = smoothstep(top + 0.8, top - 1.4, y + n) * smoothstep(bottom - 1.2, bottom + 0.8, y + n);
  const reach = smoothstep(31, 25, ax + n) * (1 - 0.55 * smoothstep(2.6, 0, ax)); // thinner in the little groove under the nose
  return band * reach * smoothstep(120, 135, z);
}

// styles: stubble, light-beard, full-beard, goatee, mustache, thin-mustache
export function facialHair(x, y, z, style) {
  if (!style || style === 'none') return 0;
  const angle = around(x, z);
  const ax = Math.abs(x);
  if (angle > 101 || y > 0) return 0;
  const n = soft(x, y, z, 0.8, 5);
  const lip = moustache(x, y, z, { thin: style === 'thin-mustache' ? 1 : 0 });
  // chin patch, the strip down from the mouth corners and the soul patch
  const chin = smoothstep(27, 18, Math.hypot(ax * 0.95, (y + 110) * 1.05) + n * 0.5) * smoothstep(100, 118, z);
  const soul = smoothstep(7, 4, ax + n * 0.3) * smoothstep(-97, -94, y) * smoothstep(-84.5, -87, y) * smoothstep(120, 140, z);
  const strip = 30.5 - 12 * smoothstep(-80, -108, y); // bends in toward the chin
  const side = smoothstep(6.4, 3.4, Math.abs(ax - strip) + n * 0.25) * smoothstep(-112, -104, y) * smoothstep(-60, -66, y) * smoothstep(110, 125, z);
  if (style === 'thin-mustache') return clamp01(Math.max(lip * 0.9, chin * 0.0));
  if (style === 'mustache') return clamp01(lip);
  if (style === 'goatee') return clamp01(Math.max(lip * 0.95, chin, side * 0.85, soul * 0.8));
  // the whole beard: under the cheek line, above the neck line
  const cheek = curve(CHEEK, angle) + n * 0.8;
  const neck = curve(JAW, angle) + n * 0.6;
  const mouth = smoothstep(1.0, 1.25, Math.hypot(ax / 27, (y + 73.5) / 12.5)); // stay off the lips
  let area = smoothstep(cheek + 3, cheek - 8, y) * mouth;
  area *= angle < 30 ? smoothstep(96, 112, z) : smoothstep(neck - 5, neck + 3, y);
  if (style === 'light-beard') {
    const lower = 0.35 + 0.65 * Math.max(smoothstep(-84, -100, y), smoothstep(50, 66, angle));
    return clamp01(Math.max(area * lower, lip * 0.8, chin * 0.95, soul * 0.7));
  }
  return clamp01(Math.max(area, lip, soul * 0.9));
}

// ---- eyebrows ---------------------------------------------------------------
// Centre line and half thickness (mm) from the inner end (t = 0) to the tail.
export function browPoint(t, { lift = 0, arch = 0, inner = 0, length = 0, thickness = 1 } = {}) {
  const x = 11.5 - inner + (44 + length) * t;
  const y = 14.6 + lift + (4.4 + arch) * Math.sin(Math.min(1, t / 0.68) * Math.PI * 0.5) - (6.6 + arch) * smoothstep(0.62, 1.06, t);
  const half = thickness * (t < 0.12 ? 2.6 + 11 * t : 3.9 - 2.5 * smoothstep(0.4, 1, t));
  return { x, y, half };
}
