// Alpine Court: a cleared mountain court in winter. Wet slate-blue acrylic,
// ploughed snow banks, snow-laden firs built from photographed fir twigs, a
// timber lodge with warm windows and a smoking chimney, snowy peaks on the
// horizon and gently falling snow, under a real low-sun winter sky (Poly Haven).
import { useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';
import CourtLines from '../shared/CourtLines.jsx';
import { VenueHoops } from '../shared/Hoop.jsx';
import VenueEnvironment from '../shared/VenueEnvironment.jsx';
import VenueSun from '../shared/VenueSun.jsx';
import {
  buildPineTree,
  makeAlphaTexture,
  makeMacroNoiseTexture,
  OccluderFadeDriver,
  rng,
  scatter,
  setInstances,
  tiled,
  withMacroVariation,
  withOccluderFade,
} from '../park/natureKit.js';

const BASE = publicUrl('venues/snow/');
const SHARED = publicUrl('venues/park/'); // the asphalt normal map is shared with the park venue
// Sun position measured from the HDRI.
const SUN_DIR = [0.7684, 0.3078, 0.5611];
const SLAB = { x: 16.6, z: 26.8 };
const COURT_IN = { x: 10.613, z: 20.631 };
const TWIG_RECTS = [[0.19, 0.05, 0.24, 0.27], [0.65, 0.07, 0.3, 0.3], [0.29, 0.38, 0.27, 0.4], [0.61, 0.41, 0.34, 0.35]];

export const look = { exposure: 0.92, bloom: 0.28, contrast: 0.05, saturation: -0.04 };

function keepNormalUnflipped(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    '#include <normal_fragment_begin>\n  normal = normalize( vNormal );',
  );
}

// ---------- Court: wet slate-blue acrylic with a dusting of snow ----------
function makeCourtTextures() {
  const W = 1024;
  const ppm = W / (SLAB.x * 2);
  const H = Math.round(SLAB.z * 2 * ppm);
  const color = document.createElement('canvas');
  color.width = W;
  color.height = H;
  const rough = document.createElement('canvas');
  rough.width = W / 4;
  rough.height = Math.round(H / 4);
  const ctx = color.getContext('2d');
  const rctx = rough.getContext('2d');
  const r = rng(5);
  const px = (x) => (x + SLAB.x) * ppm;
  const pz = (z) => (z + SLAB.z) * ppm;

  ctx.fillStyle = 'rgb(58, 61, 66)'; // bare asphalt apron
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgb(47, 72, 97)'; // slate-blue acrylic
  ctx.fillRect(px(-COURT_IN.x), pz(-COURT_IN.z), COURT_IN.x * 2 * ppm, COURT_IN.z * 2 * ppm);
  for (let i = 0; i < 22000; i += 1) {
    const v = r() < 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.02 + r() * 0.04})`;
    ctx.fillRect(r() * W, r() * H, 1.5, 1.5);
  }
  // roughness: mostly 0.62, wet puddles and icy sheen much lower
  rctx.fillStyle = 'rgb(158,158,158)';
  rctx.fillRect(0, 0, rough.width, rough.height);
  const patch = (c, x, y, rad, col) => {
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y, rad, rad * (0.5 + r() * 0.5), r() * Math.PI, 0, Math.PI * 2);
    c.fill();
  };
  for (let i = 0; i < 36; i += 1) {
    const x = r() * W;
    const y = r() * H;
    const rad = (1.5 + r() * 4.5) * ppm;
    patch(ctx, x, y, rad, 'rgba(18,24,32,0.28)'); // damp = darker
    patch(rctx, x / 4, y / 4, rad / 4, 'rgba(30,30,30,0.95)'); // damp = glossy
  }
  // snow blown in along the edges and in the corners
  const edge = 2.4 * ppm;
  for (let i = 0; i < 2600; i += 1) {
    const side = Math.floor(r() * 4);
    const d = Math.pow(r(), 2.4) * edge;
    const along = r();
    const x = side === 0 ? d : side === 1 ? W - d : along * W;
    const y = side === 2 ? d : side === 3 ? H - d : along * H;
    const rad = 2 + r() * 9;
    const a = 0.25 + (1 - d / edge) * 0.6;
    ctx.fillStyle = `rgba(236,241,247,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * (0.4 + r() * 0.6), r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    rctx.fillStyle = `rgba(235,235,235,${a.toFixed(3)})`;
    rctx.fillRect(x / 4 - rad / 4, y / 4 - rad / 4, rad / 2, rad / 2);
  }
  // shovel / plough streaks
  for (let i = 0; i < 40; i += 1) {
    const x = r() * W;
    const y = r() * H;
    ctx.strokeStyle = `rgba(225,232,240,${0.06 + r() * 0.08})`;
    ctx.lineWidth = 6 + r() * 16;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 300);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  return { map, roughnessMap };
}

