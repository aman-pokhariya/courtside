// Building blocks for the outdoor nature venues (park + snow): textures made
// from real Poly Haven photos, instanced trees, grass tufts, chain-link and a
// shader trick that dissolves scenery standing between the camera and the
// player (so trees, fences and benches never hide the action).
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { live } from '../../state/live.js';

export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Occluder fade: fragments close to the camera, or inside a tube between the
// camera and the player, are dithered away. Uniforms are shared by every
// material that uses it and updated once per frame by <OccluderFadeDriver />.
// ---------------------------------------------------------------------------
export const fadeUniforms = {
  uFocus: { value: new THREE.Vector3(0, 1.2, 8) },
  uFadeNear: { value: 2.5 },
  uFadeFar: { value: 6.5 },
  uFadeRadius: { value: 2.2 },
};

export function OccluderFadeDriver() {
  useFrame(() => {
    const p = live.player.position;
    fadeUniforms.uFocus.value.set(p.x, 1.3, p.z);
  });
  return null;
}

const FADE_VERTEX_DECL = 'varying vec3 vFadeWorld;';
const FADE_VERTEX = `
  {
    vec4 fadePos = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      fadePos = instanceMatrix * fadePos;
    #endif
    vFadeWorld = (modelMatrix * fadePos).xyz;
  }`;
const FADE_FRAGMENT_DECL = `
  varying vec3 vFadeWorld;
  uniform vec3 uFocus;
  uniform float uFadeNear;
  uniform float uFadeFar;
  uniform float uFadeRadius;`;
const FADE_FRAGMENT = `
  {
    float keep = clamp((distance(vFadeWorld, cameraPosition) - uFadeNear) / (uFadeFar - uFadeNear), 0.0, 1.0);
    vec3 seg = uFocus - cameraPosition;
    float segLen2 = max(dot(seg, seg), 1e-4);
    float t = dot(vFadeWorld - cameraPosition, seg) / segLen2;
    if (t > 0.0 && t < 0.88) {
      float dSeg = distance(vFadeWorld, cameraPosition + seg * t);
      keep = min(keep, smoothstep(uFadeRadius * 0.55, uFadeRadius, dSeg));
    }
    float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (keep < 0.999 && dither > keep) discard;
  }`;

