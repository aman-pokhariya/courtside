// Building blocks for the street venues (Gully Court and Under the Bridge).
//
//  - Geometry helpers that build many small parts and merge them into a few
//    big meshes (one draw call per material), with world-space UVs so every
//    texture tiles at a real-world size.
//  - patchStreetMaterial(): adds two things to a MeshStandardMaterial:
//      * weathering: rain streaks, a damp band near the ground and blotches,
//        computed from the world position (no extra textures needed)
//      * camera fade: each building has a "block" number; when a building
//        stands between the camera and the player it dissolves (screen-door
//        dither, so no transparency sorting), and comes back when clear.
//  - useOccluderFade(): decides every frame which blocks to dissolve.
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { live } from '../../state/live.js';

export const MAX_BLOCKS = 48;

export function seeded(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------- geometry collection ----------

// Collects geometries per material key; build() merges each bucket.
export class PartBucket {
  constructor() {
    this.parts = new Map();
  }

  add(key, geometry, { color = '#ffffff', block = 0, tile = 2.5, uv = 'world' } = {}) {
    const g = geometry;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (uv === 'world') worldUV(g, tile);
    else if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    setColor(g, color);
    tagBlock(g, block);
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
    return g;
  }

  build() {
    const out = {};
    for (const [key, list] of this.parts) {
      const indexed = list.filter((g) => g.index);
      const plain = list.filter((g) => !g.index).map((g) => g);
      const all = [...indexed, ...plain.map((g) => {
        const copy = g.clone();
        copy.setIndex([...Array(copy.attributes.position.count).keys()]);
        return copy;
      })];
      for (const g of all) {
        for (const name of Object.keys(g.attributes)) {
          if (!['position', 'normal', 'uv', 'color', 'aBlock'].includes(name)) g.deleteAttribute(name);
        }
        g.morphAttributes = {};
      }
      const merged = mergeGeometries(all, false);
      if (merged) {
        merged.computeBoundingSphere();
        out[key] = merged;
      }
      list.forEach((g) => g.dispose());
    }
    this.parts.clear();
    return out;
  }
}

// Planar UVs in metres / tile, picked from the face normal (box-style projection).
export function worldUV(geometry, tile = 2.5) {
  const pos = geometry.attributes.position;
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const nor = geometry.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    let u;
    let v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geometry;
}

export function setColor(geometry, color) {
  const c = new THREE.Color(color);
  const count = geometry.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geometry;
}

export function tagBlock(geometry, block) {
  const count = geometry.attributes.position.count;
  geometry.setAttribute('aBlock', new THREE.BufferAttribute(new Float32Array(count).fill(block), 1));
  return geometry;
}

// Remap a geometry's 0..1 UVs into a sub-rectangle of an atlas.
export function remapUV(geometry, u0, v0, u1, v1) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  uv.needsUpdate = true;
  return geometry;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

// Axis-aligned box from two corners, then an optional transform.
export function boxGeo(x0, y0, z0, x1, y1, z1, matrix) {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  if (matrix) g.applyMatrix4(matrix);
  return g;
}

export function placed(geometry, { position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1] } = {}, matrix) {
  _m.compose(_p.set(...position), _q.setFromEuler(_e.set(...rotation)), _s.set(...scale));
  geometry.applyMatrix4(_m);
  if (matrix) geometry.applyMatrix4(matrix);
  return geometry;
}

// Thin cylinder between two points.
export function rodGeo(a, b, radius = 0.02, radial = 6) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const g = new THREE.CylinderGeometry(radius, radius, len, radial, 1, false);
  g.translate(0, len / 2, 0);
  const dir = B.clone().sub(A).normalize();
  _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  _m.compose(A, _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m);
  return g;
}

// Points of a hanging cable between a and b (parabolic sag, good enough).
export function catenary(a, b, sag = 0.6, segments = 18) {
  const pts = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    pts.push(new THREE.Vector3(
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t),
      a[2] + (b[2] - a[2]) * t,
    ));
  }
  return pts;
}

export function cableGeo(points, radius = 0.014, radial = 4) {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, Math.max(8, points.length * 2), radius, radial, false);
}

