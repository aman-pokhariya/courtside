// Shape of Red Rock Canyon: a flat mesa top around the court, an irregular
// rim where sandstone cliffs drop ~95 m into the valley, a talus slope, the
// valley floor, and a far ring of cliffs that closes the horizon.
import * as THREE from 'three';
import { fbm, makeNoise2D, seededRandom } from '../beach/outdoorKit.js';

const noise = makeNoise2D(17, 128);

function smoothstep(a, b, x) {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function rimRadius(theta) {
  return 74 + 14 * Math.sin(3 * theta + 1) + 7 * Math.sin(7 * theta + 2) + 4 * Math.sin(13 * theta);
}

export const VALLEY_Y = -108;

export function mesaHeight(x, z) {
  const r = Math.hypot(x, z);
  const theta = Math.atan2(z, x);
  // 6 cm under the court slab (which reaches 29.3 m out at its corners).
  // At exactly the court's height the two surfaces fought for every pixel,
  // and this polar mesh drew a starburst of stripes across the court.
  let h = -0.06 * (1 - smoothstep(30, 34, r));
  // gentle swells on the mesa top (flat under the court)
  h += smoothstep(26, 60, r) * (fbm(noise, x * 0.03 + 3, z * 0.03 + 7, 3) - 0.45) * 2.2;
  const d = r - rimRadius(theta);
  if (d > -4) {
    // rim lip, then a stepped cliff, then talus
    const ledge = Math.floor(Math.max(0, d) / 3.2) * 0.0;
    h += -2.2 * smoothstep(-4, 0, d);
    h += -88 * smoothstep(0, 7.5, d) - ledge;
    h += -14 * smoothstep(7.5, 48, d);
    h += (fbm(noise, x * 0.012 + 11, z * 0.012 + 5, 4) - 0.5) * 10 * smoothstep(20, 80, d);
  }
  // far ring of cliffs / mesas closing the horizon
  h += smoothstep(2800, 5200, r) * (230 + 130 * Math.sin(theta * 4 + 0.6) + 70 * Math.sin(theta * 11)) * smoothstep(0.35, 0.55, fbm(noise, theta * 8 + 20, 3, 3) + 0.15);
  return h;
}

// Polar mesh: dense rings around the rim, sparse far away.
export function makeMesaGeometry(level = 'high') {
  const angles = level === 'low' ? 160 : 256;
  const radii = [];
  for (let r = 0; r < 50; r += 5) radii.push(r);
  for (let r = 50; r < 135; r += level === 'low' ? 1.4 : 0.85) radii.push(r);
  for (let r = 135; r < 420; r += 7) radii.push(r);
  let r = 420;
  while (r < 6500) {
    radii.push(r);
    r *= 1.09;
  }
  radii.push(6500);
  const positions = [];
  const uvs = [];
  const indices = [];
  const row = angles + 1;
  radii.forEach((radius) => {
    for (let a = 0; a <= angles; a += 1) {
      const theta = (a / angles) * Math.PI * 2;
      const x = Math.cos(theta) * radius;
      const z = Math.sin(theta) * radius;
      positions.push(x, mesaHeight(x, z), z);
      uvs.push(x / 4, -z / 4);
    }
  });
  for (let i = 0; i < radii.length - 1; i += 1) {
    for (let a = 0; a < angles; a += 1) {
      const p = i * row + a;
      const q = p + row;
      indices.push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// A sandstone butte or spire: talus skirt, near-vertical layered walls, flat top.
export function makeButteGeometry(seed, radius, height, { segments = 72, rings = 44, spire = false } = {}) {
  const rand = seededRandom(seed);
  const n = makeNoise2D(seed * 13 + 5, 64);
  const positions = [];
  const uvs = [];
  const indices = [];
  const talusTop = spire ? 0.22 : 0.33;
  const offset = rand() * 100;
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const y = t * height;
    let base;
    if (t < talusTop) {
      const k = t / talusTop;
      base = radius * (1.95 - 0.95 * Math.pow(k, 0.55));
    } else {
      const k = (t - talusTop) / (1 - talusTop);
      base = radius * (1 - 0.1 * k - (spire ? 0.25 * k * k : 0));
      // horizontal ledges where harder layers stick out
      base *= 1 + 0.035 * Math.sign(Math.sin(k * 9.0 + seed)) * (1 - k * 0.5);
    }
    for (let a = 0; a <= segments; a += 1) {
      const theta = (a / segments) * Math.PI * 2;
      const wobble = 1 + 0.18 * (fbm(n, theta * 2.2 + offset, y / 35, 4) - 0.5) + 0.06 * (n(theta * 14 + offset, y / 8) - 0.5);
      const rr = base * wobble;
      positions.push(Math.cos(theta) * rr, y, Math.sin(theta) * rr);
      uvs.push(a / segments, t);
    }
  }
  const row = segments + 1;
  for (let i = 0; i < rings; i += 1) {
    for (let a = 0; a < segments; a += 1) {
      const p = i * row + a;
      const q = p + row;
      indices.push(p, q, p + 1, p + 1, q, q + 1);
    }
  }
  // flat cap
  const capCenter = positions.length / 3;
  positions.push(0, height + 0.5, 0);
  uvs.push(0.5, 1);
  const top = rings * row;
  for (let a = 0; a < segments; a += 1) indices.push(top + a, capCenter, top + a + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
