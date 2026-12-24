// Gully Court: an evening game in a chowk of an old Indian neighbourhood.
// Faded pastel buildings with overhanging upper floors, shop shutters and
// Hindi/English sign boards, balconies with tulsi pots and drying clothes,
// water tanks on the roofs, a tangle of electric wires, festive bulb strings,
// an auto-rickshaw, scooters, a chai stall and a chalk wicket on the wall.
// The court is cracked concrete with hand-painted, faded lines.
//
// Sky + lighting: "sunset_jhbcentral" HDRI (Poly Haven, CC0), rotated so its
// low sun comes down the square from the south-west, matching the sun light.
// Buildings that get between the camera and your player dissolve.
import { useTexture } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';
import CourtLines from '../shared/CourtLines.jsx';
import { VenueHoops } from '../shared/Hoop.jsx';
import VenueEnvironment from '../shared/VenueEnvironment.jsx';
import VenueSun from '../shared/VenueSun.jsx';
import { buildGully } from './gullyScene.js';
import { getChalkWicketTexture, getPuddleTexture, getSignAtlas } from './gullyTextures.js';
import { configureTexture, createFadeUniform, patchStreetMaterial, useOccluderFade, worldUV } from './streetKit.js';

export const look = { exposure: 1.0, bloom: 0.55, contrast: 0.06, saturation: 0.06 };

const BASE = publicUrl('venues/gully/');
// Sun: low (21°) from the south-west, down the square. The HDRI's own sun
// (u = 0.611, 7.7° up) is spun to the same compass direction.
const SUN_DIR = [-0.45, 0.36, 0.82];
const HDRI_ROTATION = -1.377;
const FOG = '#d4b8a3';

function useGullyMaterials(fade) {
  const tex = useTexture({
    plasterMap: `${BASE}painted_plaster_wall_diff_1k.jpg`,
    plasterNormal: `${BASE}painted_plaster_wall_nor_gl_1k.jpg`,
    plasterRough: `${BASE}painted_plaster_wall_rough_1k.jpg`,
    concreteMap: `${BASE}cracked_concrete_diff_1k.jpg`,
    concreteNormal: `${BASE}cracked_concrete_nor_gl_1k.jpg`,
    concreteRough: `${BASE}cracked_concrete_rough_1k.jpg`,
    shutterMap: `${BASE}rusted_shutter_diff_1k.jpg`,
    shutterNormal: `${BASE}rusted_shutter_nor_gl_1k.jpg`,
  });
  return useMemo(() => {
    for (const [key, t] of Object.entries(tex)) configureTexture(t, { srgb: key.endsWith('Map') });
    const signs = getSignAtlas();
    const std = (params, grime = 0) => patchStreetMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, ...params }), { fade, grime });
    const materials = {
      plaster: std({ map: tex.plasterMap, normalMap: tex.plasterNormal, roughnessMap: tex.plasterRough, roughness: 1, normalScale: new THREE.Vector2(0.8, 0.8) }, 1),
      ground: std({ map: tex.concreteMap, normalMap: tex.concreteNormal, roughnessMap: tex.concreteRough, roughness: 1, normalScale: new THREE.Vector2(0.55, 0.55) }, 0),
      concrete: std({ map: tex.concreteMap, normalMap: tex.concreteNormal, roughnessMap: tex.concreteRough, roughness: 1 }, 0.6),
      shutter: std({ map: tex.shutterMap, normalMap: tex.shutterNormal, roughness: 0.62, metalness: 0.35 }, 0.5),
      metal: std({ roughness: 0.55, metalness: 0.45 }),
      paint: std({ roughness: 0.32, metalness: 0.2 }),
      plastic: std({ roughness: 0.62, metalness: 0 }),
      wood: std({ roughness: 0.82, metalness: 0 }),
      fabric: std({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide }),
      cable: std({ roughness: 0.6, metalness: 0 }),
      interior: std({ roughness: 0.9, emissive: new THREE.Color('#6b6250'), emissiveIntensity: 0.55 }),
      glass: std({ roughness: 0.07, metalness: 0.15, envMapIntensity: 1.3 }),
      glassLit: std({ roughness: 0.2, metalness: 0, emissive: new THREE.Color('#ffc983'), emissiveIntensity: 1.25 }),
      sign: patchStreetMaterial(new THREE.MeshStandardMaterial({ map: signs, roughness: 0.5, metalness: 0.05, emissive: new THREE.Color('#ffffff'), emissiveMap: signs, emissiveIntensity: 0.12 }), { fade }),
      emissive: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    };
    return { materials, tex };
  }, [tex, fade]);
}

