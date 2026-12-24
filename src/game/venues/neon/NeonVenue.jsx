// Neon Rain: a street court in a city block on a rainy night.
//
//   - wet asphalt (Poly Haven PBR) that mirrors the neon: a real planar
//     reflection on High/Ultra, light streaks + glossy puddles on Medium/Low
//   - made-up neon shop signs (no real brands) that light the ground in colour
//   - rain streaks around the camera, splash ripples on the court, steam
//     drifting from street vents
//   - brick buildings with lit windows, shop fronts with roller shutters,
//     fire escapes, a chain-link fence that fades when the camera is outside it
// Only VenueSun casts shadows (a cold street-light key), so the player keeps
// one clear shadow; the neon adds shadowless coloured pools of light.
import { MeshReflectorMaterial, useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';
import CourtLines from '../shared/CourtLines.jsx';
import { VenueHoops } from '../shared/Hoop.jsx';
import VenueEnvironment from '../shared/VenueEnvironment.jsx';
import VenueSun from '../shared/VenueSun.jsx';
import { createFacadeMaterial, createGlowTexture, createUnitTowerGeometry, seededRandom, setFacadeAttributes, tiled } from '../rooftop/cityKit.js';

export const look = { exposure: 1.12, bloom: 0.95, bloomThreshold: 0.62, vignette: 0.62, contrast: 0.08, saturation: 0.1 };

const BASE = publicUrl('venues/neon/');
const FOG = '#14121d';
const FENCE = { x: 17, z: 27.5, h: 4 };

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

// ---------- Neon sign textures ----------
function createNeonTexture(lines, color, { vertical = false, font = 'Anton, Impact, sans-serif', weight = 400 } = {}) {
  const pad = 40;
  const size = vertical ? 120 : 110;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `${weight} ${size}px ${font}`;
  const chars = vertical ? [...lines[0]] : lines;
  const widths = chars.map((t) => ctx.measureText(t).width);
  const w = vertical ? Math.max(...widths) + pad * 2 : Math.max(...widths) + pad * 2;
  const h = vertical ? chars.length * size * 1.02 + pad * 2 : lines.length * size * 1.08 + pad * 2;
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const draw = (pass) => chars.forEach((t, i) => {
    const y = pad + (i + 0.5) * size * (vertical ? 1.02 : 1.08);
    if (pass === 'glow') {
      ctx.shadowColor = color;
      ctx.shadowBlur = 34;
      ctx.strokeStyle = color;
      ctx.lineWidth = 9;
      ctx.strokeText(t, canvas.width / 2, y);
      ctx.shadowBlur = 14;
      ctx.strokeText(t, canvas.width / 2, y);
    } else {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2.6;
      ctx.strokeText(t, canvas.width / 2, y);
    }
  });
  draw('glow');
  draw('core');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { texture, aspect: canvas.width / canvas.height };
}

// [text lines, colour, position, rotationY, height (m), options]
const SIGNS = [
  { text: ['NOODLE', 'HOUSE'], color: '#ff3d8b', pos: [27.6, 6.2, -14], rotY: -Math.PI / 2, h: 3.2, light: true },
  { text: ['KARAOKE'], color: '#36e7ff', pos: [27.6, 5.4, 2], rotY: -Math.PI / 2, h: 1.6 },
  { text: ['BAR 88'], color: '#ffb22e', pos: [27.6, 4.9, 15], rotY: -Math.PI / 2, h: 1.9, light: true },
  { text: ['HOTEL'], color: '#ff4040', pos: [26.4, 11, 8], rotY: 0, h: 6.4, vertical: true, blade: true },
  { text: ['ARCADE'], color: '#8f6bff', pos: [-26.9, 5.2, -6], rotY: Math.PI / 2, h: 1.9, light: true },
  { text: ['OPEN 24H'], color: '#3dff95', pos: [-26.9, 3.7, 9], rotY: Math.PI / 2, h: 1.2 },
  { text: ['DUMPLINGS'], color: '#ffd04a', pos: [-26.9, 4.6, 22], rotY: Math.PI / 2, h: 1.3 },
  { text: ['RAMEN'], color: '#ff5ad1', pos: [-25.8, 10.5, -18], rotY: Math.PI / 2, h: 5.2, vertical: true, blade: true },
  { text: ['NEO', 'CITY'], color: '#36e7ff', pos: [-6, 12, -37.4], rotY: 0, h: 6.5, light: true },
  { text: ['LAUNDRY'], color: '#9fe3ff', pos: [9, 4.2, -37.4], rotY: 0, h: 1.4 },
  { text: ['TATTOO'], color: '#ff4a6b', pos: [-8, 4.4, 37.4], rotY: Math.PI, h: 1.5 },
  { text: ['CAFE'], color: '#ffa13d', pos: [8, 4.6, 37.4], rotY: Math.PI, h: 1.7, light: true },
];

function NeonSigns({ level }) {
  const glow = useMemo(createGlowTexture, []);
  const signs = useMemo(() => SIGNS.map((sign) => {
    const { texture, aspect } = createNeonTexture(sign.text, sign.color, { vertical: sign.vertical });
    return { ...sign, texture, aspect };
  }), []);
  useEffect(() => () => signs.forEach((s) => s.texture.dispose()), [signs]);
  // Flicker one sign now and then (a tired tube).
  const flickerRef = useRef(null);
  useFrame(({ clock }) => {
    const m = flickerRef.current;
    if (!m) return;
    const t = clock.elapsedTime;
    const off = Math.sin(t * 13.1) > 0.93 || (t % 7.3 > 7.0 && Math.sin(t * 40) > 0);
    m.opacity = off ? 0.25 : 1;
  });
  const lights = signs.filter((s) => s.light).slice(0, level === 'low' ? 2 : 4);
  return (
    <group>
      {signs.map((s, i) => {
        const w = s.h * s.aspect;
        return (
          <group key={s.text.join(' ')} position={s.pos} rotation={[0, s.rotY + (s.blade ? Math.PI / 2 : 0), 0]}>
            {/* dark backing board */}
            <mesh position={[0, 0, -0.06]}>
              <boxGeometry args={[w * 0.96, s.h * 0.92, 0.1]} />
              <meshStandardMaterial color="#0c0d10" roughness={0.6} metalness={0.4} />
            </mesh>
            <mesh position={[0, 0, 0.01]}>
              <planeGeometry args={[w, s.h]} />
              <meshBasicMaterial
                ref={i === 1 ? flickerRef : undefined}
                map={s.texture}
                transparent
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                color={[2.4, 2.4, 2.4]}
                fog={false}
                toneMapped={false}
              />
            </mesh>
            {s.blade && (
              <mesh position={[0, 0, -0.13]} rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[w, s.h]} />
                <meshBasicMaterial map={s.texture} transparent depthWrite={false} blending={THREE.AdditiveBlending} color={[2.2, 2.2, 2.2]} fog={false} />
              </mesh>
            )}
            {/* soft halo in the wet air */}
            <sprite position={[0, 0, 0.5]} scale={[w * 1.6, s.h * 2.2, 1]}>
              <spriteMaterial map={glow} color={new THREE.Color(s.color).multiplyScalar(0.55)} blending={THREE.AdditiveBlending} depthWrite={false} transparent fog={false} />
            </sprite>
            {/* reflection streak on the wet street below the sign */}
            {!s.blade && (
              <mesh position={[0, -s.pos[1] + 0.02, 2.6]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
                <planeGeometry args={[w * 0.8, 5.2]} />
                <meshBasicMaterial map={glow} color={new THREE.Color(s.color).multiplyScalar(0.5)} blending={THREE.AdditiveBlending} transparent depthWrite={false} fog={false} />
              </mesh>
            )}
            {s.light && lights.includes(s) && (
              <pointLight position={[0, -s.h * 0.3, 1.6]} color={s.color} intensity={38} distance={26} decay={2} />
            )}
          </group>
        );
      })}
    </group>
  );
}

// ---------- Ground: wet asphalt ----------
function createPuddleMask() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  // roughness: light = rough asphalt, dark = standing water
  ctx.fillStyle = 'rgb(150,150,150)';
  ctx.fillRect(0, 0, size, size);
  const rand = seededRandom(0.613);
  for (let i = 0; i < 70; i += 1) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 46;
    const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
    g.addColorStop(0, 'rgba(10,10,10,0.95)');
    g.addColorStop(0.7, 'rgba(20,20,20,0.6)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r * (0.7 + rand()), r * (0.5 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function WetGround({ quality }) {
  const [diff, nor] = useTexture([`${BASE}asphalt_02_diff_1k.jpg`, `${BASE}asphalt_02_nor_gl_1k.jpg`]);
  const size = [110, 120];
  const maps = useMemo(() => {
    const puddles = createPuddleMask();
    puddles.repeat.set(size[0] / 16, size[1] / 16);
    return {
      diff: tiled(diff, size[0] / 3.5, size[1] / 3.5, { srgb: true }),
      nor: tiled(nor, size[0] / 3.5, size[1] / 3.5),
      puddles,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diff, nor]);
  useEffect(() => () => Object.values(maps).forEach((t) => t.dispose()), [maps]);

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow>
      <planeGeometry args={size} />
      {quality.reflections ? (
        <MeshReflectorMaterial
          map={maps.diff}
          normalMap={maps.nor}
          normalScale={[0.35, 0.35]}
          roughnessMap={maps.puddles}
          color="#7c7c84"
          roughness={0.55}
          metalness={0.05}
          resolution={quality.reflectorRes ?? 512}
          blur={[160, 60]}
          mixBlur={0.85}
          mixStrength={2.2}
          mixContrast={1.15}
          mirror={0.75}
          depthScale={0.4}
          minDepthThreshold={0.5}
          maxDepthThreshold={1.3}
          depthToBlurRatioBias={0.2}
          distortion={0.25}
          distortionMap={maps.puddles}
          envMapIntensity={0.9}
        />
      ) : (
        <meshStandardMaterial
          map={maps.diff}
          normalMap={maps.nor}
          normalScale={[0.4, 0.4]}
          roughnessMap={maps.puddles}
          roughness={0.5}
          metalness={0.08}
          color="#73737b"
          envMapIntensity={1.6}
        />
      )}
    </mesh>
  );
}

// ---------- Buildings around the lot ----------
const BLOCKS = (() => {
  const rand = seededRandom(0.247);
  const list = [];
  const tints = [[0.45, 0.25, 0.2], [0.38, 0.32, 0.28], [0.3, 0.3, 0.34], [0.5, 0.36, 0.26]];
  const row = (fixed, axis, from, to, face) => {
    for (let p = from; p < to;) {
      const width = 9 + rand() * 9;
      const depth = 16;
      const h = 14 + rand() * 22;
      const center = p + width / 2;
      const b = axis === 'x'
        ? { x: fixed + face * depth / 2, z: center, w: depth, d: width - 0.4 }
        : { x: center, z: fixed + face * depth / 2, w: width - 0.4, d: depth };
      list.push({ ...b, baseY: 0, h, seed: rand() * 100, lit: 0.18 + rand() * 0.3, tint: tints[Math.floor(rand() * tints.length)], bayW: 2.6 + rand() * 0.6, floorH: 3.2 + rand() * 0.4 });
      p += width;
    }
  };
  row(-27, 'x', -46, 46, -1);   // west row, facades at x = -27
  row(28, 'x', -46, 46, 1);     // east row across the street, facades at x = 28
  row(-38, 'z', -27, 28, -1);   // north end
  row(38, 'z', -27, 28, 1);     // south end
  // a few towers further out for a skyline
  for (let i = 0; i < 26; i += 1) {
    const a = rand() * Math.PI * 2;
    const r = 75 + rand() * 120;
    list.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, w: 18 + rand() * 20, d: 18 + rand() * 20, baseY: 0, h: 40 + rand() * 90, seed: rand() * 100, lit: 0.2 + rand() * 0.3, tint: tints[Math.floor(rand() * tints.length)], bayW: 2.6, floorH: 3.6 });
  }
  return list;
})();

