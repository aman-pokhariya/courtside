// Neighbourhood Park: a public court on a sunny afternoon. Green-and-red
// acrylic over real asphalt, a galvanised chain-link fence, big leafy trees
// painted from photographed leaves, grass, benches, lamps, a fountain and a
// playground in the distance, under a real meadow sky (Poly Haven, CC0).
import { useTexture } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';
import CourtLines from '../shared/CourtLines.jsx';
import { VenueHoops } from '../shared/Hoop.jsx';
import VenueEnvironment from '../shared/VenueEnvironment.jsx';
import VenueSun from '../shared/VenueSun.jsx';
import {
  buildBroadleafTree,
  makeChainLinkTexture,
  makeGrassTuftTexture,
  makeLeafClusterTexture,
  makeMacroNoiseTexture,
  OccluderFadeDriver,
  rng,
  scatter,
  setInstances,
  tiled,
  withMacroVariation,
  withOccluderFade,
} from './natureKit.js';

const BASE = publicUrl('venues/park/');
// Sun position measured from the HDRI (so shadows match the sky).
const SUN_DIR = [0.7195, 0.4538, 0.5258];
const SLAB = { x: 16.4, z: 26.6 };
const FENCE = { x: 16.2, z: 26.4, h: 3.66 };
const COURT_IN = { x: 10.613, z: 20.631 }; // inside edge of the boundary lines

export const look = { exposure: 1.0, bloom: 0.22, contrast: 0.06, saturation: 0.04 };

// Leaves in the photo atlas: five on the top row, three below.
const LEAF_CELLS = [
  [0.0, 0.0, 0.2, 0.5], [0.2, 0.0, 0.2, 0.5], [0.4, 0.0, 0.2, 0.5], [0.6, 0.0, 0.2, 0.5], [0.8, 0.0, 0.2, 0.5],
  [0.0, 0.53, 0.2, 0.47], [0.2, 0.53, 0.2, 0.47], [0.4, 0.53, 0.2, 0.47],
];

function keepNormalUnflipped(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    '#include <normal_fragment_begin>\n  normal = normalize( vNormal );',
  );
}

