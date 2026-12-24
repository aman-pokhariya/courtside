import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import Crowd from '../crowd/Crowd.jsx';
import PhoneFlashes from '../crowd/PhoneFlashes.jsx';
import { arenaPulse } from '../graphics/arenaPulse.js';
import { ArchitectureBatch, getArchitecturalTexture, tubeBetween } from './arenaArchitectureUtils.jsx';

const LED_BASE = new THREE.Color(1.35, 1.35, 1.35);
const LED_FLASH = new THREE.Color();

// One side of the bowl: concrete terraces, seats, rails, an animated LED
// ribbon board along the front, and the fans.
export default function StadiumSeating({ position, rotationY = 0, width = 46, ledTexture, section = '101', crowd, seed = 1, phoneFlashes = false }) {
  const ribbonMaterialRef = useRef(null);
  const concrete = useMemo(() => getArchitecturalTexture('concrete'), []);
  const upholstery = useMemo(() => getArchitecturalTexture('upholstery'), []);
  const ribbonTexture = useMemo(() => {
    const texture = ledTexture.clone();
    // Match the 16:1 artwork (2048 x 128) to the 0.65 m tall panels instead of squashing it.
    texture.repeat.set(width / (0.65 * 16), 1);
    return texture;
  }, [ledTexture, width]);
  useEffect(() => () => ribbonTexture.dispose(), [ribbonTexture]);

  // Scroll the ribbon messages and flash it in the shooter's colour after a make.
  useFrame(({ clock }, delta) => {
    ribbonTexture.offset.x = (ribbonTexture.offset.x + Math.min(delta, 0.05) * 0.035) % 1;
    const material = ribbonMaterialRef.current;
    if (!material) return;
    const flash = arenaPulse.flash;
    const strobe = flash > 0.02 ? 0.6 + 0.4 * Math.sin(clock.elapsedTime * 22 + seed) : 0;
    LED_FLASH.copy(arenaPulse.color).multiplyScalar(2.6);
    material.color.copy(LED_BASE).lerp(LED_FLASH, flash * strobe);
  });
  const parts = useMemo(() => {
    const seats = [], backs = [], supports = [], armrests = [], rails = [], risers = [], nosings = [], aisleLights = [];
    const rows = 7, pitch = 0.94, step = 0.49;
    const columns = Math.floor(width / 0.72);
    const aisleColumns = [];
    for (let col = 0; col < columns; col++) {
      const x = (col - (columns - 1) / 2) * 0.72;
      if (col % 15 < 2) { aisleColumns.push(x); continue; }
      for (let row = 0; row < rows; row++) {
        const y = 0.83 + row * step, z = -1.04 - row * pitch;
        const color = col % 15 === 2 || col % 15 === 14 ? '#334553' : row % 3 === 0 ? '#273a49' : '#243543';
        seats.push({ position: [x, y, z], rotation: [-Math.PI / 2 + 0.07, 0, 0], color });
        backs.push({ position: [x, y + 0.3, z - 0.245], rotation: [-0.13, 0, 0], color });
        supports.push({ position: [x, y - 0.24, z - 0.07], scale: [0.055, 0.43, 0.055] });
        supports.push({ position: [x, y - 0.45, z - 0.07], scale: [0.25, 0.035, 0.29] });
        for (const side of [-1, 1]) {
          supports.push({ position: [x + side * 0.302, y + 0.07, z - 0.17], scale: [0.024, 0.34, 0.024] });
          armrests.push({ position: [x + side * 0.302, y + 0.23, z - 0.03], scale: [0.055, 0.04, 0.32] });
        }
      }
    }
    for (let row = 0; row < rows; row++) {
      const top = 0.38 + row * step;
      // Solid concrete terraces connect to the slab; no floating step strips.
      risers.push({ position: [0, top / 2, -1.04 - row * pitch], scale: [width, top, pitch] });
      // Intermediate half-steps in the access aisles, with anti-slip nosings.
      for (const x of aisleColumns) {
        risers.push({ position: [x, top + step * 0.25, -1.27 - row * pitch], scale: [0.72, step * 0.5, pitch * 0.5] });
        nosings.push({ position: [x, top + step * 0.5 + 0.005, -1.04 - row * pitch], scale: [0.67, 0.016, 0.055] });
        nosings.push({ position: [x, top + 0.008, -0.58 - row * pitch], scale: [0.67, 0.016, 0.055] });
        if (row % 2 === 0) aisleLights.push({ position: [x, top + 0.08, -0.57 - row * pitch], scale: [0.26, 0.035, 0.014] });
      }
    }
    // A rail down each wide aisle and a full rear safety rail.
    for (let index = 0; index < aisleColumns.length - 1; index += 2) {
      const x = (aisleColumns[index] + aisleColumns[index + 1]) / 2;
      rails.push(tubeBetween([x, 1.55, -0.9], [x, 4.58, -6.7], 0.027));
      for (let row = 0; row < rows; row += 2) rails.push(tubeBetween([x, 0.38 + row * step, -1.04 - row * pitch], [x, 1.58 + row * step, -1.04 - row * pitch], 0.023));
    }
    rails.push(tubeBetween([-width / 2, 4.55, -7.05], [width / 2, 4.55, -7.05], 0.035));
    rails.push(tubeBetween([-width / 2, 4.06, -7.05], [width / 2, 4.06, -7.05], 0.025));
    for (let x = -width / 2; x <= width / 2; x += 2) rails.push(tubeBetween([x, 3.4, -7.05], [x, 4.55, -7.05], 0.025));
    return { seats, backs, supports, armrests, rails, risers, nosings, aisleLights };
  }, [width]);
  const sectionTexture = useMemo(() => {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#172530'; ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#c2ccd2'; ctx.font = 'bold 18px Arial'; ctx.textAlign = 'center'; ctx.fillText('SECTION', 128, 30);
    ctx.fillStyle = '#f6f4ed'; ctx.font = 'bold 62px Arial'; ctx.fillText(section, 128, 96);
    return canvas;
  }, [section]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[width, 0.84, 0.22]} />
        <meshStandardMaterial color="#171c21" roughness={0.5} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.45, 0.116]}>
        <planeGeometry args={[width - 0.3, 0.65]} />
        <meshBasicMaterial ref={ribbonMaterialRef} map={ribbonTexture} toneMapped={false} />
      </mesh>
      <Crowd seats={parts.seats} seed={seed} brightness={0.62} {...crowd} />
      {phoneFlashes && <PhoneFlashes seats={parts.seats} seed={seed} />}
      <ArchitectureBatch parts={parts.risers} color="#626b70" metalness={0} roughness={0.95} bumpMap={concrete} bumpScale={0.018} />
      <ArchitectureBatch parts={parts.seats} kind="seat" color="#263b4d" metalness={0} roughness={0.63} bumpMap={upholstery} bumpScale={0.001} />
      <ArchitectureBatch parts={parts.backs} kind="back" color="#263b4d" metalness={0} roughness={0.63} bumpMap={upholstery} bumpScale={0.001} />
      <ArchitectureBatch parts={parts.supports} color="#3a434a" metalness={0.72} roughness={0.43} />
      <ArchitectureBatch parts={parts.armrests} color="#1b2024" metalness={0} roughness={0.66} />
      <ArchitectureBatch parts={parts.rails} kind="tube" color="#9aa3a8" metalness={0.8} roughness={0.32} />
      <ArchitectureBatch parts={parts.nosings} color="#c4b68d" metalness={0.25} roughness={0.76} />
      <ArchitectureBatch parts={parts.aisleLights} color="#ebd09a" emissive="#f8d8a0" emissiveIntensity={0.8} toneMapped={false} />
      <mesh position={[0, 3.36, -7.8]} receiveShadow>
        <boxGeometry args={[width, 0.18, 1.6]} />
        <meshStandardMaterial color="#5e6468" bumpMap={concrete} bumpScale={0.015} roughness={0.9} />
      </mesh>
      {[-0.32, 0.32].map((fraction) => (
        <group key={fraction} position={[width * fraction, 5.4, -8.55]}>
          <mesh position={[0, -0.975, -0.055]}>
            <boxGeometry args={[0.065, 1.95, 0.065]} />
            <meshStandardMaterial color="#78848c" metalness={0.75} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, -0.035]}>
            <boxGeometry args={[1.61, 0.84, 0.06]} />
            <meshStandardMaterial color="#101b24" metalness={0.5} roughness={0.42} />
          </mesh>
          <mesh>
            <planeGeometry args={[1.55, 0.78]} />
            <meshBasicMaterial>
              <canvasTexture attach="map" image={sectionTexture} colorSpace="srgb" />
            </meshBasicMaterial>
          </mesh>
        </group>
      ))}
    </group>
  );
}
