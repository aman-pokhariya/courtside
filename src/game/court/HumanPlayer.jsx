// The player on court. /models/player.glb brings the skeleton (idle / walk /
// run / sprint clips + the dribble and shot rigs work on it). On top go the
// legend's proportions (characters/bodyBuild.js), their own human body and
// face from /models/humans, and the kit (characters/bodyDress.js).
// If the files can't load, an articulated fallback figure is shown instead.
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Component, Suspense, use, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { getAvatarMaterials } from '../characters/avatarMaterials.js';
import { createCelebrationRig } from '../characters/celebrationRig.js';
import { applyBodyBuild } from '../characters/bodyBuild.js';
import { dressLegendBody } from '../characters/bodyDress.js';
import { loadHuman, retainHuman } from '../characters/human/humanAssets.js';
import { getCharacter } from '../characters/roster.js';
import { getQualityConfig } from '../graphics/quality.js';
import ShaderWarmup from '../graphics/ShaderWarmup.jsx';
import { publicUrl } from '../publicUrl.js';
import { useGameStore } from '../state/store.js';
import { PLAYER_ANIMATIONS, preparePlayerClip } from './playerAnimations.js';
import { createDribbleRig, createLimbReach } from './dribbleRig.js';
import { createShotRig } from './shotRig.js';

export const MODEL_URL = publicUrl('models/player.glb');
const TARGET_HEIGHT = 1.88; // every legend is built at 1.88 m; the game scales the actor to their real height
const LOCOMOTION_CLIPS = PLAYER_ANIMATIONS.filter(([name]) => name !== 'jump');

class ModelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

// The avatar's normal map is embedded in the GLB but not used by its (unlit)
// material, so it's fetched from the loader once and shared.
const normalMapRequests = new WeakMap();
function getAvatarNormalMap(gltf) {
  if (!normalMapRequests.has(gltf)) {
    const request = gltf?.parser
      ? gltf.parser.getDependency('texture', 0).then((texture) => texture ?? null, () => null)
      : Promise.resolve(null);
    normalMapRequests.set(gltf, request);
  }
  return normalMapRequests.get(gltf);
}

