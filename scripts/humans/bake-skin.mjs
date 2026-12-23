// Paints every legend's skin:
//   node scripts/humans/bake-skin.mjs <folder with data/ and skins/> [legend ...] [--preview]
// (--preview bakes at half size, much faster, for trying things out)
// Starts from MakeHuman's CC0 skin photos, removes their colour (so any skin
// tone keeps real pores and creases), then adds what makes each player look
// like themselves: tone, lips, brows, hairline, fade and beard, drawn hair by
// hair. Writes <legend>-head.webp, <legend>-body.webp and <legend>-hair.webp.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fbm3, hash2, hexToRgb, noise3, smoothstep } from '../../src/game/characters/lookMath.js';
import { around, browPoint, facialHair, hairlineAt, scalp } from './faceZones.mjs';
import { HEAD_UV, neutralHead, rasterise, vertexNormals } from './headMap.mjs';
import { bleed, blur, cut, readPng, toLinear, toSrgb, writePictures } from './images.mjs';
import { LOOKS } from './legends.mjs';
import { parsePack } from '../../src/game/characters/human/humanAssets.js';
import { loadBase, loadRig, loadTarget } from './makehuman.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [source, ...rest] = process.argv.slice(2);
const preview = rest.includes('--preview');
const only = rest.filter((arg) => !arg.startsWith('--'));
const legends = only.length ? only : Object.keys(LOOKS);

// Several legends: prepare the photos once, then bake in up to 3 processes.
if (legends.length > 1) {
  const self = fileURLToPath(import.meta.url);
  const run = (ids) => new Promise((resolve, reject) => {
    spawn(process.execPath, [self, source, ...ids, ...(preview ? ['--preview'] : []), '--worker'], { stdio: 'inherit' })
      .on('exit', (code) => (code ? reject(new Error(`baking ${ids} failed`)) : resolve()));
  });
  if (!rest.includes('--worker')) {
    await run([legends[0]]);
    const others = legends.slice(1);
    await Promise.all([0, 1, 2].map(async () => { while (others.length) await run([others.shift()]); }));
    process.exit(0);
  }
}
const outDir = path.join(root, 'public/models/humans');
const data = path.join(source, 'data');
const W = preview ? 512 : 1024;
const H = W * 2;
const N = W * H;
const PX = W / 1024; // drawing sizes below are for the full-size texture
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// ---- where every pixel is on the head -----------------------------------------
const base = loadBase(data);
const { mm, faces } = neutralHead(base, loadRig(data, base), data);
const normals = vertexNormals(mm, faces);
const values = new Float32Array((mm.length / 3) * 8);
const mark = (target, slot, scale) => { // a shape target doubles as a map of the part it moves
  for (const side of ['l', 'r']) {
    const { index, delta } = loadTarget(data, target.replace('/l-', `/${side}-`));
    index.forEach((v, i) => { values[v * 8 + slot] = Math.max(values[v * 8 + slot], Math.min(1, Math.hypot(delta[i * 3], delta[i * 3 + 1], delta[i * 3 + 2]) * 1000 * scale)); });
  }
};
for (let v = 0; v < mm.length / 3; v += 1) for (let k = 0; k < 3; k += 1) { values[v * 8 + k] = mm[v * 3 + k]; values[v * 8 + 3 + k] = normals[v * 3 + k]; }
mark('ears/l-ear-trans-up', 6, 0.05); // 1 = the ear itself
mark('mouth/mouth-lowerlip-volume-incr', 7, 0.9);
mark('mouth/mouth-upperlip-volume-incr', 7, 0.9);
const head = rasterise(base, faces, values, 8, W, H);
const { covered } = head;
const at = (i, k) => head.data[i * 8 + k];

