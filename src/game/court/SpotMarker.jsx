// The glowing ring on the floor that shows where to shoot from
// (Three-Point Contest racks and Around the World spots).
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ON_THE_FLOOR } from './TeamMarks.jsx';

const INSIDE = new THREE.Color('#22e57a');

// spot: { x, z, radius, color, moneyBall } or null. meter: the court's shot meter.
// It is always there, so its shaders are ready before the first ring appears.
export default function SpotMarker({ spot, meter }) {
  const ringRef = useRef(null);
  const glowRef = useRef(null);
  const beamRef = useRef(null);
  const { x = 0, z = 0, radius = 1, color = '#22e57a', moneyBall = false } = spot ?? {};
  const outside = useMemo(() => new THREE.Color(color), [color]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const ok = meter.insideSpot;
    const pulse = 1 + Math.sin(t * 4) * 0.06;
    if (ringRef.current) {
      ringRef.current.scale.setScalar(pulse);
      ringRef.current.material.color.copy(ok ? INSIDE : outside);
    }
    if (glowRef.current) glowRef.current.material.opacity = 0.18 + Math.sin(t * 4) * 0.06;
    if (beamRef.current) {
      beamRef.current.material.opacity = ok ? 0.05 : 0.14 + Math.sin(t * 3) * 0.04;
      beamRef.current.material.color.copy(ok ? INSIDE : outside);
    }
  });

  return (
    <group position={[x, 0.02, z]} visible={Boolean(spot)}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} renderOrder={ON_THE_FLOOR}>
        <ringGeometry args={[radius * 0.86, radius, 48]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.95} />
      </mesh>
      <mesh ref={glowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} renderOrder={ON_THE_FLOOR}>
        <circleGeometry args={[radius * 0.86, 48]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh ref={beamRef} position={[0, 1.6, 0]}>
        <cylinderGeometry args={[radius * 0.9, radius, 3.2, 40, 1, true]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh position={[0, 3.6, 0]} visible={moneyBall}>
        <sphereGeometry args={[0.16, 24, 16]} />
        <meshStandardMaterial color="#ffd166" emissive="#ffb703" emissiveIntensity={2.5} toneMapped={false} />
      </mesh>
    </group>
  );
}