// Soft darkening where the walls meet the ground (cheap "ambient occlusion").
function getWallShadeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(canvas);
}

function WallShade() {
  const alpha = useMemo(getWallShadeTexture, []);
  // [x, z, length, rotationY] — the strip starts at the wall and fades out over 3 m
  const strips = [
    [-19.75, 0, 68, Math.PI / 2], [19.75, 0, 68, -Math.PI / 2],
    [-13, -32.75, 16, 0], [13, -32.75, 16, 0], [-13, 32.75, 16, Math.PI], [13, 32.75, 16, Math.PI],
    [-3.8, -79, 70, Math.PI / 2], [3.8, -79, 70, -Math.PI / 2], [-3.8, 79, 70, Math.PI / 2], [3.8, 79, 70, -Math.PI / 2],
  ];
  return (
    <group>
      {strips.map(([x, z, length, ry]) => (
        <mesh key={`${x},${z}`} position={[x, 0.012, z]} rotation={[-Math.PI / 2, 0, ry]} renderOrder={2}>
          <planeGeometry args={[length, 3.2]} />
          <meshBasicMaterial color="#000000" alphaMap={alpha} transparent opacity={0.42} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Puddles() {
  const spots = [[-8.5, -3.2, 3.2, 2.1, 1], [6.4, 14.2, 2.4, 1.6, 2], [-12.2, 19.5, 4.2, 2.4, 3], [12.8, -19.4, 3.0, 2.0, 4], [1.5, -40, 4.5, 3.0, 5], [17.6, 4.5, 2.4, 1.6, 6]];
  return (
    <group>
      {spots.map(([x, z, w, d, seed]) => (
        <mesh key={seed} position={[x, 0.007, z]} rotation={[-Math.PI / 2, 0, seed * 0.7]} renderOrder={3}>
          <planeGeometry args={[w, d]} />
          <meshStandardMaterial color="#2a2622" alphaMap={getPuddleTexture(seed)} transparent opacity={0.85} roughness={0.06} metalness={0} envMapIntensity={1.4} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function Ground({ material }) {
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(90, 240, 1, 1);
    g.rotateX(-Math.PI / 2);
    worldUV(g, 3.4);
    const count = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1.0), 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

export default function GullyVenue({ quality, northNetPulseRef, southNetPulseRef }) {
  const fade = useMemo(createFadeUniform, []);
  const { materials } = useGullyMaterials(fade);
  const scene = useMemo(buildGully, []);
  useOccluderFade(fade, scene.boxes);
  const chalk = useMemo(getChalkWicketTexture, []);

  useEffect(() => () => {
    Object.values(scene.geometries).forEach((g) => g.dispose());
  }, [scene]);
  useEffect(() => () => {
    Object.values(materials).forEach((m) => m.dispose());
  }, [materials]);

  return (
    <group>
      <fog attach="fog" args={[FOG, 55, 210]} />
      <VenueEnvironment
        files={`${BASE}sunset_jhbcentral_1k.hdr`}
        background
        environmentIntensity={0.62}
        backgroundIntensity={0.92}
        backgroundBlurriness={0.02}
        rotationY={HDRI_ROTATION}
      />
      <VenueSun quality={quality} direction={SUN_DIR} intensity={3.1} color="#ffb36b" softness={2.2} />
      <hemisphereLight args={['#ffd2b0', '#4a3a30', 0.18]} />
      {scene.lights.map((light, i) => (
        <pointLight key={i} position={light.position} color={light.color} intensity={light.intensity} distance={light.distance} decay={2} />
      ))}

      <Ground material={materials.ground} />
      <CourtLines style={{ lines: '#ece5d3', lineWidth: 6.5, wear: 0.62, seed: 21 }} roughness={0.82} />
      <WallShade />
      <Puddles />
      <VenueHoops quality={quality} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} variant="street" net="chain" />

      {Object.entries(scene.geometries).map(([key, geometry]) => (
        <mesh key={key} geometry={geometry} material={materials[key] ?? materials.plastic} receiveShadow={key !== 'emissive'} />
      ))}

      {/* chalk wicket on the low wall at the south-west corner */}
      <mesh position={[-11, 0.88, 32.385]} rotation={[0, Math.PI, 0]} renderOrder={2}>
        <planeGeometry args={[1.7, 1.7]} />
        <meshStandardMaterial map={chalk} transparent depthWrite={false} roughness={0.95} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}
