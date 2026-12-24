// Red Rock Canyon: a dusty concrete court on top of a sandstone mesa. The rim
// drops into a valley full of layered red buttes and spires; boulders and sage
// scrub on the mesa, a wooden shade shelter by the sideline, and a real
// partly-cloudy afternoon sky (Poly Haven HDR) with distant haze.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';
import { addDetailMap, cloneTextureSet, fbm, makeNoise2D, makeRockGeometry, paintSlabCanvas, seededRandom, SkyDome, skyRotationFor, usePbrSet } from '../beach/outdoorKit.js';
import CourtLines from '../shared/CourtLines.jsx';
import { VenueHoops } from '../shared/Hoop.jsx';
import VenueSun from '../shared/VenueSun.jsx';
import { createCanyonMaterial } from './canyonMaterial.js';
import { makeButteGeometry, makeMesaGeometry, mesaHeight, rimRadius, VALLEY_Y } from './canyonTerrain.js';

const BASE = publicUrl('venues/canyon');
// Towards the sun: afternoon sun high in the south-west (behind the usual camera, lighting the cliffs ahead).
const SUN_DIR = [-0.384, 0.743, 0.548];
const SKY_SUN_AZIMUTH = 34.3; // measured in sky_2k.hdr (48° elevation)
const SLAB = [30, 50.4];

export const look = { exposure: 0.92, bloom: 0.25, bloomThreshold: 2.6, vignette: 0.45, contrast: 0.08, saturation: 0.06 };

// [angle (radians, 0 = +x), distance, radius, height, spire]
const BUTTES = [
  [-1.75, 520, 70, 190, false], [-1.2, 900, 120, 250, false], [-2.25, 760, 45, 210, true],
  [-1.45, 1700, 220, 300, false], [-2.6, 1300, 140, 230, false], [-0.75, 1150, 90, 200, false],
  [-0.3, 640, 38, 170, true], [0.6, 980, 150, 220, false], [1.9, 1100, 130, 240, false],
  [2.6, 700, 60, 180, false], [-2.95, 560, 50, 150, true], [3.0, 1900, 260, 280, false],
  [1.2, 1600, 200, 260, false], [-1.0, 2600, 320, 330, false],
];

function CourtSlab({ quality, concrete }) {
  const sides = useMemo(() => cloneTextureSet(concrete, [10, 0.2]), [concrete]);
  const paint = useMemo(() => paintSlabCanvas({
    slab: SLAB,
    scale: quality?.level === 'low' ? 0.5 : 0.9,
    colors: { margin: '#a99987', court: '#bcae9d', key: '#9a4a3a', center: '#9a4a3a', threeArea: '#b6a796' },
    sandDrift: 1.15,
    fade: 0.16,
    seed: 23,
    dust: '178,96,62',
  }), [quality?.level]);
  const top = useMemo(() => addDetailMap(new THREE.MeshStandardMaterial({
    map: paint,
    normalMap: concrete.normalMap,
    normalScale: concrete.normalScale,
    roughnessMap: concrete.roughnessMap,
    roughness: 0.95,
  }), concrete.map, 0.9, 1.8), [paint, concrete]);
  const side = useMemo(() => new THREE.MeshStandardMaterial({ ...sides, color: '#cbb8a6', roughness: 0.95 }), [sides]);
  useEffect(() => () => { paint.dispose(); top.dispose(); side.dispose(); }, [paint, top, side]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={top} receiveShadow>
        <planeGeometry args={SLAB} />
      </mesh>
      {/* Top sits 2 cm under the court, so the two never fight for the same pixels. */}
      <mesh position={[0, -0.22, 0]} material={side} receiveShadow castShadow>
        <boxGeometry args={[SLAB[0] + 0.02, 0.4, SLAB[1] + 0.02]} />
      </mesh>
    </group>
  );
}

