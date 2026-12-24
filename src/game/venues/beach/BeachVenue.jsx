// Sunset Beach: a sun-faded concrete court on the sand by the sea at golden
// hour. Real sunset sky (Poly Haven HDR), rolling waves with foam and sun
// glitter, palm trees in the breeze, a boardwalk with string lights, beach
// houses, a lifeguard tower and umbrellas. The low sun throws long shadows.
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';
import CourtLines from '../shared/CourtLines.jsx';
import { VenueHoops } from '../shared/Hoop.jsx';
import VenueSun from '../shared/VenueSun.jsx';
import BeachProps from './BeachProps.jsx';
import { expandingGrid, sandHeight, symmetricMap, WATER_LEVEL } from './beachTerrain.js';
import Ocean from './Ocean.jsx';
import { addDetailMap, cloneTextureSet, paintSlabCanvas, SkyDome, skyRotationFor, usePbrSet } from './outdoorKit.js';
import PalmTrees from './PalmTrees.jsx';

const BASE = publicUrl('venues/beach');
// Towards the sun: low in the north-west, over the sea (behind the north hoop, a bit left).
const SUN_DIR = [-0.5, 0.29, -0.866];
const SKY_SUN_AZIMUTH = 37.7; // where the sun is in sky_2k.hdr (measured)
const SLAB = [30, 50.4];

export const look = { exposure: 0.85, bloom: 0.32, bloomThreshold: 2.4, vignette: 0.5, contrast: 0.08, saturation: 0.1 };

function makeSandMaterial(pbr) {
  const material = new THREE.MeshStandardMaterial({ ...pbr, color: new THREE.Color(1.32, 1.12, 0.9), roughness: 1 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterLevel = { value: WATER_LEVEL };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSandPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSandPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWaterLevel;\nvarying vec3 vSandPos;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  // break up tiling with a large-scale tone variation
  float macro = texture2D( map, vMapUv * 0.083 ).r * 0.6 + texture2D( map, vMapUv * 0.021 + 0.37 ).g * 0.6;
  diffuseColor.rgb *= 0.72 + 0.5 * macro;
  // wet sand near the water line
  float wet = 1.0 - smoothstep( uWaterLevel + 0.02, uWaterLevel + 0.55, vSandPos.y );
  diffuseColor.rgb *= mix( 1.0, 0.52, wet );`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix( roughnessFactor, 0.22, wet );`);
  };
  material.customProgramCacheKey = () => 'beach-sand-v1';
  return material;
}

function Sand({ quality }) {
  const pbr = usePbrSet({ map: `${BASE}/sand_diff.jpg`, normalMap: `${BASE}/sand_nor.jpg`, roughnessMap: `${BASE}/sand_rough.jpg` }, [1, 1], { normalScale: 1.2 });
  const material = useMemo(() => makeSandMaterial(pbr), [pbr]);
  const geometry = useMemo(() => {
    const seg = quality?.level === 'low' ? 150 : 220;
    return expandingGrid({
      segmentsX: seg,
      segmentsZ: seg,
      mapX: symmetricMap(170, 1900),
      mapZ: symmetricMap(170, 1900),
      height: sandHeight,
      uvScale: 1 / 3.2,
    });
  }, [quality?.level]);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

function CourtSlab({ quality }) {
  const concrete = usePbrSet({ map: `${BASE}/court_diff.jpg`, normalMap: `${BASE}/court_nor.jpg`, roughnessMap: `${BASE}/court_rough.jpg` }, [10, 16.8], { normalScale: 0.9 });
  const sides = useMemo(() => cloneTextureSet(concrete, [10, 0.2]), [concrete]);
  const paint = useMemo(() => paintSlabCanvas({
    slab: SLAB,
    scale: quality?.level === 'low' ? 0.5 : 0.9,
    colors: { margin: '#a35f48', court: '#3d6a86', key: '#a35f48', center: '#a35f48', threeArea: '#456f8a' },
    sandDrift: 0.85,
    fade: 0.22,
    seed: 9,
    dust: '222,201,166',
  }), [quality?.level]);
  const top = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      map: paint,
      normalMap: concrete.normalMap,
      normalScale: concrete.normalScale,
      roughnessMap: concrete.roughnessMap,
      roughness: 0.95,
      envMapIntensity: 0.9,
    });
    return addDetailMap(material, concrete.map, 0.85, 1.85);
  }, [paint, concrete]);
  const side = useMemo(() => new THREE.MeshStandardMaterial({ ...sides, color: '#cfc6b8', roughness: 0.95 }), [sides]);
  useEffect(() => () => { paint.dispose(); top.dispose(); side.dispose(); }, [paint, top, side]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={top} receiveShadow>
        <planeGeometry args={SLAB} />
      </mesh>
      <mesh position={[0, -0.16, 0]} material={side} receiveShadow castShadow>
        <boxGeometry args={[SLAB[0] + 0.02, 0.3, SLAB[1] + 0.02]} />
      </mesh>
    </group>
  );
}

// [x, z, scale, rotation]
const PALMS = [
  [-31, -6, 1, 0.2], [-34, 12, 0.95, 1.4], [-30, 26, 1.1, 2.5], [-44, -24, 1.05, 0.8], [-52, 4, 0.9, 3.1],
  [31, -2, 1, 1.1], [35, 16, 1.08, 2.2], [32, 27, 0.9, 0.4], [45, -22, 1, 1.9], [54, 8, 1.1, 2.9],
  [-16, 40, 0.95, 0.7], [17, 40, 1.05, 1.6], [-62, 30, 1, 0.3], [64, 28, 0.92, 1.3], [-88, 22, 1.1, 2.2],
  [90, 20, 1, 0.9], [-74, -12, 1.05, 1.7], [76, -8, 0.95, 2.6],
];

export default function BeachVenue({ quality, northNetPulseRef, southNetPulseRef }) {
  const planks = usePbrSet({ map: `${BASE}/planks_diff.jpg`, normalMap: `${BASE}/planks_nor.jpg`, roughnessMap: `${BASE}/planks_rough.jpg` }, [1, 1]);
  const fogColor = useMemo(() => new THREE.Color().setRGB(0.62, 0.48, 0.42, THREE.LinearSRGBColorSpace), []);
  const palms = useMemo(() => PALMS.map(([x, z, s, r]) => [x, z, s, r, sandHeight(x, z) - 0.05]), []);
  const rotationY = useMemo(() => skyRotationFor(SKY_SUN_AZIMUTH, SUN_DIR), []);
  return (
    <group>
      <SkyDome url={`${BASE}/sky_2k.hdr`} rotationY={rotationY} clampLuminance={5} environmentIntensity={0.5} backgroundIntensity={0.8} />
      <fogExp2 attach="fog" args={[fogColor, 0.00042]} />
      <VenueSun quality={quality} direction={SUN_DIR} intensity={11} color="#ffc289" softness={quality?.shadowSoftness ?? 2} />

      <Sand quality={quality} />
      <CourtSlab quality={quality} />
      <CourtLines style={{ lines: '#f6f2ea', lineWidth: 6.5, wear: 0.12, seed: 4 }} roughness={0.7} />
      <VenueHoops quality={quality} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} variant="outdoor" net="chain" />

      <Ocean quality={quality} />
      <PalmTrees positions={palms} quality={quality} />
      <BeachProps planks={planks} quality={quality} />
    </group>
  );
}
