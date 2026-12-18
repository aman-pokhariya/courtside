// Free-roam human player with realistic Walk/Run/Sprint momentum physics, 360° orbit camera, proximity detection, and dual-hoop basketball physics.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getBallTierMeta } from '../../lib/constants.js';
import { sound } from '../fx/sound.js';
import BasketballMesh from './BasketballMesh.jsx';
import {
  COURT_BOUNDS,
  COURT_HOTSPOTS,
  COURT_PLAY_AREA,
  HOOPS,
  PLAYER_START,
  RACK_POS,
  RACK_TRIGGER_RADIUS,
} from './courtConfig.js';
import HumanPlayer from './HumanPlayer.jsx';
import { clampCameraPitch, getOrbitPose } from './courtCamera.js';
import { isAtShotSpot } from './courtChallenges.js';
import { getNearbyStaff } from './arenaStaff.js';
import { advanceDribblePhase, createDribbleSample, PLAY_BALL_RADIUS, sampleDribble } from './dribbleMotion.js';
import { createShotPose, getShotOrigin, sampleShotGather, sampleShotRelease, SHOT_GATHER_SECONDS, SHOT_LAND_SECONDS, SHOT_POSE_END, SHOT_RELEASE_SECONDS } from './shotMotion.js';

const WALK_SPEED = 2.45;   // Natural human walking speed (WASD / Arrows)
const RUN_SPEED = 5.4;     // Athletic jog / run (hold Shift, or toggle with CapsLock)
const SPRINT_SPEED = 8.6;  // Full NBA fast-break sprint (hold F)
const ACCEL = 11.5;        // Smooth ramp-up to target speed
const DECEL = 14.0;        // Natural hardwood stop traction
const GRAVITY = 15.5;

const CAMERA_PRESETS = [
  { name: 'Follow Cam', yaw: 0, pitch: 0.38, dist: 7.4 },
  { name: 'NBA Broadcast', yaw: -1.35, pitch: 0.56, dist: 14.5 },
  { name: 'Overhead Court', yaw: 0, pitch: 1.05, dist: 16.5 },
];

const UP_AXIS = new THREE.Vector3(0, 1, 0);

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getNearestHoop(px, pz) {
  const d0 = Math.hypot(px - HOOPS[0].rim[0], pz - HOOPS[0].rim[2]);
  const d1 = Math.hypot(px - HOOPS[1].rim[0], pz - HOOPS[1].rim[2]);
  return d0 <= d1 ? HOOPS[0] : HOOPS[1];
}

function getFloorHeight(x, z) {
  if (Math.abs(x) <= COURT_PLAY_AREA.halfW && Math.abs(z) <= COURT_PLAY_AREA.halfL) return 0;
  return Math.abs(x) <= 16.25 && Math.abs(z) <= 26.25 ? -0.015 : -0.03;
}