// ---- the photos, without their colour --------------------------------------------
// Prepared once and kept in <source>/cache, so later runs start faster.
const cacheDir = path.join(source, 'cache');
fs.mkdirSync(cacheDir, { recursive: true });
function cached(name, parts, make) {
  const file = path.join(cacheDir, `${name}-${W}.bin`);
  if (fs.existsSync(file)) {
    const bytes = fs.readFileSync(file);
    const floats = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
    const n = floats.length / parts.length;
    return Object.fromEntries(parts.map((part, i) => [part, floats.subarray(i * n, (i + 1) * n)]));
  }
  const made = make();
  fs.writeFileSync(file, Buffer.concat(parts.map((part) => Buffer.from(made[part].buffer))));
  return made;
}
const photo = (name) => cached(name, ['picture', 'soft'], () => {
  const picture = cut(readPng(path.join(source, 'skins', `${name}.png`)), HEAD_UV, W, H);
  const cheek = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < N; i += 7) {
    if (!covered[i] || at(i, 2) < 100 || at(i, 1) > -15 || at(i, 1) < -45 || Math.abs(at(i, 0)) < 25 || Math.abs(at(i, 0)) > 55) continue;
    count += 1;
    for (let k = 0; k < 3; k += 1) cheek[k] += picture[i * 3 + k];
  }
  for (let i = 0; i < N * 3; i += 1) picture[i] /= cheek[i % 3] / count;
  return { picture, soft: blur(picture, W, H, 3, 26 * PX, covered) };
});
const dark = [photo('young_darkskinned_male_diffuse'), photo('middleage_darkskinned_male_diffuse')];
const light = [photo('young_lightskinned_male_diffuse2'), photo('middleage_lightskinned_male_diffuse')];

// ---- drawing hairs ----------------------------------------------------------------
// Pixel step that moves `d` (mm, 3D) along the skin at pixel i.
function pixelStep(i, d) {
  const x = i % W;
  if (x < 2 || x > W - 3 || i < W * 2 || i > N - W * 2 || !covered[i - 2] || !covered[i + 2] || !covered[i - W * 2] || !covered[i + W * 2]) return null;
  const a = [0, 1, 2].map((k) => (at(i + 2, k) - at(i - 2, k)) / 4);
  const b = [0, 1, 2].map((k) => (at(i + W * 2, k) - at(i - W * 2, k)) / 4);
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const [aa, bb, ab, ad, bd] = [dot(a, a), dot(b, b), dot(a, b), dot(a, d), dot(b, d)];
  const det = aa * bb - ab * ab;
  if (det < 1e-9) return null;
  return [(ad * bb - bd * ab) / det, (bd * aa - ad * ab) / det];
}

function drawHair(cover, i, direction, length, { width: size = 0.55, bend = 0, strength = 0.8 }) {
  const width = Math.max(0.36, size * PX);
  const step = pixelStep(i, direction);
  if (!step) return;
  let x = i % W;
  let y = Math.floor(i / W);
  const reach = Math.hypot(step[0], step[1]) * length;
  const n = Math.max(2, Math.ceil(reach / 0.7));
  let angle = Math.atan2(step[1], step[0]);
  for (let s = 0; s < n; s += 1) {
    const t = s / n;
    const r = width * (1 - 0.65 * t);
    for (let py = Math.floor(y - r - 1); py <= Math.ceil(y + r + 1); py += 1) {
      for (let px = Math.floor(x - r - 1); px <= Math.ceil(x + r + 1); px += 1) {
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const c = clamp01(r + 0.5 - Math.hypot(px - x, py - y)) * strength * (1 - 0.35 * t);
        const o = py * W + px;
        if (c > cover[o]) cover[o] = c;
      }
    }
    angle += bend / n;
    x += Math.cos(angle) * (reach / n);
    y += Math.sin(angle) * (reach / n);
  }
}

const candidates = [];
for (let i = 0; i < N; i += 1) if (covered[i]) candidates.push(i);
// px per mm along each axis differ a little; this is the average area of one pixel
const area = (() => {
  let sum = 0;
  let n = 0;
  for (let j = 0; j < candidates.length; j += 997) {
    const i = candidates[j];
    const s = pixelStep(i, [0, 0, 0]);
    if (!s) continue;
    const a = [0, 1, 2].map((k) => (at(i + 2, k) - at(i - 2, k)) / 4);
    const b = [0, 1, 2].map((k) => (at(i + W * 2, k) - at(i - W * 2, k)) / 4);
    sum += Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
    n += 1;
  }
  return sum / n;
})();
console.log('pixels per mm', (1 / Math.sqrt(area)).toFixed(2));