function Buildings() {
  const meshRef = useRef(null);
  const geometry = useMemo(createUnitTowerGeometry, []);
  const material = useMemo(() => createFacadeMaterial({ gain: 1.15, warm: '#ffc98a', cool: '#bcd2ff', sky: '#2a2540' }), []);
  useLayoutEffect(() => {
    if (meshRef.current) setFacadeAttributes(meshRef.current, BLOCKS);
  }, []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <instancedMesh ref={meshRef} args={[geometry, material, BLOCKS.length]} frustumCulled={false} />;
}

// Brick ground floors with shop windows and roller shutters along the
// facades that face the court, so the close-up detail is real material.
function Storefronts() {
  const [brickDiff, brickNor, brickRough, shutterDiff, shutterNor] = useTexture([
    `${BASE}brick_4_diff_1k.jpg`,
    `${BASE}brick_4_nor_gl_1k.jpg`,
    `${BASE}brick_4_rough_1k.jpg`,
    `${BASE}painted_metal_shutter_diff_1k.jpg`,
    `${BASE}painted_metal_shutter_nor_gl_1k.jpg`,
  ]);
  const fronts = useMemo(() => [
    { pos: [-26.95, 0, 0], rotY: Math.PI / 2, len: 92 },
    { pos: [27.95, 0, 0], rotY: -Math.PI / 2, len: 92 },
    { pos: [0, 0, -37.95], rotY: 0, len: 55 },
    { pos: [0, 0, 37.95], rotY: Math.PI, len: 55 },
  ], []);
  const maps = useMemo(() => fronts.map((f) => ({
    diff: tiled(brickDiff, f.len / 2.5, 4.6 / 2.5, { srgb: true }),
    nor: tiled(brickNor, f.len / 2.5, 4.6 / 2.5),
    rough: tiled(brickRough, f.len / 2.5, 4.6 / 2.5),
  })), [fronts, brickDiff, brickNor, brickRough]);
  const shutter = useMemo(() => ({ diff: tiled(shutterDiff, 1, 1, { srgb: true }), nor: tiled(shutterNor, 1, 1) }), [shutterDiff, shutterNor]);
  useEffect(() => () => {
    maps.forEach((m) => Object.values(m).forEach((t) => t.dispose()));
    shutter.diff.dispose();
    shutter.nor.dispose();
  }, [maps, shutter]);

  const rand = useMemo(() => seededRandom(0.55), []);
  const bays = useMemo(() => fronts.map((f) => {
    const list = [];
    for (let u = -f.len / 2 + 3; u < f.len / 2 - 3; u += 6.5) {
      const kind = rand();
      list.push({ u, kind: kind < 0.42 ? 'shop' : kind < 0.8 ? 'shutter' : 'door', warm: rand() < 0.6 });
    }
    return list;
  }), [fronts, rand]);

  return (
    <group>
      {fronts.map((f, i) => (
        <group key={i} position={f.pos} rotation={[0, f.rotY, 0]}>
          <mesh position={[0, 2.3, 0]} receiveShadow>
            <planeGeometry args={[f.len, 4.6]} />
            <meshStandardMaterial map={maps[i].diff} normalMap={maps[i].nor} roughnessMap={maps[i].rough} color="#8d7f78" roughness={0.8} envMapIntensity={0.8} />
          </mesh>
          {/* wet, darker base of the wall */}
          <mesh position={[0, 0.35, 0.01]}>
            <planeGeometry args={[f.len, 0.7]} />
            <meshStandardMaterial color="#141214" transparent opacity={0.45} roughness={0.25} depthWrite={false} />
          </mesh>
          {bays[i].map((b) => (
            <group key={b.u} position={[b.u, 0, 0.02]}>
              {b.kind === 'shop' && (
                <>
                  <mesh position={[0, 1.75, 0]}>
                    <planeGeometry args={[4.2, 2.6]} />
                    <meshStandardMaterial color="#050506" emissive={b.warm ? '#ffb070' : '#a9d4ff'} emissiveIntensity={0.55} roughness={0.08} metalness={0.2} />
                  </mesh>
                  <mesh position={[0, 3.25, 0.04]}>
                    <boxGeometry args={[4.5, 0.12, 0.08]} />
                    <meshStandardMaterial color="#202226" metalness={0.7} roughness={0.4} />
                  </mesh>
                </>
              )}
              {b.kind === 'shutter' && (
                <mesh position={[0, 1.6, 0]}>
                  <planeGeometry args={[4.2, 3.2]} />
                  <meshStandardMaterial map={shutter.diff} normalMap={shutter.nor} roughness={0.55} metalness={0.5} color="#9aa0a8" />
                </mesh>
              )}
              {b.kind === 'door' && (
                <mesh position={[0, 1.15, 0]}>
                  <planeGeometry args={[1.3, 2.3]} />
                  <meshStandardMaterial color="#1d1b1a" roughness={0.6} />
                </mesh>
              )}
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

// Fire escapes and AC boxes on the west facades (instanced).
function FacadeDetails() {
  const railRef = useRef(null);
  const acRef = useRef(null);
  const { rails, acs } = useMemo(() => {
    const rand = seededRandom(0.81);
    const railList = [];
    const acList = [];
    for (const z of [-30, -12, 14, 31]) {
      for (let floor = 1; floor <= 4; floor += 1) {
        const y = 4.2 + floor * 3.3;
        railList.push([-26.3, y, z, 4.2, 0.08, 1.3]);     // landing
        railList.push([-25.68, y + 0.55, z, 0.05, 1.1, 1.3]); // front rail post line (thin slab)
        railList.push([-26.3, y + 1.0, z, 4.2, 0.05, 0.05]);  // handrail
      }
    }
    for (let i = 0; i < 26; i += 1) {
      const side = rand() < 0.5 ? -1 : 1;
      const x = side < 0 ? -26.75 : 27.75;
      acList.push([x, 5 + Math.floor(rand() * 6) * 3.3, -40 + rand() * 80, side]);
    }
    return { rails: railList, acs: acList };
  }, []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const rail = railRef.current;
    if (rail) {
      rails.forEach(([x, y, z, sx, sy, sz], i) => {
        m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sz, sy, sx));
        rail.setMatrixAt(i, m);
      });
      rail.instanceMatrix.needsUpdate = true;
      rail.computeBoundingSphere();
    }
    const ac = acRef.current;
    if (ac) {
      acs.forEach(([x, y, z], i) => {
        m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(0.6, 0.55, 0.85));
        ac.setMatrixAt(i, m);
      });
      ac.instanceMatrix.needsUpdate = true;
      ac.computeBoundingSphere();
    }
  }, [rails, acs]);
  return (
    <group>
      <instancedMesh ref={railRef} args={[undefined, undefined, rails.length]} castShadow frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#1b1c1f" metalness={0.8} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={acRef} args={[undefined, undefined, acs.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#8a8d90" metalness={0.5} roughness={0.5} />
      </instancedMesh>
    </group>
  );
}

// ---------- Chain-link fence (fades on the side the camera is outside of) ----------
function createChainLinkTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(190,195,200,1)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, size / 2); ctx.lineTo(size / 2, 0); ctx.lineTo(size, size / 2); ctx.lineTo(size / 2, size); ctx.closePath();
  ctx.stroke();
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function Fence() {
  const camera = useThree((state) => state.camera);
  const sides = useMemo(() => [
    { key: 'n', pos: [0, FENCE.h / 2, -FENCE.z], rotY: 0, len: FENCE.x * 2, outside: (c) => c.z < -FENCE.z },
    { key: 's', pos: [0, FENCE.h / 2, FENCE.z], rotY: 0, len: FENCE.x * 2, outside: (c) => c.z > FENCE.z },
    { key: 'w', pos: [-FENCE.x, FENCE.h / 2, 0], rotY: Math.PI / 2, len: FENCE.z * 2, outside: (c) => c.x < -FENCE.x },
    { key: 'e', pos: [FENCE.x, FENCE.h / 2, 0], rotY: Math.PI / 2, len: FENCE.z * 2, outside: (c) => c.x > FENCE.x },
  ], []);
  const textures = useMemo(() => sides.map((s) => {
    const t = createChainLinkTexture();
    t.repeat.set(s.len / 0.12, FENCE.h / 0.12);
    return t;
  }), [sides]);
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);
  const groups = useRef([]);
  const fades = useRef(sides.map(() => 1));
  useFrame((_, delta) => {
    sides.forEach((s, i) => {
      const target = s.outside(camera.position) ? 0.08 : 1;
      fades.current[i] = THREE.MathUtils.damp(fades.current[i], target, 7, Math.min(delta, 0.1));
      const g = groups.current[i];
      if (!g) return;
      g.traverse((o) => {
        if (o.material) {
          o.material.opacity = (o.material.userData.base ?? 1) * fades.current[i];
        }
      });
      g.visible = fades.current[i] > 0.03;
    });
  });
  const posts = (len) => {
    const list = [];
    for (let u = -len / 2; u <= len / 2 + 0.01; u += 3) list.push(u);
    return list;
  };
  return (
    <group>
      {sides.map((s, i) => (
        <group key={s.key} ref={(g) => { groups.current[i] = g; }} position={s.pos} rotation={[0, s.rotY, 0]}>
          <mesh>
            <planeGeometry args={[s.len, FENCE.h]} />
            <meshStandardMaterial map={textures[i]} alphaMap={textures[i]} transparent alphaTest={0.3} side={THREE.DoubleSide} metalness={0.7} roughness={0.4} color="#b4b8bd" depthWrite={false} userData={{ base: 1 }} />
          </mesh>
          {posts(s.len).map((u) => (
            <mesh key={u} position={[u, 0, 0]}>
              <cylinderGeometry args={[0.045, 0.045, FENCE.h, 8]} />
              <meshStandardMaterial color="#8d9196" metalness={0.8} roughness={0.35} transparent userData={{ base: 1 }} />
            </mesh>
          ))}
          <mesh position={[0, FENCE.h / 2, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.035, 0.035, s.len, 8]} />
            <meshStandardMaterial color="#8d9196" metalness={0.8} roughness={0.35} transparent userData={{ base: 1 }} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ---------- Rain, splashes, steam (GPU-animated, no per-frame CPU work) ----------
function Rain({ count }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform vec3 uCam;
      varying float vAlpha;
      varying float vV;
      void main() {
        vec3 box = vec3(44.0, 24.0, 44.0);
        float speed = 13.0 + aSeed.w * 5.0;
        vec3 p;
        p.x = mod(aSeed.x * box.x - uCam.x, box.x) - box.x * 0.5;
        p.z = mod(aSeed.z * box.z - uCam.z, box.z) - box.z * 0.5;
        p.y = mod(aSeed.y * box.y - uTime * speed, box.y);
        p.x += p.y * 0.12;                       // slight wind slant
        p.xz += uCam.xz;
        p.y += max(uCam.y - box.y * 0.5, -1.0);
        // cylindrical billboard: the streak faces the camera
        vec3 toCam = normalize(vec3(uCam.x - p.x, 0.0, uCam.z - p.z));
        vec3 right = vec3(toCam.z, 0.0, -toCam.x);
        vec3 world = p + right * position.x + vec3(0.12, 1.0, 0.0) * position.y;
        vAlpha = (0.16 + aSeed.w * 0.22) * smoothstep(0.0, 1.5, p.y);
        vV = uv.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vV;
      void main() {
        float a = vAlpha * smoothstep(0.0, 0.35, vV) * smoothstep(1.0, 0.6, vV);
        gl_FragColor = vec4(vec3(0.78, 0.84, 0.95), a);
      }
    `,
    transparent: true,
    depthWrite: false,
  }), []);
  const geometry = useMemo(() => {
    const base = new THREE.PlaneGeometry(0.014, 0.62);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.attributes.position = base.attributes.position;
    g.attributes.uv = base.attributes.uv;
    const seeds = new Float32Array(count * 4);
    const rand = seededRandom(0.135);
    for (let i = 0; i < count * 4; i += 1) seeds[i] = rand();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.instanceCount = count;
    return g;
  }, [count]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(({ clock, camera }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uCam.value.copy(camera.position);
  });
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={6} />;
}

function Splashes({ count }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform vec3 uCenter;
      varying vec2 vUv;
      varying float vLife;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        float period = 0.55 + aSeed.z * 0.5;
        float t = uTime / period + aSeed.x * 10.0;
        float cycle = floor(t);
        vLife = fract(t);
        vec2 offset = vec2(hash(cycle * 1.7 + aSeed.y * 91.0), hash(cycle * 2.3 + aSeed.x * 57.0)) * 36.0 - 18.0;
        vec2 xz = floor(uCenter.xz) + offset;
        float s = 0.06 + vLife * 0.32;
        vec3 world = vec3(xz.x + position.x * s, 0.012, xz.y - position.y * s);
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vLife;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float ring = smoothstep(0.62, 0.86, d) * smoothstep(1.0, 0.88, d);
        float a = ring * (1.0 - vLife) * 0.42;
        gl_FragColor = vec4(vec3(0.85, 0.9, 1.0), a);
      }
    `,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  }), []);
  const geometry = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.attributes.position = base.attributes.position;
    g.attributes.uv = base.attributes.uv;
    const seeds = new Float32Array(count * 3);
    const rand = seededRandom(0.77);
    for (let i = 0; i < count * 3; i += 1) seeds[i] = rand();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 3));
    g.instanceCount = count;
    return g;
  }, [count]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(({ clock, camera }) => {
    material.uniforms.uTime.value = clock.elapsedTime;
    // ripples around where the camera looks (in front of it)
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    material.uniforms.uCenter.value.set(camera.position.x + dir.x * 12, 0, camera.position.z + dir.z * 12);
  });
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={4} />;
}

const VENTS = [[21.5, 0.05, -9], [21.8, 0.05, 13], [-24.5, 0.05, -24]];

function Steam() {
  const glow = useMemo(createGlowTexture, []);
  const count = 18;
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uMap: { value: glow } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      attribute vec3 aOrigin;
      uniform float uTime;
      varying vec2 vUv;
      varying float vLife;
      void main() {
        float t = fract(uTime / (4.0 + aSeed.x * 2.0) + aSeed.y);
        vLife = t;
        vec3 center = aOrigin + vec3((aSeed.z - 0.5) * 0.8 + t * 0.9, t * 4.2, (aSeed.w - 0.5) * 0.8);
        float size = 0.8 + t * 3.0;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 world = center + (right * position.x + up * position.y) * size;
        vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vLife;
      void main() {
        float a = texture2D(uMap, vUv).a * smoothstep(0.0, 0.15, vLife) * (1.0 - vLife) * 0.22;
        gl_FragColor = vec4(vec3(0.62, 0.6, 0.72), a);
      }
    `,
    transparent: true,
    depthWrite: false,
  }), [glow]);
  const geometry = useMemo(() => {
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.attributes.position = base.attributes.position;
    g.attributes.uv = base.attributes.uv;
    const n = count * VENTS.length;
    const seeds = new Float32Array(n * 4);
    const origins = new Float32Array(n * 3);
    const rand = seededRandom(0.4);
    for (let i = 0; i < n; i += 1) {
      for (let k = 0; k < 4; k += 1) seeds[i * 4 + k] = rand();
      const v = VENTS[i % VENTS.length];
      origins.set(v, i * 3);
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    g.setAttribute('aOrigin', new THREE.InstancedBufferAttribute(origins, 3));
    g.instanceCount = n;
    return g;
  }, []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(({ clock }) => { material.uniforms.uTime.value = clock.elapsedTime; });
  return (
    <group>
      <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />
      {VENTS.map((v) => (
        <mesh key={v.join(',')} position={[v[0], 0.01, v[2]]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.45, 24]} />
          <meshStandardMaterial color="#1e1f22" metalness={0.8} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

// ---------- Street furniture ----------
function StreetLamps() {
  const glow = useMemo(createGlowTexture, []);
  const lamps = [[20.3, -22], [20.3, 0], [20.3, 22]];
  return (
    <group>
      {lamps.map(([x, z]) => (
        <group key={z} position={[x, 0, z]}>
          <mesh position={[0, 3.6, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.1, 7.2, 10]} />
            <meshStandardMaterial color="#2b2e33" metalness={0.8} roughness={0.4} />
          </mesh>
          <mesh position={[-0.6, 7.15, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.05, 0.05, 1.3, 8]} />
            <meshStandardMaterial color="#2b2e33" metalness={0.8} roughness={0.4} />
          </mesh>
          <mesh position={[-1.2, 7.05, 0]}>
            <boxGeometry args={[0.7, 0.14, 0.32]} />
            <meshBasicMaterial color={[3.2, 3.3, 3.6]} toneMapped={false} />
          </mesh>
          <sprite position={[-1.2, 6.9, 0]} scale={[3.4, 3.4, 1]}>
            <spriteMaterial map={glow} color={[0.85, 0.9, 1.05]} blending={THREE.AdditiveBlending} depthWrite={false} transparent fog={false} />
          </sprite>
        </group>
      ))}
      {/* curb + sidewalk edge along the street */}
      <mesh position={[19.2, 0.07, 0]} receiveShadow>
        <boxGeometry args={[0.3, 0.14, 110]} />
        <meshStandardMaterial color="#5a5a5e" roughness={0.55} />
      </mesh>
    </group>
  );
}

function Dumpster({ position, rotation = 0 }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
        <boxGeometry args={[2, 1.3, 1.2]} />
        <meshStandardMaterial color="#1f4a35" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.4, -0.1]} rotation={[0.18, 0, 0]}>
        <boxGeometry args={[2.05, 0.06, 1.3]} />
        <meshStandardMaterial color="#141616" roughness={0.3} metalness={0.3} />
      </mesh>
      {[[-1.2, 0.3, 0.5], [-1.5, 0.25, -0.2], [1.3, 0.28, 0.6]].map((p) => (
        <mesh key={p.join(',')} position={p} scale={[1, 0.8, 1]} castShadow>
          <sphereGeometry args={[0.38, 14, 10]} />
          <meshStandardMaterial color="#0a0a0b" roughness={0.18} metalness={0.1} />
        </mesh>
      ))}
    </group>
  );
}

export default function NeonVenue({ level, quality, northNetPulseRef, southNetPulseRef }) {
  useFarCamera(700);
  const rainCount = { low: 900, medium: 2000, high: 3200, ultra: 4500 }[quality.level] ?? 2000;
  return (
    <group>
      <color attach="background" args={[FOG]} />
      <fogExp2 attach="fog" args={[FOG, 0.0105]} />

      {/* Overcast night sky (Poly Haven) for the sky and soft reflections */}
      <VenueEnvironment files={`${BASE}kloppenheim_07_puresky_1k.hdr`} background backgroundIntensity={0.16} backgroundBlurriness={0.12} environmentIntensity={0.28} />
      <hemisphereLight args={['#3a3460', '#120d10', 0.28]} />
      {/* Cold street-light key: the one light with shadows */}
      <VenueSun quality={quality} direction={[0.55, 1.35, 0.25]} intensity={0.95} color="#cfd9ff" softness={3.5} />
      {/* coloured fill from the signs on each side */}
      <directionalLight position={[-20, 8, 0]} intensity={0.22} color="#b45cff" />
      <directionalLight position={[20, 6, -10]} intensity={0.2} color="#2fd4ff" />

      <WetGround quality={quality} />
      <CourtLines style={{ lines: '#e9ecf2', paint: 'rgba(122,46,150,0.5)', center: 'rgba(122,46,150,0.5)', wear: 0.3, seed: 11 }} roughness={0.22} envMapIntensity={1.4} />

      <Buildings />
      <Storefronts />
      <FacadeDetails />
      <NeonSigns level={quality.level} />
      <StreetLamps />
      <Fence />
      <Dumpster position={[-22.5, 0, 16]} rotation={Math.PI / 2} />

      <Rain count={rainCount} />
      {quality.level !== 'low' && <Splashes count={quality.level === 'medium' ? 160 : 260} />}
      <Steam />

      <VenueHoops quality={quality} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} variant="street" net="chain" />
    </group>
  );
}