function CourtSlab({ textures }) {
  const surface = useMemo(makeCourtTextures, []);
  const materials = useMemo(() => {
    const top = new THREE.MeshStandardMaterial({
      map: surface.map,
      roughnessMap: surface.roughnessMap,
      roughness: 1,
      normalMap: tiled(textures.asphaltNor, 14, 22.7),
      normalScale: new THREE.Vector2(0.5, 0.5),
      metalness: 0,
      envMapIntensity: 1.1,
    });
    const curb = new THREE.MeshStandardMaterial({ color: '#7d8186', roughness: 0.9 });
    return [curb, curb, top, curb, curb, curb];
  }, [surface, textures]);
  useEffect(() => () => {
    surface.map.dispose();
    surface.roughnessMap.dispose();
    materials[2].normalMap.dispose();
    materials.forEach((m) => m.dispose());
  }, [surface, materials]);
  return (
    <mesh position={[0, -0.07, 0]} receiveShadow material={materials}>
      <boxGeometry args={[SLAB.x * 2, 0.14, SLAB.z * 2]} />
    </mesh>
  );
}

// ---------- Snow ground + ploughed banks ----------
function useSnowMaterial(textures, repeat, key) {
  return useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      map: tiled(textures.snowDiff, repeat, repeat, { srgb: true }),
      normalMap: tiled(textures.snowNor, repeat, repeat),
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: tiled(textures.snowRough, repeat, repeat),
      roughness: 1,
      color: '#f2f6ff',
    });
    return withMacroVariation(m, makeMacroNoiseTexture(13), { scale: 1 / 40, strength: 0.18, key });
  }, [textures, repeat, key]);
}

function SnowGround({ textures }) {
  const material = useSnowMaterial(textures, 110, 'snow-ground');
  useEffect(() => () => { material.map.dispose(); material.normalMap.dispose(); material.roughnessMap.dispose(); material.dispose(); }, [material]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow material={material}>
      <planeGeometry args={[440, 440]} />
    </mesh>
  );
}

function makeLumpGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 4);
  const r = rng(seed);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  const bumps = Array.from({ length: 7 }, () => [new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.08 + r() * 0.12]);
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    let d = 1;
    for (const [dir, amt] of bumps) d += Math.max(0, v.dot(dir)) ** 3 * amt;
    d += (r() - 0.5) * 0.025;
    v.multiplyScalar(d);
    if (v.y < 0) v.y *= 0.2; // flat bottom sitting on the ground
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function SnowBanks({ textures }) {
  const geometry = useMemo(() => makeLumpGeometry(3), []);
  const material = useSnowMaterial(textures, 2, 'snow-bank');
  const fadeMaterial = useMemo(() => withOccluderFade(material, 'snow-bank-fade'), [material]);
  const items = useMemo(() => {
    const r = rng(17);
    const list = [];
    const addRun = (fixed, axis, from, to, sign) => {
      for (let t = from; t < to; t += 2.1 + r() * 0.9) {
        const out = 1.2 + r() * 1.6;
        const x = axis === 'z' ? sign * (fixed + out) : t;
        const z = axis === 'z' ? t : sign * (fixed + out);
        list.push({ x, z, y: -0.05, rot: r() * Math.PI, s: 1.5 + r() * 1.1, sy: 0.55 + r() * 0.75 });
      }
    };
    addRun(SLAB.x, 'z', -SLAB.z - 2, -3, 1); // gap = shovelled entrance
    addRun(SLAB.x, 'z', 3, SLAB.z + 2, 1);
    addRun(SLAB.x, 'z', -SLAB.z - 2, SLAB.z + 2, -1);
    addRun(SLAB.z, 'x', -SLAB.x - 2, SLAB.x + 2, 1);
    addRun(SLAB.z, 'x', -SLAB.x - 2, SLAB.x + 2, -1);
    return list;
  }, []);
  useEffect(() => () => { geometry.dispose(); }, [geometry]);
  return <instancedMesh ref={(mesh) => mesh && setInstances(mesh, items)} args={[geometry, fadeMaterial, items.length]} castShadow receiveShadow />;
}

