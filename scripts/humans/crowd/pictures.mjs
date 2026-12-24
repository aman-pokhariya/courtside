// The two pictures the crowd is painted with:
//   crowd-faces    front and back of every head: skin from the photos, with
//                  eyes, brows and beard. See-through where hair grows, so
//                  the game can fill in anybody's hair colour.
//   crowd-clothes  eight outfits, seen from the front and from behind, with the
//                  arms stretched out. Red = first cloth (shirt), green =
//                  second cloth (trousers), blue = a third colour (prints),
//                  grey = grey, black = bare skin.
import { fbm3, hexToRgb, smoothstep } from '../../../src/game/characters/lookMath.js';
import { browPoint, facialHair, scalp } from '../faceZones.mjs';
import { HEAD_UV, neutralHead, vertexNormals } from '../headMap.mjs';
import { cut, readPng, toLinear, toSrgb } from '../images.mjs';
import { ambientOcclusion } from '../occlusion.mjs';
import { createCanvas, drawTriangles } from './draw.mjs';
import { isHat } from './hair.mjs';

export const FACE = { width: 64, height: 88, left: -92, right: 92, top: 128, bottom: -125 }; // pixels, and the millimetres they show
export const CLOTHES = { width: 256, height: 224, left: -0.53, right: 0.53, top: 0.9, bottom: -0.0275 };
export const OUTFITS = 8;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// ---- faces ------------------------------------------------------------------
export function facePainter({ base, rig, data, photoFolder }) {
  const { mm, faces } = neutralHead(base, rig, data);
  // Every corner of every face gets its own number, because a point on a seam
  // has two places in the photo.
  const corners = [];
  const numbers = new Map();
  const corner = ([v, t]) => {
    const key = `${v}/${t}`;
    if (!numbers.has(key)) { numbers.set(key, corners.length); corners.push([v, t]); }
    return numbers.get(key);
  };
  const triangles = faces.flatMap((face) => face.slice(2).map((c, i) => [corner(face[0]), corner(face[i + 1]), corner(c)]));
  const normals = vertexNormals(mm, faces);
  const headPoints = [...new Set(faces.flat().map(([v]) => v))];
  // The small shapes of the face (nose, eye sockets, lips) are painted in,
  // because the simple mesh has lost them: how the light falls on the real
  // head, compared with a smooth one.
  const near = new Map(headPoints.map((v) => [v, new Set()]));
  for (const face of faces) face.forEach(([v], i) => near.get(v).add(face[(i + 1) % face.length][0]).add(face[(i + face.length - 1) % face.length][0]));
  let smooth = new Map(headPoints.map((v) => [v, [0, 1, 2].map((k) => normals[v * 3 + k])]));
  for (let round = 0; round < 24; round += 1) {
    smooth = new Map(headPoints.map((v) => {
      const sum = [0, 0, 0];
      for (const w of [v, ...near.get(v)]) smooth.get(w).forEach((x, k) => { sum[k] += x; });
      const l = Math.hypot(...sum) || 1;
      return [v, sum.map((x) => x / l)];
    }));
  }
  const LIGHT = [0, 0.8, 0.45];
  const metres = Float64Array.from(mm, (v) => v / 1000);
  const eyes = ['helper-l-eye', 'helper-r-eye'].map((name) => base.groups[name]);
  const solid = Int32Array.from([...faces, ...eyes.flat()].flatMap((f) => f.slice(2).flatMap((c, i) => [f[0][0], f[i + 1][0], c[0]])));
  const open = ambientOcclusion(metres, normals, solid, headPoints, { rays: 60, reach: 0.06 });
  const shade = new Map(headPoints.map((v, i) => {
    const relief = [0, 1, 2].reduce((sum, k) => sum + (normals[v * 3 + k] - smooth.get(v)[k]) * LIGHT[k], 0);
    return [v, (0.42 + 0.58 * open[i]) * clamp01(1 + 0.62 * relief)];
  }));
  const eyeSpots = eyes.map((group) => {
    const ids = [...new Set(group.flat().map(([v]) => v))];
    return { triangles: group.flatMap((f) => f.slice(2).map(([v], i) => [f[0][0], f[i + 1][0], v])), centre: [0, 1].map((k) => ids.reduce((s, v) => s + mm[v * 3 + k], 0) / ids.length) };
  });
  const photos = new Map();
  const photo = (name) => {
    if (!photos.has(name)) {
      const [width, height] = [512, 1024];
      const picture = cut(readPng(`${photoFolder}/${name}.png`), HEAD_UV, width, height);
      photos.set(name, { width, height, picture });
    }
    return photos.get(name);
  };

  // kind: from kinds.mjs. Returns RGBA pixels (front above back), 0..1.
  return function paintFace(kind) {
    const SHARP = 4; // drawn four times as large, then made smaller
    const [W, H] = [FACE.width * SHARP, FACE.height * SHARP];
    const { width, height, picture } = photo(kind.photo);
    const tone = hexToRgb(kind.tone).map((c) => toLinear(c / 255));
    const sample = (t) => {
      const x = Math.max(0, Math.min(width - 1, Math.round(((t[0] - HEAD_UV[0]) / (HEAD_UV[2] - HEAD_UV[0])) * width - 0.5)));
      const y = Math.max(0, Math.min(height - 1, Math.round(((t[1] - HEAD_UV[1]) / (HEAD_UV[3] - HEAD_UV[1])) * height - 0.5)));
      const i = (y * width + x) * 3;
      return [picture[i], picture[i + 1], picture[i + 2]];
    };
    // The colour of the cheeks in the photo: becomes the wanted skin tone.
    const cheek = [0, 0, 0];
    let count = 0;
    for (const [v, t] of corners) {
      const [x, y, z] = [Math.abs(mm[v * 3]), mm[v * 3 + 1], mm[v * 3 + 2]];
      if (z < 95 || y > -14 || y < -48 || x < 24 || x > 56) continue;
      sample([base.uvs[t * 2], base.uvs[t * 2 + 1]]).forEach((c, k) => { cheek[k] += c; });
      count += 1;
    }
    cheek.forEach((c, k) => { cheek[k] = c / count; });
    const covered = !['bald', 'thin'].includes(kind.hair);
    const line = kind.hair === 'thin' ? { front: 24, temples: 10 } : kind.hair === 'fringe' ? { front: -26, temples: -14 } : {};
    const woman = kind.sex === 'female';
    const grey = kind.age > 60;
    const brow = (x, y) => {
      const t = (Math.abs(x) - 11.5) / 44;
      if (t < -0.05 || t > 1.05) return 0;
      const spot = browPoint(clamp01(t), woman ? { thickness: 0.72, arch: 1.6, lift: 1 } : { thickness: grey ? 0.9 : 1.1 });
      return smoothstep(spot.half + 1.4, spot.half - 0.8, Math.abs(y - spot.y)) * (woman ? 0.8 : 0.9) * (grey ? 0.55 : 1);
    };
    const views = [false, true].map((behind) => {
      const canvas = createCanvas(W, H, [-1, 0, 0]); // -1 = nothing here
      const hair = new Float32Array(W * H);
      const px = (x) => ((x - FACE.left) / (FACE.right - FACE.left)) * W;
      const py = (y) => ((FACE.top - y) / (FACE.top - FACE.bottom)) * H;
      const spot = (v) => [px(mm[v * 3]), py(mm[v * 3 + 1]), behind ? -mm[v * 3 + 2] : mm[v * 3 + 2]];
      const order = (list) => (behind ? list.map(([a, b, c]) => [a, c, b]) : list);
      if (!behind) {
        for (const eye of eyeSpots) {
          drawTriangles(canvas, eye.triangles, spot, (a, b, c, wa, wb, wc) => {
            const at = [0, 1].map((k) => mm[a * 3 + k] * wa + mm[b * 3 + k] * wb + mm[c * 3 + k] * wc - eye.centre[k]);
            const r = Math.hypot(...at);
            const white = (0.2 + 0.4 * tone[0]) * (1 - 0.5 * smoothstep(0.5, 5.5, at[1]));
            const iris = kind.race.caucasian > 0.7 && !kind.race.african ? [0.05, 0.06, 0.055] : [0.03, 0.016, 0.01];
            const k = smoothstep(6.4, 5.4, r);
            return [0.98, 0.93, 0.9].map((w, i) => (w * white * (1 - k) + (r < 2.4 ? 0.004 : iris[i]) * k));
          });
        }
      }
      const where = new Float32Array(W * H * 3);
      let pixel = 0;
      drawTriangles(canvas, order(triangles), (c) => spot(corners[c][0]), (a, b, c, wa, wb, wc) => {
        const [A, B, C] = [corners[a], corners[b], corners[c]];
        const mix = (list, size, k, id) => list[A[id] * size + k] * wa + list[B[id] * size + k] * wb + list[C[id] * size + k] * wc;
        const [x, y, z] = [0, 1, 2].map((k) => mix(mm, 3, k, 0));
        const colour = sample([mix(base.uvs, 2, 0, 1), mix(base.uvs, 2, 1, 1)]);
        const light = shade.get(A[0]) * wa + shade.get(B[0]) * wb + shade.get(C[0]) * wc;
        pixel = Math.min(H - 1, Math.floor(py(y))) * W + Math.min(W - 1, Math.max(0, Math.floor(px(x))));
        where.set([x, y, z], pixel * 3);
        const lips = woman && y < -60 && y > -90 && z > 110 ? smoothstep(1.02, 0.9, Math.hypot(x / 25, (y + 74) / 10.5)) * 0.4 : 0;
        return colour.map((v, k) => clamp01(tone[k] * Math.min(1.7, v / cheek[k]) ** 0.92 * light * (1 + lips * [0.25, -0.35, -0.25][k])));
      });
      // Hair on the skin: scalp, beard and brows.
      for (let i = 0; i < W * H; i += 1) {
        if (canvas.data[i * 3] < 0) continue;
        const [x, y, z] = [where[i * 3], where[i * 3 + 1], where[i * 3 + 2]];
        if (!x && !y && !z) continue;
        let amount = 0;
        if (covered || kind.hair === 'thin') amount = scalp(x, y, z, line, 5) * (isHat(kind.hair) ? 0.92 : 0.96);
        if (!behind) {
          const beard = facialHair(x, y, z, kind.beard === 'stubble' ? 'light-beard' : kind.beard);
          amount = Math.max(amount, beard * (kind.beard === 'stubble' ? 0.26 : 0.88), brow(x, y) * smoothstep(80, 100, z));
          // the lash line
          for (const eye of eyeSpots) {
            const [dx, dy] = [x - eye.centre[0], y - eye.centre[1]];
            amount = Math.max(amount, (woman ? 0.7 : 0.45) * smoothstep(16, 12, Math.abs(dx)) * smoothstep(2.4, 0.6, Math.abs(dy - 5.2 + (dx * dx) / 44)) * smoothstep(90, 105, z));
          }
        }
        hair[i] = clamp01(amount);
      }
      // Empty corners take the colour of the nearest skin.
      const out = new Float32Array(FACE.width * FACE.height * 4);
      const known = new Uint8Array(FACE.width * FACE.height);
      for (let y = 0; y < FACE.height; y += 1) for (let x = 0; x < FACE.width; x += 1) {
        let [n, h] = [0, 0];
        const sum = [0, 0, 0];
        for (let j = 0; j < SHARP; j += 1) for (let i = 0; i < SHARP; i += 1) {
          const at = (y * SHARP + j) * W + x * SHARP + i;
          if (canvas.data[at * 3] < 0) continue;
          n += 1;
          h += hair[at];
          for (let k = 0; k < 3; k += 1) sum[k] += canvas.data[at * 3 + k];
        }
        const i = y * FACE.width + x;
        if (n) { known[i] = 1; for (let k = 0; k < 3; k += 1) out[i * 4 + k] = sum[k] / n; out[i * 4 + 3] = h / n; }
      }
      for (let y = 0; y < FACE.height; y += 1) {
        const row = [...Array(FACE.width).keys()].filter((x) => known[y * FACE.width + x]);
        for (let x = 0; x < FACE.width; x += 1) {
          const i = y * FACE.width + x;
          if (known[i]) continue;
          const from = row.length ? y * FACE.width + row.reduce((best, r) => (Math.abs(r - x) < Math.abs(best - x) ? r : best)) : null;
          for (let k = 0; k < 4; k += 1) out[i * 4 + k] = from === null ? (k < 3 ? tone[k] : y < FACE.height / 2 && covered ? 0.96 : 0) : out[from * 4 + k];
        }
      }
      return out;
    });
    return { front: views[0], back: views[1], toSrgb };
  };
}