// Adds the fade (and optional extra shader edits) to a built-in material.
// extra(shader) may edit shader code further; `key` must be unique per variant.
export function withOccluderFade(material, key = 'basic', extra = null) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, fadeUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${FADE_VERTEX_DECL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${FADE_VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FADE_FRAGMENT_DECL}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FADE_FRAGMENT}`);
    extra?.(shader);
  };
  material.customProgramCacheKey = () => `occluder-fade:${key}`;
  return material;
}

// ---------------------------------------------------------------------------
// Textures
// ---------------------------------------------------------------------------
export function tiled(texture, repeatX, repeatY = repeatX, { srgb = false, anisotropy = 8 } = {}) {
  const t = texture.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = anisotropy;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Photo leaves (colour + separate alpha photo) -> one RGBA atlas canvas.
function leafAtlas(diffImage, alphaImage) {
  const w = diffImage.width;
  const h = diffImage.height;
  const color = canvas(w, h);
  const cctx = color.getContext('2d', { willReadFrequently: true });
  cctx.drawImage(diffImage, 0, 0, w, h);
  const alpha = canvas(w, h);
  const actx = alpha.getContext('2d', { willReadFrequently: true });
  actx.drawImage(alphaImage, 0, 0, w, h);
  const c = cctx.getImageData(0, 0, w, h);
  const a = actx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < c.data.length; i += 4) c.data[i + 3] = a[i];
  cctx.putImageData(c, 0, 0);
  return color;
}

// A dense, natural leaf cluster painted from photographed leaves. Leaves point
// outwards from the middle, lower leaves are darker (self-shadow).
// cells: [x, y, w, h] in 0..1 atlas space, one per leaf photo.
export function makeLeafClusterTexture(diffImage, alphaImage, cells, { size = 512, count = 95, seed = 3, hue = 0, brightness = 1 } = {}) {
  const atlas = leafAtlas(diffImage, alphaImage);
  const out = canvas(size, size);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  const r = rng(seed);
  const R = size * 0.4;
  for (let i = 0; i < count; i += 1) {
    const rad = Math.sqrt(r()) * R;
    const ang = r() * Math.PI * 2;
    const x = size / 2 + Math.cos(ang) * rad;
    const y = size / 2 + Math.sin(ang) * rad;
    const [cx, cy, cw, ch] = cells[Math.floor(r() * cells.length)];
    const sw = cw * atlas.width;
    const sh = ch * atlas.height;
    const leafH = size * (0.15 + r() * 0.09);
    const leafW = leafH * (sw / sh);
    const lower = (y / size - 0.5) * 2; // -1 top .. 1 bottom
    const light = brightness * (1.05 - lower * 0.22 - (1 - rad / R) * 0.18 + (r() - 0.5) * 0.25);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang + Math.PI / 2 + (r() - 0.5) * 1.1);
    ctx.filter = `brightness(${light.toFixed(3)}) saturate(${(0.85 + r() * 0.35).toFixed(2)}) hue-rotate(${(hue + (r() - 0.5) * 14).toFixed(1)}deg)`;
    ctx.drawImage(atlas, cx * atlas.width, cy * atlas.height, sw, sh, -leafW / 2, -leafH, leafW, leafH);
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(out);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Fir twig sprites (colour + alpha photos) -> RGBA texture used as-is.
export function makeAlphaTexture(diffImage, alphaImage) {
  const t = new THREE.CanvasTexture(leafAtlas(diffImage, alphaImage));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Grass tuft sprite: thin curved blades in several greens.
export function makeGrassTuftTexture({ seed = 5, palette = ['#4f6b2c', '#5d7a33', '#6f8a3c', '#3f5a24', '#7d9447', '#8f9a52'] } = {}) {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const r = rng(seed);
  for (let i = 0; i < 90; i += 1) {
    const x = S * (0.08 + r() * 0.84);
    const h = S * (0.35 + r() * 0.6);
    const bend = (r() - 0.5) * S * 0.35;
    const w = 2 + r() * 3.5;
    ctx.strokeStyle = palette[Math.floor(r() * palette.length)];
    ctx.globalAlpha = 0.85 + r() * 0.15;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, S);
    ctx.quadraticCurveTo(x + bend * 0.3, S - h * 0.6, x + bend, S - h);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Galvanised chain-link: one diamond per tile.
export function makeChainLinkTexture() {
  const S = 64;
  const c = canvas(S, S);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.strokeStyle = '#d9dee2';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(0, S / 2);
  ctx.lineTo(S / 2, 0);
  ctx.lineTo(S, S / 2);
  ctx.lineTo(S / 2, S);
  ctx.closePath();
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Large-scale colour variation (breaks up texture tiling on big ground planes).
export function makeMacroNoiseTexture(seed = 9, size = 256) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const r = rng(seed);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 380; i += 1) {
    const x = r() * size;
    const y = r() * size;
    const rad = 6 + r() * 38;
    const v = Math.round(128 + (r() - 0.5) * 120);
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${v},${v},${v},0.45)`);
    g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    ctx.fillStyle = g;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      ctx.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// Ground material helper: multiplies the albedo by a large-scale noise map
