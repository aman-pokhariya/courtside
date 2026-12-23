// Small toolkit shared by the outdoor venues built here (beach + canyon):
//   - SkyDome: a real HDR photo as sky AND lighting, with the sun's hot spot
//     clamped out of the lighting copy, so the one shadow-casting VenueSun
//     provides the direct sunlight and the player's shadow stays clearly
//     visible (otherwise the photo's sun would light the shadow too).
//   - usePbrSet: loads a diffuse / normal / roughness texture set (Poly Haven).
//   - procedural textures (water normals, palm bark, fronds...).
import { useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export function seededRandom(seed = 1) {
  let state = Math.floor(seed * 9973) % 2147483647 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

// Rotation (radians, about +Y) that puts the photo's sun at the world
// direction we chose for the VenueSun. imgAzimuthDeg = (u - 0.5) * 360 of the
// sun pixel in the equirect image. Matches three's background/environment
// rotation convention (the lookup direction is rotated by -rotation).
export function skyRotationFor(imgAzimuthDeg, worldDirection) {
  const [x, , z] = worldDirection;
  return THREE.MathUtils.degToRad(imgAzimuthDeg) - Math.atan2(z, x);
}

function clampHdrTexture(source, maxLuminance) {
  const { data, width, height } = source.image;
  const isHalf = data instanceof Uint16Array;
  const out = data.slice();
  const read = isHalf ? THREE.DataUtils.fromHalfFloat : (v) => v;
  const write = isHalf ? THREE.DataUtils.toHalfFloat : (v) => v;
  for (let i = 0; i < out.length; i += 4) {
    const r = read(out[i]);
    const g = read(out[i + 1]);
    const b = read(out[i + 2]);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum > maxLuminance) {
      const k = maxLuminance / lum;
      out[i] = write(r * k);
      out[i + 1] = write(g * k);
      out[i + 2] = write(b * k);
    }
  }
  const texture = new THREE.DataTexture(out, width, height, source.format, source.type);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = source.colorSpace;
  texture.flipY = source.flipY;
  texture.minFilter = source.minFilter;
  texture.magFilter = source.magFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

// HDR photo as background + image-based lighting.
//   url               /venues/<id>/sky_2k.hdr
//   rotationY         from skyRotationFor()
//   clampLuminance    sun hot spot clamp for the LIGHTING copy (background keeps the real sun)
export function SkyDome({
  url,
  rotationY = 0,
  clampLuminance = 20,
  environmentIntensity = 1,
  backgroundIntensity = 1,
  backgroundBlurriness = 0,
}) {
  const source = useLoader(HDRLoader, url);
  const scene = useThree((state) => state.scene);
  const lighting = useMemo(() => {
    source.mapping = THREE.EquirectangularReflectionMapping;
    return clampLuminance ? clampHdrTexture(source, clampLuminance) : source;
  }, [source, clampLuminance]);

  useLayoutEffect(() => () => {
    if (lighting !== source) lighting.dispose();
  }, [lighting, source]);

  useLayoutEffect(() => {
    const previous = {
      background: scene.background,
      environment: scene.environment,
      backgroundIntensity: scene.backgroundIntensity,
      backgroundBlurriness: scene.backgroundBlurriness,
      environmentIntensity: scene.environmentIntensity,
      backgroundRotation: scene.backgroundRotation.clone(),
      environmentRotation: scene.environmentRotation.clone(),
    };
    scene.background = source;
    scene.environment = lighting;
    scene.backgroundIntensity = backgroundIntensity;
    scene.backgroundBlurriness = backgroundBlurriness;
    scene.environmentIntensity = environmentIntensity;
    scene.backgroundRotation.set(0, rotationY, 0);
    scene.environmentRotation.set(0, rotationY, 0);
    return () => {
      scene.background = previous.background;
      scene.environment = previous.environment;
      scene.backgroundIntensity = previous.backgroundIntensity;
      scene.backgroundBlurriness = previous.backgroundBlurriness;
      scene.environmentIntensity = previous.environmentIntensity;
      scene.backgroundRotation.copy(previous.backgroundRotation);
      scene.environmentRotation.copy(previous.environmentRotation);
    };
  }, [scene, source, lighting, rotationY, environmentIntensity, backgroundIntensity, backgroundBlurriness]);

  return null;
}

// Loads a PBR texture set. paths: { map, normalMap, roughnessMap } (any subset).
// repeat: [u, v] tiling. Returns material-ready props (with the same objects every render).
export function usePbrSet(paths, repeat = [1, 1], { anisotropy = 8, normalScale = 1 } = {}) {
  const keys = Object.keys(paths);
  const textures = useLoader(THREE.TextureLoader, keys.map((key) => paths[key]));
  return useMemo(() => {
    const props = {};
    keys.forEach((key, index) => {
      const texture = textures[index];
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeat[0], repeat[1]);
      texture.anisotropy = anisotropy;
      texture.colorSpace = key === 'map' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.needsUpdate = true;
      props[key] = texture;
    });
    if (props.normalMap) props.normalScale = new THREE.Vector2(normalScale, normalScale);
    return props;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...textures, repeat[0], repeat[1], anisotropy, normalScale]);
}

// A tileable normal map made of many small sine ripples (for water).
export function makeRippleNormalTexture(size = 512, seed = 3, waves = 28) {
  const rand = seededRandom(seed);
  const list = [];
  for (let i = 0; i < waves; i += 1) {
    const angle = rand() * Math.PI * 2;
    const freq = 2 + Math.floor(rand() * rand() * 22);
    const kx = Math.round(Math.cos(angle) * freq);
    const ky = Math.round(Math.sin(angle) * freq);
    if (kx === 0 && ky === 0) continue;
    const k = Math.hypot(kx, ky);
    list.push({ kx, ky, amp: 1 / Math.pow(k, 1.25), phase: rand() * Math.PI * 2 });
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  let maxSlope = 0;
  const slopes = new Float32Array(size * size * 2);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let dx = 0;
      let dy = 0;
      const u = x / size;
      const v = y / size;
      for (const w of list) {
        const c = Math.cos(Math.PI * 2 * (w.kx * u + w.ky * v) + w.phase) * w.amp * Math.PI * 2;
        dx += c * w.kx;
        dy += c * w.ky;
      }
      const i = (y * size + x) * 2;
      slopes[i] = dx;
      slopes[i + 1] = dy;
      maxSlope = Math.max(maxSlope, Math.abs(dx), Math.abs(dy));
    }
  }
  const strength = 1.6 / maxSlope;
  for (let p = 0; p < size * size; p += 1) {
    const nx = -slopes[p * 2] * strength;
    const ny = -slopes[p * 2 + 1] * strength;
    const len = Math.hypot(nx, ny, 1);
    image.data[p * 4] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
    image.data[p * 4 + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
    image.data[p * 4 + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
    image.data[p * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Soft value noise (tileable over `period`), handy for procedural textures.
export function makeNoise2D(seed = 1, period = 256) {
  const rand = seededRandom(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rand();
  const smooth = (t) => t * t * (3 - 2 * t);
  // Power-of-two periods (all of ours) wrap with a bit mask, which gives the
  // same cell as the double modulo below but is much faster. This function is
  // called millions of times while the canyon and beach paint their textures.
  if ((period & (period - 1)) === 0) {
    const mask = period - 1;
    return (x, y) => {
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = smooth(x - x0);
      const fy = smooth(y - y0);
      const xa = x0 & mask;
      const xb = (x0 + 1) & mask;
      const ya = (y0 & mask) * period;
      const yb = ((y0 + 1) & mask) * period;
      const a = grid[ya + xa];
      const b = grid[ya + xb];
      const c = grid[yb + xa];
      const d = grid[yb + xb];
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
  }
  const at = (x, y) => grid[((y % period + period) % period) * period + ((x % period + period) % period)];
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
    const a = at(x0, y0);
    const b = at(x0 + 1, y0);
    const c = at(x0, y0 + 1);
    const d = at(x0 + 1, y0 + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

export function fbm(noise, x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    sum += noise(x * freq, y * freq) * amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

// A displaced, lumpy rock (non-indexed-safe, smooth normals). radius in metres.
export function makeRockGeometry(seed = 1, radius = 1, detail = 3, squash = [1, 0.7, 1], roughness = 0.35) {
  const geometry = new THREE.IcosahedronGeometry(radius, detail);
  const noise = makeNoise2D(seed * 7 + 3, 64);
  const position = geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    v.fromBufferAttribute(position, i);
    const n = v.clone().normalize();
    const lat = Math.asin(n.y);
    const lon = Math.atan2(n.z, n.x);
    const bump = fbm(noise, lon * 3 + 10, lat * 3 + 10, 4) - 0.5;
    const facet = Math.abs(Math.sin(lon * 2.3 + seed) * Math.cos(lat * 3.1 + seed * 0.7));
    const scale = 1 + bump * roughness * 2 + facet * roughness * 0.35;
    v.multiplyScalar(scale);
    v.set(v.x * squash[0], v.y * squash[1], v.z * squash[2]);
    position.setXYZ(i, v.x, v.y, v.z);
  }
  // merge duplicated seam vertices for smooth normals
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  const merged = mergeVerticesSimple(geometry);
  merged.computeVertexNormals();
  return merged;
}

function mergeVerticesSimple(geometry) {
  const position = geometry.attributes.position;
  const map = new Map();
  const unique = [];
  const remap = new Uint32Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    const key = `${position.getX(i).toFixed(4)},${position.getY(i).toFixed(4)},${position.getZ(i).toFixed(4)}`;
    let index = map.get(key);
    if (index === undefined) {
      index = unique.length / 3;
      map.set(key, index);
      unique.push(position.getX(i), position.getY(i), position.getZ(i));
    }
    remap[i] = index;
  }
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.Float32BufferAttribute(unique, 3));
  const indices = [];
  if (geometry.index) {
    for (let i = 0; i < geometry.index.count; i += 1) indices.push(remap[geometry.index.getX(i)]);
  } else {
    for (let i = 0; i < position.count; i += 1) indices.push(remap[i]);
  }
  result.setIndex(indices);
  return result;
}

// Court slab paint: a canvas covering the slab (court + margins) in the same
// pixel space as the regulation lines (1024 px = 22 m across), so painted
// areas line up with the shared CourtLines exactly.
//   slab = [widthM, lengthM]; colors = { court, margin, key, center, threeArea }
export function paintSlabCanvas({ slab = [30, 50.4], colors, sandDrift = 0.5, fade = 0.15, seed = 5, scale = 1, dust = null }) {
  const pxPerM = 1024 / 22;
  const pyPerM = 2048 / 42;
  const W = Math.round(slab[0] * pxPerM * scale);
  const H = Math.round(slab[1] * pyPerM * scale);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(seed);
  ctx.save();
  ctx.scale(scale, scale);
  const w = W / scale;
  const h = H / scale;
  // margin
  ctx.fillStyle = colors.margin;
  ctx.fillRect(0, 0, w, h);
  ctx.translate((w - 1024) / 2, (h - 2048) / 2);
  const pad = 18;
  const cx = 512;
  // playing area
  ctx.fillStyle = colors.court;
  ctx.fillRect(pad, pad, 1024 - pad * 2, 2048 - pad * 2);
  // optional 3-point area tint
  if (colors.threeArea) {
    ctx.fillStyle = colors.threeArea;
    for (const end of [-1, 1]) {
      const baseY = end === -1 ? pad : 2048 - pad;
      const dir = end === -1 ? 1 : -1;
      const hoopY = baseY + dir * 108;
      const cornerX = 96;
      const cornerStraight = 265;
      const arcRadius = Math.hypot(cx - cornerX, cornerStraight - 108);
      const arcAngle = Math.acos((cx - cornerX) / arcRadius);
      ctx.beginPath();
      ctx.moveTo(cornerX, baseY);
      ctx.lineTo(cornerX, baseY + dir * cornerStraight);
      if (dir === 1) ctx.arc(cx, hoopY, arcRadius, Math.PI - arcAngle, arcAngle, true);
      else ctx.arc(cx, hoopY, arcRadius, Math.PI + arcAngle, -arcAngle, false);
      ctx.lineTo(1024 - cornerX, baseY);
      ctx.closePath();
      ctx.fill();
    }
  }
  // keys + centre circle
  ctx.fillStyle = colors.key;
  ctx.fillRect(cx - 120, pad, 240, 390);
  ctx.fillRect(cx - 120, 2048 - pad - 390, 240, 390);
  if (colors.center) {
    ctx.fillStyle = colors.center;
    ctx.beginPath();
    ctx.arc(cx, 1024, 128, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // sun fade: large soft lighter blotches
  for (let i = 0; i < 70; i += 1) {
    const x = rand() * W;
    const y = rand() * H;
    const r = (60 + rand() * 260) * scale;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = fade * (0.25 + rand() * 0.75);
    g.addColorStop(0, `rgba(255,248,235,${a})`);
    g.addColorStop(1, 'rgba(255,248,235,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // scuffs (dark rubber marks) in the busy areas
  for (let i = 0; i < 260; i += 1) {
    const x = W * (0.25 + rand() * 0.5);
    const y = rand() < 0.5 ? H * (0.08 + rand() * 0.25) : H * (0.67 + rand() * 0.25);
    ctx.strokeStyle = `rgba(30,25,22,${0.03 + rand() * 0.06})`;
    ctx.lineWidth = (1 + rand() * 3) * scale;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (rand() - 0.5) * 40 * scale, y + (rand() - 0.5) * 40 * scale, x + (rand() - 0.5) * 70 * scale, y + (rand() - 0.5) * 70 * scale);
    ctx.stroke();
  }
  // drifted sand / dust along the slab edges and in streaks
  if (sandDrift > 0) {
    const color = dust ?? '214,190,150';
    const noise = makeNoise2D(seed + 11, 128);
    const image = ctx.getImageData(0, 0, W, H);
    const data = image.data;
    const [dr, dg, db] = color.split(',').map(Number);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const edge = Math.min(x, W - 1 - x, y, H - 1 - y) / (80 * scale);
        const streak = fbm(noise, x / (300 * scale) + 50, y / (40 * scale), 3);
        // Away from the edges, only a strong streak adds sand: skip the rest.
        if (edge >= 1 && streak <= 0.58) continue;
        const n = fbm(noise, x / (90 * scale), y / (90 * scale), 4);
        let amount = Math.max(0, 1 - edge) * (0.55 + n * 0.9) + Math.max(0, streak - 0.58) * 1.4 * n;
        amount = Math.min(0.92, amount * sandDrift);
        if (amount <= 0.003) continue;
        const i = (y * W + x) * 4;
        data[i] = data[i] + (dr - data[i]) * amount;
        data[i + 1] = data[i + 1] + (dg - data[i + 1]) * amount;
        data[i + 2] = data[i + 2] + (db - data[i + 2]) * amount;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Patch a MeshStandardMaterial so its colour is multiplied by a tiled
// "detail" texture (sampled with the normal map's UVs/tiling). Lets a big
// painted canvas carry real concrete grain from a photo texture.
export function addDetailMap(material, detailTexture, strength = 1, gain = 1.9) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = { value: detailTexture };
    shader.uniforms.uDetailStrength = { value: strength };
    shader.uniforms.uDetailGain = { value: gain };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nuniform float uDetailStrength;\nuniform float uDetailGain;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  #ifdef USE_NORMALMAP
    vec3 detailColor = texture2D( uDetail, vNormalMapUv ).rgb;
    float detailLum = dot( detailColor, vec3( 0.2126, 0.7152, 0.0722 ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), detailColor * uDetailGain, uDetailStrength );
  #endif`);
  };
  material.customProgramCacheKey = () => `detail-${strength}-${gain}`;
  material.needsUpdate = true;
  return material;
}

// Same images, different tiling (useLoader caches textures by URL, so a set
// that needs another repeat must be cloned).
export function cloneTextureSet(set, repeat) {
  const out = {};
  for (const [key, value] of Object.entries(set)) {
    if (value?.isTexture) {
      const texture = value.clone();
      texture.repeat.set(repeat[0], repeat[1]);
      texture.needsUpdate = true;
      out[key] = texture;
    } else {
      out[key] = value;
    }
  }
  return out;
}
