// Retired-number banners hanging from the rafters, one per legend in the
// roster (colours and numbers only, read from characters/roster.js).
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ROSTER } from '../characters/roster.js';

function bannerTexture(player) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { jersey, trim, number } = player.kit;
  const base = jersey.toLowerCase() === '#ffffff' ? trim : jersey;
  const ink = number.toLowerCase() === base.toLowerCase() ? '#ffffff' : number;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = trim.toLowerCase() === base.toLowerCase() ? '#ffffff' : trim;
  ctx.fillRect(0, 0, 256, 16);
  ctx.fillRect(0, 440, 256, 10);
  ctx.fillRect(14, 0, 6, 512);
  ctx.fillRect(236, 0, 6, 512);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 150px Arial';
  ctx.fillText(String(player.number), 128, 230);
  ctx.font = '900 30px Arial';
  ctx.fillText(player.shortName, 128, 370);
  ctx.font = 'bold 16px Arial';
  ctx.fillText('LEGEND', 128, 405);
  // swallowtail cut at the bottom
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(0, 512); ctx.lineTo(128, 462); ctx.lineTo(256, 512); ctx.closePath(); ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export default function LegendBanners() {
  const groupRef = useRef(null);
  const banners = useMemo(() => ROSTER.map((player, index) => {
    const half = Math.ceil(ROSTER.length / 2);
    const end = index < half ? -1 : 1;           // north or south wall
    const slot = index < half ? index : index - half;
    const count = end < 0 ? half : ROSTER.length - half;
    const x = (slot - (count - 1) / 2) * 3.1;
    return { player, texture: bannerTexture(player), position: [x, 12.6, end * 33], rotationY: end < 0 ? 0 : Math.PI };
  }), []);

  // Banners sway gently in the air from the arena's ventilation.
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    groupRef.current?.children.forEach((banner, index) => {
      banner.rotation.z = Math.sin(t * 0.6 + index * 1.7) * 0.015;
    });
  });

  return (
    <group ref={groupRef}>
      {banners.map(({ player, texture, position, rotationY }) => (
        <group key={player.id} position={position} rotation={[0, rotationY, 0]}>
          <mesh position={[0, 1.5, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 1.4, 6]} />
            <meshStandardMaterial color="#9aa3a8" metalness={0.8} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.8, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.03, 0.03, 1.45, 8]} />
            <meshStandardMaterial color="#c9a227" metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh position={[0, -0.6, 0]}>
            <planeGeometry args={[1.3, 2.6]} />
            <meshStandardMaterial map={texture} transparent alphaTest={0.5} side={THREE.DoubleSide} roughness={0.85} emissive="#ffffff" emissiveMap={texture} emissiveIntensity={0.18} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