// ---------- The court surface (acrylic coat on asphalt) ----------
function makeCourtSurfaceTexture() {
  const W = 1024;
  const ppm = W / (SLAB.x * 2);
  const H = Math.round(SLAB.z * 2 * ppm);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const r = rng(21);
  const px = (x) => (x + SLAB.x) * ppm;
  const pz = (z) => (z + SLAB.z) * ppm;

  ctx.fillStyle = 'rgb(132, 70, 57)'; // weathered terracotta border
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgb(62, 101, 80)'; // court green
  ctx.fillRect(px(-COURT_IN.x), pz(-COURT_IN.z), (COURT_IN.x * 2) * ppm, (COURT_IN.z * 2) * ppm);

  // sand texture in the acrylic
  for (let i = 0; i < 26000; i += 1) {
    const v = r() < 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.02 + r() * 0.05})`;
    ctx.fillRect(r() * W, r() * H, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  // sun-faded, scuffed areas where play happens (keys, top of the key, centre)
  const blob = (x, z, rad, color) => {
    const g = ctx.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rad * ppm);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px(x) - rad * ppm, pz(z) - rad * ppm, rad * 2 * ppm, rad * 2 * ppm);
  };
  for (const end of [-1, 1]) {
    blob(0, end * 16.5, 5.5, 'rgba(170,170,160,0.22)');
    blob(0, end * 12.5, 4, 'rgba(160,160,150,0.16)');
    for (let i = 0; i < 9; i += 1) blob((r() - 0.5) * 14, end * (8 + r() * 11), 1 + r() * 2.5, 'rgba(30,30,28,0.10)');
  }
  blob(0, 0, 4.5, 'rgba(170,170,160,0.12)');
  // dirt washed against the fence line
  const edge = 1.6 * ppm;
  for (const [x0, y0, w, h, gx0, gy0, gx1, gy1] of [
    [0, 0, W, edge, 0, 0, 0, edge], [0, H - edge, W, edge, 0, H, 0, H - edge],
    [0, 0, edge, H, 0, 0, edge, 0], [W - edge, 0, edge, H, W, 0, W - edge, 0],
  ]) {
    const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
    g.addColorStop(0, 'rgba(58,48,34,0.55)');
    g.addColorStop(1, 'rgba(58,48,34,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, w, h);
  }
  // cracks
  ctx.lineCap = 'round';
  for (let k = 0; k < 16; k += 1) {
    let x = r() * W;
    let y = r() * H;
    let a = r() * Math.PI * 2;
    ctx.strokeStyle = `rgba(22,22,20,${0.35 + r() * 0.3})`;
    ctx.lineWidth = 0.8 + r() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const steps = 20 + Math.floor(r() * 50);
    for (let s = 0; s < steps; s += 1) {
      a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * 6;
      y += Math.sin(a) * 6;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // a few fallen leaves near the fence and the trees
  for (let i = 0; i < 260; i += 1) {
    const side = r();
    const x = side < 0.5 ? (r() < 0.5 ? r() * 2.2 * ppm : W - r() * 2.2 * ppm) : r() * W;
    const y = side < 0.5 ? r() * H : (r() < 0.5 ? r() * 2.2 * ppm : H - r() * 2.2 * ppm);
    const hue = [[96, 82, 40], [122, 96, 44], [78, 74, 38], [140, 104, 52]][Math.floor(r() * 4)];
    ctx.fillStyle = `rgba(${hue[0]},${hue[1]},${hue[2]},0.85)`;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, 2 + r() * 2.5, 1 + r() * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function CourtSlab({ textures }) {
  const surface = useMemo(makeCourtSurfaceTexture, []);
  const materials = useMemo(() => {
    const top = new THREE.MeshStandardMaterial({
      map: surface,
      normalMap: tiled(textures.asphaltNor, 14, 22.7),
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: tiled(textures.asphaltRough, 14, 22.7),
      roughness: 0.82,
      metalness: 0,
    });
    const curb = new THREE.MeshStandardMaterial({ color: '#8d8a83', roughness: 0.92, map: tiled(textures.asphaltDiff, 6, 0.1, { srgb: true }) });
    return [curb, curb, top, curb, curb, curb];
  }, [surface, textures]);
  useEffect(() => () => {
    surface.dispose();
    materials[2].normalMap.dispose();
    materials[2].roughnessMap.dispose();
    materials[0].map.dispose();
    materials.forEach((m) => m.dispose());
  }, [surface, materials]);
  return (
    <mesh position={[0, -0.07, 0]} receiveShadow material={materials}>
      <boxGeometry args={[SLAB.x * 2, 0.14, SLAB.z * 2]} />
    </mesh>
  );
}

// ---------- Lawn ----------
function Lawn({ textures }) {
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      map: tiled(textures.grass, 176, 176, { srgb: true }),
      roughness: 0.96,
      metalness: 0,
    });
    // Recolour the photo grass to a summer-lawn green but keep its detail.
    return withMacroVariation(m, makeMacroNoiseTexture(9), { scale: 1 / 48, strength: 0.55, key: 'park-lawn', tint: new THREE.Color(0.34, 0.62, 0.15), tintAmount: 0.78 });
  }, [textures]);
  useEffect(() => () => { material.map.dispose(); material.dispose(); }, [material]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow material={material}>
      <planeGeometry args={[440, 440]} />
    </mesh>
  );
}

// ---------- Fence ----------
function buildFence() {
  const { x: fx, z: fz, h } = FENCE;
  const gaps = [
    { side: 'x+', from: -1.6, to: 1.6 },
    { side: 'x-', from: 15.2, to: 18.4 },
  ];
  const sides = [
    { side: 'x+', a: [fx, -fz], b: [fx, fz] },
    { side: 'x-', a: [-fx, -fz], b: [-fx, fz] },
    { side: 'z+', a: [-fx, fz], b: [fx, fz] },
    { side: 'z-', a: [-fx, -fz], b: [fx, -fz] },
  ];
  const mesh = { pos: [], uv: [], nor: [] };
  const posts = [];
  const rails = [];
  const CELL = 0.065;
  const addPanel = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const nx = -(z1 - z0) / len;
    const nz = (x1 - x0) / len;
    const quad = [[x0, 0.05, z0, 0, 0], [x1, 0.05, z1, len, 0], [x1, h, z1, len, h], [x0, 0.05, z0, 0, 0], [x1, h, z1, len, h], [x0, h, z0, 0, h]];
    for (const [x, y, z, u, v] of quad) {
      mesh.pos.push(x, y, z);
      mesh.uv.push(u / CELL, v / CELL);
      mesh.nor.push(nx, 0, nz);
    }
  };
  for (const s of sides) {
    const [ax, az] = s.a;
    const [bx, bz] = s.b;
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.round(len / 3.05);
    const along = (t) => [ax + (bx - ax) * t, az + (bz - az) * t];
    const coord = (t) => (s.side.startsWith('x') ? az + (bz - az) * t : ax + (bx - ax) * t);
    for (let i = 0; i < n; i += 1) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      const c0 = coord(t0);
      const c1 = coord(t1);
      const gap = gaps.find((g) => g.side === s.side && c1 > g.from && c0 < g.to);
      if (!gap) addPanel(...along(t0), ...along(t1));
    }
    for (let i = 0; i <= n; i += 1) posts.push(along(i / n));
    rails.push([s.a, s.b]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(mesh.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(mesh.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(mesh.uv, 2));
  return { panels: g, posts, rails };
}

function Fence() {
  const { panels, posts, rails } = useMemo(buildFence, []);
  const chain = useMemo(makeChainLinkTexture, []);
  // Thin wire: an unlit tint is indistinguishable here and much cheaper.
  const chainMaterial = useMemo(() => withOccluderFade(new THREE.MeshBasicMaterial({
    map: chain,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    color: '#8d9497',
  }), 'park-chain'), [chain]);
  const steel = useMemo(() => withOccluderFade(new THREE.MeshStandardMaterial({ color: '#9ea5a9', metalness: 0.85, roughness: 0.38 }), 'park-steel'), []);
  const postGeo = useMemo(() => new THREE.CylinderGeometry(0.045, 0.05, FENCE.h + 0.1, 10), []);
  const postRef = (mesh) => {
    if (!mesh) return;
    setInstances(mesh, posts.map(([x, z]) => ({ x, z, y: FENCE.h / 2 })));
  };
  useEffect(() => () => { panels.dispose(); chain.dispose(); chainMaterial.dispose(); steel.dispose(); postGeo.dispose(); }, [panels, chain, chainMaterial, steel, postGeo]);
  return (
    <group>
      <mesh geometry={panels} material={chainMaterial} renderOrder={2} />
      <instancedMesh ref={postRef} args={[postGeo, steel, posts.length]} castShadow receiveShadow />
      {rails.map(([[ax, az], [bx, bz]], i) => {
        const len = Math.hypot(bx - ax, bz - az);
        const along = Math.abs(bx - ax) > Math.abs(bz - az);
        return (
          <group key={i}>
            {[FENCE.h, 0.12].map((y) => (
              <mesh key={y} position={[(ax + bx) / 2, y, (az + bz) / 2]} rotation={along ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0]} material={steel} castShadow>
                <cylinderGeometry args={[0.03, 0.03, len, 8]} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

// ---------- Trees ----------
const TREE_SPOTS_NEAR_COUNT = 6;
const TREE_SPOTS = (() => {
  // A few trees close to the fence corners (they dissolve when they'd block
  // the view), then a loose ring of park trees further out.
  const near = [
    { x: -25.5, z: -30.5, rot: 0.3, s: 1.05 }, { x: 27, z: -22, rot: 1.9, s: 1.15 },
    { x: -27.5, z: 14, rot: 2.6, s: 1.1 }, { x: 25.5, z: 33, rot: 4.1, s: 0.95 },
    { x: -9, z: -37, rot: 5.2, s: 1.2 }, { x: 11, z: 38.5, rot: 0.9, s: 1.1 },
  ];
  const far = scatter({ count: 36, seed: 77, minR: 42, maxR: 120, clear: [30, 37], avoid: [[-50, -4, 14]] });
  return [...near, ...far];
})();

function Trees({ textures }) {
  const variants = useMemo(() => [buildBroadleafTree(3), buildBroadleafTree(11), buildBroadleafTree(29)], []);
  const leafTextures = useMemo(() => [
    makeLeafClusterTexture(textures.leaves.image, textures.leavesAlpha.image, LEAF_CELLS, { seed: 4, hue: 0, brightness: 1 }),
    makeLeafClusterTexture(textures.leaves.image, textures.leavesAlpha.image, LEAF_CELLS, { seed: 8, hue: 10, brightness: 0.92 }),
    makeLeafClusterTexture(textures.leaves.image, textures.leavesAlpha.image, LEAF_CELLS, { seed: 15, hue: -8, brightness: 1.05 }),
  ], [textures]);
  const bark = useMemo(() => withOccluderFade(new THREE.MeshStandardMaterial({
    map: tiled(textures.bark, 1, 3, { srgb: true }),
    roughness: 0.95,
    color: '#b9ab98',
  }), 'park-bark'), [textures]);
  const leafMaterials = useMemo(() => leafTextures.map((map, i) => withOccluderFade(new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0,
    color: new THREE.Color().setHSL(0.24 + i * 0.01, 0.35, 0.86),
  }), 'park-leaves', keepNormalUnflipped)), [leafTextures]);
  const leafDepth = useMemo(() => leafTextures.map((map) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42 })), [leafTextures]);

  // Near trees can shade the court; far ones skip the shadow passes (cheaper).
  const groups = useMemo(() => [true, false].flatMap((near) => variants.map((_, v) => ({
    v,
    near,
    items: TREE_SPOTS.filter((_, i) => (i < TREE_SPOTS_NEAR_COUNT) === near && i % 3 === v),
  }))).filter((g) => g.items.length), [variants]);
  useEffect(() => () => {
    variants.forEach(({ wood, leaves }) => { wood.dispose(); leaves.dispose(); });
    leafTextures.forEach((t) => t.dispose());
    leafMaterials.forEach((m) => m.dispose());
    leafDepth.forEach((m) => m.dispose());
    bark.map.dispose();
    bark.dispose();
  }, [variants, leafTextures, leafMaterials, leafDepth, bark]);

  return (
    <group>
      {groups.map(({ v, near, items }) => (
        <group key={`${v}-${near}`}>
          <instancedMesh
            ref={(mesh) => mesh && setInstances(mesh, items)}
            args={[variants[v].wood, bark, items.length]}
            castShadow={near}
            receiveShadow={near}
          />
          <instancedMesh
            ref={(mesh) => mesh && setInstances(mesh, items)}
            args={[variants[v].leaves, leafMaterials[v], items.length]}
            customDepthMaterial={leafDepth[v]}
            castShadow={near}
            receiveShadow={near}
          />
        </group>
      ))}
    </group>
  );
}

// ---------- Grass tufts along the slab, fence and paths ----------
function GrassTufts() {
  const texture = useMemo(() => makeGrassTuftTexture({ seed: 5 }), []);
  const geometry = useMemo(() => {
    const quads = [];
    for (const a of [0, Math.PI / 2]) {
      const g = new THREE.PlaneGeometry(0.62, 0.36);
      g.translate(0, 0.17, 0);
      g.rotateY(a);
      quads.push(g);
    }
    const merged = new THREE.BufferGeometry();
    const pos = [];
    const uv = [];
    for (const q of quads) {
      const nq = q.toNonIndexed();
      pos.push(...nq.attributes.position.array);
      uv.push(...nq.attributes.uv.array);
      q.dispose();
      nq.dispose();
    }
    merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    merged.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const nor = new Float32Array(pos.length);
    for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
    merged.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return merged;
  }, []);
  const material = useMemo(() => withOccluderFade(new THREE.MeshStandardMaterial({
    map: texture,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.95,
    color: '#c9d3a6',
  }), 'park-grass', keepNormalUnflipped), [texture]);
  const items = useMemo(() => {
    const r = rng(41);
    const list = [];
    // a thick band hugging the slab edge (where mowers can't reach) ...
    for (let i = 0; i < 650; i += 1) {
      const side = Math.floor(r() * 4);
      const along = (r() - 0.5) * 2;
      const out = Math.pow(r(), 2.2) * 2.4 + 0.05;
      const x = side < 2 ? (side === 0 ? 1 : -1) * (SLAB.x + out) : along * (SLAB.x + out);
      const z = side < 2 ? along * (SLAB.z + out) : (side === 2 ? 1 : -1) * (SLAB.z + out);
      list.push({ x, z, rot: r() * Math.PI, s: 0.7 + r() * 0.9 });
    }
    // ... and loose clumps over the lawn nearby
    for (let i = 0; i < 260; i += 1) {
      const a = r() * Math.PI * 2;
      const d = 30 + r() * 26;
      const x = Math.cos(a) * d * 0.75;
      const z = Math.sin(a) * d;
      if (Math.abs(x) < SLAB.x + 0.5 && Math.abs(z) < SLAB.z + 0.5) continue;
      list.push({ x, z, rot: r() * Math.PI, s: 0.6 + r() * 0.8 });
    }
    return list;
  }, []);
  useEffect(() => () => { texture.dispose(); geometry.dispose(); material.dispose(); }, [texture, geometry, material]);
  return <instancedMesh ref={(mesh) => mesh && setInstances(mesh, items)} args={[geometry, material, items.length]} />;
}

// ---------- Park furniture ----------
function Bench({ position, rotation = 0, wood, concrete }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[-0.75, 0.75].map((x) => (
        <mesh key={x} position={[x, 0.22, 0]} material={concrete} castShadow receiveShadow>
          <boxGeometry args={[0.12, 0.44, 0.5]} />
        </mesh>
      ))}
      {[-0.17, 0, 0.17].map((z) => (
        <mesh key={z} position={[0, 0.47, z]} material={wood} castShadow receiveShadow>
          <boxGeometry args={[1.9, 0.045, 0.13]} />
        </mesh>
      ))}
      {[0.66, 0.84].map((y) => (
        <mesh key={y} position={[0, y, -0.27]} rotation={[-0.18, 0, 0]} material={wood} castShadow>
          <boxGeometry args={[1.9, 0.11, 0.04]} />
        </mesh>
      ))}
      {[-0.75, 0.75].map((x) => (
        <mesh key={`b${x}`} position={[x, 0.66, -0.25]} rotation={[-0.18, 0, 0]} material={concrete} castShadow>
          <boxGeometry args={[0.08, 0.5, 0.06]} />
        </mesh>
      ))}
    </group>
  );
}

function StreetLamp({ position, rotation = 0, metal, glass }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 3.2, 0]} material={metal} castShadow>
        <cylinderGeometry args={[0.055, 0.09, 6.4, 10]} />
      </mesh>
      <mesh position={[0, 0.25, 0]} material={metal} castShadow>
        <cylinderGeometry args={[0.14, 0.17, 0.5, 10]} />
      </mesh>
      <mesh position={[0.55, 6.35, 0]} rotation={[0, 0, Math.PI / 2]} material={metal}>
        <cylinderGeometry args={[0.035, 0.035, 1.1, 8]} />
      </mesh>
      <mesh position={[1.05, 6.28, 0]} material={metal} castShadow>
        <boxGeometry args={[0.55, 0.12, 0.26]} />
      </mesh>
      <mesh position={[1.05, 6.21, 0]} material={glass}>
        <boxGeometry args={[0.45, 0.02, 0.2]} />
      </mesh>
    </group>
  );
}

function Playground({ position, metalRed, metalYellow, metalBlue, mulch, wood }) {
  return (
    <group position={position}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} material={mulch} receiveShadow>
        <circleGeometry args={[9, 40]} />
      </mesh>
      {/* swing set */}
      <group position={[-3, 0, 0]}>
        {[-2.1, 2.1].map((x) => [-0.9, 0.9].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 1.25, z * 0.55]} rotation={[z > 0 ? -0.38 : 0.38, 0, 0]} material={metalBlue} castShadow>
            <cylinderGeometry args={[0.05, 0.05, 2.75, 8]} />
          </mesh>
        )))}
        <mesh position={[0, 2.5, 0]} rotation={[0, 0, Math.PI / 2]} material={metalBlue} castShadow>
          <cylinderGeometry args={[0.055, 0.055, 4.5, 8]} />
        </mesh>
        {[-1, 1].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            {[-0.22, 0.22].map((dx) => (
              <mesh key={dx} position={[dx, 1.5, 0]} material={metalBlue}>
                <cylinderGeometry args={[0.008, 0.008, 2, 4]} />
              </mesh>
            ))}
            <mesh position={[0, 0.5, 0]} material={mulch} castShadow>
              <boxGeometry args={[0.5, 0.04, 0.2]} />
            </mesh>
          </group>
        ))}
      </group>
      {/* play tower + slide */}
      <group position={[3.5, 0, 0.5]}>
        {[-0.75, 0.75].map((x) => [-0.75, 0.75].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 1.6, z]} material={metalYellow} castShadow>
            <cylinderGeometry args={[0.06, 0.06, 3.2, 8]} />
          </mesh>
        )))}
        <mesh position={[0, 1.5, 0]} material={wood} castShadow receiveShadow>
          <boxGeometry args={[1.7, 0.08, 1.7]} />
        </mesh>
        <mesh position={[0, 3.55, 0]} rotation={[0, Math.PI / 4, 0]} material={metalRed} castShadow>
          <coneGeometry args={[1.45, 0.8, 4]} />
        </mesh>
        <mesh position={[1.95, 0.78, 0]} rotation={[0, 0, -0.62]} material={metalRed} castShadow>
          <boxGeometry args={[2.6, 0.06, 0.6]} />
        </mesh>
        {[-0.3, 0.3].map((z) => (
          <mesh key={z} position={[1.95, 0.92, z]} rotation={[0, 0, -0.62]} material={metalRed}>
            <boxGeometry args={[2.6, 0.22, 0.04]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Furniture({ textures }) {
  const m = useMemo(() => {
    const fade = (mat, key) => withOccluderFade(mat, key);
    return {
      wood: fade(new THREE.MeshStandardMaterial({ map: tiled(textures.bark, 0.6, 0.2, { srgb: true }), color: '#a07a52', roughness: 0.8 }), 'park-wood'),
      concrete: fade(new THREE.MeshStandardMaterial({ color: '#a19d95', roughness: 0.92 }), 'park-concrete'),
      metal: fade(new THREE.MeshStandardMaterial({ color: '#27352d', roughness: 0.55, metalness: 0.6 }), 'park-lamp'),
      glass: new THREE.MeshStandardMaterial({ color: '#fff7e6', emissive: '#fff1d0', emissiveIntensity: 0.2, roughness: 0.3 }),
      bin: fade(new THREE.MeshStandardMaterial({ color: '#2f4a37', roughness: 0.6, metalness: 0.5 }), 'park-bin'),
      steel: fade(new THREE.MeshStandardMaterial({ color: '#8f969a', roughness: 0.5, metalness: 0.8 }), 'park-fountain'),
      metalRed: new THREE.MeshStandardMaterial({ color: '#a8432f', roughness: 0.55, metalness: 0.4 }),
      metalYellow: new THREE.MeshStandardMaterial({ color: '#c59a2c', roughness: 0.55, metalness: 0.4 }),
      metalBlue: new THREE.MeshStandardMaterial({ color: '#33577a', roughness: 0.5, metalness: 0.5 }),
      mulch: new THREE.MeshStandardMaterial({ color: '#5a4334', roughness: 1 }),
    };
  }, [textures]);
  useEffect(() => () => Object.values(m).forEach((mat) => { mat.map?.dispose(); mat.dispose(); }), [m]);
  const benches = [[-18.4, -9, Math.PI / 2], [-18.4, 7, Math.PI / 2], [18.4, -12, -Math.PI / 2], [18.4, 9, -Math.PI / 2]];
  return (
    <group>
      {benches.map(([x, z, rot]) => <Bench key={`${x}${z}`} position={[x, 0, z]} rotation={rot} wood={m.wood} concrete={m.concrete} />)}
      {[[-18.6, -11.2], [18.6, 11.3]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, 0.48, z]} material={m.bin} castShadow receiveShadow>
          <cylinderGeometry args={[0.3, 0.27, 0.96, 14]} />
        </mesh>
      ))}
      {/* drinking fountain */}
      <group position={[18.3, 0, -2.6]}>
        <mesh position={[0, 0.45, 0]} material={m.concrete} castShadow receiveShadow>
          <cylinderGeometry args={[0.22, 0.28, 0.9, 14]} />
        </mesh>
        <mesh position={[0, 0.95, 0]} material={m.steel} castShadow>
          <cylinderGeometry args={[0.3, 0.16, 0.12, 18]} />
        </mesh>
      </group>
      {[[-18, -28.2, 0], [18, -28.2, Math.PI], [-18, 28.2, 0], [18, 28.2, Math.PI]].map(([x, z, rot]) => (
        <StreetLamp key={`${x}${z}`} position={[x, 0, z]} rotation={rot} metal={m.metal} glass={m.glass} />
      ))}
      <Playground position={[-50, 0, -4]} metalRed={m.metalRed} metalYellow={m.metalYellow} metalBlue={m.metalBlue} mulch={m.mulch} wood={m.wood} />
      {/* footpath from the gate */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[30, -0.012, 0]} receiveShadow>
        <planeGeometry args={[28, 2.4]} />
        <meshStandardMaterial color="#9c9384" roughness={0.95} />
      </mesh>
    </group>
  );
}

export default function ParkVenue({ quality, northNetPulseRef, southNetPulseRef }) {
  const textures = useTexture({
    grass: `${BASE}grass_diff_1k.jpg`,
    asphaltDiff: `${BASE}asphalt_diff_1k.jpg`,
    asphaltNor: `${BASE}asphalt_nor_gl_1k.jpg`,
    asphaltRough: `${BASE}asphalt_rough_1k.jpg`,
    bark: `${BASE}bark_diff_1k.jpg`,
    leaves: `${BASE}leaves_diff_1k.jpg`,
    leavesAlpha: `${BASE}leaves_alpha_1k.jpg`,
  });
  return (
    <group>
      <fog attach="fog" args={['#a3b6c2', 70, 380]} />
      <VenueEnvironment files={`${BASE}meadow_2_2k.hdr`} background environmentIntensity={0.95} backgroundIntensity={1} />
      <VenueSun quality={quality} direction={SUN_DIR} intensity={2.7} color="#ffeed8" />
      <OccluderFadeDriver />
      <Lawn textures={textures} />
      <CourtSlab textures={textures} />
      <CourtLines
        style={{ lines: '#f1efe6', paint: 'rgba(148,70,55,0.93)', center: 'rgba(148,70,55,0.93)', wear: 0.16, seed: 11 }}
        roughness={0.72}
        y={0.004}
      />
      <VenueHoops quality={quality} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} variant="outdoor" net="chain" />
      <Fence />
      <Trees textures={textures} />
      <GrassTufts />
      <Furniture textures={textures} />
    </group>
  );
}
