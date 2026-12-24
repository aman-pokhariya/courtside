// The 3D turntable on the character select screen. It has its own small
// <Canvas>: studio lights, a glossy floor disc, a slow spin you can drag, and
// every few seconds the legend plays their signature celebration.
// The camera stands still, so taller legends really do look taller, except in
// the close-up, where it moves in and follows the head.
import { ContactShadows, Environment, Lightformer, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { LegendModel, MODEL_URL } from '../court/HumanPlayer.jsx';
import { PLAYER_ANIMATIONS } from '../court/playerAnimations.js';
import ShaderWarmup from '../graphics/ShaderWarmup.jsx';
import { CELEBRATION_SECONDS } from './celebrationRig.js';
import { getHeightScale } from './roster.js';

// Start downloading the skeleton and clips as soon as this screen loads.
useGLTF.preload([MODEL_URL, ...PLAYER_ANIMATIONS.filter(([name]) => name !== 'jump').map(([, url]) => url)]);

const CELEBRATE_EVERY = 6.5;
const TURN = Math.PI * 2;

class PreviewBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Turntable({ actorRef, character, spin, autoRotate, celebrate, angle, closeUp, onReady }) {
  const sinceSelect = useRef(0);
  const motionRef = useRef({
    speed: 0,
    moveState: 'idle',
    stridePhase: 0,
    isDribbling: false,
    celebration: { id: character.celebration, time: 0, active: false },
    dunk: { active: false, t: 0 },
  });

  useEffect(() => {
    sinceSelect.current = 0;
    motionRef.current.celebration.id = character.celebration;
  }, [character]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const actor = actorRef.current;
    if (!actor) return;
    spin.current.rest = spin.current.dragging ? 0 : spin.current.rest + dt;
    if (closeUp && autoRotate && !spin.current.dragging) {
      // Close-up: face the camera and slowly turn from side to side. After a
      // drag, stay there for a moment first.
      const facing = Math.round(actor.rotation.y / TURN) * TURN + Math.sin(clock.elapsedTime * 0.5) * 0.6;
      if (spin.current.rest > 2 || spin.current.untouched) actor.rotation.y = THREE.MathUtils.damp(actor.rotation.y, facing, 2.2, dt);
      spin.current.velocity = 0;
    } else if (!spin.current.dragging) {
      // Spin: slow auto-rotation, plus whatever speed the last drag left behind.
      spin.current.velocity = THREE.MathUtils.damp(spin.current.velocity, autoRotate ? 0.42 : 0, 1.6, dt);
      actor.rotation.y += spin.current.velocity * dt;
    } else {
      actor.rotation.y += spin.current.pending;
      spin.current.pending = 0;
    }

    // Celebration loop: first one shortly after picking, then every few seconds.
    sinceSelect.current += dt;
    const celebration = motionRef.current.celebration;
    const cycle = (sinceSelect.current + CELEBRATE_EVERY - 1.1) % CELEBRATE_EVERY;
    celebration.active = celebrate && !closeUp && sinceSelect.current > 1.1 && cycle < CELEBRATION_SECONDS;
    celebration.time = celebration.active ? cycle : 0;
  });

  const scale = getHeightScale(character);
  return (
    <group ref={actorRef} scale={scale} rotation={[0, angle ?? (autoRotate ? 0.5 : 0), 0]}>
      <PreviewBoundary key={character.id} onFail={onReady}>
        <Suspense fallback={null}>
          <LegendModel motionRef={motionRef} playerGroupRef={actorRef} character={character} />
          {/* Without it the page freezes for seconds on a first visit. */}
          <ShaderWarmup onDone={onReady} />
        </Suspense>
      </PreviewBoundary>
    </group>
  );
}

function Stage({ accent }) {
  const ringMaterial = useMemo(() => new THREE.MeshBasicMaterial({ color: accent, toneMapped: false, transparent: true, opacity: 0.85 }), [accent]);
  useEffect(() => () => ringMaterial.dispose(), [ringMaterial]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.35, 64]} />
        <meshStandardMaterial color="#0c121c" metalness={0.55} roughness={0.28} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} material={ringMaterial}>
        <ringGeometry args={[1.32, 1.36, 96]} />
      </mesh>
      <ContactShadows position={[0, 0.004, 0]} opacity={0.75} scale={3.2} blur={2.2} far={2.6} resolution={512} color="#000000" />
    </group>
  );
}

// Camera framings: the whole player (default), the face, or other close-ups
// for checking. Heights are for a 1.88 m body, except in the full view.
const VIEWS = {
  full: { position: [0, 1.4, 6.1], target: [0, 1.14, 0], fov: 31 },
  face: { position: [0, 1.76, 1.05], target: [0, 1.75, 0], fov: 26 },
  torso: { position: [0, 1.6, 2.6], target: [0, 1.45, 0], fov: 32 },
  legs: { position: [0, 0.75, 2.9], target: [0, 0.62, 0], fov: 32 },
};