// Loads the skeleton + clips once (useGLTF caches them) and poses a legend.
export function LegendModel({ motionRef, playerGroupRef, character }) {
  const [avatar, ...animationFiles] = useGLTF([MODEL_URL, ...LOCOMOTION_CLIPS.map(([, url]) => url)]);
  const normalMap = use(getAvatarNormalMap(avatar));
  const assets = use(loadHuman(character.id));
  const activeActionRef = useRef(null);
  const dribbleWeightRef = useRef(0);

  const { scene, scale, offsetY, dressing } = useMemo(() => {
    const scene = cloneSkeleton(avatar.scene);
    scene.traverse((obj) => {
      if (obj.isMesh) obj.frustumCulled = false;
    });
    // Legend proportions on the skeleton itself (shoulders, limbs, bulk, head).
    const profile = applyBodyBuild(scene, character);
    const dressing = dressLegendBody({ scene, character, profile, assets, normalMap });
    const computedScale = TARGET_HEIGHT / (dressing.top - dressing.bottom);
    return { scene, scale: computedScale, offsetY: -dressing.bottom * computedScale, dressing };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avatar.scene, character.id, assets, normalMap]);
  useEffect(() => dressing.retain(), [dressing]);
  useEffect(() => retainHuman(character.id), [character.id, assets]);

  const clips = useMemo(() => Object.fromEntries(LOCOMOTION_CLIPS.map(([name], index) => [
    name, preparePlayerClip(animationFiles[index].animations[0], name, scene, animationFiles[index].scene),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ])), [scene, ...animationFiles]);
  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const dribbleRig = useMemo(() => createDribbleRig(scene), [scene]);
  const shotRig = useMemo(() => createShotRig(scene), [scene]);
  const celebrationRig = useMemo(() => createCelebrationRig(scene), [scene]);

  useEffect(() => () => {
    celebrationRig?.restore();
    shotRig?.restore();
    dribbleRig?.restore();
    mixer.stopAllAction();
    mixer.uncacheRoot(scene);
    activeActionRef.current = null;
    dribbleWeightRef.current = 0;
  }, [celebrationRig, dribbleRig, mixer, scene, shotRig]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const motion = motionRef.current;
    if (!motion) return;

    const desiredClip = clips[motion.moveState] ?? clips.idle;
    let timeScale = 1;

    if (motion.moveState === 'sprint') {
      timeScale = THREE.MathUtils.clamp(motion.speed / 7.2, 0.7, 1.35);
    } else if (motion.moveState === 'run') {
      timeScale = THREE.MathUtils.clamp(motion.speed / 4.5, 0.65, 1.4);
    } else if (motion.moveState === 'walk') {
      timeScale = THREE.MathUtils.clamp(motion.speed / 2.2, 0.45, 1.3);
    }

    // Undo last frame's procedural poses (newest first) before the mixer runs.
    celebrationRig?.restore();
    shotRig?.restore();
    dribbleRig?.restore();
    const previous = activeActionRef.current;
    if (desiredClip !== previous?.getClip()) {
      const previousName = previous?.getClip().name;
      const next = mixer.clipAction(desiredClip);
      next.reset().setEffectiveWeight(1).setEffectiveTimeScale(timeScale);
      // Maintain gait phase across walk/jog/sprint changes.
      if (previous && ['walk', 'run', 'sprint'].includes(desiredClip.name) && ['walk', 'run', 'sprint'].includes(previousName)) {
        next.time = (previous.time / previous.getClip().duration % 1) * desiredClip.duration;
      }
      next.play();
      if (previous) next.crossFadeFrom(previous, 0.2, false);
      activeActionRef.current = next;
    }

    const currentAction = activeActionRef.current;
    currentAction.timeScale = THREE.MathUtils.damp(currentAction.timeScale, timeScale, 10, dt);
    mixer.update(dt);

    dribbleWeightRef.current = THREE.MathUtils.damp(dribbleWeightRef.current, Number(Boolean(motion.isDribbling)), 23, dt);
    const actor = playerGroupRef.current;
    if (actor) {
      const shotStrength = motion.shotPose?.strength ?? 0;
      if (motion.dribble) dribbleRig?.apply(actor, motion.dribble, motion.speed, dribbleWeightRef.current * (1 - shotStrength));
      if (motion.shotPose) shotRig?.apply(actor, motion.shotPose);
      celebrationRig?.apply(actor, motion);
    }
    // Last: the shorts and jersey react to the final pose (cloth physics).
    dressing.update(dt);
  }, -1);

  return (
    <primitive object={scene} scale={scale} position={[0, offsetY, 0]} dispose={null} />
  );
}