function Mesa({ material, level }) {
  const geometry = useMemo(() => makeMesaGeometry(level), [level]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

function Buttes({ material, level }) {
  const list = useMemo(() => {
    const use = level === 'low' ? BUTTES.slice(0, 8) : BUTTES;
    return use.map(([angle, distance, radius, height, spire], i) => {
      const geometry = makeButteGeometry(i + 3, radius, height, { segments: level === 'low' ? 48 : 72, rings: level === 'low' ? 30 : 44, spire });
      return { geometry, position: [Math.cos(angle) * distance, VALLEY_Y - 8, Math.sin(angle) * distance], rotation: angle * 3.1 };
    });
  }, [level]);
  useEffect(() => () => list.forEach((b) => b.geometry.dispose()), [list]);
  return (
    <group>
      {list.map((b, i) => (
        <mesh key={i} geometry={b.geometry} material={material} position={b.position} rotation={[0, b.rotation, 0]} />
      ))}
    </group>
  );
}

function Boulders({ material, level }) {
  const mesh = useMemo(() => {
    const geometry = makeRockGeometry(4, 1, 2, [1, 0.72, 0.9], 0.38);
    const rand = seededRandom(77);
    const count = level === 'low' ? 30 : 70;
    const inst = new THREE.InstancedMesh(geometry, material, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 2000) {
      guard += 1;
      const theta = rand() * Math.PI * 2;
      const rim = rimRadius(theta);
      const r = rim - 2 - rand() * rand() * 40;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      if (Math.abs(x) < 22 && Math.abs(z) < 34) continue;
      const s = 0.4 + rand() * rand() * 3.2;
      q.setFromEuler(new THREE.Euler(rand() * 0.4, rand() * 6.28, rand() * 0.4));
      m.compose(new THREE.Vector3(x, mesaHeight(x, z) + s * 0.25, z), q, new THREE.Vector3(s * (0.8 + rand() * 0.6), s * (0.6 + rand() * 0.5), s));
      inst.setMatrixAt(placed, m);
      placed += 1;
    }
    inst.count = placed;
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    return inst;
  }, [material, level]);
  useEffect(() => () => mesh.geometry.dispose(), [mesh]);
  return <primitive object={mesh} />;
}

function Scrub({ level }) {
  const meshes = useMemo(() => {
    const noise = makeNoise2D(3, 32);
    const geometry = new THREE.IcosahedronGeometry(1, 1);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const k = 0.75 + fbm(noise, x * 2 + 4, z * 2 + y * 1.5 + 4, 3) * 0.6;
      pos.setXYZ(i, x * k, Math.max(-0.15, y * 0.62 * k), z * k);
    }
    geometry.computeVertexNormals();
    const rand = seededRandom(13);
    const count = level === 'low' ? 70 : 170;
    const sage = new THREE.MeshStandardMaterial({ color: '#7c8562', roughness: 1, flatShading: true });
    const inst = new THREE.InstancedMesh(geometry, sage, count);
    const color = new THREE.Color();
    const m = new THREE.Matrix4();
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 4000) {
      guard += 1;
      const theta = rand() * Math.PI * 2;
      const r = 20 + rand() * (rimRadius(theta) - 22);
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      if (Math.abs(x) < 18 && Math.abs(z) < 30) continue;
      const s = 0.25 + rand() * 0.6;
      m.compose(new THREE.Vector3(x, mesaHeight(x, z), z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28), new THREE.Vector3(s * (1 + rand() * 0.5), s, s));
      inst.setMatrixAt(placed, m);
      color.setHSL(0.17 + rand() * 0.08, 0.18 + rand() * 0.15, 0.28 + rand() * 0.14);
      inst.setColorAt(placed, color);
      placed += 1;
    }
    inst.count = placed;
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    return [inst];
  }, [level]);
  useEffect(() => () => meshes.forEach((mesh) => { mesh.geometry.dispose(); mesh.material.dispose(); }), [meshes]);
  return <>{meshes.map((mesh, i) => <primitive key={i} object={mesh} />)}</>;
}

