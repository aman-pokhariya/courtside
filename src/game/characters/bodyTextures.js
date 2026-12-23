// Canvas textures for the procedural kit: shorts (team colour, side panel,
// waistband, hem trim, small number), socks (ribbed cuff, stripes), and a
// tiny tileable fabric normal map (mesh knit / ribbing).
import * as THREE from 'three';

const cache = new Map();

function canvas(width, height) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}

function texture(element, srgb, repeat = null) {
  const result = new THREE.CanvasTexture(element);
  result.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  result.anisotropy = 8;
  if (repeat) {
    result.wrapS = THREE.RepeatWrapping;
    result.wrapT = THREE.RepeatWrapping;
    result.repeat.set(repeat[0], repeat[1]);
  } else {
    result.wrapS = THREE.ClampToEdgeWrapping;
    result.wrapT = THREE.ClampToEdgeWrapping;
  }
  result.needsUpdate = true;
  result.flipY = false; // painted top-down: canvas row 0 is v = 0 (waistband, sock cuff)
  return result;
}

function shade(hex, amount) {
  const color = new THREE.Color(hex);
  if (amount < 0) color.lerp(new THREE.Color('#000000'), -amount);
  else color.lerp(new THREE.Color('#ffffff'), amount);
  return `#${color.getHexString()}`;
}

function isLight(hex) {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.6;
}

// Normal map of a knit: kind 'mesh' (perforated basketball mesh) or 'rib'
// (vertical ribbing for socks / sleeves). Tileable, 128 px.
export function getFabricNormal(kind = 'mesh') {
  const key = `normal:${kind}`;
  if (cache.has(key)) return cache.get(key);
  if (typeof document === 'undefined') return null;
  const size = 128;
  const element = canvas(size, size);
  const ctx = element.getContext('2d');
  const image = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let h;
      if (kind === 'rib') {
        h = 0.5 + 0.5 * Math.cos((x / size) * Math.PI * 2 * 8);
      } else {
        // staggered holes
        const row = Math.floor(y / 8);
        const cx = ((x + (row % 2) * 4) % 8) - 4;
        const cy = (y % 8) - 4;
        h = Math.min(1, Math.hypot(cx, cy) / 3.2);
      }
      height[y * size + x] = h;
    }
  }
  const strength = kind === 'rib' ? 2.2 : 1.6;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const hL = height[y * size + ((x + size - 1) % size)];
      const hR = height[y * size + ((x + 1) % size)];
      const hU = height[((y + size - 1) % size) * size + x];
      const hD = height[((y + 1) % size) * size + x];
      const n = new THREE.Vector3((hL - hR) * strength, (hU - hD) * strength, 1).normalize();
      const i = (y * size + x) * 4;
      image.data[i] = Math.round((n.x * 0.5 + 0.5) * 255);
      image.data[i + 1] = Math.round((n.y * 0.5 + 0.5) * 255);
      image.data[i + 2] = Math.round((n.z * 0.5 + 0.5) * 255);
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const result = texture(element, false, [1, 1]);
  cache.set(key, result);
  return result;
}

// One material recipe for every piece of clothing. They all use the same
// features, so the GPU needs only one shader for them.
// inside: how bright the plain, unprinted inside of a garment is (0..1).
export function createFabricMaterial({ name, colour, map = null, roughnessMap = null, normal = null, normalScale = 0.3, roughness = 0.82, sheen = 0.32, inside = null }) {
  const material = new THREE.MeshPhysicalMaterial({
    name,
    color: map ? '#ffffff' : colour,
    map: map ?? getBlank(true),
    roughnessMap: roughnessMap ?? getBlank(false),
    normalMap: normal ?? getFabricNormal('mesh'),
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughness,
    metalness: 0,
    sheen,
    sheenRoughness: 0.45,
    sheenColor: new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), 0.25),
    side: THREE.DoubleSide,
  });
  // The print is only on the outside. Every fabric gets this code, so that
  // they all share one shader program.
  const lining = new THREE.Color(colour).multiplyScalar(inside ?? 1);
  const uniform = { value: new THREE.Vector4(lining.r, lining.g, lining.b, inside === null ? 0 : 1) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uInside = uniform;
    shader.fragmentShader = `uniform vec4 uInside;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
	if ( ! gl_FrontFacing ) diffuseColor.rgb = mix( diffuseColor.rgb, uInside.rgb, uInside.a );`);
  };
  material.customProgramCacheKey = () => 'legend-fabric';
  return material;
}

function getBlank(srgb) {
  const key = `blank:${srgb}`;
  if (cache.has(key)) return cache.get(key);
  if (typeof document === 'undefined') return null;
  const element = canvas(4, 4);
  const ctx = element.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 4, 4);
  const result = texture(element, srgb);
  cache.set(key, result);
  return result;
}

