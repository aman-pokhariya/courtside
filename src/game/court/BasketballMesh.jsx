// The basketball: pebbled leather, black rubber channels, a soft leather sheen
// and a faint clear finish. Lit by the venue's sun and sky, so it looks right
// in every venue. Its pictures come from scripts/pictures/paint-ball.mjs.
import { usePictures } from '../loading/pictures.js';

const PICTURES = { map: 'shared/ball_diff', normalMap: 'shared/ball_nor', roughnessMap: 'shared/ball_rough' };
const BUMPS = [0.75, 0.75];

export default function BasketballMesh({ radius = 0.12 }) {
  const pictures = usePictures(PICTURES);
  return (
    <mesh rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
      <sphereGeometry args={[radius, 64, 40]} />
      <meshPhysicalMaterial
        {...pictures}
        normalScale={BUMPS}
        roughness={1}
        metalness={0}
        clearcoat={0.05}
        clearcoatRoughness={0.35}
        sheen={0.16}
        sheenRoughness={0.55}
        sheenColor="#d9946a"
      />
    </mesh>
  );
}
