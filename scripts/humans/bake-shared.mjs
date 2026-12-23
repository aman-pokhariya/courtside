// Pictures every legend shares:
//   node scripts/humans/bake-shared.mjs
//   pores.webp      a 2 cm tile of skin: pore and crease bumps (red, green =
//                   slope, blue = how open the spot is)
//   hair-curls.webp, hair-strands.webp
//                   tiles the hair layers are cut from (red = how far the
//                   hair reaches out there, green and blue = its slope)
//   eye-<name>.webp the front of an eyeball: pupil, iris fibres, white, veins
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash2, noise3, smoothstep } from '../../src/game/characters/lookMath.js';
import { toSrgb, writePictures } from './images.mjs';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/models/humans');
const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

function pores(size = 512) {
  const cells = 34;
  const height = new Float32Array(size * size);
  const wrap = (v, n) => ((v % n) + n) % n;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const [cx, cy] = [(x / size) * cells, (y / size) * cells];
      let first = 9;
      let second = 9;
      let depth = 0;
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) {
        const [gx, gy] = [Math.floor(cx) + i, Math.floor(cy) + j];
        const [hx, hy] = [wrap(gx, cells), wrap(gy, cells)];
        const d = Math.hypot(gx + 0.15 + 0.7 * hash2(hx, hy) - cx, gy + 0.15 + 0.7 * hash2(hy + 91, hx) - cy);
        if (d < first) { second = first; first = d; depth = hash2(hx + 17, hy + 5); } else if (d < second) second = d;
      }
      const pore = Math.exp(-((first / (0.16 + 0.1 * depth)) ** 2)) * (0.35 + 0.65 * depth);
      const crease = smoothstep(0.16, 0, second - first); // fine lines between the pores
      height[y * size + x] = -pore * 1.0 - crease * 0.42;
    }
  }
  const data = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const at = (i, j) => height[wrap(y + j, size) * size + wrap(x + i, size)];
    const nx = (at(-1, 0) - at(1, 0)) * 1.9;
    const ny = (at(0, -1) - at(0, 1)) * 1.9;
    const l = Math.hypot(nx, ny, 1);
    data.set([byte(nx / l / 2 + 0.5), byte(ny / l / 2 + 0.5), byte(1 + at(0, 0) * 0.55)], (y * size + x) * 3);
  }
  return { file: path.join(out, 'pores.webp'), width: size, height: size, data, quality: 88 };
}

const wrapped = (v, n) => ((v % n) + n) % n;
// Smooth noise that repeats after `period` cells.
function tileNoise(x, y, period, seed) {
  const [xi, yi] = [Math.floor(x), Math.floor(y)];
  const s = (t) => t * t * (3 - 2 * t);
  const [u, v] = [s(x - xi), s(y - yi)];
  const h = (i, j) => hash2(wrapped(xi + i, period) + seed * 131, wrapped(yi + j, period) + seed * 57);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
}
function reliefTile(name, size, slope, heightAt) {
  const height = new Float32Array(size * size);
  let lo = Infinity;
  let hi = -Infinity;
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const h = heightAt((x + 0.5) / size, (y + 0.5) / size);
    height[y * size + x] = h;
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  const data = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const at = (i, j) => (height[wrapped(y + j, size) * size + wrapped(x + i, size)] - lo) / (hi - lo);
    const nx = (at(-1, 0) - at(1, 0)) * slope;
    const ny = (at(0, -1) - at(0, 1)) * slope;
    const l = Math.hypot(nx, ny, 1);
    data.set([byte(at(0, 0)), byte(nx / l / 2 + 0.5), byte(ny / l / 2 + 0.5)], (y * size + x) * 3);
  }
  return { file: path.join(out, `hair-${name}.webp`), width: size, height: size, data, quality: 90 };
}
// Tight curls: every cell is one little coil that winds up to its middle.
function curls(size = 512, cells = 15) {
  return reliefTile('curls', size, 2.6, (u, v) => {
    const warp = 0.55;
    const x = (u + (tileNoise(u * 24, v * 24, 24, 3) - 0.5) * warp / cells) * cells;
    const y = (v + (tileNoise(u * 24, v * 24, 24, 4) - 0.5) * warp / cells) * cells;
    let best = -1;
    for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) {
      const [gx, gy] = [Math.floor(x) + i, Math.floor(y) + j];
      const [hx, hy] = [wrapped(gx, cells), wrapped(gy, cells)];
      const [dx, dy] = [x - (gx + 0.2 + 0.6 * hash2(hx, hy)), y - (gy + 0.2 + 0.6 * hash2(hy + 71, hx))];
      const r = Math.hypot(dx, dy) / (0.72 + 0.3 * hash2(hx + 7, hy + 3));
      if (r > 1) continue;
      const wind = hash2(hx + 5, hy) > 0.5 ? 1 : -1;
      const coil = 0.5 + 0.5 * Math.cos(r * 13 - wind * Math.atan2(dy, dx) + hash2(hx, hy + 9) * 6.283);
      best = Math.max(best, (1 - r * r) * (0.62 + 0.38 * hash2(hx + 1, hy + 1)) * (0.7 + 0.3 * coil));
    }
    return Math.max(best, 0.12) + 0.13 * tileNoise(u * 170, v * 170, 170, 8);
  });
}
// Straight hair combed along v: long strands of different lengths.
function strands(size = 512) {
  return reliefTile('strands', size, 1.5, (u, v) => {
    const bend = (tileNoise(u * 5, v * 3, 15, 2) - 0.5) * 0.03;
    const x = u + bend;
    const lock = tileNoise(wrapped(x * 26, 26), v * 2, 26, 5);
    const hair = tileNoise(wrapped(x * 120, 120), v * 3, 120, 6);
    const fine = tileNoise(wrapped(x * 250, 250), v * 5, 250, 7);
    return 0.45 * lock + 0.38 * hair + 0.17 * fine;
  });
}