// A wooden shade shelter (ramada) with a bench, beside the west sideline.
function Ramada() {
  const parts = useMemo(() => ({
    post: new THREE.CylinderGeometry(0.11, 0.13, 2.9, 8),
    pole: new THREE.CylinderGeometry(0.045, 0.05, 4.6, 6),
    box: new THREE.BoxGeometry(1, 1, 1),
    wood: new THREE.MeshStandardMaterial({ color: '#7d6047', roughness: 0.92 }),
    dry: new THREE.MeshStandardMaterial({ color: '#9a8466', roughness: 0.95 }),
    jug: new THREE.MeshStandardMaterial({ color: '#3a6ea5', roughness: 0.4 }),
  }), []);
  useEffect(() => () => Object.values(parts).forEach((p) => p.dispose()), [parts]);
  const x = -22.5;
  const z = 6;
  return (
    <group position={[x, mesaHeight(x, z), z]}>
      {[[-1.7, -2.6], [1.7, -2.6], [-1.7, 2.6], [1.7, 2.6]].map(([px, pz]) => (
        <mesh key={`${px}${pz}`} geometry={parts.post} material={parts.wood} position={[px, 1.45, pz]} castShadow />
      ))}
      {[-1.7, 1.7].map((px) => (
        <mesh key={px} geometry={parts.box} material={parts.wood} scale={[0.18, 0.2, 5.8]} position={[px, 2.92, 0]} castShadow />
      ))}
      {Array.from({ length: 15 }, (_, i) => (
        <mesh key={i} geometry={parts.pole} material={parts.dry} position={[0, 3.08, -2.75 + i * 0.39]} rotation={[0, 0, Math.PI / 2]} castShadow />
      ))}
      <mesh geometry={parts.box} material={parts.wood} scale={[0.5, 0.08, 3.6]} position={[0.6, 0.48, 0]} castShadow receiveShadow />
      {[-1.4, 1.4].map((pz) => (
        <mesh key={pz} geometry={parts.box} material={parts.wood} scale={[0.4, 0.45, 0.08]} position={[0.6, 0.23, pz]} castShadow />
      ))}
      <mesh position={[0.6, 0.67, -0.9]} material={parts.jug} castShadow>
        <cylinderGeometry args={[0.13, 0.13, 0.34, 14]} />
      </mesh>
    </group>
  );
}

export default function CanyonVenue({ quality, northNetPulseRef, southNetPulseRef }) {
  const level = quality?.level ?? 'high';
  const ground = usePbrSet({ map: `${BASE}/ground_diff.jpg`, normalMap: `${BASE}/ground_nor.jpg`, roughnessMap: `${BASE}/ground_rough.jpg` }, [1, 1], { normalScale: 1.1 });
  const rock = usePbrSet({ map: `${BASE}/rock_diff.jpg`, normalMap: `${BASE}/rock_nor.jpg` }, [1, 1]);
  const concrete = usePbrSet({ map: `${BASE}/court_diff.jpg`, normalMap: `${BASE}/court_nor.jpg`, roughnessMap: `${BASE}/court_rough.jpg` }, [10, 16.8], { normalScale: 0.9 });
  const terrain = useMemo(() => createCanyonMaterial({ ground, rock, rockScale: 1 / 9 }), [ground, rock]);
  const butteMaterial = useMemo(() => createCanyonMaterial({ ground, rock, rockScale: 1 / 26 }), [ground, rock]);
  const boulderMaterial = useMemo(() => createCanyonMaterial({ ground, rock, rockScale: 1 / 2.2, sandOnTop: false }), [ground, rock]);
  useEffect(() => () => { terrain.dispose(); butteMaterial.dispose(); boulderMaterial.dispose(); }, [terrain, butteMaterial, boulderMaterial]);
  const fogColor = useMemo(() => new THREE.Color().setRGB(0.47, 0.5, 0.6, THREE.LinearSRGBColorSpace), []);
  const rotationY = useMemo(() => skyRotationFor(SKY_SUN_AZIMUTH, SUN_DIR), []);

  return (
    <group>
      <SkyDome url={`${BASE}/sky_2k.hdr`} rotationY={rotationY} clampLuminance={8} environmentIntensity={0.75} backgroundIntensity={0.9} />
      <fogExp2 attach="fog" args={[fogColor, 0.00021]} />
      <VenueSun quality={quality} direction={SUN_DIR} intensity={8.5} color="#fff0dc" softness={quality?.shadowSoftness ?? 2} />

      <Mesa material={terrain} level={level} />
      <Buttes material={butteMaterial} level={level} />
      <Boulders material={boulderMaterial} level={level} />
      <Scrub level={level} />
      <Ramada />

      <CourtSlab quality={quality} concrete={concrete} />
      <CourtLines style={{ lines: '#f3eee6', lineWidth: 6.5, wear: 0.38, seed: 12 }} roughness={0.8} />
      <VenueHoops quality={quality} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} variant="outdoor" net="chain" />
    </group>
  );
}
