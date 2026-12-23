// The fans in one stand, drawn the way TV-quality sports games do it at a
// distance: every fan is a painted cut-out (a "sprite") that always turns to
// face the camera. All fans in a stand are ONE instanced mesh = one draw call.
//
// The sprites are painted once, procedurally, into an atlas of 64 different
// people (skin tones, hair, caps, hoodies, jerseys, phones...). Each seat picks
// one at random, maybe mirrored, with its own brightness, so the crowd reads as
// a real mass of people instead of identical dolls.
//
// They move in the vertex shader (no per-frame JavaScript): a gentle sway,
// and when the crowd erupts (arenaPulse.cheer) most of them stand up and
// bounce. Phone camera flashes twinkle in the stands on ultra.
//
//   <Crowd seats={[{ position: [x, y, z] }]} density={0.9} seed={1} brightness={0.55} />
//   seats       seat-surface centres in the parent group's space
//   brightness  how lit the stand is (TV look: bright floor, dimmer stands)
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { arenaPulse } from './arenaPulse.js';

// One set of uniforms shared by every crowd material, updated once per frame.
const crowdUniforms = {
  uTime: { value: 0 },
  uCheer: { value: 0 },
  uHype: { value: 0.35 },
};

const COLS = 16;
const ROWS = 4;
const CELL_W = 64;
const CELL_H = 128;
// Sprite size in metres (a seated adult seen from the front, chest up + lap).
const SPRITE_W = 0.64;
const SPRITE_H = 1.28;
const SPRITE_BOTTOM = -0.22; // below the seat surface: the row in front hides it

function seededRandom(seed) {
  let value = Math.floor(seed * 9301 + 49297) % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

const SKIN = ['#f3d2b8', '#e9bf9b', '#d8a47f', '#c48a62', '#a96f48', '#8d5a3b', '#6e4530', '#523224', '#3f271c'];
const HAIR = ['#14100d', '#1f1712', '#2b1d14', '#3d2a1c', '#5a4030', '#7d5a3c', '#a88a5e', '#c9b9a0', '#8f8f8f', '#d8cfc0'];
// Muted, real-world clothing colours (weighted by repeats): lots of dark,
// white and grey, then team colours.
const SHIRTS = [
  '#16181c', '#16181c', '#1d2026', '#22252c', '#2b2f36', '#f1f1ee', '#e4e3df', '#d9dadc',
  '#5b6068', '#7a7f87', '#9aa0a6', '#1c2a4a', '#22345c', '#3b4f7a', '#7d1e22', '#9b2a2a',
  '#b8862b', '#c99a35', '#2d5a3c', '#3c2f52', '#5a3b7a', '#b35a22', '#4b5a2e', '#6b3a2a',
  '#0f3b6b', '#2a6fb0', '#a7b3c4', '#c9c2b0', '#8a1c2c', '#ffbf2f', '#e06a1f', '#3a3f48',
];

function shade(hex, amount) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + amount, 0, 1));
  return `#${c.getHexString()}`;
}

