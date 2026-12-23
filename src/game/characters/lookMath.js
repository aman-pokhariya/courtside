// Small, fast helpers for the legend look painters: hash noise, smooth steps
// and colour maths. No three.js and no DOM, so they also run in node tests.

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;

export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function gauss(distance, sigma) {
  const k = distance / sigma;
  return Math.exp(-0.5 * k * k);
}

// 32-bit integer hash of a lattice point -> [0, 1)
export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function hash2(x, y) {
  return hash3(x, y, 7919);
}

// Smooth value noise in 3D, range [0, 1).
export function noise3(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const a = lerp(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u);
  const b = lerp(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u);
  const c = lerp(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u);
  const d = lerp(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u);
  return lerp(lerp(a, b, v), lerp(c, d, v), w);
}

export function fbm3(x, y, z, octaves = 3) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise3(x * f, y * f, z * f) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

export function noise2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}

// Jittered "dots" (one random point per lattice cell): returns 0..1 coverage of
// a round dot of the given radius (as a share of the cell). Used for stubble
// and buzz-cut hair follicles in 3D, so dots are continuous across UV seams.
export function dots3(x, y, z, radius = 0.32) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const h = hash3(xi, yi, zi);
  const ox = 0.25 + 0.5 * hash3(xi, yi, zi + 101);
  const oy = 0.25 + 0.5 * hash3(xi, yi + 57, zi);
  const oz = 0.25 + 0.5 * hash3(xi + 31, yi, zi);
  const dx = x - xi - ox;
  const dy = y - yi - oy;
  const dz = z - zi - oz;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const r = radius * (0.7 + 0.6 * h);
  return clamp01((r - d) / (r * 0.45));
}

export function hexToRgb(hex) {
  const value = String(hex ?? '#000000').replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function luminance(r, g, b) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function scaleRgb(c, k) {
  return [c[0] * k, c[1] * k, c[2] * k];
}
