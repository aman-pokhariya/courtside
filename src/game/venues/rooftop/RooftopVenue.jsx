// Skyline Rooftop: a sport-tile court on top of a ~30-storey tower at night.
//
// What you see:
//   - the real night sky and skyline of a big riverside city (Poly Haven HDR
//     photo, cropped to the sky above the horizon) on a camera-centred dome
//   - hundreds of instanced towers with procedural lit windows around us,
//     most of them ending far below the roof, some rising above it
//   - the street grid glowing 118 m below, fading into the night haze
//   - a concrete roof deck with a glass-and-steel safety railing, HVAC units,
//     a timber water tower, a stair bulkhead and four LED floodlight masts
//
// Only VenueSun casts shadows (the floodlights are shadowless spots), so the
// player and ball keep one crisp shadow. Scenery that gets between the camera
// and the player (water tower, bulkhead) fades out.
import { useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';
import { live } from '../../state/live.js';
import CourtLines from '../shared/CourtLines.jsx';
import { VenueHoops } from '../shared/Hoop.jsx';
import VenueEnvironment from '../shared/VenueEnvironment.jsx';
import VenueSun from '../shared/VenueSun.jsx';
import {
  createCityGlowTexture,
  createFacadeMaterial,
  createGlowTexture,
  createUnitTowerGeometry,
  fadeObjects,
  seededRandom,
  setFacadeAttributes,
  tiled,
} from './cityKit.js';

export const look = { exposure: 1.05, bloom: 0.6, bloomThreshold: 0.78, vignette: 0.55, contrast: 0.06, saturation: 0.04 };

const ROOF = { halfX: 26, halfZ: 36 };   // roof deck edge (the parapet sits here)
const STREET_Y = -118;                    // street level far below
const FOG_COLOR = '#1f1d33';
const BASE = publicUrl('venues/rooftop/');

// The camera normally stops at 220 m; the skyline needs a few kilometres.
function useFarCamera(far) {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    const previous = camera.far;
    camera.far = far;
    camera.updateProjectionMatrix();
    return () => {
      camera.far = previous;
      camera.updateProjectionMatrix();
    };
  }, [camera, far]);
}

// ---------- Sky: the real photo, horizon kept at eye level ----------
const SKY_RADIUS = 2400;
// The photo is cropped just above its horizon (rows 0..2036 of 4096).
const SKY_THETA = Math.PI * (2036 / 4096);
// Turn the photo so the river skyline (its brightest towers) sits beyond the north hoop.
const SKY_PHI_START = 2.117;

function SkyDome() {
  const groupRef = useRef(null);
  const source = useTexture(`${BASE}skyline_bund_4k.jpg`);
  const map = useMemo(() => {
    const t = source.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(-1, 1); // seen from inside: un-mirror
    t.offset.set(1, 0);
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  }, [source]);
  const geometry = useMemo(() => new THREE.SphereGeometry(SKY_RADIUS, 96, 32, SKY_PHI_START, Math.PI * 2, 0, SKY_THETA), []);
  useEffect(() => () => { geometry.dispose(); map.dispose(); }, [geometry, map]);
  useFrame(({ camera }) => groupRef.current?.position.copy(camera.position));
  return (
    <group ref={groupRef}>
      <mesh geometry={geometry} renderOrder={-10} frustumCulled={false}>
        <meshBasicMaterial map={map} side={THREE.BackSide} depthWrite={false} fog={false} color={[1.18, 1.14, 1.22]} />
      </mesh>
      <HazeBand />
    </group>
  );
}