function drawPerson(ctx, ox, oy, rand) {
  const cx = ox + CELL_W / 2 + (rand() - 0.5) * 3;
  const skin = SKIN[Math.floor(rand() * SKIN.length)];
  const hair = HAIR[Math.floor(rand() * HAIR.length)];
  const shirt = SHIRTS[Math.floor(rand() * SHIRTS.length)];
  const female = rand() < 0.42;
  const bulk = 0.88 + rand() * 0.26; // build
  const headY = oy + 30 + rand() * 4;
  const headRX = 10.5 + rand() * 1.5;
  const headRY = 13 + rand() * 1.5;
  const shoulderY = headY + 23;
  const shoulderW = (female ? 19 : 22) * bulk;
  const hoodie = rand() < 0.16;
  const raised = rand() < 0.12; // a hand up (phone, waving)
  const hairStyle = female
    ? ['long', 'long', 'bun', 'pony', 'short', 'curly'][Math.floor(rand() * 6)]
    : ['short', 'short', 'buzz', 'bald', 'cap', 'cap', 'curly', 'afro'][Math.floor(rand() * 8)];

  ctx.save();
  // ---- long hair behind the shoulders ----
  if (hairStyle === 'long' || hairStyle === 'curly') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(cx, headY + 10, headRX + 4, headRY + 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- torso ----
  const torsoGrad = ctx.createLinearGradient(0, shoulderY - 6, 0, oy + CELL_H);
  torsoGrad.addColorStop(0, shade(shirt, 0.06));
  torsoGrad.addColorStop(0.45, shirt);
  torsoGrad.addColorStop(1, shade(shirt, -0.14));
  ctx.fillStyle = torsoGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 6, shoulderY - 6);
  ctx.quadraticCurveTo(cx - shoulderW, shoulderY - 5, cx - shoulderW - 1, shoulderY + 10);
  ctx.lineTo(cx - shoulderW - 2 + (female ? 3 : 0), oy + CELL_H - 18);
  ctx.quadraticCurveTo(cx, oy + CELL_H - 10, cx + shoulderW + 2 - (female ? 3 : 0), oy + CELL_H - 18);
  ctx.lineTo(cx + shoulderW + 1, shoulderY + 10);
  ctx.quadraticCurveTo(cx + shoulderW, shoulderY - 5, cx + 6, shoulderY - 6);
  ctx.closePath();
  ctx.fill();

  // jersey / logo hints on some shirts
  const detail = rand();
  if (detail < 0.22) {
    ctx.fillStyle = shade(shirt, shirt === '#f1f1ee' || shirt === '#e4e3df' ? -0.45 : 0.32);
    ctx.font = 'bold 15px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.floor(rand() * 40)), cx, shoulderY + 30);
  } else if (detail < 0.38) {
    ctx.fillStyle = shade(shirt, 0.25);
    ctx.fillRect(cx - 8, shoulderY + 12, 16, 6);
  }
  // V/crew neckline
  ctx.fillStyle = shade(shirt, -0.12);
  ctx.beginPath();
  ctx.ellipse(cx, shoulderY - 4, 7, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // ---- arms (sleeves + forearms resting on the lap) ----
  for (const side of [-1, 1]) {
    const up = raised && side === 1;
    ctx.fillStyle = shade(shirt, -0.08);
    ctx.beginPath();
    if (up) {
      ctx.moveTo(cx + side * (shoulderW - 2), shoulderY + 2);
      ctx.lineTo(cx + side * (shoulderW + 7), shoulderY - 22);
      ctx.lineTo(cx + side * (shoulderW + 1), shoulderY - 24);
      ctx.lineTo(cx + side * (shoulderW - 7), shoulderY + 4);
    } else {
      ctx.moveTo(cx + side * (shoulderW - 1), shoulderY + 2);
      ctx.lineTo(cx + side * (shoulderW + 3), shoulderY + 34);
      ctx.lineTo(cx + side * (shoulderW - 5), shoulderY + 36);
      ctx.lineTo(cx + side * (shoulderW - 8), shoulderY + 6);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = shade(skin, -0.05);
    if (up) {
      ctx.beginPath();
      ctx.ellipse(cx + side * (shoulderW + 4), shoulderY - 30, 3.4, 6.5, side * 0.2, 0, Math.PI * 2);
      ctx.fill();
      if (rand() < 0.6) {
        // a phone, screen glowing
        ctx.fillStyle = '#0b0d10';
        ctx.fillRect(cx + side * (shoulderW + 4) - 3.5, shoulderY - 44, 7, 11);
        ctx.fillStyle = '#9fc6ff';
        ctx.fillRect(cx + side * (shoulderW + 4) - 2.5, shoulderY - 43, 5, 9);
      }
    } else if (!hoodie) {
      ctx.beginPath();
      ctx.moveTo(cx + side * (shoulderW + 2), shoulderY + 32);
      ctx.lineTo(cx + side * 4, shoulderY + 48);
      ctx.lineTo(cx + side * 5, shoulderY + 54);
      ctx.lineTo(cx + side * (shoulderW - 5), shoulderY + 38);
      ctx.closePath();
      ctx.fill();
    }
  }

  // ---- neck ----
  ctx.fillStyle = shade(skin, -0.1);
  ctx.fillRect(cx - 5.5, headY + 8, 11, 14);

  // hoodie hood behind the head
  if (hoodie) {
    ctx.fillStyle = shade(shirt, -0.06);
    ctx.beginPath();
    ctx.ellipse(cx, shoulderY - 6, 15, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- head ----
  const headGrad = ctx.createRadialGradient(cx - 3, headY - 4, 2, cx, headY, headRX + 4);
  headGrad.addColorStop(0, shade(skin, 0.06));
  headGrad.addColorStop(0.7, skin);
  headGrad.addColorStop(1, shade(skin, -0.12));
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(cx, headY, headRX, headRY, 0, 0, Math.PI * 2);
  ctx.fill();
  // ears
  ctx.fillStyle = shade(skin, -0.06);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * headRX, headY + 1, 2.2, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // face: brow/eye shadow, nose, mouth (tiny and soft: these are 10-30 px on screen)
  ctx.fillStyle = 'rgba(30,18,12,0.35)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * 4.2, headY - 1, 2.6, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(40,20,14,0.22)';
  ctx.fillRect(cx - 1, headY + 1, 2, 5);
  ctx.fillStyle = 'rgba(70,25,25,0.35)';
  ctx.fillRect(cx - 3.5, headY + 8, 7, 1.6);
  // beard on some men
  if (!female && rand() < 0.3) {
    ctx.fillStyle = shade(hair, 0.02);
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.ellipse(cx, headY + 8, headRX - 2, 6, 0, 0, Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // ---- hair / hats ----
  ctx.fillStyle = hair;
  switch (hairStyle) {
    case 'short':
    case 'long':
    case 'pony':
      ctx.beginPath();
      ctx.ellipse(cx, headY - 5, headRX + 0.8, headRY - 4, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - headRX - 0.8, headY - 6, 3, 7);
      ctx.fillRect(cx + headRX - 2.2, headY - 6, 3, 7);
      if (hairStyle === 'pony') {
        ctx.beginPath();
        ctx.ellipse(cx + 9, headY + 4, 3, 9, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'bun':
      ctx.beginPath();
      ctx.ellipse(cx, headY - 5, headRX + 0.8, headRY - 4, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, headY - headRY - 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'buzz':
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(cx, headY - 4, headRX + 0.3, headRY - 3, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    case 'curly':
    case 'afro': {
      const r = hairStyle === 'afro' ? 15 : 12.5;
      for (let i = 0; i < 16; i += 1) {
        const a = Math.PI + (i / 15) * Math.PI;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * (r - 4), headY - 4 + Math.sin(a) * (r - 3), 4.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(cx, headY - 5, headRX + 2, headRY - 3, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cap': {
      const capColor = SHIRTS[Math.floor(rand() * SHIRTS.length)];
      ctx.fillStyle = capColor;
      ctx.beginPath();
      ctx.ellipse(cx, headY - 5, headRX + 1.5, headRY - 3, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = shade(capColor, -0.15);
      ctx.beginPath();
      ctx.ellipse(cx, headY - 5, headRX + 4, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      break; // bald
  }
  ctx.restore();
}

let atlasTexture = null;
function getCrowdAtlas() {
  if (atlasTexture) return atlasTexture;
  const canvas = document.createElement('canvas');
  canvas.width = COLS * CELL_W;
  canvas.height = ROWS * CELL_H;
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(2024);
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(col * CELL_W + 1, row * CELL_H + 1, CELL_W - 2, CELL_H - 2);
      ctx.clip();
      drawPerson(ctx, col * CELL_W, row * CELL_H, rand);
      ctx.restore();
    }
  }
  atlasTexture = new THREE.CanvasTexture(canvas);
  atlasTexture.colorSpace = THREE.SRGBColorSpace;
  atlasTexture.anisotropy = 4;
  atlasTexture.generateMipmaps = true;
  atlasTexture.minFilter = THREE.LinearMipmapLinearFilter;
  return atlasTexture;
}

function makeCrowdMaterial(brightness) {
  const material = new THREE.MeshBasicMaterial({
    map: getCrowdAtlas(),
    alphaTest: 0.45,
    color: new THREE.Color().setScalar(brightness),
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, crowdUniforms);
    shader.uniforms.uGrid = { value: new THREE.Vector2(COLS, ROWS) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aSprite;   // x = atlas index, y = mirror (+1 / -1)
        attribute float aPhase;
        uniform float uTime;
        uniform float uCheer;
        uniform float uHype;
        uniform vec2 uGrid;
        varying float vNear;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_MAP
          float cellIndex = aSprite.x;
          float col = mod(cellIndex, uGrid.x);
          float row = floor(cellIndex / uGrid.x);
          vec2 local = vec2(aSprite.y < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
          vMapUv = vec2((col + local.x) / uGrid.x, 1.0 - (row + 1.0 - local.y) / uGrid.y);
        #endif`)
      .replace('#include <project_vertex>', `
        // Billboard: the cut-out turns around the vertical axis to face the camera.
        vec4 center = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float s = length((modelMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        camRight.y = 0.0;
        camRight = normalize(camRight + vec3(1e-5, 0.0, 0.0));
        float ph = aPhase;
        float eager = step(0.3, fract(ph * 13.7));
        float standUp = smoothstep(0.15, 0.6, uCheer) * eager;
        float bounce = max(0.0, sin(uTime * (7.0 + fract(ph * 3.1) * 4.0) + ph * 40.0)) * (uCheer * 0.16 + uHype * 0.02);
        float sway = sin(uTime * 1.1 + ph * 17.0) * 0.02 * (0.5 + uHype);
        vec3 world = center.xyz + camRight * (transformed.x * s + sway) + vec3(0.0, transformed.y * s + standUp * 0.32 + bounce, 0.0);
        vec4 mvPosition = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        // Fade out cut-outs near the lens (camera swung over the stands): gone
        // within 3 m, solid from 7 m, so fans never hide the player (the
        // follow camera sits about 7 m behind him).
        vNear = clamp((-mvPosition.z - 3.0) / 4.0, 0.0, 1.0);
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vNear;`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
        if (vNear < 0.999) {
          // Interleaved-gradient noise: an even screen-door pattern, not grain.
          float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (d > vNear) discard;
        }`);
  };
  material.customProgramCacheKey = () => 'courtside-crowd-sprites-v3';
  return material;
}

let quadGeometry = null;
function getQuad() {
  if (quadGeometry) return quadGeometry;
  quadGeometry = new THREE.PlaneGeometry(SPRITE_W, SPRITE_H);
  quadGeometry.translate(0, SPRITE_H / 2 + SPRITE_BOTTOM, 0);
  return quadGeometry;
}

const phoneMaterial = new THREE.ShaderMaterial({
  uniforms: crowdUniforms,
  vertexShader: /* glsl */ `
    attribute float aPhase;
    uniform float uTime;
    uniform float uCheer;
    varying float vOn;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      // Each phone flashes briefly at its own random moment; more during cheers.
      float cycle = fract(uTime * (0.35 + fract(aPhase * 5.3) * 0.3) + aPhase * 13.7);
      vOn = step(0.955 - uCheer * 0.08, cycle);
      gl_PointSize = 9.0 * (12.0 / max(1.0, -mv.z));
    }
  `,
  fragmentShader: /* glsl */ `
    varying float vOn;
    void main() {
      if (vOn < 0.5) discard;
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.0, d);
      gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * 4.0, a);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});

// seats: [{ position: [x, y, z] }] in the stand's local space (seat surface).
export default function Crowd({ seats, density = 1, seed = 1, phoneFlashes = false, brightness = 0.62 }) {
  const meshRef = useRef(null);
  const material = useMemo(() => makeCrowdMaterial(brightness), [brightness]);
  const people = useMemo(() => {
    const random = seededRandom(seed * 131 + 7);
    return seats
      .filter(() => random() < density)
      .map((seat) => ({
        position: [seat.position[0] + (random() - 0.5) * 0.07, seat.position[1], seat.position[2] + 0.03],
        scale: 0.9 + random() * 0.18,
        sprite: Math.floor(random() * COLS * ROWS),
        flip: random() < 0.5 ? -1 : 1,
        light: 0.7 + random() * 0.45,
        phase: random(),
      }));
  }, [seats, density, seed]);

  const geometry = useMemo(() => {
    const g = getQuad().clone();
    g.setAttribute('aSprite', new THREE.InstancedBufferAttribute(new Float32Array(people.flatMap((p) => [p.sprite, p.flip])), 2));
    g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(people.map((p) => p.phase)), 1));
    return g;
  }, [people]);

  const phoneGeometry = useMemo(() => {
    if (!phoneFlashes) return null;
    const random = seededRandom(seed * 17 + 3);
    const chosen = people.filter(() => random() < 0.16);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(chosen.flatMap((p) => [p.position[0] + 0.12, p.position[1] + 0.95, p.position[2] + 0.1]), 3));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(chosen.map((p) => p.phase), 1));
    return g;
  }, [people, phoneFlashes, seed]);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    people.forEach((person, index) => {
      dummy.position.fromArray(person.position);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(person.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      mesh.setColorAt(index, tint.setScalar(person.light));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [people]);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
    phoneGeometry?.dispose();
  }, [geometry, material, phoneGeometry]);

  useFrame(({ clock }) => {
    crowdUniforms.uTime.value = clock.elapsedTime;
    crowdUniforms.uCheer.value = arenaPulse.cheer;
    crowdUniforms.uHype.value = arenaPulse.hype;
  });

  if (people.length === 0) return null;
  return (
    <group>
      <instancedMesh key={people.length} ref={meshRef} args={[geometry, material, people.length]} frustumCulled={false} />
      {phoneGeometry && <points geometry={phoneGeometry} material={phoneMaterial} frustumCulled={false} />}
    </group>
  );
}