// ---- clothes ----------------------------------------------------------------
const DIGITS = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 7: '111001010010010', 8: '111101111101111' };
const inNumber = (text, x, y, width, height) => { // x, y from the middle; true inside the digits
  const each = width / text.length;
  const n = Math.floor((x + width / 2) / each);
  if (n < 0 || n >= text.length || Math.abs(y) > height / 2) return false;
  const fx = ((x + width / 2) / each - n) * 3.8 - 0.4;
  const fy = ((height / 2 - y) / height) * 5;
  return fx >= 0 && fx < 3 && DIGITS[text[n]][Math.floor(fy) * 3 + Math.floor(fx)] === '1';
};
const grey = (v) => [v, v, v];
const SHIRT = [1, 0, 0];
const TROUSERS = [0, 1, 0];
const EXTRA = [0, 0, 1];
const SKIN = [0, 0, 0];

// The colour of outfit `n` at (x, y): shares of the body's height, x from the
// middle, y from the floor.
function outfit(n, x, y, front) {
  const ax = Math.abs(x);
  const arm = ax > 0.112 && y > 0.66;
  const sleeves = [0.205, 0.21, 0.108, 0.36, 0.362, 0.355, 0.262, 0.2][n];
  const hem = [0.492, 0.488, 0.5, 0.485, 0.482, 0.49, 0.488, 0.492][n] + (n === 6 ? 0.012 * smoothstep(0.03, 0.11, ax) : 0);
  // legs and feet
  if (y < hem) {
    if (y < 0.034) return y < 0.009 ? grey(0.75) : n % 3 === 1 ? grey(0.12) : n % 3 === 2 ? EXTRA : grey(0.85);
    if (n === 7) return y > 0.3 - (ax - 0.05) * 0.1 ? (Math.abs(ax - 0.108) < 0.006 ? EXTRA : TROUSERS) : y < 0.095 && y > 0.034 ? grey(0.9) : SKIN;
    if (Math.abs(ax - 0.066) < 0.0022 && front && n !== 6) return [0, 0.74, 0]; // the crease or seam
    return y > 0.475 && ax < 0.002 && front ? [0, 0.6, 0] : TROUSERS;
  }
  if (y < hem + 0.006) return [0.62, 0, 0]; // the edge of the shirt
  // neck: how deep the neckline is
  const deep = front ? [0.812, 0.812, 0.79, 0.817, 0.8, 0.814, 0.806, 0.81][n] : 0.829;
  const wide = [0.047, 0.047, 0.058, 0.05, 0.046, 0.047, 0.04, 0.047][n];
  const neck = n === 4 || n === 6 ? deep + (0.86 - deep) * (ax / wide) : 0.862 - (0.862 - deep) * Math.sqrt(Math.max(0, 1 - (ax / wide) ** 2));
  if (ax < wide && y > neck) return n === 4 && front && y < 0.835 ? EXTRA : SKIN;
  if (ax < wide + 0.009 && y > neck - 0.011 && n !== 6) return n === 2 || n === 1 ? EXTRA : [0.72, 0, 0]; // the band
  if (y > 0.846 && ax < 0.06) return SKIN;
  if (arm) {
    if (ax > sleeves) return SKIN;
    if (ax > sleeves - 0.01) return n === 2 || n === 7 ? EXTRA : [0.7, 0, 0];
    if (n === 5) return Math.floor(ax / 0.026) % 2 ? SHIRT : EXTRA;
    if (n === 4) return Math.abs(y - 0.805) < 0.006 ? EXTRA : SHIRT;
    return SHIRT;
  }
  if (n === 1 && front) { // a big round print
    const r = Math.hypot(x, y - 0.715);
    if (r < 0.047 && !(Math.abs(x) < 0.003 || Math.abs(y - 0.715) < 0.003 || Math.abs(Math.hypot(ax - 0.062, y - 0.715) - 0.04) < 0.003)) return EXTRA;
  }
  if (n === 2) { // a jersey with a number
    if (ax > 0.1) return EXTRA;
    if (inNumber('10', front ? x : -x, y - (front ? 0.69 : 0.715), front ? 0.092 : 0.12, front ? 0.075 : 0.105)) return EXTRA;
    if (front && Math.abs(y - 0.757) < 0.008 && ax < 0.05 && Math.floor((x + 0.05) / 0.0125) % 2 === 0) return EXTRA;
  }
  if (n === 3) {
    if (!front && y > 0.79 - ax * 0.35 && ax < 0.075) return [0.72, 0, 0]; // the hood
    if (front && ax < 0.075 && y < 0.6 && y > 0.515 && (Math.abs(y - 0.6 + Math.max(0, ax - 0.045) * 1.6) < 0.004 || y < 0.519)) return [0.6, 0, 0]; // the pocket
    if (front && Math.abs(ax - 0.017 - (0.81 - y) * 0.05) < 0.0032 && y > 0.745) return grey(0.85); // the strings
  }
  if (n === 4 && front) { // open jacket with a T-shirt under it
    const gap = 0.02 + (0.83 - y) * 0.11;
    if (ax < gap) return EXTRA;
    if (ax < gap + 0.006) return [0.5, 0, 0];
  }
  if (n === 5) return Math.floor((y + 0.003) / 0.026) % 2 ? SHIRT : EXTRA;
  if (n === 6 && front) {
    if (ax < 0.0025) return [0.6, 0, 0];
    if (ax < 0.006 && Math.abs((y % 0.05) - 0.025) < 0.004) return grey(0.8);
    if (y > 0.785 && ax < 0.055 && ax > (y - 0.785) * 0.2 && y > 0.835 - ax) return [1, 0.12, 0.12].map((v) => v * 0.92); // the collar
  }
  if (n === 6 && Math.abs(((x + 0.5) % 0.036) - 0.018) < 0.0022) return [0.8, 0, 0];
  if (n === 7 && y > 0.655 && y < 0.7) return EXTRA;
  return SHIRT;
}

