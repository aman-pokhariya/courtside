// A hoop: backboard, rim, net and whatever holds them up. Shared by every
// venue, so all of them use the same rim position (gameplay depends on it).
//
//   <Hoop hoop={HOOPS[0]} netPulseRef={ref} quality={quality} variant="outdoor" net="chain" />
//   <VenueHoops quality={quality} northNetPulseRef={a} southNetPulseRef={b} variant="street" net="torn" />
//
// variant  'arena'    glass board on a padded stanchion with LED edge lights and a clock (NBA)
//          'gym'      glass board hung from a steel ceiling truss (school gym)
//          'outdoor'  painted steel board on a gooseneck steel pole (parks, beach, rooftop)
//          'street'   battered, rusty board on a rusty pole (gully, neon)
// net      'nylon' | 'chain' (steel links that swing and rattle) | 'torn' | 'none'
//
// Optional look props (all have sensible defaults per variant):
//   board        'glass' | 'acrylic' | 'steel' | 'rusty'
//   boardColor   paint colour of steel/rusty boards        e.g. '#f1efe9'
//   lineColor    border + shooter's square colour          e.g. '#d6461f'
//   padColor     padding under the board / on the stanchion or pole
//   poleColor    stanchion / pole / truss colour
//   rimColor     rim paint
//   mountHeight  gym: height of the ceiling the truss hangs from (default 8.6)
//   wind         0..1 how much the net sways when idle (outdoor default 0.5)
//
// Fixed for gameplay (never change): rim centre `hoop.rim`, rim radius 0.42,
// board plane at `hoop.backboardZ`, board 2.3 x 1.38 m centred 3.48 m up.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { arenaPulse } from '../../graphics/arenaPulse.js';
import { gameEvents } from '../../state/events.js';
import { getBackboardMarkings, getHoopClock } from '../../court/arenaTextures.js';
import { HOOPS } from '../../court/courtConfig.js';
import { hoopObstacles } from '../../court/obstacles.js';
import { live } from '../../state/live.js';
import {
  getChainLinkGeometry,
  getChainLinkMatrices,
  getClearBoardMarkings,
  getRopeNetGeometry,
  getRustTexture,
  getRustyBoardTextures,
  getSteelBoardTextures,
} from './hoopParts.js';

const LED_IDLE = new THREE.Color('#ff7a1a');
const LED_RED = new THREE.Color('#ff1508').multiplyScalar(6);
const RED_MS = 1500; // the edge of the board is red when the time is up
const BOARD_W = 2.3;
const BOARD_H = 1.38;
const BOARD_Y = 3.48;
const BOARD_T = 0.05;

const DEFAULTS = {
  arena: { board: 'glass', padColor: '#123a8a', poleColor: '#1b2434', rimColor: '#ff5a0a', lineColor: '#f8faf8', wind: 0 },
  gym: { board: 'glass', padColor: '#1d3a78', poleColor: '#2c3038', rimColor: '#ff5a0a', lineColor: '#f8faf8', wind: 0 },
  outdoor: { board: 'steel', padColor: null, poleColor: '#2f3b35', rimColor: '#e0521e', lineColor: '#d6461f', boardColor: '#f1efe9', wind: 0.5 },
  street: { board: 'rusty', padColor: null, poleColor: '#6d5444', rimColor: '#b0532a', lineColor: '#2b2b2b', boardColor: '#dcd6c8', wind: 0.7 },
};

// ---------- Small helpers ----------

// A box between two points (for braces and struts).
function Beam({ from, to, size = 0.08, material, round = false }) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return { position: a.add(b).multiplyScalar(0.5), quaternion: q, length: len };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from.join(','), to.join(',')]);
  return (
    <mesh position={position} quaternion={quaternion} material={material} castShadow receiveShadow>
      {round ? <cylinderGeometry args={[size, size, length, 14]} /> : <boxGeometry args={[size, length, size]} />}
    </mesh>
  );
}

// ---------- Supports ----------