// Moves the camera smoothly from one framing to the next.
function CameraRig({ actorRef, view, heightScale }) {
  const camera = useThree((state) => state.camera);
  const now = useRef(null);
  const wanted = useMemo(() => ({ position: new THREE.Vector3(), target: new THREE.Vector3() }), []);
  useFrame((_, rawDelta) => {
    const framing = VIEWS[view] ?? VIEWS.full;
    const scale = view === 'full' ? 1 : heightScale;
    wanted.position.set(framing.position[0], framing.position[1] * scale, framing.position[2] * scale);
    wanted.target.set(framing.target[0], framing.target[1] * scale, framing.target[2]);
    const head = view === 'face' ? actorRef.current?.getObjectByName('Head') : null;
    if (head) { // keep the face in the middle while the player breathes
      head.getWorldPosition(wanted.target);
      wanted.target.y += 0.07 * scale;
      wanted.position.set(wanted.target.x * 0.5, wanted.target.y + 0.02, wanted.target.z + framing.position[2] * scale);
    }
    if (!now.current) now.current = { position: wanted.position.clone(), target: wanted.target.clone(), fov: framing.fov };
    const k = 1 - Math.exp(-Math.min(rawDelta, 0.05) * 4.5);
    now.current.position.lerp(wanted.position, k);
    now.current.target.lerp(wanted.target, k);
    now.current.fov += (framing.fov - now.current.fov) * k;
    camera.position.copy(now.current.position);
    camera.lookAt(now.current.target);
    if (Math.abs(camera.fov - now.current.fov) > 0.001) {
      camera.fov = now.current.fov;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

// Props: character (roster entry), className, autoRotate (default true),
// celebrate (default true: plays the signature celebration every few seconds),
// view ('full' | 'face' | 'torso' | 'legs'), angle (fixed turn in radians).
export default function CharacterPreview({ character, className = '', autoRotate = true, celebrate = true, view = 'full', angle = null }) {
  const heightScale = getHeightScale(character);
  const actorRef = useRef(null);
  const spin = useRef({ dragging: false, lastX: 0, velocity: 0.42, pending: 0, rest: 0, untouched: true });
  useEffect(() => { spin.current.untouched = true; }, [view, character]);
  const [readyId, setReadyId] = useState(null); // the legend that can be drawn
  const onReady = useCallback(() => setReadyId(character.id), [character.id]);

  const onPointerDown = (event) => {
    spin.current.dragging = true;
    spin.current.untouched = false;
    spin.current.lastX = event.clientX;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event) => {
    if (!spin.current.dragging) return;
    const dx = event.clientX - spin.current.lastX;
    spin.current.lastX = event.clientX;
    spin.current.pending += dx * 0.012;
    spin.current.velocity = dx * 0.6;
  };
  const onPointerUp = () => {
    spin.current.dragging = false;
  };

  return (
    <div
      className={className}
      style={{ touchAction: 'none', cursor: 'grab' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      aria-label={`3D preview of ${character.name}. Drag to rotate.`}
      role="img"
    >
      <Canvas
        shadows="percentage"
        dpr={[1, 1.5]}
        gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        camera={{ position: VIEWS.full.position, fov: VIEWS.full.fov }}
      >
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={3} position={[0, 4, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[6, 2, 1]} />
          <Lightformer form="rect" intensity={2.4} color={character.accent} position={[-3, 1.5, -3]} scale={[2, 4, 1]} target={[0, 1, 0]} />
          <Lightformer form="rect" intensity={1.2} position={[3, 1, 2]} scale={[2, 3, 1]} target={[0, 1, 0]} />
        </Environment>
        <hemisphereLight args={['#dce8ff', '#1a120c', 0.45]} />
        <spotLight
          position={[2.6, 4.6, 3.6]}
          angle={0.5}
          penumbra={0.7}
          intensity={95}
          color="#fff4e6"
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0002}
        />
        <spotLight position={[-2.4, 3.2, -3.2]} angle={0.6} penumbra={0.8} intensity={140} color={character.accent} />
        <spotLight position={[2.8, 2.2, -2.8]} angle={0.6} penumbra={0.8} intensity={55} color="#9cc8ff" />
        <pointLight position={[0, 0.6, 2.4]} intensity={3.5} color="#ffd9b8" />
        <Turntable actorRef={actorRef} character={character} spin={spin} autoRotate={autoRotate} celebrate={celebrate} angle={angle} closeUp={view === 'face'} onReady={onReady} />
        <CameraRig actorRef={actorRef} view={view} heightScale={heightScale} />
        <Stage accent={character.accent} />
      </Canvas>
      {/* Appears only if it takes longer than a moment (slow connection, first visit). */}
      {readyId !== character.id && (
        <p className="pointer-events-none absolute inset-0 grid animate-fade-up place-items-center text-ink-400 [animation-delay:400ms]">Loading legend…</p>
      )}
    </div>
  );
}