// One turn of a three-strand braid (u around it, v along it).
function braid(size = 256) {
  return reliefTile('braid', size, 3.2, (u, v) => {
    let best = 0;
    for (const [side, shift] of [[0.13, 0], [0.37, 0.5]]) for (let k = -1; k <= 2; k += 1) {
      // plump strands that cross toward the middle, left and right in turn
      const lean = side < 0.25 ? 1 : -1;
      const du = (u - side) / 0.2;
      const dv = (v - (k + shift) / 2 * 1 - 0.25 - lean * du * 0.12) / 0.27;
      for (const wrapV of [-1, 0, 1]) {
        const d = du * du + (dv + wrapV / 0.27) ** 2;
        if (d < 1) best = Math.max(best, Math.sqrt(1 - d) * (0.8 + 0.2 * tileNoise(wrapped((du * 0.6 + dv * 1.6) * 9, 64), v * 8, 64, 3)));
      }
    }
    return best * 0.85 + 0.15 * tileNoise(u * 60, v * 24, 120, 4);
  });
}

// Texture radius 1 = 75 degrees away from the pupil. The iris is 25 degrees.
const IRIS = 25 / 75;
function eye(name, { ring, inner, outer, fleck }, size = 512) {
  const data = new Uint8Array(size * size * 3);
  const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const [px, py] = [(x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1];
    const r = Math.hypot(px, py);
    const a = Math.atan2(py, px);
    const t = r / IRIS;
    const wave = (n, s, k) => noise3(Math.cos(a) * n + 20, Math.sin(a) * n + 20, r * s + k); // seamless around the pupil
    let colour;
    // fibres: thin rays with darker gaps, a lighter collar around the pupil
    const fibre = 0.45 * wave(26, 9, 1) + 0.35 * wave(58, 14, 5) + 0.2 * wave(9, 5, 9);
    colour = mix(inner, outer, smoothstep(0.42, 0.95, t + (fibre - 0.5) * 0.35));
    colour = mix(colour, fleck, smoothstep(0.52, 0.8, wave(14, 7, 13)) * 0.55 * smoothstep(0.95, 0.5, t));
    colour = colour.map((v) => v * (0.5 + 1.0 * fibre));
    colour = mix(colour, ring, smoothstep(0.8, 0.99, t) * 0.85);
    colour = mix([0.004, 0.003, 0.003], colour, smoothstep(0.33, 0.4, t + (fibre - 0.5) * 0.04));
    // the white: warm, slightly pink toward the corners, a few thin veins
    let white = mix([0.47, 0.435, 0.395], [0.38, 0.26, 0.22], smoothstep(0.42, 0.92, r));
    white = mix(white, [0.33, 0.12, 0.1], smoothstep(0.8, 0.98, r)); // the pink corners
    const vein = smoothstep(0.035, 0, Math.abs(wave(4.5, 3.2, 31) - 0.5)) * smoothstep(0.42, 0.75, r) * wave(3, 2, 41);
    white = mix(white, [0.36, 0.07, 0.055], vein * 0.55);
    white = white.map((v) => v * (0.94 + 0.12 * noise3(px * 9, py * 9, 3)));
    colour = mix(colour, white, smoothstep(0.96, 1.07, t));
    data.set(colour.map((v) => byte(toSrgb(v))), (y * size + x) * 3);
  }
  return { file: path.join(out, `eye-${name}.webp`), width: size, height: size, data, quality: 88 };
}

console.log(writePictures([
  pores(),
  curls(),
  strands(),
  braid(),
  eye('brown', { ring: [0.012, 0.007, 0.005], inner: [0.05, 0.021, 0.009], outer: [0.022, 0.0095, 0.005], fleck: [0.075, 0.033, 0.013] }),
  eye('hazel', { ring: [0.02, 0.018, 0.012], inner: [0.12, 0.058, 0.018], outer: [0.055, 0.048, 0.022], fleck: [0.15, 0.1, 0.035] }),
  eye('blue', { ring: [0.02, 0.035, 0.06], inner: [0.22, 0.24, 0.2], outer: [0.1, 0.2, 0.31], fleck: [0.34, 0.42, 0.45] }),
]));