function ArenaSupport({ id, backboardZ, dirZ, hz, padColor, poleColor, ledMaterial, rimLightRef }) {
  const stanchionZ = backboardZ - dirZ * 2.2;
  const facing = dirZ < 0 ? Math.PI : 0;
  const clock = useMemo(getHoopClock, []);
  useFrame(() => clock.show(live.clock));
  return (
    <group>
      {/* Hydraulic stanchion base behind the baseline, with padding */}
      <mesh position={[0, 0.58, stanchionZ - dirZ * 0.65]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 1.16, 1.9]} />
        <meshStandardMaterial color="#0d1424" roughness={0.55} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.58, stanchionZ + dirZ * 0.32]} castShadow receiveShadow>
        <boxGeometry args={[1.22, 1.18, 0.16]} />
        <meshStandardMaterial color={padColor} roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.58, stanchionZ + dirZ * 0.405]} rotation={[0, facing, 0]}>
        <planeGeometry args={[1.0, 0.24]} />
        <meshStandardMaterial color="#ffb703" roughness={0.6} />
      </mesh>

      {/* Angled support mast + extension boom */}
      <mesh position={[0, 2.05, stanchionZ]} rotation={[dirZ * 0.25, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.38, 2.6, 0.38]} />
        <meshStandardMaterial color={poleColor} metalness={0.55} roughness={0.38} />
      </mesh>
      <mesh position={[0, 3.35, (stanchionZ + backboardZ) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.3, 0.28, Math.abs(stanchionZ - backboardZ) + 0.15]} />
        <meshStandardMaterial color="#2c3646" metalness={0.65} roughness={0.32} />
      </mesh>

      {/* LED edge strip around the glass: glows, then flashes on a make */}
      <group position={[0, BOARD_Y, backboardZ + dirZ * 0.03]}>
        {[[0, 0.7, 2.34, 0.035], [0, -0.7, 2.34, 0.035], [-1.17, 0, 0.035, 1.43], [1.17, 0, 0.035, 1.43]].map(([x, y, w, h]) => (
          <mesh key={`${x}:${y}`} position={[x, y, 0]} material={ledMaterial}>
            <boxGeometry args={[w, h, 0.03]} />
          </mesh>
        ))}
      </group>

      {/* Shot clock above the backboard */}
      <mesh position={[0, 4.46, backboardZ]} castShadow>
        <boxGeometry args={[0.78, 0.44, 0.28]} />
        <meshStandardMaterial color="#090d16" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 4.46, backboardZ + dirZ * 0.15]} rotation={[0, facing, 0]}>
        <planeGeometry args={[0.64, 0.3]} />
        <meshBasicMaterial map={clock.texture} color={[1.6, 1.6, 1.6]} toneMapped={false} />
      </mesh>

      {/* Rim light so the hoop always reads against the dark stands */}
      <pointLight ref={rimLightRef} position={[0, 4.8, hz + dirZ * 1.4]} intensity={5} distance={13} color="#fff1d6" decay={2} name={`rim-light-${id}`} />
    </group>
  );
}

function GymSupport({ backboardZ, dirZ, poleColor, mountHeight }) {
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: poleColor, metalness: 0.45, roughness: 0.42 }), [poleColor]);
  useEffect(() => () => material.dispose(), [material]);
  const zFront = backboardZ - dirZ * 0.12;
  const zBack = backboardZ - dirZ * 2.6;
  const top = mountHeight;
  return (
    <group>
      {[-0.62, 0.62].map((x) => (
        <group key={x}>
          <Beam from={[x, BOARD_Y + BOARD_H / 2 - 0.1, zFront]} to={[x, top, zFront]} size={0.09} material={material} />
          <Beam from={[x, 3.15, zFront]} to={[x, top, zBack]} size={0.075} material={material} />
        </group>
      ))}
      <Beam from={[-0.8, 3.15, zFront]} to={[0.8, 3.15, zFront]} size={0.08} material={material} />
      <Beam from={[-0.8, 4.05, zFront]} to={[0.8, 4.05, zFront]} size={0.08} material={material} />
      <Beam from={[-1.3, top, zFront]} to={[1.3, top, zFront]} size={0.14} material={material} />
      <Beam from={[-1.3, top, zBack]} to={[1.3, top, zBack]} size={0.14} material={material} />
    </group>
  );
}

