// Plain stand-in court shown while a venue loads (or if it fails): a neutral
// outdoor court in soft daylight, so the game never shows a black screen.
import { Environment, Lightformer } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import CourtLines from './CourtLines.jsx';
import { VenueHoops } from './Hoop.jsx';
import VenueSun from './VenueSun.jsx';

// Fine asphalt-like noise so the ground isn't a flat colour.
function useGroundTexture() {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#4a4c50';
    ctx.fillRect(0, 0, 256, 256);
    let seed = 17;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 9000; i += 1) {
      const v = 60 + Math.floor(rand() * 50);
      ctx.fillStyle = `rgba(${v},${v},${v + 4},${0.25 + rand() * 0.4})`;
      ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 2);
    }
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(24, 30);
    t.anisotropy = 8;
    return t;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export default function VenueFallback({ quality, northNetPulseRef, southNetPulseRef }) {
  const ground = useGroundTexture();
  return (
    <group>
      <color attach="background" args={['#8fa3b8']} />
      <fog attach="fog" args={['#8fa3b8', 45, 120]} />
      <Environment resolution={64} frames={1} environmentIntensity={0.7}>
        <mesh scale={50}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#7d8fa3" side={THREE.BackSide} />
        </mesh>
        <Lightformer form="rect" position={[0, 20, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[40, 40, 1]} intensity={1.1} color="#e8f0ff" />
        <Lightformer form="circle" position={[18, 22, 14]} scale={6} intensity={4} color="#fff1d8" />
      </Environment>
      <hemisphereLight args={['#dbe6f3', '#4a4036', 0.35]} />
      <VenueSun quality={quality} direction={[0.5, 0.85, 0.4]} intensity={2.6} color="#fff2e0" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[80, 100]} />
        <meshStandardMaterial map={ground} roughness={0.92} />
      </mesh>
      <CourtLines style={{ lines: '#eef0f2', wear: 0.15 }} />
      <VenueHoops quality={quality} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} variant="outdoor" net="chain" />
    </group>
  );
}
