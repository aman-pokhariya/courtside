// Phone cameras that flash in the stands (Ultra only): one in six seats has
// one, and more of them go off when the crowd is loud.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { arenaPulse } from '../graphics/arenaPulse.js';
import { seededRandom } from './people.js';

const uniforms = { uTime: { value: 0 }, uCheer: { value: 0 } };
const material = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: /* glsl */ `
    attribute float aPhase;
    uniform float uTime;
    uniform float uCheer;
    varying float vOn;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      // Each phone flashes briefly at its own random moment.
      float cycle = fract(uTime * (0.35 + fract(aPhase * 5.3) * 0.3) + aPhase * 13.7);
      vOn = step(0.955 - uCheer * 0.08, cycle);
      gl_PointSize = 9.0 * (12.0 / max(1.0, -mv.z));
    }
  `,
  fragmentShader: /* glsl */ `
    varying float vOn;
    void main() {
      if (vOn < 0.5) discard;
      float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
      gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * 4.0, a);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});

// seats: like in Crowd.jsx
export default function PhoneFlashes({ seats, seed = 1 }) {
  const geometry = useMemo(() => {
    const random = seededRandom(seed * 29 + 3);
    const chosen = seats.filter(() => random() < 0.16);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(chosen.flatMap(({ position: [x, y, z] }) => [x + 0.12, y + 0.72, z + 0.25]), 3));
    g.setAttribute('aPhase', new THREE.Float32BufferAttribute(chosen.map(() => random()), 1));
    return g;
  }, [seats, seed]);
  // Also the shared material: it would hold on to the old picture after every game.
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry]);
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime;
    uniforms.uCheer.value = arenaPulse.cheer;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