function PoleSupport({ backboardZ, dirZ, poleColor, padColor, street }) {
  const rust = useMemo(() => (street ? getRustTexture() : null), [street]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: street ? '#a58a76' : poleColor,
    map: rust,
    metalness: street ? 0.35 : 0.3,
    roughness: street ? 0.78 : 0.48,
  }), [poleColor, rust, street]);
  useEffect(() => () => material.dispose(), [material]);
  const poleZ = backboardZ - dirZ * 1.25;
  const boardBack = backboardZ - dirZ * (BOARD_T / 2 + 0.03);
  const neck = useMemo(() => {
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, 2.9, poleZ),
      new THREE.Vector3(0, 3.78, poleZ),
      new THREE.Vector3(0, 3.82, poleZ + dirZ * 0.45),
      new THREE.Vector3(0, 3.62, boardBack),
    );
    return new THREE.TubeGeometry(curve, 24, street ? 0.055 : 0.065, 12, false);
  }, [poleZ, dirZ, boardBack, street]);
  useEffect(() => () => neck.dispose(), [neck]);
  return (
    <group>
      {/* Concrete footing */}
      <mesh position={[0, 0.03, poleZ]} receiveShadow castShadow>
        <cylinderGeometry args={[0.24, 0.27, 0.06, 20]} />
        <meshStandardMaterial color="#8d8a84" roughness={0.95} />
      </mesh>
      {/* The pole: round powder-coated steel, or a square rusty tube on the street */}
      <mesh position={[0, 1.5, poleZ]} material={material} castShadow receiveShadow>
        {street ? <boxGeometry args={[0.13, 3.0, 0.13]} /> : <cylinderGeometry args={[0.085, 0.09, 3.0, 20]} />}
      </mesh>
      <mesh position={[0, 3.0, poleZ]} material={material} castShadow>
        {street ? <boxGeometry args={[0.15, 0.06, 0.15]} /> : <sphereGeometry args={[0.09, 16, 10]} />}
      </mesh>
      {/* Gooseneck arm and a lower brace to the board's mounting plate */}
      <mesh geometry={neck} material={material} castShadow receiveShadow />
      <Beam from={[0, 2.45, poleZ]} to={[0, 3.08, boardBack]} size={street ? 0.045 : 0.05} material={material} round={!street} />
      <mesh position={[0, 3.36, boardBack - dirZ * 0.01]} material={material} castShadow>
        <boxGeometry args={[0.7, 0.62, 0.03]} />
      </mesh>
      {padColor && (
        <mesh position={[0, 1.05, poleZ]} castShadow receiveShadow>
          <cylinderGeometry args={[0.16, 0.16, 1.7, 20]} />
          <meshStandardMaterial color={padColor} roughness={0.85} />
        </mesh>
      )}
    </group>
  );
}

// ---------- Backboard ----------

