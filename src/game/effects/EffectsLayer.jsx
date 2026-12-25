// Visual effects drawn inside the 3D scene. Mount it inside <Canvas>:
//   <EffectsLayer level={settings.quality} />
//
// It never needs props for gameplay: it LISTENS to game events
// (state/events.js) and READS the ball's live position (state/live.js).
//
//  - ball trail: a glowing ribbon behind every shot (gold after a perfect
//    release, fiery when you're on fire)
//  - on fire: flames and embers wrapped around the ball
//  - made shot: sparkles + confetti at the net, a flash ring, a floating "+3"
//  - perfect release: a green ring where the ball left your hand
//  - dunk: screen shake, a shockwave and dust on landing, and if the
//    backboard breaks, real falling glass shards
//
// Performance: every effect uses a fixed-size pool created once. Nothing is
// allocated per frame, and lower quality levels use fewer particles.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { HOOPS } from '../court/courtConfig.js';
import { gameEvents } from '../state/events.js';
import { addTrauma, live } from '../state/live.js';

const LEVEL_SCALE = { low: 0.35, medium: 0.65, high: 1, ultra: 1.35 };
const rand = (min, max) => min + Math.random() * (max - min);
const UP = new THREE.Vector3(0, 1, 0);

// ---------- textures drawn on a canvas (no image files) ----------

function makeSoftTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeStarTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const c = size / 2;
  const glow = ctx.createRadialGradient(c, c, 0, c, c, c);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.18, 'rgba(255,255,255,0.6)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  // Four thin rays make it twinkle like a camera flash.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(c, 0); ctx.lineTo(c + 2.5, c); ctx.lineTo(c, size); ctx.lineTo(c - 2.5, c); ctx.closePath();
  ctx.moveTo(0, c); ctx.lineTo(c, c - 2.5); ctx.lineTo(size, c); ctx.lineTo(c, c + 2.5); ctx.closePath();
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const labelCache = new Map();
function getLabelTexture(label, color) {
  const key = `${label}|${color}`;
  if (labelCache.has(key)) return labelCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 150px Anton, Impact, "Arial Black", sans-serif';
  ctx.lineJoin = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 28;
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(8,10,16,0.92)';
  ctx.strokeText(label, 256, 136);
  const fill = ctx.createLinearGradient(0, 50, 0, 210);
  fill.addColorStop(0, '#ffffff');
  fill.addColorStop(0.55, color);
  fill.addColorStop(1, color);
  ctx.fillStyle = fill;
  ctx.fillText(label, 256, 136);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  labelCache.set(key, texture);
  return texture;
}

// ---------- a pooled particle system (one draw call) ----------

