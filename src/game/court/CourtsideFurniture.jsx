// Courtside equipment uses real construction: padded shells, thin extrusions,
// tubular frames, glass panes and rubber feet rather than solid placeholder blocks.
import { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getScorerTexture, getStrategyTexture } from './arenaTextures.js';

const geometryCache = new Map();
const textureCache = new Map();
const STEEL = { color: '#64717a', metalness: 0.82, roughness: 0.32 };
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

function Frame({ segments, radius = 0.018, material = STEEL }) {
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
  const ctx = canvas.getContext('2d');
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

function labelTexture(text, background = '#17212a', foreground = '#c3ccd1') {
  const key = `${text}:${background}:${foreground}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = background; ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = foreground; ctx.font = 'bold 32px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 64);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  textureCache.set(key, texture);
  return texture;
}

function Wheel({ position }) {
  return (
    <group position={position}>
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.045, 0.045, 0.035, 12]} />
        <meshStandardMaterial color="#1a1c20" roughness={0.92} />
      </mesh>
      <Part size={[0.055, 0.045, 0.065]} position={[0, 0.045, 0]} radius={0.005} material={STEEL} />
    </group>
  );
}

export function StrategyChalkboard({ position }) {
  const strategyTexture = useMemo(getStrategyTexture, []);
  return (
    <group position={position} rotation={[0, -Math.PI / 2, 0]}>
      <Part position={[0, 1.48, 0]} size={[2.84, 1.64, 0.075]} radius={0.025} material={STEEL} />
      <mesh position={[0, 1.48, 0.042]}>
        <planeGeometry args={[2.71, 1.51]} />
        <meshStandardMaterial map={strategyTexture} roughness={0.4} />
      </mesh>
      <Frame radius={0.026} segments={[
        [[-1.15, 0.12, 0], [-1.15, 1.38, 0]], [[1.15, 0.12, 0], [1.15, 1.38, 0]],
        [[-1.15, 0.18, -0.37], [-1.15, 0.18, 0.37]], [[1.15, 0.18, -0.37], [1.15, 0.18, 0.37]],
        [[-1.15, 0.35, 0], [1.15, 0.35, 0]],
      ]} />
      {[-1.15, 1.15].flatMap((x) => [-0.32, 0.32].map((z) => <Wheel key={`${x}:${z}`} position={[x, 0.05, z]} />))}
      <Part position={[0, 0.64, 0.12]} size={[2.65, 0.035, 0.2]} radius={0.01} material={STEEL} />
      {['#255b8b', '#963e37', '#242b30'].map((color, i) => (
        <mesh key={color} position={[-0.65 + i * 0.28, 0.67, 0.12]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.013, 0.013, 0.18, 8]} />
          <meshStandardMaterial color={color} roughness={0.55} />
        </mesh>
      ))}
      <Part size={[0.13, 0.035, 0.07]} position={[0.73, 0.68, 0.12]} radius={0.01} material={{ color: '#26313a', roughness: 0.9 }} />
    </group>
  );
}

function FoldingChair({ position, number }) {
  const fabric = useMemo(() => surfaceTexture('fabric'), []);
  const upholstery = { color: '#283441', roughness: 0.86, bumpMap: fabric, bumpScale: 0.0007 };
  const segments = [];
  for (const x of [-0.25, 0.25]) {
    segments.push([[x, 0.045, 0.29], [x, 0.89, -0.31]], [[x, 0.045, -0.31], [x, 0.48, 0.21]]);
  }
  segments.push([[-0.25, 0.19, -0.2], [0.25, 0.19, -0.2]], [[-0.25, 0.43, 0.19], [0.25, 0.43, 0.19]]);
  return (
    <group position={position}>
      <Frame segments={segments} radius={0.018} material={BLACK_STEEL} />
      <Part position={[0, 0.49, 0]} size={[0.58, 0.085, 0.53]} radius={0.035} material={upholstery} />
      <Part position={[0, 0.76, -0.25]} rotation={[-0.16, 0, 0]} size={[0.57, 0.43, 0.085]} radius={0.04} material={upholstery} />
      <mesh position={[0, 0.79, -0.202]} rotation={[-0.16, 0, 0]}>
        <planeGeometry args={[0.36, 0.09]} />
        <meshStandardMaterial map={labelTexture(`LEGENDS  /  ${number}`)} roughness={0.9} />
      </mesh>
      {[-0.25, 0.25].flatMap((x) => [-0.31, 0.29].map((z) => (
        <Part key={`${x}:${z}`} size={[0.055, 0.035, 0.065]} position={[x, 0.026, z]} radius={0.01} material={{ color: '#12171a', roughness: 0.95 }} />
      )))}
    </group>
  );
}

export function TeamBench({ position }) {
  return (
    <group position={position} rotation={[0, -Math.PI / 2, 0]}>
      {[-1.2, -0.4, 0.4, 1.2].map((x, i) => <FoldingChair key={x} position={[x, 0, 0]} number={`0${i + 1}`} />)}
      <group position={[2.05, 0, -0.02]}>
        <Part size={[0.53, 0.58, 0.45]} position={[0, 0.33, 0]} radius={0.055} material={{ color: '#314750', roughness: 0.72 }} />
        <Part size={[0.56, 0.08, 0.48]} position={[0, 0.66, 0]} radius={0.035} material={{ color: '#bbc5c4', roughness: 0.66 }} />
        <Frame radius={0.018} segments={[[[-0.23, 0.49, 0.02], [-0.23, 0.75, 0.02]], [[0.23, 0.49, 0.02], [0.23, 0.75, 0.02]], [[-0.23, 0.75, 0.02], [0.23, 0.75, 0.02]]]} material={BLACK_STEEL} />
        <Part position={[0, 0.3, 0.244]} size={[0.23, 0.1, 0.015]} radius={0.008} material={{ color: '#cad0ce', roughness: 0.72 }} />
      </group>
      {/* Folded cotton towels keep the bench grounded in its everyday use. */}
      <Part size={[0.28, 0.035, 0.32]} position={[1.2, 0.548, 0.025]} radius={0.014} material={{ color: '#d5d4c9', roughness: 1, bumpMap: surfaceTexture('fabric'), bumpScale: 0.001 }} />
    </group>
  );
}

export function TrophyCase({ position }) {
  const bowl = cachedGeometry('trophy-bowl', () => new THREE.LatheGeometry([
    new THREE.Vector2(0.055, 0), new THREE.Vector2(0.06, 0.11), new THREE.Vector2(0.09, 0.21),
    new THREE.Vector2(0.18, 0.34), new THREE.Vector2(0.22, 0.44), new THREE.Vector2(0.23, 0.46),
    new THREE.Vector2(0.21, 0.46), new THREE.Vector2(0.17, 0.34), new THREE.Vector2(0.07, 0.2), new THREE.Vector2(0.04, 0.11),
  ], 32));
  return (
    <group position={position} rotation={[0, -Math.PI / 2, 0]}>
      <Part position={[0, 0.37, 0]} size={[1.24, 0.72, 0.74]} radius={0.025} material={{ color: '#27313a', roughness: 0.46, metalness: 0.25 }} />
      <Part position={[0, 0.75, 0]} size={[1.31, 0.055, 0.81]} radius={0.015} material={STEEL} />
      <Part position={[0, 1.85, 0]} size={[1.31, 0.065, 0.81]} radius={0.015} material={BLACK_STEEL} />
      <Frame radius={0.014} segments={[-0.63, 0.63].flatMap((x) => [-0.38, 0.38].map((z) => [[x, 0.76, z], [x, 1.82, z]]))} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * 0.625, 1.3, 0]}>
            <boxGeometry args={[0.008, 1.04, 0.74]} />
            <meshPhysicalMaterial color="#d5e8e6" transparent opacity={0.13} roughness={0.08} metalness={0.06} clearcoat={1} depthWrite={false} />
          </mesh>
          <mesh position={[0, 1.3, side * 0.375]}>
            <boxGeometry args={[1.22, 1.04, 0.008]} />
            <meshPhysicalMaterial color="#d5e8e6" transparent opacity={0.13} roughness={0.08} metalness={0.06} clearcoat={1} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <Part size={[0.45, 0.09, 0.35]} position={[0, 0.84, 0]} radius={0.01} material={{ color: '#171a1e', roughness: 0.24 }} />
      <mesh position={[0, 0.94, 0]} castShadow>
        <cylinderGeometry args={[0.115, 0.16, 0.13, 32]} />
        <meshStandardMaterial color="#c7a257" metalness={0.94} roughness={0.22} />
      </mesh>
      <mesh position={[0, 1.005, 0]} castShadow>
        <primitive object={bowl} attach="geometry" dispose={null} />
        <meshStandardMaterial color="#d4b36d" metalness={0.96} roughness={0.18} side={THREE.DoubleSide} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.22, 1.34, 0]} rotation={[0, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2]} castShadow>
          <torusGeometry args={[0.135, 0.014, 8, 18, Math.PI * 1.25]} />
          <meshStandardMaterial color="#d4b36d" metalness={0.96} roughness={0.2} />
        </mesh>
      ))}
      <mesh position={[0, 0.6, 0.376]}>
        <planeGeometry args={[0.84, 0.16]} />
        <meshStandardMaterial map={labelTexture('ACHIEVEMENTS', '#987d49', '#171c20')} metalness={0.65} roughness={0.35} />
      </mesh>
      <Part position={[0, 1.808, 0]} size={[0.85, 0.012, 0.17]} radius={0.004}>
        <meshBasicMaterial color="#fff0d3" toneMapped={false} />
      </Part>
    </group>
  );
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

export function JumbotronConsole({ position, scoreboardTexture }) {
  return (
    <group position={position} rotation={[0, Math.PI / 2, 0]}>
      <Part position={[0, 0.055, 0]} size={[1.05, 0.08, 0.68]} radius={0.035} material={BLACK_STEEL} />
      <Part position={[0, 0.62, -0.12]} size={[0.18, 1.1, 0.14]} radius={0.015} material={STEEL} />
      <Part position={[0, 1.4, 0]} size={[1.8, 1.04, 0.075]} radius={0.035} material={{ color: '#151e25', metalness: 0.45, roughness: 0.35 }} />
      <mesh position={[0, 1.4, 0.039]}>
        <planeGeometry args={[1.69, 0.92]} />
        <meshBasicMaterial map={scoreboardTexture} toneMapped={false} />
      </mesh>
      <Part position={[0, 0.87, 0.21]} rotation={[0.12, 0, 0]} size={[0.9, 0.035, 0.36]} radius={0.015} material={BLACK_STEEL} />
      <mesh position={[0, 0.88, 0.3]} rotation={[-Math.PI / 2 + 0.12, 0, 0]}>
        <planeGeometry args={[0.65, 0.14]} />
        <meshStandardMaterial map={labelTexture('ARENA CONTROL')} roughness={0.7} />
      </mesh>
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

// Small perimeter utility boxes mark hidden interactions without floating gems.
export function ServiceMarker({ position, color, discovered }) {
  return (
    <group position={position}>
      <Part position={[0, 0.06, 0]} size={[0.47, 0.1, 0.37]} radius={0.018} material={BLACK_STEEL} />
      <Part position={[0, 0.47, 0]} size={[0.38, 0.76, 0.28]} radius={0.025} material={{ color: '#3c454d', metalness: 0.55, roughness: 0.5 }} />
      <Part position={[0, 0.5, 0.15]} size={[0.31, 0.57, 0.025]} radius={0.008} material={{ color: '#29333c', metalness: 0.4, roughness: 0.6 }} />
      {[0, 1, 2, 3].map((slot) => (
        <Part key={slot} position={[0, 0.3 + slot * 0.037, 0.167]} size={[0.23, 0.013, 0.008]} radius={0.003} material={{ color: '#10171d', roughness: 0.9 }} />
      ))}
      <mesh position={[0.08, 0.68, 0.17]}>
        <circleGeometry args={[0.022, 12]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={discovered ? 0.45 : 1.1} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.56, 0.17]}>
        <planeGeometry args={[0.23, 0.057]} />
        <meshStandardMaterial map={labelTexture('ARENA / SERVICE', '#a4adaf', '#22292d')} roughness={0.75} />
      </mesh>
    </group>
  );
}
