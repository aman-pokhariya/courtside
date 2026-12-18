// Official NBA-style full-court arena: glossy hardwood, dual hoops + shot clocks, overhead floodlight rig, centerhung jumbotron, stadium tiers, and courtside LED boards.
import { Environment, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getFullCourtTexture, getLedBannerTexture } from './ballTextures.js';
import { getBackboardMarkings, getNetTexture, getShotClockTexture, getWoodSurface } from './arenaTextures.js';
import { COURT_PLAY_AREA, HOOPS } from './courtConfig.js';
import StadiumSeating from './StadiumSeating.jsx';
import { ArenaLightingHardware, ArenaRoofAndWalls } from './ArenaArchitecture.jsx';
import { getArchitecturalTexture } from './arenaArchitectureUtils.jsx';

function NbaHoop({ rim, backboardZ, dirZ, netPulseRef }) {
  const netRef = useRef(null);
  const [hx, hy, hz] = rim;
  const stanchionZ = backboardZ - dirZ * 2.2;
  const markings = useMemo(getBackboardMarkings, []);
  const netTexture = useMemo(getNetTexture, []);
  const clockTexture = useMemo(getShotClockTexture, []);

  useFrame((_, delta) => {
    if (!netRef.current) return;
    if (netPulseRef.current > 0) {
      netPulseRef.current = Math.max(0, netPulseRef.current - delta * 2.1);
      const wave = Math.sin(netPulseRef.current * Math.PI * 4) * 0.22 * netPulseRef.current;
      netRef.current.scale.set(1 + wave, 1 - wave * 0.45, 1 + wave);
      netRef.current.rotation.z = wave * 0.28;
    } else {
      netRef.current.scale.set(1, 1, 1);
      netRef.current.rotation.z = 0;
    }
  });

  return (
    <group>
      {/* Hydraulic NBA stanchion base placed behind the baseline (off-court) */}
      <mesh position={[0, 0.58, stanchionZ - dirZ * 0.65]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 1.16, 1.9]} />
        <meshStandardMaterial color="#0f172a" roughness={0.65} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.58, stanchionZ + dirZ * 0.32]} castShadow>
        <boxGeometry args={[1.18, 1.16, 0.14]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.5} />
      </mesh>

      {/* Angled support mast */}
      <mesh position={[0, 2.05, stanchionZ]} rotation={[dirZ * 0.25, 0, 0]} castShadow>
        <boxGeometry args={[0.38, 2.6, 0.38]} />
        <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.4} />
      </mesh>

      {/* Horizontal extension boom */}
      <mesh position={[0, 3.35, (stanchionZ + backboardZ) / 2]} castShadow>
        <boxGeometry args={[0.3, 0.28, Math.abs(stanchionZ - backboardZ) + 0.15]} />
        <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
      </mesh>

      {/* Tempered glass backboard + frame + bottom safety padding */}
      <mesh position={[0, 3.48, backboardZ]}>
        <boxGeometry args={[2.3, 1.38, 0.06]} />
        <meshPhysicalMaterial color="#f3faf8" roughness={0.07} metalness={0} transmission={0.94} thickness={0.06} ior={1.5} envMapIntensity={1.3} />
      </mesh>
      <mesh position={[0, 2.81, backboardZ]} castShadow>
        <boxGeometry args={[2.34, 0.1, 0.1]} />
        <meshStandardMaterial color="#0f172a" roughness={0.8} />
      </mesh>
      <mesh position={[0, 3.48, backboardZ + dirZ * 0.034]} rotation={[0, dirZ < 0 ? Math.PI : 0, 0]}>
        <planeGeometry args={[2.3, 1.38]} />
        <meshStandardMaterial map={markings} transparent alphaTest={0.3} depthWrite={false} side={THREE.DoubleSide} roughness={0.55} />
      </mesh>
      {[-1.16, 1.16].map((x) => (
        <mesh key={x} position={[x, 3.48, backboardZ]} castShadow>
          <boxGeometry args={[0.035, 1.4, 0.09]} />
          <meshStandardMaterial color="#8c979e" metalness={0.8} roughness={0.28} />
        </mesh>
      ))}

      {/* Shot clock mounted above backboard */}
      <mesh position={[0, 4.46, backboardZ]} castShadow>
        <boxGeometry args={[0.78, 0.44, 0.28]} />
        <meshStandardMaterial color="#090d16" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 4.46, backboardZ + dirZ * 0.15]} rotation={[0, dirZ < 0 ? Math.PI : 0, 0]}>
        <planeGeometry args={[0.64, 0.3]} />
        <meshBasicMaterial map={clockTexture} toneMapped={false} />
      </mesh>

      {/* Breakaway rim + mount */}
      <mesh position={[hx, hy, hz]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <torusGeometry args={[0.42, 0.032, 12, 32]} />
        <meshStandardMaterial color="#ea580c" roughness={0.3} metalness={0.45} />
      </mesh>
      <mesh position={[0, hy, backboardZ + dirZ * 0.22]}>
        <boxGeometry args={[0.18, 0.1, 0.36]} />
        <meshStandardMaterial color="#ea580c" />
      </mesh>

      {/* Animated braided net */}
      <group ref={netRef} position={[hx, hy - 0.035, hz]}>
        <mesh position={[0, -0.28, 0]}>
          <cylinderGeometry args={[0.39, 0.22, 0.56, 48, 8, true]} />
          <meshStandardMaterial map={netTexture} alphaTest={0.4} alphaToCoverage side={THREE.DoubleSide} roughness={0.95} />
        </mesh>
      </group>

      {/* Dedicated hoop rim spotlight */}
      <pointLight position={[0, 4.8, hz + dirZ * 1.4]} intensity={5.5} distance={13} color="#fff1d6" />
    </group>
  );
}

