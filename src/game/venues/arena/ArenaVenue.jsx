// Legends Arena: the official NBA-style arena, as it looks on a night-game
// broadcast. Bright, evenly lit varnished maple under a ring of LED boards,
// two tiers of (dimmer) stands full of people, a centre-hung jumbotron showing
// the live score, courtside seats and the scorer's table.
//
// Lighting: strips of light for reflections, broad overhead spots for the
// floor, and ONE shadow-casting key light from almost straight above (shared
// VenueSun), so the player's shadow is crisp and sits right under them like on
// TV.
import { Environment, Lightformer } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import { ArenaRoofAndWalls } from '../../court/ArenaArchitecture.jsx';
import { getLedBannerTexture } from '../../court/ballTextures.js';
import { HOOPS } from '../../court/courtConfig.js';
import { ScorerPressTable } from '../../court/CourtsideFurniture.jsx';
import StadiumSeating from '../../court/StadiumSeating.jsx';
import Crowd from '../../crowd/Crowd.jsx';
import LegendBanners from '../../graphics/LegendBanners.jsx';
import Hoop from '../shared/Hoop.jsx';
import VenueSun from '../shared/VenueSun.jsx';
import { ArenaOverheadRig, useArenaEvents } from './arenaRig.jsx';
import HardwoodFloor from './HardwoodFloor.jsx';
import UpperBowl from './UpperBowl.jsx';

export const look = { exposure: 1.02, bloom: 0.5, vignette: 0.5, contrast: 0.08, saturation: -0.05 };

const BACKGROUND = '#05070a';
const HOME_COLOURS = ['#1b2f5c', '#c79a2b']; // what the fans wear

// Team colours of the home floor (generic, not a real franchise).
const FLOOR_PAINT = {
  woodFilter: 'brightness(1.32) saturate(0.78) sepia(0.12) contrast(1.02)',
  apron: '#101c33',
  apronAlpha: 0.94,
  key: '#16294d',
  keyAlpha: 0.9,
  center: '#16294d',
  arcStain: 'rgba(110, 58, 18, 0.11)',
  logo: 'LEGENDS',
  logoSize: 66,
  logoColor: '#f4f1e8',
  logoOutline: '#c9a227',
  logoRing: '#c9a227',
  logoSub: 'COURTSIDE · EST. 2026',
  wordmarks: ['LEGENDS ARENA', 'LEGENDS ARENA'],
  wordColor: 'rgba(244, 241, 232, 0.88)',
  apronWidthM: 4.2,
  baselineWord: 'COURTSIDE',
  seed: 23,
};