// ---------- Snow-laden firs ----------
const PINE_NEAR = [
  { x: -24, z: -33, rot: 0.4, s: 1 }, { x: 27, z: -31, rot: 2.2, s: 0.9 }, { x: -29, z: 18, rot: 1.4, s: 1.1 },
  { x: 28, z: 24, rot: 3.3, s: 0.85 }, { x: 6, z: -40, rot: 5.1, s: 1.15 }, { x: -12, z: 41, rot: 0.8, s: 1 },
];
const PINE_FAR = scatter({ count: 70, seed: 99, minR: 40, maxR: 150, clear: [31, 38], avoid: [[-34, -50, 16]] });

function PineForest({ textures }) {
  const variants = useMemo(() => [
    buildPineTree(4, { height: 11, rects: TWIG_RECTS }),
    buildPineTree(9, { height: 14, rects: TWIG_RECTS }),
    buildPineTree(21, { height: 17, rects: TWIG_RECTS }),
  ], []);
  const twigTexture = useMemo(() => makeAlphaTexture(textures.twigs.image, textures.twigsAlpha.image), [textures]);
  const needles = useMemo(() => withOccluderFade(new THREE.MeshStandardMaterial({
    map: twigTexture,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.82,
    color: '#b7c3ad',
  }), 'snow-needles', (shader) => {
    keepNormalUnflipped(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float snow;\nvarying float vSnow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnow = snow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSnow;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float snowMask = smoothstep(0.32, 0.85, vSnow) * (0.55 + 0.45 * smoothstep(0.15, 0.6, dot(diffuseColor.rgb, vec3(0.33))));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.97), clamp(snowMask, 0.0, 0.92));`);
  }), [twigTexture]);
  const needleDepth = useMemo(() => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: twigTexture, alphaTest: 0.45 }), [twigTexture]);
  const bark = useMemo(() => withOccluderFade(new THREE.MeshStandardMaterial({ map: tiled(textures.bark, 1, 4, { srgb: true }), color: '#8a7b6c', roughness: 0.95 }), 'snow-bark'), [textures]);
  const groups = useMemo(() => [true, false].flatMap((near) => variants.map((_, v) => ({
    v,
    near,
    items: (near ? PINE_NEAR : PINE_FAR).filter((_, i) => i % 3 === v),
  }))).filter((g) => g.items.length), [variants]);
  useEffect(() => () => {
    variants.forEach(({ trunk, twigs }) => { trunk.dispose(); twigs.dispose(); });
    twigTexture.dispose();
    needles.dispose();
    needleDepth.dispose();
    bark.map.dispose();
    bark.dispose();
  }, [variants, twigTexture, needles, needleDepth, bark]);
  return (
    <group>
      {groups.map(({ v, near, items }) => (
        <group key={`${v}-${near}`}>
          <instancedMesh ref={(mesh) => mesh && setInstances(mesh, items)} args={[variants[v].trunk, bark, items.length]} castShadow={near} receiveShadow={near} />
          <instancedMesh
            ref={(mesh) => mesh && setInstances(mesh, items)}
            args={[variants[v].twigs, needles, items.length]}
            customDepthMaterial={needleDepth}
            castShadow={near}
            receiveShadow={near}
          />
        </group>
      ))}
    </group>
  );
}

// ---------- Mountains on the horizon (follow the camera like a skybox) ----------
function valueNoise(seed) {
  const r = rng(seed);
  const table = Array.from({ length: 512 }, () => r());
  const at = (i, j) => table[((i * 73 + j * 151) % 512 + 512) % 512];
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const tx = smooth(x - xi);
    const ty = smooth(y - yi);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * tx;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * tx;
    return a + (b - a) * ty;
  };
}

function buildMountains() {
  const noise = valueNoise(31);
  const ridged = (x, y) => {
    let sum = 0;
    let amp = 1;
    let f = 1;
    for (let o = 0; o < 5; o += 1) {
      const n = 1 - Math.abs(noise(x * f, y * f) * 2 - 1);
      sum += n * n * amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return sum / 1.6;
  };
  const SEG = 300;
  const RINGS = 18;
  const R0 = 150;
  const R1 = 205;
  const pos = [];
  const col = [];
  const idx = [];
  const rock = new THREE.Color('#59606b');
  const snowCol = new THREE.Color('#eef3f9');
  const c = new THREE.Color();
  const heights = [];
  for (let i = 0; i <= SEG; i += 1) {
    const a = (i / SEG) * Math.PI * 2;
    // big ranges in some directions, lower hills in others
    const range = 0.35 + 0.65 * Math.max(0, noise(Math.cos(a) * 1.6 + 5, Math.sin(a) * 1.6 + 5) * 1.5 - 0.25);
    for (let j = 0; j <= RINGS; j += 1) {
      const t = j / RINGS;
      const rad = R0 + (R1 - R0) * t;
      const profile = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.8;
      const h = ridged(Math.cos(a) * 3.2 + t * 1.3, Math.sin(a) * 3.2 + t * 1.1) * 58 * range * profile - 4;
      heights.push(h);
      pos.push(Math.cos(a) * rad, h, Math.sin(a) * rad);
    }
  }
  for (let i = 0; i < SEG; i += 1) {
    for (let j = 0; j < RINGS; j += 1) {
      const a0 = i * (RINGS + 1) + j;
      const b0 = (i + 1) * (RINGS + 1) + j;
      idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nor = g.attributes.normal;
  for (let k = 0; k < heights.length; k += 1) {
    const slope = 1 - Math.abs(nor.getY(k));
    const snowLine = 14 + noise(k * 0.37, 2.1) * 12;
    const snowy = THREE.MathUtils.smoothstep(heights[k], snowLine - 6, snowLine + 4) * (1 - THREE.MathUtils.smoothstep(slope, 0.42, 0.7));
    c.copy(rock).lerp(snowCol, Math.max(snowy, heights[k] < 3 ? 0.85 : 0));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

function Mountains() {
  const ref = useRef(null);
  const geometry = useMemo(buildMountains, []);
  useFrame(({ camera }) => {
    if (ref.current) ref.current.position.set(camera.position.x, 0, camera.position.z);
  });
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh ref={ref} geometry={geometry} frustumCulled={false}>
      <meshStandardMaterial vertexColors roughness={0.92} envMapIntensity={0.85} />
    </mesh>
  );
}

// ---------- Timber lodge with warm windows and chimney smoke ----------
function makeSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ChimneySmoke({ position }) {
  const texture = useMemo(makeSmokeTexture, []);
  const puffs = useRef([]);
  const COUNT = 18;
  const seeds = useMemo(() => Array.from({ length: COUNT }, (_, i) => ({ offset: i / COUNT, wobble: Math.random() * 6 })), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    seeds.forEach((s, i) => {
      const sprite = puffs.current[i];
      if (!sprite) return;
      const life = (t * 0.09 + s.offset) % 1;
      sprite.position.set(life * 5.5 + Math.sin(t * 0.6 + s.wobble) * 0.3, life * 9, life * 2.2);
      const size = 0.8 + life * 4.5;
      sprite.scale.set(size, size, 1);
      sprite.material.opacity = Math.sin(Math.PI * Math.min(1, life * 1.15)) * 0.4;
    });
  });
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group position={position}>
      {seeds.map((s, i) => (
        <sprite key={i} ref={(el) => { puffs.current[i] = el; }}>
          <spriteMaterial map={texture} color="#d9dde2" transparent depthWrite={false} opacity={0.3} />
        </sprite>
      ))}
    </group>
  );
}

function Lodge({ textures, position, rotation }) {
  const m = useMemo(() => ({
    planks: new THREE.MeshStandardMaterial({
      map: tiled(textures.planks, 3, 1.4, { srgb: true }),
      normalMap: tiled(textures.planksNor, 3, 1.4),
      roughness: 0.85,
      color: '#c9a888',
    }),
    roof: new THREE.MeshStandardMaterial({ color: '#3b2e25', roughness: 0.9 }),
    snow: new THREE.MeshStandardMaterial({ color: '#f1f5fb', roughness: 0.8 }),
    stone: new THREE.MeshStandardMaterial({ color: '#6d6a66', roughness: 0.95 }),
    trim: new THREE.MeshStandardMaterial({ color: '#2c2119', roughness: 0.8 }),
    window: new THREE.MeshStandardMaterial({ color: '#2a1606', emissive: '#ffae57', emissiveIntensity: 2.4, roughness: 0.4 }),
  }), [textures]);
  useEffect(() => () => Object.values(m).forEach((mat) => { mat.map?.dispose(); mat.normalMap?.dispose(); mat.dispose(); }), [m]);
  const W = 12;
  const D = 8;
  const H = 4;
  const pitch = 0.62;
  const roofLen = (D / 2 + 0.8) / Math.cos(pitch);
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, H / 2, 0]} material={m.planks} castShadow receiveShadow>
        <boxGeometry args={[W, H, D]} />
      </mesh>
      {/* gable ends */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * W / 2, H, 0]} rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]} material={m.planks}>
          <shapeGeometry args={[(() => {
            const s = new THREE.Shape();
            s.moveTo(-D / 2, 0);
            s.lineTo(D / 2, 0);
            s.lineTo(0, Math.tan(pitch) * D / 2);
            s.closePath();
            return s;
          })()]} />
        </mesh>
      ))}
      {/* roof slabs with a thick snow layer */}
      {[-1, 1].map((side) => (
        <group key={side} position={[0, H + Math.tan(pitch) * D / 4, side * D / 4]} rotation={[side * pitch, 0, 0]}>
          <mesh material={m.roof} castShadow receiveShadow>
            <boxGeometry args={[W + 1.4, 0.22, roofLen]} />
          </mesh>
          <mesh position={[0, 0.26, 0]} material={m.snow} castShadow receiveShadow>
            <boxGeometry args={[W + 1.5, 0.32, roofLen + 0.1]} />
          </mesh>
        </group>
      ))}
      {/* chimney */}
      <mesh position={[3.2, H + 2.4, -1]} material={m.stone} castShadow>
        <boxGeometry args={[1, 3.4, 1]} />
      </mesh>
      <mesh position={[3.2, H + 4.15, -1]} material={m.snow}>
        <boxGeometry args={[1.12, 0.14, 1.12]} />
      </mesh>
      <ChimneySmoke position={[3.2, H + 4.4, -1]} />
      {/* warm windows + door on the side facing the court */}
      {[-4, -1.3, 1.6, 4.2].map((x) => (
        <group key={x} position={[x, 2.1, D / 2 + 0.02]}>
          <mesh material={m.window}>
            <planeGeometry args={[1.3, 1.25]} />
          </mesh>
          <mesh position={[0, 0, 0.03]} material={m.trim}>
            <boxGeometry args={[0.07, 1.3, 0.04]} />
          </mesh>
          <mesh position={[0, -0.7, 0.06]} material={m.snow}>
            <boxGeometry args={[1.5, 0.12, 0.2]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0.1, 1.1, D / 2 + 0.03]} material={m.trim}>
        <planeGeometry args={[1.1, 2.2]} />
      </mesh>
      <pointLight position={[0, 2.2, D / 2 + 2.2]} color="#ffb066" intensity={14} distance={11} decay={2} />
      {/* stacked firewood and a snowdrift against the wall */}
      <mesh position={[-W / 2 - 0.8, 0.6, 1]} rotation={[0, 0, 0]} material={m.trim} castShadow>
        <boxGeometry args={[1.2, 1.2, 3]} />
      </mesh>
      <mesh position={[0, 0.15, D / 2 + 0.6]} scale={[W * 0.55, 0.35, 0.9]} material={m.snow} receiveShadow>
        <sphereGeometry args={[1, 24, 10]} />
      </mesh>
    </group>
  );
}

// ---------- Falling snow (GPU particles that wrap around the camera) ----------
function FallingSnow({ count = 2600 }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSize: { value: 70 }, uPixelRatio: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCam;
      uniform float uSize;
      uniform float uPixelRatio;
      attribute float aSeed;
      varying float vAlpha;
      void main() {
        vec3 box = vec3(46.0, 24.0, 46.0);
        vec3 p = position;
        p.y -= uTime * (0.7 + aSeed * 0.9);
        p.x += uTime * 0.45 + sin(uTime * 0.8 + aSeed * 23.0) * 0.5;
        p.z += cos(uTime * 0.6 + aSeed * 11.0) * 0.45;
        vec3 rel = mod(p - uCam + box * 0.5, box) - box * 0.5;
        vec3 world = uCam + rel;
        vec4 mv = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = -mv.z;
        gl_PointSize = uSize * uPixelRatio * (0.45 + aSeed * 0.8) / max(dist, 0.5);
        vAlpha = smoothstep(0.6, 2.5, dist) * (1.0 - smoothstep(16.0, 23.0, length(rel)));
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d) * vAlpha * 0.85;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(0.97, 0.98, 1.0), a);
      }`,
  }), []);
  const geometry = useMemo(() => {
    const r = rng(7);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = r() * 46;
      pos[i * 3 + 1] = r() * 24;
      pos[i * 3 + 2] = r() * 46;
      seed[i] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    return g;
  }, [count]);
  useFrame(({ clock, camera, gl }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uCam.value.copy(camera.position);
    material.uniforms.uPixelRatio.value = gl.getPixelRatio();
  });
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={10} />;
}