const PARTICLE_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(0.05, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;
const PARTICLE_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    float alpha = tex.a * vAlpha;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(vColor * tex.rgb, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createParticles(capacity, texture, blending) {
  const geometry = new THREE.BufferGeometry();
  const position = new Float32Array(capacity * 3);
  const color = new Float32Array(capacity * 3);
  const size = new Float32Array(capacity);
  const alpha = new Float32Array(capacity);
  const attr = (array, itemSize) => new THREE.BufferAttribute(array, itemSize).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', attr(position, 3));
  geometry.setAttribute('aColor', attr(color, 3));
  geometry.setAttribute('aSize', attr(size, 1));
  geometry.setAttribute('aAlpha', attr(alpha, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: texture }, uScale: { value: 500 } },
    vertexShader: PARTICLE_VERTEX,
    fragmentShader: PARTICLE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 10;

  // Per-particle state, in flat typed arrays (fast and allocation-free).
  const velocity = new Float32Array(capacity * 3);
  const age = new Float32Array(capacity);
  const life = new Float32Array(capacity);
  const size0 = new Float32Array(capacity);
  const size1 = new Float32Array(capacity);
  const color0 = new Float32Array(capacity * 3);
  const color1 = new Float32Array(capacity * 3);
  const alpha0 = new Float32Array(capacity);
  const gravity = new Float32Array(capacity);
  const drag = new Float32Array(capacity);
  let next = 0;
  let alive = 0;

  return {
    points,
    get alive() { return alive; },
    // c0/c1 are THREE.Color (linear); "glow" multiplies colours above 1 so bloom catches them.
    spawn(x, y, z, vx, vy, vz, { lifetime = 1, s0 = 0.1, s1 = 0, c0, c1 = c0, glow0 = 1, glow1 = glow0, a = 1, g = 0, d = 0 }) {
      const i = next;
      next = (next + 1) % capacity;
      if (life[i] <= 0 || age[i] >= life[i]) alive += 1;
      position[i * 3] = x; position[i * 3 + 1] = y; position[i * 3 + 2] = z;
      velocity[i * 3] = vx; velocity[i * 3 + 1] = vy; velocity[i * 3 + 2] = vz;
      age[i] = 0;
      life[i] = lifetime;
      size0[i] = s0;
      size1[i] = s1;
      color0[i * 3] = c0.r * glow0; color0[i * 3 + 1] = c0.g * glow0; color0[i * 3 + 2] = c0.b * glow0;
      color1[i * 3] = c1.r * glow1; color1[i * 3 + 1] = c1.g * glow1; color1[i * 3 + 2] = c1.b * glow1;
      alpha0[i] = a;
      gravity[i] = g;
      drag[i] = d;
    },
    update(dt) {
      if (alive === 0) return;
      let stillAlive = 0;
      for (let i = 0; i < capacity; i += 1) {
        if (life[i] <= 0) continue;
        age[i] += dt;
        if (age[i] >= life[i]) {
          life[i] = 0;
          alpha[i] = 0;
          size[i] = 0;
          continue;
        }
        stillAlive += 1;
        const t = age[i] / life[i];
        const k = Math.max(0, 1 - drag[i] * dt);
        const j = i * 3;
        velocity[j] *= k;
        velocity[j + 1] = velocity[j + 1] * k + gravity[i] * dt;
        velocity[j + 2] *= k;
        position[j] += velocity[j] * dt;
        position[j + 1] += velocity[j + 1] * dt;
        position[j + 2] += velocity[j + 2] * dt;
        if (position[j + 1] < 0.02) { // don't sink through the floor
          position[j + 1] = 0.02;
          velocity[j + 1] *= -0.25;
        }
        size[i] = size0[i] + (size1[i] - size0[i]) * t;
        color[j] = color0[j] + (color1[j] - color0[j]) * t;
        color[j + 1] = color0[j + 1] + (color1[j + 1] - color0[j + 1]) * t;
        color[j + 2] = color0[j + 2] + (color1[j + 2] - color0[j + 2]) * t;
        alpha[i] = alpha0[i] * Math.min(1, t * 10) * (1 - t) ** 1.3;
      }
      alive = stillAlive;
      const attributes = points.geometry.attributes;
      attributes.position.needsUpdate = true;
      attributes.aColor.needsUpdate = true;
      attributes.aSize.needsUpdate = true;
      attributes.aAlpha.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// ---------- the ball trail ribbon ----------

const TRAIL_POINTS = 44;
const TRAIL_VERTEX = /* glsl */ `
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const TRAIL_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float alpha = vAlpha * uOpacity;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function createTrail() {
  const history = Array.from({ length: TRAIL_POINTS }, () => new THREE.Vector3());
  const geometry = new THREE.BufferGeometry();
  const position = new Float32Array(TRAIL_POINTS * 2 * 3);
  const alpha = new Float32Array(TRAIL_POINTS * 2);
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const index = [];
  for (let i = 0; i < TRAIL_POINTS - 1; i += 1) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#ffd9a8') }, uOpacity: { value: 0 } },
    vertexShader: TRAIL_VERTEX,
    fragmentShader: TRAIL_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  return { mesh, history, count: 0, due: 0, head: 0, wasFlying: false };
}

// ---------- the component ----------

export default function EffectsLayer({ level = 'high' }) {
  const { camera, size, viewport } = useThree();
  const scale = LEVEL_SCALE[level] ?? 1;

  const fx = useMemo(() => {
    const soft = makeSoftTexture();
    const star = makeStarTexture();
    const fire = createParticles(Math.round(420 * scale), soft, THREE.AdditiveBlending);
    const sparks = createParticles(Math.round(560 * scale), star, THREE.AdditiveBlending);
    const dust = createParticles(Math.round(140 * scale), soft, THREE.NormalBlending);
    const trail = createTrail();

    // Rings: net flash, perfect-release ring, dunk shockwave.
    const ringGeometry = new THREE.RingGeometry(0.82, 1, 64);
    const rings = Array.from({ length: 8 }, () => {
      const material = new THREE.MeshBasicMaterial({
        color: '#ffffff', transparent: true, opacity: 0, depthWrite: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
      });
      const mesh = new THREE.Mesh(ringGeometry, material);
      mesh.visible = false;
      mesh.renderOrder = 11;
      return { mesh, active: false, t: 0, delay: 0, duration: 0.5, from: 0.2, to: 1, flat: true, color: new THREE.Color(), glow: 1 };
    });

    // Floating "+3" labels.
    const labels = Array.from({ length: 6 }, () => {
      const material = new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      sprite.renderOrder = 20;
      return { sprite, active: false, t: 0, origin: new THREE.Vector3() };
    });

    // 3D confetti: little paper rectangles that flutter down.
    const confettiCount = Math.round(220 * scale);
    const confettiMesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.06, 0.035),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: true }),
      confettiCount,
    );
    confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    confettiMesh.frustumCulled = false;
    const confettiColors = ['#ffb703', '#ff6b1a', '#ffffff', '#22e57a', '#38bdf8', '#f472b6'].map((c) => new THREE.Color(c));
    for (let i = 0; i < confettiCount; i += 1) confettiMesh.setColorAt(i, confettiColors[i % confettiColors.length]);
    const confetti = {
      mesh: confettiMesh,
      count: confettiCount,
      pos: new Float32Array(confettiCount * 3),
      vel: new Float32Array(confettiCount * 3),
      rot: new Float32Array(confettiCount * 3),
      spin: new Float32Array(confettiCount * 3),
      phase: new Float32Array(confettiCount),
      age: new Float32Array(confettiCount),
      life: new Float32Array(confettiCount),
      next: 0,
      alive: 0,
    };

    // Glass shards for a shattered backboard.
    const shardGeometry = new THREE.BufferGeometry();
    shardGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.5, 0, -0.45, -0.4, 0, 0.5, -0.3, 0], 3));
    shardGeometry.computeVertexNormals();
    const shardCount = Math.round(90 * Math.min(1.2, scale + 0.2));
    const shardMesh = new THREE.InstancedMesh(
      shardGeometry,
      new THREE.MeshStandardMaterial({ color: '#d8f3ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.6, side: THREE.DoubleSide, envMapIntensity: 2 }),
      shardCount,
    );
    shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    shardMesh.frustumCulled = false;
    const shards = {
      mesh: shardMesh,
      count: shardCount,
      pos: new Float32Array(shardCount * 3),
      vel: new Float32Array(shardCount * 3),
      rot: new Float32Array(shardCount * 3),
      spin: new Float32Array(shardCount * 3),
      size: new Float32Array(shardCount * 3),
      age: new Float32Array(shardCount),
      life: new Float32Array(shardCount),
      alive: 0,
    };

    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < confettiCount; i += 1) confettiMesh.setMatrixAt(i, hidden);
    for (let i = 0; i < shardCount; i += 1) shardMesh.setMatrixAt(i, hidden);

    const colors = {
      gold: new THREE.Color('#ffc53d'),
      white: new THREE.Color('#ffffff'),
      orange: new THREE.Color('#ff7a1a'),
      red: new THREE.Color('#ff2a0a'),
      yellow: new THREE.Color('#fff0a8'),
      green: new THREE.Color('#22e57a'),
      ice: new THREE.Color('#bfe9ff'),
      dust: new THREE.Color('#9a8774'),
      trailNormal: new THREE.Color('#ffd9a8'),
      trailPerfect: new THREE.Color('#ffd34d'),
      trailFire: new THREE.Color('#ff6a1a'),
    };

    return {
      soft, star, fire, sparks, dust, trail, rings, labels, confetti, shards, colors, hidden,
      scratch: {
        vector: new THREE.Vector3(), tangent: new THREE.Vector3(), toCamera: new THREE.Vector3(), side: new THREE.Vector3(),
        matrix: new THREE.Matrix4(), quaternion: new THREE.Quaternion(), euler: new THREE.Euler(), scale: new THREE.Vector3(), position: new THREE.Vector3(),
      },
    };
  }, [scale]);

  // Release GPU memory when the game screen closes or the quality changes.
  useEffect(() => () => {
    fx.fire.dispose();
    fx.sparks.dispose();
    fx.dust.dispose();
    fx.trail.mesh.geometry.dispose();
    fx.trail.mesh.material.dispose();
    fx.rings[0].mesh.geometry.dispose();
    fx.rings.forEach((ring) => ring.mesh.material.dispose());
    fx.labels.forEach((label) => label.sprite.material.dispose());
    fx.confetti.mesh.geometry.dispose();
    fx.confetti.mesh.material.dispose();
    fx.shards.mesh.geometry.dispose();
    fx.shards.mesh.material.dispose();
    fx.soft.dispose();
    fx.star.dispose();
  }, [fx]);

  // Events are queued and handled inside the frame loop, so every effect
  // starts in sync with the rendered frame (and can be delayed, e.g. landing dust).
  const queue = useRef([]);
  const clock = useRef(0);
  const trailMode = useRef('normal');
  const fireSpawn = useRef(0);
  const emberSpawn = useRef(0);

  useEffect(() => {
    const push = (type, delay = 0) => (payload) => queue.current.push({ type, payload, at: clock.current + delay });
    const offs = [
      gameEvents.on('shot:release', push('release')),
      gameEvents.on('shot:result', push('result')),
      gameEvents.on('dunk', push('dunk')),
      gameEvents.on('dunk', push('landing', 0.38)),
      gameEvents.on('rim:hit', push('rim')),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  // ----- spawners -----

  const nearestHoop = (position) => {
    const z = position?.z ?? live.ball.position.z;
    return Math.abs(z - HOOPS[0].rim[2]) <= Math.abs(z - HOOPS[1].rim[2]) ? HOOPS[0] : HOOPS[1];
  };

  const startRing = (x, y, z, { flat = true, from = 0.2, to = 1.2, duration = 0.5, color, glow = 2, delay = 0 }) => {
    const ring = fx.rings.find((candidate) => !candidate.active) ?? fx.rings[0];
    ring.active = true;
    ring.t = 0;
    ring.delay = delay;
    ring.flat = flat;
    ring.from = from;
    ring.to = to;
    ring.duration = duration;
    ring.color.copy(color);
    ring.glow = glow;
    ring.mesh.position.set(x, y, z);
    ring.mesh.visible = false;
  };

  const showLabel = (text, color, x, y, z) => {
    const label = fx.labels.find((candidate) => !candidate.active) ?? fx.labels[0];
    label.active = true;
    label.t = 0;
    label.origin.set(x, y, z);
    label.sprite.material.map = getLabelTexture(text, color);
    label.sprite.material.needsUpdate = true;
    label.sprite.visible = true;
  };

  const burstSparks = (x, y, z, count, { speed = 3.5, colorA = fx.colors.gold, colorB = fx.colors.white, glow = 3, lifetime = 0.9, size = 0.1, gravity = -6, up = 1.2 } = {}) => {
    const n = Math.round(count * scale);
    for (let i = 0; i < n; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(rand(-1, 1));
      const s = speed * rand(0.35, 1);
      fx.sparks.spawn(
        x, y, z,
        Math.sin(phi) * Math.cos(theta) * s,
        Math.abs(Math.cos(phi)) * s * 0.6 + up,
        Math.sin(phi) * Math.sin(theta) * s,
        { lifetime: lifetime * rand(0.6, 1.25), s0: size * rand(0.7, 1.4), s1: 0, c0: Math.random() < 0.5 ? colorA : colorB, c1: colorA, glow0: glow, glow1: glow * 0.5, g: gravity, d: 1.6 },
      );
    }
  };

  const burstConfetti = (x, y, z, count) => {
    const c = fx.confetti;
    const n = Math.min(c.count, Math.round(count * scale));
    for (let k = 0; k < n; k += 1) {
      const i = c.next;
      c.next = (c.next + 1) % c.count;
      if (c.life[i] <= 0) c.alive += 1;
      const j = i * 3;
      c.pos[j] = x + rand(-0.3, 0.3);
      c.pos[j + 1] = y + rand(-0.1, 0.2);
      c.pos[j + 2] = z + rand(-0.3, 0.3);
      const angle = Math.random() * Math.PI * 2;
      const speed = rand(1, 3.4);
      c.vel[j] = Math.cos(angle) * speed;
      c.vel[j + 1] = rand(1.5, 4.2);
      c.vel[j + 2] = Math.sin(angle) * speed;
      c.rot[j] = Math.random() * 6; c.rot[j + 1] = Math.random() * 6; c.rot[j + 2] = Math.random() * 6;
      c.spin[j] = rand(-9, 9); c.spin[j + 1] = rand(-9, 9); c.spin[j + 2] = rand(-9, 9);
      c.phase[i] = Math.random() * 10;
      c.age[i] = 0;
      c.life[i] = rand(2.4, 3.6);
    }
  };

  const shatterGlass = (hoop) => {
    const s = fx.shards;
    s.alive = 0;
    for (let i = 0; i < s.count; i += 1) {
      const j = i * 3;
      s.pos[j] = rand(-1.1, 1.1);
      s.pos[j + 1] = rand(2.85, 4.12);
      s.pos[j + 2] = hoop.backboardZ + rand(-0.04, 0.04);
      s.vel[j] = rand(-2.4, 2.4);
      s.vel[j + 1] = rand(-0.8, 2.6);
      s.vel[j + 2] = hoop.dirZ * rand(0.8, 4.2);
      s.rot[j] = Math.random() * 6; s.rot[j + 1] = Math.random() * 6; s.rot[j + 2] = Math.random() * 6;
      s.spin[j] = rand(-12, 12); s.spin[j + 1] = rand(-12, 12); s.spin[j + 2] = rand(-12, 12);
      const shardSize = rand(0.05, 0.19);
      s.size[j] = shardSize * rand(0.6, 1.4); s.size[j + 1] = shardSize; s.size[j + 2] = 1;
      s.age[i] = 0;
      s.life[i] = rand(3, 4.2);
      s.alive += 1;
    }
    // Glitter in the air where the glass was.
    for (let i = 0; i < Math.round(80 * scale); i += 1) {
      fx.sparks.spawn(rand(-1.1, 1.1), rand(2.85, 4.1), hoop.backboardZ, rand(-1.5, 1.5), rand(-0.5, 1.5), hoop.dirZ * rand(0.5, 2.5),
        { lifetime: rand(0.6, 1.4), s0: rand(0.04, 0.09), s1: 0, c0: fx.colors.ice, c1: fx.colors.white, glow0: 2.5, glow1: 1, g: -4, d: 1.2 });
    }
  };

  const handleEvent = ({ type, payload }) => {
    const p = payload ?? {};
    if (type === 'release') {
      trailMode.current = p.grade === 'perfect' ? 'perfect' : 'normal';
      if (p.grade === 'perfect') {
        const origin = p.position ?? live.ball.position;
        startRing(origin.x, origin.y, origin.z, { flat: false, from: 0.12, to: 0.95, duration: 0.42, color: fx.colors.green, glow: 3 });
        burstSparks(origin.x, origin.y, origin.z, 22, { speed: 2.2, colorA: fx.colors.green, colorB: fx.colors.white, glow: 3, lifetime: 0.6, size: 0.07, gravity: -1, up: 0.4 });
      }
      return;
    }
    if (type === 'result') {
      if (!p.made) return;
      const hoop = nearestHoop(p.position);
      const [hx, hy, hz] = hoop.rim;
      const points = p.points ?? 2;
      const big = points >= 3 || p.deep || p.swish;
      const hot = p.onFire || live.ball.onFire;
      burstSparks(hx, hy - 0.25, hz, 30 + (points - 2) * 25 + (p.swish ? 15 : 0) + (p.deep ? 30 : 0) + (hot ? 25 : 0), {
        colorA: hot ? fx.colors.orange : fx.colors.gold,
        colorB: hot ? fx.colors.yellow : fx.colors.white,
        speed: big ? 4.2 : 3.2,
      });
      burstConfetti(hx, hy - 0.2, hz, p.deep ? 110 : big ? 70 : 32);
      startRing(hx, hy - 0.02, hz, { flat: true, from: 0.45, to: big ? 1.6 : 1.2, duration: 0.5, color: hot ? fx.colors.orange : fx.colors.gold, glow: 2.5 });
      const labelColor = p.perfect ? '#22e57a' : hot ? '#ff7a1a' : '#ffc53d';
      if (p.points) showLabel(`+${points}`, labelColor, hx, hy + 0.55, hz);
      return;
    }
    if (type === 'dunk') {
      const hoop = nearestHoop(p.position);
      const [hx, hy, hz] = hoop.rim;
      addTrauma(p.shatter ? 0.95 : 0.55 * Math.max(0.6, p.power ?? 1));
      burstSparks(hx, hy, hz, p.shatter ? 70 : 45, { colorA: fx.colors.orange, colorB: fx.colors.white, speed: 4.5 });
      startRing(hx, hy, hz, { flat: true, from: 0.4, to: 2.2, duration: 0.45, color: fx.colors.white, glow: 2.2 });
      if (p.shatter) shatterGlass(hoop);
      return;
    }
    if (type === 'landing') {
      const { x, z } = p.landing ?? live.player.position;
      startRing(x, 0.03, z, { flat: true, from: 0.3, to: 3.4, duration: 0.6, color: fx.colors.gold, glow: 1.6 });
      for (let i = 0; i < Math.round(28 * scale); i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = rand(1.2, 3);
        fx.dust.spawn(x + Math.cos(angle) * 0.3, 0.08, z + Math.sin(angle) * 0.3, Math.cos(angle) * speed, rand(0.2, 0.8), Math.sin(angle) * speed,
          { lifetime: rand(0.6, 1.1), s0: 0.25, s1: 0.75, c0: fx.colors.dust, a: 0.32, g: -0.4, d: 2.6 });
      }
      return;
    }
    if (type === 'rim' && (p.strength ?? 0) > 0.55) {
      const origin = p.position ?? { x: nearestHoop(live.ball.position).rim[0], y: 3.05, z: nearestHoop(live.ball.position).rim[2] };
      burstSparks(origin.x, origin.y, origin.z, 10, { colorA: fx.colors.orange, colorB: fx.colors.yellow, speed: 2.6, lifetime: 0.45, size: 0.06 });
    }
  };

  // ----- the frame loop -----

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    clock.current += dt;
    const { scratch, colors } = fx;

    // 1. Start any queued events that are due.
    if (queue.current.length) {
      const due = [];
      queue.current = queue.current.filter((entry) => {
        if (entry.at <= clock.current) {
          due.push(entry);
          return false;
        }
        return true;
      });
      due.forEach(handleEvent);
    }

    // Point size depends on the camera lens and the canvas height.
    const pointScale = (size.height * viewport.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad((camera.fov ?? 50) / 2)));
    fx.fire.points.material.uniforms.uScale.value = pointScale;
    fx.sparks.points.material.uniforms.uScale.value = pointScale;
    fx.dust.points.material.uniforms.uScale.value = pointScale;

    // 2. On fire: flames and embers around the ball.
    const ball = live.ball;
    if (ball.onFire) {
      const rate = (ball.inFlight ? 95 : 50) * scale;
      fireSpawn.current += rate * dt;
      while (fireSpawn.current >= 1) {
        fireSpawn.current -= 1;
        const { x, y, z } = ball.position;
        fx.fire.spawn(
          x + rand(-0.08, 0.08), y + rand(-0.06, 0.08), z + rand(-0.08, 0.08),
          rand(-0.25, 0.25) - ball.velocity.x * 0.12, rand(0.6, 1.3) - ball.velocity.y * 0.08, rand(-0.25, 0.25) - ball.velocity.z * 0.12,
          { lifetime: rand(0.3, 0.55), s0: rand(0.24, 0.36), s1: 0.05, c0: colors.yellow, c1: colors.red, glow0: 3.2, glow1: 1.2, a: 0.9, g: 1.6, d: 1.2 },
        );
      }
      emberSpawn.current += 14 * scale * dt;
      while (emberSpawn.current >= 1) {
        emberSpawn.current -= 1;
        const { x, y, z } = ball.position;
        fx.sparks.spawn(x, y, z, rand(-0.8, 0.8), rand(0.8, 2.2), rand(-0.8, 0.8),
          { lifetime: rand(0.7, 1.3), s0: rand(0.03, 0.05), s1: 0, c0: colors.orange, c1: colors.red, glow0: 3, glow1: 1.5, g: -0.6, d: 0.8 });
      }
    }

    // 3. Trail ribbon behind the ball in flight.
    const trail = fx.trail;
    const flying = ball.inFlight;
    if (flying && !trail.wasFlying) {
      trail.count = 0;
      for (const point of trail.history) point.copy(ball.position);
    }
    trail.wasFlying = flying;
    const mode = ball.onFire ? 'fire' : trailMode.current;
    const uniforms = trail.mesh.material.uniforms;
    const targetColor = mode === 'fire' ? colors.trailFire : mode === 'perfect' ? colors.trailPerfect : colors.trailNormal;
    const glow = mode === 'fire' ? 3 : mode === 'perfect' ? 2.2 : 1;
    uniforms.uColor.value.copy(targetColor).multiplyScalar(glow);
    const targetOpacity = flying ? (mode === 'normal' ? 0.45 : 0.85) : 0;
    uniforms.uOpacity.value = THREE.MathUtils.damp(uniforms.uOpacity.value, targetOpacity, flying ? 20 : 5, dt);
    if (uniforms.uOpacity.value > 0.003) {
      // Shift history: newest point first. When the ball lands, the tail catches up.
      // At most 60 times a second, or the trail would be shorter on a fast screen.
      trail.due = Math.min(trail.due + dt, 1 / 30);
      if (trail.due >= 1 / 60) {
        trail.due -= 1 / 60;
        for (let i = TRAIL_POINTS - 1; i > 0; i -= 1) trail.history[i].copy(trail.history[i - 1]);
      }
      trail.history[0].copy(ball.position);
      trail.count = Math.min(TRAIL_POINTS, trail.count + 1);
      const positions = trail.mesh.geometry.attributes.position.array;
      const alphas = trail.mesh.geometry.attributes.aAlpha.array;
      const width = mode === 'normal' ? 0.09 : 0.14;
      for (let i = 0; i < TRAIL_POINTS; i += 1) {
        const current = trail.history[Math.min(i, trail.count - 1)];
        const before = trail.history[Math.max(0, i - 1)];
        const after = trail.history[Math.min(trail.count - 1, i + 1)];
        scratch.tangent.subVectors(before, after);
        if (scratch.tangent.lengthSq() < 1e-8) scratch.tangent.copy(UP);
        scratch.toCamera.subVectors(camera.position, current);
        scratch.side.crossVectors(scratch.tangent, scratch.toCamera).normalize();
        const fade = 1 - i / (TRAIL_POINTS - 1);
        const w = width * fade;
        const j = i * 6;
        positions[j] = current.x + scratch.side.x * w;
        positions[j + 1] = current.y + scratch.side.y * w;
        positions[j + 2] = current.z + scratch.side.z * w;
        positions[j + 3] = current.x - scratch.side.x * w;
        positions[j + 4] = current.y - scratch.side.y * w;
        positions[j + 5] = current.z - scratch.side.z * w;
        const a = i < trail.count ? fade * fade : 0;
        alphas[i * 2] = a;
        alphas[i * 2 + 1] = a;
      }
      trail.mesh.geometry.attributes.position.needsUpdate = true;
      trail.mesh.geometry.attributes.aAlpha.needsUpdate = true;
      trail.mesh.visible = true;
    } else {
      trail.mesh.visible = false;
    }

    // 4. Particles.
    fx.fire.update(dt);
    fx.sparks.update(dt);
    fx.dust.update(dt);

    // 5. Rings.
    for (const ring of fx.rings) {
      if (!ring.active) continue;
      if (ring.delay > 0) {
        ring.delay -= dt;
        continue;
      }
      ring.t += dt / ring.duration;
      if (ring.t >= 1) {
        ring.active = false;
        ring.mesh.visible = false;
        continue;
      }
      const eased = 1 - (1 - ring.t) ** 3;
      const radius = ring.from + (ring.to - ring.from) * eased;
      ring.mesh.visible = true;
      ring.mesh.scale.setScalar(radius);
      if (ring.flat) ring.mesh.rotation.set(-Math.PI / 2, 0, 0);
      else ring.mesh.quaternion.copy(camera.quaternion);
      ring.mesh.material.color.copy(ring.color).multiplyScalar(ring.glow);
      ring.mesh.material.opacity = (1 - ring.t) ** 1.5;
    }

    // 6. Floating "+3" labels: pop in, rise, fade.
    for (const label of fx.labels) {
      if (!label.active) continue;
      label.t += dt / 1.3;
      if (label.t >= 1) {
        label.active = false;
        label.sprite.visible = false;
        continue;
      }
      const pop = label.t < 0.15 ? 0.6 + (label.t / 0.15) * 0.55 : 1.15 - Math.min(0.15, (label.t - 0.15) * 0.4);
      label.sprite.position.set(label.origin.x, label.origin.y + label.t * 1.1, label.origin.z);
      label.sprite.scale.set(1.3 * pop, 0.65 * pop, 1);
      label.sprite.material.opacity = label.t < 0.7 ? 1 : 1 - (label.t - 0.7) / 0.3;
    }

    // 7. Confetti: gravity, heavy air drag and a side-to-side flutter.
    const c = fx.confetti;
    if (c.alive > 0) {
      let alive = 0;
      for (let i = 0; i < c.count; i += 1) {
        if (c.life[i] <= 0) continue;
        c.age[i] += dt;
        if (c.age[i] >= c.life[i]) {
          c.life[i] = 0;
          c.mesh.setMatrixAt(i, fx.hidden);
          continue;
        }
        alive += 1;
        const j = i * 3;
        const k = Math.max(0, 1 - 2.4 * dt);
        c.vel[j] = c.vel[j] * k + Math.sin(c.age[i] * 7 + c.phase[i]) * 1.4 * dt;
        c.vel[j + 1] = c.vel[j + 1] * k - 5.5 * dt;
        c.vel[j + 2] = c.vel[j + 2] * k + Math.cos(c.age[i] * 6 + c.phase[i]) * 1.4 * dt;
        c.pos[j] += c.vel[j] * dt;
        c.pos[j + 1] += c.vel[j + 1] * dt;
        c.pos[j + 2] += c.vel[j + 2] * dt;
        const landed = c.pos[j + 1] <= 0.012;
        if (landed) {
          c.pos[j + 1] = 0.012;
          c.vel[j] = c.vel[j + 1] = c.vel[j + 2] = 0;
        } else {
          c.rot[j] += c.spin[j] * dt;
          c.rot[j + 1] += c.spin[j + 1] * dt;
          c.rot[j + 2] += c.spin[j + 2] * dt;
        }
        const remaining = c.life[i] - c.age[i];
        const shrink = remaining < 0.5 ? remaining / 0.5 : 1;
        scratch.euler.set(landed ? -Math.PI / 2 : c.rot[j], landed ? 0 : c.rot[j + 1], c.rot[j + 2]);
        scratch.quaternion.setFromEuler(scratch.euler);
        scratch.position.set(c.pos[j], c.pos[j + 1], c.pos[j + 2]);
        scratch.scale.setScalar(shrink);
        scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
        c.mesh.setMatrixAt(i, scratch.matrix);
      }
      c.alive = alive;
      c.mesh.instanceMatrix.needsUpdate = true;
    }

    // 8. Glass shards: fall, bounce on the floor, then fade away.
    const s = fx.shards;
    if (s.alive > 0) {
      let alive = 0;
      for (let i = 0; i < s.count; i += 1) {
        if (s.life[i] <= 0) continue;
        s.age[i] += dt;
        if (s.age[i] >= s.life[i]) {
          s.life[i] = 0;
          s.mesh.setMatrixAt(i, fx.hidden);
          continue;
        }
        alive += 1;
        const j = i * 3;
        s.vel[j + 1] -= 9.8 * dt;
        s.pos[j] += s.vel[j] * dt;
        s.pos[j + 1] += s.vel[j + 1] * dt;
        s.pos[j + 2] += s.vel[j + 2] * dt;
        if (s.pos[j + 1] < 0.015) {
          s.pos[j + 1] = 0.015;
          s.vel[j + 1] *= -0.28;
          s.vel[j] *= 0.55;
          s.vel[j + 2] *= 0.55;
          s.spin[j] *= 0.5; s.spin[j + 1] *= 0.5; s.spin[j + 2] *= 0.5;
        }
        s.rot[j] += s.spin[j] * dt;
        s.rot[j + 1] += s.spin[j + 1] * dt;
        s.rot[j + 2] += s.spin[j + 2] * dt;
        const remaining = s.life[i] - s.age[i];
        const fade = remaining < 0.6 ? remaining / 0.6 : 1;
        scratch.euler.set(s.rot[j], s.rot[j + 1], s.rot[j + 2]);
        scratch.quaternion.setFromEuler(scratch.euler);
        scratch.position.set(s.pos[j], s.pos[j + 1], s.pos[j + 2]);
        scratch.scale.set(s.size[j] * fade, s.size[j + 1] * fade, 1);
        scratch.matrix.compose(scratch.position, scratch.quaternion, scratch.scale);
        s.mesh.setMatrixAt(i, scratch.matrix);
      }
      s.alive = alive;
      s.mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <primitive object={fx.trail.mesh} />
      <primitive object={fx.fire.points} />
      <primitive object={fx.sparks.points} />
      <primitive object={fx.dust.points} />
      <primitive object={fx.confetti.mesh} />
      <primitive object={fx.shards.mesh} />
      {fx.rings.map((ring, index) => <primitive key={`ring-${index}`} object={ring.mesh} />)}
      {fx.labels.map((label, index) => <primitive key={`label-${index}`} object={label.sprite} />)}
    </group>
  );
}
