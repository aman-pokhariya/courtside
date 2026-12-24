// Under the Bridge: a caged street court under a highway overpass.
// The concrete deck crosses over the middle of the court on two bents of
// pillars, so half the court sits in deep shade and the ends are in
// daylight. Chain-link cage, painted green/red asphalt court with worn
// lines and puddles, original graffiti murals on the retaining walls,
// sodium lamps under the deck.
//
// Sky + lighting: "urban_courtyard_02" HDRI (Poly Haven, CC0). The sun light
// uses VenueSun's fixed mode so the deck's big shadow is correct everywhere
// on the court, not only near the player.
// The deck and the pillars dissolve when they get between the camera and
// your player (Sky Cam looks down through the deck).
import { useTexture } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';
import CourtLines from '../shared/CourtLines.jsx';
import { VenueHoops } from '../shared/Hoop.jsx';
import VenueEnvironment from '../shared/VenueEnvironment.jsx';
import VenueSun from '../shared/VenueSun.jsx';
import { getPuddleTexture } from '../gully/gullyTextures.js';
import { boxGeo, configureTexture, createFadeUniform, PartBucket, patchStreetMaterial, placed, remapUV, rodGeo, seeded, useOccluderFade } from '../gully/streetKit.js';
import { getChainLinkTexture, getCourtPaintTexture, getGraffitiAtlas, muralCellUV } from './bridgeTextures.js';

export const look = { exposure: 1.05, bloom: 0.4, contrast: 0.08, saturation: -0.03 };

const BASE = publicUrl('venues/bridge/');
const SUN_DIR = [0.5, 0.66, 0.56];
const FOG = '#9ba4ad';

// Deck crosses the court along x, centred on z = 0.
const DECK = { halfZ: 12, soffit: 11.2, top: 12.4 };
const BENT_X = 19.5; // pillar rows, outside the ball walls (|x| 15.6)
const FENCE = { x: 16.7, z: 26.8, h: 3.7 };