export default function SnowVenue({ quality, northNetPulseRef, southNetPulseRef }) {
  const textures = useTexture({
    snowDiff: `${BASE}snow_diff_1k.jpg`,
    snowNor: `${BASE}snow_nor_gl_1k.jpg`,
    snowRough: `${BASE}snow_rough_1k.jpg`,
    planks: `${BASE}planks_diff_1k.jpg`,
    planksNor: `${BASE}planks_nor_gl_1k.jpg`,
    twigs: `${BASE}fir_twigs_diff_1k.jpg`,
    twigsAlpha: `${BASE}fir_twigs_alpha_1k.jpg`,
    asphaltNor: `${SHARED}asphalt_nor_gl_1k.jpg`,
    bark: `${SHARED}bark_diff_1k.jpg`,
  });
  const snowCount = quality?.level === 'low' ? 900 : quality?.level === 'medium' ? 1800 : 2800;
  return (
    <group>
      <fog attach="fog" args={['#b9c7d6', 55, 330]} />
      <VenueEnvironment files={`${BASE}passendorf_snow_2k.hdr`} background environmentIntensity={0.9} backgroundIntensity={0.95} />
      <VenueSun quality={quality} direction={SUN_DIR} intensity={2.3} color="#ffe6cc" />
      <OccluderFadeDriver />
      <Mountains />
      <SnowGround textures={textures} />
      <CourtSlab textures={textures} />
      <CourtLines
        style={{ lines: '#f4f6f8', paint: 'rgba(74,108,138,0.9)', center: 'rgba(74,108,138,0.9)', wear: 0.1, seed: 4 }}
        roughness={0.5}
        y={0.004}
      />
      <VenueHoops quality={quality} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} variant="outdoor" net="nylon" />
      <SnowBanks textures={textures} />
      <PineForest textures={textures} />
      <Lodge textures={textures} position={[-34, 0, -50]} rotation={0.55} />
      <FallingSnow count={snowCount} />
    </group>
  );
}