// ---------- material patch ----------

export function createFadeUniform() {
  return { value: new Float32Array(MAX_BLOCKS).fill(1) };
}

const NOISE_GLSL = /* glsl */ `
float kitHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float kitNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(kitHash(i), kitHash(i + vec2(1.0, 0.0)), u.x), mix(kitHash(i + vec2(0.0, 1.0)), kitHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
`;

// grime: 0 = clean, 1 = old Indian plaster / concrete
export function patchStreetMaterial(material, { fade, grime = 0, groundY = 0 } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uKitFade = fade ?? createFadeUniform();
    shader.uniforms.uKitGrime = { value: grime };
    shader.uniforms.uKitGround = { value: groundY };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aBlock;
uniform float uKitFade[${MAX_BLOCKS}];
varying float vKitFade;
varying vec3 vKitPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec4 kitWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    kitWorld = instanceMatrix * kitWorld;
  #endif
  kitWorld = modelMatrix * kitWorld;
  vKitPos = kitWorld.xyz;
  vKitFade = uKitFade[int(aBlock + 0.5)];
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uKitGrime;
uniform float uKitGround;
varying float vKitFade;
varying vec3 vKitPos;
${NOISE_GLSL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (vKitFade < 0.999) {
  float kitDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (kitDither >= vKitFade) discard;
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
if (uKitGrime > 0.0) {
  float h = vKitPos.y - uKitGround;
  float along = vKitPos.x * 0.83 + vKitPos.z * 1.17;
  float streakN = kitNoise(vec2(along * 2.6, h * 0.09)) * 0.7 + kitNoise(vec2(along * 7.0, h * 0.35)) * 0.3;
  float streak = smoothstep(0.52, 0.9, streakN) * (0.35 + 0.65 * smoothstep(1.0, 7.0, h));
  float damp = 1.0 - smoothstep(0.05, 1.25, h);
  float blotch = kitNoise(vec2(along * 0.55, h * 0.5)) - 0.5;
  float grime = clamp(streak * 0.42 + damp * 0.34 + blotch * 0.2, 0.0, 0.7) * uKitGrime;
  diffuseColor.rgb *= 1.0 - grime;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.88, 0.8), damp * 0.5 * uKitGrime);
}`);
  };
  material.customProgramCacheKey = () => `street-kit-${grime > 0 ? 'g' : 'n'}`;
  return material;
}

// ---------- camera fade ----------

const _c = new THREE.Vector3();
const _t = new THREE.Vector3();

function segmentHitsBox(a, b, box) {
  let t0 = 0;
  let t1 = 1;
  for (const axis of ['x', 'y', 'z']) {
    const d = b[axis] - a[axis];
    const min = box.min[axis];
    const max = box.max[axis];
    if (Math.abs(d) < 1e-6) {
      if (a[axis] < min || a[axis] > max) return false;
    } else {
      let ta = (min - a[axis]) / d;
      let tb = (max - a[axis]) / d;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta);
      t1 = Math.min(t1, tb);
      if (t0 > t1) return false;
    }
  }
  return true;
}

// boxes: array of { block, box: THREE.Box3 } (block 0 is never faded).
// Pass boxes already grown by a small margin (e.g. box.expandByScalar(0.35)).
const _goal = new Float32Array(MAX_BLOCKS);
export function useOccluderFade(fade, boxes, { speed = 7 } = {}) {
  useFrame(({ camera }, delta) => {
    const values = fade.value;
    const p = live.player.position;
    _c.copy(camera.position);
    _t.set(p.x, 1.4, p.z);
    const goal = _goal.fill(1);
    for (const { block, box } of boxes) {
      if (!block) continue;
      if (box.containsPoint(_c) || segmentHitsBox(_c, _t, box)) goal[block] = 0;
    }
    const k = Math.min(1, delta * speed);
    for (let i = 1; i < MAX_BLOCKS; i += 1) values[i] += (goal[i] - values[i]) * k;
  });
}

export function configureTexture(texture, { srgb = false, anisotropy = 8, repeat } = {}) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  if (repeat) texture.repeat.set(...repeat);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}
