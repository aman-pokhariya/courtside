// Set dressing for Sunset Beach: a wooden boardwalk with lamp posts and warm
// string lights, beach houses behind it, a lifeguard tower by the water,
// striped umbrellas with towels, a volleyball net, rocks at the waterline and
// distant headlands on the horizon. Everything sits outside the play area.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { cloneTextureSet, makeNoise2D, makeRockGeometry, seededRandom } from './outdoorKit.js';
import { sandHeight } from './beachTerrain.js';

const DECK_Z = 34;
const DECK_W = 5;
const DECK_TOP = 0.42;
const DECK_X = 95;

function useDisposable(factory, deps) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo(factory, deps);
  useEffect(() => () => {
    Object.values(value).forEach((v) => {
      if (v?.dispose) v.dispose();
      if (Array.isArray(v)) v.forEach((x) => x?.dispose?.());
    });
  }, [value]);
  return value;
}

function stripeTexture(colors, stripes = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect((i * 256) / stripes, 0, 256 / stripes + 1, 32);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 300; i += 1) ctx.fillRect(Math.random() * 256, Math.random() * 32, 1, 1);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function facadeTexture(seed, wall, trim) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const emissive = document.createElement('canvas');
  emissive.width = 256;
  emissive.height = 256;
  const ectx = emissive.getContext('2d', { willReadFrequently: true });
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, 256, 256);
  const rand = seededRandom(seed);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i += 1) {
    ctx.fillStyle = `rgba(${rand() < 0.5 ? '0,0,0' : '255,255,255'},${rand() * 0.05})`;
    ctx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 4, 2 + rand() * 4);
  }
  // grime at the bottom
  const grime = ctx.createLinearGradient(0, 180, 0, 256);
  grime.addColorStop(0, 'rgba(60,50,40,0)');
  grime.addColorStop(1, 'rgba(60,50,40,0.35)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 180, 256, 76);
  for (const row of [40, 140]) {
    for (const col of [30, 110, 190]) {
      ctx.fillStyle = trim;
      ctx.fillRect(col - 4, row - 4, 44, 64);
      const lit = rand() < 0.55;
      ctx.fillStyle = lit ? '#ffcf8a' : '#2b3a44';
      ctx.fillRect(col, row, 36, 56);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(col + 17, row, 2, 56);
      if (lit) {
        ectx.fillStyle = `rgba(255,${170 + Math.floor(rand() * 40)},110,1)`;
        ectx.fillRect(col, row, 36, 56);
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(emissive);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function Boardwalk({ planks, quality }) {
  const parts = useDisposable(() => {
    const deck = new THREE.BoxGeometry(DECK_X * 2, 0.12, DECK_W);
    const post = new THREE.CylinderGeometry(0.11, 0.13, 1, 8);
    const railPost = new THREE.BoxGeometry(0.1, 1.0, 0.1);
    const rail = new THREE.BoxGeometry(DECK_X * 2, 0.07, 0.07);
    const lampPole = new THREE.CylinderGeometry(0.06, 0.09, 4.4, 10);
    const lampHead = new THREE.SphereGeometry(0.22, 16, 12);
    const bulb = new THREE.SphereGeometry(0.055, 8, 6);
    const wire = new THREE.CylinderGeometry(0.008, 0.008, 1, 4);
    const deckMaps = cloneTextureSet(planks, [95, 2.5]);
    const wood = new THREE.MeshStandardMaterial({ ...deckMaps, color: '#d8cbb8', roughness: 0.85 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#5b4a3a', roughness: 0.9 });
    const metal = new THREE.MeshStandardMaterial({ color: '#2a2d30', roughness: 0.45, metalness: 0.7 });
    const glow = new THREE.MeshStandardMaterial({ color: '#ffd59a', emissive: '#ffb45a', emissiveIntensity: 5, toneMapped: true });
    const bulbGlow = new THREE.MeshStandardMaterial({ color: '#fff1cf', emissive: '#ffc070', emissiveIntensity: 7 });
    const wireMat = new THREE.MeshBasicMaterial({ color: '#151515' });
    return { deck, post, railPost, rail, lampPole, lampHead, bulb, wire, wood, darkWood, metal, glow, bulbGlow, wireMat };
  }, [planks]);

  const instanced = useMemo(() => {
    const m = new THREE.Matrix4();
    const posts = [];
    for (let x = -DECK_X + 1; x <= DECK_X - 1; x += 4) {
      for (const dz of [-DECK_W / 2 + 0.3, DECK_W / 2 - 0.3]) posts.push([x, DECK_Z + dz]);
    }
    const postMesh = new THREE.InstancedMesh(parts.post, parts.darkWood, posts.length);
    posts.forEach(([x, z], i) => {
      const ground = sandHeight(x, z);
      const h = DECK_TOP - 0.06 - ground + 0.2;
      m.compose(new THREE.Vector3(x, ground - 0.2 + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1));
      postMesh.setMatrixAt(i, m);
    });
    const railPosts = [];
    for (let x = -DECK_X + 0.5; x <= DECK_X; x += 2.5) railPosts.push(x);
    const railMesh = new THREE.InstancedMesh(parts.railPost, parts.wood, railPosts.length);
    railPosts.forEach((x, i) => {
      m.makeTranslation(x, DECK_TOP + 0.5, DECK_Z + DECK_W / 2 - 0.08);
      railMesh.setMatrixAt(i, m);
    });
    // lamp posts on the court side of the deck + string lights between them
    const lamps = [];
    for (let x = -90; x <= 90; x += 18) lamps.push(x);
    const poleMesh = new THREE.InstancedMesh(parts.lampPole, parts.metal, lamps.length);
    const headMesh = new THREE.InstancedMesh(parts.lampHead, parts.glow, lamps.length);
    lamps.forEach((x, i) => {
      m.makeTranslation(x, DECK_TOP + 2.2, DECK_Z - DECK_W / 2 + 0.25);
      poleMesh.setMatrixAt(i, m);
      m.makeTranslation(x, DECK_TOP + 4.45, DECK_Z - DECK_W / 2 + 0.25);
      headMesh.setMatrixAt(i, m);
    });
    const bulbs = [];
    const wires = [];
    const level = quality?.level;
    const per = level === 'low' ? 6 : 12;
    for (let i = 0; i < lamps.length - 1; i += 1) {
      const a = new THREE.Vector3(lamps[i], DECK_TOP + 4.0, DECK_Z - DECK_W / 2 + 0.25);
      const b = new THREE.Vector3(lamps[i + 1], DECK_TOP + 4.0, DECK_Z - DECK_W / 2 + 0.25);
      let prev = a;
      for (let k = 1; k <= per; k += 1) {
        const t = k / (per + 1);
        const p = a.clone().lerp(b, t);
        p.y -= Math.sin(Math.PI * t) * 1.1;
        bulbs.push(p);
        wires.push([prev, p]);
        prev = p;
      }
      wires.push([prev, b]);
    }
    const bulbMesh = new THREE.InstancedMesh(parts.bulb, parts.bulbGlow, bulbs.length);
    bulbs.forEach((p, i) => { m.makeTranslation(p.x, p.y, p.z); bulbMesh.setMatrixAt(i, m); });
    const wireMesh = new THREE.InstancedMesh(parts.wire, parts.wireMat, wires.length);
    const up = new THREE.Vector3(0, 1, 0);
    wires.forEach(([p0, p1], i) => {
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const dir = p1.clone().sub(p0);
      const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
      m.compose(mid, q, new THREE.Vector3(1, dir.length(), 1));
      wireMesh.setMatrixAt(i, m);
    });
    [postMesh, railMesh, poleMesh, headMesh, bulbMesh, wireMesh].forEach((mesh) => { mesh.frustumCulled = false; });
    postMesh.receiveShadow = true;
    railMesh.castShadow = true;
    poleMesh.castShadow = true;
    return { postMesh, railMesh, poleMesh, headMesh, bulbMesh, wireMesh };
  }, [parts, quality?.level]);

  return (
    <group>
      <mesh geometry={parts.deck} material={parts.wood} position={[0, DECK_TOP - 0.06, DECK_Z]} receiveShadow castShadow />
      <primitive object={instanced.postMesh} />
      <primitive object={instanced.railMesh} />
      {[0.55, 0.95].map((y) => (
        <mesh key={y} geometry={parts.rail} material={parts.wood} position={[0, DECK_TOP + y, DECK_Z + DECK_W / 2 - 0.08]} castShadow />
      ))}
      <primitive object={instanced.poleMesh} />
      <primitive object={instanced.headMesh} />
      <primitive object={instanced.bulbMesh} />
      <primitive object={instanced.wireMesh} />
    </group>
  );
}

const HOUSES = [
  { x: -78, w: 14, h: 7.5, d: 10, wall: '#e9dcc8', trim: '#3f6f8c', roof: '#8a4b38' },
  { x: -60, w: 12, h: 9.5, d: 11, wall: '#f2e6d0', trim: '#b5523b', roof: '#5f6a70' },
  { x: -43, w: 13, h: 6.5, d: 9, wall: '#d9e4e6', trim: '#2f5c6e', roof: '#7a4636' },
  { x: -25, w: 15, h: 8, d: 10, wall: '#f4d9b8', trim: '#4f7a5a', roof: '#6b5547' },
  { x: 25, w: 14, h: 7, d: 10, wall: '#efe3d3', trim: '#2f6f91', roof: '#8a4b38' },
  { x: 43, w: 12, h: 10, d: 11, wall: '#e3d0c2', trim: '#7b3f52', roof: '#5f6a70' },
  { x: 61, w: 15, h: 7.5, d: 10, wall: '#dfe8e0', trim: '#c0673f', roof: '#6b4a3a' },
  { x: 80, w: 13, h: 8.5, d: 9, wall: '#f5e7c9', trim: '#3c6175', roof: '#7a4636' },
];

function BeachHouses() {
  const houses = useDisposable(() => {
    const list = HOUSES.map((house, i) => {
      const { map, emissiveMap } = facadeTexture(40 + i, house.wall, house.trim);
      map.wrapS = THREE.RepeatWrapping;
      emissiveMap.wrapS = THREE.RepeatWrapping;
      map.repeat.set(Math.max(1, Math.round(house.w / 6)), Math.max(1, Math.round(house.h / 4.5)));
      emissiveMap.repeat.copy(map.repeat);
      map.wrapT = THREE.RepeatWrapping;
      emissiveMap.wrapT = THREE.RepeatWrapping;
      const material = new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: '#ffffff', emissiveIntensity: 1.4, roughness: 0.9 });
      const roof = new THREE.MeshStandardMaterial({ color: house.roof, roughness: 0.8 });
      return { ...house, material, roof, map, emissiveMap };
    });
    return { list, box: new THREE.BoxGeometry(1, 1, 1), cone: new THREE.ConeGeometry(0.75, 1, 4, 1) };
  }, []);
  useEffect(() => () => houses.list.forEach((h) => { h.material.dispose(); h.roof.dispose(); h.map.dispose(); h.emissiveMap.dispose(); }), [houses]);
  return (
    <group>
      {houses.list.map((house) => {
        const z = 46 + house.d / 2;
        const ground = Math.min(sandHeight(house.x - house.w / 2, z), sandHeight(house.x + house.w / 2, z), sandHeight(house.x, z - house.d / 2));
        return (
          <group key={house.x} position={[house.x, ground - 0.3, z]}>
            <mesh geometry={houses.box} material={house.material} scale={[house.w, house.h + 0.3, house.d]} position={[0, (house.h + 0.3) / 2, 0]} castShadow receiveShadow />
            <mesh geometry={houses.cone} material={house.roof} scale={[house.w * 0.96, 2.6, house.d * 0.96]} position={[0, house.h + 0.3 + 1.3, 0]} rotation={[0, Math.PI / 4, 0]} castShadow />
          </group>
        );
      })}
    </group>
  );
}

function LifeguardTower({ planks }) {
  const parts = useDisposable(() => ({
    leg: new THREE.CylinderGeometry(0.09, 0.11, 2.6, 8),
    box: new THREE.BoxGeometry(1, 1, 1),
    paint: new THREE.MeshStandardMaterial({ color: '#9cc9d6', roughness: 0.7 }),
    white: new THREE.MeshStandardMaterial({ color: '#f1ede6', roughness: 0.6 }),
    red: new THREE.MeshStandardMaterial({ color: '#c8402e', roughness: 0.6 }),
    wood: new THREE.MeshStandardMaterial({ ...planks, color: '#cfc1ad', roughness: 0.9 }),
    flag: new THREE.MeshStandardMaterial({ color: '#d63a2a', roughness: 0.8, side: THREE.DoubleSide }),
  }), [planks]);
  const x = 30;
  const z = -50;
  const g = sandHeight(x, z);
  return (
    <group position={[x, g, z]} rotation={[0, -0.35, 0]}>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
        <mesh key={`${sx}${sz}`} geometry={parts.leg} material={parts.white} position={[sx * 1.05, 1.3, sz * 1.0]} castShadow />
      ))}
      <mesh geometry={parts.box} material={parts.wood} scale={[3.2, 0.14, 3.0]} position={[0, 2.62, 0]} castShadow receiveShadow />
      <mesh geometry={parts.box} material={parts.paint} scale={[2.4, 1.7, 2.2]} position={[0, 3.55, -0.2]} castShadow receiveShadow />
      <mesh geometry={parts.box} material={parts.white} scale={[2.3, 0.55, 0.05]} position={[0, 3.85, 0.92]} />
      <mesh geometry={parts.box} material={parts.red} scale={[2.9, 0.12, 2.8]} position={[0, 4.48, -0.2]} rotation={[0.12, 0, 0]} castShadow />
      <mesh geometry={parts.box} material={parts.wood} scale={[1.0, 0.08, 4.2]} position={[0, 1.3, 3.0]} rotation={[-0.62, 0, 0]} castShadow receiveShadow />
      {/* railing */}
      {[-1.5, 1.5].map((sx) => (
        <mesh key={sx} geometry={parts.box} material={parts.white} scale={[0.06, 0.06, 2.9]} position={[sx, 3.25, 0]} />
      ))}
      <mesh geometry={parts.box} material={parts.white} scale={[3.0, 0.06, 0.06]} position={[0, 3.25, 1.42]} />
      {/* flag pole */}
      <mesh geometry={parts.leg} material={parts.white} scale={[0.4, 1.6, 0.4]} position={[1.35, 5.2, -1.2]} />
      <mesh material={parts.flag} position={[1.75, 6.9, -1.2]}>
        <planeGeometry args={[0.8, 0.5]} />
      </mesh>
    </group>
  );
}

const UMBRELLAS = [
  [-28, -24, ['#e85d3f', '#f4efe6']], [-36, -38, ['#2f7fb5', '#f4efe6']], [-46, -20, ['#f2b134', '#f4efe6']],
  [29, -28, ['#2e8b6e', '#f4efe6']], [40, -16, ['#d9415f', '#f8e7c8']], [47, -36, ['#3d5fa8', '#f2c14e']],
  [-58, -42, ['#e07b39', '#f4efe6']],
];

function Umbrellas({ quality }) {
  const list = quality?.level === 'low' ? UMBRELLAS.slice(0, 4) : UMBRELLAS;
  const parts = useDisposable(() => ({
    canopy: new THREE.ConeGeometry(1.35, 0.55, 16, 1, true),
    pole: new THREE.CylinderGeometry(0.025, 0.025, 2.5, 6),
    towel: new THREE.BoxGeometry(0.9, 0.015, 1.8),
    pole_m: new THREE.MeshStandardMaterial({ color: '#d9d4cc', metalness: 0.6, roughness: 0.35 }),
    canopies: list.map(([, , colors]) => {
      const map = stripeTexture(colors, 8);
      return new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide });
    }),
    towels: list.map(([, , colors]) => new THREE.MeshStandardMaterial({ map: stripeTexture([colors[0], '#f6f1e7', colors[0]], 5), roughness: 0.95 })),
  }), [list.length]);
  return (
    <group>
      {list.map(([x, z], i) => {
        const g = sandHeight(x, z);
        const tilt = (i % 3 - 1) * 0.12;
        return (
          <group key={`${x},${z}`} position={[x, g, z]}>
            <group rotation={[tilt, i, tilt * 0.6]}>
              <mesh geometry={parts.pole} material={parts.pole_m} position={[0, 1.2, 0]} castShadow />
              <mesh geometry={parts.canopy} material={parts.canopies[i]} position={[0, 2.35, 0]} castShadow receiveShadow />
            </group>
            <mesh geometry={parts.towel} material={parts.towels[i]} position={[0.9, 0.02, 0.4]} rotation={[0, 0.3 + i, 0]} receiveShadow />
          </group>
        );
      })}
    </group>
  );
}

