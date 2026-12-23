// Dev-only page for the shared render pieces (not part of the game build).
//   renderPreview.html?view=hoops&q=high   four hoop variants side by side
//   renderPreview.html?view=ball           close-up of the basketball
import { Canvas } from '@react-three/fiber';
import { createRoot } from 'react-dom/client';
import BasketballMesh from '../court/BasketballMesh.jsx';
import { HOOPS } from '../court/courtConfig.js';
import CourtLines from '../venues/shared/CourtLines.jsx';
import Hoop from '../venues/shared/Hoop.jsx';
import VenueSun from '../venues/shared/VenueSun.jsx';
import { live } from '../state/live.js';
import PlayerGrounding from './PlayerGrounding.jsx';
import PostFx from './PostFx.jsx';
import { getCanvasProps, getQualityConfig } from './quality.js';
import { Environment, Lightformer } from '@react-three/drei';

const params = new URLSearchParams(window.location.search);
const view = params.get('view') || 'hoops';
const level = params.get('q') || 'high';
const quality = getQualityConfig(level);

const VARIANTS = [
  { x: -7.5, variant: 'arena', net: 'nylon' },
  { x: -2.5, variant: 'gym', net: 'nylon' },
  { x: 2.5, variant: 'outdoor', net: 'chain' },
  { x: 7.5, variant: 'street', net: 'torn' },
];

function Studio() {
  return (
    <Environment resolution={128} frames={1}>
      <mesh scale={60}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial color="#5b6a7c" side={1} />
      </mesh>
      <Lightformer form="rect" position={[0, 20, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[30, 30, 1]} intensity={1.2} />
      <Lightformer form="rect" position={[20, 5, 10]} scale={[20, 6, 1]} intensity={1.5} color="#ffd9a8" />
    </Environment>
  );
}

function Scene() {
  if (view === 'ball') {
    live.ball.position.set(0, 0.12, 0);
    live.player.position.set(50, 0, 50);
    return (
      <>
        <Studio />
        <VenueSun quality={quality} direction={[0.6, 0.8, 0.5]} intensity={2.6} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[10, 10]} />
          <meshStandardMaterial color="#8a6a4a" roughness={0.6} />
        </mesh>
        <group position={[0, 0.12, 0]} rotation={[0.3, 0.6, 0]}><BasketballMesh tier={2} radius={0.12} /></group>
        <PlayerGrounding level={level} />
      </>
    );
  }
  live.player.position.set(0, 0, -14);
  live.ball.position.set(0.6, 0.12, -14.5);
  return (
    <>
      <color attach="background" args={['#7f93a8']} />
      <Studio />
      <hemisphereLight args={['#dfe8f5', '#4a3f33', 0.4]} />
      <VenueSun quality={quality} direction={[0.55, 0.75, 0.55]} intensity={2.8} extent={14} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 80]} />
        <meshStandardMaterial color="#6e6a63" roughness={0.9} />
      </mesh>
      <CourtLines style={{ lines: '#f4f4f0', wear: 0.2 }} />
      {VARIANTS.map((v) => (
        <group key={v.variant} position={[v.x, 0, 0]}>
          <Hoop hoop={HOOPS[0]} netPulseRef={{ current: 0 }} quality={quality} variant={v.variant} net={v.net} />
        </group>
      ))}
      <group position={[0.6, 0.12, -14.5]}><BasketballMesh tier={2} radius={0.12} /></group>
      <PlayerGrounding level={level} />
    </>
  );
}

const camera = view === 'ball'
  ? { position: [0.45, 0.32, 0.55], fov: 35, near: 0.01, far: 50 }
  : { position: [0, 4.2, -8], fov: 55, near: 0.1, far: 200 };

function App() {
  return (
    <Canvas {...getCanvasProps(level)} camera={camera} onCreated={({ camera: cam }) => cam.lookAt(view === 'ball' ? 0 : 0, view === 'ball' ? 0.1 : 3, view === 'ball' ? 0 : -18.8)}>
      <Scene />
      <PostFx level={level} />
    </Canvas>
  );
}

createRoot(document.getElementById('root')).render(<App />);