export default function PlayerAndShot({
  heldProject,
  isModalOpen,
  touchInputRef,
  shootTriggerRef,
  playerPositionRef,
  challengeShot,
  northNetPulseRef,
  southNetPulseRef,
  onProximityChange,
  onChargeChange,
  onShotFeedback,
  onShotStart,
  onShotResult,
  onShotCancel,
  onLooseBallChange,
}) {
  const { camera, gl } = useThree();

  const playerGroupRef = useRef(null);
  const ballGroupRef = useRef(null);

  const playerPos = useRef(new THREE.Vector3(...PLAYER_START));
  const playerVel = useRef(new THREE.Vector3(0, 0, 0));
  const playerYaw = useRef(Math.PI);
  const keysRef = useRef(new Set());
  const runToggleRef = useRef(false);
  const dribblePhase = useRef(0);
  const stridePhase = useRef(0);
  const dribble = useMemo(createDribbleSample, []);
  const shotPose = useMemo(createShotPose, []);
  const releasePose = useMemo(createShotPose, []);

  // Shared per-frame locomotion state read by HumanPlayer (both .glb and fallback)
  const motionRef = useRef({
    speed: 0,
    moveState: 'idle',
    stridePhase: 0,
    dribble,
    shotPose,
    isDribbling: false,
  });

  // Reusable scratch vectors (zero per-frame allocations)
  const handOffsetVec = useRef(new THREE.Vector3());
  const desiredCamVec = useRef(new THREE.Vector3());
  const desiredLookVec = useRef(new THREE.Vector3());

  // Free 360° camera orbit state
  const camYaw = useRef(0);
  const camPitch = useRef(0.38);
  const camDist = useRef(7.4);
  const presetIndex = useRef(0);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });
  const camTargetPos = useRef(new THREE.Vector3(0, 4.5, 15));
  const camLookAt = useRef(new THREE.Vector3(0, 1.4, 8));

  // Shot state machine
  const shotPhase = useRef('idle');
  const gather = useRef({ elapsed: 0, waiting: false, catchBall: new THREE.Vector3(), power: 0 });
  const shotPoseTime = useRef(-1);
  const chargeVal = useRef(0);
  const chargeDir = useRef(1);
  const targetHoopRef = useRef(HOOPS[0]);
  const ballPos = useRef(new THREE.Vector3(0, PLAY_BALL_RADIUS, 0));
  const ballVel = useRef(new THREE.Vector3());
  const shotStart = useRef(new THREE.Vector3());
  const shotTarget = useRef(new THREE.Vector3());
  const shotElapsed = useRef(0);
  const shotDuration = useRef(0.9);
  const shotWillScore = useRef(false);
  const pendingShot = useRef(null);

  const lastHotspotId = useRef(null);
  const lastNearRack = useRef(false);
  const lastStaff = useRef(null);
  const lastAtChallengeSpot = useRef(false);
  const lastLoose = useRef(false);

  // Reset ball state when selecting another project
  useEffect(() => {
    shotPhase.current = 'idle';
    dribblePhase.current = 0;
    chargeVal.current = 0;
    shotPoseTime.current = -1;
    pendingShot.current = null;
    onChargeChange(0, false);
    if (lastLoose.current) {
      lastLoose.current = false;
      onLooseBallChange(false);
    }
  }, [heldProject?._id, heldProject?.slug, onChargeChange, onLooseBallChange]);

  const lowerBall = () => {
    shotPhase.current = !gather.current.waiting && gather.current.elapsed > 0 ? 'lowering' : 'idle';
    chargeVal.current = 0;
    onChargeChange(0, false);
  };

  const cancelCharge = () => {
    if (shotPhase.current === 'charging') lowerBall();
  };

  useEffect(() => {
    if (!isModalOpen) return;
    keysRef.current.clear();
    touchInputRef.current.x = 0;
    touchInputRef.current.y = 0;
    cancelCharge();
  }, [isModalOpen]);

  // 360° mouse/touch drag orbit & scroll wheel zoom on the WebGL canvas
  useEffect(() => {
    const dom = gl.domElement;

    const onPointerDown = (e) => {
      if (isModalOpen) return;
      if (e.button !== 0 && e.button !== 2 && e.pointerType === 'mouse') return;
      dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
    };

    const onPointerMove = (e) => {
      if (!dragRef.current.active || isModalOpen) return;
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      camYaw.current -= dx * 0.0065;
      camPitch.current = clampCameraPitch(camPitch.current + dy * 0.0045);
    };

    const onPointerUp = () => {
      dragRef.current.active = false;
    };

    const onWheel = (e) => {
      if (isModalOpen) return;
      e.preventDefault();
      camDist.current = clamp(camDist.current + e.deltaY * 0.008, 3.8, 19.0);
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onPointerUp);
      dragRef.current.active = false;
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl, isModalOpen]);

  const startCharging = () => {
    if (!heldProject || isModalOpen || shotPhase.current !== 'idle') return;
    if (challengeShot && !isAtShotSpot(challengeShot, playerPos.current.x, playerPos.current.z)) {
      onShotFeedback('Step inside the teal shooting marker.');
      return;
    }
    shotPhase.current = 'charging';
    gather.current.elapsed = 0;
    gather.current.waiting = dribblePhase.current > 0.16 && dribblePhase.current < 0.88;
    if (dribble.ball.lengthSq() === 0) sampleDribble(dribble, 0, 0, -1);
    gather.current.catchBall.copy(dribble.ball);
    chargeVal.current = 0.08;
    chargeDir.current = 1;
    targetHoopRef.current = challengeShot ? HOOPS[0] : getNearestHoop(playerPos.current.x, playerPos.current.z);
    onChargeChange(0.08, true);
  };

  const releaseShot = (overridePower = null) => {
    if (!heldProject || isModalOpen || shotPhase.current !== 'charging') return;
    if (challengeShot && !isAtShotSpot(challengeShot, playerPos.current.x, playerPos.current.z)) {
      cancelCharge();
      onShotFeedback('Step inside the teal shooting marker.');
      return;
    }
    gather.current.power = overridePower ?? chargeVal.current;
    shotPhase.current = 'queued';
    pendingShot.current = { project: heldProject, challengeRound: challengeShot?.round ?? null };
    onChargeChange(0, false);
    onShotStart();
  };

  const beginThrow = () => {
    // Momentum can carry a player off a challenge marker during their gather.
    if (challengeShot && !isAtShotSpot(challengeShot, playerPos.current.x, playerPos.current.z)) {
      lowerBall();
      pendingShot.current = null;
      onShotCancel();
      onShotFeedback('Step inside the teal shooting marker.');
      return;
    }
    shotPhase.current = 'shooting';
    shotPoseTime.current = 0;
    playerVel.current.set(0, 0, 0);
  };

  const launchShot = () => {
    const power = gather.current.power;
    const hoop = targetHoopRef.current;
    shotPhase.current = 'flying';
    shotElapsed.current = 0;

    const px = playerPos.current.x;
    const pz = playerPos.current.z;
    const dx = hoop.rim[0] - px;
    const dz = hoop.rim[2] - pz;

    sampleShotRelease(releasePose, SHOT_RELEASE_SECONDS);
    getShotOrigin(shotStart.current, releasePose, playerPos.current, playerYaw.current);
    ballPos.current.copy(shotStart.current);

    const dist = Math.hypot(dx, dz);
    shotDuration.current = clamp(0.6 + dist * 0.032, 0.62, 1.35);

    const inSweetSpot = power >= 0.42 && power <= 0.88;
    shotWillScore.current = inSweetSpot;

    if (inSweetSpot) {
      shotTarget.current.set(hoop.rim[0], hoop.rim[1] + 0.06, hoop.rim[2]);
      onShotFeedback(`Swish bound for ${hoop.id === 'north' ? 'North' : 'South'} Hoop!`);
    } else if (power < 0.42) {
      const shortRatio = 0.65 + (power / 0.42) * 0.25;
      shotTarget.current.set(px + dx * shortRatio, hoop.rim[1] - 0.35, pz + dz * shortRatio);
      onShotFeedback('Too soft! Chase the rebound or press R.');
    } else {
      shotTarget.current.set(clamp(px * 0.15, -0.5, 0.5), hoop.rim[1] + 0.55, hoop.backboardZ + hoop.dirZ * 0.22);
      onShotFeedback('Too strong! Off the glass — grab the rebound or press R.');
    }

    const T = shotDuration.current;
    ballVel.current.set(
      (shotTarget.current.x - shotStart.current.x) / T,
      (shotTarget.current.y - shotStart.current.y + 0.5 * GRAVITY * T * T) / T,
      (shotTarget.current.z - shotStart.current.z) / T,
    );

    sound.whoosh();
  };

  const finishShot = (made) => {
    if (!pendingShot.current) return;
    const shot = pendingShot.current;
    pendingShot.current = null;
    onShotResult({ ...shot, made });
  };

  useEffect(() => {
    shootTriggerRef.current = {
      startCharging,
      releaseShot,
      cancelCharge,
      instantSwish: () => {
        if (!heldProject || isModalOpen || challengeShot || shotPhase.current !== 'idle') return;
        startCharging();
        releaseShot(0.68);
      },
      recallBall: () => {
        if (!heldProject || shotPhase.current !== 'loose') return;
        dribblePhase.current = 0;
        shotPhase.current = 'idle';
        chargeVal.current = 0;
        onChargeChange(0, false);
        if (lastLoose.current) {
          lastLoose.current = false;
          onLooseBallChange(false);
        }
        onShotFeedback('Ball recalled to hand!');
      },
      cycleCamera: () => {
        presetIndex.current = (presetIndex.current + 1) % CAMERA_PRESETS.length;
        const p = CAMERA_PRESETS[presetIndex.current];
        camYaw.current = p.yaw;
        camPitch.current = p.pitch;
        camDist.current = p.dist;
        onShotFeedback(`Camera: ${p.name}`);
      },
    };
  });

  useEffect(() => {
    const onKeyDown = (event) => {
      if (isModalOpen) return;
      const code = event.code;
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'KeyF',
          'KeyQ',
          'KeyC',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'ShiftLeft',
          'ShiftRight',
        ].includes(code)
      ) {
        keysRef.current.add(code);
      }
      if (code === 'CapsLock' && !event.repeat) {
        runToggleRef.current = !runToggleRef.current;
        onShotFeedback(runToggleRef.current ? 'Pace: Athletic Run (CapsLock to walk)' : 'Pace: Natural Walk (hold Shift to run, F to sprint)');
      }
      if (code === 'Space' && !event.repeat && heldProject && shotPhase.current === 'idle' && !event.target?.closest?.('button, a, input, select, textarea, [contenteditable]')) {
        event.preventDefault();
        startCharging();
      }
      if (code === 'KeyR' && heldProject && shotPhase.current === 'loose') {
        shootTriggerRef.current?.recallBall();
      }
      if (code === 'KeyV' && !event.repeat) {
        shootTriggerRef.current?.cycleCamera();
      }
    };

    const onKeyUp = (event) => {
      keysRef.current.delete(event.code);
      if (event.code === 'Space' && shotPhase.current === 'charging') {
        event.preventDefault();
        releaseShot();
      }
    };

    const onBlur = () => {
      keysRef.current.clear();
      cancelCharge();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  });

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const keys = keysRef.current;

    // Q/C keyboard camera rotation support
    if (!isModalOpen) {
      if (keys.has('KeyQ')) camYaw.current += dt * 1.8;
      if (keys.has('KeyC')) camYaw.current -= dt * 1.8;
    }

    // 1. Gather camera-relative movement input
    let rawRight = isModalOpen ? 0 : touchInputRef.current.x;
    let rawForward = isModalOpen ? 0 : -touchInputRef.current.y;

    if (!isModalOpen) {
      if (keys.has('KeyA') || keys.has('ArrowLeft')) rawRight -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) rawRight += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) rawForward += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) rawForward -= 1;
    }

    const fwdX = -Math.sin(camYaw.current);
    const fwdZ = -Math.cos(camYaw.current);
    const rightX = Math.cos(camYaw.current);
    const rightZ = -Math.sin(camYaw.current);

    const moveX = rightX * rawRight + fwdX * rawForward;
    const moveZ = rightZ * rawRight + fwdZ * rawForward;
    const inputLen = Math.hypot(moveX, moveZ);
    const preparing = shotPhase.current === 'charging' || shotPhase.current === 'queued';
    const lowering = shotPhase.current === 'lowering';
    const lockedInStance = shotPoseTime.current >= 0 && shotPoseTime.current < SHOT_LAND_SECONDS + 0.06;
    const hasInput = inputLen > 0.08 && !preparing && !lowering && !lockedInStance;

    const holdingShift = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const holdingSprint = keys.has('KeyF');

    // Target speed adapts smoothly to analog stick tilt or Walk / Run / Sprint keys
    let targetSpeed = 0;
    if (hasInput) {
      const stickFactor = Math.min(1, inputLen);
      const maxGear = holdingSprint ? SPRINT_SPEED : holdingShift || runToggleRef.current ? RUN_SPEED : WALK_SPEED;
      targetSpeed = maxGear * stickFactor;
    }

    const desiredVx = hasInput ? (moveX / inputLen) * targetSpeed : 0;
    const desiredVz = hasInput ? (moveZ / inputLen) * targetSpeed : 0;
    const blendRate = hasInput ? ACCEL : DECEL;

    playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, desiredVx, Math.min(1, dt * blendRate));
    playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, desiredVz, Math.min(1, dt * blendRate));

    const currentSpeed = Math.hypot(playerVel.current.x, playerVel.current.z);
    if (currentSpeed > 0.02) {
      playerPos.current.x = clamp(playerPos.current.x + playerVel.current.x * dt, COURT_BOUNDS.minX, COURT_BOUNDS.maxX);
      playerPos.current.z = clamp(playerPos.current.z + playerVel.current.z * dt, COURT_BOUNDS.minZ, COURT_BOUNDS.maxZ);
    } else {
      playerVel.current.set(0, 0, 0);
    }

    // Smooth body facing toward travel direction (or hoop when charging shot)
    if (preparing || shotPhase.current === 'shooting') {
      const hoop = targetHoopRef.current;
      const targetYaw = Math.atan2(hoop.rim[0] - playerPos.current.x, hoop.rim[2] - playerPos.current.z);
      let diff = targetYaw - playerYaw.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerYaw.current += diff * Math.min(1, dt * 14);
    } else if (currentSpeed > 0.15) {
      const targetYaw = Math.atan2(playerVel.current.x, playerVel.current.z);
      let diff = targetYaw - playerYaw.current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerYaw.current += diff * Math.min(1, dt * 9.5);
    }

    // 2. Share this frame's ball and body motion with the player rig.
    if (currentSpeed > 0.12) {
      // Stride frequency scales naturally with actual speed
      const strideFactor = currentSpeed > 4.2 ? 2.15 : 2.85;
      stridePhase.current += currentSpeed * dt * strideFactor;
    }

    motionRef.current.speed = currentSpeed;
    motionRef.current.stridePhase = stridePhase.current;
    const waitingForCatch = preparing && gather.current.waiting;
    motionRef.current.isDribbling = Boolean(heldProject && (shotPhase.current === 'idle' || waitingForCatch));

    if (motionRef.current.isDribbling) {
      const nextBounce = advanceDribblePhase(dribblePhase.current, dt, currentSpeed);
      const catching = waitingForCatch && nextBounce < dribblePhase.current;
      dribblePhase.current = catching ? 0 : nextBounce;
      // The GLB faces +Z, with its anatomical right hand on local -X.
      sampleDribble(dribble, dribblePhase.current, currentSpeed, -1);
      handOffsetVec.current.copy(dribble.ball).applyAxisAngle(UP_AXIS, playerYaw.current);
      const floor = getFloorHeight(playerPos.current.x + handOffsetVec.current.x, playerPos.current.z + handOffsetVec.current.z);
      dribble.ball.y += floor;
      dribble.palm.y += floor;
      if (catching) {
        gather.current.waiting = false;
        gather.current.catchBall.copy(dribble.ball);
      }
    }

    let flightDelta = dt;
    if (shotPoseTime.current >= 0) {
      shotPoseTime.current += dt;
      sampleShotRelease(shotPose, shotPoseTime.current);
      if (shotPhase.current === 'shooting' && shotPoseTime.current >= SHOT_RELEASE_SECONDS) {
        launchShot();
        flightDelta = shotPoseTime.current - SHOT_RELEASE_SECONDS;
      }
      if (shotPoseTime.current >= SHOT_POSE_END) shotPoseTime.current = -1;
    } else if (preparing && !gather.current.waiting) {
      if (!waitingForCatch) gather.current.elapsed = Math.min(SHOT_GATHER_SECONDS, gather.current.elapsed + dt);
      sampleShotGather(shotPose, gather.current.elapsed, gather.current.catchBall);
      if (shotPhase.current === 'queued' && gather.current.elapsed >= SHOT_GATHER_SECONDS) {
        beginThrow();
      }
    } else if (lowering) {
      gather.current.elapsed = Math.max(0, gather.current.elapsed - dt);
      sampleShotGather(shotPose, gather.current.elapsed, gather.current.catchBall);
      if (gather.current.elapsed === 0) {
        shotPhase.current = 'idle';
        motionRef.current.isDribbling = true;
      }
    } else {
      shotPose.strength = 0;
      shotPose.rightGrip = 0;
      shotPose.leftGrip = 0;
      shotPose.lift = 0;
    }

    const hasShootingStance = shotPose.strength > 0.5 && (preparing || lowering || lockedInStance);
    let moveState = 'idle';
    if (!hasShootingStance) {
      if (currentSpeed > 6.6) moveState = 'sprint';
      else if (currentSpeed > 3.4) moveState = 'run';
      else if (currentSpeed > 0.15) moveState = 'walk';
    }
    motionRef.current.moveState = moveState;

    if (playerGroupRef.current) {
      playerGroupRef.current.position.set(playerPos.current.x, shotPose.lift, playerPos.current.z);
      playerGroupRef.current.rotation.y = playerYaw.current;
    }

    // 3. Shot meter charge oscillation
    if (shotPhase.current === 'charging') {
      chargeVal.current += chargeDir.current * dt * 1.15;
      if (chargeVal.current >= 1) {
        chargeVal.current = 1;
        chargeDir.current = -1;
      } else if (chargeVal.current <= 0.08) {
        chargeVal.current = 0.08;
        chargeDir.current = 1;
      }
      onChargeChange(chargeVal.current, true);
    }

    // 4. Dribble, flight & dual-hoop rim/backboard collision
    if (heldProject && ballGroupRef.current) {
      const hoop = targetHoopRef.current;

      if (motionRef.current.isDribbling) {
        ballPos.current.copy(dribble.ball).applyAxisAngle(UP_AXIS, playerYaw.current).add(playerPos.current);
        ballGroupRef.current.rotation.x += dt * (0.7 + currentSpeed * 0.22);
      } else if (preparing || lowering || shotPhase.current === 'shooting') {
        getShotOrigin(ballPos.current, shotPose, playerPos.current, playerYaw.current);
      } else if (shotPhase.current === 'flying') {
        shotElapsed.current += flightDelta;
        ballPos.current.addScaledVector(ballVel.current, flightDelta);
        ballPos.current.y -= 0.5 * GRAVITY * flightDelta ** 2;
        ballVel.current.y -= GRAVITY * flightDelta;
        ballGroupRef.current.rotation.x += flightDelta * 9.5;

        if (pendingShot.current && shotElapsed.current >= shotDuration.current) {
          if (shotWillScore.current) {
            if (hoop.id === 'north') northNetPulseRef.current = 1;
            else southNetPulseRef.current = 1;
            ballVel.current.set(0, -3.4, hoop.dirZ * 0.2);
            sound.chime();
          }
          finishShot(shotWillScore.current);
        }

        const hitNorthBoard = hoop.id === 'north' && ballPos.current.z < hoop.backboardZ + 0.26;
        const hitSouthBoard = hoop.id === 'south' && ballPos.current.z > hoop.backboardZ - 0.26;
        if ((hitNorthBoard || hitSouthBoard) && ballPos.current.y > 2.3 && ballPos.current.y < 4.3 && Math.abs(ballPos.current.x) < 1.25) {
          ballPos.current.z = hoop.backboardZ + hoop.dirZ * 0.28;
          ballVel.current.z = hoop.dirZ * Math.abs(ballVel.current.z) * 0.55;
          sound.click();
        }

        const floorContact = getFloorHeight(ballPos.current.x, ballPos.current.z) + PLAY_BALL_RADIUS;
        if (ballPos.current.y <= floorContact) {
          finishShot(false);
          ballPos.current.y = floorContact;
          ballVel.current.y = Math.abs(ballVel.current.y) * 0.52;
          ballVel.current.x *= 0.72;
          ballVel.current.z *= 0.72;

          if (ballVel.current.y < 1.0) {
            if (shotWillScore.current) {
              dribblePhase.current = 0;
              shotPhase.current = 'idle';
            } else {
              shotPhase.current = 'loose';
              if (!lastLoose.current) {
                lastLoose.current = true;
                onLooseBallChange(true);
              }
            }
          }
        }
      } else if (shotPhase.current === 'loose') {
        const distToBall = Math.hypot(playerPos.current.x - ballPos.current.x, playerPos.current.z - ballPos.current.z);
        if (distToBall < 1.2) {
          dribblePhase.current = 0;
          shotPhase.current = 'idle';
          lastLoose.current = false;
          onLooseBallChange(false);
          onShotFeedback('Rebounded! Aim for the green zone.');
          sound.click();
        }
      }

      ballGroupRef.current.position.copy(ballPos.current);
    }

    // 5. Proximity detection
    let closestSpot = null;
    let closestDist = Infinity;
    for (const spot of COURT_HOTSPOTS) {
      const d = Math.hypot(playerPos.current.x - spot.position[0], playerPos.current.z - spot.position[2]);
      if (d <= spot.radius && d < closestDist) {
        closestSpot = spot;
        closestDist = d;
      }
    }

    const distToRack = Math.hypot(playerPos.current.x - RACK_POS[0], playerPos.current.z - RACK_POS[2]);
    const nearRack = distToRack <= RACK_TRIGGER_RADIUS;
    const staff = getNearbyStaff(playerPos.current.x, playerPos.current.z);
    const atChallengeSpot = isAtShotSpot(challengeShot, playerPos.current.x, playerPos.current.z);
    playerPositionRef.current.x = playerPos.current.x;
    playerPositionRef.current.z = playerPos.current.z;
    playerPositionRef.current.yaw = camYaw.current;
    const spotId = closestSpot?.id ?? null;

    if (spotId !== lastHotspotId.current || nearRack !== lastNearRack.current || staff !== lastStaff.current || atChallengeSpot !== lastAtChallengeSpot.current) {
      lastHotspotId.current = spotId;
      lastNearRack.current = nearRack;
      lastStaff.current = staff;
      lastAtChallengeSpot.current = atChallengeSpot;
      onProximityChange({ hotspot: closestSpot, nearRack, staff, atChallengeSpot });
    }

    // 6. Full yaw + up/down look, preserving pitch at the floor/roof limits.
    const zoomScale = preparing || lockedInStance ? 0.85 : closestSpot ? 0.9 : 1;
    const dist = camDist.current * zoomScale;
    getOrbitPose(playerPos.current, camYaw.current, camPitch.current, dist, shotPose.lift, desiredCamVec.current, desiredLookVec.current);

    const cameraBlend = 1 - Math.exp(-dt * 8.5);
    camTargetPos.current.lerp(desiredCamVec.current, cameraBlend);
    camLookAt.current.lerp(desiredLookVec.current, cameraBlend);
    camera.position.copy(camTargetPos.current);
    camera.lookAt(camLookAt.current);
  }, -2); // Publish the bounce target before the player rig poses this frame.

  const ballMeta = heldProject ? getBallTierMeta(heldProject) : null;

  return (
    <group>
      <HumanPlayer playerGroupRef={playerGroupRef} motionRef={motionRef} startPos={PLAYER_START} />

      {heldProject && (
        <group ref={ballGroupRef}>
          <BasketballMesh tier={ballMeta.tier} radius={PLAY_BALL_RADIUS} highlighted={false} />
        </group>
      )}
    </group>
  );
}
