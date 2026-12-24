// City-at-night building blocks shared by the Skyline Rooftop and Neon Rain
// venues (both owned by the same venue agent):
//
//   createFacadeMaterial()   instanced skyscrapers with procedural lit windows
//   createCityGlowTexture()  the street grid seen from high above (emissive)
//   createGlowTexture()      soft round halo for lamps / signs (additive)
//   fadeObjects()            helper to fade scenery that blocks the camera
//
// The facade shader works in WORLD space: every face gets floors (3.6 m) and
// window bays (2.4 m) no matter how big the box is, so one InstancedMesh of
// unit boxes can draw hundreds of different towers in a single draw call.
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Facade material for an InstancedMesh of boxes.
// Per-instance attributes (InstancedBufferAttribute):
//   aSeed  float   random seed for the window pattern
//   aLit   float   share of lit windows (0..1)
//   aTint  vec3    facade colour (dark glass / concrete / brick tones)
//   aBay   vec2    window bay width and floor height in metres
// ---------------------------------------------------------------------------
const facadeVertex = /* glsl */ `
  attribute float aSeed;
  attribute float aLit;
  attribute vec3 aTint;
  attribute vec2 aBay;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vSeed;
  varying float vLit;
  varying vec3 vTint;
  varying vec2 vBay;
  varying float vBaseY;
  varying float vTopY;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = modelMatrix * instanceMatrix;
    #endif
    vec4 worldPos = m * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(m) * normal);
    vSeed = aSeed;
    vLit = aLit;
    vTint = aTint;
    vBay = aBay;
    vBaseY = (m * vec4(0.0, 0.0, 0.0, 1.0)).y;
    vTopY = (m * vec4(0.0, 1.0, 0.0, 1.0)).y;
    vec4 mvPosition = viewMatrix * worldPos;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const facadeFragment = /* glsl */ `
  uniform float uGain;
  uniform vec3 uWarm;
  uniform vec3 uCool;
  uniform vec3 uSky;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vSeed;
  varying float vLit;
  varying vec3 vTint;
  varying vec2 vBay;
  varying float vBaseY;
  varying float vTopY;
  #include <common>
  #include <fog_pars_fragment>

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec3 n = normalize(vWorldNormal);
    vec3 col;
    if (abs(n.y) > 0.5) {
      // Roof: dark membrane with a faint sky sheen.
      col = vTint * 0.16 + uSky * 0.05;
    } else {
      vec2 tangent = vec2(-n.z, n.x);
      float h = dot(vWorldPos.xz, tangent) + vSeed * 31.7;
      float y = vWorldPos.y - vBaseY;
      vec2 cell = vec2(h / vBay.x, y / vBay.y);
      vec2 id = floor(cell);
      vec2 f = fract(cell);
      vec2 fw = max(fwidth(cell), vec2(1e-4));
      float wx = smoothstep(0.07 - fw.x, 0.07 + fw.x, f.x) * smoothstep(0.93 + fw.x, 0.93 - fw.x, f.x);
      float wy = smoothstep(0.24 - fw.y, 0.24 + fw.y, f.y) * smoothstep(0.9 + fw.y, 0.9 - fw.y, f.y);
      float win = wx * wy;

      // Which windows are lit: per window, with whole dark floors and
      // whole lit office floors mixed in, so it reads like a real building.
      float faceKey = floor(n.x * 2.0 + 0.5) * 7.0 + floor(n.z * 2.0 + 0.5) * 13.0;
      float r = hash12(id + vec2(vSeed * 17.31, faceKey));
      float floorR = hash12(vec2(id.y * 1.37, vSeed * 3.1 + faceKey));
      float lit = step(r, vLit);
      lit = floorR < 0.14 ? 0.0 : lit;
      lit = floorR > 0.93 ? step(0.15, r) : lit;
      float r2 = hash12(id * 1.73 + vSeed);
      vec3 litCol = mix(uWarm, uCool, step(0.66, r2));
      litCol = mix(litCol, vec3(0.45, 0.6, 1.0), step(0.97, r2)); // a TV glow here and there
      // Most rooms are dimly lit (lamps deep inside), a few are bright.
      float bright = hash12(id * 2.11 + vSeed * 5.0);
      litCol *= 0.22 + 0.5 * bright * bright + 0.6 * step(0.92, bright);

      // Unlit glass reflects a little sky; the frame is the facade tint.
      float skyRefl = 0.35 + 0.65 * clamp((y / max(vTopY - vBaseY, 1.0)), 0.0, 1.0);
      vec3 glass = vTint * 0.035 + uSky * 0.05 * skyRefl;
      vec3 frame = vTint * 0.055;
      vec3 windowCol = mix(glass, litCol * uGain, lit);
      col = mix(frame, windowCol, win);

      // Crown band near the top of tall towers (architectural uplight).
      float crown = smoothstep(vTopY - 5.0, vTopY - 0.5, vWorldPos.y) * step(0.7, hash12(vec2(vSeed, 4.2)));
      col += crown * uCool * 0.35 * uGain;

      // Far away the windows are smaller than a pixel: use their average.
      float far = smoothstep(0.12, 0.5, max(fw.x, fw.y));
      vec3 avg = mix(frame, mix(glass, (uWarm * 0.7 + uCool * 0.3) * uGain * 0.3, vLit * 0.8), 0.62);
      col = mix(col, avg, far);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function createFacadeMaterial({ gain = 2.2, warm = '#ffcf98', cool = '#d6e4ff', sky = '#3b3f6e' } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uGain: { value: gain },
        uWarm: { value: new THREE.Color(warm) },
        uCool: { value: new THREE.Color(cool) },
        uSky: { value: new THREE.Color(sky) },
      },
    ]),
    vertexShader: facadeVertex,
    fragmentShader: facadeFragment,
    fog: true,
  });
}