// Skin is never one colour. Blood close to the surface makes the nose, the
// cheeks and the chin warmer; the thin skin around the eyes is darker and
// cooler; the forehead is tanned; the shaved area around the mouth is greyer.
// Returns what to multiply red, green and blue with. fair: 0 dark .. 1 light.
function zoneTint(x, y, z, fair) {
  const ax = Math.abs(x);
  const front = smoothstep(62, 112, z);
  const near = (d, size) => Math.exp(-0.5 * (d / size) ** 2) * front;
  const warm = Math.min(1, near(Math.hypot(ax - 43, y + 31), 16) + near(Math.hypot(ax * 1.1, y + 40), 13) + 0.5 * near(Math.hypot(ax * 0.7, y + 113), 12));
  const socket = near(Math.hypot((ax - 30) / 1.55, y + 2), 10);
  const bag = near(Math.hypot((ax - 29) / 1.7, y + 18), 5.5);
  const brow = front * smoothstep(24, 46, y);
  const mouth = near(Math.hypot(ax / 1.35, y + 74), 17) * (1 - warm);
  const mix = (dark, light) => dark.map((v, k) => v + (light[k] - v) * fair);
  const layers = [
    [warm, mix([1.12, 1.04, 1.0], [1.05, 0.86, 0.83])],
    [socket, mix([0.86, 0.83, 0.86], [0.95, 0.87, 0.88])],
    [bag, mix([0.9, 0.88, 0.92], [0.94, 0.88, 0.92])],
    [brow, mix([0.95, 0.95, 0.91], [1.0, 0.96, 0.9])],
    [mouth, mix([0.9, 0.89, 0.92], [0.95, 0.95, 0.97])],
  ];
  return [0, 1, 2].map((k) => layers.reduce((q, [amount, tint]) => q * (1 + (tint[k] - 1) * Math.min(1, amount)), 1));
}

// 1 = pressed flat by the headband, 0 = free (see headband() in headwear.mjs).
function underBand(x, y, z, band) {
  const middle = band.y - (band.tilt * (1 - (z - 45) / Math.hypot(x, z - 45))) / 2;
  return smoothstep(band.height / 2 + 10, band.height / 2 - 1, Math.abs(y - middle));
}

