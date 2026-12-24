// Coconut palms, built procedurally and drawn with instancing (a few draw
// calls for the whole grove). Curved ringed trunks, drooping feathery fronds
// that sway in the sea breeze, a few dead brown fronds hanging below.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seededRandom } from './outdoorKit.js';

function barkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rand = seededRandom(21);
  ctx.fillStyle = '#7a6a58';
  ctx.fillRect(0, 0, 128, 512);
  for (let y = 0; y < 512; y += 1) {
    const ring = (y % 16) / 16;
    const shade = ring < 0.18 ? 0.55 : ring < 0.3 ? 0.8 : 1;
    const tone = 92 + rand() * 18;
    ctx.fillStyle = `rgba(${Math.round(tone * shade * 1.05)},${Math.round(tone * shade * 0.92)},${Math.round(tone * shade * 0.76)},0.55)`;
    ctx.fillRect(0, y, 128, 1);
  }
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = `rgba(${rand() < 0.5 ? '40,32,24' : '170,160,140'},${0.08 + rand() * 0.12})`;
    ctx.fillRect(rand() * 128, rand() * 512, 1 + rand() * 6, 1 + rand() * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// Frond texture: a central rib with many narrow leaflets (alpha cut-out).
function frondTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rand = seededRandom(33);
  ctx.clearRect(0, 0, 256, 1024);
  const leaflets = 70;
  for (let i = 0; i < leaflets; i += 1) {
    const t = 0.04 + (i / leaflets) * 0.94;
    const y = t * 1024;
    const len = 118 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.6) * (0.85 + rand() * 0.2);
    for (const side of [-1, 1]) {
      const g = 95 + rand() * 40;
      ctx.strokeStyle = `rgb(${Math.round(g * 0.62)},${Math.round(g)},${Math.round(g * 0.36)})`;
      ctx.lineWidth = 5 + rand() * 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(128, y);
      const tipX = 128 + side * len;
      const tipY = y + len * (0.55 + rand() * 0.25);
      ctx.quadraticCurveTo(128 + side * len * 0.5, y + len * 0.12, tipX, tipY);
      ctx.stroke();
      // a few torn / browned tips
      if (rand() < 0.25) {
        ctx.strokeStyle = 'rgba(150,120,60,0.9)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tipX - side * 18, tipY - 8);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
      }
    }
  }
  ctx.strokeStyle = '#8e8a4a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 1024);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// One palm (trunk geometry + frond geometry) for a given height and bend.
function buildPalm(seed, height) {
  const rand = seededRandom(seed);
  const lean = new THREE.Vector3(rand() - 0.5, 0, rand() - 0.5).normalize().multiplyScalar(height * (0.12 + rand() * 0.16));
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(lean.x * 0.15, height * 0.35, lean.z * 0.15),
    new THREE.Vector3(lean.x * 0.9, height * 0.7, lean.z * 0.9),
    new THREE.Vector3(lean.x, height, lean.z),
  );
  // trunk: tapered tube with leaf-scar bumps
  const rings = 36;
  const sides = 10;
  const positions = [];
  const uvs = [];
  const indices = [];
  const frames = curve.computeFrenetFrames(rings, false);
  for (let i = 0; i <= rings; i += 1) {
    const t = i / rings;
    const p = curve.getPointAt(t);
    const radius = (0.27 - 0.1 * t + (t < 0.06 ? (0.06 - t) * 2.2 : 0)) * (1 + 0.04 * Math.sin(t * 90));
    for (let j = 0; j <= sides; j += 1) {
      const a = (j / sides) * Math.PI * 2;
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(a)).add(frames.binormals[i].clone().multiplyScalar(Math.sin(a)));
      positions.push(p.x + n.x * radius, p.y + n.y * radius, p.z + n.z * radius);
      uvs.push(j / sides, t * height / 0.9);
    }
  }
  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j < sides; j += 1) {
      const a = i * (sides + 1) + j;
      const b = a + sides + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const trunk = new THREE.BufferGeometry();
  trunk.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  trunk.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  trunk.setIndex(indices);
  trunk.computeVertexNormals();

  // fronds
  const top = curve.getPointAt(1);
  const frondParts = [];
  const count = 15 + Math.floor(rand() * 5);
  for (let f = 0; f < count; f += 1) {
    const dead = f >= count - 3;
    const azimuth = (f / count) * Math.PI * 2 + rand() * 0.4;
    const length = dead ? 2.2 + rand() * 0.8 : 3.6 + rand() * 1.4;
    const lift = dead ? -1.3 : 0.55 - rand() * 0.9; // initial elevation
    const droop = dead ? 0.2 : 1.1 + rand() * 0.7;
    const width = dead ? 0.5 : 0.95 + rand() * 0.25;
    const dir = new THREE.Vector3(Math.cos(azimuth), 0, Math.sin(azimuth));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const segs = 12;
    const fp = [];
    const fu = [];
    const fc = [];
    const fi = [];
    const green = dead ? new THREE.Color('#8a6a3c') : new THREE.Color().setHSL(0.24 + rand() * 0.04, 0.45, 0.32 + rand() * 0.08);
    for (let s = 0; s <= segs; s += 1) {
      const t = s / segs;
      const along = t * length;
      const yOff = Math.sin(lift) * along - droop * t * t * length * 0.55;
      const spine = top.clone().add(dir.clone().multiplyScalar(Math.cos(lift) * along)).add(new THREE.Vector3(0, yOff, 0));
      const w = width * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02 + 0.02)), 0.7) * 0.5;
      const fold = w * 0.35; // leaflets angle down from the rib
      for (const k of [-1, 0, 1]) {
        const pt = spine.clone().add(side.clone().multiplyScalar(k * w)).add(new THREE.Vector3(0, -Math.abs(k) * fold, 0));
        fp.push(pt.x, pt.y, pt.z);
        fu.push(0.5 + k * 0.5, 1 - t);
        fc.push(green.r, green.g, green.b);
      }
    }
    for (let s = 0; s < segs; s += 1) {
      for (let k = 0; k < 2; k += 1) {
        const a = s * 3 + k;
        const b = a + 3;
        fi.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    g.setIndex(fi);
    frondParts.push(g);
  }
  const fronds = mergeGeometries(frondParts);
  fronds.computeVertexNormals();
  // store the crown centre for the sway shader
  fronds.userData.crown = top;
  return { trunk, fronds, crown: top };
}