// Shorts: 1024 x 512. Left leg u 0..0.5, right leg 0.5..1; within a half:
// 0 back centre, 0.125 outer side, 0.25 front centre, 0.25..0.5 inner side.
// v: 0 waistband top, 1 hem.
export function createShortsTexture(character) {
  const kit = character.kit;
  const key = `shorts:${character.id}`;
  if (cache.has(key)) return cache.get(key);
  if (typeof document === 'undefined') return null;
  const W = 1024;
  const H = 512;
  const element = canvas(W, H);
  const ctx = element.getContext('2d');
  const base = kit.shorts;
  const trim = kit.shortsTrim ?? kit.trim ?? '#ffffff';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical shading inside the folds / seams.
  const seam = isLight(base) ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.12)';
  for (let half = 0; half < 2; half += 1) {
    const x0 = half * W * 0.5;
    const px = (u) => x0 + u * W;

    if (kit.pinstripes) {
      ctx.fillStyle = isLight(base) ? 'rgba(0,0,0,0.55)' : 'rgba(255,255,255,0.45)';
      for (let u = 0.0; u < 0.5; u += 0.018) ctx.fillRect(px(u), 0, 1.6, H);
    }

    // Side panel down the outer seam with thin outlines.
    // (starting under the waistband, tapering in at the hip).
    const panel = 0.03;
    const strip = (half, top) => {
      ctx.beginPath();
      ctx.moveTo(px(0.125 - half * 0.72), top);
      ctx.lineTo(px(0.125 + half * 0.72), top);
      ctx.quadraticCurveTo(px(0.125 + half), H * 0.3, px(0.125 + half), H);
      ctx.lineTo(px(0.125 - half), H);
      ctx.quadraticCurveTo(px(0.125 - half), H * 0.3, px(0.125 - half * 0.72), top);
      ctx.fill();
    };
    ctx.fillStyle = trim;
    strip(panel, H * 0.09);
    ctx.fillStyle = base;
    strip(panel * 0.42, H * 0.09);
    ctx.fillStyle = trim;
    strip(panel * 0.16, H * 0.09);

    // Hem: trim band near the bottom.
    ctx.fillStyle = trim;
    ctx.fillRect(x0, H * 0.9, W * 0.5, H * 0.045);
    ctx.fillStyle = shade(base, -0.12);
    ctx.fillRect(x0, H * 0.965, W * 0.5, H * 0.035);

    // Inside-leg seam
    ctx.fillStyle = seam;
    ctx.fillRect(px(0.375) - 1.5, 0, 3, H);
    ctx.fillRect(px(0.25) - 1, 0, 2, H * 0.3);
  }

  // Waistband: elastic band in a darker shade with a trim line.
  ctx.fillStyle = shade(base, isLight(base) ? -0.06 : -0.2);
  ctx.fillRect(0, 0, W, H * 0.075);
  ctx.fillStyle = trim;
  ctx.fillRect(0, H * 0.075, W, H * 0.012);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < W; x += 6) ctx.fillRect(x, 0, 1, H * 0.07);

  // Drawstring: two short cords at the front centre, just under the band.
  ctx.strokeStyle = isLight(base) ? '#5b6068' : '#e9e9e6';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const [u, sway] of [[0.2465, -5], [0.7465, -9]]) {
    ctx.beginPath();
    ctx.moveTo(u * W, H * 0.05);
    ctx.quadraticCurveTo(u * W + sway, H * 0.11, u * W + sway * 0.6, H * 0.165);
    ctx.stroke();
  }

  // Small number on the left leg, front, low.
  ctx.save();
  ctx.translate(0.211 * W, H * 0.74);
  // u runs right-to-left on the front of the left leg, so draw it mirrored.
  ctx.scale(-0.85, 1);
  ctx.font = '700 64px Anton, Impact, "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = kit.numberOutline ?? trim;
  ctx.strokeText(String(character.number), 0, 0);
  ctx.fillStyle = isLight(base) ? (kit.number ?? trim) : (isLight(trim) ? trim : '#ffffff');
  ctx.fillText(String(character.number), 0, 0);
  ctx.restore();

  const result = texture(element, true);
  cache.set(key, result);
  return result;
}

// Socks: 256 x 256, u around, v 0 cuff -> 1 inside the shoe.
export function createSockTexture(character) {
  const kit = character.kit;
  const key = `socks:${character.id}`;
  if (cache.has(key)) return cache.get(key);
  if (typeof document === 'undefined') return null;
  const S = 256;
  const element = canvas(S, S);
  const ctx = element.getContext('2d');
  const base = kit.socks ?? '#ffffff';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  // Ribbed cuff
  ctx.fillStyle = isLight(base) ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 0, S, S * 0.09);
  // Stripes (old-school tube socks)
  if (kit.sockStripes) {
    ctx.fillStyle = kit.sockStripes;
    ctx.fillRect(0, S * 0.12, S, S * 0.045);
    ctx.fillRect(0, S * 0.2, S, S * 0.045);
    ctx.fillRect(0, S * 0.28, S, S * 0.045);
  } else {
    // A small logo patch on the outer side.
    ctx.fillStyle = isLight(base) ? shade(kit.shoes ?? '#222222', 0) : 'rgba(255,255,255,0.75)';
    ctx.fillRect(S * 0.0, S * 0.16, S * 0.05, S * 0.05);
    ctx.fillRect(S * 0.95, S * 0.16, S * 0.05, S * 0.05);
  }
  // Slight grime toward the shoe
  const grime = ctx.createLinearGradient(0, S * 0.6, 0, S);
  grime.addColorStop(0, 'rgba(0,0,0,0)');
  grime.addColorStop(1, isLight(base) ? 'rgba(70,60,50,0.18)' : 'rgba(0,0,0,0.2)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, S * 0.6, S, S * 0.4);
  const result = texture(element, true);
  cache.set(key, result);
  return result;
}

// Plain fabric colour for sleeves / bands with a darker elastic edge at both ends.
export function createBandTexture(color, key) {
  const cacheKey = `band:${key}:${color}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  if (typeof document === 'undefined') return null;
  const element = canvas(64, 128);
  const ctx = element.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = isLight(color) ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.07)';
  ctx.fillRect(0, 0, 64, 7);
  ctx.fillRect(0, 121, 64, 7);
  const result = texture(element, true);
  cache.set(cacheKey, result);
  return result;
}

export function disposeBodyTextures() {
  cache.forEach((value) => value?.dispose?.());
  cache.clear();
}