function bake(id) {
  const look = LOOKS[id];
  const tone = hexToRgb(look.skin).map((v) => toLinear(v / 255));
  const hairColour = hexToRgb(look.hair.color).map((v) => toLinear(v / 255));
  const beardColour = hexToRgb(look.facialHair.color).map((v) => toLinear(v / 255));
  const browColour = hexToRgb(look.brows.color).map((v) => toLinear(v / 255));
  const lipTint = look.lips;
  const old = look.age ?? 0;
  const fair = look.fair ?? 0; // 0 = dark photo, 1 = light photo
  const seed = [...id].reduce((s, c) => s + c.charCodeAt(0), 0);
  let r = seed;
  const random = () => hash2(r += 1, seed);
  const bald = look.hair.style === 'bald';

  // hair and beard cover, 0..1 per pixel (soft areas first, then single hairs)
  const hairArea = new Float32Array(N);
  const beardArea = new Float32Array(N);
  const hairLength = new Float32Array(N);
  for (const i of candidates) {
    const [x, y, z] = [at(i, 0), at(i, 1), at(i, 2)];
    const ear = smoothstep(0.9, 0.99, at(i, 6));
    if (!bald) {
      const s = scalp(x, y, z, look.hair.line, look.hair.edge ?? 2.5) * (1 - ear);
      hairArea[i] = s;
      // the fade: short at the sides and neck, full length on top
      const angle = around(x, z);
      const [low, high] = look.hair.fade ?? [-40, 10];
      const front = smoothstep(62, 40, angle); // no fade across the forehead
      const fade = Math.max(front, smoothstep(low, high, y - 6 * smoothstep(120, 180, angle)));
      const line = hairlineAt(angle, look.hair.line);
      const pressed = look.headband ? underBand(x, y, z, look.headband) : 0;
      hairLength[i] = (1 - pressed) * s * fade * (0.16 + 0.84 * smoothstep(line - 2, line + (look.hair.ramp ?? 15), y)); // short right at the hairline
    }
    beardArea[i] = facialHair(x, y, z, look.facialHair.style) * (1 - smoothstep(0.25, 0.7, at(i, 7))) * (1 - ear);
  }
  const strokes = new Float32Array(N); // scalp hairs
  const beardStrokes = new Float32Array(N);
  const browStrokes = new Float32Array(N);
  const scatter = (perSquareMm, draw) => {
    const n = Math.round(candidates.length * area * perSquareMm);
    for (let k = 0; k < n; k += 1) draw(candidates[Math.floor(random() * candidates.length)]);
  };
  if (!bald) {
    scatter(look.hair.density ?? 1.1, (i) => {
      if (random() > hairArea[i] * 1.05) return;
      const a = random() * 6.283;
      const flow = look.hair.straight ? [0, -1, 0.2] : [Math.cos(a), Math.sin(a), Math.sin(a * 1.7)];
      drawHair(strokes, i, flow, look.hair.straight ? 5 + random() * 5 : 0.7 + random() * 0.9, { width: 0.62, bend: (random() - 0.5) * 1.6, strength: 0.65 + random() * 0.3 });
    });
  }
  const beard = look.facialHair;
  if (beard.style !== 'none') {
    scatter(beard.density, (i) => {
      if (random() > beardArea[i] ** 0.8) return;
      const [x, y] = [at(i, 0), at(i, 1)];
      const side = Math.sign(x) * smoothstep(3, 22, Math.abs(x));
      const down = [side * (y > -66 ? 0.95 : 0.25) + (random() - 0.5) * 0.7, -1 + (random() - 0.5) * 0.4, 0.25];
      drawHair(beardStrokes, i, down, beard.length * (0.6 + random() * 0.7), { width: beard.width ?? 0.6, bend: (random() - 0.5) * 1.1, strength: 0.55 + random() * 0.4 });
    });
  }
  // eyebrows: every hair starts on the brow line and follows its flow
  const browPixels = candidates.filter((i) => at(i, 2) > 105 && at(i, 1) > 2 && at(i, 1) < 30 && Math.abs(at(i, 0)) > 7 && Math.abs(at(i, 0)) < 66);
  const browArea = new Float32Array(N);
  for (const i of browPixels) {
    const t = (Math.abs(at(i, 0)) - 11.5 + (look.brows.inner ?? 0)) / (44 + (look.brows.length ?? 0));
    if (t < -0.05 || t > 1) continue;
    const { y, half } = browPoint(Math.max(0, t), look.brows);
    browArea[i] = smoothstep(1.05, 0.5, Math.abs(at(i, 1) - y) / half) * smoothstep(-0.05, 0.12, t) * smoothstep(1, 0.85, t);
  }
  const browHairs = Math.round(browPixels.length * area * (look.brows.density ?? 2.2));
  for (let k = 0; k < browHairs * 3; k += 1) {
    const i = browPixels[Math.floor(random() * browPixels.length)];
    const ax = Math.abs(at(i, 0));
    const start = 11.5 - (look.brows.inner ?? 0);
    const t = (ax - start) / (44 + (look.brows.length ?? 0));
    if (t < -0.03 || t > 1) continue;
    const { y, half } = browPoint(Math.max(0, t), look.brows);
    const off = (at(i, 1) - y) / half;
    if (Math.abs(off) > 1 || random() > (1 - off * off * 0.75) * (0.55 + 0.45 * smoothstep(0, 0.2, t)) * 0.75) continue;
    const s = Math.sign(at(i, 0));
    const up = 1.1 - 1.5 * t - off * 0.55; // stands up near the nose, lies flat toward the tail
    drawHair(browStrokes, i, [s * (0.35 + t), up * 0.75, -0.35 * t], 4.6 - 1.3 * t + random() * 1.6, { width: 0.72, bend: (random() - 0.5) * 0.5, strength: 0.82 + random() * 0.18 });
  }

  // a handful of small dark spots, as everybody has
  const moles = new Float32Array(N);
  for (let k = 0; k < 16; k += 1) {
    const i = candidates[Math.floor(random() * candidates.length)];
    if (at(i, 2) < 60 || at(i, 1) > 60 || at(i, 7) > 0.05 || at(i, 6) > 0.5) continue;
    const size = (0.35 + 0.55 * random() ** 2) / Math.sqrt(area);
    const strength = 0.22 + 0.4 * random();
    for (let y = -Math.ceil(size * 2); y <= size * 2; y += 1) for (let x = -Math.ceil(size * 2); x <= size * 2; x += 1) {
      const o = i + y * W + x;
      if (o >= 0 && o < N) moles[o] = Math.max(moles[o], strength * smoothstep(1.25, 0.7, Math.hypot(x, y) / size));
    }
  }

  // ---- put the layers together ------------------------------------------------
  const colour = new Float32Array(N * 3);
  const mixPhoto = (list, field, i) => list[0][field][i] * (1 - old) + list[1][field][i] * old;
  for (const i of candidates) {
    const [x, y, z] = [at(i, 0), at(i, 1), at(i, 2)];
    const o = i * 3;
    // The dark photos have painted-on scalp hair: use the shaved light one there.
    const softDark = lum(mixPhoto(dark, 'soft', o), mixPhoto(dark, 'soft', o + 1), mixPhoto(dark, 'soft', o + 2));
    const angle = around(x, z);
    const notEar = 1 - smoothstep(0.95, 1, at(i, 6));
    const above = smoothstep(-16, 2, y - hairlineAt(angle));
    const temple = smoothstep(40, 50, angle) * smoothstep(-52, -30, y) * smoothstep(1.0, 0.72, softDark);
    const crown = Math.max(above * notEar, temple);
    // uneven tone: big soft patches, small blotches, single pores
    const patches = (fbm3(x * 0.055 + 7, y * 0.055, z * 0.055 + seed, 3) - 0.5) * 0.14;
    const blotch = fbm3(x * 0.24 + seed, y * 0.24, z * 0.24 + 5, 3) - 0.5;
    const spots = (1 + patches + blotch * 0.1 + (noise3(x * 1.1, y * 1.1, z * 1.1) - 0.5) * 0.09) * (1 - moles[i]);
    const flush = 1 - blotch * 0.16; // blotches are a little redder than their surroundings
    const tint = zoneTint(x, y, z, fair);
    const lipMark = smoothstep(0.18, 0.62, at(i, 7)) * smoothstep(118, 135, z);
    const lipLines = 1 + (noise3(x * 1.5, y * 0.16, 3) - 0.5) * 0.24 * lipMark;
    const h = strokes[i];
    const b = Math.max(beardStrokes[i], beardArea[i] * beard.shade);
    const e = browStrokes[i];
    // stubble under the skin of a shaved or faded scalp
    const root = hairArea[i] * (look.hair.shade ?? 0.75) * (0.35 + 0.65 * smoothstep(0, 0.5, hairLength[i]));
    for (let k = 0; k < 3; k += 1) {
      const softD = mixPhoto(dark, 'soft', o + k);
      const softL = mixPhoto(light, 'soft', o + k);
      const fineD = mixPhoto(dark, 'picture', o + k) / Math.max(0.02, softD);
      const fineL = mixPhoto(light, 'picture', o + k) / Math.max(0.02, softL);
      const skinD = softD ** 0.62 * fineD ** 0.95;
      const skinL = softL ** 0.9 * fineL ** 1.15;
      const shaved = fineL ** 0.75 * (bald ? 1.02 : 0.96);
      let q = skinD * (1 - fair) + skinL * fair;
      q = q * (1 - crown) + shaved * crown;
      let c = tone[k] * q * spots * lipLines * tint[k] * (k ? flush : 1);
      c = Math.min(c, tone[k] * (1.5 - 0.42 * lipMark)); // no stray teeth pixels on the lip line
      c *= 1 + lipMark * (lipTint[k] - 1);
      c += (hairColour[k] - c) * Math.max(root, h * 0.92);
      c += (beardColour[k] - c) * b * 0.94;
      c += (browColour[k] - c) * e;
      colour[o + k] = c;
    }
  }
  const pack = (floats) => {
    bleed(floats, covered, W, H, 3, 14);
    // the dark corner used for the inside of the mouth
    for (let y = 0; y < H / 64; y += 1) for (let x = 0; x < W / 32; x += 1) floats.set([0.012, 0.004, 0.004], (y * W + x) * 3);
    const bytes = new Uint8Array(N * 3);
    for (let i = 0; i < N * 3; i += 1) bytes[i] = Math.round(clamp01(toSrgb(floats[i])) * 255);
    return bytes;
  };
  // hair map: R scalp hair length, G beard and brow length, B how dense it is
  const hw = W / 2;
  const hh = H / 2;
  const hair = new Float32Array(hw * hh * 3);
  const hairCovered = new Uint8Array(hw * hh);
  for (let y = 0; y < hh; y += 1) {
    for (let x = 0; x < hw; x += 1) {
      const i = y * hw + x;
      let n = 0;
      for (const o of [y * 2 * W + x * 2, y * 2 * W + x * 2 + 1, (y * 2 + 1) * W + x * 2, (y * 2 + 1) * W + x * 2 + 1]) {
        if (!covered[o]) continue;
        n += 1;
        hair[i * 3] += hairLength[o];
        const brow = browArea[o];
        hair[i * 3 + 1] += Math.max(beardArea[o] * (0.45 + 0.55 * smoothstep(-78, -112, at(o, 1))), brow * (look.brows.height ?? 0));
        hair[i * 3 + 2] += Math.max(hairArea[o], beardArea[o] * (look.facialHair.cover ?? 1), brow);
      }
      if (n) {
        hairCovered[i] = 1;
        for (let k = 0; k < 3; k += 1) hair[i * 3 + k] /= n;
      }
    }
  }
  bleed(hair, hairCovered, hw, hh, 3, 8);

  // ---- arms, neck and legs: the same tone on the body part of the photos -------------
  const size = 1024;
  const body = new Float32Array(size * size * 3);
  for (let i = 0; i < size * size * 3; i += 1) {
    if (!bodyShown[Math.floor(i / 3)]) { // under the kit or not on the body at all: plain skin colour
      body[i] = tone[i % 3];
      continue;
    }
    const d = Math.max(0.01, bodyPhotos.dark[i]);
    const l = Math.max(0.01, bodyPhotos.light[i]);
    const q = Math.min(2.4, d ** 0.8) * (1 - fair) + l * fair;
    body[i] = tone[i % 3] * q;
  }
  const bodyBytes = Uint8Array.from(body, (v) => Math.round(clamp01(toSrgb(v)) * 255));
  return [
    { file: path.join(outDir, `${id}-head.webp`), width: W, height: H, data: pack(colour), quality: 86 },
    { file: path.join(outDir, `${id}-body.webp`), width: size, height: size, data: bodyBytes, quality: 84 },
    { file: path.join(outDir, `${id}-hair.webp`), width: hw, height: hh, data: Uint8Array.from(hair, (v) => Math.round(clamp01(v) * 31) * 8.226), lossless: true },
  ];
}

