// Dielectric rubber/leather and selectively metallic gold, all lit by the arena.
import { useMemo } from 'react';
import { getBasketballTextures, normalizeBallTier } from './ballTextures.js';

const MATERIAL_PROPS = {
  1: { clearcoat: 0.0, grain: 0.008 },
  2: { clearcoat: 0.06, grain: 0.007 },
  3: { clearcoat: 0.1, grain: 0.006 },
  4: { clearcoat: 0.08, grain: 0.007 },
  5: { clearcoat: 0.3, grain: 0.003 },
};

export default function BasketballMesh({ tier = 2, radius = 0.24, highlighted = false }) {
  const safeTier = normalizeBallTier(tier);
  const textures = useMemo(() => getBasketballTextures(safeTier), [safeTier]);
  const props = MATERIAL_PROPS[safeTier];

  return (
    <group>
      <mesh rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <sphereGeometry args={[radius, 48, 32]} />
        <meshPhysicalMaterial
          {...textures}
          bumpScale={radius * props.grain}
          roughness={1}
          metalness={safeTier === 5 ? 1 : 0}
          clearcoat={props.clearcoat}
          clearcoatRoughness={0.18}
          envMapIntensity={1.1}
        />
      </mesh>
      {highlighted && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[radius * 1.18, radius * 1.32, 28]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.65} side={2} />
        </mesh>
      )}
    </group>
  );
}