// sampled in world space, so a 1k photo texture doesn't visibly repeat.
export function withMacroVariation(material, macroTexture, { scale = 1 / 55, strength = 0.55, key = 'macro', tint = null, tintAmount = 0 } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMacro = { value: macroTexture };
    shader.uniforms.uMacroScale = { value: scale };
    shader.uniforms.uMacroStrength = { value: strength };
    shader.uniforms.uTint = { value: new THREE.Color(tint ?? '#ffffff') };
    shader.uniforms.uTintAmount = { value: tintAmount };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMacroUv;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMacroUv = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMacroUv;\nuniform sampler2D uMacro;\nuniform float uMacroScale;\nuniform float uMacroStrength;\nuniform vec3 uTint;\nuniform float uTintAmount;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float macroA = texture2D(uMacro, vMacroUv * uMacroScale).r;
        float macroB = texture2D(uMacro, vMacroUv * uMacroScale * 0.23 + 0.37).r;
        float lumT = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = mix(diffuseColor.rgb, lumT * uTint, uTintAmount);
        diffuseColor.rgb *= mix(1.0, (macroA * 0.6 + macroB * 0.4) * 2.0, uMacroStrength);`);
  };
  material.customProgramCacheKey = () => `macro:${key}`;
  return material;
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------
function orientedCylinder(from, to, r0, r1, radial = 7) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, radial, 1, true);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyQuaternion(q);
  g.translate(from.x, from.y, from.z);
  return g;
}

// Cards scattered on an ellipsoid shell, with normals pointing out of the
// shell so the canopy lights up like a volume instead of flat planes.
function canopyCards({ center, radii, count, sizeRange, r, upBias = 0.3 }) {
  const pos = [];
  const nor = [];
  const uv = [];
  const corner = [[-0.5, -0.5, 0, 0], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 1], [-0.5, -0.5, 0, 0], [0.5, 0.5, 1, 1], [-0.5, 0.5, 0, 1]];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < count; i += 1) {
    // point on/in the shell (bias outwards)
    const u = r() * 2 - 1;
    const th = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const shell = 0.62 + Math.pow(r(), 0.5) * 0.38;
    const p = new THREE.Vector3(Math.cos(th) * s * radii[0], u * radii[1], Math.sin(th) * s * radii[2]).multiplyScalar(shell).add(center);
    const size = sizeRange[0] + r() * (sizeRange[1] - sizeRange[0]);
    e.set((r() - 0.5) * Math.PI, r() * Math.PI * 2, (r() - 0.5) * Math.PI);
    q.setFromEuler(e);
    for (const [cx, cy, cu, cv] of corner) {
      v.set(cx * size, cy * size, 0).applyQuaternion(q).add(p);
      pos.push(v.x, v.y, v.z);
      n.subVectors(v, center);
      n.y += upBias * radii[1];
      n.normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(cu, cv);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// A broadleaf park tree (oak/plane-like). Returns { wood, leaves } geometries
// with the base at the origin, about 9-11 m tall.
export function buildBroadleafTree(seed = 1) {
  const r = rng(seed);
  const trunkH = 3.2 + r() * 1.2;
  const lean = new THREE.Vector3((r() - 0.5) * 0.5, trunkH, (r() - 0.5) * 0.5);
  const parts = [orientedCylinder(new THREE.Vector3(0, -0.2, 0), lean, 0.36 + r() * 0.08, 0.22, 10)];
  const crown = new THREE.Vector3(lean.x, trunkH + 2.6 + r() * 0.8, lean.z);
  const branches = 5 + Math.floor(r() * 3);
  for (let i = 0; i < branches; i += 1) {
    const a = (i / branches) * Math.PI * 2 + r() * 0.6;
    const start = lean.clone().multiplyScalar(0.78 + r() * 0.22);
    const end = new THREE.Vector3(Math.cos(a) * (2.2 + r() * 1.4), trunkH + 1.6 + r() * 2.2, Math.sin(a) * (2.2 + r() * 1.4)).add(new THREE.Vector3(lean.x, 0, lean.z));
    parts.push(orientedCylinder(start, end, 0.15, 0.05, 6));
    const mid = start.clone().lerp(end, 0.6);
    const twig = end.clone().add(new THREE.Vector3((r() - 0.5) * 1.6, 0.9 + r() * 0.8, (r() - 0.5) * 1.6));
    parts.push(orientedCylinder(mid, twig, 0.07, 0.025, 5));
  }
  parts.push(orientedCylinder(lean, crown, 0.2, 0.08, 7));
  const wood = mergeGeometries(parts.map((g) => g.toNonIndexed()));
  parts.forEach((g) => g.dispose());
  const canopyCenter = new THREE.Vector3(lean.x, trunkH + 2.9, lean.z);
  const radii = [3.4 + r() * 0.9, 2.6 + r() * 0.6, 3.4 + r() * 0.9];
  const leaves = canopyCards({ center: canopyCenter, radii, count: 78, sizeRange: [2.0, 3.0], r, upBias: 0.25 });
  return { wood, leaves, height: canopyCenter.y + radii[1] };
}

// A conifer: trunk + whorls of twig cards (cone silhouette). Each card vertex
// carries a 'snow' amount (top surfaces of the whorls) for snowy materials.
// rects: sprite rectangles [x, y, w, h] in the twig atlas (image space, top-left origin).
export function buildPineTree(seed = 1, { height = 12, rects = [[0, 0, 1, 1]] } = {}) {
  const r = rng(seed);
  const trunk = orientedCylinder(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0, height * 0.97, 0), 0.32 * (height / 12), 0.05, 8).toNonIndexed();
  const pos = [];
  const nor = [];
  const uv = [];
  const snow = [];
  const whorls = Math.round(height * 1.25);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let w = 0; w < whorls; w += 1) {
    const t = w / (whorls - 1); // 0 bottom .. 1 top
    const y = height * (0.16 + t * 0.8);
    const radius = (1 - t) * height * 0.27 + 0.35;
    const cards = Math.max(5, Math.round(6 + radius * 5));
    for (let c = 0; c < cards; c += 1) {
      const a = (c / cards) * Math.PI * 2 + r() * 0.5 + w * 0.7;
      const len = radius * (0.85 + r() * 0.35) + 0.5;
      const width = 0.75 + radius * 0.35;
      const droop = 0.35 + r() * 0.25;
      const [rx, ry, rw, rh] = rects[Math.floor(r() * rects.length)];
      const cardSnow = 0.25 + r() * 0.75;
      // card lies along the branch, from trunk outwards, tilted down
      e.set(0, -a, 0);
      q.setFromEuler(e);
      const corners = [
        [0, -width / 2, 0], [len, -width / 2, 0], [len, width / 2, 1],
        [0, -width / 2, 0], [len, width / 2, 1], [0, width / 2, 1],
      ];
      for (const [cx, cz, cv] of corners) {
        const tilt = 0.15 + (cx / len) * droop;
        v.set(cx, 0.15 - cx * tilt + (r() - 0.5) * 0.05, cz * (0.55 + 0.45 * (cx / len))).applyQuaternion(q);
        v.y += y;
        pos.push(v.x, v.y, v.z);
        n.set(v.x, radius * 0.9 + 0.6, v.z).normalize();
        nor.push(n.x, n.y, n.z);
        uv.push(rx + cv * rw, 1 - ry - rh + (cx / len) * rh);
        snow.push(Math.min(1, cardSnow * (1.05 - (cx / len) * 0.45)));
      }
    }
  }
  const twigs = new THREE.BufferGeometry();
  twigs.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  twigs.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  twigs.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  twigs.setAttribute('snow', new THREE.Float32BufferAttribute(snow, 1));
  return { trunk, twigs, height };
}

// Places instances: [{x, z, rot, s}] -> InstancedMesh matrices.
export function setInstances(mesh, items) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  items.forEach((it, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.rot ?? 0);
    s.setScalar(it.s ?? 1);
    if (it.sy) s.y = it.sy;
    p.set(it.x, it.y ?? 0, it.z);
    m.compose(p, q, s);
    mesh.setMatrixAt(i, m);
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

// Random points in an annulus, keeping clear of a rectangle around the court.
export function scatter({ count, seed, minR, maxR, clear = [26, 34], angle = [0, Math.PI * 2], avoid = [] }) {
  const r = rng(seed);
  const out = [];
  let guard = 0;
  while (out.length < count && guard < count * 60) {
    guard += 1;
    const a = angle[0] + r() * (angle[1] - angle[0]);
    const d = minR + Math.sqrt(r()) * (maxR - minR);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    if (Math.abs(x) < clear[0] && Math.abs(z) < clear[1]) continue;
    if (avoid.some(([ax, az, ar]) => (x - ax) ** 2 + (z - az) ** 2 < ar * ar)) continue;
    if (out.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 16)) continue;
    out.push({ x, z, rot: r() * Math.PI * 2, s: 0.8 + r() * 0.45, r: r() });
  }
  return out;
}