function swayFronds(material, crown, uniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uCrown = { value: crown };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uCrown;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    float phase = 0.0;
    #ifdef USE_INSTANCING
      phase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
    #endif
    vec3 rel = transformed - uCrown;
    float reach = clamp( length( rel.xz ) / 4.5, 0.0, 1.0 );
    float sway = sin( uTime * 1.4 + phase + length( rel.xz ) * 0.8 ) * 0.11 + sin( uTime * 2.7 + phase * 1.7 ) * 0.04;
    transformed.y += sway * reach * reach * 1.4;
    transformed.xz += normalize( rel.xz + vec2( 0.0001 ) ) * sway * reach * 0.25;
  }`);
  };
  material.customProgramCacheKey = () => 'palm-sway';
}

// positions: [[x, z, scale, rotation], ...]
export default function PalmTrees({ positions, quality }) {
  const variants = useMemo(() => [buildPalm(3, 8.5), buildPalm(8, 10.5), buildPalm(15, 7)], []);
  const barkMap = useMemo(barkTexture, []);
  const frondMap = useMemo(frondTexture, []);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const materials = useMemo(() => {
    const trunk = new THREE.MeshStandardMaterial({ map: barkMap, bumpMap: barkMap, bumpScale: 2.5, roughness: 0.92, color: '#d9cfc0' });
    const fronds = variants.map((variant) => {
      const m = new THREE.MeshStandardMaterial({
        map: frondMap, alphaTest: 0.45, side: THREE.DoubleSide, vertexColors: true, roughness: 0.78, color: '#ffffff', envMapIntensity: 0.7,
      });
      swayFronds(m, variant.crown, uniforms);
      return m;
    });
    return { trunk, fronds };
  }, [barkMap, frondMap, variants, uniforms]);

  const groups = useMemo(() => {
    const perVariant = variants.map(() => []);
    positions.forEach((p, i) => perVariant[i % variants.length].push(p));
    return perVariant;
  }, [positions, variants]);

  const meshes = useMemo(() => variants.map((variant, v) => {
    const list = groups[v];
    const trunk = new THREE.InstancedMesh(variant.trunk, materials.trunk, Math.max(1, list.length));
    const fronds = new THREE.InstancedMesh(variant.fronds, materials.fronds[v], Math.max(1, list.length));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    list.forEach(([x, z, s = 1, r = 0, y = 0], i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r);
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
      trunk.setMatrixAt(i, m);
      fronds.setMatrixAt(i, m);
    });
    trunk.count = list.length;
    fronds.count = list.length;
    const shadows = quality?.level !== 'low';
    trunk.castShadow = shadows;
    fronds.castShadow = shadows;
    trunk.receiveShadow = true;
    fronds.receiveShadow = true;
    trunk.frustumCulled = false;
    fronds.frustumCulled = false;
    return { trunk, fronds };
  }), [variants, groups, materials, quality?.level]);

  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
  });

  useEffect(() => () => {
    variants.forEach((v) => { v.trunk.dispose(); v.fronds.dispose(); });
    materials.trunk.dispose();
    materials.fronds.forEach((m) => m.dispose());
    barkMap.dispose();
    frondMap.dispose();
  }, [variants, materials, barkMap, frondMap]);

  return (
    <group>
      {meshes.map(({ trunk, fronds }, i) => (
        <group key={i}>
          <primitive object={trunk} />
          <primitive object={fronds} />
        </group>
      ))}
    </group>
  );
}