function Backboard({ style, backboardZ, dirZ, quality, glassRef, markingsRef, padColor, boardColor, lineColor, arena }) {
  const facing = dirZ < 0 ? Math.PI : 0;
  const arenaMarkings = useMemo(() => (arena ? getBackboardMarkings() : null), [arena]);
  const clearMarkings = useMemo(() => (!arena && (style === 'glass' || style === 'acrylic') ? getClearBoardMarkings(lineColor) : null), [arena, style, lineColor]);
  const painted = useMemo(() => {
    if (style === 'steel') return getSteelBoardTextures(boardColor, lineColor);
    if (style === 'rusty') return getRustyBoardTextures(boardColor, lineColor);
    return null;
  }, [style, boardColor, lineColor]);

  if (painted) {
    return (
      <group>
        {/* Steel plate (sides/back) with the painted face on the court side */}
        <mesh position={[0, BOARD_Y, backboardZ]} castShadow receiveShadow>
          <boxGeometry args={[BOARD_W, BOARD_H, BOARD_T * 0.6]} />
          <meshStandardMaterial color={style === 'rusty' ? '#6b5444' : '#9aa0a6'} metalness={0.5} roughness={0.6} />
        </mesh>
        <mesh position={[0, BOARD_Y, backboardZ + dirZ * (BOARD_T * 0.3 + 0.002)]} rotation={[0, facing, 0]} receiveShadow>
          <planeGeometry args={[BOARD_W, BOARD_H]} />
          <meshStandardMaterial map={painted.map} roughnessMap={painted.roughnessMap} roughness={1} metalness={0} envMapIntensity={0.8} />
        </mesh>
        {/* Rolled steel edge frame */}
        {[[0, BOARD_H / 2, BOARD_W + 0.04, 0.04], [0, -BOARD_H / 2, BOARD_W + 0.04, 0.04], [-BOARD_W / 2, 0, 0.04, BOARD_H], [BOARD_W / 2, 0, 0.04, BOARD_H]].map(([x, y, w, h]) => (
          <mesh key={`${x}:${y}`} position={[x, BOARD_Y + y, backboardZ]} castShadow>
            <boxGeometry args={[w, h, BOARD_T * 0.9]} />
            <meshStandardMaterial color={style === 'rusty' ? '#5a4232' : '#7d848b'} metalness={0.6} roughness={0.45} />
          </mesh>
        ))}
      </group>
    );
  }

  // Clear boards: tempered glass (arena, gym) or acrylic (outdoor option).
  const glass = style === 'glass';
  const physical = glass && quality.glass;
  return (
    <group>
      <mesh ref={glassRef} position={[0, BOARD_Y, backboardZ]} castShadow={false} receiveShadow>
        <boxGeometry args={[BOARD_W, BOARD_H, BOARD_T]} />
        {physical ? (
          <meshPhysicalMaterial color="#eef8ff" roughness={0.03} metalness={0} transmission={0.96} thickness={0.05} ior={1.5} envMapIntensity={1.3} />
        ) : (
          <meshStandardMaterial
            color={glass ? '#cfe6f0' : '#dde8ee'}
            roughness={glass ? 0.06 : 0.18}
            metalness={0.1}
            transparent
            opacity={glass ? 0.24 : 0.34}
            depthWrite={false}
            envMapIntensity={1.3}
          />
        )}
      </mesh>
      <mesh ref={markingsRef} position={[0, BOARD_Y, backboardZ + dirZ * (BOARD_T / 2 + 0.004)]} rotation={[0, facing, 0]}>
        <planeGeometry args={[BOARD_W, BOARD_H]} />
        <meshStandardMaterial map={arenaMarkings ?? clearMarkings} transparent alphaTest={0.3} depthWrite={false} side={THREE.DoubleSide} forceSinglePass roughness={0.5} />
      </mesh>
      {!glass && (
        // Aluminium frame around an acrylic board.
        [[0, BOARD_H / 2, BOARD_W + 0.05, 0.05], [0, -BOARD_H / 2, BOARD_W + 0.05, 0.05], [-BOARD_W / 2, 0, 0.05, BOARD_H], [BOARD_W / 2, 0, 0.05, BOARD_H]].map(([x, y, w, h]) => (
          <mesh key={`${x}:${y}`} position={[x, BOARD_Y + y, backboardZ]} castShadow>
            <boxGeometry args={[w, h, BOARD_T * 1.2]} />
            <meshStandardMaterial color="#b9bec4" metalness={0.85} roughness={0.32} />
          </mesh>
        ))
      )}
      {/* Bottom safety padding */}
      {padColor && (
        <mesh position={[0, BOARD_Y - BOARD_H / 2 - 0.01, backboardZ]} castShadow receiveShadow>
          <boxGeometry args={[BOARD_W + 0.08, 0.12, 0.14]} />
          <meshStandardMaterial color={padColor} roughness={0.82} />
        </mesh>
      )}
    </group>
  );
}

// ---------- Rim + net ----------

function Net({ type, seed, color }) {
  const ropeGeometry = useMemo(() => (type === 'nylon' || type === 'torn' ? getRopeNetGeometry(type, seed) : null), [type, seed]);
  const ropeMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: type === 'torn' ? '#cfc9bb' : color,
    roughness: 0.9,
    metalness: 0,
    side: THREE.DoubleSide,
  }), [type, color]);
  const chain = useMemo(() => {
    if (type !== 'chain') return null;
    const matrices = getChainLinkMatrices(seed);
    const mesh = new THREE.InstancedMesh(
      getChainLinkGeometry(),
      new THREE.MeshStandardMaterial({ color: '#b7bcc2', metalness: 1, roughness: 0.32, envMapIntensity: 1.2 }),
      matrices.length,
    );
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }, [type, seed]);
  useEffect(() => () => {
    ropeMaterial.dispose();
    chain?.material.dispose();
    chain?.dispose();
  }, [ropeMaterial, chain]);

  if (type === 'none') return null;
  if (chain) return <primitive object={chain} />;
  return <mesh geometry={ropeGeometry} material={ropeMaterial} castShadow receiveShadow />;
}