function ArticulatedHumanFallback({ motionRef, playerGroupRef, character, onReady }) {
  useEffect(() => { onReady?.(); }, [onReady]);
  // Simple fallback figure, painted in the chosen legend's colours.
  const jerseyMap = useMemo(() => getAvatarMaterials(character).jersey.map, [character]);
  const SKIN = character.skin;
  const HAIR = character.hair?.style === 'bald' ? character.skin : character.hair?.color ?? '#17171b';
  const SHORTS = character.kit.shorts;
  const SLEEVE = character.kit.trim;

  const pelvisRef = useRef(null);
  const upperBodyRef = useRef(null);
  const headRef = useRef(null);
  const leftArmRef = useRef(null);
  const rightArmRef = useRef(null);
  const leftForearmRef = useRef(null);
  const shootingHandRef = useRef(null);
  const guideHandRef = useRef(null);
  const shootingReach = useRef(null);
  const guideReach = useRef(null);
  const dribbleWeight = useRef(0);
  const rightForearmRef = useRef(null);
  const leftLegRef = useRef(null);
  const rightLegRef = useRef(null);
  const leftKneeRef = useRef(null);
  const rightKneeRef = useRef(null);
  const dribbleVectors = useMemo(() => ({ palm: new THREE.Vector3(), elbow: new THREE.Vector3(), yaw: new THREE.Quaternion() }), []);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const lerpRate = Math.min(1, dt * 12);
    const m = motionRef.current;
    const t = clock.elapsedTime;

    const speed = m.speed;
    const moving = m.moveState !== 'idle';
    // 0 = idle, ~0.3 = walk, ~0.65 = run, 1.0 = sprint
    const effort = THREE.MathUtils.clamp(speed / 8.6, 0, 1);
    const phase = m.stridePhase;
    const sinP = Math.sin(phase);
    const cosP = Math.cos(phase);

    let pelvisY = Math.sin(t * 2.1) * 0.008;
    let pelvisRoll = Math.sin(t * 1.1) * 0.012;
    let spinePitch = 0.02;
    let spineYaw = 0;

    let lHipX = 0.02;
    let rHipX = -0.02;
    let lKneeX = 0.06;
    let rKneeX = 0.06;

    let lArmX = 0.04;
    let rArmX = 0.04;
    let lArmZ = 0.09;
    let rArmZ = -0.09;
    let lElbowX = -0.18;
    let rElbowX = -0.18;

    if (moving) {
      // Realistic human gait scaling cleanly from Walk -> Run -> Sprint
      const legAmp = THREE.MathUtils.lerp(0.38, 0.88, effort);
      const kneeAmp = THREE.MathUtils.lerp(0.42, 1.18, effort);
      const armAmp = THREE.MathUtils.lerp(0.28, 0.85, effort);

      pelvisY = Math.abs(cosP) * THREE.MathUtils.lerp(0.022, 0.065, effort) - 0.02 * effort;
      pelvisRoll = sinP * THREE.MathUtils.lerp(0.035, 0.055, effort);
      spinePitch = THREE.MathUtils.lerp(0.05, 0.26, effort);
      spineYaw = -sinP * THREE.MathUtils.lerp(0.08, 0.2, effort);

      lHipX = sinP * legAmp;
      rHipX = -sinP * legAmp;
      // Realistic knee flexion: bends during swing-through, extends on heel strike
      lKneeX = Math.max(0.06, -cosP * kneeAmp + 0.18 * effort);
      rKneeX = Math.max(0.06, cosP * kneeAmp + 0.18 * effort);

      lArmX = -sinP * armAmp;
      rArmX = sinP * armAmp;
      lArmZ = 0.1 + effort * 0.08;
      rArmZ = -0.1 - effort * 0.08;
      lElbowX = THREE.MathUtils.lerp(-0.22, -1.35, effort) - Math.max(0, -sinP) * 0.25;
      rElbowX = THREE.MathUtils.lerp(-0.22, -1.35, effort) - Math.max(0, sinP) * 0.25;
    }

    dribbleWeight.current = THREE.MathUtils.damp(dribbleWeight.current, Number(m.isDribbling), 23, dt);
    const shot = m.shotPose;
    const weight = dribbleWeight.current * (1 - shot.strength);
    const dip = m.dribble.dip;
    spinePitch += (0.10 + 0.04 * dip) * weight;
    rArmX = THREE.MathUtils.lerp(rArmX, -0.25, weight * 0.6);
    const kneeBend = 0.06 + 0.45 * shot.load + 0.37 * shot.landing;
    const hipBend = -0.18 * shot.load - 0.15 * shot.landing;
    pelvisY = THREE.MathUtils.lerp(pelvisY, -0.04 * shot.load - 0.035 * shot.landing, shot.strength);
    spinePitch = THREE.MathUtils.lerp(spinePitch, 0.17 * shot.load - 0.065 * shot.extension + 0.12 * shot.landing, shot.strength);
    lHipX = THREE.MathUtils.lerp(lHipX, hipBend - 0.07, shot.strength);
    rHipX = THREE.MathUtils.lerp(rHipX, hipBend + 0.04, shot.strength);
    lKneeX = THREE.MathUtils.lerp(lKneeX, kneeBend, shot.strength);
    rKneeX = THREE.MathUtils.lerp(rKneeX, kneeBend, shot.strength);

    if (pelvisRef.current) {
      pelvisRef.current.position.y = THREE.MathUtils.lerp(pelvisRef.current.position.y, pelvisY, lerpRate);
      pelvisRef.current.rotation.z = THREE.MathUtils.lerp(pelvisRef.current.rotation.z, pelvisRoll, lerpRate);
    }
    if (upperBodyRef.current) {
      upperBodyRef.current.position.y = 1 - (0.028 + 0.008 * dip) * weight;
      upperBodyRef.current.rotation.x = THREE.MathUtils.lerp(upperBodyRef.current.rotation.x, spinePitch, lerpRate);
      upperBodyRef.current.rotation.y = THREE.MathUtils.lerp(upperBodyRef.current.rotation.y, spineYaw, lerpRate);
      upperBodyRef.current.rotation.z = (0.03 + 0.015 * dip) * weight;
    }
    if (headRef.current) {
      headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, -spinePitch * 0.65, lerpRate);
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, -spineYaw * 0.5, lerpRate);
    }
    if (leftLegRef.current) leftLegRef.current.rotation.x = THREE.MathUtils.lerp(leftLegRef.current.rotation.x, lHipX, lerpRate);
    if (rightLegRef.current) rightLegRef.current.rotation.x = THREE.MathUtils.lerp(rightLegRef.current.rotation.x, rHipX, lerpRate);
    if (leftKneeRef.current) leftKneeRef.current.rotation.x = THREE.MathUtils.lerp(leftKneeRef.current.rotation.x, lKneeX, lerpRate);
    if (rightKneeRef.current) rightKneeRef.current.rotation.x = THREE.MathUtils.lerp(rightKneeRef.current.rotation.x, rKneeX, lerpRate);

    if (leftArmRef.current) {
      leftArmRef.current.rotation.x = THREE.MathUtils.lerp(leftArmRef.current.rotation.x, lArmX, lerpRate);
      leftArmRef.current.rotation.z = THREE.MathUtils.lerp(leftArmRef.current.rotation.z, lArmZ, lerpRate);
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.x = THREE.MathUtils.lerp(rightArmRef.current.rotation.x, rArmX, lerpRate);
      rightArmRef.current.rotation.z = THREE.MathUtils.lerp(rightArmRef.current.rotation.z, rArmZ, lerpRate);
    }
    if (leftForearmRef.current) leftForearmRef.current.rotation.x = THREE.MathUtils.lerp(leftForearmRef.current.rotation.x, lElbowX, lerpRate);
    if (rightForearmRef.current) rightForearmRef.current.rotation.x = THREE.MathUtils.lerp(rightForearmRef.current.rotation.x, rElbowX, lerpRate);

    const actor = playerGroupRef.current;
    if (actor && (weight > 0.001 || shot.rightGrip > 0.001 || shot.leftGrip > 0.001)) {
      // The fallback's shooting hand is the arm on local -X, like the GLB.
      shootingReach.current ??= createLimbReach(leftArmRef.current, leftForearmRef.current, shootingHandRef.current);
      guideReach.current ??= createLimbReach(rightArmRef.current, rightForearmRef.current, guideHandRef.current);
      const { palm, elbow, yaw } = dribbleVectors;
      actor.getWorldQuaternion(yaw);
      if (shot.rightGrip > 0.001) {
        actor.localToWorld(palm.copy(shot.rightPalm).addScaledVector(shot.rightNormal, -0.035));
        elbow.set(-0.2, -0.85, 0.3).applyQuaternion(yaw);
        shootingReach.current(palm, elbow, shot.rightGrip);
      } else if (weight > 0.001) {
        palm.copy(m.dribble.palm);
        palm.y += 0.035;
        actor.localToWorld(palm);
        elbow.set(-0.45, -0.7, -0.5).applyQuaternion(yaw);
        shootingReach.current(palm, elbow, weight);
      }
      if (shot.leftGrip > 0.001) {
        actor.localToWorld(palm.copy(shot.leftPalm).addScaledVector(shot.leftNormal, -0.035));
        elbow.set(0.8, -0.53, 0.07).applyQuaternion(yaw);
        guideReach.current(palm, elbow, shot.leftGrip);
      }
    }
  }, -1);

  return (
    <group ref={pelvisRef}>
      {/* Pelvis & basketball shorts */}
      <mesh position={[0, 0.92, 0]} scale={[1.08, 1, 0.78]} castShadow>
        <cylinderGeometry args={[0.185, 0.205, 0.22, 22]} />
        <meshStandardMaterial color={SHORTS} roughness={0.68} />
      </mesh>
      {[-0.105, 0.105].map((sx) => (
        <mesh key={sx} position={[sx, 0.77, 0]} castShadow>
          <cylinderGeometry args={[0.102, 0.114, 0.25, 18]} />
          <meshStandardMaterial color={SHORTS} roughness={0.68} />
        </mesh>
      ))}

      {/* Upper body pivot at waist (allows natural athletic lean & walking counter-rotation) */}
      <group ref={upperBodyRef} position={[0, 1.0, 0]}>
        <mesh position={[0, 0.25, 0]} scale={[1.18, 1, 0.68]} castShadow>
          <cylinderGeometry args={[0.215, 0.168, 0.52, 24]} />
          <meshStandardMaterial map={jerseyMap} roughness={0.58} />
        </mesh>
        <mesh position={[0, 0.49, 0]} scale={[1.28, 0.45, 0.72]} castShadow>
          <sphereGeometry args={[0.185, 22, 16]} />
          <meshStandardMaterial color="#0f172a" roughness={0.58} />
        </mesh>

        {/* Neck & Head */}
        <mesh position={[0, 0.59, 0]} castShadow>
          <cylinderGeometry args={[0.056, 0.066, 0.13, 16]} />
          <meshStandardMaterial color={SKIN} roughness={0.58} />
        </mesh>
        <group ref={headRef} position={[0, 0.75, 0.015]}>
          <mesh scale={[0.88, 1.08, 0.96]} castShadow>
            <sphereGeometry args={[0.125, 26, 26]} />
            <meshStandardMaterial color={SKIN} roughness={0.55} />
          </mesh>
          {/* Jaw contour */}
          <mesh position={[0, -0.055, 0.02]} scale={[0.74, 0.68, 0.85]} castShadow>
            <sphereGeometry args={[0.105, 18, 16]} />
            <meshStandardMaterial color={SKIN} roughness={0.55} />
          </mesh>
          {/* Short textured hair fade */}
          <mesh position={[0, 0.036, -0.014]} scale={[0.91, 0.86, 0.98]}>
            <sphereGeometry args={[0.127, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color={HAIR} roughness={0.92} />
          </mesh>
          {/* Headband */}
          <mesh position={[0, 0.036, -0.002]} scale={[0.91, 1, 0.97]}>
            <cylinderGeometry args={[0.125, 0.125, 0.036, 24]} />
            <meshStandardMaterial color={SLEEVE} roughness={0.62} />
          </mesh>
          {/* Subtle ears */}
          {[-0.112, 0.112].map((earX) => (
            <mesh key={earX} position={[earX, -0.006, -0.008]} scale={[0.42, 0.95, 0.65]}>
              <sphereGeometry args={[0.026, 12, 12]} />
              <meshStandardMaterial color={SKIN} roughness={0.58} />
            </mesh>
          ))}
        </group>

        {/* Left Arm */}
        <group ref={leftArmRef} position={[-0.26, 0.46, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.062, 14, 14]} />
            <meshStandardMaterial color={SKIN} roughness={0.58} />
          </mesh>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.048, 0.21, 10, 14]} />
            <meshStandardMaterial color={SKIN} roughness={0.58} />
          </mesh>
          <group ref={leftForearmRef} position={[0, -0.29, 0]}>
            <mesh position={[0, -0.13, 0]} castShadow>
              <capsuleGeometry args={[0.04, 0.19, 10, 14]} />
              <meshStandardMaterial color={SKIN} roughness={0.58} />
            </mesh>
            <mesh position={[0, -0.21, 0]}>
              <cylinderGeometry args={[0.044, 0.044, 0.05, 14]} />
              <meshStandardMaterial color={SLEEVE} roughness={0.6} />
            </mesh>
            <mesh ref={shootingHandRef} position={[0, -0.28, 0.01]} scale={[0.85, 1.15, 0.65]} castShadow>
              <sphereGeometry args={[0.044, 12, 12]} />
              <meshStandardMaterial color={SKIN} roughness={0.58} />
            </mesh>
          </group>
        </group>

        {/* Right Arm (with compression shooter sleeve) */}
        <group ref={rightArmRef} position={[0.26, 0.46, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.062, 14, 14]} />
            <meshStandardMaterial color={SKIN} roughness={0.58} />
          </mesh>
          <mesh position={[0, -0.14, 0]} castShadow>
            <capsuleGeometry args={[0.048, 0.21, 10, 14]} />
            <meshStandardMaterial color="#0f172a" roughness={0.48} />
          </mesh>
          <group ref={rightForearmRef} position={[0, -0.29, 0]}>
            <mesh position={[0, -0.13, 0]} castShadow>
              <capsuleGeometry args={[0.04, 0.19, 10, 14]} />
              <meshStandardMaterial color="#0f172a" roughness={0.48} />
            </mesh>
            <mesh position={[0, -0.21, 0]}>
              <cylinderGeometry args={[0.044, 0.044, 0.05, 14]} />
              <meshStandardMaterial color={SLEEVE} roughness={0.6} />
            </mesh>
            <mesh ref={guideHandRef} position={[0, -0.28, 0.01]} scale={[0.85, 1.15, 0.65]} castShadow>
              <sphereGeometry args={[0.044, 12, 12]} />
              <meshStandardMaterial color={SKIN} roughness={0.58} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Left Leg */}
      <group ref={leftLegRef} position={[-0.11, 0.85, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.066, 0.28, 10, 16]} />
          <meshStandardMaterial color={SKIN} roughness={0.58} />
        </mesh>
        <group ref={leftKneeRef} position={[0, -0.41, 0]}>
          <mesh position={[0, -0.2, 0]} castShadow>
            <capsuleGeometry args={[0.05, 0.28, 10, 16]} />
            <meshStandardMaterial color={SKIN} roughness={0.58} />
          </mesh>
          <mesh position={[0, -0.35, 0]}>
            <cylinderGeometry args={[0.052, 0.048, 0.13, 14]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.41, 0.04]} scale={[0.9, 0.68, 1.65]} castShadow>
            <sphereGeometry args={[0.072, 14, 12]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.42} />
          </mesh>
          <mesh position={[0, -0.445, 0.045]}>
            <boxGeometry args={[0.125, 0.022, 0.24]} />
            <meshStandardMaterial color={SLEEVE} roughness={0.6} />
          </mesh>
        </group>
      </group>

      {/* Right Leg (with knee sleeve) */}
      <group ref={rightLegRef} position={[0.11, 0.85, 0]}>
        <mesh position={[0, -0.2, 0]} castShadow>
          <capsuleGeometry args={[0.066, 0.28, 10, 16]} />
          <meshStandardMaterial color={SKIN} roughness={0.58} />
        </mesh>
        <group ref={rightKneeRef} position={[0, -0.41, 0]}>
          <mesh position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.058, 0.054, 0.16, 16]} />
            <meshStandardMaterial color="#0f172a" roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.2, 0]} castShadow>
            <capsuleGeometry args={[0.05, 0.28, 10, 16]} />
            <meshStandardMaterial color={SKIN} roughness={0.58} />
          </mesh>
          <mesh position={[0, -0.35, 0]}>
            <cylinderGeometry args={[0.052, 0.048, 0.13, 14]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.41, 0.04]} scale={[0.9, 0.68, 1.65]} castShadow>
            <sphereGeometry args={[0.072, 14, 12]} />
            <meshStandardMaterial color="#0f172a" roughness={0.42} />
          </mesh>
          <mesh position={[0, -0.445, 0.045]}>
            <boxGeometry args={[0.125, 0.022, 0.24]} />
            <meshStandardMaterial color={SLEEVE} roughness={0.6} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

