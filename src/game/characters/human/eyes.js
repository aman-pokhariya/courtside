// Real eyeballs: a sphere with a bulging cornea, a painted iris that sits
// behind it (so it shifts when you look from the side), wet highlights, the
// shadow of the lids, small eye movements, and lashes.
import * as THREE from 'three';

const DEG = Math.PI / 180;
const LEVEL = 0.055; // looks slightly down, so the lids don't cover the pupils

// The front of an eyeball looking along +z. UV radius 0.5 = 75 degrees.
function eyeballGeometry(radius) {
  const rings = 26;
  const segments = 36;
  const position = [];
  const uv = [];
  const colour = [];
  const index = [];
  const cornea = 27 * DEG;
  for (let j = 0; j <= rings; j += 1) {
    const angle = 88 * DEG * (j / rings) ** 1.15;
    const dome = angle < cornea ? (1 - (angle / cornea) ** 2) ** 1.4 : 0;
    const r = radius * (0.985 + 0.075 * dome);
    for (let i = 0; i <= segments; i += 1) {
      const turn = (i / segments) * Math.PI * 2;
      const x = Math.sin(angle) * Math.cos(turn);
      const y = Math.sin(angle) * Math.sin(turn);
      position.push(x * r, y * r, Math.cos(angle) * r);
      const k = Math.min(0.5, (angle / (75 * DEG)) * 0.5);
      uv.push(0.5 + k * Math.cos(turn), 0.5 - k * Math.sin(turn));
      // Shade from the lids and the corners (the eye sits in a socket).
      const top = THREE.MathUtils.smoothstep(-y, -0.42, -0.02);
      const low = THREE.MathUtils.smoothstep(y, -0.46, -0.2);
      const corner = THREE.MathUtils.smoothstep(-Math.abs(x), -0.92, -0.45);
      const s = (0.34 + 0.66 * top) * (0.62 + 0.38 * low) * (0.5 + 0.5 * corner);
      colour.push(s, s * (0.93 + 0.07 * s), s * (0.9 + 0.1 * s));
    }
  }
  const row = segments + 1;
  for (let j = 0; j < rings; j += 1) {
    for (let i = 0; i < segments; i += 1) {
      const a = j * row + i;
      index.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function eyeMaterial(map) {
  const material = new THREE.MeshPhysicalMaterial({ name: 'legend-eye', map, vertexColors: true, roughness: 0.1, ior: 1.38, envMapIntensity: 0.9 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEyeView;')
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
	// direction to the camera, seen from the eyeball
	vEyeView = normalize( ( inverse( modelViewMatrix ) * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz - position );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEyeView;')
      // The iris lies about 3 mm behind the cornea: slide it with the view.
      .replace('#include <map_fragment>', /* glsl */ `
	vec2 fromPupil = vMapUv - 0.5;
	float inIris = 1.0 - smoothstep( 0.13, 0.2, length( fromPupil ) );
	vec2 slide = vec2( vEyeView.x, - vEyeView.y ) * 0.034 * inIris;
	diffuseColor *= texture2D( map, vMapUv - slide );`)
      .replace('#include <aomap_fragment>', /* glsl */ `
	reflectedLight.indirectSpecular *= vColor.g * vColor.g;
	reflectedLight.indirectDiffuse *= 0.55 + 0.45 * vColor.g;`);
  };
  material.customProgramCacheKey = () => 'legend-eye';
  return material;
}

// Curved hairs drawn on the lash strips (u along the lid, v root to tip).
export function createLashMaterial(colour = '#0d0907') {
  const material = new THREE.MeshStandardMaterial({ name: 'legend-lashes', color: colour, roughness: 0.6, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false });
  material.defines = { USE_UV: '' };
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
	float upper = step( vUv.x, 0.5 );
	float along = fract( vUv.x * 2.0 );
	float tip = vUv.y;
	float count = mix( 34.0, 44.0, upper );
	float cell = along * count + tip * tip * mix( 0.5, 1.6, along ) * ( along - 0.35 );
	float id = floor( cell );
	float chance = fract( sin( id * 91.7 + upper * 13.0 ) * 43758.5453 );
	float reach = mix( 0.42, 0.62, chance ) * mix( 0.62, 1.0, upper ) * ( 0.7 + 0.3 * smoothstep( 0.0, 0.3, along ) );
	float hair = 1.0 - smoothstep( 0.12, 0.34, abs( fract( cell ) - 0.3 - 0.4 * chance ) * ( 0.8 + tip * 1.6 ) );
	float line = ( 1.0 - smoothstep( 0.03, 0.13, tip ) ) * mix( 0.3, 0.75, upper ); // where the roots meet
	diffuseColor.a *= max( line, hair * ( 1.0 - smoothstep( reach * 0.55, reach, tip ) ) * mix( 0.55, 0.85, upper ) ) * smoothstep( 0.0, 0.05, along ) * smoothstep( 1.0, 0.94, along );
	if ( diffuseColor.a < 0.02 ) discard;`);
  };
  material.customProgramCacheKey = () => 'legend-lashes';
  return material;
}

// eyes: { left: { centre, radius }, right } in the body's own space;
// toHead: matrix from that space into the Head bone.
export function createEyes({ eyes, toHead, headBone, map }) {
  const material = eyeMaterial(map);
  const balls = [];
  const geometry = eyeballGeometry(eyes.left.radius);
  for (const side of ['left', 'right']) {
    const socket = new THREE.Group();
    socket.matrixAutoUpdate = false;
    socket.matrix.copy(toHead).multiply(new THREE.Matrix4().makeTranslation(...eyes[side].centre));
    const ball = new THREE.Mesh(geometry, material);
    ball.name = `legend-eye-${side}`;
    ball.receiveShadow = true;
    ball.frustumCulled = false;
    ball.rotation.set(LEVEL, side === 'left' ? -0.035 : 0.035, 0); // both look at something a few metres away
    socket.add(ball);
    headBone.add(socket);
    balls.push({ ball, socket, rest: ball.rotation.y });
  }
  let wait = 1;
  const gaze = { x: 0, y: 0, toX: 0, toY: 0 };
  return {
    balls: balls.map(({ ball }) => ball),
    // Eyes never stay perfectly still: a quick jump every second or so.
    update(dt) {
      wait -= dt;
      if (wait <= 0) {
        wait = 0.5 + Math.random() * 2.2;
        const wide = Math.random() < 0.25 ? 0.2 : 0.06;
        gaze.toX = (Math.random() - 0.5) * wide;
        gaze.toY = (Math.random() - 0.5) * wide * 1.6;
      }
      const k = 1 - Math.exp(-dt * 38);
      gaze.x += (gaze.toX - gaze.x) * k;
      gaze.y += (gaze.toY - gaze.y) * k;
      for (const { ball, rest } of balls) ball.rotation.set(LEVEL + gaze.x, rest + gaze.y, 0);
      return gaze;
    },
    dispose() {
      balls.forEach(({ socket }) => socket.removeFromParent());
      geometry.dispose();
      material.dispose();
    },
  };
}