function buildBridge() {
  const bucket = new PartBucket();
  const boxes = [];
  const rand = seeded(17);

  // ---- deck (block 1): slab, girders, parapets, drip edge ----
  bucket.add('concrete', boxGeo(-130, DECK.soffit, -DECK.halfZ, 130, DECK.top, DECK.halfZ), { block: 1, tile: 4, color: '#b9b6ae' });
  for (const z of [-9, -3, 3, 9]) {
    bucket.add('concrete', boxGeo(-130, DECK.soffit - 1.3, z - 0.45, 130, DECK.soffit, z + 0.45), { block: 1, tile: 3, color: '#aaa79f' });
  }
  for (const side of [-1, 1]) {
    bucket.add('concrete', boxGeo(-130, DECK.top, side * DECK.halfZ - 0.3, 130, DECK.top + 1.05, side * DECK.halfZ + 0.3), { block: 1, tile: 3, color: '#c3c0b8' });
    // dark drip stain under the edge
    bucket.add('stain', boxGeo(-130, DECK.soffit - 0.4, side * DECK.halfZ - 0.02, 130, DECK.top, side * DECK.halfZ + 0.02), { block: 1, tile: 4, color: '#3d3c39' });
  }
  boxes.push({ block: 1, box: new THREE.Box3(new THREE.Vector3(-130, DECK.soffit - 1.3, -DECK.halfZ - 0.3), new THREE.Vector3(130, DECK.top + 1.05, DECK.halfZ + 0.3)).expandByScalar(0.35) });

  // ---- bents: two round pillars + a pier cap each ----
  const bents = [-BENT_X, BENT_X, -58, 58, -96, 96];
  bents.forEach((x, i) => {
    const block = Math.abs(x) === BENT_X ? (x < 0 ? 2 : 3) : 0;
    for (const z of [-6.5, 6.5]) {
      const pillar = new THREE.CylinderGeometry(0.85, 0.95, DECK.soffit - 2, 28, 1, false);
      placed(pillar, { position: [x, (DECK.soffit - 2) / 2, z] });
      bucket.add('concrete', pillar, { block, tile: 2.5, color: '#c8c5bd' });
      // scuffed plinth
      const plinth = new THREE.CylinderGeometry(1.08, 1.12, 0.6, 28);
      placed(plinth, { position: [x, 0.3, z] });
      bucket.add('concrete', plinth, { block, tile: 1.5, color: '#8f8c85' });
    }
    bucket.add('concrete', boxGeo(x - 1.2, DECK.soffit - 2, -DECK.halfZ + 0.5, x + 1.2, DECK.soffit - 1.3, DECK.halfZ - 0.5), { block, tile: 3, color: '#b4b1a9' });
    if (block) {
      boxes.push({ block, box: new THREE.Box3(new THREE.Vector3(x - 1.25, 0, -DECK.halfZ), new THREE.Vector3(x + 1.25, DECK.soffit - 1.3, DECK.halfZ)).expandByScalar(0.35) });
    }
    if (i < 2) {
      // sodium lamp boxes hung under the deck near the court
      for (const z of [-7, 7]) {
        bucket.add('metal', boxGeo(x * 0.42 - 0.35, DECK.soffit - 1.75, z - 0.2, x * 0.42 + 0.35, DECK.soffit - 1.3, z + 0.2), { block: 1, color: '#3b3d40' });
        bucket.add('lamp', boxGeo(x * 0.42 - 0.28, DECK.soffit - 1.8, z - 0.14, x * 0.42 + 0.28, DECK.soffit - 1.75, z + 0.14), { block: 1, uv: 'none', color: '#ffb35a' });
      }
    }
  });

  // ---- retaining walls with murals behind both baselines ----
  bucket.add('wall', boxGeo(-34, 0, -41.2, 34, 6.2, -40), { tile: 3, color: '#d0ccc2' });
  bucket.add('wall', boxGeo(-34, 6.2, -41.6, 34, 6.5, -39.7), { tile: 2, color: '#bcb8ae' });
  bucket.add('wall', boxGeo(-34, 0, 40, 34, 2.4, 41), { tile: 3, color: '#cbc7bd' });

  // ---- chain-link cage: posts, top rail ----
  const posts = [];
  for (let x = -FENCE.x; x <= FENCE.x + 0.01; x += FENCE.x / 5) posts.push([x, -FENCE.z], [x, FENCE.z]);
  for (let z = -FENCE.z + FENCE.z / 8; z < FENCE.z - 0.01; z += FENCE.z / 8) posts.push([-FENCE.x, z], [FENCE.x, z]);
  for (const [x, z] of posts) {
    bucket.add('steel', rodGeo(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, FENCE.h + 0.05, z), 0.045, 10), { color: '#a9adb1', tile: 1 });
  }
  const rail = (a, b) => bucket.add('steel', rodGeo(new THREE.Vector3(...a), new THREE.Vector3(...b), 0.03, 8), { color: '#a9adb1', tile: 1 });
  rail([-FENCE.x, FENCE.h, -FENCE.z], [FENCE.x, FENCE.h, -FENCE.z]);
  rail([-FENCE.x, FENCE.h, FENCE.z], [FENCE.x, FENCE.h, FENCE.z]);
  rail([-FENCE.x, FENCE.h, -FENCE.z], [-FENCE.x, FENCE.h, FENCE.z]);
  rail([FENCE.x, FENCE.h, -FENCE.z], [FENCE.x, FENCE.h, FENCE.z]);

  // ---- props: benches, oil-drum bins, cones, stacked tyres ----
  for (const [x, z, ry] of [[-21.5, 18, Math.PI / 2], [-21.5, -20, Math.PI / 2], [22, 24, -Math.PI / 2]]) {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
    bucket.add('wood', boxGeo(-1.1, 0.44, -0.22, 1.1, 0.5, 0.22, m), { color: '#7a5a3c', tile: 1 });
    bucket.add('wood', boxGeo(-1.1, 0.62, 0.2, 1.1, 0.9, 0.25, m), { color: '#6d5035', tile: 1 });
    for (const lx of [-0.95, 0.95]) bucket.add('steel', boxGeo(lx - 0.04, 0, -0.2, lx + 0.04, 0.9, 0.22, m), { color: '#2f3134', tile: 1 });
  }
  for (const [x, z, color] of [[-18.4, 27.6, '#2f5d8a'], [18.6, -28.2, '#8a3a2f'], [21.8, 9.5, '#3d6b3a']]) {
    const drum = new THREE.CylinderGeometry(0.29, 0.29, 0.88, 20, 1, true);
    placed(drum, { position: [x, 0.44, z] });
    bucket.add('paintedMetal', drum, { color, tile: 1 });
  }
  for (let i = 0; i < 5; i += 1) {
    const cone = new THREE.ConeGeometry(0.17, 0.62, 14);
    placed(cone, { position: [-23 + rand() * 3, 0.31, -6 + rand() * 4] });
    bucket.add('cone', cone, { color: '#f06a1d', tile: 1 });
  }
  for (let i = 0; i < 3; i += 1) {
    const tyre = new THREE.TorusGeometry(0.32, 0.13, 10, 22);
    placed(tyre, { position: [22.4, 0.13 + i * 0.25, -14.5], rotation: [Math.PI / 2, 0, rand()] });
    bucket.add('rubber', tyre, { color: '#1d1d1f', tile: 1 });
  }

  return { geometries: bucket.build(), boxes };
}