// Whether /models/player.glb exists: checked once per page load (a dev
// server may answer 200 with index.html for missing files, so the content
// type is checked too). null until the check is done.
let modelAvailable = null;
let modelCheck = null;
function checkModel() {
  modelCheck ??= fetch(MODEL_URL, { method: 'HEAD' })
    .then((res) => res.ok && !(res.headers.get('content-type') || '').includes('text/html'))
    .catch(() => false)
    .then((ok) => {
      modelAvailable = ok;
      return ok;
    });
  return modelCheck;
}

// onReady is called once the legend (or the stand-in) can be drawn.
export default function HumanPlayer({ playerGroupRef, motionRef, startPos, character: characterProp, onReady }) {
  const character = characterProp ?? getCharacter();
  const postfx = useGameStore((s) => getQualityConfig(s.settings.quality).postfx);
  // Nothing is drawn while the check runs. The stand-in figure used to be
  // drawn first and thrown away a moment later, so its shaders were compiled
  // for nothing (and deleted mid-compile, which Chrome logged as warnings).
  const [hasGlb, setHasGlb] = useState(modelAvailable);
  useEffect(() => {
    if (hasGlb !== null) return undefined;
    let mounted = true;
    checkModel().then((ok) => {
      if (mounted) setHasGlb(ok);
    });
    return () => {
      mounted = false;
    };
  }, [hasGlb]);

  const fallbackNode = <ArticulatedHumanFallback motionRef={motionRef} playerGroupRef={playerGroupRef} character={character} onReady={onReady} />;

  return (
    <group ref={playerGroupRef} position={startPos}>
      {hasGlb === null ? null : hasGlb ? (
        <ModelErrorBoundary key={character.id} fallback={fallbackNode}>
          <Suspense fallback={null}>
            <LegendModel key={character.id} motionRef={motionRef} playerGroupRef={playerGroupRef} character={character} />
            {/* The model arrives after the first frame: compile its shaders in one go too. */}
            <ShaderWarmup onDone={onReady} postfx={postfx} />
          </Suspense>
        </ModelErrorBoundary>
      ) : (
        fallbackNode
      )}
    </group>
  );
}