// Fill the per-instance attributes the facade shader needs.
export function setFacadeAttributes(mesh, buildings) {
  const count = buildings.length;
  const seed = new Float32Array(count);
  const lit = new Float32Array(count);
  const tint = new Float32Array(count * 3);
  const bay = new Float32Array(count * 2);
  const matrix = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  buildings.forEach((b, i) => {
    q.setFromAxisAngle(up, b.rotY ?? 0);
    matrix.compose(new THREE.Vector3(b.x, b.baseY, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
    mesh.setMatrixAt(i, matrix);
    seed[i] = b.seed;
    lit[i] = b.lit;
    tint[i * 3] = b.tint[0];
    tint[i * 3 + 1] = b.tint[1];
    tint[i * 3 + 2] = b.tint[2];
    bay[i * 2] = b.bayW ?? 2.4;
    bay[i * 2 + 1] = b.floorH ?? 3.6;
  });
  const geometry = mesh.geometry;
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
  geometry.setAttribute('aLit', new THREE.InstancedBufferAttribute(lit, 1));
  geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3));
  geometry.setAttribute('aBay', new THREE.InstancedBufferAttribute(bay, 2));
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

// A unit box whose base sits at y = 0 (so scale.y = height).
export function createUnitTowerGeometry() {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  geometry.translate(0, 0.5, 0);
  geometry.deleteAttribute('uv');
  return geometry;
}

export function seededRandom(seed = 1) {
  let state = Math.floor(seed * 2147483646) % 2147483647 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

// ---------------------------------------------------------------------------
// The city far below, seen from a tower: a dark grid of streets with sodium
// lamps, car light streaks and lit rooftops. One tile = 4 x 4 city blocks.
// ---------------------------------------------------------------------------
let cityGlow = null;
export function createCityGlowTexture() {
  if (cityGlow) return cityGlow;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rand = seededRandom(0.4242);
  ctx.fillStyle = '#05060a';
  ctx.fillRect(0, 0, size, size);

  // Blocks with lit rooftops / courtyard lights.
  const block = size / 4;
  for (let bx = 0; bx < 4; bx += 1) {
    for (let by = 0; by < 4; by += 1) {
      const x0 = bx * block + 14;
      const y0 = by * block + 14;
      const w = block - 28;
      // building footprints
      for (let k = 0; k < 9; k += 1) {
        const fx = x0 + rand() * w * 0.8;
        const fy = y0 + rand() * w * 0.8;
        const fw = 18 + rand() * 60;
        const fh = 18 + rand() * 60;
        const shade = 8 + rand() * 14;
        ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 5})`;
        ctx.fillRect(fx, fy, Math.min(fw, x0 + w - fx), Math.min(fh, y0 + w - fy));
      }
      // window dots
      for (let k = 0; k < 140; k += 1) {
        const warm = rand() < 0.7;
        const a = 0.25 + rand() * 0.75;
        ctx.fillStyle = warm ? `rgba(255,${170 + rand() * 50},${90 + rand() * 40},${a})` : `rgba(${190 + rand() * 40},${210 + rand() * 30},255,${a})`;
        ctx.fillRect(x0 + rand() * w, y0 + rand() * w, 1.5 + rand() * 2, 1.5 + rand() * 2);
      }
    }
  }

  // Streets: avenues (wide, bright) and side streets.
  const street = (x, y, w, h, glow) => {
    ctx.fillStyle = '#0d0c0e';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = glow;
    ctx.fillRect(x + (w > h ? 0 : w * 0.25), y + (w > h ? h * 0.25 : 0), w > h ? w : w * 0.5, w > h ? h * 0.5 : h);
  };
  for (let i = 0; i <= 4; i += 1) {
    const p = i * block - 6;
    street(p, 0, 12, size, 'rgba(255,150,60,0.55)');
    street(0, p, size, 12, 'rgba(255,150,60,0.55)');
    const q = i * block + block / 2 - 3;
    street(q, 0, 6, size, 'rgba(255,165,80,0.28)');
    street(0, q, size, 6, 'rgba(255,165,80,0.28)');
  }
  // Street lamps and car lights along the avenues.
  for (let i = 0; i <= 4; i += 1) {
    const p = i * block;
    for (let t = 0; t < size; t += 9 + rand() * 6) {
      ctx.fillStyle = 'rgba(255,190,110,0.95)';
      ctx.fillRect(p - 6, t, 2, 2);
      ctx.fillRect(p + 4, t + 4, 2, 2);
      ctx.fillRect(t, p - 6, 2, 2);
      ctx.fillRect(t + 4, p + 4, 2, 2);
      if (rand() < 0.35) {
        ctx.fillStyle = rand() < 0.5 ? 'rgba(255,245,230,0.9)' : 'rgba(255,40,30,0.85)';
        ctx.fillRect(p - 2 + rand() * 3, t, 1.5, 4 + rand() * 6);
        ctx.fillRect(t, p - 2 + rand() * 3, 4 + rand() * 6, 1.5);
      }
    }
  }
  // Soften: a tiny blur stops single bright pixels from sparkling at a distance.
  const soft = document.createElement('canvas');
  soft.width = size;
  soft.height = size;
  const sctx = soft.getContext('2d', { willReadFrequently: true });
  sctx.filter = 'blur(1.2px)';
  sctx.drawImage(canvas, 0, 0);
  sctx.filter = 'none';
  sctx.globalAlpha = 0.5;
  sctx.drawImage(canvas, 0, 0);
  const texture = new THREE.CanvasTexture(soft);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  cityGlow = texture;
  return texture;
}

// ---------------------------------------------------------------------------
// Soft round glow (for lamp halos, neon bloom cards, rain splashes).
// ---------------------------------------------------------------------------
let glowTexture = null;
export function createGlowTexture() {
  if (glowTexture) return glowTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.6)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  glowTexture = new THREE.CanvasTexture(canvas);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

// ---------------------------------------------------------------------------
// Fade scenery that gets between the camera and the player (or swallows the
// camera). `items` = [{ object, center: Vector3, radius }]; call every frame.
// Materials of faded objects must be transparent-capable (we set it once).
// ---------------------------------------------------------------------------
const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
function segmentDistance(point, a, b) {
  tmpA.subVectors(b, a);
  const len2 = tmpA.lengthSq();
  const t = len2 > 0 ? THREE.MathUtils.clamp(tmpB.subVectors(point, a).dot(tmpA) / len2, 0, 1) : 0;
  return tmpC.copy(a).addScaledVector(tmpA, t).distanceTo(point);
}

export function fadeObjects(items, camera, playerPos, delta) {
  const head = tmpB.set(playerPos.x, 1.4, playerPos.z).clone();
  for (const item of items) {
    const blocking = segmentDistance(item.center, camera.position, head) < item.radius
      || camera.position.distanceTo(item.center) < item.radius + 0.5;
    const target = blocking ? (item.minOpacity ?? 0.12) : 1;
    item.opacity = THREE.MathUtils.damp(item.opacity ?? 1, target, 8, Math.min(delta, 0.1));
    if (Math.abs((item.applied ?? 1) - item.opacity) < 0.004) continue;
    item.applied = item.opacity;
    item.object.traverse((obj) => {
      if (!obj.material) return;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) {
        if (material.userData.baseOpacity === undefined) {
          material.userData.baseOpacity = material.opacity;
          material.transparent = true;
          material.needsUpdate = true;
        }
        material.opacity = material.userData.baseOpacity * item.opacity;
        material.depthWrite = item.opacity > 0.98;
      }
    });
    item.object.visible = item.opacity > 0.02;
  }
}

// Configure a texture for tiling (works on clones, so one image can be used
// at several scales).
export function tiled(texture, repeatX, repeatY, { srgb = false, anisotropy = 8 } = {}) {
  const t = texture.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = anisotropy;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}
