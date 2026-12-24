// Old School Gym: a high-school gym on a Saturday afternoon. Worn honey
// hardwood with maroon keys, painted cinder-block walls, wooden pull-out
// bleachers with a few fans, championship banners, a wall scoreboard (it
// shows the live score), steel roof trusses with hanging high-bay lamps, and
// sunlight pouring in through the high windows.
//
// Assets (Poly Haven, CC0): Old Wooden Floor 01, Concrete Block Wall and the
// "School Hall" HDRI for reflections. Names are made up (no real schools).
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ArchitectureBatch, tubeBetween } from '../../court/arenaArchitectureUtils.jsx';
import { HOOPS } from '../../court/courtConfig.js';
import Crowd from '../../crowd/Crowd.jsx';
import { arenaPulse } from '../../graphics/arenaPulse.js';
import { usePictures } from '../../loading/pictures.js';
import Sky from '../../loading/Sky.jsx';
import HardwoodFloor from '../arena/HardwoodFloor.jsx';
import { useArenaEvents } from '../arena/arenaRig.jsx';
import Hoop from '../shared/Hoop.jsx';
import VenueSun from '../shared/VenueSun.jsx';


export const look = { exposure: 1.0, bloom: 0.35, vignette: 0.45, contrast: 0.05, saturation: 0.02 };

// Room (inside faces of the walls)
const HALF_W = 19.6;
const HALF_L = 30.6;
const WALL_H = 12;
const MAROON = '#6a1c26';
const GOLD = '#d9a72e';
const SCHOOL_COLOURS = [MAROON, GOLD]; // what the fans wear
// The light on the people: lamps above, the sunny floor in front of them.
const LIGHT_ON_PEOPLE = { above: [0.95, 0.84, 0.68], front: [0.52, 0.43, 0.33], around: [0.24, 0.22, 0.2] };
const SUN_DIR = [0.62, 0.62, 0.22]; // from the east windows, mid-afternoon

const FLOOR_PAINT = {
  woodFilter: 'brightness(1.12) saturate(1.08) sepia(0.12)',
  apron: '#8a5a2c',
  apronAlpha: 0.32,
  key: MAROON,
  keyAlpha: 0.86,
  center: MAROON,
  logo: 'EAGLES',
  logoSize: 72,
  logoColor: '#f3e7cf',
  logoOutline: GOLD,
  logoRing: GOLD,
  logoSub: 'EASTWOOD HIGH',
  wordmarks: ['EASTWOOD', 'EAGLES'],
  wordColor: 'rgba(106, 28, 38, 0.85)',
  apronWidthM: 3.6,
  wear: 0.8,
  seed: 5,
};

// ---------- textures ----------

