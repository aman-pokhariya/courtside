// The scorers' table next to the court, built like a real one: a frame of
// tubes, screens, keyboards, a microphone and cables.
import { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getScorerTexture } from './arenaTextures.js';

const geometryCache = new Map();
const textureCache = new Map();
const BLACK_STEEL = { color: '#263039', metalness: 0.65, roughness: 0.42 };

function cachedGeometry(key, create) {
  if (!geometryCache.has(key)) geometryCache.set(key, create());
  return geometryCache.get(key);
}

function Part({ size, radius = 0.02, position, rotation, material = {}, children }) {
  const geometry = cachedGeometry(`round:${size.join(',')}:${radius}`, () => new RoundedBoxGeometry(...size, 2, radius));
  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <primitive object={geometry} attach="geometry" dispose={null} />
      {children || <meshStandardMaterial {...material} />}
    </mesh>
  );
}

function Frame({ segments, radius = 0.018, material }) {
  const key = `frame:${radius}:${JSON.stringify(segments)}`;
  const geometry = cachedGeometry(key, () => {
    const up = new THREE.Vector3(0, 1, 0);
    const pieces = segments.map(([a, b]) => {
      const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
      const direction = to.clone().sub(from);
      const piece = new THREE.CylinderGeometry(radius, radius, direction.length(), 10);
      piece.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()));
      piece.translate(...from.add(to).multiplyScalar(0.5).toArray());
      return piece;
    });
    const combined = mergeGeometries(pieces);
    pieces.forEach((piece) => piece.dispose());
    return combined;
  });
  return (
    <mesh castShadow receiveShadow>
      <primitive object={geometry} attach="geometry" dispose={null} />
      <meshStandardMaterial {...material} />
    </mesh>
  );
}

function surfaceTexture(name) {
  if (textureCache.has(name)) return textureCache.get(name);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = name === 'fabric' ? '#a6a6a6' : '#999'; ctx.fillRect(0, 0, 256, 256);
  let seed = 72;
  for (let y = 0; y < 256; y += 2) for (let x = 0; x < 256; x += 2) {
    seed = seed * 16807 % 2147483647;
    const n = 145 + Math.floor(seed / 2147483647 * 55);
    ctx.fillStyle = `rgb(${n},${n},${n})`;
    ctx.fillRect(x, y, name === 'fabric' ? 1 : 2, name === 'fabric' ? 2 : 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(3, 3); map.anisotropy = 4;
  textureCache.set(name, map);
  return map;
}

function Monitor({ position, scoreboardTexture, size = [0.66, 0.39] }) {
  return (
    <group position={position}>
      <Part size={[0.3, 0.025, 0.22]} position={[0, 0.015, 0]} radius={0.018} material={BLACK_STEEL} />
      <Part size={[0.035, 0.2, 0.035]} position={[0, 0.12, -0.05]} radius={0.006} material={BLACK_STEEL} />
      <group position={[0, 0.34, -0.05]} rotation={[-0.08, 0, 0]}>
        <Part size={[...size, 0.035]} radius={0.014} material={{ color: '#11181f', metalness: 0.3, roughness: 0.42 }} />
        <mesh position={[0, 0, 0.019]}>
          <planeGeometry args={[size[0] - 0.045, size[1] - 0.045]} />
          <meshBasicMaterial map={scoreboardTexture} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

export function ScorerPressTable({ position, scoreboardTexture }) {
  const scorerTexture = useMemo(getScorerTexture, []);
  return (
    <group position={position} rotation={[0, Math.PI / 2, 0]}>
      <Part position={[0, 0.83, 0]} size={[3.92, 0.065, 0.9]} radius={0.022} material={{ color: '#384149', roughness: 0.52, bumpMap: surfaceTexture('laminate'), bumpScale: 0.0004 }} />
      <Frame radius={0.025} material={BLACK_STEEL} segments={[
        [[-1.68, 0.04, -0.29], [-1.68, 0.79, -0.29]], [[-1.68, 0.04, 0.29], [-1.68, 0.79, 0.29]],
        [[1.68, 0.04, -0.29], [1.68, 0.79, -0.29]], [[1.68, 0.04, 0.29], [1.68, 0.79, 0.29]],
        [[-1.68, 0.21, -0.29], [-1.68, 0.21, 0.29]], [[1.68, 0.21, -0.29], [1.68, 0.21, 0.29]],
        [[-1.68, 0.69, -0.29], [1.68, 0.69, -0.29]], [[-1.68, 0.69, 0.29], [1.68, 0.69, 0.29]],
      ]} />
      <Part position={[0, 0.43, 0.42]} size={[3.82, 0.7, 0.085]} radius={0.015} material={{ color: '#111b23', roughness: 0.52, metalness: 0.35 }} />
      <mesh position={[0, 0.43, 0.465]}>
        <planeGeometry args={[3.66, 0.59]} />
        <meshBasicMaterial map={scorerTexture} toneMapped={false} />
      </mesh>
      <Monitor position={[-0.88, 0.87, -0.08]} scoreboardTexture={scoreboardTexture} />
      <Monitor position={[0.68, 0.87, -0.08]} scoreboardTexture={scoreboardTexture} size={[0.6, 0.35]} />
      {[-0.88, 0.68].map((x) => (
        <group key={x} position={[x, 0.87, 0.25]}>
          <Part size={[0.38, 0.019, 0.14]} position={[0, 0.015, 0]} radius={0.008} material={{ color: '#22292d', roughness: 0.65 }} />
          {[0, 1, 2].map((row) => <Part key={row} size={[0.32, 0.007, 0.02]} position={[0, 0.027, -0.04 + row * 0.037]} radius={0.002} material={{ color: '#56606a', roughness: 0.72 }} />)}
        </group>
      ))}
      <Part position={[1.5, 0.88, 0.07]} size={[0.15, 0.035, 0.12]} radius={0.015} material={BLACK_STEEL} />
      <Frame radius={0.009} material={BLACK_STEEL} segments={[[[1.5, 0.9, 0.07], [1.5, 1.12, 0.07]], [[1.5, 1.12, 0.07], [1.5, 1.19, 0.17]]]} />
      <mesh position={[1.5, 1.2, 0.18]} rotation={[Math.PI / 3, 0, 0]} castShadow>
        <capsuleGeometry args={[0.023, 0.075, 4, 10]} />
        <meshStandardMaterial color="#1a2025" roughness={0.93} bumpMap={surfaceTexture('fabric')} bumpScale={0.0006} />
      </mesh>
      <Part position={[-1.48, 0.88, 0.05]} size={[0.23, 0.012, 0.3]} radius={0.003} material={{ color: '#d4d3c8', roughness: 1 }} />
      {/* Cable trunk, with downleads on the equipment side of the table. */}
      <Frame radius={0.012} material={{ color: '#121619', roughness: 0.9 }} segments={[
        [[-0.88, 1.02, -0.13], [-0.88, 0.64, -0.35]], [[0.68, 1.02, -0.13], [0.68, 0.64, -0.35]],
        [[-0.88, 0.64, -0.35], [1.6, 0.64, -0.35]], [[1.6, 0.64, -0.35], [1.6, 0.05, -0.35]],
      ]} />
    </group>
  );
}
