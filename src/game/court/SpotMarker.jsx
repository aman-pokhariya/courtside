// The glowing ring on the floor that shows where to shoot from
// (Three-Point Contest racks and Around the World spots).
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';

export default function SpotMarker({ spot, meterRef, color = '#22e57a' }) {
  const ringRef = useRef(null);
  const glowRef = useRef(null);
  const beamRef = useRef(null);
  const inside = new THREE.Color('#22e57a');
  const outside = new THREE.Color(color);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const ok = meterRef.current?.insideSpot;
    const pulse = 1 + Math.sin(t * 4) * 0.06;
    if (ringRef.current) {
      ringRef.current.scale.setScalar(pulse);
      ringRef.current.material.color.copy(ok ? inside : outside);
    }
    if (glowRef.current) glowRef.current.material.opacity = 0.18 + Math.sin(t * 4) * 0.06;
    if (beamRef.current) {
      beamRef.current.material.opacity = ok ? 0.05 : 0.14 + Math.sin(t * 3) * 0.04;
      beamRef.current.material.color.copy(ok ? inside : outside);
    }
  });

  return (
    <group position={[spot.x, 0.02, spot.z]}>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[spot.radius * 0.86, spot.radius, 48]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.95} />
      </mesh>
      <mesh ref={glowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
        <circleGeometry args={[spot.radius * 0.86, 48]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh ref={beamRef} position={[0, 1.6, 0]}>
        <cylinderGeometry args={[spot.radius * 0.9, spot.radius, 3.2, 40, 1, true]} />
        <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      {spot.moneyBall && (
        <mesh position={[0, 3.6, 0]}>
          <sphereGeometry args={[0.16, 24, 16]} />
          <meshStandardMaterial color="#ffd166" emissive="#ffb703" emissiveIntensity={2.5} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}
