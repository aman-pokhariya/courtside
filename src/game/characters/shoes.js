// The sneakers are the one thing still taken from the original avatar file:
// its shoe triangles are cut out, and repainted in the legend's colours. The
// stripe, heel, midsole and sole are placed by where each texel sits on the
// shoe (metres, sole at y = 0, toes toward +z), so they line up on both feet.
import * as THREE from 'three';
import { smoothstep } from './lookMath.js';

const WINDOW = { x: 0.5, y: 0.25, size: 0.5 }; // where the shoes live in the avatar's texture
const SIZE = 512;

// A new geometry with only the shoes; its UVs fill the whole 0..1 square.
export function takeShoes(geometry) {
  const uv = geometry.attributes.uv;
  const isShoe = (i) => {
    const [u, v] = [uv.getX(i), uv.getY(i)];
    return u >= WINDOW.x && v >= WINDOW.y && v < WINDOW.y + WINDOW.size;
  };
  const source = geometry.index.array;
  const ids = new Map();
  const index = [];
  for (let t = 0; t < source.length; t += 3) {
    if (!isShoe(source[t]) || !isShoe(source[t + 1]) || !isShoe(source[t + 2])) continue;
    for (let k = 0; k < 3; k += 1) {
      const v = source[t + k];
      if (!ids.has(v)) ids.set(v, ids.size);
      index.push(ids.get(v));
    }
  }
  const order = [...ids.keys()];
  const result = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
    const attribute = geometry.attributes[name];
    if (!attribute) continue;
    const size = attribute.itemSize;
    const array = new attribute.array.constructor(order.length * size);
    order.forEach((v, i) => { for (let k = 0; k < size; k += 1) array[i * size + k] = attribute.array[v * size + k]; });
    result.setAttribute(name, new THREE.BufferAttribute(array, size, attribute.normalized));
  }
  const at = result.attributes.uv;
  for (let i = 0; i < at.count; i += 1) at.setXY(i, (at.getX(i) - WINDOW.x) / WINDOW.size, (at.getY(i) - WINDOW.y) / WINDOW.size);
  result.setIndex(index);
  result.computeBoundingSphere();
  return result;
}

function readWindow(image) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const [w, h] = [image.width, image.height];
  ctx.drawImage(image, WINDOW.x * w, WINDOW.y * h, WINDOW.size * w, WINDOW.size * h, 0, 0, SIZE, SIZE);
  return { canvas, ctx };
}

const rgb = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// Repaints the shoes. baseImage: the avatar's texture, used for its shading.
export function createShoePrint(geometry, character, baseImage, normalImage) {
  if (typeof document === 'undefined' || !baseImage) return null;
  const { canvas, ctx } = readWindow(baseImage);
  const picture = ctx.getImageData(0, 0, SIZE, SIZE);
  const { data } = picture;
  const main = rgb(character.kit.shoes);
  const accent = rgb(character.kit.shoeAccent);
  const rubber = main[0] + main[1] + main[2] < 120 ? [26, 26, 28] : main.map((v) => v * 0.55);
  const { position, normal, uv } = geometry.attributes;
  const index = geometry.index.array;
  const done = new Uint8Array(SIZE * SIZE);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    const [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((v) => [uv.getX(v) * SIZE - 0.5, uv.getY(v) * SIZE - 0.5]);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    // reach a few texels past the edges, so no old colour shows at the seams
    const reach = 3;
    const rim = 1.6 / Math.sqrt(Math.abs(area));
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy) - reach)); y <= Math.min(SIZE - 1, Math.ceil(Math.max(ay, by, cy) + reach)); y += 1) {
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx) - reach)); x <= Math.min(SIZE - 1, Math.ceil(Math.max(ax, bx, cx) + reach)); x += 1) {
        const wa = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area;
        const wb = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area;
        const wc = 1 - wa - wb;
        const inside = wa >= -0.001 && wb >= -0.001 && wc >= -0.001;
        if (!inside && (wa < -rim || wb < -rim || wc < -rim)) continue;
        const k = y * SIZE + x;
        if (done[k] === 2 || (done[k] === 1 && !inside)) continue;
        done[k] = inside ? 2 : 1;
        const mix = (attribute, n) => attribute.getComponent(a, n) * wa + attribute.getComponent(b, n) * wb + attribute.getComponent(c, n) * wc;
        const py = mix(position, 1);
        const zf = mix(position, 2) + 0.13; // 0 = heel .. 0.37 = toe
        const nx = mix(normal, 0);
        const ny = mix(normal, 1);
        const i = k * 4;
        const shade = Math.min(1.08, Math.max(0.45, (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 198));
        const sole = smoothstep(-0.45, -0.7, ny) * smoothstep(0.03, 0.012, py);
        const foam = smoothstep(0.034, 0.026, py) * (1 - sole);
        const heel = smoothstep(0.075, 0.06, zf) * smoothstep(0.028, 0.04, py) * smoothstep(0.13, 0.11, py);
        const low = 0.04 + (zf - 0.1) * 0.22;
        const stripe = smoothstep(0.45, 0.65, Math.abs(nx)) * smoothstep(low - 0.002, low + 0.004, py) * smoothstep(low + 0.03, low + 0.024, py)
          * smoothstep(0.08, 0.1, zf) * smoothstep(0.27, 0.24, zf);
        const mark = Math.max(heel, stripe) * (1 - foam) * (1 - sole);
        for (let n = 0; n < 3; n += 1) {
          let v = main[n] + (accent[n] - main[n]) * mark;
          v += (238 - v) * foam;
          v += (rubber[n] - v) * sole;
          data[i + n] = v * shade;
        }
        data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(picture, 0, 0);
  const texture = (element, srgb) => {
    const result = new THREE.CanvasTexture(element);
    result.flipY = false;
    result.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    result.anisotropy = 8;
    return result;
  };
  return { map: texture(canvas, true), normalMap: normalImage ? texture(readWindow(normalImage).canvas, false) : null };
}