function ArenaOverheadRig({ isDay, scoreboardTexture }) {
  return (
    <group>
      {/* Centerhung 4-sided NBA Jumbotron above center court */}
      <group position={[0, 11.2, 0]}>
        <mesh castShadow>
          <boxGeometry args={[5.4, 2.7, 5.4]} />
          <meshStandardMaterial color="#0b1120" metalness={0.7} roughness={0.3} />
        </mesh>
        {[
          [0, 0, 2.72, 0],
          [0, 0, -2.72, Math.PI],
          [2.72, 0, 0, Math.PI / 2],
          [-2.72, 0, 0, -Math.PI / 2],
        ].map(([x, y, z, ry], i) => (
          <mesh key={i} position={[x, y, z]} rotation={[0, ry, 0]}>
            <planeGeometry args={[4.7, 2.1]} />
            <meshBasicMaterial map={scoreboardTexture} toneMapped={false} />
          </mesh>
        ))}
        {[-2.2, 2.2].map((cx) =>
          [-2.2, 2.2].map((cz) => (
            <mesh key={`${cx}-${cz}`} position={[cx, 4.65, cz]}>
              <cylinderGeometry args={[0.022, 0.022, 6.7, 8]} />
              <meshStandardMaterial color="#475569" metalness={0.8} />
            </mesh>
          )),
        )}
      </group>

      <ArenaLightingHardware isDay={isDay} />
      {/* A few broad lights keep the floor lit without twelve point-light passes. */}
      {[-12, 12].map((z) => (
        <spotLight key={z} position={[0, 13, z]} angle={1.05} penumbra={0.65} intensity={isDay ? 155 : 185} decay={2} distance={45} color="#fff3df" />
      ))}
    </group>
  );
}

export default function CourtArena({ isDay, northNetPulseRef, southNetPulseRef, scoreboardTexture }) {
  const floorTexture = useMemo(() => getFullCourtTexture(isDay), [isDay]);
  const ledTexture = useMemo(() => getLedBannerTexture(), []);
  const woodSurface = useMemo(getWoodSurface, []);
  const concourseSurface = useMemo(() => getArchitecturalTexture('concrete'), []);

  return (
    <group>
      <color attach="background" args={[isDay ? '#303b49' : '#080d16']} />
      <fog attach="fog" args={[isDay ? '#303b49' : '#080d16', 44, 100]} />

      <Environment key={isDay ? 'day' : 'night'} resolution={256} frames={1} environmentIntensity={isDay ? 0.8 : 0.65}>
        <mesh scale={80}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshBasicMaterial color={isDay ? '#404a59' : '#18212d'} side={THREE.BackSide} />
        </mesh>
        {[-14, 0, 14].map((z) => (
          <Lightformer key={z} form="rect" position={[0, 15.1, z]} rotation={[Math.PI / 2, 0, 0]} scale={[20, 1.4, 1]} intensity={5} color="#fff2de" />
        ))}
        {[-1, 1].map((side) => (
          <Lightformer key={side} form="rect" position={[side * 16, 5, 0]} target={[0, 2, 0]} scale={[24, 2, 1]} intensity={1.5} color={side < 0 ? '#b8d6fa' : '#f7c47b'} />
        ))}
      </Environment>

      <hemisphereLight args={['#c9d8eb', '#57412c', isDay ? 0.55 : 0.35]} />
      <directionalLight
        position={[14, 24, 12]}
        intensity={isDay ? 2.3 : 1.9}
        color="#fff9ed"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-camera-near={1}
        shadow-camera-far={80}
        shadow-normalBias={0.025}
        shadow-bias={-0.0001}
      />

      {/* Outer courtside NBA apron */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.015, 0]} receiveShadow>
        <planeGeometry args={[32.5, 52.5]} />
        <meshStandardMaterial color={isDay ? '#1e293b' : '#0c1526'} roughness={0.76} bumpMap={concourseSurface} bumpScale={0.0025} />
      </mesh>

      {/* Extended arena floor beyond stands */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow>
        <planeGeometry args={[90, 110]} />
        <meshStandardMaterial color={isDay ? '#5e676d' : '#252c33'} roughness={0.95} bumpMap={concourseSurface} bumpScale={0.008} />
      </mesh>

      {/* Regulation Full Hardwood Court (22 x 42) with glossy NBA clearcoat reflection */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[COURT_PLAY_AREA.halfW * 2, COURT_PLAY_AREA.halfL * 2]} />
        <meshPhysicalMaterial
          map={floorTexture}
          {...woodSurface}
          bumpScale={0.0008}
          roughness={0.3}
          metalness={0}
          clearcoat={0.78}
          clearcoatRoughness={0.23}
        />
      </mesh>

      {/* North & South Regulation NBA Hoops */}
      <NbaHoop {...HOOPS[0]} netPulseRef={northNetPulseRef} />
      <NbaHoop {...HOOPS[1]} netPulseRef={southNetPulseRef} />

      <ArenaOverheadRig isDay={isDay} scoreboardTexture={scoreboardTexture} />

      <ArenaRoofAndWalls />

      <StadiumSeating position={[-16.4, 0, 0]} rotationY={Math.PI / 2} width={52} section="101" ledTexture={ledTexture} />
      <StadiumSeating position={[16.4, 0, 0]} rotationY={-Math.PI / 2} width={52} section="103" ledTexture={ledTexture} />
      <StadiumSeating position={[0, 0, -26.4]} rotationY={0} width={32} section="102" ledTexture={ledTexture} />
      <StadiumSeating position={[0, 0, 26.4]} rotationY={Math.PI} width={32} section="104" ledTexture={ledTexture} />
    </group>
  );
}