export function paintClothes() {
  const { width, height, left, right, top, bottom } = CLOTHES;
  const sheet = new Uint8Array(width * OUTFITS * height * 2 * 3);
  const SHARP = 4;
  for (let n = 0; n < OUTFITS; n += 1) for (const behind of [0, 1]) {
    for (let py = 0; py < height; py += 1) for (let px = 0; px < width; px += 1) {
      const sum = [0, 0, 0];
      for (let j = 0; j < SHARP; j += 1) for (let i = 0; i < SHARP; i += 1) {
        const x = left + ((px + (i + 0.5) / SHARP) / width) * (right - left);
        const y = top - ((py + (j + 0.5) / SHARP) / height) * (top - bottom);
        outfit(n, x, y, !behind).forEach((v, k) => { sum[k] += v / SHARP ** 2; });
      }
      // Folds: soft waves, strongest where the body bends.
      const x = left + ((px + 0.5) / width) * (right - left);
      const y = top - ((py + 0.5) / height) * (top - bottom);
      const ax = Math.abs(x);
      const bend = Math.max(Math.exp(-(((ax - 0.235) / 0.05) ** 2)) * (y > 0.7 ? 1 : 0), Math.exp(-(((y - 0.27) / 0.05) ** 2)), Math.exp(-(((y - 0.51) / 0.05) ** 2)) * 0.8, Math.exp(-(((ax - 0.115) / 0.03) ** 2)) * (y > 0.6 ? 0.8 : 0));
      const wave = fbm3(x * 26 + n * 7, y * (ax > 0.112 && y > 0.7 ? 18 : 52), n * 3 + behind * 9, 3) - 0.5;
      const fold = 1 - Math.max(0, 0.05 + wave * (0.22 + 0.5 * bend));
      sum.forEach((v, k) => { sheet[((py + behind * height) * width * OUTFITS + n * width + px) * 3 + k] = Math.round(255 * clamp01(v * Math.min(1, fold))); });
    }
  }
  return { width: width * OUTFITS, height: height * 2, data: sheet };
}