function useBridgeMaterials(fade) {
  const tex = useTexture({
    asphaltMap: `${BASE}asphalt_02_diff_1k.jpg`,
    asphaltNormal: `${BASE}asphalt_02_nor_gl_1k.jpg`,
    asphaltRough: `${BASE}asphalt_02_rough_1k.jpg`,
    concreteMap: `${BASE}concrete_wall_008_diff_1k.jpg`,
    concreteNormal: `${BASE}concrete_wall_008_nor_gl_1k.jpg`,
    concreteRough: `${BASE}concrete_wall_008_rough_1k.jpg`,
  });
  return useMemo(() => {
    for (const [key, t] of Object.entries(tex)) configureTexture(t, { srgb: key.endsWith('Map') });
    const std = (params, grime = 0) => patchStreetMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, ...params }), { fade, grime });
    const concrete = { map: tex.concreteMap, normalMap: tex.concreteNormal, roughnessMap: tex.concreteRough, roughness: 1 };
    return {
      concrete: std(concrete, 0.9),
      wall: std(concrete, 0.7),
      stain: std({ roughness: 0.95 }, 0),
      metal: std({ roughness: 0.5, metalness: 0.6 }),
      steel: std({ roughness: 0.38, metalness: 0.85 }),
      paintedMetal: std({ roughness: 0.55, metalness: 0.35 }, 0.3),
      wood: std({ roughness: 0.85 }),
      cone: std({ roughness: 0.6 }),
      rubber: std({ roughness: 0.9 }),
      lamp: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      ground: new THREE.MeshStandardMaterial({ map: tex.asphaltMap, normalMap: tex.asphaltNormal, roughnessMap: tex.asphaltRough, roughness: 1, normalScale: new THREE.Vector2(0.8, 0.8) }),
    };
  }, [tex, fade]);
}

function Ground({ material }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(420, 420, 1, 1);
    g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * 105, uv.getY(i) * 105); // 4 m tiles
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