function VolleyballNet() {
  const net = useDisposable(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.strokeStyle = '#f2f2ee';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 512; x += 8) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 64); ctx.stroke(); }
    for (let y = 0; y <= 64; y += 8) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
    ctx.fillStyle = '#f7f5ef';
    ctx.fillRect(0, 0, 512, 7);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return {
      map,
      material: new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 }),
      pole: new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8),
      poleMat: new THREE.MeshStandardMaterial({ color: '#d4cfc6', metalness: 0.5, roughness: 0.4 }),
    };
  }, []);
  const x = -38;
  const z = -4;
  const g = sandHeight(x, z);
  return (
    <group position={[x, g, z]} rotation={[0, Math.PI / 2, 0]}>
      {[-4.6, 4.6].map((dx) => (
        <mesh key={dx} geometry={net.pole} material={net.poleMat} position={[dx, 1.3, 0]} castShadow />
      ))}
      <mesh material={net.material} position={[0, 2.05, 0]}>
        <planeGeometry args={[9.2, 1]} />
      </mesh>
    </group>
  );
}

function ShoreRocks() {
  const rocks = useDisposable(() => {
    const material = new THREE.MeshStandardMaterial({ color: '#4a443e', roughness: 0.62, metalness: 0 });
    const geometries = [1, 2, 3, 4].map((s) => makeRockGeometry(s, 1, 3, [1, 0.62, 0.85], 0.32));
    return { material, geometries };
  }, []);
  useEffect(() => () => rocks.geometries.forEach((g) => g.dispose()), [rocks]);
  const placed = useMemo(() => {
    const rand = seededRandom(91);
    const list = [];
    for (const [cx, cz, n] of [[-50, -66, 7], [58, -72, 5], [-120, -75, 4]]) {
      for (let i = 0; i < n; i += 1) {
        const x = cx + (rand() - 0.5) * 9;
        const z = cz + (rand() - 0.5) * 7;
        const s = 0.5 + rand() * 1.6;
        list.push({ x, z, s, r: rand() * 6, g: i % 4, y: sandHeight(x, z) - s * 0.25 });
      }
    }
    return list;
  }, []);
  return (
    <group>
      {placed.map((rock, i) => (
        <mesh key={i} geometry={rocks.geometries[rock.g]} material={rocks.material} position={[rock.x, rock.y, rock.z]} rotation={[0, rock.r, 0]} scale={rock.s} castShadow receiveShadow />
      ))}
    </group>
  );
}

