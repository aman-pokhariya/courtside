// Legends Arena pieces kept from the original arena: crowd/light reactions to
// game events, the haze light shafts, and the overhead rig with the
// centre-hung jumbotron (which shows the game's live scoreboard texture).
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getCharacter } from '../../characters/roster.js';
import { arenaPulse } from '../../graphics/arenaPulse.js';
import { gameEvents } from '../../state/events.js';
import { ArenaLightingHardware } from '../../court/ArenaArchitecture.jsx';

export { arenaPulse };

// The stands are full of home fans: applause for a basket, everybody up for a
// dunk or a win, and long faces when the others steal the ball. (The sounds for
// the same moments are in audio/eventBridge.js.)
const CALM = 0.35;
export function useArenaEvents() {
  useEffect(() => {
    const cheer = (strength) => { arenaPulse.cheer = Math.max(arenaPulse.cheer, strength); };
    const groan = (strength) => { arenaPulse.groan = Math.max(arenaPulse.groan, strength); };
    const warmUp = (by) => { arenaPulse.hype = THREE.MathUtils.clamp(arenaPulse.hype + by, 0.1, 1); };
    const flashFor = (payload, strength = 1) => {
      const accent = payload?.characterId ? getCharacter(payload.characterId).accent : '#ffb703';
      arenaPulse.color.set(accent);
      arenaPulse.flash = Math.max(arenaPulse.flash, strength);
    };
    const offs = [
      gameEvents.on('shot:result', (shot) => {
        const home = shot.yours !== false;
        warmUp((shot.made ? 0.12 : -0.08) * (home ? 1 : -0.4));
        if (!shot.made) {
          if (home) groan(0.5);
          return;
        }
        const big = shot.points >= 3 || shot.three || shot.swish || shot.onFire;
        flashFor(shot, (big ? 1 : 0.7) * (home ? 1 : 0.5));
        cheer((big ? 0.85 : 0.6) * (home ? 1 : 0.55));
        if (shot.position) arenaPulse.lastMakeHoop = shot.position.z < 0 ? 'north' : 'south';
      }),
      gameEvents.on('dunk', (dunk) => {
        const home = dunk.yours !== false;
        flashFor(dunk, home ? 1 : 0.5);
        cheer(home ? 1 : 0.55);
      }),
      gameEvents.on('fire:start', (payload) => {
        arenaPulse.fire = true;
        flashFor(payload, 1);
        arenaPulse.color.set('#ff5a14');
      }),
      gameEvents.on('fire:end', () => { arenaPulse.fire = false; }),
      gameEvents.on('crowd:hype', ({ level } = {}) => {
        if (Number.isFinite(level)) arenaPulse.hype = THREE.MathUtils.clamp(level, 0, 1);
      }),
      gameEvents.on('match:call', ({ kind }) => {
        if (kind === 'steal' || kind === 'their-letter') cheer(0.7);
        if (kind === 'block') cheer(0.9);
        if (kind === 'letter' || kind === 'their-steal' || kind === 'their-block') groan(0.8);
      }),
      gameEvents.on('game:start', () => { arenaPulse.hype = 0.45; }),
      gameEvents.on('game:buzzer', () => { arenaPulse.flash = 1; arenaPulse.color.set('#ff3b3b'); cheer(0.6); }),
      gameEvents.on('game:over', ({ won, newRecord } = {}) => cheer(won || newRecord ? 1 : 0.5)),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  // Decay once per frame (priority -1 so readers see this frame's value).
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    arenaPulse.flash = Math.max(0, arenaPulse.flash - dt * 1.4);
    arenaPulse.cheer = Math.max(0, arenaPulse.cheer - dt * 0.45);
    arenaPulse.groan = Math.max(0, arenaPulse.groan - dt * 0.8);
    arenaPulse.hype += (CALM - arenaPulse.hype) * dt * 0.05; // slowly calms down
  }, -1);
}

// ---------- Light beams ----------

const shaftMaterial = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color('#ffe9c4') }, uOpacity: { value: 0.05 }, uBoost: { value: 0 } },
  vertexShader: /* glsl */ `
    varying float vHeight;
    varying vec3 vNormalW;
    varying vec3 vViewDir;
    void main() {
      vHeight = uv.y; // 1 at the lamp, 0 at the floor
      vec4 world = modelMatrix * vec4(position, 1.0);
      vNormalW = normalize(mat3(modelMatrix) * normal);
      vViewDir = normalize(cameraPosition - world.xyz);
      gl_Position = projectionMatrix * viewMatrix * world;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform float uBoost;
    varying float vHeight;
    varying vec3 vNormalW;
    varying vec3 vViewDir;
    void main() {
      // Soft edges (fade where the cone turns away from the camera) and a
      // fade towards the floor, so the beam looks like light in hazy air.
      float facing = abs(dot(normalize(vNormalW), normalize(vViewDir)));
      float edge = pow(facing, 2.4);
      float fade = smoothstep(0.0, 0.35, vHeight) * (0.45 + 0.55 * vHeight);
      float alpha = (uOpacity + uBoost) * edge * fade;
      // Additive blending multiplies by alpha itself, so output the plain colour.
      gl_FragColor = vec4(uColor, alpha);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
});

export function LightShafts() {
  const geometry = useMemo(() => new THREE.CylinderGeometry(0.6, 3.3, 14.6, 32, 1, true), []);
  const shafts = useMemo(() => {
    const list = [];
    for (const z of [-14, 0, 14]) for (const x of [-9, -3, 3, 9]) list.push([x, 15.05 - 7.3, z]);
    return list;
  }, []);
  useFrame(({ clock }) => {
    // Slow "haze" flicker, plus a burst when the crowd erupts.
    shaftMaterial.uniforms.uOpacity.value = 0.034 + Math.sin(clock.elapsedTime * 0.7) * 0.005;
    shaftMaterial.uniforms.uBoost.value = arenaPulse.flash * 0.05;
  });
  // Also the shared material: it would hold on to the old picture after every game.
  useEffect(() => () => { geometry.dispose(); shaftMaterial.dispose(); }, [geometry]);
  return (
    <group>
      {shafts.map((position) => (
        <mesh key={position.join(',')} geometry={geometry} material={shaftMaterial} position={position} renderOrder={5} frustumCulled={false} />
      ))}
    </group>
  );
}

// ---------- Overhead rig + jumbotron ----------

export function ArenaOverheadRig({ isDay, scoreboardTexture, quality }) {
  const screenRef = useRef([]);
  useFrame(({ clock }) => {
    const glow = 1.25 + arenaPulse.flash * 0.9 + Math.sin(clock.elapsedTime * 2) * 0.03;
    screenRef.current.forEach((material) => material?.color.setScalar(glow));
  });
  return (
    <group>
      {/* Centre-hung 4-sided jumbotron */}
      <group position={[0, 11.2, 0]}>
        <mesh>
          <boxGeometry args={[5.4, 2.7, 5.4]} />
          <meshStandardMaterial color="#0b1120" metalness={0.7} roughness={0.3} />
        </mesh>
        {[
          [0, 0, 2.72, 0],
          [0, 0, -2.72, Math.PI],
          [2.72, 0, 0, Math.PI / 2],
          [-2.72, 0, 0, -Math.PI / 2],
        ].map(([x, y, z, ry], i) => (
          <mesh key={i} position={[x, y, z]} rotation={[0, ry, 0]}>
            <planeGeometry args={[4.7, 2.1]} />
            <meshBasicMaterial ref={(material) => { screenRef.current[i] = material; }} map={scoreboardTexture} toneMapped={false} />
          </mesh>
        ))}
        {/* Glowing LED rings top and bottom of the jumbotron */}
        {[-1.42, 1.42].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <boxGeometry args={[5.5, 0.1, 5.5]} />
            <meshBasicMaterial color={[2.2, 1.0, 0.25]} toneMapped={false} />
          </mesh>
        ))}
        {[-2.2, 2.2].map((cx) =>
          [-2.2, 2.2].map((cz) => (
            <mesh key={`${cx}-${cz}`} position={[cx, 4.65, cz]}>
              <cylinderGeometry args={[0.022, 0.022, 6.7, 8]} />
              <meshStandardMaterial color="#475569" metalness={0.8} />
            </mesh>
          )),
        )}
      </group>

      <ArenaLightingHardware isDay={isDay} />
      {quality.lightShafts && <LightShafts />}
      {/* Two broad spotlights keep the floor bright without a dozen light passes. */}
      {[-12, 12].map((z) => (
        <spotLight key={z} position={[0, 14, z]} angle={1.0} penumbra={0.7} intensity={isDay ? 150 : 205} decay={2} distance={46} color="#fff3df" />
      ))}
      {/* Cool rim lights from the corners: give players a broadcast-style outline */}
      {[[-14, 9, -20], [14, 9, 20]].map((position) => (
        <spotLight key={position.join(',')} position={position} angle={0.9} penumbra={0.8} intensity={isDay ? 40 : 70} decay={2} distance={50} color="#9cc8ff" />
      ))}
    </group>
  );
}