// Night haze where the photo ends: covers the horizon gap and the far city.
function HazeBand() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(FOG_COLOR) },
      uGlow: { value: new THREE.Color('#7a4a52') },
    },
    vertexShader: /* glsl */ `
      varying float vH;
      void main() {
        vH = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uGlow;
      varying float vH;
      void main() {
        // top 8% fades out over the photo's horizon; a warm city glow just below it
        // fades in just under the photo's horizon; denser further down
        float alpha = smoothstep(0.985, 0.9, vH) * (0.55 + 0.45 * smoothstep(0.9, 0.6, vH));
        float glow = exp(-pow((vH - 0.88) * 12.0, 2.0));
        vec3 col = uColor * (0.55 + 0.25 * vH) + uGlow * glow * 0.35;
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    fog: false,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  // Top edge 1.3 degrees above eye level, bottom far below the street.
  const radius = SKY_RADIUS * 0.9;
  const top = radius * Math.tan(THREE.MathUtils.degToRad(0.6));
  const height = 560;
  return (
    <mesh position={[0, top - height / 2, 0]} material={material} renderOrder={-9} frustumCulled={false}>
      <cylinderGeometry args={[radius, radius, height, 72, 1, true]} />
    </mesh>
  );
}

// ---------- The city around and below ----------
function buildSkyline() {
  const rand = seededRandom(0.7319);
  const tints = [
    [0.22, 0.28, 0.4],   // blue glass
    [0.3, 0.33, 0.38],   // grey glass
    [0.42, 0.39, 0.35],  // concrete
    [0.45, 0.3, 0.22],   // brick
    [0.36, 0.36, 0.3],   // stone
  ];
  const buildings = [
    // Our own tower, under the roof deck.
    { x: 0, z: 0, w: ROOF.halfX * 2 + 0.3, d: ROOF.halfZ * 2 + 0.3, baseY: STREET_Y, h: -STREET_Y - 0.5, seed: 0.5, lit: 0.5, tint: [0.3, 0.32, 0.36], bayW: 3, floorH: 3.9 },
  ];
  const grid = 0.11; // the street grid is turned a little
  for (let i = 0; i < 250; i += 1) {
    const r = 150 + Math.pow(rand(), 1.35) * 1300;
    const a = rand() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    // Keep the photo's river skyline (to the north) clear: only low blocks there.
    const north = Math.abs(Math.atan2(z, x) + Math.PI / 2) < 0.8;
    const tall = !north && r > 300 && rand() < 0.22;
    const h = tall ? 125 + rand() * 140 : 28 + Math.pow(rand(), 0.9) * (north ? 70 : 95);
    buildings.push({
      x,
      z,
      w: 22 + rand() * 38,
      d: 22 + rand() * 38,
      baseY: STREET_Y,
      h,
      rotY: grid + (rand() < 0.15 ? rand() * 0.6 : 0),
      seed: rand() * 100,
      lit: 0.14 + rand() * 0.3,
      tint: tints[Math.floor(rand() * tints.length)],
      bayW: 2.2 + rand() * 1.6,
      floorH: 3.4 + rand() * 0.8,
    });
  }
  return buildings;
}

function CityAround() {
  const meshRef = useRef(null);
  const beaconRef = useRef(null);
  const buildings = useMemo(buildSkyline, []);
  const geometry = useMemo(createUnitTowerGeometry, []);
  const material = useMemo(() => createFacadeMaterial({ gain: 1.25 }), []);
  const beacons = useMemo(() => buildings.filter((b) => b.baseY + b.h > 4).flatMap((b) => {
    const top = b.baseY + b.h + 1.2;
    const c = Math.cos(b.rotY ?? 0);
    const s = Math.sin(b.rotY ?? 0);
    return [[-1, -1], [1, 1]].map(([u, v]) => {
      const lx = (u * b.w) / 2.2;
      const lz = (v * b.d) / 2.2;
      return [b.x + lx * c + lz * s, top, b.z - lx * s + lz * c];
    });
  }), [buildings]);
  const beaconMaterial = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.12), fog: false }), []);
  const cityTexture = useMemo(() => {
    const t = createCityGlowTexture().clone();
    t.repeat.set(20, 20);
    t.needsUpdate = true;
    return t;
  }, []);

  useLayoutEffect(() => {
    if (meshRef.current) setFacadeAttributes(meshRef.current, buildings);
    const beacon = beaconRef.current;
    if (beacon) {
      const m = new THREE.Matrix4();
      beacons.forEach((p, i) => beacon.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2])));
      beacon.instanceMatrix.needsUpdate = true;
      beacon.computeBoundingSphere();
    }
  }, [buildings, beacons]);
  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
    beaconMaterial.dispose();
    cityTexture.dispose();
  }, [geometry, material, beaconMaterial, cityTexture]);

  // Aviation warning lights blink together.
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const blink = Math.pow(Math.max(0, Math.sin(t * 2.6)), 10);
    beaconMaterial.color.setRGB(0.25 + blink * 4, 0.02 + blink * 0.25, 0.01 + blink * 0.15);
  });

  return (
    <group>
      <instancedMesh ref={meshRef} args={[geometry, material, buildings.length]} frustumCulled={false} />
      <instancedMesh ref={beaconRef} args={[undefined, beaconMaterial, beacons.length]} frustumCulled={false}>
        <sphereGeometry args={[0.9, 8, 6]} />
      </instancedMesh>
      {/* The streets far below */}
      <mesh rotation={[-Math.PI / 2, 0, 0.11]} position={[0, STREET_Y, 0]}>
        <planeGeometry args={[8400, 8400]} />
        <meshBasicMaterial map={cityTexture} color={[1.25, 1.18, 1.15]} />
      </mesh>
    </group>
  );
}

// ---------- Roof deck and court ----------
// Court tile colours, drawn to match the regulation lines (courtLines.js):
// boundary at x = ±10.61, z = ±20.63; key 5.16 m wide x 8.0 m; circle r 2.75 m.
function createCourtColorTexture() {
  const pxPerM = 24;
  const W = 25;
  const L = 45;
  const canvas = document.createElement('canvas');
  canvas.width = W * pxPerM;
  canvas.height = L * pxPerM;
  const ctx = canvas.getContext('2d');
  const X = (m) => (m + W / 2) * pxPerM;
  const Z = (m) => (m + L / 2) * pxPerM;
  ctx.fillStyle = '#30343b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#264a74';
  ctx.fillRect(X(-10.613), Z(-20.631), 21.226 * pxPerM, 41.262 * pxPerM);
  ctx.fillStyle = '#8f2f2a';
  for (const dir of [-1, 1]) {
    const z0 = dir < 0 ? -20.631 : 20.631 - 7.998;
    ctx.fillRect(X(-2.578), Z(z0), 5.156 * pxPerM, 7.998 * pxPerM);
  }
  ctx.beginPath();
  ctx.arc(X(0), Z(0), 2.75 * pxPerM, 0, Math.PI * 2);
  ctx.fill();
  // Scuffs and sun-faded patches so the colour isn't flat.
  const rand = seededRandom(0.913);
  for (let i = 0; i < 260; i += 1) {
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    const r = 6 + rand() * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rand() < 0.5;
    g.addColorStop(0, light ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Rubber shoe marks.
  ctx.strokeStyle = 'rgba(10,10,12,0.12)';
  for (let i = 0; i < 90; i += 1) {
    ctx.lineWidth = 1 + rand() * 2;
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rand() - 0.5) * 40, y + (rand() - 0.5) * 40, x + (rand() - 0.5) * 70, y + (rand() - 0.5) * 70);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, size: [W, L] };
}

function RoofDeck() {
  const [tileNor, tileRough, conDiff, conNor, conRough] = useTexture([
    `${BASE}rubber_tiles_nor_gl_1k.jpg`,
    `${BASE}rubber_tiles_rough_1k.jpg`,
    `${BASE}concrete_floor_02_diff_1k.jpg`,
    `${BASE}concrete_floor_02_nor_gl_1k.jpg`,
    `${BASE}concrete_floor_02_rough_1k.jpg`,
  ]);
  const court = useMemo(createCourtColorTexture, []);
  const maps = useMemo(() => {
    const [W, L] = court.size;
    const deckX = (ROOF.halfX * 2) / 4;
    const deckZ = (ROOF.halfZ * 2) / 4;
    return {
      tileNor: tiled(tileNor, W / 1.6, L / 1.6),
      tileRough: tiled(tileRough, W / 1.6, L / 1.6),
      deckDiff: tiled(conDiff, deckX, deckZ, { srgb: true }),
      deckNor: tiled(conNor, deckX, deckZ),
      deckRough: tiled(conRough, deckX, deckZ),
      wallDiff: tiled(conDiff, 18, 0.6, { srgb: true }),
      wallNor: tiled(conNor, 18, 0.6),
    };
  }, [court, tileNor, tileRough, conDiff, conNor, conRough]);
  useEffect(() => () => {
    court.texture.dispose();
    Object.values(maps).forEach((t) => t.dispose());
  }, [court, maps]);

  return (
    <group>
      {/* Concrete roof deck */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]} receiveShadow>
        <planeGeometry args={[ROOF.halfX * 2, ROOF.halfZ * 2]} />
        <meshStandardMaterial map={maps.deckDiff} normalMap={maps.deckNor} roughnessMap={maps.deckRough} color="#9da2ab" roughness={1} normalScale={[0.8, 0.8]} envMapIntensity={0.55} />
      </mesh>
      {/* Sport-court tiles */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={court.size} />
        <meshStandardMaterial map={court.texture} normalMap={maps.tileNor} roughnessMap={maps.tileRough} roughness={0.92} normalScale={[0.7, 0.7]} envMapIntensity={0.7} />
      </mesh>
      <CourtLines style={{ lines: '#f2f4f6', lineWidth: 6.5 }} roughness={0.6} />
      <Parapet wallMap={maps.wallDiff} wallNormal={maps.wallNor} />
    </group>
  );
}

// Concrete parapet + frameless glass + steel posts and handrail.
function Parapet({ wallMap, wallNormal }) {
  const postsRef = useRef(null);
  const sides = useMemo(() => [
    { pos: [0, 0, -ROOF.halfZ], size: [ROOF.halfX * 2 + 0.35, ROOF.halfZ] },
    { pos: [0, 0, ROOF.halfZ], size: [ROOF.halfX * 2 + 0.35, ROOF.halfZ] },
    { pos: [-ROOF.halfX, 0, 0], size: [ROOF.halfZ * 2, ROOF.halfX], vertical: true },
    { pos: [ROOF.halfX, 0, 0], size: [ROOF.halfZ * 2, ROOF.halfX], vertical: true },
  ], []);
  const posts = useMemo(() => {
    const list = [];
    for (let x = -ROOF.halfX; x <= ROOF.halfX + 0.01; x += 1.85) list.push([x, -ROOF.halfZ], [x, ROOF.halfZ]);
    for (let z = -ROOF.halfZ + 1.85; z < ROOF.halfZ; z += 1.85) list.push([-ROOF.halfX, z], [ROOF.halfX, z]);
    return list;
  }, []);
  useLayoutEffect(() => {
    const mesh = postsRef.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    posts.forEach(([x, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, 1.62, z)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [posts]);

  return (
    <group>
      {sides.map(({ pos, size, vertical }) => (
        <group key={pos.join(',')} position={pos} rotation={[0, vertical ? Math.PI / 2 : 0, 0]}>
          <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
            <boxGeometry args={[size[0], 1.8, 0.38]} />
            <meshStandardMaterial map={wallMap} normalMap={wallNormal} color="#8f949c" roughness={0.92} envMapIntensity={0.5} />
          </mesh>
          {/* coping stone */}
          <mesh position={[0, 1.24, 0]} receiveShadow>
            <boxGeometry args={[size[0], 0.08, 0.5]} />
            <meshStandardMaterial color="#a4a8ae" roughness={0.7} />
          </mesh>
          {/* glass panels */}
          <mesh position={[0, 1.92, 0]} renderOrder={2}>
            <boxGeometry args={[size[0], 1.25, 0.025]} />
            <meshStandardMaterial color="#b7cad8" transparent opacity={0.13} roughness={0.03} metalness={0.1} envMapIntensity={2.4} depthWrite={false} />
          </mesh>
          {/* handrail */}
          <mesh position={[0, 2.58, 0]}>
            <boxGeometry args={[size[0], 0.06, 0.09]} />
            <meshStandardMaterial color="#c9ced4" metalness={0.92} roughness={0.32} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={postsRef} args={[undefined, undefined, posts.length]} frustumCulled={false}>
        <boxGeometry args={[0.07, 1.4, 0.07]} />
        <meshStandardMaterial color="#b9bec5" metalness={0.9} roughness={0.35} />
      </instancedMesh>
    </group>
  );
}

// ---------- Floodlight masts ----------
const MASTS = [[-17.4, -19.5], [17.4, -19.5], [-17.4, 19.5], [17.4, 19.5]];
const MAST_HEIGHT = 9.6;

function Floodlights() {
  const glow = useMemo(createGlowTexture, []);
  const targets = useMemo(() => MASTS.map(([x, z]) => {
    const t = new THREE.Object3D();
    t.position.set(x * 0.25, 0, z * 0.45);
    return t;
  }), []);
  return (
    <group>
      {MASTS.map(([x, z], i) => {
        const yaw = Math.atan2(-x, -z);
        return (
          <group key={`${x},${z}`}>
            <mesh position={[x, MAST_HEIGHT / 2, z]} castShadow>
              <cylinderGeometry args={[0.09, 0.14, MAST_HEIGHT, 12]} />
              <meshStandardMaterial color="#6d737b" metalness={0.85} roughness={0.42} />
            </mesh>
            <mesh position={[x, 0.15, z]}>
              <cylinderGeometry args={[0.32, 0.38, 0.3, 16]} />
              <meshStandardMaterial color="#55595f" metalness={0.6} roughness={0.6} />
            </mesh>
            <group position={[x, MAST_HEIGHT, z]} rotation={[0, yaw, 0]}>
              <group rotation={[-0.55, 0, 0]}>
                <mesh position={[0, 0, 0.05]}>
                  <boxGeometry args={[1.5, 0.85, 0.22]} />
                  <meshStandardMaterial color="#2c3036" metalness={0.7} roughness={0.45} />
                </mesh>
                <mesh position={[0, 0, 0.17]}>
                  <planeGeometry args={[1.32, 0.68]} />
                  <meshBasicMaterial color={[5.5, 5.3, 4.9]} toneMapped={false} />
                </mesh>
                <sprite position={[0, 0, 0.6]} scale={[4.2, 4.2, 1]}>
                  <spriteMaterial map={glow} color={[1.6, 1.55, 1.45]} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} transparent />
                </sprite>
              </group>
            </group>
            <primitive object={targets[i]} />
            {(i === 1 || i === 2) && <spotLight
              position={[x, MAST_HEIGHT - 0.2, z]}
              target={targets[i]}
              angle={0.95}
              penumbra={0.8}
              intensity={230}
              decay={2}
              distance={60}
              color="#f3f1ea"
            />}
          </group>
        );
      })}
    </group>
  );
}

// ---------- Rooftop equipment ----------
function HvacUnit({ position, size = [2.4, 1.6, 3.6], rotation = 0 }) {
  const [w, h, d] = size;
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.1, 0]} receiveShadow>
        <boxGeometry args={[w + 0.3, 0.2, d + 0.3]} />
        <meshStandardMaterial color="#4b4f55" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.2 + h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color="#9aa0a6" metalness={0.55} roughness={0.48} />
      </mesh>
      {/* louvres */}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} position={[w / 2 + 0.005, 0.45 + i * (h - 0.4) / 7, 0]}>
          <boxGeometry args={[0.02, 0.05, d * 0.86]} />
          <meshStandardMaterial color="#3e4247" metalness={0.5} roughness={0.6} />
        </mesh>
      ))}
      {[-d / 4, d / 4].map((oz) => (
        <group key={oz} position={[0, 0.2 + h, oz]}>
          <mesh position={[0, 0.12, 0]}>
            <cylinderGeometry args={[Math.min(w, d / 2) * 0.42, Math.min(w, d / 2) * 0.42, 0.24, 24, 1, true]} />
            <meshStandardMaterial color="#7d838a" metalness={0.6} roughness={0.45} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[Math.min(w, d / 2) * 0.41, 24]} />
            <meshStandardMaterial color="#15171a" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function createStaveTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(0.28);
  const staves = 48;
  for (let i = 0; i < staves; i += 1) {
    const tone = 70 + rand() * 40;
    ctx.fillStyle = `rgb(${tone + 22},${tone + 6},${tone - 12})`;
    ctx.fillRect((i * 512) / staves, 0, 512 / staves, 256);
    ctx.fillStyle = 'rgba(20,12,6,0.5)';
    ctx.fillRect((i * 512) / staves, 0, 1.4, 256);
    for (let k = 0; k < 6; k += 1) {
      ctx.fillStyle = `rgba(30,20,10,${0.05 + rand() * 0.12})`;
      ctx.fillRect((i * 512) / staves + rand() * 9, rand() * 256, 1, 20 + rand() * 80);
    }
  }
  // water streaks
  for (let k = 0; k < 40; k += 1) {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(10,8,6,0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(rand() * 512, 120 + rand() * 60, 3 + rand() * 8, 140);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function WaterTower({ groupRef, position }) {
  const staves = useMemo(createStaveTexture, []);
  useEffect(() => () => staves.dispose(), [staves]);
  const legH = 5.2;
  const R = 2.4;
  return (
    <group ref={groupRef} position={position}>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
        <mesh key={`${sx}${sz}`} position={[sx * 1.9, legH / 2, sz * 1.9]} castShadow>
          <boxGeometry args={[0.26, legH, 0.26]} />
          <meshStandardMaterial color="#2f3236" metalness={0.75} roughness={0.55} />
        </mesh>
      ))}
      {[0, Math.PI / 2].map((ry) => [-1.9, 1.9].map((o) => (
        <mesh key={`${ry}${o}`} position={[ry ? o : 0, legH * 0.45, ry ? 0 : o]} rotation={[0, ry, 0.95]}>
          <boxGeometry args={[0.06, 5.2, 0.06]} />
          <meshStandardMaterial color="#2a2d31" metalness={0.75} roughness={0.55} />
        </mesh>
      )))}
      <mesh position={[0, legH + 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.6, 0.16, 4.6]} />
        <meshStandardMaterial color="#3a3d42" metalness={0.6} roughness={0.6} />
      </mesh>
      <mesh position={[0, legH + 0.16 + 2.1, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[R, R * 1.04, 4.2, 40]} />
        <meshStandardMaterial map={staves} roughness={0.88} />
      </mesh>
      {[0.5, 1.5, 2.5, 3.5].map((y) => (
        <mesh key={y} position={[0, legH + 0.16 + y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R + 0.035 + (3.5 - y) * 0.01, 0.035, 6, 48]} />
          <meshStandardMaterial color="#2a2c2f" metalness={0.8} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, legH + 4.36 + 0.7, 0]} castShadow>
        <coneGeometry args={[R + 0.18, 1.4, 40]} />
        <meshStandardMaterial color="#2b2a29" roughness={0.75} metalness={0.2} />
      </mesh>
    </group>
  );
}

function createSignTexture(text, fg = '#f4f1e8', bg = '#1b3a5c') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 108);
  ctx.fillStyle = fg;
  ctx.font = '700 56px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function StairBulkhead({ groupRef, position }) {
  const sign = useMemo(() => createSignTexture('ROOF ACCESS'), []);
  const glow = useMemo(createGlowTexture, []);
  useEffect(() => () => sign.dispose(), [sign]);
  return (
    <group ref={groupRef} position={position}>
      <mesh position={[0, 2.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[6, 4.2, 5.4]} />
        <meshStandardMaterial color="#5d626a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 4.3, 0]}>
        <boxGeometry args={[6.3, 0.2, 5.7]} />
        <meshStandardMaterial color="#3d4147" roughness={0.8} />
      </mesh>
      {/* door on the court side */}
      <mesh position={[-3.01, 1.1, 0.8]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.05, 2.15]} />
        <meshStandardMaterial color="#2a3a4a" metalness={0.6} roughness={0.45} />
      </mesh>
      <mesh position={[-3.02, 2.75, 0.8]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.6, 0.4]} />
        <meshStandardMaterial map={sign} roughness={0.5} emissive="#ffffff" emissiveMap={sign} emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[-3.08, 2.45, 2.0]}>
        <boxGeometry args={[0.16, 0.22, 0.3]} />
        <meshBasicMaterial color={[4, 3.4, 2.4]} toneMapped={false} />
      </mesh>
      <sprite position={[-3.3, 2.45, 2.0]} scale={[2.2, 2.2, 1]}>
        <spriteMaterial map={glow} color={[1.4, 1.05, 0.65]} blending={THREE.AdditiveBlending} depthWrite={false} transparent />
      </sprite>
    </group>
  );
}

function Bench({ position, rotation = 0 }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.2, 0.08, 0.5]} />
        <meshStandardMaterial color="#6b4b31" roughness={0.8} />
      </mesh>
      {[-1.3, 1.3].map((x) => (
        <mesh key={x} position={[x, 0.22, 0]} castShadow>
          <boxGeometry args={[0.08, 0.44, 0.46]} />
          <meshStandardMaterial color="#25282c" metalness={0.7} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function RoofProps() {
  const towerRef = useRef(null);
  const bulkRef = useRef(null);
  const fadeItems = useRef([]);
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    fadeItems.current = [
      { object: towerRef.current, center: new THREE.Vector3(-20.5, 6, -30.5), radius: 3.6 },
      { object: bulkRef.current, center: new THREE.Vector3(20, 2.2, 30), radius: 4.2 },
    ].filter((item) => item.object);
  }, []);
  useFrame((_, delta) => fadeObjects(fadeItems.current, camera, live.player.position, delta));

  return (
    <group>
      <HvacUnit position={[-19.6, 0, -9]} />
      <HvacUnit position={[-19.6, 0, 7.5]} size={[2.2, 1.4, 3]} />
      <HvacUnit position={[20, 0, 11]} size={[2.6, 1.8, 4.2]} />
      <HvacUnit position={[20.6, 0, -13]} size={[2, 1.3, 2.6]} rotation={0.02} />
      {/* conduit runs along the deck */}
      {[[-22.5, -12], [22.8, 6]].map(([x, z]) => (
        <mesh key={x} position={[x, 0.18, z]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.12, 30, 10]} />
          <meshStandardMaterial color="#8c9198" metalness={0.8} roughness={0.4} />
        </mesh>
      ))}
      <Bench position={[-16.6, 0, 0]} rotation={Math.PI / 2} />
      <Bench position={[-16.6, 0, -4.2]} rotation={Math.PI / 2} />
      <WaterTower groupRef={towerRef} position={[-20.5, 0, -30.5]} />
      <StairBulkhead groupRef={bulkRef} position={[20, 0, 30]} />
    </group>
  );
}

export default function RooftopVenue({ quality, northNetPulseRef, southNetPulseRef }) {
  useFarCamera(4200);
  return (
    <group>
      <color attach="background" args={['#14122a']} />
      <fogExp2 attach="fog" args={[FOG_COLOR, 0.0015]} />

      {/* Real light from the city photo (reflections in rim, ball, glass) */}
      <VenueEnvironment files={`${BASE}shanghai_bund_1k.hdr`} background={false} environmentIntensity={0.55} rotationY={2.12} />
      <hemisphereLight args={['#5b5f92', '#1c1813', 0.32]} />
      {/* Key light: the floodlights' combined throw, from the north-east */}
      <VenueSun quality={quality} direction={[0.5, 1.25, -0.55]} intensity={1.7} color="#e6edff" softness={3} />

      <SkyDome />
      <CityAround />
      <RoofDeck />
      <Floodlights />
      <RoofProps />

      <VenueHoops quality={quality} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} variant="outdoor" net="nylon" />
    </group>
  );
}