// Faraway headlands that frame the bay (hazy silhouettes at sunset).
function Headlands() {
  const parts = useDisposable(() => {
    const noise = makeNoise2D(5, 64);
    const geometry = makeRockGeometry(12, 1, 4, [1, 1, 1], 0.18);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      pos.setY(i, Math.max(-0.2, y + (noise(pos.getX(i) * 3 + 5, pos.getZ(i) * 3 + 5) - 0.5) * 0.15));
    }
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ color: '#2f3a2c', roughness: 1 });
    return { geometry, material };
  }, []);
  return (
    <group>
      <mesh geometry={parts.geometry} material={parts.material} position={[-1100, -12, -1700]} scale={[700, 150, 330]} rotation={[0, 0.3, 0]} />
      <mesh geometry={parts.geometry} material={parts.material} position={[1500, -12, -1500]} scale={[600, 210, 380]} rotation={[0, -0.5, 0]} />
      <mesh geometry={parts.geometry} material={parts.material} position={[2300, -12, -600]} scale={[500, 120, 500]} rotation={[0, 1.2, 0]} />
    </group>
  );
}

export default function BeachProps({ planks, quality }) {
  return (
    <group>
      <Boardwalk planks={planks} quality={quality} />
      <BeachHouses />
      <LifeguardTower planks={planks} />
      <Umbrellas quality={quality} />
      <VolleyballNet />
      <ShoreRocks />
      <Headlands />
    </group>
  );
}