// One row of courtside "floor seats" along a sideline, with fans in them.
function FloorSeats({ x, side, crowd }) {
  const seats = useMemo(() => {
    const list = [];
    for (let z = -11.5; z <= 11.5; z += 0.62) {
      if (Math.abs(z) < 2.4) continue; // the scorer's table / benches gap
      list.push({ position: [0, 0.47, z] });
    }
    return list;
  }, []);
  const people = useMemo(() => seats.map(({ position: [, y, z] }) => ({ position: [z, y, 0] })), [seats]);
  const chairGeometry = useMemo(() => {
    const g = new THREE.BoxGeometry(0.5, 0.08, 0.5);
    g.translate(0, 0.45, 0);
    const back = new THREE.BoxGeometry(0.5, 0.55, 0.06);
    back.translate(0, 0.75, -0.25);
    return { seat: g, back };
  }, []);
  return (
    <group position={[x, 0, 0]} rotation={[0, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
      <ChairRow seats={seats} geometry={chairGeometry.seat} />
      <ChairRow seats={seats} geometry={chairGeometry.back} />
      <Crowd {...crowd} seats={people} density={0.85} seed={side < 0 ? 41 : 42} brightness={0.9} />
    </group>
  );
}

function ChairRow({ seats, geometry }) {
  const matrices = useMemo(() => seats.map((s) => new THREE.Matrix4().makeTranslation(s.position[2], 0, 0)), [seats]);
  return (
    <instancedMesh
      args={[geometry, undefined, matrices.length]}
      ref={(mesh) => {
        if (!mesh) return;
        matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.instanceMatrix.needsUpdate = true;
      }}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial color="#121418" roughness={0.55} metalness={0.2} />
    </instancedMesh>
  );
}

export default function ArenaVenue({ level, quality, northNetPulseRef, southNetPulseRef, scoreboardTexture }) {
  useArenaEvents();
  const ledTexture = useMemo(() => getLedBannerTexture(), []);
  const crowd = useMemo(() => ({ density: quality.crowdDensity, level, team: HOME_COLOURS, fans: 0.36 }), [quality.crowdDensity, level]);
  const phones = quality.level === 'ultra';

  return (
    <group>
      <color attach="background" args={[BACKGROUND]} />
      <fog attach="fog" args={[BACKGROUND, 48, 115]} />

      {/* Reflections: the real arena photo + bright light strips overhead */}
      <Environment resolution={256} frames={1} environmentIntensity={0.6}>
        {[-14, 0, 14].map((z) => (
          <Lightformer key={z} form="rect" position={[0, 15.1, z]} rotation={[Math.PI / 2, 0, 0]} scale={[20, 1.4, 1]} intensity={5} color="#fff2de" />
        ))}
        {[-1, 1].map((side) => (
          <Lightformer key={side} form="rect" position={[side * 18, 9.5, 0]} target={[0, 2, 0]} scale={[44, 0.7, 1]} intensity={1.6} color="#ffffff" />
        ))}
      </Environment>

      <hemisphereLight args={['#d9e3f2', '#3a2b1c', 0.2]} />
      <VenueSun quality={quality} direction={[0.2, 1, 0.12]} intensity={1.65} color="#fff6ea" softness={3.5} shadowIntensity={0.9} />

      <HardwoodFloor quality={quality} size={[33, 53]} paint={FLOOR_PAINT} lines={{ lines: '#f6f3ea', lineWidth: 6 }} />

      <Hoop hoop={HOOPS[0]} netPulseRef={northNetPulseRef} quality={quality} variant="arena" net="nylon" />
      <Hoop hoop={HOOPS[1]} netPulseRef={southNetPulseRef} quality={quality} variant="arena" net="nylon" />

      <ArenaOverheadRig isDay={false} scoreboardTexture={scoreboardTexture} quality={quality} />
      <ArenaRoofAndWalls />
      <LegendBanners />

      {/* Lower bowl */}
      <StadiumSeating position={[-16.4, 0, 0]} rotationY={Math.PI / 2} width={52} section="101" ledTexture={ledTexture} crowd={crowd} seed={1} phoneFlashes={phones} />
      <StadiumSeating position={[16.4, 0, 0]} rotationY={-Math.PI / 2} width={52} section="103" ledTexture={ledTexture} crowd={crowd} seed={2} phoneFlashes={phones} />
      <StadiumSeating position={[0, 0, -26.4]} rotationY={0} width={32} section="102" ledTexture={ledTexture} crowd={crowd} seed={3} phoneFlashes={phones} />
      <StadiumSeating position={[0, 0, 26.4]} rotationY={Math.PI} width={32} section="104" ledTexture={ledTexture} crowd={crowd} seed={4} phoneFlashes={phones} />

      {/* Upper deck (skipped on Low) */}
      {level !== 'low' && <UpperBowl ledTexture={ledTexture} crowd={crowd} phoneFlashes={phones} />}

      {/* Courtside */}
      <ScorerPressTable position={[-15.35, 0, 0]} scoreboardTexture={scoreboardTexture} />
      <FloorSeats x={-15.25} side={-1} crowd={crowd} />
      <FloorSeats x={15.25} side={1} crowd={crowd} />
    </group>
  );
}
