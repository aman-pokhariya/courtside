// The basketball: pebbled leather (normal-mapped grain), black rubber
// channels, a soft leather sheen and a faint clear finish. All PBR, lit by
// the venue's sun and sky, so it looks right in every venue.
import { useMemo } from 'react';
import { getBasketballTextures, normalizeBallTier } from './basketballSurface.js';

const MATERIAL_PROPS = {
  1: { clearcoat: 0.0, sheen: 0.12, normal: 0.9 },
  2: { clearcoat: 0.05, sheen: 0.16, normal: 0.75 },
  3: { clearcoat: 0.08, sheen: 0.18, normal: 0.7 },
  4: { clearcoat: 0.08, sheen: 0.18, normal: 0.75 },
  5: { clearcoat: 0.3, sheen: 0.1, normal: 0.45 },
};

export default function BasketballMesh({ tier = 2, radius = 0.24, highlighted = false }) {
  const safeTier = normalizeBallTier(tier);
  const { map, roughnessMap, metalnessMap, normalMap } = useMemo(() => getBasketballTextures(safeTier), [safeTier]);
  const props = MATERIAL_PROPS[safeTier];
  const normalScale = useMemo(() => [props.normal, props.normal], [props.normal]);

  return (
    <group>
      <mesh rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <sphereGeometry args={[radius, 64, 40]} />
        <meshPhysicalMaterial
          map={map}
          roughnessMap={roughnessMap}
          metalnessMap={metalnessMap}
          normalMap={normalMap}
          normalScale={normalScale}
          roughness={1}
          metalness={safeTier === 5 ? 1 : 0}
          clearcoat={props.clearcoat}
          clearcoatRoughness={0.35}
          sheen={props.sheen}
          sheenRoughness={0.55}
          sheenColor="#d9946a"
          envMapIntensity={1}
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
