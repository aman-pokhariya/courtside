// The people in one stand: real 3D bodies that sit, talk, clap, wave and jump
// up for a dunk. Near ones have 1100 triangles, far ones 160.
//
//   <Crowd seats={[{ position: [x, y, z] }]} density={0.9} seed={1} light={...} />
//   seats    the middle of every seat, in the parent's space
//   facing   which way they look: 0 = +z, a quarter turn = +x
//   light    { above, front, around }: colours of the light (see crowdMaterial.js)
//   team     the home colours, for the fans among them
import { useFrame } from '@react-three/fiber';
import { use, useEffect, useMemo, useRef } from 'react';
import { arenaPulse } from '../graphics/arenaPulse.js';
import { createBlock } from './block.js';
import { CrowdBrain } from './brain.js';
import { createCrowdMaterial, shared } from './crowdMaterial.js';
import { loadCrowd, keepCrowd } from './loadCrowd.js';
import { intoBlocks, seatPeople, seededRandom } from './people.js';

const LIGHT = { above: [1, 0.96, 0.9], front: [0.5, 0.46, 0.4], around: [0.16, 0.17, 0.2] };
// Up to how many metres people get the full and the middle body.
const REACH = { low: [7, 16], medium: [11, 23], high: [15, 32], ultra: [20, 45] };

export default function Crowd({ seats, density = 1, seed = 1, facing = 0, light = LIGHT, brightness = 1, level = 'high', team = null, fans, blockSize = 64 }) {
  const crowd = use(loadCrowd());
  const stand = useRef(null);
  const { above, front, around } = light;
  const { brain, blocks, material } = useMemo(() => {
    const { meta } = crowd;
    const people = seatPeople({ seats, density, seed, kinds: meta.kinds, outfits: meta.outfits, team, fans });
    people.forEach((person) => { person.turn += facing; });
    const dim = (colour) => colour.map((v) => v * brightness);
    const material = createCrowdMaterial(crowd, { above: dim(above), front: dim(front), around: dim(around) });
    const groups = people.length ? intoBlocks(people, blockSize) : [];
    let first = 0;
    const blocks = groups.map((group) => {
      const block = createBlock(group, first, crowd, material);
      first += group.length;
      return block;
    });
    const brain = new CrowdBrain({ people: groups.flat(), moves: meta.moves, random: seededRandom(seed * 17 + 3) });
    return { brain, blocks, material };
  }, [crowd, seats, density, seed, facing, above, front, around, brightness, team, fans, blockSize]);

  useEffect(() => keepCrowd(crowd), [crowd]);
  useEffect(() => () => {
    for (const { geometries } of blocks) geometries.forEach((geometry) => geometry.dispose());
    material.dispose();
  }, [blocks, material]);

  // The brains share one clock, so a stand that appears later starts with it.
  const born = useRef(null);
  const [near, far] = REACH[level] ?? REACH.high;
  useFrame(({ camera, clock }, delta) => {
    shared.uTime.value = clock.elapsedTime;
    shared.uFocus.value.lerp(arenaPulse.focus, Math.min(1, delta * 0.4));
    shared.uWatched.value.copy(arenaPulse.watched);
    shared.uFlash.value.copy(arenaPulse.color).multiplyScalar(arenaPulse.flash * 0.35);
    if (born.current?.brain !== brain) {
      born.current = { brain };
      brain.time = clock.elapsedTime;
      for (let i = 0; i < brain.next.length; i += 1) {
        brain.next[i] += clock.elapsedTime;
        brain.now[i * 4 + 2] += clock.elapsedTime;
        brain.then[i * 4 + 2] += clock.elapsedTime;
      }
      blocks.forEach((block) => { block.stale = true; });
    }
    const changed = brain.update(clock.elapsedTime - brain.time, arenaPulse);
    for (const block of blocks) {
      const { first, people, attributes, mesh, geometries, middle } = block;
      if (!block.stale) for (const i of changed) if (i >= first && i < first + people.length) { block.stale = true; break; }
      if (block.stale) {
        block.stale = false;
        attributes.aNow.array.set(brain.now.subarray(first * 4, (first + people.length) * 4));
        attributes.aThen.array.set(brain.then.subarray(first * 4, (first + people.length) * 4));
        attributes.aNow.needsUpdate = attributes.aThen.needsUpdate = true;
      }
      middle.copy(geometries[0].boundingSphere.center).applyMatrix4(mesh.matrixWorld);
      const distance = middle.distanceTo(camera.position) - geometries[0].boundingSphere.radius * 0.6;
      mesh.geometry = geometries[distance < near ? 0 : distance < far ? 1 : 2];
    }
  });

  return <group ref={stand}>{blocks.map(({ mesh }) => <primitive key={mesh.uuid} object={mesh} />)}</group>;
}
