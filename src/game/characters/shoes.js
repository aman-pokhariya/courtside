// The sneakers come from the avatar file (scripts/humans/slim-avatar.mjs) and
// are repainted in the legend's colours. The stripe, heel, midsole and sole are
// placed by where each texel sits on the shoe (metres, sole at y = 0, toes
// toward +z), so they line up on both feet.
import * as THREE from 'three';
import { smoothstep } from './lookMath.js';

const SIZE = 512;

const rgb = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

// Which part of the shoe a texel belongs to: 4 numbers (0..255) each for the
// shading, the stripe and heel, the foam midsole and the rubber sole. All
// legends wear the same shoes, so this is worked out only once.
let plan = null;
function planShoe(geometry, data) {
  if (plan?.geometry === geometry) return plan.parts;
  const parts = new Uint8ClampedArray(SIZE * SIZE * 4);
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
        parts[i] = shade * 230;
        parts[i + 1] = Math.max(heel, stripe) * (1 - foam) * (1 - sole) * 255;
        parts[i + 2] = foam * 255;
        parts[i + 3] = sole * 255;
      }
    }
  }
  plan = { geometry, parts };
  return parts;
}

// The picture of one legend's sneakers. baseImage: the plain ones, for their shading.
export function createShoePrint(geometry, character, baseImage) {
  if (typeof document === 'undefined' || !baseImage) return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(baseImage, 0, 0, SIZE, SIZE);
  const picture = ctx.getImageData(0, 0, SIZE, SIZE);
  const { data } = picture;
  const parts = planShoe(geometry, data);
  const main = rgb(character.kit.shoes);
  const accent = rgb(character.kit.shoeAccent);
  const rubber = main[0] + main[1] + main[2] < 120 ? [26, 26, 28] : main.map((v) => v * 0.55);
  for (let i = 0; i < data.length; i += 4) {
    if (!parts[i]) continue; // not on the shoe
    const shade = parts[i] / 230;
    for (let n = 0; n < 3; n += 1) {
      let v = main[n] + (accent[n] - main[n]) * (parts[i + 1] / 255);
      v += (238 - v) * (parts[i + 2] / 255);
      v += (rubber[n] - v) * (parts[i + 3] / 255);
      data[i + n] = v * shade;
    }
    data[i + 3] = 255;
  }
  ctx.putImageData(picture, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