export default function Hoop({
  hoop,
  netPulseRef,
  quality,
  variant = 'arena',
  net = 'nylon',
  board,
  boardColor,
  lineColor,
  padColor,
  poleColor,
  rimColor,
  netColor = '#f4f2ec',
  mountHeight = 8.6,
  wind,
}) {
  const kind = DEFAULTS[variant] ? variant : 'arena';
  const defaults = DEFAULTS[kind];
  const boardStyle = board ?? defaults.board;
  const { id, rim, backboardZ, dirZ } = hoop;
  const [hx, hy, hz] = rim;
  const sway = wind ?? defaults.wind;
  const netType = ['nylon', 'chain', 'torn', 'none'].includes(net) ? net : 'nylon';

  // The stanchion or pole is solid: the player and a rolling ball stop at it.
  useEffect(() => {
    const shapes = hoopObstacles(kind, hoop);
    live.obstacles.push(...shapes);
    return () => { live.obstacles = live.obstacles.filter((shape) => !shapes.includes(shape)); };
  }, [kind, hoop]);

  const netRef = useRef(null);
  const rimLightRef = useRef(null);
  const glassRef = useRef(null);
  const markingsRef = useRef(null);
  const brokenUntil = useRef(0);
  const ledMaterial = useMemo(() => new THREE.MeshBasicMaterial({ color: LED_IDLE.clone(), toneMapped: false }), []);
  useEffect(() => () => ledMaterial.dispose(), [ledMaterial]);

  // A shattering dunk (Shaq's "Glass Breaker") knocks out this hoop's glass for
  // about 4 seconds; the effects layer throws the falling shards. The event
  // carries the rim position: negative z = north hoop, positive z = south.
  useEffect(() => gameEvents.on('dunk', (dunk) => {
    if (!dunk?.shatter || boardStyle !== 'glass') return;
    const z = dunk.position?.z;
    if (!Number.isFinite(z)) return;
    if ((z < 0 ? 'north' : 'south') === id) brokenUntil.current = performance.now() + 4000;
  }), [id, boardStyle]);

  const redUntil = useRef(0);
  useEffect(() => {
    const red = () => { redUntil.current = performance.now() + RED_MS; };
    const offs = [gameEvents.on('game:buzzer', red), gameEvents.on('match:call', (call) => { if (call.kind === 'clock') red(); })];
    return () => offs.forEach((off) => off());
  }, []);

  const chain = netType === 'chain';
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    const glassIntact = performance.now() >= brokenUntil.current;
    if (glassRef.current) glassRef.current.visible = glassIntact;
    if (markingsRef.current) markingsRef.current.visible = glassIntact;
    const netGroup = netRef.current;
    if (netGroup) {
      if (netPulseRef?.current > 0) {
        // A chain net swings longer and heavier than a nylon one.
        netPulseRef.current = Math.max(0, netPulseRef.current - delta * (chain ? 1.25 : 2.1));
        const p = netPulseRef.current;
        const wave = Math.sin(p * Math.PI * (chain ? 3 : 4)) * (chain ? 0.17 : 0.22) * p;
        // The net stretches down as the ball drops through, then snaps back.
        netGroup.scale.set(1 - wave * 0.4, 1 + Math.abs(wave) * (chain ? 0.45 : 1.1), 1 - wave * 0.4);
        netGroup.rotation.y += delta * (chain ? 2.2 : 6) * p;
        netGroup.rotation.z = wave * (chain ? 0.32 : 0.2);
        netGroup.rotation.x = chain ? wave * 0.22 : 0;
      } else {
        // Idle sway: air conditioning indoors, wind outdoors.
        const amp = 0.012 + sway * 0.05;
        netGroup.scale.set(1, 1, 1);
        netGroup.rotation.z = Math.sin(t * 0.9 + hz) * amp + Math.sin(t * 2.3 + hz * 2) * amp * 0.3 * sway;
        netGroup.rotation.x = Math.sin(t * 0.7 + hz * 0.5) * amp * 0.6 * sway;
      }
    }
    if (kind === 'arena') {
      // Backboard LED edge: calm orange glow, flashes bright in the shooter's colour on a make.
      const hit = arenaPulse.lastMakeHoop === id ? arenaPulse.flash : arenaPulse.flash * 0.25;
      const pulse = hit > 0.01 ? (0.55 + 0.45 * Math.sin(t * 26)) * hit : 0;
      ledMaterial.color.copy(arenaPulse.fire ? arenaPulse.color : LED_IDLE).lerp(arenaPulse.color, hit);
      ledMaterial.color.multiplyScalar(1.4 + pulse * 5);
      if (performance.now() < redUntil.current) ledMaterial.color.copy(LED_RED);
      if (rimLightRef.current) rimLightRef.current.intensity = 5 + hit * 22;
    }
  });

  const finalRimColor = rimColor ?? defaults.rimColor;
  const rimMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: finalRimColor,
    roughness: kind === 'street' ? 0.72 : kind === 'outdoor' ? 0.5 : 0.32,
    metalness: kind === 'street' ? 0.3 : 0.5,
    map: kind === 'street' ? getRustTexture() : null,
  }), [finalRimColor, kind]);
  useEffect(() => () => rimMaterial.dispose(), [rimMaterial]);

  return (
    <group>
      {kind === 'arena' && (
        <ArenaSupport id={id} backboardZ={backboardZ} dirZ={dirZ} hz={hz} padColor={padColor ?? defaults.padColor} poleColor={poleColor ?? defaults.poleColor} ledMaterial={ledMaterial} rimLightRef={rimLightRef} />
      )}
      {kind === 'gym' && <GymSupport backboardZ={backboardZ} dirZ={dirZ} poleColor={poleColor ?? defaults.poleColor} mountHeight={mountHeight} />}
      {(kind === 'outdoor' || kind === 'street') && (
        <PoleSupport backboardZ={backboardZ} dirZ={dirZ} poleColor={poleColor ?? defaults.poleColor} padColor={padColor ?? defaults.padColor} street={kind === 'street'} />
      )}

      <Backboard
        style={boardStyle}
        backboardZ={backboardZ}
        dirZ={dirZ}
        quality={quality}
        glassRef={glassRef}
        markingsRef={markingsRef}
        padColor={kind === 'arena' || kind === 'gym' ? (padColor ?? defaults.padColor) : padColor}
        boardColor={boardColor ?? defaults.boardColor ?? '#f1efe9'}
        lineColor={lineColor ?? defaults.lineColor}
        arena={kind === 'arena' && boardStyle === 'glass'}
      />

      {/* Breakaway rim: powder-coated steel torus + its mount */}
      <mesh position={[hx, hy, hz]} rotation={[Math.PI / 2, 0, 0]} material={rimMaterial} castShadow receiveShadow>
        <torusGeometry args={[0.42, 0.022, 16, 64]} />
      </mesh>
      <mesh position={[0, hy - 0.02, backboardZ + dirZ * 0.18]} material={rimMaterial} castShadow>
        <boxGeometry args={[0.16, 0.05, 0.34]} />
      </mesh>
      <mesh position={[0, hy - 0.05, backboardZ + dirZ * 0.06]} material={rimMaterial} castShadow>
        <boxGeometry args={[0.3, 0.18, 0.08]} />
      </mesh>
      {/* Net hooks under the rim */}
      {netType !== 'none' && (
        <mesh position={[hx, hy - 0.026, hz]} rotation={[Math.PI / 2, 0, 0]} material={rimMaterial}>
          <torusGeometry args={[0.405, 0.006, 6, 48]} />
        </mesh>
      )}

      <group ref={netRef} position={[hx, hy - 0.022, hz]}>
        <Net type={netType} seed={id === 'north' ? 3 : 11} color={netColor} />
      </group>
    </group>
  );
}

// Both hoops at once (north = the main one used by the modes). Extra props
// (board, padColor, poleColor, ...) are passed to both.
export function VenueHoops({ quality, northNetPulseRef, southNetPulseRef, variant = 'arena', net = 'nylon', ...rest }) {
  return (
    <>
      <Hoop hoop={HOOPS[0]} netPulseRef={northNetPulseRef} quality={quality} variant={variant} net={net} {...rest} />
      <Hoop hoop={HOOPS[1]} netPulseRef={southNetPulseRef} quality={quality} variant={variant} net={net} {...rest} />
    </>
  );
}
