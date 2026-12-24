// Developer-only page to look at the arena on its own:
//   npm run dev  ->  http://localhost:5190/src/game/graphics/preview.html?q=high&cam=player
// cam: one of the names below, or six numbers: where the camera is and what it
// looks at (cam=6,4,-6,-16,3,-4). venue=gym shows the gym.
// Not part of the game build. Press M to fake a made shot (tests the LED/crowd flash).
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import BasketballMesh from '../court/BasketballMesh.jsx';
import ArenaVenue from '../venues/arena/ArenaVenue.jsx';
import GymVenue from '../venues/gym/GymVenue.jsx';
import { useScoreboardTexture } from '../court/arenaTextures.js';
import { gameEvents } from '../state/events.js';
import PostFx from './PostFx.jsx';
import { getCanvasProps, getQualityConfig } from './quality.js';

const params = new URLSearchParams(window.location.search);
const level = params.get('q') || 'high';
const CAMERAS = {
  player: { position: [2.5, 3.2, 1.5], target: [0, 2.2, -16] },
  broadcast: { position: [-19, 9, 6], target: [0, 1, -2] },
  hoop: { position: [3.5, 2.6, -12.5], target: [0, 3.1, -18.8] },
  crowd: { position: [6, 4, -6], target: [-16, 3, -4] },
};

function CameraRig() {
  const { camera } = useThree();
  useEffect(() => {
    const own = (params.get('cam') ?? '').split(',').map(Number);
    const preset = CAMERAS[params.get('cam')] ?? (own.length === 6 ? { position: own.slice(0, 3), target: own.slice(3) } : CAMERAS.player);
    camera.position.set(...preset.position);
    camera.lookAt(...preset.target);
  }, [camera]);
  return null;
}

const Venue = params.get('venue') === 'gym' ? GymVenue : ArenaVenue;

function Preview() {
  const north = useRef(0);
  const south = useRef(0);
  const board = useScoreboardTexture({ leftValue: 24, rightValue: 3, line1: '3-POINT CONTEST', line2: '0:42 LEFT', center: '30', centerColor: '#ffc72c' });
  useEffect(() => {
    const fire = () => {
      north.current = 1;
      gameEvents.emit('shot:result', { made: true, points: 3, swish: true, characterId: 'curry', position: { x: 0, y: 3.05, z: -18.8 } });
    };
    const onKey = (event) => { if (event.code === 'KeyM') fire(); };
    window.addEventListener('keydown', onKey);
    if (params.get('flash') === '1') setTimeout(fire, 600);
    // ?shatter=1: fake a backboard-breaking dunk on the north hoop
    if (params.get('shatter') === '1') setTimeout(() => gameEvents.emit('dunk', { shatter: true, power: 1, characterId: 'shaq', position: { x: 0, y: 3.05, z: -18.8 } }), 600);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <Canvas {...getCanvasProps(level)} camera={{ position: [0, 5, 14], fov: 50, near: 0.1, far: 220 }}>
      <CameraRig />
      <Venue level={level} quality={getQualityConfig(level)} northNetPulseRef={north} southNetPulseRef={south} scoreboardTexture={board} />
      <group position={[0.4, 1.1, -2]}>
        <BasketballMesh radius={0.12} />
      </group>
      <PostFx level={level} />
    </Canvas>
  );
}

createRoot(document.getElementById('root')).render(<Preview />);
