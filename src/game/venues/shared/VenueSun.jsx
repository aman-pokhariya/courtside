// The venue's main shadow-casting light (sun outdoors, key light indoors).
//
//   <VenueSun quality={quality} direction={[0.5, 1, 0.35]} intensity={3} color="#ffe2b8" />
//
// How the shadow works
// --------------------
// One shadow map can't be both huge and sharp, so by default (mode="follow")
// the shadow box FOLLOWS THE PLAYER and leans towards where the camera is
// looking. The player's and the ball's shadows are always crisp, and the hoop
// you're attacking is inside the box. The box moves in whole shadow-map texels
// (snapped in the light's own space), so shadow edges never shimmer or crawl.
//
// Limit: things further than about `extent` metres from the player cast no
// shadow from this light. For static scenery with big shadows (stands, walls,
// trees) either keep them within ~12 m of the court, bake a soft shadow into
// their ground texture, or use mode="fixed", which covers a fixed area with
// one box (stable everywhere, slightly softer player shadow).
//
// Props (all optional)
//   direction        points FROM the court TOWARDS the light (low y = long sunset shadows)
//   intensity/color  the light itself
//   extent           half-size of the shadow box in metres (default: from quality, 12..20)
//   softness         blur of the shadow edge, in shadow-map texels (default 2.5)
//   shadowIntensity  0..1, how dark the shadow is (1 = full; lower it only for hazy light)
//   mode             'follow' (default) | 'fixed'
//   bounds           fixed mode: area to cover [minX, maxX, minZ, maxZ] (default court + margins)
//   height           fixed mode: tallest caster to include, metres (default 12)
//   lead             follow mode: how far the box leans towards the view (share of extent, default 0.35)
//   bias/normalBias  acne vs. peter-panning tuning (defaults are scaled to the texel size)
//   castShadow       false = light only
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { live } from '../../state/live.js';

const UP = new THREE.Vector3(0, 1, 0);
const DEFAULT_EXTENT = { low: 10, medium: 12, high: 15, ultra: 19 };
const DEFAULT_BOUNDS = [-17, 17, -28, 28];

// The light camera's own axes (three's camera.lookAt convention): z = towards
// the light, x = up × z, y = z × x.
function lightBasis(towardsLight) {
  const z = towardsLight.clone().normalize();
  const x = new THREE.Vector3().crossVectors(UP, z);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
  x.normalize();
  const y = new THREE.Vector3().crossVectors(z, x).normalize();
  return { x, y, z };
}

export default function VenueSun({
  quality,
  direction = [0.45, 1, 0.3],
  distance = 45,
  intensity = 2.6,
  color = '#fff3e0',
  extent,
  softness = 2.5,
  bias,
  normalBias,
  castShadow = true,
  shadowIntensity = 1,
  mode = 'follow',
  bounds = DEFAULT_BOUNDS,
  height = 12,
  lead = 0.35,
}) {
  const lightRef = useRef(null);
  const camera = useThree((state) => state.camera);
  const target = useMemo(() => new THREE.Object3D(), []);
  const dirKey = direction.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const basis = useMemo(() => lightBasis(new THREE.Vector3(...direction)), [dirKey]);
  const level = quality?.level ?? 'high';
  const mapSize = quality?.shadowMapSize ?? 2048;
  const shadows = Boolean(quality?.shadows) && castShadow;
  const fixed = mode === 'fixed';
  const boundsKey = bounds.join(',');

  // Fixed mode: one light-space box that contains the whole area (and casters up to `height`).
  const fixedBox = useMemo(() => {
    if (!fixed) return null;
    const [minX, maxX, minZ, maxZ] = bounds;
    const center = new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    let minU = Infinity; let maxU = -Infinity; let minV = Infinity; let maxV = -Infinity;
    const corner = new THREE.Vector3();
    for (const x of [minX, maxX]) for (const y of [0, height]) for (const z of [minZ, maxZ]) {
      corner.set(x, y, z).sub(center);
      const u = corner.dot(basis.x);
      const v = corner.dot(basis.y);
      minU = Math.min(minU, u); maxU = Math.max(maxU, u);
      minV = Math.min(minV, v); maxV = Math.max(maxV, v);
    }
    const half = Math.max(maxU - minU, maxV - minV) / 2 + 0.5;
    const shift = basis.x.clone().multiplyScalar((minU + maxU) / 2).addScaledVector(basis.y, (minV + maxV) / 2);
    return { half, center: center.add(shift) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixed, boundsKey, height, basis]);

  const half = fixed ? fixedBox.half : (extent ?? DEFAULT_EXTENT[level] ?? 14);
  const texel = (half * 2) / mapSize;
  // Bias scaled to the texel size: enough to stop acne on the skin and floor,
  // small enough that shadows stay attached to the feet.
  const finalNormalBias = normalBias ?? THREE.MathUtils.clamp(texel * 1.6, 0.012, 0.06);
  const finalBias = bias ?? -0.0002;

  useLayoutEffect(() => {
    const light = lightRef.current;
    if (!light) return;
    light.target = target;
    const cam = light.shadow.camera;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.near = 0.5;
    cam.far = distance * 2 + height;
    cam.updateProjectionMatrix();
    light.shadow.needsUpdate = true;
  }, [target, half, distance, height]);

  // Recreate the shadow map when its size changes (quality switch).
  useEffect(() => {
    const light = lightRef.current;
    if (!light?.shadow) return;
    light.shadow.map?.dispose();
    light.shadow.map = null;
  }, [mapSize]);

  const view = useMemo(() => new THREE.Vector3(), []);
  const lean = useMemo(() => new THREE.Vector3(), []);
  const center = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    const light = lightRef.current;
    if (!light) return;
    if (fixed) {
      center.copy(fixedBox.center);
    } else {
      // Lean the box towards where the camera looks (smoothed), so the area
      // you can see in front of the player is covered.
      camera.getWorldDirection(view);
      view.y = 0;
      if (view.lengthSq() > 1e-6) view.normalize();
      lean.lerp(view, 1 - Math.exp(-Math.min(delta, 0.1) * 3));
      const p = live.player.position;
      center.set((p?.x ?? 0) + lean.x * half * lead, 0, (p?.z ?? 0) + lean.z * half * lead);
    }
    // Snap to whole texels in light space (stops shimmering when the box moves).
    const u = Math.round(center.dot(basis.x) / texel) * texel;
    const v = Math.round(center.dot(basis.y) / texel) * texel;
    const w = center.dot(basis.z);
    center.copy(basis.x).multiplyScalar(u).addScaledVector(basis.y, v).addScaledVector(basis.z, w);
    target.position.copy(center);
    target.updateMatrixWorld();
    light.position.copy(center).addScaledVector(basis.z, distance);
  });

  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={lightRef}
        intensity={intensity}
        color={color}
        castShadow={shadows}
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={finalBias}
        shadow-normalBias={finalNormalBias}
        shadow-radius={softness}
        shadow-intensity={shadowIntensity}
      />
    </>
  );
}
