import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Component, Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { ARENA_STAFF } from './arenaStaff.js';
import { StaffMarker } from './ArenaStaff.jsx';
import { preparePlayerClip } from './playerAnimations.js';
import { advanceNpcCrowd, createNpcCrowd } from './npcCrowd.js';

const NPC_ASSETS = ['/models/player.glb', '/models/anim-idle.glb', '/models/anim-walk.glb'];
const STAFF_PEOPLE = ARENA_STAFF.map((staff, index) => ({
  ...staff,
  x: staff.position[0],
  z: staff.position[2],
  yaw: staff.position[0] > 0 ? -Math.PI / 2 : Math.PI / 2,
  speed: 0,
  phase: (index + 1) / 4,
}));

class CrowdErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? null : this.props.children; }
}

function HumanSpectator({ person, avatar, idleFile, walkFile, paused }) {
  const rootRef = useRef(null);
  const walkWeightRef = useRef(walkFile ? 1 : 0);
  const rig = useMemo(() => {
    const scene = cloneSkeleton(avatar.scene);
    const materials = new Map();
    const skeletons = new Set();
    scene.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      // Skinning can move a limb outside the static T-pose bounding box.
      object.frustumCulled = false;
      if (object.isSkinnedMesh) skeletons.add(object.skeleton);
      const litMaterial = (source) => {
        if (!materials.has(source)) {
          const material = source.isMeshBasicMaterial
            ? new THREE.MeshStandardMaterial({
                color: source.color, map: source.map, roughness: 0.82,
                transparent: source.transparent, opacity: source.opacity,
                alphaTest: source.alphaTest, side: source.side,
              })
            : source.clone();
          materials.set(source, material);
        }
        return materials.get(source);
      };
      object.material = Array.isArray(object.material) ? object.material.map(litMaterial) : litMaterial(object.material);
    });
    scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(scene);
    const scale = person.height / Math.max(0.1, bounds.max.y - bounds.min.y);
    const idleClip = preparePlayerClip(idleFile.animations[0], 'idle', scene, idleFile.scene);
    const mixer = new THREE.AnimationMixer(scene);
    const idle = mixer.clipAction(idleClip);
    const boundsOffset = -bounds.min.y * scale;
    const base = { scene, materials, skeletons, scale, offsetY: boundsOffset, mixer, idle };
    if (!walkFile) return base;

    const walkClip = preparePlayerClip(walkFile.animations[0], 'walk', scene, walkFile.scene);
    const walk = mixer.clipAction(walkClip);
    const sourcePositions = walkFile.animations[0].tracks.find((track) => track.name === 'Hips.position')?.values;
    const last = sourcePositions ? sourcePositions.length - 3 : 0;
    const strideSpeed = sourcePositions
      ? Math.hypot(sourcePositions[last] - sourcePositions[0], sourcePositions[last + 2] - sourcePositions[2]) * scale / walkClip.duration
      : 1.65;
    return { ...base, walk, strideSpeed: Math.max(0.3, strideSpeed) };
  }, [avatar.scene, idleFile, walkFile, person]);

  useEffect(() => {
    rig.idle.reset().setEffectiveWeight(rig.walk ? 0 : 1).play();
    rig.idle.time = person.phase * rig.idle.getClip().duration;
    if (rig.walk) {
      rig.walk.reset().setEffectiveWeight(1).play();
      rig.walk.time = person.phase * rig.walk.getClip().duration;
    }
    rig.mixer.update(0);
    return () => {
      rig.mixer.stopAllAction();
      rig.mixer.uncacheRoot(rig.scene);
      rig.materials.forEach((material) => material.dispose());
      rig.skeletons.forEach((skeleton) => skeleton.dispose());
    };
  }, [rig, person]);

  useFrame((_, rawDelta) => {
    if (paused) return;
    const dt = Math.min(rawDelta, 0.05);
    const root = rootRef.current;
    if (rig.walk && root) {
      root.position.set(person.x, -0.012, person.z);
      const angle = Math.atan2(Math.sin(person.yaw - root.rotation.y), Math.cos(person.yaw - root.rotation.y));
      root.rotation.y += angle * (1 - Math.exp(-dt * 9));
      const desiredWeight = THREE.MathUtils.smoothstep(person.speed, 0.025, 0.5);
      walkWeightRef.current = THREE.MathUtils.damp(walkWeightRef.current, desiredWeight, 8, dt);
      rig.walk.setEffectiveWeight(walkWeightRef.current);
      rig.idle.setEffectiveWeight(1 - walkWeightRef.current);
      rig.walk.setEffectiveTimeScale(Math.max(0.12, person.speed / rig.strideSpeed));
    }
    rig.mixer.update(dt);
  });

  return (
    <group ref={rootRef} position={[person.x, -0.012, person.z]} rotation={[0, person.yaw, 0]}>
      <primitive
        object={rig.scene}
        position={[0, rig.offsetY, 0]}
        scale={[rig.scale * person.build, rig.scale, rig.scale * person.build]}
        dispose={null}
      />
    </group>
  );
}

function ConcourseCrowd({ paused, nearbyStaffId, onTalk }) {
  const [avatar, idleFile, walkFile] = useGLTF(NPC_ASSETS);
  const narrow = useThree((state) => state.size.width < 720);
  const crowd = useMemo(() => createNpcCrowd(narrow ? 4 : 8), [narrow]);
  // Advance before the spectators read their shared motion state.
  useFrame((_, delta) => advanceNpcCrowd(crowd, delta, paused), -1);
  return (
    <>
      {crowd.people.map((person) => (
        <HumanSpectator key={`${crowd.people.length}-${person.id}`} person={person} avatar={avatar} idleFile={idleFile} walkFile={walkFile} paused={paused} />
      ))}
      {STAFF_PEOPLE.map((person) => (
        <group key={person.id}>
          <HumanSpectator person={person} avatar={avatar} idleFile={idleFile} paused={paused} />
          <StaffMarker staff={person} interactive={!paused && nearbyStaffId === person.id && Boolean(onTalk)} onTalk={onTalk} />
        </group>
      ))}
    </>
  );
}

export default function ArenaNpcs({ paused = false, nearbyStaffId, onTalk }) {
  return (
    <CrowdErrorBoundary>
      <Suspense fallback={null}>
        <ConcourseCrowd paused={paused} nearbyStaffId={nearbyStaffId} onTalk={onTalk} />
      </Suspense>
    </CrowdErrorBoundary>
  );
}