// Which pixels of the body picture the game really shows (arms, shoulders,
// legs, hands), plus a margin of 8 pixels. Needs base.bin: build-geometry first.
const bodyShown = (() => {
  const size = 1024;
  const bytes = fs.readFileSync(path.join(outDir, 'base.bin'));
  const { arrays } = parsePack(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const uv = Float64Array.from(arrays['body.uv'], (v) => v / 65535);
  const list = [];
  for (let t = 0; t < arrays['body.index'].length; t += 3) list.push([0, 1, 2].map((k) => [arrays['body.index'][t + k], arrays['body.index'][t + k]]));
  let { covered: shown } = rasterise({ uvs: uv }, list, new Float32Array(uv.length / 2), 1, size, size, [0, 0, 1, 1]);
  for (let n = 0; n < 8; n += 1) {
    const next = shown.slice();
    for (let i = size; i < size * (size - 1); i += 1) if (shown[i - 1] || shown[i + 1] || shown[i - size] || shown[i + size]) next[i] = 1;
    shown = next;
  }
  return shown;
})();

// The body photos share the head's cheek colour as "1", so neck and jaw match.
const bodyPhotos = Object.fromEntries([['dark', 'young_darkskinned_male_diffuse'], ['light', 'young_lightskinned_male_diffuse2']].map(([kind, name]) => [kind, cached(`body-${kind}`, ['whole'], () => {
  const picture = readPng(path.join(source, 'skins', `${name}.png`));
  const whole = cut(picture, [0, 0, 1, 1], 1024, 1024);
  const window = cut(picture, HEAD_UV, W / 4, H / 4);
  const cheek = [0, 0, 0];
  let count = 0;
  for (let y = 0; y < H / 4; y += 1) for (let x = 0; x < W / 4; x += 1) {
    const i = y * 4 * W + x * 4;
    if (!covered[i] || at(i, 2) < 100 || at(i, 1) > -15 || at(i, 1) < -45 || Math.abs(at(i, 0)) < 25 || Math.abs(at(i, 0)) > 55) continue;
    count += 1;
    for (let k = 0; k < 3; k += 1) cheek[k] += window[(y * (W / 4) + x) * 3 + k];
  }
  for (let i = 0; i < whole.length; i += 1) whole[i] /= cheek[i % 3] / count;
  return { whole };
}).whole]));

for (const id of legends) {
  const started = Date.now();
  console.log(writePictures(bake(id)).replace(/\n/g, ' | '), `${((Date.now() - started) / 1000).toFixed(1)}s`);
}
