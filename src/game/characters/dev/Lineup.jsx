// Dev-only: several legends side by side on one stage (one browser session
// for many screenshots). harness.html?lineup=curry,jordan,kobe,lebron
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, useRef } from 'react';
import * as THREE from 'three';
import { LegendModel } from '../../court/HumanPlayer.jsx';
import { getCharacter, getHeightScale } from '../roster.js';

function Standing({ character, x, turn }) {
  const groupRef = useRef(null);
  const motionRef = useRef({
    speed: 0,
    moveState: 'idle',
    stridePhase: 0,
    isDribbling: false,
    celebration: { id: character.celebration, time: 0, active: false },
    dunk: { active: false, t: 0 },
  });
  return (
    <group ref={groupRef} position={[x, 0, 0]} rotation={[0, turn, 0]} scale={getHeightScale(character)}>
      <Suspense fallback={null}>
        <LegendModel motionRef={motionRef} playerGroupRef={groupRef} character={character} />
      </Suspense>
    </group>
  );
}

export default function Lineup({ ids, turn = 0.35 }) {
  const legends = ids.map((id) => getCharacter(id));
  const spacing = 1.15;
  const width = (legends.length - 1) * spacing;
  return (
    <Canvas
      shadows="percentage"
      dpr={1}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }}
      camera={{ position: [0, 1.45, 3.2 + legends.length * 1.05], fov: 34 }}
      onCreated={({ camera }) => camera.lookAt(0, 1.05, 0)}
      style={{ position: 'fixed', inset: 0 }}
    >
      <color attach="background" args={['#0d1522']} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.6} position={[0, 5, 3]} rotation={[Math.PI / 2, 0, 0]} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={1.4} position={[-5, 2, -3]} scale={[3, 5, 1]} target={[0, 1, 0]} color="#bcd4ff" />
        <Lightformer form="rect" intensity={1.0} position={[5, 1.5, 2]} scale={[3, 4, 1]} target={[0, 1, 0]} color="#ffe2c4" />
      </Environment>
      <hemisphereLight args={['#dfe9ff', '#2a2018', 0.35]} />
      <directionalLight
        position={[3, 6, 5]}
        intensity={2.4}
        color="#fff3e4"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={4}
        shadow-camera-bottom={-1}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-4, 3, -4]} intensity={1.6} color="#9fc2ff" />
      {legends.map((legend, i) => (
        <Standing key={legend.id} character={legend} x={i * spacing - width / 2} turn={turn} />
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 12]} />
        <meshStandardMaterial color="#1b2433" roughness={0.75} />
      </mesh>
      <ContactShadows position={[0, 0.003, 0]} opacity={0.6} scale={14} blur={2} far={2} resolution={1024} />
    </Canvas>
  );
}