function useBlockTextures(width, height) {
  const [diff, nor, rough] = usePictures(['gym/block_diff', 'gym/block_nor', 'gym/block_rough']);
  return useMemo(() => {
    const make = (t, srgb) => {
      const c = t.clone();
      c.wrapS = THREE.RepeatWrapping;
      c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(width / 2, height / 2);
      c.anisotropy = 8;
      c.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      c.needsUpdate = true;
      return c;
    };
    return { map: make(diff, true), normalMap: make(nor, false), roughnessMap: make(rough, false) };
  }, [diff, nor, rough, width, height]);
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d', { willReadFrequently: true }), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function bannerTexture(title, line, year, bg, fg) {
  return canvasTexture(256, 512, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // felt texture
    for (let i = 0; i < 3000; i += 1) {
      ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`;
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    ctx.strokeStyle = fg;
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, w - 28, h - 70);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.font = '900 46px Anton, Impact, sans-serif';
    ctx.fillText(year, w / 2, 110);
    ctx.font = '700 30px Anton, Impact, sans-serif';
    title.split(' ').forEach((word, i) => ctx.fillText(word, w / 2, 190 + i * 40));
    ctx.font = '600 20px Arial, sans-serif';
    ctx.fillText(line, w / 2, h - 110);
    // pointed bottom
    ctx.clearRect(0, h - 56, w, 56);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, h - 56);
    ctx.lineTo(w, h - 56);
    ctx.lineTo(w / 2, h - 4);
    ctx.closePath();
    ctx.fill();
  });
}

// ---------- pieces ----------

function Walls() {
  const sides = useBlockTextures(HALF_L * 2, WALL_H);
  const ends = useBlockTextures(HALF_W * 2, WALL_H);
  useEffect(() => () => [sides, ends].forEach((set) => Object.values(set).forEach((t) => t.dispose())), [sides, ends]);
  const paint = '#efe3cc';
  const normalScale = useMemo(() => new THREE.Vector2(0.8, 0.8), []);
  return (
    <group>
      {/* One-sided walls: from outside (camera beyond the wall) they disappear. */}
      {[-1, 1].map((side) => (
        <mesh key={`s${side}`} position={[side * HALF_W, WALL_H / 2, 0]} rotation={[0, -side * Math.PI / 2, 0]} receiveShadow>
          <planeGeometry args={[HALF_L * 2, WALL_H]} />
          <meshStandardMaterial {...sides} normalScale={normalScale} color={paint} roughness={0.92} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={`e${side}`} position={[0, WALL_H / 2, side * HALF_L]} rotation={[0, side < 0 ? 0 : Math.PI, 0]} receiveShadow>
          <planeGeometry args={[HALF_W * 2, WALL_H]} />
          <meshStandardMaterial {...ends} normalScale={normalScale} color={paint} roughness={0.92} />
        </mesh>
      ))}
      {/* Maroon stripe and wall pads */}
      {[-1, 1].map((side) => (
        <group key={`band${side}`}>
          <mesh position={[side * (HALF_W - 0.02), 2.45, 0]} rotation={[0, -side * Math.PI / 2, 0]}>
            <planeGeometry args={[HALF_L * 2, 0.36]} />
            <meshStandardMaterial color={MAROON} roughness={0.7} />
          </mesh>
          <mesh position={[0, 2.45, side * (HALF_L - 0.02)]} rotation={[0, side < 0 ? 0 : Math.PI, 0]}>
            <planeGeometry args={[HALF_W * 2, 0.36]} />
            <meshStandardMaterial color={MAROON} roughness={0.7} />
          </mesh>
          {/* padded wall behind each basket */}
          <mesh position={[0, 1.05, side * (HALF_L - 0.06)]} castShadow receiveShadow>
            <boxGeometry args={[14, 1.9, 0.1]} />
            <meshStandardMaterial color="#5a1820" roughness={0.55} />
          </mesh>
        </group>
      ))}
      {/* Ceiling deck */}
      <mesh position={[0, WALL_H, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[HALF_W * 2, HALF_L * 2]} />
        <meshStandardMaterial color="#3c3a37" roughness={0.85} metalness={0.3} />
      </mesh>
    </group>
  );
}

function Windows() {
  // High clerestory windows along both long walls.
  const panes = useMemo(() => {
    const list = [];
    for (const side of [-1, 1]) {
      for (let z = -26; z <= 26; z += 4.4) list.push({ position: [side * (HALF_W - 0.03), 8.9, z], rotation: [0, -side * Math.PI / 2, 0] });
    }
    return list;
  }, []);
  const mullions = useMemo(() => {
    const list = [];
    for (const p of panes) {
      const [x, , z] = p.position;
      list.push({ position: [x, 8.9, z], scale: [0.12, 2.7, 3.5] });
    }
    return list;
  }, [panes]);
  return (
    <group>
      <ArchitectureBatch parts={mullions} color="#2c2f33" metalness={0.5} roughness={0.5} />
      {panes.map((p, i) => (
        <group key={i} position={p.position} rotation={p.rotation}>
          <mesh position={[0, 0, 0.08]}>
            <planeGeometry args={[3.2, 2.4]} />
            <meshBasicMaterial color={[2.2, 2.15, 1.95]} toneMapped={false} />
          </mesh>
          {[-0.8, 0, 0.8].map((x) => (
            <mesh key={x} position={[x, 0, 0.1]}>
              <planeGeometry args={[0.06, 2.4]} />
              <meshBasicMaterial color="#1b1d20" />
            </mesh>
          ))}
          <mesh position={[0, 0.2, 0.1]}>
            <planeGeometry args={[3.2, 0.06]} />
            <meshBasicMaterial color="#1b1d20" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const beamMaterial = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color('#fff1d6') }, uOpacity: { value: 0.07 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying vec2 vUv;
    void main() {
      float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
      float fade = smoothstep(0.0, 0.5, vUv.y) * (0.35 + 0.65 * vUv.y);
      gl_FragColor = vec4(uColor, uOpacity * edge * fade);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
});

// Dusty sunbeams slanting from the east windows down onto the floor.
function SunBeams() {
  const beams = useMemo(() => {
    const dir = new THREE.Vector3(...SUN_DIR).normalize();
    const list = [];
    for (let z = -22; z <= 22; z += 8.8) {
      const top = new THREE.Vector3(HALF_W - 0.2, 8.9, z);
      const length = top.y / dir.y;
      const bottom = top.clone().addScaledVector(dir, -length);
      const mid = top.clone().add(bottom).multiplyScalar(0.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(bottom).normalize());
      list.push({ mid, quaternion, length });
    }
    return list;
  }, []);
  const geometry = useMemo(() => new THREE.PlaneGeometry(3.2, 1, 1, 1), []);
  // Also the shared material: it would hold on to the old picture after every game.
  useEffect(() => () => { geometry.dispose(); beamMaterial.dispose(); }, [geometry]);
  useFrame(({ clock }) => {
    beamMaterial.uniforms.uOpacity.value = 0.06 + Math.sin(clock.elapsedTime * 0.4) * 0.008;
  });
  return (
    <group>
      {beams.map((b, i) => (
        <group key={i} position={b.mid} quaternion={b.quaternion}>
          {[0, Math.PI / 2].map((r) => (
            <mesh key={r} geometry={geometry} material={beamMaterial} scale={[1, b.length, 1]} rotation={[0, r, 0]} renderOrder={6} frustumCulled={false} />
          ))}
        </group>
      ))}
    </group>
  );
}

function RoofTrusses() {
  // The Sky camera rises above the roof steel: hide it then, or the beams fill the view.
  const groupRef = useRef(null);
  const camera = useThree((state) => state.camera);
  useFrame(() => {
    if (groupRef.current) groupRef.current.visible = camera.position.y < 9;
  });
  const parts = useMemo(() => {
    const chords = [];
    const webs = [];
    const lamps = [];
    const lampLenses = [];
    const rods = [];
    for (let z = -27; z <= 27; z += 6) {
      chords.push(tubeBetween([-HALF_W, 10.1, z], [HALF_W, 10.1, z], 0.09));
      chords.push(tubeBetween([-HALF_W, 11.6, z], [HALF_W, 11.6, z], 0.09));
      for (let x = -HALF_W; x < HALF_W - 0.1; x += 2.45) {
        webs.push(tubeBetween([x, 10.1, z], [x + 1.225, 11.6, z], 0.045));
        webs.push(tubeBetween([x + 1.225, 11.6, z], [x + 2.45, 10.1, z], 0.045));
      }
    }
    for (let x = -14; x <= 14; x += 7) {
      for (let z = -24; z <= 24; z += 6) {
        const zz = z + 3; // between trusses
        if (Math.abs(zz) > 27) continue;
        rods.push(tubeBetween([x, 11.9, zz], [x, 9.55, zz], 0.012));
        lamps.push({ position: [x, 9.35, zz], scale: [0.42, 0.45, 0.42] });
        lampLenses.push({ position: [x, 9.12, zz], scale: [0.36, 0.02, 0.36] });
      }
    }
    for (let x = -18; x <= 18; x += 3) chords.push(tubeBetween([x, 11.65, -HALF_L], [x, 11.65, HALF_L], 0.05));
    return { chords, webs, lamps, lampLenses, rods };
  }, []);
  return (
    <group ref={groupRef}>
      <ArchitectureBatch parts={parts.chords} kind="tube" color="#5d6670" metalness={0.6} roughness={0.5} />
      <ArchitectureBatch parts={parts.webs} kind="tube" color="#5d6670" metalness={0.6} roughness={0.5} />
      <ArchitectureBatch parts={parts.rods} kind="tube" color="#3a3f45" metalness={0.6} roughness={0.5} />
      <ArchitectureBatch parts={parts.lamps} kind="lens" color="#7b828a" metalness={0.75} roughness={0.35} />
      <ArchitectureBatch parts={parts.lampLenses} kind="lens" color="#fff3dc" emissive="#fff3dc" emissiveIntensity={3.2} toneMapped={false} />
    </group>
  );
}

// Wooden pull-out bleachers along one sideline, with a few fans.
function Bleachers({ side, density, level }) {
  const ROWS = 7;
  const TREAD = 0.62; // room for the legs
  const RISE = 0.28;
  const LENGTH = 34;
  const front = side * 15.35;
  const parts = useMemo(() => {
    const boards = [];
    const footboards = [];
    const skirts = [];
    const seats = [];
    for (let row = 0; row < ROWS; row += 1) {
      const x = front + side * (row * TREAD);
      const y = 0.42 + row * RISE;
      boards.push({ position: [x + side * 0.12, y, 0], scale: [0.26, 0.05, LENGTH] });
      footboards.push({ position: [x - side * 0.25, y - 0.44, 0], scale: [0.5, 0.035, LENGTH] });
      skirts.push({ position: [x + side * 0.12, (y - 0.03) / 2, 0], scale: [0.06, y - 0.03, LENGTH] });
      for (let z = -LENGTH / 2 + 0.4; z <= LENGTH / 2 - 0.4; z += 0.58) seats.push({ position: [x + side * 0.12, y + 0.03, z] });
    }
    return { boards, footboards, skirts, seats };
  }, [front, side]);
  return (
    <group>
      <ArchitectureBatch parts={parts.boards} color="#c08a4e" metalness={0} roughness={0.55} castShadow />
      <ArchitectureBatch parts={parts.footboards} color="#9c6c3a" metalness={0} roughness={0.6} />
      <ArchitectureBatch parts={parts.skirts} color="#3b3330" metalness={0.2} roughness={0.8} />
      <Crowd seats={parts.seats} density={density} seed={side < 0 ? 61 : 62} facing={(-side * Math.PI) / 2} level={level} team={SCHOOL_COLOURS} fans={0.45} light={LIGHT_ON_PEOPLE} />
    </group>
  );
}

function BannersAndBoard({ scoreboardTexture }) {
  const banners = useMemo(() => [
    bannerTexture('STATE CHAMPIONS', 'BOYS BASKETBALL', '1987', MAROON, '#f6e7c8'),
    bannerTexture('DISTRICT CHAMPIONS', 'GIRLS BASKETBALL', '1994', '#f3e9d6', MAROON),
    bannerTexture('STATE CHAMPIONS', 'GIRLS BASKETBALL', '2003', MAROON, '#f6e7c8'),
    bannerTexture('CONFERENCE CHAMPIONS', 'BOYS BASKETBALL', '2011', GOLD, '#3a1015'),
    bannerTexture('FINAL FOUR', 'BOYS BASKETBALL', '2016', '#f3e9d6', MAROON),
    bannerTexture('STATE CHAMPIONS', 'BOYS BASKETBALL', '2022', MAROON, '#f6e7c8'),
  ], []);
  const home = useMemo(() => canvasTexture(1024, 160, (ctx, w, h) => {
    ctx.fillStyle = MAROON;
    ctx.font = '900 110px Anton, Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('HOME OF THE EAGLES', w / 2, h / 2 + 6);
  }), []);
  const exit = useMemo(() => canvasTexture(128, 48, (ctx, w, h) => {
    ctx.fillStyle = '#250404';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff3b30';
    ctx.font = 'bold 34px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', w / 2, h / 2 + 2);
  }), []);
  useEffect(() => () => { banners.forEach((b) => b.dispose()); home.dispose(); exit.dispose(); }, [banners, home, exit]);
  const boardRef = useRef(null);
  useFrame(() => {
    if (boardRef.current) boardRef.current.color.setScalar(1.15 + arenaPulse.flash * 0.6);
  });
  return (
    <group>
      {/* Championship banners on the north end wall, three each side of the scoreboard */}
      {banners.map((texture, i) => (
        <mesh key={i} position={[i < 3 ? -13.2 + i * 2.6 : 7.9 + (i - 3) * 2.6, 8.4, -(HALF_L - 0.08)]}>
          <planeGeometry args={[2.1, 4.2]} />
          <meshStandardMaterial map={texture} alphaTest={0.4} roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* Wall scoreboard above the north baseline: shows the live score */}
      <group position={[0, 6.4, -(HALF_L - 0.25)]}>
        <mesh>
          <boxGeometry args={[6.4, 2.6, 0.35]} />
          <meshStandardMaterial color="#111316" roughness={0.6} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.05, 0.18]}>
          <planeGeometry args={[6.0, 2.25]} />
          <meshBasicMaterial ref={boardRef} map={scoreboardTexture} toneMapped={false} />
        </mesh>
        <mesh position={[0, 1.55, 0.1]}>
          <boxGeometry args={[6.4, 0.5, 0.2]} />
          <meshStandardMaterial color={MAROON} roughness={0.6} />
        </mesh>
      </group>
      {/* Painted slogan on the east wall */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (HALF_W - 0.03), 4.6, 0]} rotation={[0, -side * Math.PI / 2, 0]}>
          <planeGeometry args={[16, 2.5]} />
          <meshStandardMaterial map={home} transparent roughness={0.9} />
        </mesh>
      ))}
      {/* Double doors + exit signs in the corners of the end walls */}
      {[-1, 1].map((end) => [-1, 1].map((side) => (
        <group key={`${end}${side}`} position={[side * 15.5, 0, end * (HALF_L - 0.05)]} rotation={[0, end < 0 ? 0 : Math.PI, 0]}>
          <mesh position={[0, 1.08, 0.02]}>
            <planeGeometry args={[1.9, 2.16]} />
            <meshStandardMaterial color="#5f6b73" roughness={0.45} metalness={0.55} />
          </mesh>
          <mesh position={[0, 1.08, 0.03]}>
            <planeGeometry args={[0.03, 2.1]} />
            <meshBasicMaterial color="#1b1f22" />
          </mesh>
          <mesh position={[0, 2.5, 0.04]}>
            <planeGeometry args={[0.6, 0.22]} />
            <meshBasicMaterial map={exit} toneMapped={false} />
          </mesh>
        </group>
      )))}
    </group>
  );
}

export default function GymVenue({ quality, northNetPulseRef, southNetPulseRef, scoreboardTexture }) {
  useArenaEvents();
  const bleacherFans = Math.min(0.6, quality.crowdDensity * 0.7);
  return (
    <group>
      <color attach="background" args={['#2a2520']} />
      <fog attach="fog" args={['#3a3128', 55, 140]} />
      <Sky picture="gym/sky" light={0.55} brightness={0} rotationY={0.6} />
      <hemisphereLight args={['#fff1dc', '#6b4a2b', 0.45]} />
      {/* Overhead high-bay lamps (no shadows) */}
      {[-12, 12].map((z) => (
        <spotLight key={z} position={[0, 11, z]} angle={1.05} penumbra={0.8} intensity={80} decay={2} distance={40} color="#ffe9c9" />
      ))}
      <VenueSun quality={quality} direction={SUN_DIR} intensity={2.3} color="#ffe2b6" softness={2.5} />

      <HardwoodFloor quality={quality} wood="gym/wood" size={[HALF_W * 2, HALF_L * 2]} paint={FLOOR_PAINT} lines={{ lines: '#f5efe2', lineWidth: 6, arcColor: '#f5efe2', wear: 0.15, seed: 4 }} gloss={0.7} roughness={0.5} clearcoatRoughness={0.3} />

      <Hoop hoop={HOOPS[0]} netPulseRef={northNetPulseRef} quality={quality} variant="gym" net="nylon" />
      <Hoop hoop={HOOPS[1]} netPulseRef={southNetPulseRef} quality={quality} variant="gym" net="nylon" />

      <Walls />
      <Windows />
      {quality.lightShafts && <SunBeams />}
      <RoofTrusses />
      <Bleachers side={-1} density={bleacherFans} level={quality.level} />
      <Bleachers side={1} density={bleacherFans * 0.8} level={quality.level} />
      <BannersAndBoard scoreboardTexture={scoreboardTexture} />
    </group>
  );
}
