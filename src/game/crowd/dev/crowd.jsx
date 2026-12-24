// Developer-only page to look at the crowd on its own:
//   npm run dev  ->  http://localhost:5190/src/game/crowd/dev/crowd.html?view=kinds&move=cheer
// view: kinds (all sixteen people next to each other) or stand
// move: one of scripts/humans/crowd/moves.mjs, or empty to let them decide
// level: 0, 1, 2 = how simple the bodies are; t = how far into the move (seconds)
// Not part of the game build.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, use, useEffect, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { arenaPulse } from '../../graphics/arenaPulse.js';
import { createBlock } from '../block.js';
import Crowd from '../Crowd.jsx';
import { createCrowdMaterial, shared } from '../crowdMaterial.js';
import { loadCrowd } from '../loadCrowd.js';
import { seatPeople } from '../people.js';

const params = new URLSearchParams(window.location.search);
const number = (name, fallback) => Number(params.get(name) ?? fallback);
const view = params.get('view') ?? 'kinds';

function Kinds() {
  const crowd = use(loadCrowd());
  const mesh = useMemo(() => {
    const { meta } = crowd;
    const { from, frames, fps, loop } = meta.moves[params.get('move') ?? 'sit'];
    const material = createCrowdMaterial(crowd, { above: [1, 0.96, 0.9], front: [0.55, 0.5, 0.45], around: [0.2, 0.21, 0.24] });
    const across = number('across', 8);
    const only = params.get('kind');
    const seats = meta.kinds.map((_, i) => ({ position: [(i % across - (across - 1) / 2) * 0.95, -Math.floor(i / across) * number('gap', 1.75), 0] }));
    const people = seats.map((seat, i) => {
      const kind = Number(only ?? i);
      const [person] = seatPeople({ seats: [seat], density: 2, seed: number('seed', 5) + i, kinds: [meta.kinds[kind]], outfits: meta.outfits, team: ['#16294d', '#c9a227'] });
      return { ...person, kind, position: seat.position, outfit: params.has('outfit') ? number('outfit', 0) : i % meta.outfits, turn: number('turn', 0.35), size: 1, light: 1, tint: 1 };
    });
    const { mesh: made, attributes, geometries } = createBlock(people, 0, crowd, material);
    for (const move of [attributes.aNow, attributes.aThen]) people.forEach((_, i) => move.setXYZW(i, from, loop ? frames : -frames, 0, fps));
    made.geometry = geometries[number('level', 0)];
    made.frustumCulled = false;
    return made;
  }, [crowd]);
  useFrame(({ clock }) => {
    shared.uTime.value = params.has('t') ? number('t', 0) + 1 : clock.elapsedTime;
    shared.uFocus.value.set(0, 1, 40);
  });
  return <primitive object={mesh} />;
}

function Stand() {
  const seats = useMemo(() => {
    const list = [];
    for (let row = 0; row < 7; row += 1) for (let i = 0; i < 28; i += 1) list.push({ position: [(i - 13.5) * 0.72, 0.83 + row * 0.49, -1.04 - row * 0.94] });
    return list;
  }, []);
  useEffect(() => {
    arenaPulse.focus.set(number('fx', 0), 1, 12);
    const at = number('cheer', -1);
    if (at >= 0) setTimeout(() => { arenaPulse.cheer = number('strength', 1); }, at * 1000);
  }, []);
  useFrame((_, delta) => { arenaPulse.cheer = Math.max(0, arenaPulse.cheer - delta * 0.45); }, -1);
  return <Crowd seats={seats} density={number('density', 0.85)} seed={number('seed', 1)} level={params.get('q') ?? 'high'} team={['#16294d', '#c9a227']} />;
}

function Look() {
  const { camera, scene } = useThree();
  useEffect(() => {
    camera.position.set(number('cx', 0), number('cy', view === 'kinds' ? -0.1 : 2.2), number('cz', view === 'kinds' ? 7.4 : 9));
    camera.lookAt(number('tx', 0), number('ty', view === 'kinds' ? -0.6 : 2.2), number('tz', view === 'kinds' ? 0 : -3));
    scene.background = new THREE.Color('#20242b');
    window.ready = true;
  }, [camera, scene]);
  return null;
}

createRoot(document.getElementById('root')).render(
  <Canvas camera={{ fov: number('fov', 32), near: 0.1, far: 100 }} dpr={1}>
    <Suspense fallback={null}>
      {view === 'kinds' ? <Kinds /> : <Stand />}
      <Look />
    </Suspense>
  </Canvas>,
);