function CourtPaint() {
  const texture = useMemo(getCourtPaintTexture, []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} receiveShadow renderOrder={1}>
      <planeGeometry args={[26, 46]} />
      <meshStandardMaterial map={texture} transparent depthWrite={false} roughness={0.78} metalness={0} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

function ChainLinkCage() {
  const texture = useMemo(() => getChainLinkTexture(), []);
  const sides = useMemo(() => {
    const tile = 0.62; // metres per texture tile (4 diamonds)
    const make = (length) => {
      const t = texture.clone();
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(length / tile, FENCE.h / tile);
      t.needsUpdate = true;
      return t;
    };
    return [
      { position: [0, FENCE.h / 2, -FENCE.z], rotation: [0, 0, 0], length: FENCE.x * 2, map: make(FENCE.x * 2) },
      { position: [0, FENCE.h / 2, FENCE.z], rotation: [0, Math.PI, 0], length: FENCE.x * 2, map: make(FENCE.x * 2) },
      { position: [-FENCE.x, FENCE.h / 2, 0], rotation: [0, Math.PI / 2, 0], length: FENCE.z * 2, map: make(FENCE.z * 2) },
      { position: [FENCE.x, FENCE.h / 2, 0], rotation: [0, -Math.PI / 2, 0], length: FENCE.z * 2, map: make(FENCE.z * 2) },
    ];
  }, [texture]);
  useEffect(() => () => sides.forEach((side) => side.map.dispose()), [sides]);
  return (
    <group>
      {sides.map((side) => (
        <mesh key={side.position.join(',')} position={side.position} rotation={side.rotation} castShadow receiveShadow>
          <planeGeometry args={[side.length, FENCE.h]} />
          <meshStandardMaterial map={side.map} alphaTest={0.45} side={THREE.DoubleSide} metalness={0.75} roughness={0.42} color="#c9cdd1" />
        </mesh>
      ))}
    </group>
  );
}

function Murals() {
  const atlas = useMemo(getGraffitiAtlas, []);
  const murals = useMemo(() => {
    const list = [
      { cell: 0, position: [-22, 3.1, -39.98], size: [11, 5.4] },
      { cell: 1, position: [-8, 3.1, -39.98], size: [11, 5.4] },
      { cell: 2, position: [7, 3.1, -39.98], size: [11, 5.4] },
      { cell: 3, position: [22, 3.1, -39.98], size: [11, 5.4] },
      { cell: 2, position: [-12, 1.2, 39.98], size: [7.5, 2.2], ry: Math.PI },
      { cell: 0, position: [12, 1.2, 39.98], size: [7.5, 2.2], ry: Math.PI },
    ];
    return list.map((m) => {
      const g = new THREE.PlaneGeometry(...m.size);
      remapUV(g, ...muralCellUV(m.cell));
      return { ...m, geometry: g };
    });
  }, []);
  useEffect(() => () => murals.forEach((m) => m.geometry.dispose()), [murals]);
  return (
    <group>
      {murals.map((m, i) => (
        <mesh key={i} geometry={m.geometry} position={m.position} rotation={[0, m.ry ?? 0, 0]} receiveShadow renderOrder={2}>
          <meshStandardMaterial map={atlas} transparent depthWrite={false} roughness={0.86} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}
    </group>
  );
}

function Puddles() {
  const spots = [[-6.5, -4.5, 3.4, 2.0, 1], [8.2, 12.5, 2.6, 1.6, 2], [-10.5, 17.8, 3.6, 2.2, 3], [4.5, -15.5, 2.8, 1.8, 4]];
  return (
    <group>
      {spots.map(([x, z, w, d, seed]) => (
        <mesh key={seed} position={[x, 0.006, z]} rotation={[-Math.PI / 2, 0, seed * 0.9]} renderOrder={3}>
          <planeGeometry args={[w, d]} />
          <meshStandardMaterial color="#1f2124" alphaMap={getPuddleTexture(seed + 10)} transparent opacity={0.8} roughness={0.05} envMapIntensity={1.5} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

export default function BridgeVenue({ quality, northNetPulseRef, southNetPulseRef }) {
  const fade = useMemo(createFadeUniform, []);
  const materials = useBridgeMaterials(fade);
  const scene = useMemo(buildBridge, []);
  useOccluderFade(fade, scene.boxes);

  useEffect(() => () => Object.values(scene.geometries).forEach((g) => g.dispose()), [scene]);
  useEffect(() => () => Object.values(materials).forEach((m) => m.dispose()), [materials]);

  return (
    <group>
      <fog attach="fog" args={[FOG, 60, 260]} />
      <VenueEnvironment files={`${BASE}urban_courtyard_02_2k.hdr`} background environmentIntensity={0.85} backgroundIntensity={0.95} rotationY={0.6} />
      {/* Fixed shadow box: the deck's shadow must be right on the whole court */}
      <VenueSun quality={quality} mode="fixed" bounds={[-18, 18, -28, 28]} height={13.6} direction={SUN_DIR} intensity={2.7} color="#fff1dc" softness={2} />
      <hemisphereLight args={['#cfd6de', '#3a3631', 0.22]} />
      {[-1, 1].map((side) => (
        <pointLight key={side} position={[side * BENT_X * 0.42, DECK.soffit - 2.2, 0]} color="#ffad55" intensity={60} distance={22} decay={2} />
      ))}

      <Ground material={materials.ground} />
      <CourtPaint />
      <CourtLines style={{ lines: '#f1eee6', lineWidth: 6.5, wear: 0.38, seed: 33 }} roughness={0.75} />
      <Puddles />
      <VenueHoops quality={quality} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} variant="street" net="chain" />
      <ChainLinkCage />
      <Murals />

      {Object.entries(scene.geometries).map(([key, geometry]) => (
        <mesh key={key} geometry={geometry} material={materials[key] ?? materials.metal} castShadow={key !== 'lamp'} receiveShadow={key !== 'lamp'} />
      ))}
    </group>
  );
}
